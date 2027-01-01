![Logo](admin/jira.png)
# ioBroker.jira

[![NPM version](https://img.shields.io/npm/v/iobroker.jira.svg)](https://www.npmjs.com/package/iobroker.jira)
[![Downloads](https://img.shields.io/npm/dm/iobroker.jira.svg)](https://www.npmjs.com/package/iobroker.jira)
![Number of Installations](https://iobroker.live/badges/jira-installed.svg)
![Current version in stable repository](https://iobroker.live/badges/jira-stable.svg)
[![NPM](https://nodei.co/npm/iobroker.jira.png?downloads=true)](https://nodei.co/npm/iobroker.jira/)

**Tests:** ![Test and Release](https://github.com/rg-engineering/ioBroker.jira/workflows/Test%20and%20Release/badge.svg)
![GitHub license](https://img.shields.io/github/license/rg-engineering/ioBroker.jira?style=flat-square)
![GitHub issues](https://img.shields.io/github/issues/rg-engineering/ioBroker.jira?logo=github&style=flat-square)

This adapter connects ioBroker to a Jira Cloud site by Atlassian. It uses Jira Cloud REST API v3 and provides message commands to create issues and list issues from one configured project.

The adapter currently does not create ioBroker states for Jira issues. Commands are sent through the ioBroker message API and return a structured JSON response.

## General functionality

The adapter uses one Jira Cloud site, account email, API token, project key, and issue type ID per ioBroker instance.

The supported commands are:

* `createIssue`: creates a Jira issue in the configured project with the configured issue type.
* `listIssues`: lists issues from the configured project, ordered by creation date descending.

Both commands return a response with:

```json
{
  "ok": true,
  "result": {}
}
```

On an error, the response has this structure:

```json
{
  "ok": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Description of the error"
  }
}
```

## Configuration

Create or edit an adapter instance in ioBroker Admin and configure the following values.

| Setting | Description |
| --- | --- |
| Jira Cloud site URL | The HTTPS URL of your Jira Cloud site, for example `https://example.atlassian.net`. A path, credentials, query, or fragment is not allowed. |
| Atlassian account email | Email address of the Atlassian account used for API authentication. |
| API token | Atlassian API token for the account. The token is stored as a protected and encrypted native value. |
| Jira project key | Project key used by `createIssue` and `listIssues`, for example `DEMO`. |
| Issue type ID | Numeric Jira issue type ID used for newly created issues, for example `10001`. |
| Additional required fields (JSON) | JSON object containing additional Jira field IDs and values required by the configured issue type or project. |
| Default page size | Default number of issues requested by `listIssues` when `maxResults` is omitted. Must be between 1 and 100. |

The Jira site URL must be a valid HTTPS Cloud site URL without a path or credentials. The account email, API token, project key, and issue type ID are required. Additional fields must be a valid JSON object.

Example additional fields:

```json
{
  "priority": {
    "id": "3"
  },
  "labels": [
    "ioBroker"
  ],
  "components": [
    {
      "id": "10"
    }
  ]
}
```

Additional fields are merged into the Jira issue fields. They can set fields such as priority, labels, or components. They cannot override `project`, `issuetype`, `summary`, or `description`.

## Usage

The commands are available through the ioBroker message API. The examples use JavaScript and `sendTo`.

### Create an issue

The `createIssue` payload requires a non-empty `summary`. `description` is optional and is converted to Jira Atlassian Document Format (ADF). Any other top-level fields are treated as Jira field IDs and values.

```javascript
sendTo("jira.0", "createIssue", {
    summary: "New ioBroker issue",
    description: "First line\nSecond line",
    labels: ["ioBroker"],
    priority: { id: "3" }
}, result => {
    if (result.ok) {
        console.log(result.result);
    } else {
        console.error(result.error);
    }
});
```

Successful issue creation returns:

```json
{
  "ok": true,
  "result": {
    "id": "10001",
    "key": "DEMO-1",
    "self": "https://example.atlassian.net/rest/api/3/issue/10001"
  }
}
```

The configured project key and issue type ID are always used. A command payload cannot override `project`, `issuetype`, nested `fields`, or other reserved Jira fields.

### List issues

The `listIssues` payload is optional. `maxResults` can be an integer from 1 to 100. If omitted, the configured default page size is used.

```javascript
sendTo("jira.0", "listIssues", {
    maxResults: 50
}, result => {
    if (result.ok) {
        console.log(result.result);
    } else {
        console.error(result.error);
    }
});
```

The result contains the issues, `isLast`, and, when another page is available, `nextPageToken`.

```json
{
  "ok": true,
  "result": {
    "issues": [
      {
        "id": "10001",
        "key": "DEMO-1",
        "summary": "New ioBroker issue",
        "issuetype": {
          "id": "10001",
          "name": "Bug"
        },
        "status": {
          "id": "3",
          "name": "In Progress"
        },
        "created": "2027-01-01T10:00:00.000+0000",
        "updated": "2027-01-01T11:00:00.000+0000"
      }
    ],
    "isLast": false,
    "nextPageToken": "<opaque token returned by Jira>"
  }
}
```

For the next page, pass the opaque `nextPageToken` returned by the previous response:

```javascript
sendTo("jira.0", "listIssues", {
    maxResults: 50,
    nextPageToken: "<opaque token returned by Jira>"
}, result => {
    console.log(result);
});
```

The search is restricted to the configured project and uses `ORDER BY created DESC`. The returned issue fields are `id`, `key`, `summary`, `issuetype`, `status`, `created`, and `updated`.

## Limits and known issues

* The adapter supports Jira Cloud only. Jira Server or Jira Data Center URLs are not supported.
* The adapter uses Jira Cloud REST API v3.
* The adapter currently supports one Jira Cloud site and one project per ioBroker instance.
* The adapter does not create states for Jira issues.
* `createIssue` requires the configured project key and issue type ID. Additional fields required by Jira must be supplied in the adapter configuration.
* `listIssues` uses Jira's opaque pagination token. The token must be passed unchanged to the next request.
* Jira API authentication, permissions, project configuration, issue type configuration, field IDs, required fields, and Jira Cloud rate limits can cause command errors. Error responses contain an error code and message.

Please report bugs or request features at [GitHub Issues](https://github.com/rg-engineering/ioBroker.jira/issues).

## Changelog

<!--
  Placeholder for the next version (at the beginning of the line):
  ### **WORK IN PROGRESS**
-->

### **WORK IN PROGRESS**
* (Rene) initial release

## License

MIT License

Copyright (c) 2026 Rene <info@rg-engineering.eu>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
