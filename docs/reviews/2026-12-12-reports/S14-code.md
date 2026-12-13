# S14 — Capacity, team capacity, leave, time writing, month tasks, calculation profiles — review-code

Role: review-code (types/casts, lint, security, performance/memory, dependencies). Read-only review; nothing under
/home/user/Test was changed.

## 1. Files read

| File | Coverage |
|---|---|
| /home/user/Test/src/capacity.ts | read in full (700 lines, in two parts) |
| /home/user/Test/src/teamCapacity.ts | read in full |
| /home/user/Test/src/pages/TeamCapacityPage.tsx | read in full |
| /home/user/Test/src/components/CapacityRolesPanel.tsx | read in full |
| /home/user/Test/src/components/CapacitySettingEditors.tsx | read in full |
| /home/user/Test/src/leaveGuard.ts | read in full |
| /home/user/Test/src/storyHours.ts | read in full |
| /home/user/Test/src/useStoryHours.ts | read in full |
| /home/user/Test/src/components/HoursPerStoryPanel.tsx | read in full |
| /home/user/Test/src/components/SharedTimePanel.tsx | read in full |
| /home/user/Test/src/timeWritingSave.ts | read in full |
| /home/user/Test/src/timeWritingTitleScan.ts | read in full |
| /home/user/Test/src/useTimeWritingTitleCheck.ts | read in full |
| /home/user/Test/src/components/FixTimeWritingTitles.tsx | read in full |
| /home/user/Test/src/components/MoveTimeWritingItems.tsx | read in full |
| /home/user/Test/src/monthTaskStates.ts | read in full |
| /home/user/Test/src/monthTaskAction.ts | read in full |
| /home/user/Test/src/useMonthTaskStates.ts | read in full |
| /home/user/Test/src/components/MonthTasksDialog.tsx | read in full |
| /home/user/Test/src/components/MonthOverview.tsx | read in full |
| /home/user/Test/src/components/DpMonthCounts.tsx | read in full |
| /home/user/Test/src/featureMonths.ts | read in full |
| /home/user/Test/src/calculationProfiles.ts | read in full |
| /home/user/Test/src/components/CalculationProfilesPanel.tsx | read in full |
| /home/user/Test/src/cpReporting.ts | read in full |
| /home/user/Test/src/components/CpReportView.tsx | read in full |

Read as supporting evidence (outside the slice, not reviewed line by line): src/azureClient.ts (write guard,
lines 190-260), src/azureDevOps.ts (80-94, 375-470, 474-521), src/csv.ts, src/useCan.ts, src/planningLock.ts (21-34),
src/useGitStorage.ts (880-900), src/pages/SprintCheckPage.tsx (60-66).

## 2. Checks run

* `npx tsc -b` — **clean**, no diagnostics. (Two proxy-rejected outbound connections to redirector.gvt1.com were logged
  by the sandbox; unrelated to the build result.)
* `pnpm lint` is `oxlint`. `npx oxlint` over the 26 slice files — **no warnings, no errors** (exit 0). The whole-repo run
  reports 15 warnings, none of them in this slice (App.tsx, DataTable.tsx, useGitStorage.ts, GuidedTour.tsx,
  PublishDialog.tsx, usePersonalViews.ts, WorkItemEditor.tsx).
