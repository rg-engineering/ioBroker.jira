import { expect } from "chai";
import { describe, it } from "mocha";
import { createJiraIssue, type JiraCloudClientFactory } from "./issue-creation";
import { JiraCloudClient } from "./jira-cloud-client";

const testToken = "issue-test-token";
const testConfig: ioBroker.AdapterConfig = {
    jiraSiteUrl: "https://example.atlassian.net",
    accountEmail: "user@example.com",
    apiToken: testToken,
    projectKey: "DEMO",
    issueTypeId: "10001",
    additionalFieldsJson: '{"priority":{"id":"2"},"components":[{"id":"10"}]}',
    defaultMaxResults: 50,
};
const createdIssue = {
    id: "10001",
    key: "DEMO-1",
    self: "https://example.atlassian.net/rest/api/3/issue/10001",
};

describe("createJiraIssue", () => {
    it("maps configured fields and request fields, converts description to ADF, and validates the created issue", async () => {
        let requestUrl = "";
        let requestInit: RequestInit | undefined;
        const clientFactory: JiraCloudClientFactory = config =>
            new JiraCloudClient(config, {
                fetchImpl: (input, init) => {
                    requestUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
                    requestInit = init;
                    return Promise.resolve(new Response(JSON.stringify(createdIssue), { status: 201 }));
                },
            });

        const result = await createJiraIssue(
            testConfig,
            {
                summary: "  New adapter issue  ",
                description: "First line\r\nSecond line",
                labels: ["ioBroker"],
                priority: { id: "3" },
            },
            clientFactory,
        );

        expect(requestUrl).to.equal("https://example.atlassian.net/rest/api/3/issue");
        expect(requestInit?.method).to.equal("POST");
        expect(requestInit?.redirect).to.equal("error");
        const requestBody = requestInit?.body;
        expect(requestBody).to.be.a("string");
        if (typeof requestBody !== "string") {
            throw new Error("Expected a serialized JSON request body.");
        }
        const body = JSON.parse(requestBody) as { fields: Record<string, unknown> };
        expect(body.fields).to.deep.equal({
            labels: ["ioBroker"],
            priority: { id: "2" },
            components: [{ id: "10" }],
            project: { key: "DEMO" },
            issuetype: { id: "10001" },
            summary: "New adapter issue",
            description: {
                type: "doc",
                version: 1,
                content: [
                    { type: "paragraph", content: [{ type: "text", text: "First line" }] },
                    { type: "paragraph", content: [{ type: "text", text: "Second line" }] },
                ],
            },
        });
        expect(result).to.deep.equal({ ok: true, result: createdIssue });
    });

    it("returns explicit request and configuration errors without making a request", async () => {
        let requests = 0;
        const clientFactory: JiraCloudClientFactory = config =>
            new JiraCloudClient(config, {
                fetchImpl: () => {
                    requests++;
                    return Promise.resolve(new Response(JSON.stringify(createdIssue), { status: 201 }));
                },
            });

        const invalidSummary = await createJiraIssue(testConfig, { summary: " " }, clientFactory);
        const invalidExtraField = await createJiraIssue(testConfig, { summary: "Issue", project: { key: "OTHER" } }, clientFactory);
        const invalidConfiguredFields = await createJiraIssue(
            { ...testConfig, additionalFieldsJson: "[]" },
            { summary: "Issue" },
            clientFactory,
        );

        expect(invalidSummary).to.have.nested.property("error.code", "INVALID_REQUEST");
        expect(invalidExtraField).to.have.nested.property("error.code", "INVALID_REQUEST");
        expect(invalidConfiguredFields).to.have.nested.property("error.code", "INVALID_CONFIGURATION");
        expect(requests).to.equal(0);
    });

    it("returns mapped Jira errors and rejects malformed create responses", async () => {
        const rejectedFactory: JiraCloudClientFactory = config =>
            new JiraCloudClient(config, {
                fetchImpl: () => Promise.resolve(new Response(JSON.stringify({ message: testToken }), { status: 400 })),
            });
        const rejected = await createJiraIssue(testConfig, { summary: "Issue" }, rejectedFactory);
        expect(rejected).to.have.nested.property("error.code", "JIRA_VALIDATION_ERROR");
        expect(JSON.stringify(rejected)).not.to.contain(testToken);

        const malformedFactory: JiraCloudClientFactory = config =>
            new JiraCloudClient(config, {
                fetchImpl: () => Promise.resolve(new Response(JSON.stringify({ id: "10001", key: "DEMO-1", self: "https://other.example/issue" }), { status: 201 })),
            });
        const malformed = await createJiraIssue(testConfig, { summary: "Issue" }, malformedFactory);
        expect(malformed).to.have.nested.property("error.code", "JIRA_INVALID_RESPONSE");
    });
});
