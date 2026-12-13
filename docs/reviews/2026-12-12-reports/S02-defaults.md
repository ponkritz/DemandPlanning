# S02 — Azure DevOps access layer (REST, WIQL, query sources) — Design Defaults review

Reviewer: review-defaults (read-only). Nothing in /home/user/Test was changed.
Documents compared: `docs/REQUIREMENTS-SPECIFICATION.md`, `docs/azure-devops-connection.md`, `README.md`,
`docs/UI-STANDARDS.md` §12, `docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`,
`docs/reviews/2026-11-29-streams-epics-independent-review.md`, `electron/azure-devops.cjs` (desktop parity).

## 1. Coverage list

| File | Coverage |
|---|---|
| /home/user/Test/src/azureDevOps.ts (813 lines) | read in full (two passes: 1–560, 561–814) |
| /home/user/Test/src/azureClient.ts (316) | read in full |
| /home/user/Test/src/azureRead.ts (283) | read in full |
| /home/user/Test/src/azureCredentials.ts (187) | read in full |
| /home/user/Test/src/azureHierarchy.ts (42) | read in full |
| /home/user/Test/src/wiqlQuery.ts (59) | read in full |
| /home/user/Test/src/fetchOrder.ts (12) | read in full |
| /home/user/Test/src/azureQueryRef.ts (88) | read in full |
| /home/user/Test/src/azureQuerySources.ts (299) | read in full |
| /home/user/Test/src/useAzureQueries.ts (67) | read in full |
| /home/user/Test/src/useAzureQueryPicker.tsx (64) | read in full |
| /home/user/Test/src/connectionPresets.ts (38) | read in full |
| /home/user/Test/src/onPremValues.ts (28) | read in full |
| /home/user/Test/src/workEmail.ts (31) | read in full |
| /home/user/Test/src/components/AzureQueryDialogs.tsx (59) | read in full |
| /home/user/Test/src/components/AzureWorkItemTree.tsx (130) | read in full |
| /home/user/Test/src/components/AzureViewsGit.tsx (111) | read in full |
| /home/user/Test/src/useTableQueryPicker.tsx (82) | read in full |

Files outside the slice read only as evidence for a finding (not reviewed line by line): `src/releaseSource.ts`
(120–170), `src/queryView.ts` (36–60), `src/viewDefinitions.ts` (`restoreViews`), `src/useAzureWorkspace.ts`
(440–470), `src/useAccess.ts:56`, `src/App.tsx` (428–447, 967–969), `src/components/PageTabs.tsx` (1–70),
`src/useToolValidations.ts:127`, `electron/azure-devops.cjs` (19–236).

## 2. Defaults register

