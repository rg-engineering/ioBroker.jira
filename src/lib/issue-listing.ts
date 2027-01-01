import { JiraCloudClient, JiraCloudClientError } from "./jira-cloud-client";
import type { JiraMessageError, JiraMessageResponse } from "./message-contract";
import { parseListIssuesRequest } from "./message-contract";

export interface JiraIssueSummary {
	id: string;
	key: string;
	summary: string;
	issuetype: { id: string; name: string };
	status: { id: string; name: string };
	created: string;
	updated: string;
}

export interface JiraListIssuesResult {
	issues: JiraIssueSummary[];
	isLast: boolean;
	nextPageToken?: string;
}

export type JiraCloudClientFactory = (config: ioBroker.AdapterConfig) => JiraCloudClient;

const SEARCH_FIELDS = "id,key,summary,issuetype,status,created,updated";

export async function listJiraIssues(
	config: ioBroker.AdapterConfig,
	payload: unknown,
	clientFactory: JiraCloudClientFactory = adapterConfig => new JiraCloudClient(adapterConfig),
): Promise<JiraMessageResponse<JiraListIssuesResult>> {
	const request = parseListIssuesRequest(payload);
	if (!request.ok) {
		return request;
	}
	if (typeof config.projectKey !== "string" || config.projectKey.trim().length === 0) {
		return createErrorResponse("INVALID_CONFIGURATION", "Jira project key is required.");
	}
	if (
		!Number.isInteger(config.defaultMaxResults) ||
		config.defaultMaxResults < 1 ||
		config.defaultMaxResults > 100
	) {
		return createErrorResponse("INVALID_CONFIGURATION", "Jira default page size must be an integer from 1 to 100.");
	}

	const params = new URLSearchParams({
		jql: `project = ${config.projectKey.trim()} ORDER BY created DESC`,
		maxResults: String(request.request.maxResults ?? config.defaultMaxResults),
		fields: SEARCH_FIELDS,
	});
	if (request.request.nextPageToken !== undefined) {
		params.set("nextPageToken", request.request.nextPageToken);
	}

	try {
		const client = clientFactory(config);
		const response = await client.request<unknown>(`search/jql?${params.toString()}`, {
			method: "GET",
			expectedStatus: 200,
		});
		const mapped = mapSearchResponse(response);
		if (!mapped) {
			return createErrorResponse("JIRA_INVALID_RESPONSE", "Jira Cloud returned an invalid issue search response.");
		}
		return { ok: true, result: mapped };
	} catch (error) {
		if (error instanceof JiraCloudClientError) {
			return createErrorResponse(error.code, error.message);
		}
		throw error;
	}
}

function mapSearchResponse(value: unknown): JiraListIssuesResult | undefined {
	if (!isJsonObject(value) || !Array.isArray(value.issues) || typeof value.isLast !== "boolean") {
		return undefined;
	}
	if (
		value.nextPageToken !== undefined &&
		(typeof value.nextPageToken !== "string" || value.nextPageToken.length === 0)
	) {
		return undefined;
	}
	if (!value.isLast && value.nextPageToken === undefined) {
		return undefined;
	}

	const issues: JiraIssueSummary[] = [];
	for (const issue of value.issues) {
		const mapped = mapIssue(issue);
		if (!mapped) {
			return undefined;
		}
		issues.push(mapped);
	}

	return {
		issues,
		isLast: value.isLast,
		...(value.nextPageToken !== undefined ? { nextPageToken: value.nextPageToken } : {}),
	};
}

function mapIssue(value: unknown): JiraIssueSummary | undefined {
	if (!isJsonObject(value) || !isJsonObject(value.fields)) {
		return undefined;
	}
	if (
		!isNonEmptyString(value.id) ||
		!isNonEmptyString(value.key) ||
		!isNonEmptyString(value.fields.summary) ||
		!isNonEmptyString(value.fields.created) ||
		!isNonEmptyString(value.fields.updated)
	) {
		return undefined;
	}
	const issuetype = mapNamedReference(value.fields.issuetype);
	const status = mapNamedReference(value.fields.status);
	if (!issuetype || !status) {
		return undefined;
	}
	return {
		id: value.id,
		key: value.key,
		summary: value.fields.summary,
		issuetype,
		status,
		created: value.fields.created,
		updated: value.fields.updated,
	};
}

function mapNamedReference(value: unknown): { id: string; name: string } | undefined {
	if (
		!isJsonObject(value) ||
		!isNonEmptyString(value.id) ||
		!isNonEmptyString(value.name)
	) {
		return undefined;
	}
	return { id: value.id, name: value.name };
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0;
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function createErrorResponse(code: string, message: string): JiraMessageError {
	return { ok: false, error: { code, message } };
}
