# S21 — Publish, standalone HTML viewer, print/PDF export, narratives — review-defaults

Reviewer: review-defaults (read only). Every finding comes from reading the code. No browser check was run. No tests were run.

## 1. Coverage

- src/publishCollect.ts — read in full
- src/publishData.ts — read in full
- src/publishReport.ts — read in full
- src/publishRun.ts — read in full
- src/publishSchedule.ts — read in full
- src/publishTarget.ts — read in full
- src/usePublishButton.ts — read in full
- src/usePublishScheduler.ts — read in full
- src/components/PublishDialog.tsx — read in full
- src/components/PublishPageButton.tsx — read in full
- src/standaloneHtml.ts — read in full
- src/standalone/ViewerApp.tsx — read in full
- src/standalone/ViewerFilters.tsx — read in full
- src/standalone/viewer.tsx — read in full
- src/standalone/viewerBundle.d.ts — read in full
- src/standalone/viewerFilterRules.ts — read in full
- src/standalone/viewer.css — read in full
- src/printExport.ts — read in full
- src/components/PrintView.tsx — read in full
- src/narratives.ts — read in full
- src/components/NarrativeFields.tsx — read in full
- src/components/NarrativeView.tsx — read in full
- src/meetingWrites.ts — read in full

Callers outside the slice that were read to trace defaults (only the lines cited): src/App.tsx:440-456, 780-792, 882; src/store.ts:1-71; src/useOnDemand.ts:57-86, 209; src/useAzureWorkspace.ts:80-92; src/dashboardHours.ts:85-126; src/useAccess.ts:40-80; src/useGitStorage.ts:148, 1029; src/onDemand.ts:41, 470-478; src/pages/OnDemandPage.tsx:49, 104-106, 368; src/pages/CustomDashboardPage.tsx:192-194, 344-346; src/components/DataTable.tsx:129, 286-296; src/pages/DashboardPage.tsx (data-person / data-people marks); src/components/MonthOverview.tsx:15-20; docs/UI-STANDARDS.md §12; docs/REQUIREMENTS-SPECIFICATION.md (OND-69, OND-76, OND-78, OND-79, OND-91…OND-99, OND-143, OND-144, PUB-04, PUB-08, PUB-12…PUB-20, CHT-60…CHT-69); docs/KNOWN-ISSUES.md (LIM-44, LIM-403, LIM-404, LIM-407, KB-248); README.md:511, 600, 624-631.

### Known issues and backlog entries re-checked
- **KB-248** (showSaveFilePicker id with invalid characters): re-checked. The id is now `publish-${pageId}` cut to 32 characters (publishTarget.ts:77), and `reportTargetId` gives only `[a-z0-9-]` (publishReport.ts:108-113). **Fixed in the code.** Side note: the cut to 32 characters drops the hash for report ids longer than 24 characters. The id only picks the picker's start folder, so this is not a finding.
- **LIM-44**: re-checked. The code matches the limit: download fallback, schedule only while the app is open, "unknown" when the publisher has no name (ViewerApp.tsx:48, standaloneHtml.ts:50).
- **LIM-407**: re-checked. The schedule runs only while the page is drawn (PublishPageButton.tsx:46-91). See DEF-S21-08 for the loading gap that the limit does not cover.
- **LIM-403 / LIM-404**: re-checked. The code matches the limits (publishReport.ts:59, 72-87).
- docs/CODE-REVIEW-BACKLOG.md has no entry on publish, PDF, narratives or meeting writes.

