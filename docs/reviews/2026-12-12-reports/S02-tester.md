# S02 — Azure DevOps access layer (REST, WIQL, query sources) — Tester review

Role: Tester (independent review team, `docs/reviews/README.md`). Read-only; no file under /home/user/Test was changed.

## 1. Coverage list

Source (18 files, every line read):

- /home/user/Test/src/azureDevOps.ts — read in full (813 lines, in two passes: 1–560, 555–814)
- /home/user/Test/src/azureClient.ts — read in full
- /home/user/Test/src/azureRead.ts — read in full
- /home/user/Test/src/azureCredentials.ts — read in full
- /home/user/Test/src/azureHierarchy.ts — read in full
- /home/user/Test/src/wiqlQuery.ts — read in full
- /home/user/Test/src/fetchOrder.ts — read in full
- /home/user/Test/src/azureQueryRef.ts — read in full
- /home/user/Test/src/azureQuerySources.ts — read in full
- /home/user/Test/src/useAzureQueries.ts — read in full
- /home/user/Test/src/useAzureQueryPicker.tsx — read in full
- /home/user/Test/src/connectionPresets.ts — read in full
- /home/user/Test/src/onPremValues.ts — read in full
- /home/user/Test/src/workEmail.ts — read in full
- /home/user/Test/src/components/AzureQueryDialogs.tsx — read in full
- /home/user/Test/src/components/AzureWorkItemTree.tsx — read in full
- /home/user/Test/src/components/AzureViewsGit.tsx — read in full
- /home/user/Test/src/useTableQueryPicker.tsx — read in full

Tests of the slice (every line read):

- /home/user/Test/tests/azure-devops.test.mjs — read in full (833 lines, two passes)
- /home/user/Test/tests/azure-query-sources.test.mjs — read in full
- /home/user/Test/tests/azure-tree-preview.html — read in full
- /home/user/Test/tests/onprem-values.test.mjs — read in full
- /home/user/Test/tests/work-email.test.mjs — read in full
- /home/user/Test/e2e/azure-query-sources.e2e.mjs — read in full

Tests outside the slice that import it (consulted for the map, not read line by line in full; the relevant
tests/assertions were read): `tests/access.test.mjs`, `tests/sample-guard.test.mjs`, `tests/connections.test.mjs`,
`tests/my-work.test.mjs`, `tests/merge-after-write.test.mjs`, `tests/time-writing-titles.test.mjs`,
`tests/time-writing-sprint.test.mjs`, `tests/work-item-edit.test.mjs`, `tests/pi-review*.test.mjs`,
`tests/feature-months.test.mjs`, `tests/story-hours.test.mjs`, `tests/dp-*.test.mjs`, `tests/setup-guide.test.mjs`,
`tests/shared-lists.test.mjs`, `tests/resources.test.mjs`, `tests/page-type.test.mjs`, `tests/app-frame.test.mjs`,
`tests/view-definitions.test.mjs`, `tests/epic-owners.test.mjs`, `tests/connection-speed-measure.test.mjs`,
`e2e/query-table-pages.e2e.mjs`, `e2e/restore-pat-server.e2e.mjs`, `e2e/backlog.e2e.mjs`, `e2e/shell.e2e.mjs`.

Test run in this environment: `node --test tests/azure-devops.test.mjs tests/azure-query-sources.test.mjs
tests/work-email.test.mjs` — all pass. `tests/onprem-values.test.mjs` fails here with
`ERR_MODULE_NOT_FOUND: Cannot find package 'react' imported from src/onPremValues.ts`: this checkout has no
`node_modules` (not a code defect; see TST-S02-22). `npx tsc -b`, `pnpm lint`, `pnpm test:e2e` were not run — no
installed dependencies in this environment.

## 2. Function-to-test map

Legend: file:line of the export → the test that actually exercises it. "none" = no test reaches it.

### src/azureClient.ts

