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
var message_contract_exports = {};
__export(message_contract_exports, {
  parseCreateIssueRequest: () => parseCreateIssueRequest,
  parseListIssuesRequest: () => parseListIssuesRequest,
  validateCommandRequest: () => validateCommandRequest
});
module.exports = __toCommonJS(message_contract_exports);
function parseCreateIssueRequest(payload) {
  if (!isJsonObject(payload)) {
    return createErrorResponse("INVALID_REQUEST", "The command payload must be a JSON object.");
  }
  if (typeof payload.summary !== "string" || payload.summary.trim().length === 0) {
    return createErrorResponse("INVALID_REQUEST", "createIssue requires a non-empty summary.");
  }
  if (payload.description !== void 0 && typeof payload.description !== "string") {
    return createErrorResponse("INVALID_REQUEST", "createIssue description must be a string when provided.");
  }
  const request = { ...payload, summary: payload.summary };
  if (typeof payload.description === "string") {
    request.description = payload.description;
  }
  return { ok: true, request };
}
function parseListIssuesRequest(payload) {
  if (!isJsonObject(payload)) {
    return createErrorResponse("INVALID_REQUEST", "The command payload must be a JSON object.");
  }
  if (payload.maxResults !== void 0 && (typeof payload.maxResults !== "number" || !Number.isInteger(payload.maxResults) || payload.maxResults < 1 || payload.maxResults > 100)) {
    return createErrorResponse("INVALID_REQUEST", "listIssues maxResults must be an integer from 1 to 100.");
  }
  if (payload.nextPageToken !== void 0 && (typeof payload.nextPageToken !== "string" || payload.nextPageToken.length === 0)) {
    return createErrorResponse(
      "INVALID_REQUEST",
      "listIssues nextPageToken must be a non-empty string when provided."
    );
  }
  const request = { ...payload };
  if (payload.maxResults !== void 0) {
    request.maxResults = payload.maxResults;
  }
  if (payload.nextPageToken !== void 0) {
    request.nextPageToken = payload.nextPageToken;
  }
  return { ok: true, request };
}
function validateCommandRequest(command, payload) {
  if (command === "createIssue") {
    const request = parseCreateIssueRequest(payload);
    return request.ok ? void 0 : request;
  }
  if (command === "listIssues") {
    if (!isJsonObject(payload)) {
      return createErrorResponse("INVALID_REQUEST", "The command payload must be a JSON object.");
    }
    const request = parseListIssuesRequest(payload);
    return request.ok ? void 0 : request;
  }
  return createErrorResponse("UNKNOWN_COMMAND", `Unknown Jira command: ${command}`);
}
function createErrorResponse(code, message) {
  return { ok: false, error: { code, message } };
}
function isJsonObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  parseCreateIssueRequest,
  parseListIssuesRequest,
  validateCommandRequest
});
//# sourceMappingURL=message-contract.js.map
