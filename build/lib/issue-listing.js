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
var issue_listing_exports = {};
__export(issue_listing_exports, {
  listJiraIssues: () => listJiraIssues
});
module.exports = __toCommonJS(issue_listing_exports);
var import_jira_cloud_client = require("./jira-cloud-client");
var import_message_contract = require("./message-contract");
const SEARCH_FIELDS = "id,key,summary,issuetype,status,created,updated";
async function listJiraIssues(config, payload, clientFactory = (adapterConfig) => new import_jira_cloud_client.JiraCloudClient(adapterConfig)) {
  var _a;
  const request = (0, import_message_contract.parseListIssuesRequest)(payload);
  if (!request.ok) {
    return request;
  }
  if (typeof config.projectKey !== "string" || config.projectKey.trim().length === 0) {
    return createErrorResponse("INVALID_CONFIGURATION", "Jira project key is required.");
  }
  if (!Number.isInteger(config.defaultMaxResults) || config.defaultMaxResults < 1 || config.defaultMaxResults > 100) {
    return createErrorResponse("INVALID_CONFIGURATION", "Jira default page size must be an integer from 1 to 100.");
  }
  const params = new URLSearchParams({
    jql: `project = ${config.projectKey.trim()} ORDER BY created DESC`,
    maxResults: String((_a = request.request.maxResults) != null ? _a : config.defaultMaxResults),
    fields: SEARCH_FIELDS
  });
  if (request.request.nextPageToken !== void 0) {
    params.set("nextPageToken", request.request.nextPageToken);
  }
  try {
    const client = clientFactory(config);
    const response = await client.request(`search/jql?${params.toString()}`, {
      method: "GET",
      expectedStatus: 200
    });
    const mapped = mapSearchResponse(response);
    if (!mapped) {
      return createErrorResponse("JIRA_INVALID_RESPONSE", "Jira Cloud returned an invalid issue search response.");
    }
    return { ok: true, result: mapped };
  } catch (error) {
    if (error instanceof import_jira_cloud_client.JiraCloudClientError) {
      return createErrorResponse(error.code, error.message);
    }
    throw error;
  }
}
function mapSearchResponse(value) {
  if (!isJsonObject(value) || !Array.isArray(value.issues) || typeof value.isLast !== "boolean") {
    return void 0;
  }
  if (value.nextPageToken !== void 0 && (typeof value.nextPageToken !== "string" || value.nextPageToken.length === 0)) {
    return void 0;
  }
  if (!value.isLast && value.nextPageToken === void 0) {
    return void 0;
  }
  const issues = [];
  for (const issue of value.issues) {
    const mapped = mapIssue(issue);
    if (!mapped) {
      return void 0;
    }
    issues.push(mapped);
  }
  return {
    issues,
    isLast: value.isLast,
    ...value.nextPageToken !== void 0 ? { nextPageToken: value.nextPageToken } : {}
  };
}
function mapIssue(value) {
  if (!isJsonObject(value) || !isJsonObject(value.fields)) {
    return void 0;
  }
  if (!isNonEmptyString(value.id) || !isNonEmptyString(value.key) || !isNonEmptyString(value.fields.summary) || !isNonEmptyString(value.fields.created) || !isNonEmptyString(value.fields.updated)) {
    return void 0;
  }
  const issuetype = mapNamedReference(value.fields.issuetype);
  const status = mapNamedReference(value.fields.status);
  if (!issuetype || !status) {
    return void 0;
  }
  return {
    id: value.id,
    key: value.key,
    summary: value.fields.summary,
    issuetype,
    status,
    created: value.fields.created,
    updated: value.fields.updated
  };
}
function mapNamedReference(value) {
  if (!isJsonObject(value) || !isNonEmptyString(value.id) || !isNonEmptyString(value.name)) {
    return void 0;
  }
  return { id: value.id, name: value.name };
}
function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}
function isJsonObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function createErrorResponse(code, message) {
  return { ok: false, error: { code, message } };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  listJiraIssues
});
//# sourceMappingURL=issue-listing.js.map