* ESLint is not configured in this repository (`npx eslint` fails: no eslint.config.*), which matters for CR-S14-10.

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| CR-S14-01 | Bug | Critical | src/components/MonthTasksDialog.tsx:61-70, src/monthTaskAction.ts:23-34, src/azureDevOps.ts:480-499 + 80-94 | The "＋ Time Writing Task" path writes Original Estimate and Completed Work to Azure DevOps **without any month-lock check**, so hours can be written into a month whose plan or actuals are locked (MON-06/MON-07). The lock rule lives only in other UI components and in `editWorkItem`, not in the hours writer. | `MonthTasksDialog.save()` validates only the number range (`hours(...)`: `number < 0 || number > 1000000`) and blocks Completed Work for *future* months only (`isFutureMonth(label, todayLabel)`); the month comes from a free `<input type="month">` with no min. `monthTaskAction.addMonthTasksFor` passes the typed hours on with `adhoc: adhocAfterLock(entry.month)` but no lock refusal. `addMonthTasks` (azureDevOps.ts:491) calls `updateAzureTimeWritingEffort(config, pat, task.id, plan, entry.completedWork, false, transport)`, whose signature (line 80) takes **no** `EditLockRules` and performs no lock check; `requestAzure` has no lock guard either (grep for lock/Lock in src/azureClient.ts returns only comments). By contrast `editWorkItem` (azureDevOps.ts:740-741) refuses a plan change when `rules.planningLocked(...)` **or** the Task is ad-hoc, and refuses an actual change when the actuals are locked. Trigger: open ＋ Time Writing Task on a Feature, pick a month whose actuals lock date has passed (or whose plan is locked), type hours, Add — the hours are written and read back. Re-confirms CODE-REVIEW-BACKLOG CR-P1-02 / CR-PB-01 in this slice. | Enforce the lock inside the writer: give `updateAzureTimeWritingEffort` the same `EditLockRules` as `editWorkItem` (default to `planningLockedNow` / `actualsLockedNow`) and fail closed; disable the fields in the dialog as a second line only. | High |
| CR-S14-02 | Bug | High | src/pages/TeamCapacityPage.tsx:140 | The audit entry of "Same person as…" hard-codes `actor: 'u-owner'`, so every profile link made from Team Capacity is recorded against the tool owner instead of the person who made it. The audit trail is therefore wrong for anyone else with `people.edit`. | `draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'Resource', entityId: to, detail: detail.slice(0, 2000) })` — no viewer identity is read, although the component already has the access context (`useWriteBlock()` at line 59). Trigger: any non-owner user with the right presses Same person as… → the History row names `u-owner`. Cross-cutting issue confirmed here. | Take the actor from the signed-in viewer (the same source the access policy uses) in one shared helper, and fail the write when the actor is unknown rather than defaulting to the owner. | High |
| CR-S14-03 | Weak Design | Medium | src/useStoryHours.ts:34-41, src/components/HoursPerStoryPanel.tsx:22 + 43-48, src/useGitStorage.ts:896-900 | The shared-Git write of `story-hours.json` is guarded only in the component. `useStoryHours.change()` and `git.writeStoryHours()` check connection and sample, but neither checks the `setup.feature` right nor "View as", so the right is enforced nowhere inside the writer — the opposite of the Azure path, where `requestAzure` re-checks permissions, sample and View as centrally (src/azureClient.ts:242-249). | `HoursPerStoryPanel`: `const blocked = store.blockFor(can('setup.feature'))` only disables the buttons; `useStoryHours.change` calls `git.writeStoryHours(serializeStoryHours(next), message)` with no check; `writeStoryHours` body is `if (!config || !token) throw …; if (isSample) throw …; return queueText(...)`. Grep for `assertNotViewingAs`/`viewingAs` in src/useGitStorage.ts: no matches. No second caller exists today, so no live unauthorized path was proven. | Move the right and View-as checks into the Git writers (or a single `assertGitWriteAllowed(file, action)` used by `queueText`), keeping the UI block as the visible reason only. | Medium |
| CR-S14-04 | Improvement | Medium | src/components/MonthOverview.tsx:39, 45, 72 | `MonthSections` recomputes the whole capacity model **and** a 12-month trend on every render, with no `useMemo`; on Pulse Check (`utilizationOnly`) the 12-month result is computed and then never used, because its only consumer is in the `!utilizationOnly` branch. | Line 39 `const model = capacityModel(items, month, settings)`; line 45 `const colors = epicColors(monthlyHours(items, month, 12, settings))` — `monthlyHours` runs `capacityModel` once per month (src/capacity.ts:535-547), i.e. 12 full passes over every work item; `colors` is used only at line 72 inside `{!utilizationOnly && …}`. Caller: src/pages/PulseCheckPage.tsx:210 `<MonthSections … utilizationOnly />`. Related to KNOWN-ISSUES KB-27 (Pulse Check freeze), which is recorded as fixed for the tree/field caches but leaves this render cost. | Memoize `model` and `colors` on `[items, month, settings]` and compute `colors` only when `!utilizationOnly`. | High |
| CR-S14-05 | Improvement | Medium | src/components/SharedTimePanel.tsx:22, 26 | The Admin shared-time panel builds a map of all work items and runs the full `capacityModel` on **every render**, so every keystroke in the "Epic or Feature ID" or "Name" field re-runs the month's whole capacity calculation. | Line 22 `const byId = new Map(items.filter(…).map(…))`, line 26 `const model = capacityModel(items, month, settings)`; both are plain statements in the component body, while `setId`/`setLabel` (lines 53, 56) re-render on each character. | Wrap `byId`, `model` and `effect` in `useMemo` on `[items, month, settings]`. | High |
| CR-S14-06 | Weak Design | Medium | src/storyHours.ts:93-96 + 103, src/monthTaskStates.ts:52-59 + 86-92 + 102-116 + 136-138 | Several hot helpers rebuild a full index of every work item on each call, giving quadratic scans over the whole backlog. | `epicAbove` starts with `const byId = new Map(items.map(…))` and is called once **per Feature** from `storyHoursRows` (line 103), inside a loop over all items. `featureAbove` likewise builds `new Map(items.filter(…).map(…))` per call and is called per Task from `closeReason` (line 90) inside `ownMonthTaskPlan`'s loop over every month Task (line 102-106) and from `featuresWorkingOn` (line 137). `storyOf` (line 53) uses `items.find` per Task. With ~10k fetched items and hundreds of Features/Tasks this is millions of map insertions per page render / per background check. | Build the id map once per call site (or accept a prepared `ReadonlyMap`, as `taskChain` in teamCapacity.ts:75 already does) and pass it down. | High |
| CR-S14-07 | Improvement | Medium | src/components/FixTimeWritingTitles.tsx:17, src/useTimeWritingTitleCheck.ts:10-22, src/timeWritingTitleScan.ts:43-87 | Neither the "Fix Time Writing titles…" dialog nor the automatic BKL-54 load check tests whether the connection is on-premises, so on an on-prem Time Writing connection they read up to 50 (dialog) or 10 (page load) Features' title history and then every rename fails in the transport. The constraint itself holds — the write is refused centrally — but the work is wasted and the dialog invites a run that cannot succeed. | `FixTimeWritingTitlesButton`: `const blocked = why('work.edit') || (azure.isSample ? … : !azure.config || !azure.pat.trim() ? … : '')` — no `isCloudBase` test; `useTimeWritingTitleCheck`: `const allowed = can('work.edit') && Boolean(azure.config && azure.pat.trim()) && !azure.isSample`. The central guard is src/azureClient.ts:236-237 `assertWritableBase` ("on-premises servers are read-only"), and failures are swallowed (`catch { /* silent */ }`, timeWritingTitleScan.ts:84). The sibling panel does it correctly: src/components/MoveTimeWritingItems.tsx:28 `const onPremises = azure.config && !isCloudBase(collectionUrl(azure.config)) ? … : ''`, and src/monthTaskStates.ts:149 does it for the state check. | Add the same `isCloudBase(collectionUrl(config))` reason to both, so nothing is read or offered for an on-prem connection. | High |
| CR-S14-08 | Weak Design | Low | src/capacity.ts:341-344 vs 356-359, src/components/CapacityRolesPanel.tsx:13-15 | `CapacityRoles.excludedAccessRoles` is validated, defaulted (`['People Manager']`) and persisted, but is never read by any capacity rule; the comment above it contradicts the code. | Comment at lines 341-342: "Built-in: Lead and Manager (team roles) and People Manager (app access role, or the People manager tick in Resources) are left out." The only consumer, `roleExclusion` (lines 356-359), reads `roles.excludedResourceRoles` only and returns `undefined` otherwise; the panel edits only `resourceRoles`. `settings.accessRoles` (capacity.ts:75, 338) is likewise unused by any capacity figure (only src/piMeetingData.ts reads it). | Either apply or delete `excludedAccessRoles`/`accessRoles` from `CapacitySettings`, and correct the comment to match CAP-57 (team role only). | High |
| CR-S14-09 | Bug | Low | src/components/MonthOverview.tsx:41 | The role/region sub-line of the utilization table looks the profile up by the raw Azure DevOps name, bypassing the CAP-68 name folding every capacity figure uses, so a person whose profile is saved under another spelling (letter case, spaces, "Surname , First", or matched by e-mail) shows no role or region although their dates and capacity are taken from that profile. | `const profileLine = (name: string) => [settings.profiles?.[name]?.role, settings.profiles?.[name]?.region].filter(Boolean).join(' · ')` — direct index, while the model uses `profileOf(name, settings)` (src/capacity.ts:309-315, 390). Trigger: profile saved as "Doe, Jane", Azure DevOps reports "Doe , Jane" → row shows the person with capacity but an empty role/region line. | Use `profileOf(name, settings)` here (and anywhere else indexing `settings.profiles` by an Azure name). | High |
| CR-S14-10 | Improvement | Low | src/pages/TeamCapacityPage.tsx:61-62 | An inline lint suppression names a rule this repository does not run, and the memo it silences depends on hidden module state. | `const settings = useMemo(() => capacityContext(store.state), [store.state, emailsVersion]) // eslint-disable-line react-hooks/exhaustive-deps` — `pnpm lint` is `oxlint` (package.json) and no `eslint.config.*` exists, so the comment is inert documentation. `capacityContext` (src/capacity.ts:337-339) also reads module-level `currentAccessRoles`, for which there is no version counter (only `azureEmailsVersion` exists), so that part of the memo can be stale; harmless today only because of CR-S14-08. | Drop the dead suppression (or add an oxlint-recognised one) and make the memo key cover every input of `capacityContext`, or give access roles a version counter like the e-mails. | High |
| CR-S14-11 | Weak Design | Low | src/components/MoveTimeWritingItems.tsx:45, src/components/FixTimeWritingTitles.tsx:32 + 52 | Non-null assertions on `azure.config` inside write dialogs rest on a caller-supplied `blocked` string rather than on a local check, so the safety of the PAT/config invariant is not visible at the assertion. | `const [opened] = useState(() => ({ config: azure.config!, pat: azure.pat, rows }))`; `const opened = useRef({ config: azure.config!, pat: azure.pat, … })`; `const config = azure.config!, pat = azure.pat`. Verified safe today: src/pages/SprintCheckPage.tsx:63 sets `blocked` when `!config || !pat.trim()`, and `FixTimeWritingTitlesButton` tests `!azure.config` before rendering the dialog. | Narrow once (`if (!azure.config) return null`) and pass the narrowed config, so the invariant is enforced where it is used. | High |

