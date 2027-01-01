# Azure DevOps connection

How the app connects to Azure DevOps, what it reads and what it writes. The steps with screenshots are in the [User guide](USER-GUIDE.md).

## Connect

1. In Azure DevOps, open User settings → Personal access tokens and create a token (PAT) for your organization. Scope: **Work Items → Read**, or **Read & Write** when you create or change work items from the app. Set the expiry your organization allows.
2. In the app, open **My settings → Connections**, enter the token for its server and save it. There is one PAT per server; every connection on that server uses it (CON-257, CON-260). Get started asks for it at the first start.
3. The connections come from the team's Stream mapping in Git. The app fetches them at the start and with **↻ Refresh**.

The PAT stays in this browser or desktop app. It is never in the app data, a backup, an audit record or Git. Anyone who can use the browser profile can use the saved token. Never paste it in a chat, a URL, a repository or a GitHub Actions variable. Removing it here does not revoke it: revoke it in Azure DevOps.

## What a fetch reads

- **Time Writing (QMS-0025) without a query:** the team's area paths, every work item in them, and their parents (FET-01).
- **Time Writing with a query:** the query's results and their parents (FET-02).
- Work items are read at most 200 at a time. If one batch fails, nothing of that fetch is imported (FET-03).
- A fetch that returns nothing keeps the saved items and shows the empty result as a preview (FET-05).

The **Backlogs** page shows Epics, Features, User Stories and Tasks by their real parent links. A matching item keeps its parents in view.

## Creating Features

**New Feature** starts with the Parent Epic; the rest of the form then appears (BKL-63). Its fields, title, Definition of Done and User Stories come from the setup of that Epic (Admin → Feature setup), else from All Epics (BKL-26). Nothing else is built in.

- The Feature and its User Stories take the Area Path of the Epic. The PI and Sprint come from the project's iterations.
- The optional story **Review of Deliverables** is ticked at first.
- A month Task is named `<Month YYYY> | <Feature>`, under the person's story `<Feature> - Time Writing`. A month Task the person already has is used again, never made twice (BKL-28). New ones are created in the current Sprint; at the project root only when no Sprint is found (BKL-60).

Every item is read back after it is created. Several items cannot be created in one step: Azure DevOps has no such transaction. If a later one fails, the app keeps and names what was made, and **Complete Feature children** adds the rest. The app does not repeat a create request by itself: after a lost answer, look in Azure DevOps first.

## Changes the app makes by itself

Two background jobs write to Azure DevOps without a button. Both write only to the Time Writing connection on dev.azure.com, with the PAT of the person whose app runs them (**Work Items → Read & Write**). They use the same State / Iteration Path change as the buttons (`update-work-item`: a JSON Patch of `System.State` or `System.IterationPath`, read back). The same guards apply: rights, View as, the synthetic sample, and dev.azure.com only in the web app and the desktop proxy. The jobs are:

- **Month Task states** (ACT-26): the person's own month Tasks, their Time Writing story and Feature.
- **DP milestone Sprints** (DMS-01…DMS-19; Off until switched on in Admin → Streams → Bulk creation): the milestone User Stories — PRD, SFV, DT, IQOQ — under the Feature matched to each DP release, of every assignee. It writes the **Iteration Path** (the Sprint that holds the milestone's done day, or the last Sprint before it) and, for PRD, SFV and DT, the **State** (New → Active → Closed); an IQOQ story is only moved. It needs the roles' rights *Change the state*, *Move to another Sprint or PI* and *DP milestone Sprints*. Reads: the DP query's rows as already fetched, the iterations of the Time Writing connection with their dates, and the planned User Stories with their Tasks again before writing (`workitemsbatch`). The DP server is only read and never gets another server's PAT. No new host, request kind or PAT scope. It has not been tried against a live organisation (LIM-431): a process rule that refuses the close or a finished Sprint is reported per User Story in Background jobs.

## Web and desktop transport

The web app sends HTTPS requests directly to `dev.azure.com`; organization/network/browser restrictions can block cross-origin requests. The desktop package uses a narrow preload/IPC bridge for source reads and explicitly requested Feature creation. Neither mode sends tokens through GitHub. Requests do not follow redirects with credentials; errors are shown without logging tokens.

**Discussions (comments).** The Edit form (BKL-20) and **PI Review** (PIR-05) read a work item's comments with `GET {collection}/{project}/_apis/wit/workItems/{id}/comments?api-version=7.1-preview.4&order=desc&$top=200`, a preview API on dev.azure.com. When the answer carries a `continuationToken`, the next page is read by sending it back URL-encoded as `&continuationToken=…`, until no token comes back or 1,000 comments are read. The PAT needs **Work Items → Read** only (adding a comment from the Edit form needs Read & Write). The desktop proxy accepts the token on this read only, as a text of at most 2,048 characters, on the same fixed host and path (DSK-11). An HTTP 429 answer is reported with its Retry-After seconds; PI Review's Read all Discussions waits that long (at most 60 s) and tries once more. The comment HTML is turned into plain text before it is shown (a list as one line per item); no HTML is rendered. A comment is added with `POST …/comments?api-version=7.1-preview.4` and the body `{ "text": … }`. The text is escaped, with line breaks as `<br>`. Only a PI review (PIR-14) may hold the app's own nested list: `<ul>`, `<ol>`, `<li>` and `<p>` without attributes. The web app and the desktop proxy check it against that allowlist before sending (SM-183). The API's `format` parameter is not sent: the text is taken as HTML, as Azure DevOps returns the comments it stores (LIM-98).

Saved source records use the existing app store: local browser/device storage; shared setup goes to the Git data repository. Azure DevOps connectivity does not by itself centralize planning data or enforce app roles.

## What the app does not derive

The app reads Azure Boards work items, not Azure Pipelines deployments. An Epic is not taken as a release. Types and states are kept as they are; missing dates are not filled in. The close date comes from the State Change Date or the item's history (FET-24).

## Sharing connections and data through Git

With Git storage connected (My settings → Connections), saving the Stream mapping (Admin → Streams) or **Admin → Data & history → Connections in Git** writes the connection setup (names, view names, queries, URLs, roles — never PATs) to `azure-views.json` in the data repository. Every app that connects to the same repository takes it as its default at start: missing connections are added, unchanged ones follow Git, ones changed locally are kept; **Restore from Git** brings a connection back to Git's version. A restored connection without a PAT shows the data saved to Git (view only) until a PAT is entered. A PAT typed for the restore is for **one server**, chosen or confirmed in **Server of this PAT** next to it; connections on other servers stay without a PAT (CON-141).

Since CON-119 `azure-views.json` (the Streams file) holds the **Stream mapping only** (Time Writing, the streams, DP's data sets). Each person's **Other views** are kept in their own file, `other-views/<work email>.json` (never a PAT), and only that person's app loads them. The Other views of an older shared setup wait in `other-views/unassigned.json` until an admin assigns them (Admin → Data & history → Other views → Unassigned Other views). When the Streams file changes, every app asks once to **Load everything from Git** (GIT-29).

Every fresh fetch of an on-prem stream connection is saved automatically to `azure-data/<connection>.json`, and of your own Other view to your own folder `other-views/<your work email>/<view>.json` (also when the data is unchanged — the fetch time is new; needs a Git token that can write). The web app loads it at start and then fetches the on-prem streams itself when a PAT is saved in that browser and the server answers (FET-29). Each on-prem view has **Load from Git**, and a fetch that fails or has no PAT falls back to it.

A server that moved: **My settings → Connections → Edit…** changes its address for every connection on it (CON-257). A server that refuses requests from other websites (CORS) can be read only with the desktop app.

## Saved queries as dashboard data sources

An On-Demand Dashboard's builders can add a saved Azure DevOps query as a data source (DSH-18). The dashboard's file in Git keeps only its **reference** — server, project, query id and name — never a PAT or rows. Each viewer reads it with **their own PAT** for that server (one PAT per server, My settings → Connections) when the dashboard opens, **read only**:

- `GET {collection}/{project}/_apis/wit/wiql/{id}?$top=5001` — the saved query run by its id (a GUID): its columns and work-item ids (a tree or links query: the links);
- `GET {collection}/{project}/_apis/wit/fields` — the field names and types (the existing read);
- `POST {collection}/{project}/_apis/wit/workitemsbatch` — the work items, 200 at a time (the existing read);
- `GET {collection}/{project}/_apis/wit/queries?$depth=2` — the saved queries of a project, for the builder's picker.

The desktop proxy accepts the two new reads (`saved-query`, `saved-queries`) as GET only, checks the id is a GUID again and builds the URL itself (SM-200); on-premises servers stay read-only. At most 5,000 rows and 30 columns are used (LIM-120). The queries the app already reads (stream queries, Tool Validations, Other views) are offered from their fetched data, without a read of their own (DSH-17).

## Two connections for one stream

A stream can have more than one connection named like it. CP reads its release-folder tree and, for the names, a second connection such as "CP Releases". **Tool Validations** reads a **Tools** query and a **Signed documents** query (TVL-19), named **Tool List** and **Validation Documents** in the app (TVL-33): both are read only. The app takes as the Signed documents connection the first of these: the one chosen under Stream mapping → Tool Validations queries; the one with "documents", "docs", "signed" or "signatures" in its name; the one whose query selects `[System.Parent]` and an `ApproverName` column. **Add query** on a Tool Validations row asks for the category and saves the choice. **Parent names** (TVL-31): when ↻ on the Tool Validations page has fetched both queries, the app reads the **System.Title** of each document Parent that is not a tool of the Tools query (e.g. a retired tool) by its work item ID and keeps the names with the fetched documents. This is the same read-only batch read as the queries' rows (`POST …/_apis/wit/workitemsbatch`, at most 200 IDs per request). It uses the Signed documents connection with its server's PAT and never writes. A batch that fails is read one item at a time; a rejected PAT, refused access or an unreachable server stops at once, and the names not read show as #ID with the reason.

## One Time Writing connection

Only the active Time Writing (QMS-0025) connection is used. If there is more than one, Admin → Data & history → Other views names the duplicates and offers **Keep "…", remove the others**. With a Git token that can save, the connection setup in Git is updated in the same step, so they do not come back. Like **Use as Time Writing**, this changes the shared Stream mapping, so only a Tool Owner (“Change the stream mapping”) can do it; for everyone else both are disabled with the reason, and Git storage refuses the write too (CON-133). Removing a connection does not revoke its PAT in Azure DevOps.

## References

- https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/wiql/query-by-wiql?view=azure-devops-rest-7.1
- https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/work-items/get-work-items-batch?view=azure-devops-rest-7.1
- https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/wiql/query-by-id?view=azure-devops-rest-7.1
- https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/queries/list?view=azure-devops-rest-7.1
- https://learn.microsoft.com/en-us/azure/devops/organizations/accounts/use-personal-access-tokens-to-authenticate?view=azure-devops
