/** Jira Cloud REST client for JSON endpoints in API v3. */
export class JiraCloudClientError extends Error {
	public constructor(
		public readonly code: JiraCloudClientErrorCode,
		message: string,
		public readonly statusCode?: number,
	) {
		super(message);
		this.name = "JiraCloudClientError";
	}
}

export type JiraCloudClientErrorCode =
	| "INVALID_CONFIGURATION"
	| "INVALID_REQUEST"
	| "JIRA_TIMEOUT"
	| "JIRA_NETWORK_ERROR"
	| "JIRA_INVALID_RESPONSE"
	| "JIRA_UNEXPECTED_STATUS"
	| "JIRA_AUTHENTICATION_ERROR"
	| "JIRA_PERMISSION_ERROR"
	| "JIRA_NOT_FOUND"
	| "JIRA_VALIDATION_ERROR"
	| "JIRA_RATE_LIMITED"
	| "JIRA_SERVER_ERROR"
	| "JIRA_HTTP_ERROR";

export interface JiraCloudClientOptions {
	fetchImpl?: typeof fetch;
	timeoutMs?: number;
}

export interface JiraCloudRequestOptions {
	method?: "GET" | "POST";
	expectedStatus?: number;
	body?: unknown;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const JIRA_API_PATH = "/rest/api/3/";

/** Sends JSON requests to Jira Cloud REST API v3 with per-instance Basic Auth. */
export class JiraCloudClient {
	private readonly apiBaseUrl: URL;
	private readonly authorizationHeader: string;
	private readonly fetchImpl: typeof fetch;
	private readonly timeoutMs: number;

	public constructor(config: ioBroker.AdapterConfig, options: JiraCloudClientOptions = {}) {
		if (
			typeof config.jiraSiteUrl !== "string" ||
			typeof config.accountEmail !== "string" ||
			typeof config.apiToken !== "string" ||
			config.accountEmail.trim().length === 0 ||
			config.apiToken.trim().length === 0 ||
			/[\r\n]/.test(config.accountEmail) ||
			/[\r\n]/.test(config.apiToken)
		) {
			throw new JiraCloudClientError(
				"INVALID_CONFIGURATION",
				"Jira Cloud site URL, account email, and API token are required.",
			);
		}

		let siteUrl: URL;
		try {
			siteUrl = new URL(config.jiraSiteUrl);
		} catch {
			throw new JiraCloudClientError("INVALID_CONFIGURATION", "Jira Cloud site URL must be a valid HTTPS URL.");
		}
		if (
			siteUrl.protocol !== "https:" ||
			!siteUrl.hostname ||
			siteUrl.pathname !== "/" ||
			siteUrl.username ||
			siteUrl.password ||
			siteUrl.search ||
			siteUrl.hash
		) {
			throw new JiraCloudClientError(
				"INVALID_CONFIGURATION",
				"Jira Cloud site URL must be HTTPS and must not contain a path or credentials.",
			);
		}

		this.apiBaseUrl = new URL(JIRA_API_PATH, siteUrl.origin);
		this.authorizationHeader = `Basic ${Buffer.from(`${config.accountEmail.trim()}:${config.apiToken}`, "utf8").toString("base64")}`;
		this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
		this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

		if (typeof this.fetchImpl !== "function") {
			throw new JiraCloudClientError("INVALID_CONFIGURATION", "This Node.js runtime does not provide fetch.");
		}
		if (!Number.isInteger(this.timeoutMs) || this.timeoutMs < 1) {
			throw new JiraCloudClientError("INVALID_CONFIGURATION", "Jira HTTP timeout must be a positive integer.");
		}
	}