| Export / branch | Proven by |
|---|---|
| normalizeBaseUrl :13 | tests/connections.test.mjs:59; error branches (username/password, ?/#) none |
| isCloudBase :25 | indirectly via assertWritableBase (tests/azure-devops.test.mjs:693) |
| collectionUrl :26, projectApiBase :27, apiVersionOf :29 | tests/connections.test.mjs:59-96 |
| featureFieldsProblem :76 / storyFieldsProblem :83 | tests/azure-devops.test.mjs:237-263 (Priority 1–4, story fields on a Feature/Task) |
| validStoryPoints :67 | tests/my-work.test.mjs (story create) — bounds 0/1000 not asserted |
| validHours :94 | tests/azure-devops.test.mjs:83 (-1 only); upper bound 1,000,000 none |
| isAssignee :96 | indirectly (create tests assert "/@/"); its refusal message none |
| safeCommentHtml :104 | tests/azure-devops.test.mjs:816-830, tests/pi-review-form.test.mjs |
| featurePatch :106 (incl. adhoc, priority, dates) | tests/azure-devops.test.mjs:249, 348-361, 732-735 |
| workItemUpdatePatch :128 | tests/my-work.test.mjs |
| continuationTokenProblem :142 | tests/pi-review.test.mjs:97-101 |
| rateLimitMessage :149 / rateLimitWait :150 | tests/pi-review.test.mjs:110, tests/pi-review-bulk.test.mjs |
| requestComments :158 (web fetch path) | tests/pi-review.test.mjs:101-112 (GET + 429); PATCH/POST web path none |
| countedTransport :179 | tests/connection-speed-measure.test.mjs |
| savedQueryId :182 / saved-query guard :260-261 | tests/azure-query-sources.test.mjs:138-149 |
| versionsToTry :192 + 400 retry :293-297 | tests/connections.test.mjs:117-131, 149 |
| isApiVersionError :197 | indirectly via the retry test |
| guardAzureWrites :206 / fail-closed :202-203 | tests/access.test.mjs:61-66, 265-278 |
| guardEpicOwners :210 / reviewPostAllowed :214 | tests/epic-owners.test.mjs, tests/pi-review-form.test.mjs |
| guardSampleWrites :220 | tests/sample-guard.test.mjs |
| writePermissions :222 | tests/access.test.mjs:199-206 (not: update-work-item with neither state nor iteration) |
| changesAzure :232 | indirectly via assertWritableBase / guard tests |
| assertWritableBase :236 | tests/azure-devops.test.mjs:693-709 (create-feature, create-child, effort, update-work-item), tests/work-item-edit.test.mjs:111-117 (edit-work-item, add-comment) |
| requestAzure :241 — View as guard :242 | **none** (TST-S02-01) |
| requestAzure — sample guard :243 | tests/sample-guard.test.mjs |
| requestAzure — reviewOf/update-comment/commentId guards :245-248 | tests/pi-review-edit.test.mjs:68-69 |
| requestAzure — permission guard :249 | tests/access.test.mjs:212-216 |
| requestAzure — assignee guard :251 | tests/my-work.test.mjs (create paths) |
| requestAzure — Feature Acceptance Criteria :254 | tests/azure-devops.test.mjs:479-495 |
| requestAzure — adhoc-only-on-Task :257 | tests/my-work.test.mjs:168 (proxy side), web side via requestAzure none |
| requestAzure — edit-work-item rev/edit checks :258 | tests/work-item-edit.test.mjs |
| requestAzure — URL/body/endpoint building :268-285 | tests/connections.test.mjs:87-96, tests/azure-query-sources.test.mjs, tests/pi-review*.test.mjs |
| requestAzure — 401 :301 / 403 :302 | tests/pi-review.test.mjs, tests/tool-queries.test.mjs (403 wording) |
| requestAzure — 412/409 conflict :303 | tests/work-item-edit.test.mjs |
| requestAzure — write 400/422 rejection + PAT redaction :304-307 | **none** (TST-S02-05/06) |
| requestAzure — 404 :308, 400 refusal :309-312, sign-in page :314, network/CORS messages :286-291 | **none** (404 wording only via tests/tool-queries.test.mjs on another path) |

### src/azureDevOps.ts

| Export / branch | Proven by |
|---|---|
| withFeatureDoD :23, featureDescription :14, releaseClassifications :19 | tests/azure-devops.test.mjs:87-90, 711-730 |
| createAzureFeature :31 — happy path, validate-then-create, read-back | tests/azure-devops.test.mjs:222-235 |
| …PAT/title/assignee/DoD/date/field refusals :32-39 | :565-570, :711-720, :237-263 (startDate `Invalid start date.` none) |
| …parent type :42 / different project :44 | :266 (type); project **none** |
| …iteration resolution + ambiguity :47-53 | :277-336 |
| …created-id and verification failures :58-74 | :338-346, :254 |
| updateAzureTimeWritingEffort :80 — plan/actual write + read-back | :69-85, tests/merge-after-write.test.mjs:97 |
| …markAdhoc tag build :88 and tag verification :92 | **none** (TST-S02-02) |
| …`response.id !== workItemId` :90 | **none** |
| releaseHierarchyTitles :97 | :416-431 |
| HierarchyCreationError :114 | :462-477 |
| readChildItems/directChildren :120-134 — happy path | tests/dp-milestone-sprints-job.test.mjs, hierarchy tests |
| …`workItems` not an array :124, ≥1000 children :125, batch mismatch :130 | **none** (TST-S02-04) |
| ensureChild :137 — reuse, anyPlace | :433-460, :669-690 |
| …duplicates :140, area/iteration mismatch :144, title >255 :147, assignee :148, unconfirmed :153, verification :159 | **none** (TST-S02-03) |
| addChildWorkItem :166 | tests/my-work.test.mjs |
| createUserStory :183 | tests/my-work.test.mjs; `different project` :195 and mismatch :206 **none** |
| addUserStory :214 (fresh Sprint check, comment error) | tests/my-work.test.mjs, tests/merge-after-write.test.mjs |
| addTask :228 | tests/my-work.test.mjs |
| detectWorkEmail :260 | tests/setup-guide.test.mjs:49-66 (via 'Assigned To' branch never returns; non-email uniqueName none) |
| timeWritingPlaceOf :281 / timeWritingPlace :287 (cache, note) | tests/time-writing-sprint.test.mjs |
| ensureMonthTask :310 | tests/azure-devops.test.mjs:776-785, tests/my-work.test.mjs, tests/time-writing-sprint.test.mjs |
| …conflict (several TW stories) :327, assignStory/storyAssigned :334 | **none** (TST-S02-14) |
| timeWritingStoryParts :354, formerTitlesFromUpdates :359, timeWritingTitlePlan :382, staleTimeWritingTitles :411 | tests/time-writing-titles.test.mjs |
| timeWritingTitlesSuspect :417, readFormerTitles :428 | only indirectly through syncTimeWritingTitles (tests/time-writing-titles.test.mjs:91,120,150) |
| syncTimeWritingTitles :436, renameAtCurrentRevision :452 | tests/time-writing-titles.test.mjs; `is removed; not changed` :457 **none** |
| addMonthTasks :480 | tests/feature-months.test.mjs, tests/story-hours.test.mjs |
| ensureStoryMonthTask :504, ensureAbsenceStoryMonthTask :526 | tests/my-work.test.mjs, tests/time-writing-sprint.test.mjs |
| createChildItem :543 | hierarchy tests; mismatch refusal :553 **none** |
| completeReleaseHierarchy :558, createAzureReleaseHierarchy :585 | tests/azure-devops.test.mjs:433-477, 551-563 |
| completeFeatureFromSetup :615, createFeatureFromSetup :654 | :630-690, :765-785 |
| createFeatureWithMonthTasks :667 | tests/dp-create-plan.test.mjs, tests/dp-bulk-dates.test.mjs |
| readAzureWorkItems :682 | tests/merge-after-write.test.mjs, tests/dp-milestone-sprints-job.test.mjs |
| updateAzureWorkItem :693 | tests/my-work.test.mjs, tests/dp-milestone-sprints-job.test.mjs; `Invalid iteration path` :699 **none** |
| editWorkItem :717 (locks, conflict, ad-hoc tagging) | tests/work-item-edit.test.mjs |
| readWorkItemForEdit :758 | tests/work-item-edit.test.mjs |
| shownDateOf :774, readDiscussion :781, readComments :803, addComment :806 | tests/pi-review.test.mjs, tests/pi-review-edit.test.mjs, tests/work-item-edit.test.mjs |

### src/azureRead.ts

| Export / branch | Proven by |
|---|---|
| projectIterationPaths :11 | tests/azure-devops.test.mjs:299-307 |
| readAzureIterations :24 (both reads merged, dedup, failure) | :322-336; `Could not load iteration paths` :39 via :290-296 |
| currentIterationPairs :67 / futureIterationPairs :71 / scheduledIterationPairs :43 | :517-549 (UTC boundaries, PI without dates, teamConfigured narrowing) |
| sprintOfDay :79 | tests/dp-create-plan.test.mjs; the `past` branch partially |
| parseAzureProjectUrl :93 (cloud + on-prem) | :92-96, tests/connections.test.mjs:62-107 |
| literal :116 / buildWorkItemQuery :118 | :98-105; `Invalid backlog parent IDs` :121 **none** |
| fetchAzureWorkItems :125 — happy path, paging, batching, empty backlog, Removed | :107-202 |
| …foreign project :141, depth >64 :152, non-increasing ids :162, child-not-of-parent :164, >50,000 :168 | **none** (TST-S02-08) |
| sameAzureScope :179 / savedBacklogItems :185 | :170-177 |
| identityName :192, dependencyFields :199 | :751-763 |
| mapAzureWorkItem :204 (identity shapes, closedOf, parentFromRelation) | :597-605, tests/closed-history.test.mjs |
| readFieldNames :256 | **none** (TST-S02-19) |
| fetchTeamMembers :265 / readTeamIdentities :271 | tests/shared-lists.test.mjs, tests/resources.test.mjs |
| mergeAzureWorkItems :279 | :129-133 |

### src/azureCredentials.ts

| Export | Proven by |
|---|---|
| roleOf :44 | tests/azure-devops.test.mjs:787-795 |
| listAzureConnectionProfiles :49, loadAzureConnectionProfile :101, saveAzureConnectionProfile :112, forgetAzureConnectionProfile :127 | :46-67, tests/connections.test.mjs, tests/work-email.test.mjs |
| serverKey :56, loadServerPat :64, saveServerPat :65 (+ dropConnectionTokens :74) | tests/connections.test.mjs, tests/view-definitions.test.mjs |
| tokenOnServer :63 | tests/view-definitions.test.mjs |
| listKnownServers/saveKnownServer/forgetKnownServer :85-98 | tests/connections.test.mjs |
| hasServerPat :99, defaultShowInMenu :124 | **none** (TST-S02-24) |
| showsInMenu :125, viewNameOf :126 | tests/connections.test.mjs |
| legacy PAT helpers :132-150 | tests/azure-devops.test.mjs:14-44 |
| composeAzureUrl :154, splitAzureUrl :160, collectionUrlFrom :171, splitCollectionUrl :180 | tests/connections.test.mjs |

### Remaining files

| Export | Proven by |
|---|---|
| azureHierarchy buildWorkItemTree :6 | tests/azure-devops.test.mjs:367-386, 506-515, 572-578 (states, context, orphan, cycle, Removed) |
| wiqlQuery wiqlProblem :23, newWiqlQuery :50 | tests/page-type.test.mjs:142-166 |
| wiqlQuery parseWiqlQuery :31, wiqlOut :47 | indirectly via tests/page-type.test.mjs:173-208 (parsePageSource / pageSourceOut) |
| fetchOrder fetchAllOrder :3, fetchAllResult :10 | tests/app-frame.test.mjs:18-26 |
| azureQueryRef parseQueryRef/parseQueryRefs :22,38 | tests/azure-query-sources.test.mjs:151-173 |
| azureQueryRef queryFromUrl :55 | :188-198; the `at !== 2` cloud refusal :70 **none** |
| azureQueryRef newQueryRef :77 | :167-172 |
| azureQueryRef querySource/queryOfSource/queryRefOut/serverLabel/serverKeyOf | indirectly via dashboardPages / pageType tests |
| azureQuerySources fieldTypeOf :58, fromValues :46 | :21-42 |
| withoutEmails :76, personName :77, cellOf :85, fieldIdOf :97 | :44-77 |
| queryFields :108, capText :116, queryDataset :122 | :44-91 |
| connectionSources :142, connectionDatasets :172, missingConnection :187 | :207-244 |
| queryConfig :195 | :128 (on-prem), :112 (cloud) |
| patForServer :202 — server PAT | :241-243; the connection-PAT fallback :207 **none** (TST-S02-12) |
| queryReadReason :212, queryFailure :218 | :237-239, :130-132 |
| readSavedQuery :223 — happy, cap, tree, no PAT | :108-136; error/fallback branches :228,231,242,246 and the no-columns fallback :236 **none** (TST-S02-11) |
| readWiqlQuery :268, wiqlTestText :280 | :246-282 |
| listSavedQueries :288 | :135 (folders skipped); the 1,000 cap and non-GUID filter **none** |
| useAzureQueries :19 | e2e/azure-query-sources.e2e.mjs (read, ↻ refresh, no-PAT reason) only; see TST-S02-13 |
| useAzureQueryPicker :12 | e2e/azure-query-sources.e2e.mjs:132-148 (list + paste), e2e/query-table-pages.e2e.mjs:130-132 (pick) |
| useTableQueryPicker :22 | e2e/query-table-pages.e2e.mjs:217-271 |
| AzureQueryDialogs AddAzureQueryDialog :15 | e2e/azure-query-sources.e2e.mjs:134-150 |
| AzureQueryDialogs RemoveAzureQueryDialog :40 | **none** (no test opens it; the "read by a block" refusal is unproven) |
| AzureWorkItemTree :28 | e2e/backlog.e2e.mjs, e2e/shell.e2e.mjs (filters, ＋ User Story, ＋ Task disabled); its own addChild handler :96-107 **none** |
| AzureViewsGitPanel restore :34 | e2e/restore-pat-server.e2e.mjs |
| AzureViewsGitPanel save :22, loadData :59, downloadBackup :72, cleanUp :77 | **none** (TST-S02-07) |
| connectionPresets pendingPresets :27, presetProjectUrl :23 | tests/connections.test.mjs |
| connectionPresets loadDismissedPresets/saveDismissedPresets :37-38 | **none** (TST-S02-23) |
| onPremValues :9 | tests/onprem-values.test.mjs (cache identity proven by reference equality); 500 cap, OnPremContext/useOnPremSources **none** |
| workEmail readWorkEmail :12, saveWorkEmail :15, initialWorkEmail :23 | tests/work-email.test.mjs; validWorkEmail :10 only indirectly, storage-throw catches **none** |

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| TST-S02-01 | Open Item | High | src/azureClient.ts:242 | No test proves that an Azure DevOps **write is refused while "View as" is active** — the first guard of every write. | `if (changesAzure(request.operation)) assertNotViewingAs()`; `git grep -n setViewAsGuard tests` returns only tests/view-as.test.mjs (the helper itself) and tests/meeting-writes.test.mjs:43 (Git writers). No test sets the guard and calls `requestAzure` with a write operation; tests/access.test.mjs sets only `guardAzureWrites`. | Add to tests/access.test.mjs: with `globalThis.window = {}` and a `fetch` spy, `setViewAsGuard('Pat Manager')`, then for each of create-feature, create-child, update-time-writing-effort, update-work-item, edit-work-item, add-comment, update-comment assert `rejects(/Read only while viewing as Pat Manager/)` and `fetch` was never called; and that a read (`items`) still goes out. | High |
| TST-S02-02 | Open Item | High | src/azureDevOps.ts:88, 92 | The **ad-hoc tagging branch of the effort write is untested**: nothing exercises `markAdhoc = true`, so the only code that adds a `System.Tags` patch to an existing Task, and its read-back check, are unproven (MON-14 "and Tags when MON-15 applies", MON-15/MON-20). | `git grep -n markAdhoc src tests e2e` → only src/azureDevOps.ts:80,88 and src/useAzureWorkspace.ts:216-228. Every test call passes `false` (tests/azure-devops.test.mjs:73,83,84; tests/merge-after-write.test.mjs:97,156) or omits it. The tag line is `markAdhoc && !existingTags….some(tag => …'ad-hoc') ? [...].join('; ') : undefined`. | Unit test on `updateAzureTimeWritingEffort(config, pat, id, 8, undefined, true, transport)`: (a) Task with `System.Tags: 'urgent'` → the `update-time-writing-effort` request carries `tags === 'urgent; ad-hoc'`; (b) Task already tagged `'ad-hoc'` → `tags === undefined` (no Tags patch); (c) a response without the tag → rejects `/did not confirm the saved fields/`. | High |
| TST-S02-03 | Open Item | High | src/azureDevOps.ts:140, 144, 147, 148, 153, 159 | **Every refusal of `ensureChild` is untested** — the guards that stop the app creating duplicate User Stories/Tasks under a Feature or writing a child it cannot verify. | `git grep -l "Multiple matching" tests e2e` → none; same for "different area or iteration", "An automatic child title exceeds 255 characters", "Choose who the", "creation could not be confirmed", "Child verification failed". The happy "reuse" path is covered (tests/azure-devops.test.mjs:455-458) but no test makes two matching children, a mismatching area, a 256-character title or a failing read-back. | Tests with the fake hierarchy server: two stories of the same title under the Feature → rejects `/Multiple matching User Story items already exist/` and no write; an existing story in another iteration → rejects `/different area or iteration/`; a Feature title that makes a >255 child title → rejects before any create; `create-child` returning `{id: 0}` → rejects `/could not be confirmed/`; the read-back returning a wrong parent → rejects `/could not be verified/`, with the write count asserted at each step. | High |
| TST-S02-04 | Open Item | High | src/azureDevOps.ts:124, 125, 130 | The **safety stops before child creation are untested**: a child query that is not a list, a parent with ≥1,000 children, and a batch read that returns fewer items than asked. All three exist to stop writing under a parent whose children could not be verified. | `git grep -l "too many children" tests e2e` → none; same for "Could not check existing children" and "Could not read all existing children". | Three unit tests on `readChildItems` / `ensureMonthTask` with a transport returning (a) `{}` for the query, (b) 1,000 ids, (c) a short `items` batch; assert the message and that no `create-child` request was sent. | High |
| TST-S02-05 | Open Item | Medium | src/azureClient.ts:171, 306, 311 | **PAT redaction in transport error messages is untested**, although KNOWN-ISSUES KB-07 records a redaction defect as fixed. Only the string helper `queryFailure` has a redaction test. | `git grep -ln redacted tests e2e` → tests/azure-query-sources.test.mjs only (line 132, `queryFailure`). The three `replaceAll(request.pat.trim(), '[redacted]')` sites in `requestAzure`/`requestComments` have no test; the comments path even sends `btoa(':' + request.pat)` untrimmed while redacting the trimmed value. | Add a web-transport test: `globalThis.window = {}` removed, `fetch` returning 400/422 with `{message: "… <pat> …"}` for a create, an edit and a comment; assert the thrown message contains `[redacted]` and not the PAT, for a PAT entered with surrounding spaces as well. | High |
| TST-S02-06 | Open Item | Medium | src/azureClient.ts:286-291, 304-313, 314 | The **HTTP result mapping of the web transport is largely unproven**: the write-rejection branch (400/422), the 404 "Check the organization / collection" message, the non-JSON "sign-in page" branch, and the network-failure messages (including the on-prem CORS wording that tells users to use the desktop app). | `git grep -l` in tests/e2e: "rejected the work item" → none; "returned a sign-in page" → none; "On-premises servers usually block" → none; "could not be reached. Check your network" → none; "Create request returned" → none. | One table-driven test over `requestAzure` with a stubbed `fetch`: statuses 400 (with and without `message`), 422, 404, 500, a `text/html` 200, and a throwing `fetch` for a cloud and an on-prem base; assert each message, and that a failed create says "a Feature may have been created". | High |
| TST-S02-07 | Open Item | Medium | src/components/AzureViewsGit.tsx:22-33, 59-67, 72-76, 77-93 | The panel's **save to Git, load on-prem data, download backup and the destructive "Back up and remove all"** have no test; only `restore()` is covered. The clean-up writes a backup to Git, resets the shared setup and removes every connection on this computer — the most destructive path in the slice — and no test ever executes it. | e2e/shell.e2e.mjs:904-914 only asserts the button is *disabled* without Git storage. `git grep -n "resetViews\|removeAllConnectionsHere\|backupViews" tests e2e` → no hit for these three (only `restoreViews`/`shareViews` helpers in tests/view-definitions.test.mjs). | E2E with the fake GitHub: confirm the dialog, then assert the dated backup file and the reset marker written, `azure-data/` files removed, the connections gone here, and the error path (Git write fails after the backup) keeping the connections with the "clean-up stopped" message. A second case for `save()` (file content holds no `token`) and `loadData()`. | High |
| TST-S02-08 | Open Item | Medium | src/azureRead.ts:141, 152, 162, 164, 168 | The **integrity guards of the backlog fetch** are untested except the short-batch one: an item of another project, hierarchy depth > 64, non-increasing paging ids, a child whose parent is not among the requested parents, and the 50,000-item stop. A regression here imports foreign or partial data. | `git grep -l` → "A child did not belong" none, "Unexpected child paging" none, "Unexpected backlog hierarchy depth" none, "trial safety limit" none. Only `/Some work items could not be read/` is covered (tests/azure-devops.test.mjs:135-142). | Five focused `fetchAzureWorkItems` tests with a transport that returns, in turn: an item with `System.TeamProject: 'Other'`; a self-referencing parent chain deeper than 64; a page whose ids are ≤ `afterId`; a child with a `System.Parent` outside the batch; and more than 50,000 ids — each asserting the message and that nothing is returned. | High |
| TST-S02-09 | Weak Design | Medium | tests/azure-devops.test.mjs:144-158 | A test whose **name promises what it cannot check**: "legacy all-project flag cannot widen the actual team Epic backlog fetch" passes `includeProjectEpics: true`, a property that exists nowhere in the product. | `git grep -rn includeProjectEpics src electron scripts tests` → only tests/azure-devops.test.mjs:145. The assertions in the body only re-check `buildWorkItemQuery`; the "flag" part would pass unchanged if someone added a real widening flag under another name. | Drop the dead flag from the fixture and rename the test to what it checks (the traversal query is always parent-scoped and never filters by work-item type), or add a real assertion that unknown config keys are not forwarded into the request. | High |
| TST-S02-10 | Weak Design | Low | tests/azure-devops.test.mjs:22-23 | An **assertion that cannot fail**: the test builds its own empty object and asserts the PAT is not in it. | `const unrelatedBackup = { schemaVersion: 1, azureWorkItems: [] }; assert.equal(JSON.stringify(unrelatedBackup).includes(pat), false)` — the fixture is a literal written two lines earlier and never touched by the code under test. | Replace with an assertion over something the code produces, e.g. the serialized app state / backup payload built by the export code after `saveAzurePat`, so a PAT leaking into a backup would fail the test. | High |
| TST-S02-11 | Open Item | Medium | src/azureQuerySources.ts:228, 231, 234, 236, 242, 246 | `readSavedQuery`'s **failure and fallback branches are untested**: a non-integer/zero id in the query result, an `items` read that is not an array, an id missing from the batch (deleted since the query ran), a column list with an invalid reference name, and the `defaultViewColumns` fallback when the saved query returns no columns. | tests/azure-query-sources.test.mjs:94-136 — `fakeTransport` always returns well-formed `workItems`, `columns` and a complete `items` batch; the only failure case is a throwing transport. | Extend `fakeTransport` with options for: `workItems: [{id: 'x'}]` → rejects `/Unexpected query response/`; `items` returning `{}` → rejects `/Some work items could not be read/`; a batch missing one id → that row absent, the others present; `columns: []` → the fields fall back to `defaultViewColumns`; a column with `referenceName: 'a b/c'` → dropped. | High |
| TST-S02-12 | Open Item | Medium | src/azureQuerySources.ts:207 | **PAT selection has an untested fallback**: when no server PAT exists, `patForServer` walks the profiles and uses a connection's own PAT. Only the server-PAT path is tested, so a mistake in the `serverKey(profile) === key` comparison (wrong server, wrong case) would not be caught — a PAT could be used for a server it was not saved for. | tests/azure-query-sources.test.mjs:241-243 covers only `demand-planning-server-pats-v1` (hit and miss). `for (const profile of profiles) if (serverKey(profile) === key) { const token = loadAzureConnectionProfile(profile.id, storage)?.token; … }` has no test. | Test `patForServer` with a storage holding a connection profile with its own token and no server PAT: the token is returned for its own server, `''` for a connection on another server (cloud vs on-prem base URL, mixed case), and the server PAT wins when both exist. | High |
| TST-S02-13 | Open Item | Medium | src/useAzureQueries.ts:28-66 | The hook that reads the dashboards' queries has **no unit test**, and the E2E covers only the happy read, ↻ Refresh and the "no PAT" reason. Untested: the failed read shown on a block (`queryFailure`), keeping the previous rows while re-reading, the per-round `started` de-duplication, the unmount guard, and the `wiql` branch through the hook. | `git grep -l useAzureQueries tests e2e` → no hit (the hook is only reached indirectly). e2e/azure-query-sources.e2e.mjs asserts only `.notice` texts for the no-PAT case. | A React-free test of the read bookkeeping is not possible as written; add an E2E case where the fake Azure answers the saved query with 403 and assert the block shows `Azure DevOps did not return the query with your PAT: …` without the PAT, plus a case that the rows stay visible while ↻ re-reads (the `previous` branch), and one Table (Query) page with a custom WIQL read through the hook. | Medium |
| TST-S02-14 | Open Item | Medium | src/azureDevOps.ts:327, 334 | Two branches of the one month-Task rule are untested: the **conflict refusal** when a Feature has several possible Time Writing stories, and **BKL-35 `assignStory`** (an existing unassigned story is given the person, `storyAssigned`). | `git grep -l "possible Time Writing stories" tests e2e` → none; `git grep -ln storyAssigned tests e2e` → none, although the flag is part of `MonthTaskResult` and drives the UI message. | Unit tests on `ensureMonthTask`: two "… - Time Writing" stories under the Feature → rejects naming both ids, nothing created; one story with no `System.AssignedTo` → an `edit-work-item` at the read revision setting `assignedTo`, `storyAssigned === true`, and a story assigned to someone else is never reassigned. | High |
| TST-S02-15 | Open Item | Medium | src/azureDevOps.ts:206, 250, 553 | The **post-create verification refusals** of `createUserStory`, `addTask` and `createChildItem` are untested; only the Feature's verification failure is proven. | `git grep -l "was created but does not match" tests e2e` → none. tests/azure-devops.test.mjs:254 and :338-346 cover `createAzureFeature` only. | For each of the three, a transport that creates the item and then reads it back with a wrong parent / type / title / iteration (and, for a Task, without the ad-hoc tag): assert the "created but does not match" message naming the id, and that no second create was attempted. | High |
| TST-S02-16 | Open Item | Medium | src/azureDevOps.ts:44, 195 | The **cross-project parent refusals** are untested: a parent Epic or Feature that belongs to another project than the connection's. | `git grep -l "belongs to a different project" tests e2e` → none. The fakes always set `System.TeamProject` to the configured project (tests/azure-devops.test.mjs:226, :389). | Two tests: `createAzureFeature` and `createUserStory` with the parent's `System.TeamProject` set to another project → rejects `/different project/` and nothing was sent. | High |
| TST-S02-17 | Improvement | Medium | e2e/azure-query-sources.e2e.mjs:190-195 | The ↻ Refresh check **waits on a request rather than on the counter it asserts**, so it can race: `waitForRequest` resolves when the request is issued, while `reads()` counts route interceptions. If the route handler's `calls.push` lands after the wait resolves, the loop waits for a second request that never comes, burns the 30 s budget and fails — more likely at `E2E_CPU_SLOWDOWN=4`. (Ordering of Playwright's route handler versus `waitForRequest` not verified.) | `for (const end = Date.now() + 30000; reads() === before && Date.now() < end;) await page.waitForRequest(…).catch(() => undefined)` followed by `assert.equal(reads(), before + 1)`. | Wait on the condition that is asserted: `await page.waitForResponse((r) => r.url().includes(`/_apis/wit/wiql/${queryId}`))`, or an `until(() => reads() === before + 1)` helper polling the counter. | Medium |
| TST-S02-18 | Weak Design | Low | e2e/azure-query-sources.e2e.mjs:202, 214 | The console-error assertion **filters out every 401**, including the ones a regression would produce: the fake Azure answers 401 exactly when a request arrives without a `Basic` header, i.e. the signal that a read went out with no PAT. | `assert.deepEqual(owner.errors.filter((entry) => !/401|Unauthorized/.test(entry)), [])`, with the fake at line 55 returning 401 for a missing Authorization header. | Make the expected 401s explicit (the start-up fetch of the DP connection) and assert the rest, or route the unauthenticated start-up call separately so the filter is not needed. | High |
| TST-S02-19 | Open Item | Low | src/azureRead.ts:256-261 | `readFieldNames` has **no test** — neither the reference-name → display-name mapping nor the `catch { return {} }` fallback that query views depend on for their headings. | `git grep -l readFieldNames tests e2e` → none. | Unit test: a `fields` response with mixed valid/invalid entries → only the string pairs; a throwing transport → `{}`; `team` falls back to the project when the config has none (`team: config.team || config.project`). | High |
| TST-S02-20 | Open Item | Low | src/azureDevOps.ts:262-271 | `detectWorkEmail`'s **first and most important branch never returns in the test** (Assigned To), and the email-shape rejection is untested. | tests/setup-guide.test.mjs:52 sets `'System.AssignedTo': []`, so the asserted results are `via: 'Created By'` and `'Changed By'` only; no case has an identity whose `uniqueName` is not an email (e.g. a GUID or domain account), which must be skipped rather than returned. | Add a case with a work item assigned to the token owner → `{via: 'Assigned To'}` and only one query sent; and a case where `uniqueName` is `'DOMAIN\\user'` → the field is skipped and the next one tried. | High |
| TST-S02-21 | Open Item | Low | src/azureQueryRef.ts:59, 70 | `queryFromUrl`'s **cloud-shape check is untested**: a dev.azure.com address whose project is not the second path segment must be refused (`at !== 2`), and the `decodeURIComponent` failure path is unproven. | tests/azure-query-sources.test.mjs:188-198 covers a correct cloud URL, an unknown org, a foreign host, a missing id, http and a non-URL — not `https://dev.azure.com/example/extra/DHP/_queries/query/<id>/` nor a path with `%E0%A4%A`. | Add both cases: the deep cloud path → `/does not name an organization \(or collection\) and a project/`; a malformed-percent segment → handled without throwing. | High |
| TST-S02-22 | Improvement | Low | src/onPremValues.ts:1, 20, 27-28 | The pure value-collecting function lives in a module that **imports React**, so its unit test cannot run without the dependency installed, and the 500-value cap plus `OnPremContext`/`useOnPremSources` are untested. | `node --test tests/onprem-values.test.mjs` here: `ERR_MODULE_NOT_FOUND: Cannot find package 'react' imported from /home/user/Test/src/onPremValues.ts`. `if (seen.size >= 500) break` has no test (and only breaks the inner loop). | Move `onPremValues` into a React-free module (as `tests/page-type.test.mjs` requires of the page-type code) and add a test with more than 500 distinct values asserting the cap and that the inner `break` still ends the collection. | High |
| TST-S02-23 | Open Item | Low | src/connectionPresets.ts:37-38 | `loadDismissedPresets` / `saveDismissedPresets` are **untested**, including both `catch` branches, so a dismissed preset reappearing (or a crash on unreadable storage) would not be caught. | `git grep -l "loadDismissedPresets\|saveDismissedPresets" tests e2e` → none; only `pendingPresets`/`presetProjectUrl` are covered (tests/connections.test.mjs). | Unit test: save then load round trip, a stored non-array and a stored non-string entry → `[]`/filtered, a throwing `setItem` → no exception, and `pendingPresets` hides a dismissed key. | High |
| TST-S02-24 | Open Item | Low | src/azureCredentials.ts:99, 124 | `hasServerPat` and `defaultShowInMenu` have **no test of their own**. | `git grep -l "hasServerPat\|defaultShowInMenu" tests e2e` → none (`showsInMenu`, which wraps the latter, is covered in tests/connections.test.mjs). | One assertion each: `hasServerPat` true/false against a storage with and without the server's PAT; `defaultShowInMenu` for all five roles. | High |
| TST-S02-25 | Open Item | Medium | docs/TEST-PLAN.md:653, 4358; docs/REQUIREMENTS-SPECIFICATION.md:547; src/azureDevOps.ts:80-93 | **CR-PB-13 re-checked: still open.** MON-14 is an active requirement, and the coverage matrix maps it to TC-MON-04, which is marked *(Retired — see TC-ACT-11)*; TC-ACT-11 checks only the menu (ACT-15), not "write only Original Estimate and/or Completed Work (and Tags when MON-15 applies) … then read the Task back and verify it". | TEST-PLAN.md:653 `**TC-MON-04 Staging, validation and save** — *(Retired — see TC-ACT-11)* Req MON-11…14 …`; matrix line 4358 `| MON-11, MON-12, MON-14, MON-16, MON-17 | TC-MON-04 |`; TEST-PLAN.md:2216 (TC-ACT-11) is a navigation check. The behaviour is in fact proven for hours by tests/azure-devops.test.mjs:69-85; the Tags half is proven nowhere (TST-S02-02). | Link MON-14 to an active case naming `azure-devops.test.mjs` ("monthly effort writes only both scheduling fields on a verified month Task") and add the ad-hoc Tags assertion of TST-S02-02 to it; make `scripts/traceability.mjs --check` fail when an active requirement's only case is retired. | High |
| TST-S02-26 | Open Item | Low | tests/azure-tree-preview.html:1-11 | The only test-shaped artefact for `AzureWorkItemTree` is a **manual preview page with zero assertions**, it is run by nothing, and it is not listed in the components document, against CLAUDE.md's "every file must be listed once". | The file renders the component with a fixture and no checks; `git grep -rn azure-tree-preview -- .` → no reference from any script, test or document. `comm` of `git ls-files tests` against the paths in docs/SOFTWARE-COMPONENTS.md leaves exactly `tests/azure-tree-preview.html` and `tests/browser-storage-preview.html` of 207 files. | Either list both preview files in docs/SOFTWARE-COMPONENTS.md as manual previews, or remove them; and add an automated check for the tree component's own logic — in particular `addChild` (src/components/AzureWorkItemTree.tsx:96-107: the "Add the PAT of the Time Writing connection first" refusal and the failure message are reached by no test: `git grep -l "Add the PAT of the Time Writing connection first" tests e2e` → none). | High |

