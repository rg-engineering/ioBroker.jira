import { expect } from "chai";
import { describe, it } from "mocha";
import { listJiraIssues, type JiraCloudClientFactory } from "./issue-listing";
import { JiraCloudClient } from "./jira-cloud-client";

const testConfig: ioBroker.AdapterConfig = {
	jiraSiteUrl: "https://example.atlassian.net",
	accountEmail: "user@example.com",
	apiToken: "listing-test-token",
	projectKey: "DEMO",
	issueTypeId: "10001",
	additionalFieldsJson: "{}",
	defaultMaxResults: 50,
};

describe("listJiraIssues", () => {
	it("encodes project JQL and paging parameters and maps the Cloud response", async () => {
		let requestUrl = "";
		const searchResponse = {
			issues: [
				{
					id: "10001",
					key: "DEMO-1",
					fields: {
						summary: "Adapter issue",
						issuetype: { id: "10001", name: "Bug" },
						status: { id: "3", name: "In Progress" },
						created: "2027-01-01T10:00:00.000+0000",
						updated: "2027-01-01T11:00:00.000+0000",
					},
				},
			],
			isLast: false,
			nextPageToken: "opaque token/+",
		};
		const clientFactory: JiraCloudClientFactory = config =>
			new JiraCloudClient(config, {
				fetchImpl: (input, init) => {
					requestUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
					expect(init?.method).to.equal("GET");
					return Promise.resolve(new Response(JSON.stringify(searchResponse), { status: 200 }));
				},
			});

		const result = await listJiraIssues(
			testConfig,
			{ maxResults: 25, nextPageToken: "previous token/+=" },
			clientFactory,
		);

		const url = new URL(requestUrl);
		expect(url.pathname).to.equal("/rest/api/3/search/jql");
		expect(url.searchParams.get("jql")).to.equal("project = DEMO ORDER BY created DESC");
		expect(url.searchParams.get("maxResults")).to.equal("25");
		expect(url.searchParams.get("fields")).to.equal("id,key,summary,issuetype,status,created,updated");
		expect(url.searchParams.get("nextPageToken")).to.equal("previous token/+=");
		expect(result).to.deep.equal({
			ok: true,
			result: {
				issues: [
					{
						id: "10001",
						key: "DEMO-1",
						summary: "Adapter issue",
						issuetype: { id: "10001", name: "Bug" },
						status: { id: "3", name: "In Progress" },
						created: "2027-01-01T10:00:00.000+0000",
						updated: "2027-01-01T11:00:00.000+0000",
					},
				],
				isLast: false,
				nextPageToken: "opaque token/+",
			},
		});
	});

	it("uses the configured default page size and accepts an empty final page", async () => {
		let requestUrl = "";
		const clientFactory: JiraCloudClientFactory = config =>
			new JiraCloudClient(config, {
				fetchImpl: input => {
					requestUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
					return Promise.resolve(new Response(JSON.stringify({ issues: [], isLast: true }), { status: 200 }));
				},
			});

		const result = await listJiraIssues(testConfig, {}, clientFactory);

		expect(new URL(requestUrl).searchParams.get("maxResults")).to.equal("50");
		expect(result).to.deep.equal({ ok: true, result: { issues: [], isLast: true } });
	});

	it("returns request and configuration errors without making a request", async () => {
		let requests = 0;
		const clientFactory: JiraCloudClientFactory = config =>
			new JiraCloudClient(config, {
				fetchImpl: () => {
					requests++;
					return Promise.resolve(new Response(JSON.stringify({ issues: [], isLast: true }), { status: 200 }));
				},
			});

		const invalidRequest = await listJiraIssues(testConfig, { maxResults: 101 }, clientFactory);
		const invalidConfig = await listJiraIssues({ ...testConfig, projectKey: " " }, {}, clientFactory);

		expect(invalidRequest).to.have.nested.property("error.code", "INVALID_REQUEST");
		expect(invalidConfig).to.have.nested.property("error.code", "INVALID_CONFIGURATION");
		expect(requests).to.equal(0);
	});

	it("rejects malformed paging responses and maps Jira HTTP errors", async () => {
		const malformedFactory: JiraCloudClientFactory = config =>
			new JiraCloudClient(config, {
				fetchImpl: () =>
					Promise.resolve(new Response(JSON.stringify({ issues: [], isLast: false }), { status: 200 })),
			});
		const malformed = await listJiraIssues(testConfig, {}, malformedFactory);
		expect(malformed).to.have.nested.property("error.code", "JIRA_INVALID_RESPONSE");

		const rejectedFactory: JiraCloudClientFactory = config =>
			new JiraCloudClient(config, {
				fetchImpl: () => Promise.resolve(new Response(JSON.stringify({ message: "secret" }), { status: 403 })),
			});
		const rejected = await listJiraIssues(testConfig, {}, rejectedFactory);
		expect(rejected).to.have.nested.property("error.code", "JIRA_PERMISSION_ERROR");
	});
});
