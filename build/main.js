"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var utils = __toESM(require("@iobroker/adapter-core"));
var import_issue_creation = require("./lib/issue-creation");
var import_config_validation = require("./lib/config-validation");
var import_message_contract = require("./lib/message-contract");
class Jira extends utils.Adapter {
  constructor(options = {}) {
    super({
      ...options,
      name: "jira"
    });
    this.on("ready", this.onReady.bind(this));
    this.on("message", this.onMessage.bind(this));
    this.on("unload", this.onUnload.bind(this));
  }
  /**
   * Is called when databases are connected and adapter received configuration.
   */
  onReady() {
    const errors = (0, import_config_validation.getConfigurationErrors)(this.config);
    if (errors.length > 0) {
      this.log.warn(`Jira configuration needs attention: ${errors.join("; ")}`);
    }
    this.log.info("Jira issue listing is not implemented yet.");
  }
  onUnload(callback) {
    callback();
  }
  async onMessage(obj) {
    if (!obj.callback) {
      this.log.warn(`Cannot return Jira command response for ${obj.command}: no callback was provided.`);
      return;
    }
    const response = obj.command === "createIssue" ? await (0, import_issue_creation.createJiraIssue)(this.config, obj.message) : (0, import_message_contract.createMessageResponse)(obj.command, obj.message);
    this.sendTo(obj.from, obj.command, response, obj.callback);
  }
}
if (require.main !== module) {
  module.exports = (options) => new Jira(options);
} else {
  (() => new Jira())();
}
//# sourceMappingURL=main.js.map