## 4. Counts

By severity:

| Severity | Count | IDs |
|---|---|---|
| Critical | 0 | — |
| High | 4 | TST-S02-01, 02, 03, 04 |
| Medium | 13 | TST-S02-05, 06, 07, 08, 09, 11, 12, 13, 14, 15, 16, 17, 25 |
| Low | 9 | TST-S02-10, 18, 19, 20, 21, 22, 23, 24, 26 |
| **Total** | **26** | |

By category:

| Category | Count | IDs |
|---|---|---|
| Bug | 0 | — |
| Open Item | 21 | TST-S02-01, 02, 03, 04, 05, 06, 07, 08, 11, 12, 13, 14, 15, 16, 19, 20, 21, 23, 24, 25, 26 |
| Future Item | 0 | — |
| Improvement | 2 | TST-S02-17, 22 |
| Weak Design | 3 | TST-S02-09, 10, 18 |
| **Total** | **26** | |

## 5. Not covered / not verified

- `npx tsc -b`, `pnpm lint`, `pnpm test` (full suite) and `pnpm test:e2e` were not run: this checkout has no `node_modules`. The three slice test files that do not need React pass with `node --test`; `tests/onprem-values.test.mjs` could not run here (missing `react`).
- E2E behaviour under `E2E_CPU_SLOWDOWN=4` was not executed; TST-S02-17 rests on reading the wait, and the ordering of Playwright's route handler versus `waitForRequest` is **not verified**.
- Tests outside the slice were consulted by targeted search and reading of the matching assertions, not read line by line in full; the "proven by" column names the exact lines I read.
- Mutation testing (removing a guard to see a test fail) was not done: it would require editing files under /home/user/Test, which the review rules forbid. Where I claim a branch is unproven, the evidence is a search for its message or flag across `tests` and `e2e`.