### Backlog / known-issue entries re-checked in this slice

* **CR-P1-02 / CR-PB-01** (month Task creation and bulk writes bypass Plan/Actual locks) — **still open**, re-confirmed as
  CR-S14-01 with the exact code path.
* **CR-PB-10** (retrying Time Writing title sync skips Tasks left behind by a partial failure because the Story title is
  already current) — **largely mitigated, bounded**: `timeWritingTitlePlan` (azureDevOps.ts:393-396) handles the
  story-already-renamed case by proving the Task's old name from the Feature's title history, and
  `timeWritingTitlesSuspect(…, true)` triggers that history read. The residual gap is bounded reads, not silence: the
  history is the first 200 updates only (azureDevOps.ts:428-430) and at most `scanHistoryLimit = 50` /
  `loadCheckLimit = 10` Features per run (timeWritingTitleScan.ts:9-10, 50-55), after which the row is shown "Not
  proven" and left unticked. No finding raised.
* **KB-27** (Pulse Check froze on open) — the caches it describes are present (cpReporting.ts:27-50, 225-239), but the
  per-render capacity work of CR-S14-04 remains on the same page.
* No KNOWN-ISSUES or backlog row mentions `u-owner`, `story-hours`, `setup.feature` or the per-render `capacityModel`
  calls, so CR-S14-02…CR-S14-05 are not covered by an accepted entry.

