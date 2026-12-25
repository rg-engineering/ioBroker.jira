// This file extends the AdapterConfig type from "@iobroker/types"
declare global {
	namespace ioBroker {
		interface AdapterConfig {
			jiraSiteUrl: string;
			accountEmail: string;
			apiToken: string;
			projectKey: string;
			issueTypeId: string;
			additionalFieldsJson: string;
			defaultMaxResults: number;
		}
	}
}

export {};