	/**
	 * Makes a JSON request to a path relative to `/rest/api/3/`.
	 *
	 * @param path Relative endpoint path beneath the Jira Cloud API v3 base.
	 * @param options HTTP method and optional JSON request body.
	 */
	public async request<T = unknown>(path: string, options: JiraCloudRequestOptions = {}): Promise<T | undefined> {
		const url = this.resolveUrl(path);
		const method = options.method ?? "GET";
		if (
			options.expectedStatus !== undefined &&
			(!Number.isInteger(options.expectedStatus) || options.expectedStatus < 200 || options.expectedStatus > 599)
		) {
			throw new JiraCloudClientError("INVALID_REQUEST", "Expected HTTP status must be an integer from 200 to 599.");
		}
		const hasBody = options.body !== undefined;
		if (method === "GET" && hasBody) {
			throw new JiraCloudClientError("INVALID_REQUEST", "GET requests cannot include a JSON body.");
		}

		let body: string | undefined;
		if (hasBody) {
			try {
				body = JSON.stringify(options.body);
			} catch {
				throw new JiraCloudClientError("INVALID_REQUEST", "Jira request body must be JSON serializable.");
			}
			if (body === undefined) {
				throw new JiraCloudClientError("INVALID_REQUEST", "Jira request body must be JSON serializable.");
			}
		}

		const headers = new Headers({
			Accept: "application/json",
			Authorization: this.authorizationHeader,
		});
		if (hasBody) {
			headers.set("Content-Type", "application/json");
		}

		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), this.timeoutMs);
		try {
			let response: Response;
			try {
				response = await this.fetchImpl(url, {
					method,
					headers,
					body,
					signal: controller.signal,
					redirect: "error",
				});
			} catch {
				if (controller.signal.aborted) {
					throw this.timeoutError();
				}
				throw this.networkError();
			}

			if (!response.ok) {
				await this.discardResponseBody(response, controller.signal);
				throw this.httpError(response.status);
			}
			if (options.expectedStatus !== undefined && response.status !== options.expectedStatus) {
				await this.discardResponseBody(response, controller.signal);
				throw new JiraCloudClientError(
					"JIRA_UNEXPECTED_STATUS",
					`Expected HTTP ${options.expectedStatus} from Jira Cloud but received HTTP ${response.status}.`,
					response.status,
				);
			}
			if (response.status === 204) {
				return undefined;
			}

			let responseText: string;
			try {
				responseText = await response.text();
			} catch {
				if (controller.signal.aborted) {
					throw this.timeoutError();
				}
				throw this.networkError();
			}
			if (responseText.trim().length === 0) {
				throw new JiraCloudClientError("JIRA_INVALID_RESPONSE", "Jira Cloud returned an empty JSON response.");
			}

			try {
				return JSON.parse(responseText) as T;
			} catch {
				throw new JiraCloudClientError("JIRA_INVALID_RESPONSE", "Jira Cloud returned invalid JSON.");
			}
		} finally {
			clearTimeout(timer);
		}
	}

	private resolveUrl(path: string): URL {
		if (
			typeof path !== "string" ||
			path.trim().length === 0 ||
			path !== path.trim() ||
			path.startsWith("/") ||
			path.includes("\\") ||
			path.includes("#")
		) {
			throw new JiraCloudClientError("INVALID_REQUEST", "Jira API path must be a relative API v3 path.");
		}

		let url: URL;
		try {
			url = new URL(path, this.apiBaseUrl);
		} catch {
			throw new JiraCloudClientError("INVALID_REQUEST", "Jira API path is invalid.");
		}
		if (url.origin !== this.apiBaseUrl.origin || !url.pathname.startsWith(this.apiBaseUrl.pathname)) {
			throw new JiraCloudClientError("INVALID_REQUEST", "Jira API path must stay within the API v3 base path.");
		}
		return url;
	}

	private async discardResponseBody(response: Response, signal: AbortSignal): Promise<void> {
		try {
			await response.body?.cancel();
		} catch {
			if (signal.aborted) {
				throw this.timeoutError();
			}
			throw this.networkError();
		}
	}

	private httpError(statusCode: number): JiraCloudClientError {
		const messages: Partial<Record<number, [JiraCloudClientErrorCode, string]>> = {
			400: ["JIRA_VALIDATION_ERROR", "Jira Cloud rejected the request (HTTP 400)."],
			401: ["JIRA_AUTHENTICATION_ERROR", "Jira Cloud authentication failed (HTTP 401)."],
			403: ["JIRA_PERMISSION_ERROR", "Jira Cloud denied access (HTTP 403)."],
			404: ["JIRA_NOT_FOUND", "The requested Jira Cloud resource was not found (HTTP 404)."],
			429: ["JIRA_RATE_LIMITED", "Jira Cloud rate limit was reached (HTTP 429)."],
		};
		const knownError = messages[statusCode];
		if (knownError) {
			return new JiraCloudClientError(knownError[0], knownError[1], statusCode);
		}
		if (statusCode >= 500) {
			return new JiraCloudClientError(
				"JIRA_SERVER_ERROR",
				`Jira Cloud returned a server error (HTTP ${statusCode}).`,
				statusCode,
			);
		}
		return new JiraCloudClientError(
			"JIRA_HTTP_ERROR",
			`Jira Cloud returned an HTTP error (${statusCode}).`,
			statusCode,
		);
	}

	private timeoutError(): JiraCloudClientError {
		return new JiraCloudClientError("JIRA_TIMEOUT", "The Jira Cloud request timed out.");
	}

	private networkError(): JiraCloudClientError {
		return new JiraCloudClientError("JIRA_NETWORK_ERROR", "The Jira Cloud request failed due to a network error.");
	}
}
