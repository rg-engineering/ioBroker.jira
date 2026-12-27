import { expect } from "chai";
import { describe, it } from "mocha";
import { getConfigurationErrors } from "./lib/config-validation";
import { createMessageResponse } from "./lib/message-contract";

describe("Jira message contract", () => {
	it("validates listIssues pagination and keeps listing unimplemented", () => {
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

	it("returns concrete errors for unknown commands and malformed requests", () => {
		expect(createMessageResponse("deleteIssue", {})).to.have.nested.property("error.code", "UNKNOWN_COMMAND");
		expect(createMessageResponse("listIssues", null)).to.have.nested.property("error.code", "INVALID_REQUEST");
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
