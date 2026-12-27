import { expect } from "chai";
import { describe, it } from "mocha";
import { JiraCloudClient, JiraCloudClientError } from "./jira-cloud-client";

const testToken = "unit-test-token";
const testConfig: ioBroker.AdapterConfig = {
	jiraSiteUrl: "https://example.atlassian.net",
	accountEmail: "user@example.com",
	apiToken: testToken,
	projectKey: "DEMO",
	issueTypeId: "10001",
	additionalFieldsJson: "{}",
	defaultMaxResults: 50,
};

describe("JiraCloudClient", () => {
	it("sends API v3 JSON with per-instance Basic Auth", async () => {
		let requestedUrl = "";
		let requestInit: RequestInit | undefined;
		const client = new JiraCloudClient(testConfig, {
			fetchImpl: (input, init) => {
				requestedUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
				requestInit = init;
				return Promise.resolve(new Response('{"created":true}', { status: 201 }));
			},
		});

		const result = await client.request<{ created: boolean }>("probe", {
			method: "POST",
			body: { value: "test" },
		});

		expect(requestedUrl).to.equal("https://example.atlassian.net/rest/api/3/probe");
		const headers = new Headers(requestInit?.headers);
		expect(headers.get("Accept")).to.equal("application/json");
		expect(headers.get("Content-Type")).to.equal("application/json");
		expect(headers.get("Authorization")).to.equal(
			`Basic ${Buffer.from(`user@example.com:${testToken}`).toString("base64")}`,
		);
		expect(requestInit?.body).to.equal('{"value":"test"}');
		expect(result).to.deep.equal({ created: true });
	});

	it("maps Jira HTTP failures to concrete errors without exposing response contents", async () => {
		const statusCases: Array<[number, string]> = [
			[400, "JIRA_VALIDATION_ERROR"],
			[401, "JIRA_AUTHENTICATION_ERROR"],
			[403, "JIRA_PERMISSION_ERROR"],
			[404, "JIRA_NOT_FOUND"],
			[429, "JIRA_RATE_LIMITED"],
			[503, "JIRA_SERVER_ERROR"],
		];

		for (const [status, code] of statusCases) {
			const client = new JiraCloudClient(testConfig, {
				fetchImpl: () => Promise.resolve(new Response(JSON.stringify({ error: testToken }), { status })),
			});
			const error = await expectClientError(client.request("probe"), code, status);
			expect(error.message).not.to.contain(testToken);
		}
	});

	it("rejects invalid response JSON but accepts a no-content response", async () => {
		const invalidClient = new JiraCloudClient(testConfig, {
			fetchImpl: () => Promise.resolve(new Response("not-json", { status: 200 })),
		});
		const emptyClient = new JiraCloudClient(testConfig, {
			fetchImpl: () => Promise.resolve(new Response(null, { status: 204 })),
		});
		const unexpectedStatusClient = new JiraCloudClient(testConfig, {
			fetchImpl: () => Promise.resolve(new Response("{}", { status: 200 })),
		});

		await expectClientError(invalidClient.request("probe"), "JIRA_INVALID_RESPONSE");
		expect(await emptyClient.request("probe")).to.equal(undefined);
		await expectClientError(
			unexpectedStatusClient.request("probe", { method: "POST", expectedStatus: 201, body: {} }),
			"JIRA_UNEXPECTED_STATUS",
			200,
		);
	});

	it("rejects paths outside API v3 and non-Cloud site URLs", async () => {
		const client = new JiraCloudClient(testConfig);
		await expectClientError(client.request("../issue"), "INVALID_REQUEST");
		await expectClientError(client.request("http://["), "INVALID_REQUEST");
		await expectClientError(client.request("probe", { method: "GET", body: {} }), "INVALID_REQUEST");
		expect(
			() => new JiraCloudClient({ ...testConfig, jiraSiteUrl: "https://example.atlassian.net/jira" }),
		).to.throw(JiraCloudClientError);
	});

	it("maps network failures and request timeouts without exposing credentials", async () => {
		const networkClient = new JiraCloudClient(testConfig, {
			fetchImpl: () => Promise.reject(new Error(testToken)),
		});
		const networkError = await expectClientError(networkClient.request("probe"), "JIRA_NETWORK_ERROR");
		expect(networkError.message).not.to.contain(testToken);

		const timeoutClient = new JiraCloudClient(testConfig, {
			timeoutMs: 5,
			fetchImpl: async (_input, init) =>
				new Promise<Response>((_resolve, reject) => {
					init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
				}),
		});
		await expectClientError(timeoutClient.request("probe"), "JIRA_TIMEOUT");
	});
});

async function expectClientError(
	request: Promise<unknown>,
	code: string,
	statusCode?: number,
): Promise<JiraCloudClientError> {
	let caught: unknown;
	try {
		await request;
	} catch (error) {
		caught = error;
	}
	if (!(caught instanceof JiraCloudClientError)) {
		throw new Error(`Expected JiraCloudClientError with code ${code}.`);
	}
	expect(caught.code).to.equal(code);
	if (statusCode !== undefined) {
		expect(caught.statusCode).to.equal(statusCode);
	}
	return caught;
}
