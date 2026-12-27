import { JiraCloudClient, JiraCloudClientError } from "./jira-cloud-client";
import type { JiraMessageError, JiraMessageResponse } from "./message-contract";
import { parseCreateIssueRequest } from "./message-contract";

export interface JiraCreateIssueResult {
    id: string;
    key: string;
    self: string;
}

export type JiraCloudClientFactory = (config: ioBroker.AdapterConfig) => JiraCloudClient;

interface JiraAdfText {
    type: "text";
    text: string;
}

interface JiraAdfParagraph {
    type: "paragraph";
    content?: JiraAdfText[];
}

interface JiraAdfDocument {
    type: "doc";
    version: 1;
    content: JiraAdfParagraph[];
}

const RESERVED_FIELD_KEYS = new Set(["project", "issuetype", "summary", "description", "fields"]);

export async function createJiraIssue(
    config: ioBroker.AdapterConfig,
    payload: unknown,
    clientFactory: JiraCloudClientFactory = adapterConfig => new JiraCloudClient(adapterConfig),
): Promise<JiraMessageResponse<JiraCreateIssueResult>> {
    const request = parseCreateIssueRequest(payload);
    if (!request.ok) {
        return request;
    }

    if (typeof config.projectKey !== "string" || config.projectKey.trim().length === 0) {
        return createErrorResponse("INVALID_CONFIGURATION", "Jira project key is required.");
    }
    if (typeof config.issueTypeId !== "string" || config.issueTypeId.trim().length === 0) {
        return createErrorResponse("INVALID_CONFIGURATION", "Jira issue type ID is required.");
    }

    const additionalFields = parseAdditionalFields(config.additionalFieldsJson);
    if ("error" in additionalFields) {
        return createErrorResponse("INVALID_CONFIGURATION", additionalFields.error);
    }
    if (Object.keys(additionalFields.fields).some(field => RESERVED_FIELD_KEYS.has(field.toLowerCase()))) {
        return createErrorResponse(
            "INVALID_CONFIGURATION",
            "Additional Jira fields cannot override project, issue type, summary, or description.",
        );
    }

    const requestFields = Object.fromEntries(
        Object.entries(request.request).filter(([field]) => field !== "summary" && field !== "description"),
    );
    if (Object.keys(requestFields).some(field => RESERVED_FIELD_KEYS.has(field.toLowerCase()))) {
        return createErrorResponse(
            "INVALID_REQUEST",
            "Project, issue type, and nested fields are controlled by the adapter configuration.",
        );
    }

    const fields: Record<string, unknown> = {
        ...requestFields,
        ...additionalFields.fields,
        project: { key: config.projectKey.trim() },
        issuetype: { id: config.issueTypeId.trim() },
        summary: request.request.summary.trim(),
    };
    if (request.request.description) {
        fields.description = toAdf(request.request.description);
    }

    try {
        const client = clientFactory(config);
        const response = await client.request<unknown>("issue", {
            method: "POST",
            expectedStatus: 201,
            body: { fields },
        });
        const siteOrigin = new URL(config.jiraSiteUrl).origin;
        if (!isJiraCreateIssueResult(response, siteOrigin)) {
            return createErrorResponse("JIRA_INVALID_RESPONSE", "Jira Cloud returned an invalid issue creation response.");
        }
        return { ok: true, result: response };
    } catch (error) {
        if (error instanceof JiraCloudClientError) {
            return createErrorResponse(error.code, error.message);
        }
        throw error;
    }
}

function parseAdditionalFields(value: string): { fields: Record<string, unknown> } | { error: string } {
    try {
        const fields: unknown = JSON.parse(value);
        if (!isJsonObject(fields)) {
            return { error: "Additional Jira fields must be a JSON object." };
        }
        return { fields };
    } catch {
        return { error: "Additional Jira fields contain invalid JSON." };
    }
}

function toAdf(description: string): JiraAdfDocument {
    const content = description.split(/\r\n|\r|\n/).map((line): JiraAdfParagraph => {
        if (line.length === 0) {
            return { type: "paragraph" };
        }
        return { type: "paragraph", content: [{ type: "text", text: line }] };
    });
    return { type: "doc", version: 1, content };
}

function isJiraCreateIssueResult(value: unknown, siteOrigin: string): value is JiraCreateIssueResult {
    if (!isJsonObject(value) || typeof value.id !== "string" || value.id.trim().length === 0) {
        return false;
    }
    if (typeof value.key !== "string" || value.key.trim().length === 0 || typeof value.self !== "string") {
        return false;
    }

    try {
        const selfUrl = new URL(value.self);
        return (
            selfUrl.protocol === "https:" &&
            selfUrl.origin === siteOrigin &&
            !selfUrl.username &&
            !selfUrl.password &&
            !selfUrl.search &&
            !selfUrl.hash
        );
    } catch {
        return false;
    }
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function createErrorResponse(code: string, message: string): JiraMessageError {
    return { ok: false, error: { code, message } };
}
