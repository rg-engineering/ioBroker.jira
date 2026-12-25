/**
 * Returns configuration errors without including configured credentials.
 *
 * @param config Adapter configuration to validate.
 */
export function getConfigurationErrors(config: ioBroker.AdapterConfig): string[] {
	const errors: string[] = [];

	if (typeof config.jiraSiteUrl !== "string" || config.jiraSiteUrl.trim().length === 0) {
		errors.push("Jira site URL is required");
	} else {
		try {
			const siteUrl = new URL(config.jiraSiteUrl);
			if (
				siteUrl.protocol !== "https:" ||
				!siteUrl.hostname ||
				siteUrl.pathname !== "/" ||
				siteUrl.username ||
				siteUrl.password ||
				siteUrl.search ||
				siteUrl.hash
			) {
				errors.push("Jira site URL must be an HTTPS Cloud site URL without a path or credentials");
			}
		} catch {
			errors.push("Jira site URL must be a valid HTTPS URL");
		}
	}

	if (typeof config.accountEmail !== "string" || config.accountEmail.trim().length === 0) {
		errors.push("Atlassian account email is required");
	}
	if (typeof config.apiToken !== "string" || config.apiToken.length === 0) {
		errors.push("Jira API token is required");
	}
	if (typeof config.projectKey !== "string" || config.projectKey.trim().length === 0) {
		errors.push("Jira project key is required");
	}
	if (typeof config.issueTypeId !== "string" || config.issueTypeId.trim().length === 0) {
		errors.push("Jira issue type ID is required");
	}
	if (!Number.isInteger(config.defaultMaxResults) || config.defaultMaxResults < 1 || config.defaultMaxResults > 100) {
		errors.push("Default page size must be an integer from 1 to 100");
	}

	if (typeof config.additionalFieldsJson !== "string") {
		errors.push("Additional Jira fields must be entered as a JSON object");
	} else {
		try {
			const additionalFields: unknown = JSON.parse(config.additionalFieldsJson);
			if (!isJsonObject(additionalFields)) {
				errors.push("Additional Jira fields must be a JSON object");
			}
		} catch {
			errors.push("Additional Jira fields contain invalid JSON");
		}
	}

	return errors;
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