### Traced clean (no finding)

* **Writes vs. on-premises.** Every write reaching Azure DevOps from this slice goes through `requestAzure`, which calls
  `assertWritableBase` (src/azureClient.ts:236-237, `isCloudBase` = hostname is exactly `dev.azure.com`) and refuses the
  change on any other host: renames (`renameAtCurrentRevision` → `editWorkItem`), state changes
  (`closeChain` via useMonthTaskStates), `updateAzureWorkItem` (iteration path), `addMonthTasks`
  (`create-child`, `update-time-writing-effort`). `monthTaskStatesBlocked` (monthTaskStates.ts:144-152) and
  `MoveTimeWritingPanel` additionally refuse on-prem up front. No code in the slice builds its own request or bypasses
  the transport.
* **WIQL injection.** No user-entered name, title or month reaches a WIQL clause in this slice. The only queries behind
  these paths are `directChildren` (azureDevOps.ts:123, `literal(config.project)` with `''`-escaping plus a numeric
  parent id) and `@Me`-based reads; title scans use the `updates` and `items` REST operations with numeric ids, and
  renames send the title as a JSON patch value, never as query text.
* **PATs.** PATs are only passed as function arguments to the transport (`opened.pat`, `azure.pat`, `workspace.pat`). No
  PAT is written into state, audit entries, `recordJob`/`runInBackground` texts (ids only), the localStorage cache
  (`useStoryHours` stores the parsed file), the Git payloads (`storyHours.who()` replaces anything containing `@` with
  "someone"; `nameOf` strips `<…>`), or any error message.