### Known themes checked in this slice
- Theme 1 / 8 (protection fails open): `meetingWrites.ts` fails closed (`allowed = () => false`, :23), but see DEF-S21-15. The per-person cut of the report-page publish fails open (DEF-S21-09).
- Theme 2 (View as): the report-page schedule waits during View as (PublishPageButton.tsx:53). The On-Demand scheduler does not wait (DEF-S21-06). `meetingWriteRefusal` refuses during View as (:32-33).
- Theme 3 (`actor: 'u-owner'`): not present in this slice.
- Theme 7 (unloaded data looks real): DEF-S21-01, DEF-S21-07, DEF-S21-08, DEF-S21-10, DEF-S21-13, DEF-S21-17.
- Theme 12 / 13 (pre-ticked items that share): the Team overview Tabs are all ticked by default (PublishPageButton.tsx:102-104). This is **recorded** as a §12 exception in docs/UI-STANDARDS.md (2026-12-05), so it is not a finding. The remembered "with names" choice is a finding (DEF-S21-04).
- Theme 15 (`Math.max(...array)`): not present. `Math.max(1, …)` (publishRun.ts:98) and `Math.max(0, …)` (publishCollect.ts:47) take scalars.
- Theme 16 (raw template code): not present.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S21-01 | Bug | High | src/usePublishScheduler.ts:12; src/App.tsx:456; src/App.tsx:882; src/store.ts:9-10 | **A scheduled dashboard publish can run on unloaded Time Writing data and publish empty hours as real totals.** The scheduler waits only for `onDemand.loaded` and `ready: Boolean(dash)` (the code module). It does not wait for `store.ready`, the browser database that holds the Azure work items. `usePublishScheduler` is called at App.tsx:456, **before** the `if (!store.ready) return …loading…` at App.tsx:882, so it runs while the store still holds `seedState`, and forever when the IndexedDB load fails (`loadError`). Then `reportAzure.items` is `[]`, `hoursFor(true, [])` builds a dataset with **no `problem`** (dashboardHours.ts:120-126), and `cutHours` publishes the blocks over an empty source. The header says "Time Writing hours are published as totals…" (publishData.ts:229) and nothing says that no data was loaded. A missed run fires "at the start", so it lands in exactly this window. | `const loaded = input.store.loaded && input.ready !== false` (usePublishScheduler.ts:12); `usePublishScheduler({ …, ready: Boolean(dash), hours: (months) => ({ ...dash!.hoursFor(access.sees('insights'), … hoursLinesCached(reportAzure.items, …)) …` (App.tsx:456); `const [state, setState] = useState<AppState>(() => structuredClone(seedState))` (store.ts:9). Sequence: daily schedule on a dashboard with a "Sum of Planned hours" block → close the app overnight → open it → the On-Demand pages load from Git before IndexedDB resolves (or IndexedDB fails) → the file holds 0 hour rows under the header "published as totals". | Pass `ready: Boolean(dash) && store.ready && <Time Writing loaded>` and treat a missing input as **not** ready (`input.ready === true`). In `cutHours`, refuse (with a note) when the hours dataset was built from no fetched data, so nothing is shown as 0. | Medium (the code path is certain; which load finishes first is not verified, except in the IndexedDB-failure case, where it is deterministic) |
| DEF-S21-02 | Weak Design | High | src/publishData.ts:81-89; src/publishData.ts:8-12; src/standalone/ViewerApp.tsx:160-163; src/pages/OnDemandPage.tsx:49; src/onDemand.ts:470-478 | **Every published table page or dashboard puts other people's work e-mail addresses in the file by default, with no choice and no warning.** `publishedRow` always copies `addedBy` and the last updater. In the app these are the editor's **work e-mail** (`me: who is editing — the viewer's work email, else their name (OND-20)`, OnDemandPage.tsx:49; `addedBy: by`, onDemand.ts:478). The viewer shows "Added by" by default and exports "Last updated by" `export: 'always'`. The pop-up warns only about "rows" (PublishDialog.tsx:63). The module comment says "No token, no Git path, **no address**", which a reader takes to cover e-mail addresses. This is personal data of people who did not publish, leaving the app's access model. OND-91 asks for "who added it", not for an address. | `if (row.addedBy) out.addedBy = row.addedBy … out.updatedBy = last.by` (publishData.ts:86-88); `{ id: 'pv-added-by', label: 'Added by', value: (row) => row.addedBy ?? '' }` (ViewerApp.tsx:160); `{ id: 'pv-updated-by', … defaultHidden: true, export: 'always' …}` (:162). Trigger: any Publish now of a table page whose rows were added in the app. | Default to a display name, or to no author at all (opt-in "Include who added / changed each row"). Name it in the pop-up's warning. Correct the comment. Add a DFMEA / SECURITY-ASSESSMENT row. | High |
| DEF-S21-03 | Weak Design | Medium | src/publishData.ts:105-122; src/pages/OnDemandPage.tsx:368; src/publishData.ts:92 | **A Table page (no Insights) publishes every non-hidden row and every column, whatever the publisher filtered or hid on screen.** `cutTablePage` uses only the Insights filter-row choice. For kind `table`, `setup` is `{ fields: [] }`, so the table's own search, **Filter by column** (UI-25…28) and **Columns** choice are ignored, and `source()` copies all `page.columns`. The product owner's rule quoted in OND-91 is "If I filter, the filtered data only should publish." The pop-up does say "no filter (every row)", but someone who has just filtered the table expects that filter to apply. | `const setup = charts ? resolveFilterSetup(visible) : { fields: [], dropped: [] }` (publishData.ts:112); `columns: page.columns` (:92). Trigger: Table page → Filter by column "Department = QRE" → ⋯ → Publish interactive HTML… → the file holds every department. | Either cut with the table's own filters and shown columns (as the report pages do via DataTable, PUB-04), or say in bold in the pop-up that table filters and hidden columns are not applied. Align OND-91 with the product owner's quote. | High |
| DEF-S21-04 | Weak Design | Medium | src/components/PublishDialog.tsx:31; src/components/PublishPageButton.tsx:116; src/publishData.ts:50-55; src/publishReport.ts:49-54 | **The share-more choice "By team member, with names" is pre-selected after it has been used once, for anyone on that computer.** The choices are remembered per page in `localStorage`, not per signed-in person, and they are read as the dialog's initial state. §12 says pre-ticked only for "what is the person's own and safe; never for something that … shares with others", and OND-144 / PUB-08 say "defaults are the safe choices". The same rows also require "remembered per dashboard/page", so the documents conflict and the code follows the less safe reading. A second person who publishes the same page in that browser profile starts on "with names". | `useState<HoursChoices>(() => rememberedHoursChoices(pageId))` (PublishDialog.tsx:31); `useState<PeopleChoices>(() => rememberedPeopleChoices(page.key))` (PublishPageButton.tsx:116); key `demand-planning-publish-hours-choices-v1` is not scoped by person (publishData.ts:49). | Always open on the safe choices, and show "Last time: by team member, with names" as a hint. Or remember only the safe choices. Resolve the OND-144 / PUB-08 wording against §12. | High |
| DEF-S21-05 | Weak Design | Medium | src/publishRun.ts:115-132; src/components/PublishPageButton.tsx:57-71; src/publishSchedule.ts:13 | **A schedule is bound to the computer, not to the person who set it up.** It runs for whoever is signed in there and is allowed, under their name, with the cut and the "with names" choice that **someone else** saved. `PublishSchedule` stores no owner (`setAt` only), and `publishDue` / `useReportSchedule` use the current `publishedBy`. Person B, a co-owner who never saw the pop-up, publishes A's saved "By team member, with names" file daily as "Published by B". When the setter loses the right but someone else on that computer has it, the schedule keeps running. | `export interface PublishSchedule { mode; day; time; setAt; … cut?; people? }` (publishSchedule.ts:13, no `by`); `runPublish({ … prepare: prepareTable(page, type, cut, name) …})` with `name` = current `publishedBy` (publishRun.ts:117, 127). | Store who saved the schedule (email key). Run it only for that person, or fail with "Saved by another person: open Publish… to take it over". | High |
| DEF-S21-06 | Bug | Medium | src/publishRun.ts:117-125; src/App.tsx:391, 456; src/components/PublishPageButton.tsx:53 | **The On-Demand scheduler runs during View as, with the impersonated rights.** `allowed` uses `viewer.manager \|\| pageRights(viewer…)`, and `viewer` is built from `access.rights`, which are the impersonated rights while View as is on. `hours` uses `access.sees('insights')` of the impersonated role. As a result: (a) a due run is **counted** (`lastRun` is written at :122 before the check) and recorded as "You are no longer the Tool Owner…", so the real owner loses that run; or (b) the hours are cut with another role's visibility. The report-page scheduler waits during View as (PUB-19), so the two schedulers disagree (theme 2). | `writeSchedule(id, (entry) => entry && { ...entry, lastRun: now.toISOString() })` (publishRun.ts:122) before `reason(id)` (:123); `if (!active \|\| paused \|\| page.viewingAs) return` exists only in the report hook (PublishPageButton.tsx:53). Trigger: Tool Owner turns View as on as a Viewer around 07:00 → the 07:00 schedule of their page fails and is consumed. | Skip `publishDue` while `access.viewingAs` is set (do not count the run), as PUB-19 does. Write `lastRun` only after the refusal checks pass, or treat transient states as "wait". | High |
| DEF-S21-07 | Bug | Medium | src/useOnDemand.ts:57, 75; src/usePublishScheduler.ts:12; src/publishRun.ts:121 | **When the Git read of the On-Demand pages fails, the scheduler still publishes, from this browser's cached copy, stamped "now".** On a failed load the store sets `loaded: true` and keeps the cached pages (`pages: pages ?? []` from `cached()`), with the error in `errors`. The scheduler waits only for `loaded` and publishes `current.full(id)`. The file's header says "Published by … on {now}" and "A snapshot as it was when published", with no note that the data is an older local copy (theme 8). | `} catch (failure) { setState((current) => ({ ...current, scope, loaded: true, errors: [messageOf(failure)] })) }` (useOnDemand.ts:75); `const loaded = input.store.loaded && …` (usePublishScheduler.ts:12). Trigger: network or token failure at start with a due schedule. | Do not run scheduled publishes while `store.errors.length` is non-zero, or while the page is not `inGit`-fresh. Fail the run with the reason ("The pages could not be read from Git"). | High |
| DEF-S21-08 | Weak Design | Medium | src/components/PublishPageButton.tsx:63-72, 85-87; src/App.tsx:790 | **The report-page schedule publishes on the first DOM change that shows any tile or table, without checking that the shared data has loaded.** `go()` refuses only an empty page (`!collected.tiles.length && !collected.tables.length`). The page's `reason` (App.tsx:790) covers rights and View as but not `git.status === 'loading'` (shared capacity settings, history file, locks), so a due run can publish provisional figures computed before Git storage finished. PUB-19's "still loading" is reduced to "no tile yet". | `const observer = root ? new MutationObserver(() => check(false)) : null` (:85) triggers on the first render; `if (!collected.tiles.length && !collected.tables.length) return false` (:65). | Pass a `loading` flag in `PublishPage` (Git status, Time Writing fetch in progress) and wait while it is set, as for View as. | Low (which figures change after Git loads was not verified; confirm by opening Team overview with a due schedule and a slow Git read) |
| DEF-S21-09 | Weak Design | Medium | src/publishCollect.ts:25, 51-53; src/publishReport.ts:72-86; src/publishReport.ts:116-118 | **The "Totals only" protection fails open: a table or tile is treated as not personal unless the page marks it.** `peopleOf` returns `undefined` for a missing `data-people`, a row without `data-person` is kept, and `hasPeople` is false when nothing is marked. Then the People's figures group is not offered and every row with a name is published. Today's tables are marked (checked: DashboardPage, MonthOverview, TeamCapacityPage), but any new hand-built table with `data-publish-name` and a Person column publishes names by default (theme 1). | `const people = (row: Element) => row.hasAttribute('data-person') ? undefined : peopleOf(row) ?? shared` (publishCollect.ts:52); `const rows = table.rows.filter((row) => !(totalsOnly && row.person))` (publishReport.ts:83). | Make the default closed: a table registered for publish must declare `data-publish-people="none"` explicitly, and otherwise is treated as per-person (left out under Totals only). Add a unit test that fails for an unmarked hand-built table. | High |
| DEF-S21-10 | Bug | Medium | src/narratives.ts:163-164; src/narratives.ts:87-90 | **"Change vs the previous period" says "unchanged" when the latest period has no number.** `facts.change` is `null` when `current.value` is null, but `autoSentence` falls back with `facts.change ?? 0` and prints "unchanged". The sentence reads "Q4 2026: —, unchanged vs Q3 2026 (20,000 EUR)." A missing value is presented as a real 0 % change (theme 7; QV-58 asks for "—"). | `const change = facts.change ?? 0` → `near(change, 0) ? 'unchanged' : …` (narratives.ts:163-164); `facts.change = now != null && then != null && then !== 0 ? … : null` (:90). Trigger: an Average / Min / Max narrative whose latest month has rows but no numeric value in the measured column, while the month before has one. | When `current.value == null`, say "{current}: no value to compare with {previous}". Never default the change to 0. | Medium (that `categoryTotals` can be `null` for a bucket with rows was not verified for each measure) |
| DEF-S21-11 | Bug | Low | src/App.tsx:790; src/components/PublishPageButton.tsx:61; src/publishRun.ts:122-125 | **A transient "roles not loaded yet" state fails and consumes a due run.** For report pages, `publishReason` includes "Read only: the access roles are not loaded yet…", and `useReportSchedule` calls `fail(current.reason)`, which writes `lastRun` and shows a failure warning. In the On-Demand scheduler, a missing policy makes `allowed` return "You are no longer the Tool Owner…" (a wrong reason), also after `lastRun` was written. PUB-19 says that loading should wait, not fail. | `if (current.reason) { fail(current.reason); return }` (PublishPageButton.tsx:61); `fail = … lastRun: now.toISOString(), lastOk: false` (:60). Trigger: first start in a new browser profile (no cached policy) with a due schedule. | Treat `access.readOnly` (policy not loaded) as "wait", not "fail". Give the On-Demand scheduler the same rule. | Medium |
| DEF-S21-12 | Weak Design | Low | src/usePublishScheduler.ts:12; src/publishRun.ts:115 | **`ready` is optional and a missing value counts as ready** (`input.ready !== false`). A caller that forgets it starts the scheduler at once. | `ready?: boolean` (publishRun.ts:115); `input.ready !== false` (usePublishScheduler.ts:12). | Make `ready` required, or use `=== true`. | High |
| DEF-S21-13 | Weak Design | Low | src/components/PrintView.tsx:95-106 | **The PDF is printed after 5 s even if the charts have not drawn.** After 100 tries of 50 ms the print view calls `onReady()` without any check, so the PDF / print dialog can contain empty chart boxes, with no message. | `if ((stable >= 2 \|\| tries > 100) && !done.current) { … latest.current() }` (:104). | After the timeout, show "Some charts were not drawn" in the toolbar and record it in the Background job, instead of printing silently. | High |
| DEF-S21-14 | Weak Design | Low | src/publishTarget.ts:91 | **A browser file handle without `queryPermission` is assumed to have write permission** (`: 'granted'`). This fails open on a partial File System Access implementation. The write would then throw and be reported, so the impact is low. | `let state: PermissionState = handle.queryPermission ? await handle.queryPermission({ mode: 'readwrite' }) : 'granted'` | Default to `'prompt'` and ask, or fail with the permission reason. | High |
| DEF-S21-15 | Weak Design | Low | src/meetingWrites.ts:34; src/useGitStorage.ts:148, 1029 | **`meetingWrites` fails closed on rights, but its read-only-token refusal defaults to "writable" while the token's writability is unknown.** `readOnly = connected && writable.key === accessKey && writable.value === false`, so before the check finishes `readOnly` is `false` and the refusal is skipped. Every other refusal defaults to refusing (config / token missing, sample, View as, and `allowed = () => false` until `setMeetingWriteGuard` with `!readOnly && rights…`). Git would still reject the write with a read-only token, so this is a message problem, not a data problem. | `let allowed: (right: string) => boolean = () => false` (meetingWrites.ts:23) is correct; `const readOnly = connected && writable.key === accessKey && writable.value === false` (useGitStorage.ts:148). | Refuse with "Checking whether your Git token may write…" while writability is unknown. | High |
| DEF-S21-16 | Improvement | Low | src/publishSchedule.ts:32-35 | **A stored schedule with an invalid day is silently read as Monday.** An invalid mode is read as Off, which is safe. A day outside 0–6 becomes `1`, so the schedule keeps running on a day nobody chose. | `const day = Number.isInteger(entry.day) && … ? entry.day as number : 1` | Drop the entry (as for an invalid time) or read it as Off. | High |
| DEF-S21-17 | Improvement | Low | src/publishReport.ts:146 | **A missing `all` in a published table is read as 0**, so the viewer shows "{n} of 0 rows" (ViewerApp.tsx:194). The app's own writer always sets `all`, so this affects only damaged or edited files. | `all: typeof entry.all === 'number' ? entry.all : 0` | Fall back to `rows.length`. | High |
| DEF-S21-18 | Improvement | Low | src/components/NarrativeFields.tsx:24, 65; src/narratives.ts:97 | **Narrative defaults.** Ticking "Above / below a threshold" pre-fills `{ op: 'above', value: 0 }`, a placeholder rather than a value the owner chose (§12 "Pre-filled"). Clearing the field stores `NaN`. In "Biggest mover", a category with no number in a period counts as 0 (`?? 0`), so a category that has rows but a null value shows as a mover "up/down" by its full value. | `threshold: { op: 'above' as const, value: 0 }` (NarrativeFields.tsx:24); `value: event.target.value === '' ? Number.NaN : …` (:65); `const a = latest.get(key)?.value ?? 0, b = prior.get(key)?.value ?? 0` (narratives.ts:97). | Leave the threshold empty and require it (Add / Save already checks rules). Skip mover candidates whose value is null instead of using 0. | Medium |
| DEF-S21-19 | Improvement | Low | README.md:600 | **The README still uses the old name "Publish standalone HTML…"** for what narratives are included in. The button has been "Publish interactive HTML…" since v10.3 (OND-73). | "included in **Export PDF…** and **Publish standalone HTML…** as text" | Rename it in README. | High |

