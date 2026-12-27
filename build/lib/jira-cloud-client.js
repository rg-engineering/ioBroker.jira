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
var jira_cloud_client_exports = {};
__export(jira_cloud_client_exports, {
  JiraCloudClient: () => JiraCloudClient,
  JiraCloudClientError: () => JiraCloudClientError
});
module.exports = __toCommonJS(jira_cloud_client_exports);
class JiraCloudClientError extends Error {
  constructor(code, message, statusCode) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.name = "JiraCloudClientError";
  }
}
const DEFAULT_TIMEOUT_MS = 15e3;
const JIRA_API_PATH = "/rest/api/3/";
class JiraCloudClient {
  apiBaseUrl;
  authorizationHeader;
  fetchImpl;
  timeoutMs;
  constructor(config, options = {}) {
    var _a, _b;
    if (typeof config.jiraSiteUrl !== "string" || typeof config.accountEmail !== "string" || typeof config.apiToken !== "string" || config.accountEmail.trim().length === 0 || config.apiToken.trim().length === 0 || /[\r\n]/.test(config.accountEmail) || /[\r\n]/.test(config.apiToken)) {
      throw new JiraCloudClientError(
        "INVALID_CONFIGURATION",
        "Jira Cloud site URL, account email, and API token are required."
      );
    }
    let siteUrl;
    try {
      siteUrl = new URL(config.jiraSiteUrl);
    } catch {
      throw new JiraCloudClientError("INVALID_CONFIGURATION", "Jira Cloud site URL must be a valid HTTPS URL.");
    }
    if (siteUrl.protocol !== "https:" || !siteUrl.hostname || siteUrl.pathname !== "/" || siteUrl.username || siteUrl.password || siteUrl.search || siteUrl.hash) {
      throw new JiraCloudClientError(
        "INVALID_CONFIGURATION",
        "Jira Cloud site URL must be HTTPS and must not contain a path or credentials."
      );
    }
    this.apiBaseUrl = new URL(JIRA_API_PATH, siteUrl.origin);
    this.authorizationHeader = `Basic ${Buffer.from(`${config.accountEmail.trim()}:${config.apiToken}`, "utf8").toString("base64")}`;
    this.fetchImpl = (_a = options.fetchImpl) != null ? _a : globalThis.fetch;
    this.timeoutMs = (_b = options.timeoutMs) != null ? _b : DEFAULT_TIMEOUT_MS;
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
  async request(path, options = {}) {
    var _a;
    const url = this.resolveUrl(path);
    const method = (_a = options.method) != null ? _a : "GET";
    if (options.expectedStatus !== void 0 && (!Number.isInteger(options.expectedStatus) || options.expectedStatus < 200 || options.expectedStatus > 599)) {
      throw new JiraCloudClientError("INVALID_REQUEST", "Expected HTTP status must be an integer from 200 to 599.");
    }
    const hasBody = options.body !== void 0;
    if (method === "GET" && hasBody) {
      throw new JiraCloudClientError("INVALID_REQUEST", "GET requests cannot include a JSON body.");
    }
    let body;
    if (hasBody) {
      try {
        body = JSON.stringify(options.body);
      } catch {
        throw new JiraCloudClientError("INVALID_REQUEST", "Jira request body must be JSON serializable.");
      }
      if (body === void 0) {
        throw new JiraCloudClientError("INVALID_REQUEST", "Jira request body must be JSON serializable.");
      }
    }
    const headers = new Headers({
      Accept: "application/json",
      Authorization: this.authorizationHeader
    });
    if (hasBody) {
      headers.set("Content-Type", "application/json");
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      let response;
      try {
        response = await this.fetchImpl(url, {
          method,
          headers,
          body,
          signal: controller.signal,
          redirect: "error"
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
      if (options.expectedStatus !== void 0 && response.status !== options.expectedStatus) {
        await this.discardResponseBody(response, controller.signal);
        throw new JiraCloudClientError(
          "JIRA_UNEXPECTED_STATUS",
          `Expected HTTP ${options.expectedStatus} from Jira Cloud but received HTTP ${response.status}.`,
          response.status
        );
      }
      if (response.status === 204) {
        return void 0;
      }
      let responseText;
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
        return JSON.parse(responseText);
      } catch {
        throw new JiraCloudClientError("JIRA_INVALID_RESPONSE", "Jira Cloud returned invalid JSON.");
      }
    } finally {
      clearTimeout(timer);
    }
  }
  resolveUrl(path) {
    if (typeof path !== "string" || path.trim().length === 0 || path !== path.trim() || path.startsWith("/") || path.includes("\\") || path.includes("#")) {
      throw new JiraCloudClientError("INVALID_REQUEST", "Jira API path must be a relative API v3 path.");
    }
    let url;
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
  async discardResponseBody(response, signal) {
    var _a;
    try {
      await ((_a = response.body) == null ? void 0 : _a.cancel());
    } catch {
      if (signal.aborted) {
        throw this.timeoutError();
      }
      throw this.networkError();
    }
  }
  httpError(statusCode) {
    const messages = {
      400: ["JIRA_VALIDATION_ERROR", "Jira Cloud rejected the request (HTTP 400)."],
      401: ["JIRA_AUTHENTICATION_ERROR", "Jira Cloud authentication failed (HTTP 401)."],
      403: ["JIRA_PERMISSION_ERROR", "Jira Cloud denied access (HTTP 403)."],
      404: ["JIRA_NOT_FOUND", "The requested Jira Cloud resource was not found (HTTP 404)."],
      429: ["JIRA_RATE_LIMITED", "Jira Cloud rate limit was reached (HTTP 429)."]
    };
    const knownError = messages[statusCode];
    if (knownError) {
      return new JiraCloudClientError(knownError[0], knownError[1], statusCode);
    }
    if (statusCode >= 500) {
      return new JiraCloudClientError(
        "JIRA_SERVER_ERROR",
        `Jira Cloud returned a server error (HTTP ${statusCode}).`,
        statusCode
      );
    }
    return new JiraCloudClientError(
      "JIRA_HTTP_ERROR",
      `Jira Cloud returned an HTTP error (${statusCode}).`,
      statusCode
    );
  }
  timeoutError() {
    return new JiraCloudClientError("JIRA_TIMEOUT", "The Jira Cloud request timed out.");
  }
  networkError() {
    return new JiraCloudClientError("JIRA_NETWORK_ERROR", "The Jira Cloud request failed due to a network error.");
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  JiraCloudClient,
  JiraCloudClientError
});
//# sourceMappingURL=jira-cloud-client.js.map
