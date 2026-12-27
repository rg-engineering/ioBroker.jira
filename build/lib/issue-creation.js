"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var issue_creation_exports = {};
__export(issue_creation_exports, {
  createJiraIssue: () => createJiraIssue
});
module.exports = __toCommonJS(issue_creation_exports);
var import_jira_cloud_client = require("./jira-cloud-client");
var import_message_contract = require("./message-contract");
const RESERVED_FIELD_KEYS = /* @__PURE__ */ new Set(["project", "issuetype", "summary", "description", "fields"]);
async function createJiraIssue(config, payload, clientFactory = (adapterConfig) => new import_jira_cloud_client.JiraCloudClient(adapterConfig)) {
  const request = (0, import_message_contract.parseCreateIssueRequest)(payload);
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
  if (Object.keys(additionalFields.fields).some((field) => RESERVED_FIELD_KEYS.has(field.toLowerCase()))) {
    return createErrorResponse(
      "INVALID_CONFIGURATION",
      "Additional Jira fields cannot override project, issue type, summary, or description."
    );
  }
  const requestFields = Object.fromEntries(
    Object.entries(request.request).filter(([field]) => field !== "summary" && field !== "description")
  );
  if (Object.keys(requestFields).some((field) => RESERVED_FIELD_KEYS.has(field.toLowerCase()))) {
    return createErrorResponse(
      "INVALID_REQUEST",
      "Project, issue type, and nested fields are controlled by the adapter configuration."
    );
  }
  const fields = {
    ...requestFields,
    ...additionalFields.fields,
    project: { key: config.projectKey.trim() },
    issuetype: { id: config.issueTypeId.trim() },
    summary: request.request.summary.trim()
  };
  if (request.request.description) {
    fields.description = toAdf(request.request.description);
  }
  try {
    const client = clientFactory(config);
    const response = await client.request("issue", {
      method: "POST",
      expectedStatus: 201,
      body: { fields }
    });
    const siteOrigin = new URL(config.jiraSiteUrl).origin;
    if (!isJiraCreateIssueResult(response, siteOrigin)) {
      return createErrorResponse("JIRA_INVALID_RESPONSE", "Jira Cloud returned an invalid issue creation response.");
    }
    return { ok: true, result: response };
  } catch (error) {
    if (error instanceof import_jira_cloud_client.JiraCloudClientError) {
      return createErrorResponse(error.code, error.message);
    }
    throw error;
  }
}
function parseAdditionalFields(value) {
  try {
    const fields = JSON.parse(value);
    if (!isJsonObject(fields)) {
      return { error: "Additional Jira fields must be a JSON object." };
    }
    return { fields };
  } catch {
    return { error: "Additional Jira fields contain invalid JSON." };
  }
}
function toAdf(description) {
  const content = description.split(/\r\n|\r|\n/).map((line) => {
    if (line.length === 0) {
      return { type: "paragraph" };
    }
    return { type: "paragraph", content: [{ type: "text", text: line }] };
  });
  return { type: "doc", version: 1, content };
}
function isJiraCreateIssueResult(value, siteOrigin) {
  if (!isJsonObject(value) || typeof value.id !== "string" || value.id.trim().length === 0) {
    return false;
  }
  if (typeof value.key !== "string" || value.key.trim().length === 0 || typeof value.self !== "string") {
    return false;
  }
  try {
    const selfUrl = new URL(value.self);
    return selfUrl.protocol === "https:" && selfUrl.origin === siteOrigin && !selfUrl.username && !selfUrl.password && !selfUrl.search && !selfUrl.hash;
  } catch {
    return false;
  }
}
function isJsonObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function createErrorResponse(code, message) {
  return { ok: false, error: { code, message } };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createJiraIssue
});
//# sourceMappingURL=issue-creation.js.map
