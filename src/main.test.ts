import { expect } from "chai";
import { describe, it } from "mocha";
import { getConfigurationErrors } from "./lib/config-validation";
import { createMessageResponse } from "./lib/message-contract";

describe("Jira message contract", () => {
	it("accepts extensible createIssue fields but reports that API execution is not implemented", () => {
		const response = createMessageResponse("createIssue", {
			summary: "Adapter issue",
			description: "Details",
			labels: ["ioBroker"],
		});

		expect(response).to.deep.equal({
			ok: false,
			error: { code: "NOT_IMPLEMENTED", message: "Jira API operations are not implemented yet." },
		});
	});

	it("returns a concrete error when createIssue has no non-empty summary", () => {
		const response = createMessageResponse("createIssue", { summary: "  " });

		expect(response).to.deep.equal({
			ok: false,
			error: { code: "INVALID_REQUEST", message: "createIssue requires a non-empty summary." },
		});
	});

	it("validates listIssues pagination while accepting additional request fields", () => {
		const validResponse = createMessageResponse("listIssues", {
			maxResults: 100,
			nextPageToken: "next-page",
			requestMetadata: { caller: "ioBroker" },
		});
		const invalidResponse = createMessageResponse("listIssues", { maxResults: 101 });
		const invalidStringResponse = createMessageResponse("listIssues", { maxResults: "10" });

		expect(validResponse).to.have.nested.property("error.code", "NOT_IMPLEMENTED");
		expect(invalidResponse).to.have.nested.property("error.code", "INVALID_REQUEST");
		expect(invalidStringResponse).to.have.nested.property("error.code", "INVALID_REQUEST");
	});

	it("returns a concrete error for unknown commands and non-object payloads", () => {
		expect(createMessageResponse("deleteIssue", {})).to.have.nested.property("error.code", "UNKNOWN_COMMAND");
		expect(createMessageResponse("createIssue", null)).to.have.nested.property("error.code", "INVALID_REQUEST");
	});
});

describe("Jira configuration validation", () => {
	const validConfig: ioBroker.AdapterConfig = {
		jiraSiteUrl: "https://example.atlassian.net",
		accountEmail: "user@example.com",
		apiToken: "secret-token",
		projectKey: "DEMO",
		issueTypeId: "10001",
		additionalFieldsJson: '{"labels":["ioBroker"]}',
		defaultMaxResults: 50,
	};

	it("accepts a complete Jira Cloud configuration", () => {
		expect(getConfigurationErrors(validConfig)).to.deep.equal([]);
	});

	it("rejects unsafe site URLs, malformed additional fields, and out-of-range page sizes", () => {
		const errors = getConfigurationErrors({
			...validConfig,
			jiraSiteUrl: "http://example.atlassian.net",
			additionalFieldsJson: "[]",
			defaultMaxResults: 0,
		});
		const cloudPathErrors = getConfigurationErrors({
			...validConfig,
			jiraSiteUrl: "https://example.atlassian.net/jira",
		});

		expect(errors).to.have.length(3);
		expect(errors.join(" ")).not.to.contain("secret-token");
		expect(cloudPathErrors).to.have.length(1);
	});
});
