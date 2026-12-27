export interface JiraMessageError {
	ok: false;
	error: {
		code: string;
		message: string;
	};
}

export interface JiraMessageSuccess<T> {
	ok: true;
	result: T;
}

export type JiraMessageResponse<T = unknown> = JiraMessageError | JiraMessageSuccess<T>;

export interface JiraCreateIssueRequest {
	summary: string;
	description?: string;
	[field: string]: unknown;
}

export type JiraCreateIssueRequestResult = { ok: true; request: JiraCreateIssueRequest } | JiraMessageError;

export function createMessageResponse(command: string, payload: unknown): JiraMessageResponse {
	if (command !== "createIssue" && command !== "listIssues") {
		return createErrorResponse("UNKNOWN_COMMAND", `Unknown Jira command: ${command}`);
	}

	const validationError = validateCommandRequest(command, payload);
	if (validationError) {
		return validationError;
	}

	return createErrorResponse("NOT_IMPLEMENTED", "Jira API operations are not implemented yet.");
}

export function parseCreateIssueRequest(payload: unknown): JiraCreateIssueRequestResult {
	if (!isJsonObject(payload)) {
		return createErrorResponse("INVALID_REQUEST", "The command payload must be a JSON object.");
	}
	if (typeof payload.summary !== "string" || payload.summary.trim().length === 0) {
		return createErrorResponse("INVALID_REQUEST", "createIssue requires a non-empty summary.");
	}
	if (payload.description !== undefined && typeof payload.description !== "string") {
		return createErrorResponse("INVALID_REQUEST", "createIssue description must be a string when provided.");
	}

	const request: JiraCreateIssueRequest = { ...payload, summary: payload.summary };
	if (typeof payload.description === "string") {
		request.description = payload.description;
	}
	return { ok: true, request };
}

export function validateCommandRequest(command: string, payload: unknown): JiraMessageError | undefined {
	if (command === "createIssue") {
		const request = parseCreateIssueRequest(payload);
		return request.ok ? undefined : request;
	}
	if (!isJsonObject(payload)) {
		return createErrorResponse("INVALID_REQUEST", "The command payload must be a JSON object.");
	}

	if (command === "listIssues") {
		if (
			payload.maxResults !== undefined &&
			(typeof payload.maxResults !== "number" ||
				!Number.isInteger(payload.maxResults) ||
				payload.maxResults < 1 ||
				payload.maxResults > 100)
		) {
			return createErrorResponse("INVALID_REQUEST", "listIssues maxResults must be an integer from 1 to 100.");
		}
		if (
			payload.nextPageToken !== undefined &&
			(typeof payload.nextPageToken !== "string" || payload.nextPageToken.length === 0)
		) {
			return createErrorResponse(
				"INVALID_REQUEST",
				"listIssues nextPageToken must be a non-empty string when provided.",
			);
		}
		return undefined;
	}

	return createErrorResponse("UNKNOWN_COMMAND", `Unknown Jira command: ${command}`);
}

function createErrorResponse(code: string, message: string): JiraMessageError {
	return { ok: false, error: { code, message } };
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
