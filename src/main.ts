/*
 * Created with @iobroker/create-adapter v3.1.5
 */

import * as utils from "@iobroker/adapter-core";
import { createJiraIssue } from "./lib/issue-creation";
import { listJiraIssues } from "./lib/issue-listing";
import { getConfigurationErrors } from "./lib/config-validation";
import { validateCommandRequest, type JiraMessageResponse } from "./lib/message-contract";

class Jira extends utils.Adapter {
	public constructor(options: Partial<utils.AdapterOptions> = {}) {
		super({
			...options,
			name: "jira",
		});
		this.on("ready", this.onReady.bind(this));
		this.on("message", this.onMessage.bind(this));
		this.on("unload", this.onUnload.bind(this));
	}

	/**
	 * Is called when databases are connected and adapter received configuration.
	 */
	private onReady(): void {
		const errors = getConfigurationErrors(this.config);
		if (errors.length > 0) {
			this.log.warn(`Jira configuration needs attention: ${errors.join("; ")}`);
		}

	}

	private onUnload(callback: () => void): void {
		callback();
	}

	private async onMessage(obj: ioBroker.Message): Promise<void> {
		if (!obj.callback) {
			this.log.warn(`Cannot return Jira command response for ${obj.command}: no callback was provided.`);
			return;
		}

		let response: JiraMessageResponse;
		if (obj.command === "createIssue") {
			response = await createJiraIssue(this.config, obj.message);
		} else if (obj.command === "listIssues") {
			response = await listJiraIssues(this.config, obj.message);
		} else {
			response =
				validateCommandRequest(obj.command, obj.message) ??
				({ ok: false, error: { code: "UNKNOWN_COMMAND", message: `Unknown Jira command: ${obj.command}` } } as const);
		}
		this.sendTo(obj.from, obj.command, response, obj.callback);
	}
}
if (require.main !== module) {
	// Export the constructor in compact mode
	module.exports = (options: Partial<utils.AdapterOptions> | undefined) => new Jira(options);
} else {
	// otherwise start the instance directly
	(() => new Jira())();
}