## 3. Counts

By severity: Critical 0 · High 2 · Medium 8 · Low 9 (total 19).

By category: Bug 5 (01, 06, 07, 10, 11) · Weak Design 10 (02, 03, 04, 05, 08, 09, 12, 13, 14, 15) · Improvement 4 (16, 17, 18, 19) · Open Item 0 · Future Item 0.

## 4. Defaults register (78 defaults)

| Default | Value | Location | Documented as | Verdict |
|---|---|---|---|---|
| Publish target | Desktop: save dialog; browser with File System Access: chosen file; otherwise download | publishTarget.ts:29 | OND-76 | OK |
| Scheduled run without File System Access | refused with reason | publishRun.ts:91 | LIM-44 | OK |
| Browser write permission asked | at most once per session, only when interactive | publishTarget.ts:92 | OND-76 | OK |
| Handle without queryPermission | treated as `granted` | publishTarget.ts:91 | — | Weak (DEF-S21-14) |
| Default file name | `safeName(page).html`; safeName fallback `Page`, at most 80 characters | standaloneHtml.ts:13; printExport.ts:32 | OND-76, PUB-12 "{page}.html" | OK |
| Picker id | `publish-${pageId}` cut to 32 characters | publishTarget.ts:77 | KB-248 | OK (fixed) |
| Download URL revoke | 1000 ms | publishTarget.ts:106 | — | OK |
| Schedule mode | Off | publishSchedule.ts:21 | PUB-18 "Off (the default)", OND-78 | OK |
| Schedule day | Monday (1) | publishSchedule.ts:21 | not documented | OK (only used when Weekly is chosen) |
| Schedule time | 07:00 | publishSchedule.ts:21 | not documented | Undocumented — minor |
| Schedule time zone | the computer's local time | publishSchedule.ts:4, 47 | OND-78 "(local)" | OK |
| Stored schedule with invalid mode | Off | publishSchedule.ts:32 | "read back strictly" | OK |
| Stored schedule with invalid day | Monday | publishSchedule.ts:35 | — | Improve (DEF-S21-16) |
| Stored tabs | at most 12; missing → all tabs | publishSchedule.ts:18; PublishPageButton.tsx:75 | PUB-16, PUB-18 | OK |
| Stored lastText / cutText | cut to 500 characters | publishSchedule.ts:37-38 | — | OK |
| Missed runs | run once at the next start | publishSchedule.ts:62-66 | OND-79, PUB-19 | OK |
| Time before the schedule was saved | not counted | publishSchedule.ts:64 | OND-79 | OK |
| Scheduler interval | 60 s, plus once at start | usePublishScheduler.ts:19-20 | OND-79 | OK |
| Scheduler `ready` when omitted | ready | usePublishScheduler.ts:12 | — | Weak (DEF-S21-12) |
| Scheduler waits for | `onDemand.loaded` and the dashboard module; not `store.ready`, Git errors or View as | usePublishScheduler.ts:12; App.tsx:456 | OND-79 | Bug (DEF-S21-01, -06, -07) |
| `lastRun` written | before the refusal checks | publishRun.ts:122 | OND-79 "counted" | Weak (DEF-S21-06, -11) |
| Schedule owner | none (the computer's schedule; runs for whoever is signed in) | publishSchedule.ts:13 | PUB-19, LIM-407 | Weak (DEF-S21-05) |
| Rights re-checked per scheduled run | yes (owner / manager; report page: `reason`) | publishRun.ts:123; PublishPageButton.tsx:61 | OND-79, PUB-19 | OK |
| Scheduled cut | the filters saved with the schedule, else the remembered ones (`rememberedCut`) | publishRun.ts:39, 126 | OND-96 | OK |
| Report-page scheduled filters | the filters on screen at run time | PublishPageButton.tsx:74-82 | PUB-20 | OK |
| Report-page scheduled people choices | saved ones, else `safePeopleChoices` | PublishPageButton.tsx:70 | PUB-18 | OK |
| Report-page schedule waits | while the dialog is open, during View as, and while no tile or table is shown | PublishPageButton.tsx:53, 65 | PUB-19 | Partial (DEF-S21-08, -11) |
| Table-page cut | Insights filter row; a Table page: every non-hidden row | publishData.ts:107-122 | OND-91 | Weak (DEF-S21-03) |
| Columns published | all page columns | publishData.ts:92 | OND-91 "cells" | Weak (DEF-S21-03) |
| Row authors published | `addedBy` / last updater (work e-mail) | publishData.ts:86-88 | OND-91 "who added it" | Weak (DEF-S21-02) |
| Hidden rows | never published | publishData.ts:109, 247 | OND-39, OND-91 | OK |
| Update log | never published | publishData.ts:81-89 | OND-91 | OK |
| Sample pages | refused (throw) | publishData.ts:108, 246 | OND-75 | OK |
| Dashboard period with nothing ticked | the current (UTC) year | publishData.ts:249-250; publishRun.ts:36 | OND-92, DSH-07 | OK (UTC, as the app's pages use) |
| Dashboard choices read back | at most 20 filters × 200 values × 120 characters | publishData.ts:72-74 | OND-96 "strictly" | OK |
| Hours choices | names: false, hideSmall: true, sample: false | publishData.ts:38 | OND-143, OND-144 | OK |
| Hours choices read back | strict; anything else → safe | publishData.ts:40-43 | OND-144 | OK |
| Hours choices initial in the pop-up | the last used for this page on this computer | PublishDialog.tsx:31 | OND-144 (remembered) vs §12 | Weak (DEF-S21-04) |
| Hours minimum group | 3 people | publishData.ts:157 | OND-143 | OK |
| Hours person columns never published | tw-person, tw-region, tw-role | publishData.ts:156 | OND-143 | OK |
| Hours team-member names for scrubbing | at least 3 characters, "Unassigned" excluded | publishData.ts:168 | OND-143 | OK |
| `samePerson` fallback | trim + lower case | publishData.ts:213 | DSH-16 | OK |
| Hours with no fetched data | published as an empty source, no note | publishData.ts:180, 226-229 | — | Bug (DEF-S21-01) |
| Colour pins named after a team member | dropped (not with names) | publishData.ts:284-288 | OND-143 | OK |
| Azure-query / Tool Validations blocks | never published | publishData.ts:258-266 | DSH-19, TVL-18 | OK |
| People choices | names: false, hideSmall: true | publishReport.ts:40 | PUB-08 | OK |
| People choices initial in the pop-up | the last used for this page on this computer | PublishPageButton.tsx:116 | PUB-08 (remembered) vs §12 | Weak (DEF-S21-04) |
| Minimum people (report page) | 3 | publishReport.ts:41 | PUB-10 | OK |
| Unmarked table or tile | not per person (published as shown) | publishCollect.ts:25, 52 | PUB-07, PUB-15 | Weak (DEF-S21-09) |
| Hand-built table name | `Table` | publishCollect.ts:55 | — | OK |
| Colspan honoured | at most 20 | publishCollect.ts:47 | — | OK |
| Team overview Tabs | all ticked | PublishPageButton.tsx:104 | PUB-16, §12 exception 2026-12-05 | OK (exception recorded) |
| Viewer filter row | nothing narrowed (every row of the file) | viewerFilterRules.ts:6-8, 24; ViewerApp.tsx:62, 102-103 | OND-95 | OK |
| Viewer year without dates | this UTC year | ViewerApp.tsx:27; viewerFilterRules.ts:24 | OND-95 | OK |
| Viewer dashboard tab / Rows of | the first tab / the first data source | ViewerApp.tsx:104-105, 109 | OND-97 | OK |
| Viewer columns | Added by / on shown; Last updated by / on hidden but exported | ViewerApp.tsx:160-163 | OND-97 | see DEF-S21-02 |
| Viewer publisher name missing | `unknown` | ViewerApp.tsx:48; standaloneHtml.ts:50 | LIM-44 | OK |
| Viewer theme | the file's own choice, else the system's | viewer.tsx:13 | OND-93 | OK |
| Unreadable data block | error notice, nothing drawn | ViewerApp.tsx:33; publishData.ts:303-311 | — | OK |
| Missing `all` in a report table | 0 | publishReport.ts:146 | — | Improve (DEF-S21-17) |
| File CSP | `default-src 'none'`, script/style by hash, `img-src data:` | standaloneHtml.ts:31 | OND-94 | OK |
| PDF charts | All | printExport.ts:11; PrintView.tsx:47-48 | OND-69 | OK |
| PDF "Include the active filters" | on | printExport.ts:11 | OND-69 | OK |
| PDF page size / orientation | A4 / landscape | printExport.ts:11 | OND-69 | OK |
| PDF footer date / time | both on, local zone, en-GB | printExport.ts:11, 15-19 | OND-69, OND-71 | OK |
| PDF margins | 12 mm sides and top, 16 mm bottom | printExport.ts:38 | — | Undocumented, OK |
| PDF file name | `{Sample-}{page}-{YYYY-MM-DD}.pdf` in local day | printExport.ts:28-31 | OND-72 | OK |
| Print view ready timeout | 5 s, then prints anyway | PrintView.tsx:104 | — | Weak (DEF-S21-13) |
| Narrative grain / mode / tone | month / every match / Info | narratives.ts:70; NarrativeFields.tsx:15; narratives.ts:193 | CHT-62, CHT-63, CHT-68 | OK |
| Narrative new rule | Total > (empty), Info | NarrativeFields.tsx:15 | CHT-63 | OK (never matches until filled) |
| Narrative threshold when ticked | above 0 | NarrativeFields.tsx:24 | — | Improve (DEF-S21-18) |
| Narrative change when the latest has no number | 0 → "unchanged" | narratives.ts:163 | CHT-62 | Bug (DEF-S21-10) |
| Narrative mover value missing | 0 | narratives.ts:97 | CHT-62 | Improve (DEF-S21-18) |
| Narrative missing amount | `—` | narratives.ts:37-39 | QV-58 | OK |
| Narrative rules max | 20 | NarrativeFields.tsx:30 | CHT-63 | OK |
| Meeting writers' rights guard before policy | refuse (`() => false`) | meetingWrites.ts:23; useAccess.ts:62 | PIR-47, PM-49 | OK |
| Meeting writers' refusal order | Git → sample → View as → read-only token → right → path | meetingWrites.ts:29-36, 47, 56 | PIR-47 | OK |
| Read-only token while unknown | writable | useGitStorage.ts:148 → meetingWrites.ts:34 | — | Weak (DEF-S21-15) |
| Template write enqueue | direct run when no queue is given | meetingWrites.ts:64 | GIT-17 | OK (callers pass the queue, useGitStorage.ts:1055) |

## 5. Not covered
- The figures that report pages draw while Git storage is still loading (DEF-S21-08) were not traced page by page.
- Whether `categoryTotals` is `null` for a bucket with rows, for each measure (DEF-S21-10), was not verified by running the code.
- The order in which the IndexedDB store and the On-Demand Git read finish (DEF-S21-01) was not measured. Only the failure path is certain.
- electron/html-publish.cjs and electron/pdf-export.cjs (the desktop side of the target and the PDF) are outside this slice.
- DataTable's export / publish column rules (PUB-04, `export: 'always'`) are in DataTable.tsx, outside this slice; only the registration lines were read.

## Memory
No user memory was used. The memory index was empty.