### 2.1 Transport, API surface, limits (src/azureClient.ts, src/azureRead.ts, src/azureDevOps.ts)

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| azureClient.ts:29 `apiVersionOf` | api-version when none/invalid is configured | `7.1` | connection doc references REST 7.1 | right; same as desktop (`electron/azure-devops.cjs:19`) |
| azureClient.ts:192-196 `versionsToTry` | api-version negotiation order | `['7.1','6.0','5.0']`, remembered per collection after a success at attempt > 0 (:297) | code comment only; not in the documents | reasonable; parity with desktop (`azure-devops.cjs:232`). Silent fallback when an explicit version is malformed — DEF-S02-16 |
| azureClient.ts:26-27 `collectionUrl` / `projectApiBase` | API surface for a server of unknown type (no `baseUrl`) | `https://dev.azure.com/<organization>` = Azure DevOps Services | connection doc §Connect | safe: a profile without `baseUrl` is only valid on dev.azure.com (azureCredentials.ts:28); writes are then allowed only because the host really is the cloud (assertWritableBase :236-238) |
| azureClient.ts:138 `commentsApiVersion` | Discussion API version, fixed, no negotiation | `7.1-preview.4` | connection doc:48, KNOWN-ISSUES LIM-10 | matches the documents; no on-prem fallback — DEF-S02-11 |
| azureClient.ts:164, 284 `AbortSignal.timeout` | request timeout (all operations, incl. creates) | 45 000 ms | not documented | same as desktop (`azure-devops.cjs:236`); acceptable, undocumented |
| azureClient.ts (no retry loop) | retries / backoff on failure, 429 | **none** (0 retries; 429 fails at once with Retry-After in the message) | connection doc:22 "no automatic retry of a create request"; :48 PI Review waits once (elsewhere) | right and safe for writes (no duplicate creates) |
| azureClient.ts:279 | `$top` of a flat WIQL query | 1 000 (paged by `[System.Id]`) | CON-78 | right; desktop identical |
| azureClient.ts:279 | `$top` of a WorkItemLinks query | 20 000 | CON-78, LIM-267 | matches |
| azureClient.ts:279 | `$top` of `updates` (title history) | 200 | code comment azureDevOps.ts:427 | consistent; the documents do not state it |
| azureClient.ts:183, 279 `savedQueryTop` | ids read for a saved query | 5 001 | connection doc:72 `$top=5001` | matches |
| azureClient.ts:279 | `iteration-tree` depth | `$depth=10` | not documented | same as desktop |
| azureClient.ts:279 | `saved-queries` folder depth | `$depth=2` | connection doc:75 | matches |
| azureClient.ts:279 | `team-members` page size | `$top=1000` | not documented | same as desktop |
| azureClient.ts:161 | Discussion page size / order | `order=desc&$top=200` | connection doc:48 | matches |
| azureClient.ts:141 `maxContinuationToken` | Discussion page token length | 2 048 | connection doc:48, DSK-11 | matches |
| azureClient.ts:274 | work-item batch body | `errorPolicy: 'Fail'`, `$expand: 'Relations'` | connection doc §Mapping (relations kept) | safe: a partial batch fails instead of importing silently |
| azureClient.ts:202-203 | write guard before the app sets it | `() => false` + "access roles are not loaded yet" | CON-101 fail closed | right and safe |
| azureClient.ts:205, 209 | writer email / Epic-owner lookup | `''` / `() => ''` | CON-113, PIR-70 | safe (no review-post right until set) |
| azureClient.ts:219 | synthetic-sample write guard | `() => false` (**fail open**) | OI-10 "with the sample loaded nothing is written" | inconsistent with the fail-closed write guard — DEF-S02-05 |
| azureClient.ts:70-72 | built-in Story field lists | priorities 1–4, risks 1-High/2-Medium/3-Low, value areas Business/Architectural | connection doc:18 (Priority 1–4, default 2 — the *form's* default, outside this slice: not verified here) | right |
| azureClient.ts:67, 94 | value ranges | Story Points 0–1 000; hours 0–1 000 000 | error texts; BKL requirements | right |
| azureDevOps.ts:779 `maxDiscussionComments` | comments read per work item | 1 000 | connection doc:48 "until … 1,000 comments are read" | matches; cap reporting is wrong for a non-default limit — DEF-S02-06 |
| azureDevOps.ts:809 | comment length cap | 100 000 characters | — | right |
| azureDevOps.ts:127-128, 685-686, azureRead.ts:138-139, azureQuerySources.ts:239-240 | batch read size | 200 ids | connection doc:9, :74, :81 "200 at a time" | right, consistent in all four places |
| azureDevOps.ts:125 | children a parent may have before refusing | 1 000 | — | safe (refuses rather than guesses) |
| azureRead.ts:135, 168 | trial safety limit on a fetch | 50 000 items | error text only; not in the documents | safe; undocumented |
| azureRead.ts:152 | maximum hierarchy depth walked | 64 | — | safe |
| azureRead.ts:131-135 | Epic scope of a fetch | the **team** Epic backlog only; no project-wide fallback | connection doc:9 says "Include all accessible project Epics is **enabled by default**" | document disagrees with the code — DEF-S02-03 |
| azureRead.ts:63 | which current/future Sprint pairs win | team-configured Sprints when there are any, else all dated ones | BKL-60, EPS-10 | right |
| azureRead.ts:211 | numeric field reader | invalid or negative → `undefined` (silent) | — | silent fallback — DEF-S02-14 |
| azureRead.ts:236 | `syncedAt` of a mapped item | `new Date().toISOString()` | — | fine |
| azureRead.ts:258 | team for the `fields` read | `config.team || config.project` | — | fine (project-level endpoint) |
| azureRead.ts:260, azureQuerySources.ts:259 | field names/types when the read fails | `{}` (types then guessed from values) | comment "falls back to readable reference names" | silent degradation — DEF-S02-13 |

### 2.2 Writes, hierarchy and Time Writing defaults (src/azureDevOps.ts)

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| :31, :80, :166, … (every exported write) | transport | `requestAzure` (guards + dev.azure.com only) | CON-101 | safe |
| :104 | milestone stories per release kind | PU: SFV, DT, IQOQ · Release: PRD, SFV, DT, IQOQ | connection doc:28-29 | matches |
| :570 | milestone selection when none is given | **all** of the kind's milestones | connection doc:28 "optional" | writes more than the narrowest default; callers pass a list. Low risk, noted (no finding: the function is only reached from the forms, verified at :591) |
| :558, :585, :642 `reviewStory = true` | built-in "Review of Deliverables" story | created (ticked) by default | code comments; `setup.reviewStory !== false` | consistent in both paths |
| :310, :504, :526, :558, :585, :615 `monthLabel = utcMonthLabel()` | month of a new Time Writing Task | current UTC month | connection doc:32, NAV-51 | right |
| :281-284, :287-298 `timeWritingPlace` | iteration of a new Time Writing story/Task | the current Sprint under its PI; **project root** only when none is found, with a note | BKL-60 (current PI + Sprint, 10-minute cache per connection and day). `docs/azure-devops-connection.md:33` still says "uses the **project-root iteration**" | code right; connection document stale — DEF-S02-02 |
| :290 | Sprint cache lifetime | 10 minutes, keyed organization/project/UTC day | BKL-60 "kept for 10 minutes per connection and day" | matches |
| :137 `iterationPath = parent.iterationPath` | iteration of an automatic child | the parent's | connection doc:33-35 | right |
| :138, :45 | area path of a child / new Feature | the setup's, else the parent's | BKL-26, BKL-28, connection doc:20 | right |
| :80 `markAdhoc = false`, :310/:504/:526 `adhoc = false` | ad-hoc tag on a new month Task | off unless the caller says planning has locked | BKL-28 | safe (opt-in) |
| :458, :466 | lock rules for app-made edits | `planningLocked: () => false`, `actualsLocked: () => false` | BKL-20 locks hours after the lock date | hard-coded "no locks" default; harmless today (only title / Assigned To) — DEF-S02-04 |
| :33, :147, :169, :186, :231 | title length limit | 255 characters | connection doc / BKL | right |
| :35, :148, :544 | Assigned To | never blank; a valid email required | azureClient.ts:95-96, CON-60 | right and safe |
| :812 | comment author / date fallback | `'You'` / `new Date().toISOString()` | — | cosmetic |
| :774 `shownDateOf` | date a review shows | `updated || date` | PIR-38 | matches |

### 2.3 Credentials, roles, menu, presets

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| azureCredentials.ts:44-48 `roleOf` | role of a connection saved without one | `reference` (read-only); one legacy exception → `time-tracking` | CON-100 (word for word) | matches; the exception grants the writing role by default but is bounded (cloud only, not from Git, only while no other is) |
| azureCredentials.ts:12 | the role list and its order | time-tracking, backlog-view, release-source, documents, reference | CON-02/CON-100 | right |
| azureCredentials.ts:124-125 `defaultShowInMenu` | Show in menu | on for time-tracking and backlog-view, off for release-source, documents, reference | README:246 | matches; presets override it — DEF-S02-12 |
| azureCredentials.ts:126 `viewNameOf` | view name | `viewName` else the connection name | README:246 | right |
| azureCredentials.ts:109, 116-118 | which PAT wins | the **server** PAT, else the connection's own | connection doc §Sharing, README:366 ("one PAT per server") | right and safe |
| azureCredentials.ts:49, 64, …(`= localStorage`) | storage of every credential helper | `localStorage` | CLAUDE.md constraint "PATs stay in browser/desktop local storage" | right |
| azureCredentials.ts:154 `composeAzureUrl(…, team = '')` | team in a composed URL | empty (project URL only) | — | fine |
| azureCredentials.ts:174 | collection URL without a server URL | `https://dev.azure.com/<org>` | code comment "Empty server URL = Azure DevOps Services" | right |
| connectionPresets.ts:13 | Time Writing preset | org `ALMP-ORG-MSTP01`, project `Patient Safety and Quality`, team `InD Quality`, role time-tracking, showInMenu true, viewName QMS-0025, `creatorEmail: ''`, `apiVersion: ''` | NAV-22, connection doc:33 | right and safe (no PAT, no personal email) |
| connectionPresets.ts:14-19 | the six on-prem presets | server `https://tfsapac04.ta.philips.com/tfs`, collection `DHPCollection`, projects DHP / DHP.Vault, roles release-source (DP, CP, IOCC, Content) and reference (Pedestal, DHFI) | NAV-22 | roles are read-only and on-prem is read-only anyway (azureClient.ts:236) — safe |
| connectionPresets.ts:15, 17, 19 | sort order of three preset queries | `ORDER BY [ID] DSC` | the queries are meant to be newest-first | invalid WIQL keyword — DEF-S02-01 |
| connectionPresets.ts:14-17 | Show in menu of the release-source presets | `true` | README:246 says off for release sources | DEF-S02-12 |
| connectionPresets.ts:36-38 | dismissed presets | none dismissed; failure to save is swallowed ("kept for this session") | — | fine |
| fetchOrder.ts:4-5 `fetchAllOrder` | order of ↻ Refresh | the Time Writing connection in use first, then every non-time-tracking connection in saved order; other time-tracking connections left out | FET-22 | right. `role ?? 'reference'` agrees with CON-100's default; the "left out" case cannot strand the active connection (useAzureWorkspace.ts:444) |
| fetchOrder.ts:10-11 `fetchAllResult` | partial success | `failed: ok < total` | UI-STANDARDS §8, FET-25 | right (partly done counts as failed) |
| workEmail.ts:12-13 | work email read | `''` when missing **or invalid** (silent) | CON-82 | safe but silent (an invalid stored value reads as "not set") |
| workEmail.ts:23-31 `initialWorkEmail` | first start | `''` unless the CON-80 clean-up flag is set | CON-80/CON-82 | right and safe (never inherits a shared email) |

### 2.4 Query sources, references and pickers

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| azureQuerySources.ts:27 | rows / columns of a query source | 5 000 rows, 30 columns | DSH-21, LIM-120, connection doc:77 | matches |
| azureQuerySources.ts:112 | items sampled for the type guess | first 500 | — | fine |
| azureQuerySources.ts:55 | "category" threshold of a string field | ≤ 40 distinct, < count, ≤ 120 chars | DSH-20 | fine |
| azureQuerySources.ts:91, 93 | cell length caps | 200 (identity / category), 500 (text) | — | fine |
| azureQuerySources.ts:99 | field id length | 40 characters, hashed when longer | — | fine |
| azureQuerySources.ts:76-82 | identities shown | display name, **never an email** | DSH-20 | right and safe |
| azureQuerySources.ts:110, 236 | columns when the query selects nothing usable | `defaultViewColumns` (queryView.ts) | README:246 | right |
| azureQuerySources.ts:172 `wanted = () => true` | which sources are materialised | all | DSH-22 | fine (rows stay in memory) |
| azureQuerySources.ts:198-199 `queryConfig` | team of a read-only query config | the project name | — | harmless (project-level endpoints only) |
| azureQuerySources.ts:202 `patForServer` | PAT for an on-demand read | the viewer's server PAT, else a connection's own; `''` with no storage | DSH-19 "each viewer's own PAT" | right and safe |
| azureQuerySources.ts:212 `viewingAs = false` | impersonation guard | permissive default | DSH-19 (not read while viewing as someone else) | latent fail-open default — DEF-S02-09 |
| azureQuerySources.ts:218 `queryFailure` | error text | the message with the PAT redacted, 400 chars | SM-200 | right and safe |
| azureQuerySources.ts:223, 268 `now` | read timestamp | `new Date().toISOString()` | — | fine |
| azureQuerySources.ts:246 | a work item missing from the batch | skipped silently ("deleted or not readable") | — | acceptable, undocumented |
| azureQuerySources.ts:298 | saved queries listed for the picker | first 1 000 by path | — | silent cap — DEF-S02-10 |
| azureQueryRef.ts:10 | per-dashboard limits | 10 references, name 80, project 128 | DSH-18 (10, 80) | matches |
| azureQueryRef.ts:12 | reference id shape | `^[A-Za-z0-9][\w-]{0,39}$` | — | fine |
| azureQueryRef.ts:33, wiqlQuery.ts:17 | server text accepted | ≤ 2 048 chars, https, normalised | DSH-19 | safe |
| azureQueryRef.ts:71-72 | a pasted query address | refused unless the server is one the app already reads | DSH-19 "a PAT is only ever sent to the server it is kept for" | right and safe |
| wiqlQuery.ts:14 `maxWiqlText` | custom WIQL length | `maxWiqlLength` = 50 000 | PGB-29, CON-78 | matches |
| useAzureQueries.ts:20-28 | reading | on open, only wanted queries, no polling; a refresh round counter | DSH-22 | right |
| useAzureQueries.ts:56-58 | what is shown while reading | the previous result, else "Reading … with your PAT…" | DSH-22 | right |
| useAzureQueryPicker.tsx:13 | "how" of the picker | `pick` when a connection exists, else `url` | DSH-18 | right |
| useAzureQueryPicker.tsx:14 | which connection is pre-selected | **index 0, always** | UI-STANDARDS §12: pre-selected only with exactly one sensible value | DEF-S02-07 |
| useAzureQueryPicker.tsx:12 | name help / radio group name | "at most 80 characters", `dsh-query-how` | DSH-18 | fine |
| useTableQueryPicker.tsx:23, 30 | mode and connection of a Table (Query) page | `wiql` when the page has one, else `saved`; connection pre-selected only when there is exactly one (or the page's own) | UI-STANDARDS §12 | right — and the counter-example to DEF-S02-07 |
| useTableQueryPicker.tsx:19 | WIQL placeholder | a flat `FROM WorkItems … ORDER BY [System.Id] DESC` example | PGB-28 | right |
| AzureQueryDialogs.tsx:41 | the query pre-chosen in Remove… | the first reference | — | fine |
| AzureQueryDialogs.tsx:13 | the note shown with Add… | "only the reference … never a PAT, never rows" | DSH-18 | matches the code |

### 2.5 UI defaults of the slice's components

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| AzureWorkItemTree.tsx:11, 38 | State filter | `['New','Active']` | BKL-46, README:745 | matches |
| AzureWorkItemTree.tsx:53-56 | Assigned to filter | `[me]`, kept in `sessionStorage` for the visit | BKL-21, BKL-46 | matches ("a new start filters to the person browsing again") |
| AzureWorkItemTree.tsx:28 `readOnly = false` | whether the board can write | write-enabled | code comment; read-only views use `ReadOnlyView` (BoardPage.tsx:72) | acceptable: rights (`useWriteBlock`) and the PAT still gate every write |
| AzureWorkItemTree.tsx:28-29 | who may be assigned | `assign.me` else `creatorEmail`; `canChoose` false without `assign` | BKL-27 | safe (narrowest default) |
| AzureWorkItemTree.tsx:40-41, 95 | tree state | nothing expanded, expandAll off, new child inherits the parent's iteration | README:745, connection doc | right |
| AzureWorkItemTree.tsx:39, 75 | search / state options | empty search; New, Active, Closed + every state in the data | BKL-46 | matches |
| AzureViewsGit.tsx:13-17 | restore form | no PAT, no server pre-chosen (pre-selected when the file names exactly one), empty change description | CON-141, connection doc:62 | right and safe |
| AzureViewsGit.tsx:26, 85-86 | commit messages | "Azure DevOps views: n connections" / "Clean up the connections (backup: …)" | CON-98 | fine |
| AzureViewsGit.tsx:49, 79 | confirmation before a write | `window.confirm` before Restore and before Back up and remove all | CON-88 | right and safe |
| AzureViewsGit.tsx:44 | a PAT typed when the file names no server | silently unused (`restoreViews` needs `entered.server`) | CON-141 | silent, no message — DEF-S02-15 |
| onPremValues.ts:9-24 | on-prem field values offered | at most 500 distinct, each ≤ 255 chars, sorted, `[]` without a provider | EPS-06 "at most 500" | cap can be exceeded — DEF-S02-08 |
| azureHierarchy.ts:7, 38 | tree build | removed items always dropped; order Epic → Feature → User Story → PBI → Bug → Task, unknown types last, then by id | README:745 | right |

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S02-01 | Bug | Medium | src/connectionPresets.ts:15, 17, 19 | Three of the seven shipped connection presets (CP, Content, DHFI) end with the invalid WIQL keyword `DSC`, so the default view the team gets is **not** sorted newest-first as intended, and the preset text fails if pasted back into Azure DevOps. Reported before as `SE-82` in `docs/reviews/2026-11-29-streams-epics-independent-review.md:262`; it is in neither KNOWN-ISSUES.md nor CODE-REVIEW-BACKLOG.md and is still in the code. | `…ORDER BY [ID] DSC` (connectionPresets.ts:15,17,19). The runner drops the clause (`src/releaseSource.ts:143` `(?:\s+ORDER\s+BY\s+.+)?$`) so the fetch works, but the view's order comes from `queryLayout` which only marks a column descending when the part ends in `DESC`: `desc: /\bDESC$/i.test(part)` (src/queryView.ts:54) — `"[ID] DSC"` yields ascending (or no order), i.e. oldest first. | Change the three presets to `ORDER BY [ID] DESC`; add a test that every preset query passes `checkWorkItemQuery` **and** yields a descending `orderBy` where intended. Close SE-82 or record it in KNOWN-ISSUES. | High |
| DEF-S02-02 | Open Item | Medium | docs/azure-devops-connection.md:33 vs src/azureDevOps.ts:281-298, :336 | The connection document states the default iteration of the Time Writing Task as the **project root** ("uses the **project-root iteration** (`Patient Safety and Quality` …)"). The code puts every new Time Writing story and month Task in the **current PI + Sprint** and uses the project root only as a fallback with a note — as BKL-60 requires. A setup document that disagrees with the code is a finding. | azureDevOps.ts:283 `return pair ? { path: pair.sprint.path } : { path: project, note: 'No current Sprint was found …' }`; used at :336, :518, :539. `docs/REQUIREMENTS-SPECIFICATION.md:661` (BKL-60) matches the code, the connection document does not. | Update `docs/azure-devops-connection.md` §Automatic children to BKL-60 (current PI + Sprint, 10-minute cache, project root only when no Sprint holds today). | High |
| DEF-S02-03 | Open Item | Medium | docs/azure-devops-connection.md:9 vs src/azureRead.ts:131-135 | The document promises a default-on option "**Include all accessible project Epics** … adding Epics outside team areas". No such option or default exists: a fetch reads the team Epic backlog only and fails outright if it cannot be read, explicitly refusing a project-wide fallback. Users following the document expect Epics the app never fetches. | azureRead.ts:131-132 `const backlog = await request('backlog-epics') …; if (!Array.isArray(backlog.workItems)) throw new Error('The team Epic backlog could not be read. No project-wide fallback was attempted.')`; no `includeProjectEpics`-style flag anywhere in the slice (searched `git grep "accessible project Epics"` → only the document). | Delete the sentence from the document (or implement the option explicitly, with a requirement row). | High |
| DEF-S02-04 | Weak Design | Low | src/azureDevOps.ts:458, 466 | Edits the app makes by itself default to **no month locks**: both lock predicates are hard-coded `() => false`, so `editWorkItem`'s planning/actuals lock checks (:738-742) can never fire on this path. Today the path only writes a title (`renameAtCurrentRevision`) or `assignedTo` (`assignStory`), so no locked value is written; the default is one field away from writing hours past a lock. | `:458 return editWorkItem(config, pat, workItemId, raw.rev, { title }, { planningLocked: () => false, actualsLocked: () => false }, transport)`; same at :466 for `editAtCurrentRevision`. | Pass the app's real lock rules, or refuse `originalEstimate` / `completedWork` in these two helpers so the default cannot become unsafe. | High |
| DEF-S02-05 | Weak Design | Low | src/azureClient.ts:219 vs :202 | The two write guards have opposite defaults: the role guard fails **closed** (`writesAllowed = () => false`), the synthetic-sample guard fails **open** (`sampleLoaded = () => false`). If a future caller sets the roles but not the sample guard (both are set in effects, `src/useAccess.ts:56`, `src/useAzureWorkspace.ts:92`), writes to Azure DevOps would be allowed while sample data is loaded, against OI-10. No current build is exposed, because the role guard blocks writes until the roles load. | `:202 let writesAllowed … = () => false`; `:219 let sampleLoaded = () => false`; checked at :243. | Default `sampleLoaded` to `() => true` (or to "unknown ⇒ refuse") so the sample guard is fail-closed like the role guard. | High |
| DEF-S02-06 | Bug | Low | src/azureDevOps.ts:788, 797-798 | `readDiscussion` can drop comments and still report `capped: false`. When the per-page count does not divide the limit, the `read >= limit` check breaks mid-page, and if that page carries no `continuationToken` the function returns `capped: false` although comments were left out — a reader is told the Discussion is complete when it is not. With the default limit (1 000) and the fixed page size (200) this cannot happen; it is reachable through the `limit` parameter. | `:788 if (read >= limit) break` (inside the per-comment loop) then `:797 if (!next || seen.has(next) || !page.comments.length) return { comments: newestFirst(comments), capped: false }`. Sequence: `limit = 5`, pages of 2 comments, third page `[c5,c6]` without a token → `c6` dropped, `capped: false`. | Set `capped` when any comment of a page was skipped (`read >= limit && page.comments.length` still pending), not only when a next token exists. | High |
| DEF-S02-07 | Improvement | Low | src/useAzureQueryPicker.tsx:14 | The dashboards' query picker pre-selects the **first** connection (`useState(0)`) however many there are, against UI-STANDARDS §12 ("Pre-selected choices: when there is exactly one sensible value; with several … nothing") — and unlike the Table (Query) picker in the same slice, which implements the rule. A builder can add a data source on the wrong server/project without ever touching the Connection list. | `:14 const [connection, setConnection] = useState(0)`; `:19 const chosen = connections[connection]`; compare `src/useTableQueryPicker.tsx:30 useState(() => initial ? … : options.length === 1 ? 0 : -1)` with the §12 comment at :28-29; `docs/UI-STANDARDS.md:374`. | Pre-select only when `connections.length === 1`; otherwise show "Choose…" and keep `target` null, as `useTableQueryPicker` does. | High |
| DEF-S02-08 | Bug | Low | src/onPremValues.ts:17-21 | The documented cap of 500 values (EPS-06) can be exceeded: the `break` leaves the inner loop over one source's items only, so every further source may add one more value before its own check fires — with n sources up to 499 + n values are returned and cached. | `for (const entry of sources) for (const item of entry.items) { … if (seen.size >= 500) break }` — the `break` exits the item loop, not the source loop. | Check the size at the top of the outer loop too, or build the list with a single flattened loop. | High |
| DEF-S02-09 | Weak Design | Low | src/azureQuerySources.ts:212, :165; src/useAzureQueries.ts:19, 26 | The "View as" guard defaults to the permissive value (`viewingAs = false`, `viewingAs?: boolean`), while the PAT lookup does **not** depend on the passed profiles — `patForServer` reads the server PAT straight from storage (:205). A caller that omits `viewingAs` therefore reads Azure DevOps with the real viewer's PAT while impersonating someone, against DSH-19. Every current caller passes it (`src/App.tsx:441`, `:967`, `:969`, `src/useToolValidations.ts:127` `azure?: DashboardAzure` is always filled at App.tsx:447), so this is latent, not a live leak. | `:212 export function queryReadReason(ref, pat, viewingAs = false)`; `:202 patForServer(server, profiles = [], storage = globalThis.localStorage)` → `loadServerPat(key, storage)`; `useAzureQueries.ts:26 const { profiles, viewingAs = false } = options`. | Make `viewingAs` a required parameter of `queryReadReason`, `ConnectionInput` and `useAzureQueries` (or default it to `true`), so a forgotten prop blocks the read instead of allowing it. | Medium |
| DEF-S02-10 | Improvement | Low | src/azureQuerySources.ts:298 | `listSavedQueries` silently keeps only the first 1 000 queries (`.slice(0, 1000)`); the picker gives no hint that queries were left out, and the "no saved queries you can read" / "pick one under Shared Queries" help text says nothing about a cap. A project with more queries loses some from the list with no reason shown. | `return out.sort((a, b) => byText(a.path, b.path)).slice(0, 1000)`; the picker shows the list as complete (`src/useAzureQueryPicker.tsx:46-52`). | Return the count read and say in the picker when the list is capped (as `capText` does for rows), or raise/remove the cap. | High |
| DEF-S02-11 | Improvement | Low | src/azureClient.ts:138, 158-174 | The Discussion read/add uses a fixed `7.1-preview.4` with no api-version negotiation, while every other read falls back to 6.0 / 5.0 for older Azure DevOps Server (`versionsToTry`, :192-196). On an on-premises connection the Edit form's Discussion therefore fails with "Azure DevOps did not return the Discussion (…)" rather than a message naming the cause. The documents call the API "a preview API on dev.azure.com" (connection doc:48) without saying what on-prem users see. Not verified against a live on-prem server. | `:138 export const commentsApiVersion = '7.1-preview.4'`; `requestComments` builds the URL with it and never retries another version (:161-171); the desktop proxy marks the same request `fixedVersion: true` (`electron/azure-devops.cjs:213, 232`). | Either negotiate the comments version too, or detect a non-cloud base in `requestComments` and say "the Discussion is read on Azure DevOps Services only". | Medium |
| DEF-S02-12 | Improvement | Low | src/connectionPresets.ts:14-17 vs src/azureCredentials.ts:124 and README.md:246 | The four release-source presets ship `showInMenu: true`, while the documented default for release, document and reference sources is **off** (README:246; `defaultShowInMenu` returns false for them). The presets are the values most teams get, so the documented default is not what is installed. (The default streams are excluded from "Other views" by NAV-32, which limits the visible effect.) | `{ key: 'dp-completed', … showInMenu: true, role: 'release-source', …}` and the same for cp/iocc/content; `azureCredentials.ts:124 export const defaultShowInMenu = (role) => role === 'time-tracking' || role === 'backlog-view'`. | Drop `showInMenu: true` from the release-source presets (or state in README/NAV-22 that the shipped stream presets are shown in the menu). | High |
| DEF-S02-13 | Improvement | Low | src/azureRead.ts:256-261; src/azureQuerySources.ts:255-260 | Both field-list reads swallow every failure and return `{}`: column headings silently fall back to reference names and chart types are guessed from the values, with nothing on screen saying the project's field list could not be read (a rejected PAT scope looks the same as an old server). | `catch { return {} }` in `readFieldNames` and `readFieldInfo`. | Keep the reason and show it once on the view ("field names could not be read: showing reference names"), as the row cap is shown. | High |
| DEF-S02-14 | Improvement | Low | src/azureRead.ts:211 | A numeric Azure field that is negative or not finite is silently mapped to `undefined`, i.e. shown as blank rather than as a wrong value. Hours entered as a negative number in Azure DevOps therefore read as "no hours" everywhere, with no indication. | `const number = (name) => typeof fields[name] === 'number' && Number.isFinite(…) && (fields[name] as number) >= 0 ? fields[name] as number : undefined` | Keep the value and flag it (as `closedDateFrom` does for a derived date), or record a data issue for the Backlog Health page. | High |
| DEF-S02-15 | Improvement | Low | src/components/AzureViewsGit.tsx:44-50 | A PAT typed for the restore is silently ignored when the setup in Git names no server: the "choose the server" warning is skipped (`&& servers.length`), and `restoreViews` only applies the PAT when `entered.server` is set, so the restore completes with "No PAT here for: …" and no word about the PAT that was entered. | `:44 if (pat.trim() && !patServer && servers.length) { … return }`; `:50 restoreViews(views, pat.trim() ? { pat, server: patServer } : null)`; `src/viewDefinitions.ts` `if (entered?.pat.trim() && entered.server && serverKey(view)… )`. | Warn whenever a PAT is entered without a server chosen, whatever the file holds. | High |
| DEF-S02-16 | Improvement | Low | src/azureClient.ts:29, 192-196 | A configured api-version that does not match the accepted shape falls back silently to the negotiation list starting at 7.1, with no message; `versionsToTry` also treats "explicit" as "equal to `apiVersionOf`", so an out-of-shape value is both ignored and un-reported. Saved connections are protected by `validConnection` (azureCredentials.ts:30), so this is reachable mainly through a hand-edited or imported setup. | `:29 config.apiVersion && /^\d{1,2}\.\d(-preview(\.\d)?)?$/.test(config.apiVersion) ? config.apiVersion : '7.1'`; `:193 if (config.apiVersion && apiVersionOf(config) === config.apiVersion) return [config.apiVersion]`. | Reject an invalid `apiVersion` with a message where the connection is loaded, instead of falling back without a word. | High |

### Re-checked backlog / known-issue entries touching this slice

- `SE-82` (previous independent review, 2026-11-29): still open in the code → re-raised as DEF-S02-01; it appears in no
  tracking document.
- `docs/KNOWN-ISSUES.md` LIM-10 (Discussion is a 7.1-preview.4 API) — still true of the code (azureClient.ts:138).
- `docs/KNOWN-ISSUES.md` LIM-94 (update-comment not verified against the docs) — the code still carries that path
  (azureClient.ts:156-161); unchanged, still accurate.
- `docs/KNOWN-ISSUES.md` LIM-267 (a custom query read up to 20,000 items) — matches `azureClient.ts:279` and
  `releaseSource.ts:166`; still accurate.
- `docs/CODE-REVIEW-BACKLOG.md`: no entry matching the defaults of this slice (searched `DEV-23`, `DSC`).

## 4. Counts

By severity: Medium 3 (DEF-S02-01…03), Low 13 (DEF-S02-04…16). High 0, Critical 0.

By category: Bug 3 (01, 06, 08) · Open Item 2 (02, 03) · Weak Design 3 (04, 05, 09) · Improvement 8 (07, 10, 11, 12,
13, 14, 15, 16) · Future Item 0.

## 5. Not covered

- The **New Feature form's** Priority default (connection doc:18 "default 2") and the DoD preset texts: the defaults live
  in `src/featureSetup.ts` / the form components, outside this slice. Not verified here.
- The **desktop proxy** (`electron/azure-devops.cjs`) was read only for the parity of api-version, `$top`, `$depth` and
  the 45 s timeout (lines 19-236); its other defaults belong to another slice.
- `queryView.ts` `defaultViewColumns`, `releaseSource.ts` `maxWiqlLength` / `linkQueryLimit` and `streams.ts`
  `defaultStreams` are read by this slice but defined outside it; judged only where this slice consumes them.
- Behaviour against a **real on-premises Azure DevOps Server** (api-version fallback, the comments preview version,
  CORS messages): not verified — no server available to this review.
- No test or build command was run: none of the findings needed one (all are static, with path:line evidence).
- No memory note bore on this task (the session's memory index lists none).