* **CSV / export.** `CpReportView.evidenceCsv` sends every cell through `csvCell` (src/csv.ts), which prefixes
  formula-like values and quotes correctly; no `dangerouslySetInnerHTML` anywhere in the slice; all external links use
  `target="_blank" rel="noreferrer"`.
* **Untrusted-input validation.** The readers of shared/Git data are strict and bounded: `normalizeCapacitySettings`,
  `normalizeProfiles`, `normalizeSharedTime`, `normalizeStandardHours`, `normalizeCapacityRoles`,
  `normalizeCalculationProfiles` (≤20, id pattern, fixed-hours range), `normalizeProfileTerms` (≤30, name pattern),
  `normalizeFigureLocks` (month pattern, ≤5 locks, ≤500 people, ≤100 streams), `parseStoryHours`
  (schema/kind/key checks, ≤5000 entries). The `as` casts I checked are all post-validation narrowings
  (`regions.includes(input.region as Region)`, the `Shared:` regex capture at capacity.ts:409, `pick()` in
  calculationProfiles.ts:125) — none of them lies about the data.
* **Caches and listeners.** `squashed` (≥50000 → clear), `keyIndexesShapes` and `byShape` (≥2000 → clear) are bounded;
  `profileIndex`, `keyIndexes`, `treeIndexes` are WeakMaps; `timeWritingSave`/`leaveGuard` listener sets return their
  unsubscribe; `useTimeWritingTitleCheck`, `useMonthTaskStates`, `FixTimeWritingTitlesDialog` and
  `MoveTimeWritingDialog` all cancel with `active`/`live` flags or `tried` refs, so no timer or listener is left behind.
* **Dependencies.** This slice adds no dependency and imports nothing outside `react` and the repository's own modules.
* **Concurrency on writes.** `renameAtCurrentRevision` (title + state re-checked at the read revision) and the move job
  (each item re-read, skipped when closed/removed/already moved) both guard against a change in between.

## 4. Not covered

* **Whether writing hours into a locked month is also refused by Azure DevOps or by a server-side rule** — not verified;
  the finding CR-S14-01 is about the app's own control only.
* **Runtime cost of CR-S14-04…CR-S14-06** — measured by reading the code, not profiled in a browser; no E2E or
  performance run was made (brief: no full E2E).
* **`closeChain.ts`** (the writer the `useMonthTaskStates` hook lazy-imports) is outside the slice; I checked only that
  the hook's guard and the central write guard apply to it.
* **Whether `can()` reflects "View as"** — not traced into `useAccess`/`access.ts`, which is why CR-S14-03 is Medium and
  not higher.

## 5. Counts

By severity: Critical 1, High 1, Medium 4, Low 5 (11 findings).
By category: Bug 3, Weak Design 4, Improvement 4, Open Item 0, Future Item 0.
