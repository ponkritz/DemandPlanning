# S16 — Delivery plan (dp*), milestones, Epic & Feature setup — review-defaults

Reviewer: review-defaults (independent review team, read-only). Date: 2026-12-11.
Method: every file below read in full with the Read tool. Two findings were confirmed by running the slice's own code with
`node --experimental-strip-types` on scratch scripts (`s16-check.mts`, `s16-check2.mts` in the scratchpad): DEF-S16-05 and
DEF-S16-07. Everything else comes from reading the code, with call sites traced through `git grep` (App.tsx:160, :469-484,
:890; AzureConnections.tsx:51, :337-340; azureRead.ts:60-80; dpBoardMatch.ts:38-43; capacity.ts:337;
releaseSource.ts:248; access.ts:58).

## 1. Coverage

- src/dpBulk.ts — read in full
- src/dpBulkDates.ts — read in full
- src/dpBulkDateSettings.ts — read in full
- src/components/DpBulkCreate.tsx — read in full
- src/components/DpBulkDatesPanel.tsx — read in full
- src/dpCreatePlan.ts — read in full
- src/useDpCreateContext.ts — read in full
- src/dpMilestoneCore.ts — read in full
- src/dpMilestones.ts — read in full
- src/dpMilestoneMatches.ts — read in full
- src/dpMilestoneSprints.ts — read in full
- src/dpMilestoneSprintsJob.ts — read in full
- src/dpMilestoneSprintSettings.ts — read in full
- src/useDpMilestoneSprints.ts — read in full
- src/components/DpMilestoneSprintsPanel.tsx — read in full
- src/dpQueryColumns.ts — read in full
- src/dpReleases.ts — read in full
- src/ioccMilestones.ts — read in full
- src/components/IoccBulkCreate.tsx — read in full
- src/planningLock.ts — read in full
- src/planningSplit.ts — read in full
- src/epicSetup.ts — read in full
- src/useEpicSetup.ts — read in full
- src/components/EpicSetupPanel.tsx — read in full
- src/bulkEpics.ts — read in full
- src/components/BulkEpicsPanel.tsx — read in full
- src/useStreamEpics.ts — read in full
- src/components/FeatureEpicsPanel.tsx — read in full
- src/featureSetup.ts — read in full
- src/useFeatureSetup.ts — read in full
- src/components/FeatureEditor.tsx — read in full
- src/components/EpicFeatureEditor.tsx — read in full
- src/components/matchedFeatureColumns.tsx — read in full

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S16-01 | Bug | High | src/components/DpBulkCreate.tsx:49, :57-58, :62, :113; src/components/IoccBulkCreate.tsx:46, :53-54, :58, :100 | **DP and IOCC bulk Create Features pre-select the first of several PI / Sprint pairs**, and Create writes every Feature (Iteration Path = PI) and its User Stories (= Sprint) into it. When no pair is current, all *future* pairs are offered and the first is also pre-selected. This breaks UI-STANDARDS §12 ("with several (overlapping PI / Sprint), nothing is chosen and the person must pick") and DPF-04 ("with the PI / Sprint (chosen when several are current)"). This is the same defect S12 found in ContentBulkCreate (theme 17). | `const [choice, setChoice] = useState(0)` … `setPairs(current.length ? current : futureIterationPairs(options))` … `const pair = pairs?.[choice]`; with `pair` set, `blocked` is '' and Create is enabled. The `<select value={choice}>` shows index 0 already chosen. Trigger: two team schedules with overlapping current Sprints (or no current Sprint and three future ones) → open Create Features → Create without touching the select → N Features land in the first pair's PI / Sprint. The correct version already exists in FeatureEditor.tsx:174-176: it fills the pair only when exactly one is current (or none current and exactly one future), otherwise it leaves both empty with "Several current PI/Sprint branches overlap. Select the correct team schedule below." | Use FeatureEditor's rule. Start with `choice` = none when `pairs.length > 1`, add an empty "Select a PI / Sprint…" option, and block Create until a pair is chosen. Offer future pairs only as FeatureEditor does. Fix ContentBulkCreate the same way. | High |
| DEF-S16-02 | Weak Design | High | src/useStreamEpics.ts:21-30; src/useDpCreateContext.ts:13-19; src/dpBulkDateSettings.ts:23; src/useFeatureSetup.ts:19, :33; src/useEpicSetup.ts:16, :24; src/components/DpBulkCreate.tsx:63; src/components/IoccBulkCreate.tsx:59 | **The bulk write paths do not check that the shared settings were loaded from Git** (theme 7). The DP date columns, the bulk Epic, the Feature setup and the Epic setup all come from this browser's state or localStorage cache, falling back to the built-in defaults. That fallback can write wrong Start / Target dates, the wrong parent, or a stale DoD and stories for many Features at once. The DP milestone job is guarded against exactly this; the bulk pop-ups are not. | `useDpBulkDates()` → `dpBulkDatesOf(normalizeReleaseSourceSettings(useContext(ReleaseSettingsContext)).dpBulkDates)`, and the context is `store.state.releaseSourceSettings` (App.tsx:890). That is the IndexedDB copy, or nothing on a new browser or a computer without Git storage. In that case `dpBulkDatesOf(undefined)` = `{ start: 'DRPEDate', target: 'DDTDate' }`. Feature setup: the "cached … while Git is not connected" copy is kept on load error (`setState((current) => ({ ...current, scope, error }))`). `blocked` (DpBulkCreate.tsx:63) checks sample, PAT, Epic id, Epic on board, pair and ready rows, but not settings freshness. The guarded sibling is App.tsx:478, `settingsLoaded: git.connected && ['synced','saving'].includes(git.status) && !git.dirty`, which dpMilestoneSprintsBlocked uses (dpMilestoneSprintsJob.ts:133). Trigger: the team sets Target date from DRfH Date. A person whose Git storage is not connected, or whose load failed, runs DP Create Features → every Feature gets the DDT Date as Target date and month Tasks up to it. The pop-up names the column (DpBulkCreate.tsx:93) but does not say it is a fallback. | Block bulk Create (DP, IOCC, Content) with a reason until the shared settings, Feature setup and Epic setup are loaded from Git and not dirty, reusing the `settingsLoaded` rule. At least label the columns in the pop-up as "built-in default (shared setting not loaded)". | Medium (the IndexedDB contents on a fresh or Git-less browser were not checked at run time) |
| DEF-S16-03 | Weak Design | High | src/planningLock.ts:29-34; src/App.tsx:160 | **The month lock fails open while the shared lock settings are not loaded** (theme 8). `current` starts as `{}` and is then set every render from this browser's `capacitySettings`. On a browser without Git storage, after a failed load, or with `setup/capacity.json` missing (GIT-42: "capacity settings … as this browser has them"), an early lock ("Lock now", MON-23) or an earlier lock date set by an admin is unknown here, and `planningLockedNow` / `actualsLockedNow` report the month open. | `let current: LockSettings = {}` … `planningLocked(settings, month) = Boolean(settings.monthLocks?.[month]?.planLocked) \|\| now > endOfDay(planLockDate(settings, month))`, and planLockDate falls back to `defaultPlanLockDay` (5) when no `monthLocks` entry is there. Consumers: `adhocAfterLock` in DpBulkCreate.tsx:75, IoccBulkCreate.tsx:63 and FeatureEditor.tsx:104/:210/:221 (Tasks written without the `ad-hoc` tag), and the `planningLocked` / `actualsLocked` guards of `editWorkItem` (WorkItemEditor.tsx:86-87, :151, outside the slice). Trigger: an admin locks December planning early on 2 Dec; a person whose browser never loaded that capacity.json creates a DP bulk Feature on 3 Dec → its December Task is not tagged ad-hoc, and the Edit form lets them change Original Estimate in the locked month. | Keep a "lock settings loaded" flag. Until it is set, treat the current and previous month as locked for the guards (fail closed), or block the writes that depend on the lock with the reason "month locks not loaded from Git". | Medium (traced through the code; a live early lock was not exercised) |
| DEF-S16-04 | Bug | Medium | src/components/DpBulkCreate.tsx:47; src/components/IoccBulkCreate.tsx:44 | **Bulk Create accepts a Removed Epic as parent.** The single-release path for the same DP Epic excludes Removed Epics, so the two DP paths disagree (theme 5 / 17). | Bulk: `azure.items.find((item) => item.id === dpEpicId && item.workItemType === 'Epic')`. Single form: dpCreatePlan.ts:77, `… && item.state.trim().toLowerCase() !== 'removed'`. Trigger: the shared DP bulk Epic is set to Removed in Azure DevOps and the board is refetched → the bulk pop-up shows "Under Epic #… “title”" and creates every Feature under the Removed Epic. Create Feature on one row says "not on the loaded QMS-0025 board: choose the parent Epic". | Use one helper for "the bulk Epic on the board" (dpFormPrefill's rule) in DP, IOCC and Content bulk. | High |
| DEF-S16-05 | Bug | Medium | src/featureSetup.ts:211-213; src/useDpCreateContext.ts:15; src/components/IoccBulkCreate.tsx:26; src/dpBulk.ts:64, :116 | **A bulk Epic with no Feature setup of its own silently inherits All Epics.** DPF-09 says such an Epic "skips its releases with 'the … bulk Epic has no Feature setup'", but whenever All Epics has anything set, `chooseSetup` returns a setup, so that skip reason never appears. With a QE picked on the row (DPF-06), Features are created with the All Epics DoD and stories. The rules disagree: CON-97 says an Epic without a setup uses All Epics; DPF-09 says bulk skips it. | `const base = useMine ? personal : shared ?? (epicId != null && defaults && Object.keys(defaults).length ? { ...emptySetup(epicId), inherits: [...inheritFields] } : undefined)`. Run with All Epics = {DoD 'All-Epics DoD', 1 story} and Epic 4242 without a setup gave `source defaults setup? true DoD All-Epics DoD stories ['Generic story']`; `bulkSetFor` → that set. Even epicId 0 gives a setup (`epic 0 setup? true`). Because the emptySetup has no `qePage`, rows are skipped for "QE page columns are not set" until a person is picked; then they are created. | Decide which rule applies to bulk. Either skip "no Feature setup" when the Epic has no shared entry (pass a flag to chooseSetup), or update DPF-09 to say bulk uses All Epics, and state in the pop-up that the All Epics defaults are used. | High (run) |
| DEF-S16-06 | Bug | Medium | src/components/DpBulkCreate.tsx:65-76; src/components/IoccBulkCreate.tsx:61-70 | **Bulk Create does not re-check the PI / Sprint when it writes.** The pairs are read once when the pop-up opens. The single form re-reads them at Save and refuses a pair that is no longer current; bulk writes into whatever pair was current when the pop-up opened. | FeatureEditor.tsx:205-207: `const fresh = [...currentIterationPairs(choices), ...futureIterationPairs(choices)]; if (!fresh.some(...)) throw new Error('The selected PI/Sprint is no longer current. … No write was attempted.')`. The bulk `create()` uses `pair.pi.path` / `pair.sprint.path` from state with no re-read. Trigger: open DP Create Features on the last day of a Sprint, click Create after midnight UTC → every Feature's stories go into the finished Sprint. | Re-read the iterations at the start of the background job and stop with "no write was attempted" when the pair is no longer current or future, as FeatureEditor does. | High |
| DEF-S16-07 | Bug | Medium | src/dpBulk.ts:95-102 | **The QE's email comes from the first board person with the same display name** (theme 4). A QE-page name shared by two people (or a renamed person) resolves to whoever comes first in `azure.items`, and bulk assigns every Feature, story and month Task of those releases to that address. | `return board.find((item) => item.assignedToEmail && norm(personName(item.assignedTo ?? '')) === wanted)?.assignedToEmail ?? ''`. There is no ambiguity check. Two "Priya Sharma" entries with different emails on QMS-0025 → the first is chosen silently, and the pop-up's QePick shows that email as pre-filled. | When more than one email matches, leave the email empty with "several people named …: pick one" (the row is then skipped until picked, DPF-06). Better: let the QE page hold an email. | Medium |
| DEF-S16-08 | Bug | Medium | src/featureSetup.ts:133, :141; src/components/EpicFeatureEditor.tsx:129-133, :297 | **A Release Classification set loses every User Story after the 20th when saved, with no message.** The editor lets the person add any number and then reports "Saved to Git." Epic default stories keep up to 1000. This 20 limit is not in the requirements. | `cleanClassSets` → `stories: cleanStories(value.stories)`, with `const cleanStories = (input, max = 20) => … .slice(0, max)`; the Epic's own stories use `cleanStories(input.stories, 1000)`. Run: 25 stories in the Epic and in class set "Major" → after `parseFeatureSetup(serializeFeatureSetup(file))`: `epic stories 25 class set stories 20`. StoriesEditor's "＋ Add User Story" has no limit. | Use the same limit for class sets as for the Epic, or disable Add at the limit with the reason and refuse to save past it. Document the limit. | High (run) |
| DEF-S16-09 | Weak Design | Medium | src/components/FeatureEditor.tsx:72-73; src/components/DpBulkCreate.tsx:38-39 | **The same tick box has two defaults.** "Create Time Writing month Tasks from the Start date to the Target date" is ticked by default in New Feature, but unticked for a DP release and in DP bulk. DPF-16 itself says an optional tick box left unticked is what §12 requires ("so no choice is pre-selected for the person"), and §12 asks for a default that is "the same on every page that shows the same thing". Ticked, it writes one Task per month up to the Target date for the assignee, who may be someone else. | `const fromStart = fromStartChoice ?? !dp`. BKL-48: "It shall be ticked by default … and unticked by default on a DP release". DPF-16: "not ticked by default … no choice is pre-selected for the person (UI-STANDARDS §12)". | Bring this to the product owner: one default for the control. Either unticked everywhere (§12), or record a §12 exception for New Feature in UI-STANDARDS. | High |
| DEF-S16-10 | Weak Design | Medium | src/components/FeatureEpicsPanel.tsx:22-29, :34, :38 | **Each tick in "Epics to match Features in" changes a shared setting at once, and the default "none = whole board" is one click away** (themes 12 and 7). Unticking the last Epic, or "Clear: whole board", widens matching to the whole board. That moves the 100% rule of bulk and the Feature match that drives the DP milestone job's writes. There is no confirmation and no Save step in the panel. | `onChange={(event) => apply(event.target.checked ? [...chosen, epic.id] : chosen.filter(...))}`, with `apply` → `store.update(...)` and the audit entry written per tick. `dpBoardCandidates(board, [])` searches every Feature (dpBoardMatch.ts:39-41). Trigger: misclick on the only DP Epic → DP matching and the next milestone plan use the whole board. | Edit in a draft with Save and Cancel, and confirm "Whole board" with the §4 pop-up. Show "Whole board" as a named choice, not as the empty state. | Medium |
| DEF-S16-11 | Weak Design | Medium | src/components/DpBulkDatesPanel.tsx:37; src/components/DpMilestoneSprintsPanel.tsx:48; src/components/BulkEpicsPanel.tsx:38; src/components/FeatureEpicsPanel.tsx:27 | **The audit actor is hard-coded to `'u-owner'`** for the shared DP dates, the DP milestone switch, the shared bulk Epics and the Epics to match (theme 3). The same applies to the milestone job's audit at App.tsx:480, outside the slice. | `state.audits.unshift({ …, actor: 'u-owner', … })` in all four. DMS-17 asks for audit entries "with who and why" (MON-23 wording); this audit names a fixed id. | Use the signed-in person's id, as the theme's fix elsewhere does. | High |
| DEF-S16-12 | Improvement | Medium | src/components/DpMilestoneSprintsPanel.tsx:80-86 | **Switching automatic updates On can be confirmed without knowing what will be written.** DMS-15 asks for confirmation *with the totals*. When the DP data and the Time Writing data are not both loaded on this computer, the pop-up says the totals are "not known" and still allows "Switch on and save to Git", which enables automatic writes on every allowed person's computer. | `{totals ? \` Now: ${totals}.\` : ' What is due now is not known on this computer: …'}` and the submit button is always enabled. | Disable "Switch on" until the plan is loaded (view.ready), with the reason. Switching Off stays allowed. | High |
| DEF-S16-13 | Improvement | Low | src/bulkEpics.ts:18-22; src/components/DpBulkCreate.tsx:93; src/components/IoccBulkCreate.tsx:87 | **A personal bulk Epic overrides the shared one without saying so in the pop-up.** "Mine" (localStorage, kept indefinitely) wins over the team's shared Epic. The bulk pop-up says "Under Epic #id" but not that it is the person's own choice rather than the shared default. | `if (mine?.[stream]) return { epicId: mine[stream], source: 'mine' }`; the pop-ups read `.epicId` only, and `source` is not shown. | Show "(your own bulk Epic — the shared one is #…)" in the pop-up when `source === 'mine'` and it differs from the shared one. | High |
| DEF-S16-14 | Weak Design | Low | src/components/IoccBulkCreate.tsx:87; src/featureSetup.ts:7, :28-29, :48-51, :258-296; src/bulkEpics.ts:3-4; src/components/BulkEpicsPanel.tsx:43 | **Text and dead code still describe built-in Release / PU sets that DPF-09 retired.** The IOCC pop-up tells the user, when the Epic has no setup, that "DP's built-in Release / PU sets" will be used, but the code skips every row ("the IOCC bulk Epic has no Feature setup", dpBulk.ts:64). This is the residue of KB-52 / KB-56: the code is fixed, the text is not. `builtinSetup`, `fillMissingDoD`, `defaultDoDFor` and `featureDoD(kind)` have no caller in `src/` outside featureSetup.ts (git grep). | IoccBulkCreate.tsx:87: `<>DP's built-in Release / PU sets (Epic #{epicId \|\| '—'} has no Feature setup)</>`; featureSetup.ts:7: "An Epic without a setup keeps the built-in PU / Full Release milestones."; featureSetup.ts:29: "built-in values when the setup has none". | Replace the IOCC text with the skip reason. Remove the dead built-ins or mark them as test-only. Correct the comments (DPF-09). | High |
| DEF-S16-15 | Weak Design | Low | src/dpMilestoneSprints.ts:99; src/components/DpBulkCreate.tsx:75; src/components/IoccBulkCreate.tsx:70 | **Defaults are duplicated as literals** (theme 5). The plan's match threshold `threshold = 80` repeats `defaultMatchThreshold` (streams.ts:27). The bulk Task fallback `{ title: '{month} \| {feature}', … }` repeats `defaultTask` (featureSetup.ts:43). Changing one copy will not change the other. | `export function dpMilestonePlan({ …, threshold = 80 })`; `task: { ...(setup?.task ?? { title: '{month} \| {feature}', description: '', assignedTo: '', areaPath: '', iterationPath: '' }), … }`. | Import the constants. | High |
| DEF-S16-16 | Bug | Low | src/useDpMilestoneSprints.ts:56, :69 | **The DP milestone job's "today" is fixed when the app mounts.** In a tab left open past midnight UTC, `jobRanToday(today)` keeps the old day, so the new day's run never starts. `doneDay` also judges "a day in the future" and the daily match cache against the old day. | `const [today] = useState(utcToday)`. MON-22-style refresh ("checked again at least every minute") is not applied here. | Recompute `today` on each fetch (`timeWritingFetched` change) or on a minute timer. | High |
| DEF-S16-17 | Weak Design | Low | src/useDpMilestoneSprints.ts:65 | **`blocked` reads '' (not blocked) until the plan module has loaded.** The job cannot start without the module, but the view reports "not blocked" during that window. This is a display fail-open; the safe default `none.blocked = 'not-ready'` (line 17) is not used. | `const blocked = m ? m.dpMilestoneSprintsBlocked(guard) : ''`. | Use `'not-ready'` while `m` is null. | High |
| DEF-S16-18 | Improvement | Low | src/components/EpicFeatureEditor.tsx:112, :323; src/epicSetup.ts:92; src/components/EpicSetupPanel.tsx:89 | **Two defaults for a new Epic field.** Switching "Customize Fields & title" on adds `Program / Text / Optional / into Title`; "＋ Add field" (both editors) and the reader's fallback add an empty label `/ Text / Optional / into Description`. | `value.fields.push({ label: 'Program', type: 'text', ifEmpty: 'optional', into: 'title' })` vs `{ label: '', type: 'text', ifEmpty: 'optional', into: 'description' }`. | Use one default (an empty label, into Description) or document the Program pre-fill. | High |
| DEF-S16-19 | Open Item | Low | docs/REQUIREMENTS-SPECIFICATION.md (EPS-10); src/azureRead.ts:76-79; src/dpCreatePlan.ts:60-63 | **EPS-10 contradicts itself, and so do the comments.** It says a story is "never put in a finished Sprint", and later says a date in a gap goes to "the last Sprint that finished before that date … also when that Sprint has finished". The code follows the later text. The sprintOfDay comment still says "never put in a Sprint that has finished". LIM-435 records the behaviour. | azureRead.ts comment "so a story is never put in a Sprint that has finished"; dpCreatePlan.ts:62-63 `sprintHoldingDay(...)`, `held.gap && held.sprint` → the finished Sprint's path. | Reword EPS-10 and the comment so they say the same thing. | High |
| DEF-S16-20 | Open Item | Low | src/components/DpMilestoneSprintsPanel.tsx:12, :30, :55; src/components/DpBulkDatesPanel.tsx:19; src/access.ts:58 | **The documents and the code disagree on where the milestone switch is and which right it needs.** DMS-14 and the README put it in Admin → Streams → **Bulk creation**, where it is mounted (AzureConnections.tsx:340). The panel comment and DMS-18 say "Admin → Streams → DP milestone Sprints"; the eyebrow says "STREAM OPTIONS". The read-only text says the right is "Stream options", but the right's label is "Streams: Epics to match Features in, shared bulk creation Epics" (both panels get the same `canManage`). | `'Set by the roles allowed “Stream options” (shared); read only for you.'` vs access.ts:58 `label: 'Streams: Epics to match Features in, shared bulk creation Epics'`. | Use one place and one right name in the code, DMS-14, DMS-18 and the README. | High |
| DEF-S16-21 | Future Item | Low | src/dpBulkDates.ts:87-88; src/components/DpBulkCreate.tsx:108 | **No upper limit on month Tasks per Feature** (LIM-141, re-checked: still the case). A Target date far ahead (e.g. a "2099-12-31" placeholder in the DDT column) gives hundreds of Task writes per row. A row is only flagged above 12 Tasks. | `export const manyMonthTasks = 12` is used only for a warning line; Create is not blocked. | Consider a hard cap (e.g. 36) with confirmation above the warning level, or skip rows above the cap. | High |

### Re-checked entries of KNOWN-ISSUES / CODE-REVIEW-BACKLOG

- **KB-52, KB-56** (built-in Release / PU sets in bulk): fixed in code. `bulkSetFor` uses the Epic's setup and no built-ins (featureSetup.ts:73-75). The IOCC pop-up text and comments still describe the built-ins (DEF-S16-14).
- **LIM-141** (no month-Task cap): still accurate (DEF-S16-21).
- **LIM-181** (bulk sends no Priority, so Azure DevOps uses its default): still accurate. The bulk feature object (DpBulkCreate.tsx:73, IoccBulkCreate.tsx:69) has no `priority`.
- **LIM-435** (a gap gives the last finished Sprint, a finished holding Sprint gives the default Sprint): matches dpCreatePlan.ts:57-64.
- **LIM-437** (once a day per person): matches dpMilestoneMatches.ts:65-68 and useDpMilestoneSprints.ts:69. See DEF-S16-16 for the frozen day.
- **CR-PB-07** (actuals cutoff day): the code now has 4th of M+1, lock at the end of the UTC day (planningLock.ts:15, :18, :20). This matches MON-07 / MON-21. The time-zone part is fixed as stated.
- **OI-02**: a product-owner decision, still open; not judged here.
- **OI-22(a)** (FeatureEpicsPanel Epic picker is not the standard picker): still the case (FeatureEpicsPanel.tsx:37-38, a check list with its own search).

### Known themes checked in this slice

1 (permission in the component): the panels take `canManage`, which defaults to `false` in AzureConnections.tsx:51, so they fail closed. store.update itself checks nothing (theme 1 as known). 2 (View as): not judged for the bulk Azure writes (central guard outside the slice). 3: DEF-S16-11. 4: DEF-S16-07. 5: DEF-S16-04, -15. 6: not applicable. 7: DEF-S16-02, -10. 8: DEF-S16-03, -17. 9: not applicable. 10: bulk paths tag ad-hoc but rely on DEF-S16-03. 11: preview = save for DP (dpCreateLines feeds both). 12: DEF-S16-10. 13: none found. 14: bulk result keeps the created IDs ("n of m Features created: #…; Not created: …"), with a partial hierarchy merged (DpBulkCreate.tsx:79). 15: none (no Math.max on arrays). 16: none. 17: named in DEF-S16-01, -04, -06.

## 3. Defaults register

| Default | Value | Location | Documented as | Verdict |
|---|---|---|---|---|
| DP bulk Start date column | DRPEDate (DRPE Date, RPE) | src/dpBulkDateSettings.ts:7 | DPF-13, README "DP bulk creation dates" | OK |
| DP bulk Target date column | DDTDate (DDT Date, DT) | src/dpBulkDateSettings.ts:7 | DPF-13 | OK |
| Columns when the setting is unset or unloaded | the two built-ins above | src/dpBulkDateSettings.ts:23; src/useStreamEpics.ts:28-30 | DPF-13 ("files without the setting use the defaults") | Unsafe when not loaded (DEF-S16-02) |
| Invalid stored column name | dropped → default | src/dpBulkDateSettings.ts:17 | DPF-13 | OK (silent) |
| A default value is not stored | `undefined` in Git | src/dpBulkDateSettings.ts:17; src/components/DpBulkDatesPanel.tsx:35 | DPF-13 | OK |
| Date columns offered | query's …Date columns + 4 milestones always | src/dpBulkDates.ts:26-31 | DPF-13, LIM-140 | OK |
| Date value read | YYYY-MM-DD as is; ISO date-time → UTC day; else no date | src/dpBulkDates.ts:37-47 | DPF-14, NAV-51 | OK |
| Missing / invalid date | field left empty, row still created, note | src/dpBulkDates.ts:59-60 | DPF-14 | OK |
| Start after Target | row skipped | src/dpBulkDates.ts:64 | DPF-15 | OK |
| "Month Tasks Start→Target" (DP bulk) | unticked | src/components/DpBulkCreate.tsx:39 | DPF-16 | OK |
| "Month Tasks Start→Target" (New Feature) | ticked; unticked for a DP release | src/components/FeatureEditor.tsx:73 | BKL-48 / DPF-16 | Inconsistent (DEF-S16-09) |
| Month Tasks without a Start date | from the current (UTC) month | src/dpBulkDates.ts:78-81 | DPF-16, BKL-31 | OK |
| Month Tasks without a Target date | first month only | src/dpBulkDates.ts:83 | DPF-16 | OK |
| Many-month warning | > 12 Tasks, warning only, no cap | src/dpBulkDates.ts:88 | LIM-141 | Accepted limitation (DEF-S16-21) |
| Current month for bulk | `utcMonthLabel()` | src/components/DpBulkCreate.tsx:40; src/components/IoccBulkCreate.tsx:63 | NAV-51 | OK |
| Bulk PI / Sprint choice | index 0 of the pairs (pre-selected even when several) | src/components/DpBulkCreate.tsx:49; src/components/IoccBulkCreate.tsx:46 | DPF-04 "chosen when several are current", UI-STANDARDS §12 | Wrong (DEF-S16-01) |
| Bulk pairs when none current | every future pair, first pre-selected | src/components/DpBulkCreate.tsx:58; src/components/IoccBulkCreate.tsx:54 | not documented for bulk; FeatureEditor picks only a single future pair | Wrong (DEF-S16-01) |
| Bulk PI / Sprint re-check at write | none | src/components/DpBulkCreate.tsx:65-76 | — (FeatureEditor re-checks, :205-207) | Missing (DEF-S16-06) |
| Bulk Feature Area Path | the bulk Epic's Area Path | src/components/DpBulkCreate.tsx:73; src/components/IoccBulkCreate.tsx:69 | BKL-26 | OK |
| Bulk Feature Iteration / stories' Sprint | chosen PI / chosen Sprint | same lines | DPF-04 | OK (given the choice) |
| Bulk Review of Deliverables story | not created | src/components/DpBulkCreate.tsx:75; src/components/IoccBulkCreate.tsx:70 | DPF-17 | OK |
| Bulk Task template when setup has none | literal `{month} \| {feature}` | src/components/DpBulkCreate.tsx:75; src/components/IoccBulkCreate.tsx:70 | defaultTask (featureSetup.ts:43) | Duplicate (DEF-S16-15); unreachable in practice |
| Bulk Feature Priority | none sent → Azure DevOps 2 | src/components/DpBulkCreate.tsx:73 | LIM-181 | Accepted |
| Bulk assignee | QE email from the QE page, else row pick; no QE → skipped | src/dpBulk.ts:113-119, :128-135 | DPF-02, DPF-06 | OK (fail closed) |
| QE email from a name | first board person with that display name | src/dpBulk.ts:97-101 | not documented | Risky (DEF-S16-07) |
| QE product match | exact (normalised), else whole words either way | src/dpBulk.ts:35 | DPF-02 | OK |
| Possible QEs | at most 5, newest release first | src/dpBulk.ts:90 | DPF-03 | OK |
| Release number missing parts | read as 0, leading "v" ignored | src/dpBulk.ts:18-20; src/epicSetup.ts:221-225 | DPF-01 (retired), DPF-11 | OK |
| 100% match | score ≥ 100 → not created | src/dpBulk.ts:107 | DPF-05, BLK-01 | OK |
| Release Classification of a row | row pick, else detected | src/dpBulk.ts:59, :112 | DPF-08 | OK |
| Detection without rules | value named like the type (Major/Minor/MLD/Platform Update) | src/epicSetup.ts:236 | DPF-11 | OK |
| Detection with no rule for the part | '' → the Epic default set | src/epicSetup.ts:237-238 | DPF-11 | OK |
| Classification without its own set | the Epic's DoD and stories | src/featureSetup.ts:65-75 | DPF-07 | OK |
| DP bulk Epic id | mine, else shared, else 0 (Create blocked) | src/useDpCreateContext.ts:13; src/bulkEpics.ts:18-22 | QV-59 | OK (fail closed); "mine" not shown (DEF-S16-13) |
| IOCC bulk Epic id | same rule | src/components/IoccBulkCreate.tsx:25 | QV-59 | OK |
| Built-in bulk Epic | none | src/bulkEpics.ts:1-4 | QV-59 | OK |
| Bulk Epic on board check | any Epic with the id, Removed included | src/components/DpBulkCreate.tsx:47; src/components/IoccBulkCreate.tsx:44 | dpFormPrefill excludes Removed | Wrong (DEF-S16-04) |
| Setup used by bulk | shared first (preferShared true), All Epics if the Epic has none | src/useDpCreateContext.ts:15; src/featureSetup.ts:208-223 | DPF-17, CON-95/97 vs DPF-09 | Conflict (DEF-S16-05) |
| Feature setup / Epic setup when Git not loaded | last copy cached in localStorage | src/useFeatureSetup.ts:11, :19; src/useEpicSetup.ts:10, :16 | header comments ("while Git is not connected") | Risky for bulk (DEF-S16-02) |
| Story's Sprint from | None — the Sprint chosen | src/featureSetup.ts:131; src/components/EpicFeatureEditor.tsx:291 | EPS-10 | OK |
| Story Sprint, no / invalid / past date | default Sprint, with note | src/dpCreatePlan.ts:51-59 | EPS-10 | OK |
| Story Sprint, date in a gap | last Sprint before it (may be finished) | src/dpCreatePlan.ts:62-63 | EPS-10 (self-contradicting), LIM-435 | OK in code; doc issue (DEF-S16-19) |
| Single-form Parent Epic | blank; DP release: DP bulk Epic (not Removed) | src/components/FeatureEditor.tsx:50; src/dpCreatePlan.ts:77 | BKL-23, DPF-17 | OK |
| Single-form assignee | me; DP release: QE when on the board | src/components/FeatureEditor.tsx:53-56 | DPF-17 | OK |
| Single-form Priority | 2 | src/components/FeatureEditor.tsx:69 | BKL-52 | OK |
| Single-form PI / Sprint | auto only when exactly one current (or none current and one future) | src/components/FeatureEditor.tsx:174-176 | UI-STANDARDS §12 | OK (the sibling to reuse) |
| Single-form setup layer | mine first; DP release: shared | src/components/FeatureEditor.tsx:108 | DPF-17 | OK |
| Single-form optional stories | all ticked (new); none ticked (Complete children) | src/components/FeatureEditor.tsx:146 | BKL-38, featureSetup.ts header | OK (own creation) |
| Review of Deliverables story | ticked only when there are no stories; DP: unticked | src/components/FeatureEditor.tsx:151, :155 | DPF-17 | OK |
| Track hours per User Story | unticked | src/components/FeatureEditor.tsx:45 | BKL-55 | OK |
| Time Writing month | month shown, else current UTC month | src/components/FeatureEditor.tsx:88-89 | BKL-31, NAV-51 | OK |
| Start date empty | today | src/components/FeatureEditor.tsx:348 | BKL-31 | OK |
| Feature DoD | from the setup, else typed (no built-in) | src/components/FeatureEditor.tsx:137, :160 | DPF-09, CON-95 | OK |
| Default Task template | `{month} \| {feature}`, empty fields | src/featureSetup.ts:43 | CON-* | OK |
| Default Time Writing story | `{feature} - Time Writing` | src/featureSetup.ts:47 | CON-* | OK |
| Built-in DoD text PU / Release | "DT finished…", "IQOQ finished…" | src/featureSetup.ts:49-51, :258-296 | DPF-09 (no built-ins) | Dead code / contradicts (DEF-S16-14) |
| Complete children | on, unless the shared setup turns it off | src/featureSetup.ts:321 | BKL-38 | OK |
| Feature setup stories limit | 1000 per Epic, 20 per class set (silent) | src/featureSetup.ts:133, :141, :161 | not documented | Wrong (DEF-S16-08) |
| Class sets limit | 50 | src/featureSetup.ts:59 | not verified in docs | OK |
| Title fields limit | 5 | src/featureSetup.ts:54 | not verified | OK |
| Epic setup field limit | 12 | src/epicSetup.ts:37 | EPS-* (not verified) | OK |
| Classification rules limit | 50 | src/epicSetup.ts:25 | DPF-10 ("at most 50") | OK |
| Story templates limit | 200 | src/epicSetup.ts:47 | not verified | OK |
| List values limit | 500 per list | src/epicSetup.ts:60 | EPS (line 1349 "at most 500") | OK |
| New Epic field (＋ Add field / reader) | '' / Text / Optional / Description | src/epicSetup.ts:92; src/components/EpicSetupPanel.tsx:89; src/components/EpicFeatureEditor.tsx:323 | EPS-01…05 | OK |
| New Epic field (Customize on) | Program / Text / Optional / Title | src/components/EpicFeatureEditor.tsx:112 | not documented | Inconsistent (DEF-S16-18) |
| Unknown field type / ifEmpty / into | text / optional / description | src/epicSetup.ts:86, :92 | EPS | OK |
| Product Owner name fallback | the email's name part | src/epicSetup.ts:102 | EPS-11 | OK |
| Epic setup panel's Epic | the first Epic with a setup, else the first on the board | src/components/EpicSetupPanel.tsx:27 | — | OK |
| Setup per Epic start | All Epics (0) | src/components/EpicFeatureEditor.tsx:28 | CON-97 | OK |
| "Use my own version" | off | src/components/EpicFeatureEditor.tsx:29 | CON-95 | OK |
| Plan lock day | 5th of M | src/planningLock.ts:14 | MON-06, MON-21 | OK |
| Actuals lock day | 4th of M+1 | src/planningLock.ts:15 | MON-07, MON-21, CR-PB-07 | OK |
| Lock moment | end of the lock day, UTC | src/planningLock.ts:19-26 | NAV-51 | OK |
| Lock settings before / without the Git load | `{}`, then this browser's copy (defaults only) | src/planningLock.ts:29; src/App.tsx:160 | GIT-42 ("as this browser has them") | Fails open (DEF-S16-03) |
| DP milestone Sprints switch | Off (also for a file without it or an unreadable value) | src/dpMilestoneSprintSettings.ts:6, :13, :16 | DMS-14, README "Off by default" | OK |
| "Only milestones done on or after" | empty = every done milestone | src/dpMilestoneSprintSettings.ts:13; src/components/DpMilestoneSprintsPanel.tsx:63 | DMS-16 | OK |
| Milestone match threshold | 80 (literal) / sharedSettings ?? 80 | src/dpMilestoneSprints.ts:99; src/App.tsx:473 | DMS-03, QV-29 | OK value; duplicate (DEF-S16-15) |
| Epics searched with none chosen | whole board | src/dpBoardMatch.ts:38-41; src/components/FeatureEpicsPanel.tsx:33 | QV-57 | Documented; one-click widening (DEF-S16-10) |
| Sprint of a day | team's Sprints first; more than one → not moved | src/dpMilestoneSprints.ts:34-42 | DMS-05 | OK |
| Stories changed | only New or Active | src/dpMilestoneSprints.ts:47 | DMS-08 | OK |
| IQOQ | moved forward only, never closed | src/dpMilestoneSprints.ts:151-162 | DMS-07 | OK |
| Job guard order | sample, View as, rights, PAT, cloud, loaded, On | src/dpMilestoneSprintsJob.ts:127-135 | DMS-13 (fail closed) | OK |
| settingsLoaded | Git connected, synced/saving, not dirty | src/App.tsx:478 | DMS-13 | OK |
| View before the provider | blocked 'not-ready', on false, no plans | src/useDpMilestoneSprints.ts:17 | DMS-13 | OK |
| blocked before the module loads | '' | src/useDpMilestoneSprints.ts:65 | — | Display fail-open (DEF-S16-17) |
| Job's "today" | UTC day at mount, never refreshed | src/useDpMilestoneSprints.ts:56 | DMS-21 | Stale (DEF-S16-16) |
| Job frequency | once a day per person (localStorage day key) | src/dpMilestoneMatches.ts:66-68 | DMS-21, LIM-437 | OK |
| Daily matches kept | localStorage `…-dp-milestone-matches-v1`: day, threshold, Epics, IDs | src/dpMilestoneMatches.ts:10-29 | DMS-21 (never in Git) | OK (no personal data beyond release names / IDs) |
| Kept "no match" reused | only while the Feature count is unchanged | src/dpMilestoneMatches.ts:47 | DMS-21 | OK |
| Switch On confirmation | warning in the pop-up, allowed without totals | src/components/DpMilestoneSprintsPanel.tsx:85-86 | DMS-15 "with those totals" | Weak (DEF-S16-12) |
| Admin panels' right | `canManage` defaults to false | src/components/AzureConnections.tsx:51 | QV-59, DMS-14 | OK (fail closed); right name mismatch (DEF-S16-20) |
| Shared-save block | not connected / sample / read-only token | src/bulkEpics.ts:35-40 | QV-59 | OK |
| Personal bulk Epics | localStorage `demand-planning-bulk-epics-v1` | src/bulkEpics.ts:27-31 | QV-59, SET-29 | OK |
| Epics to match: stream shown first | first of epicMatchStreams | src/components/FeatureEpicsPanel.tsx:14 | QV-57 | OK |
| DP / IOCC / milestones month time zone | businessTimeZone (UTC) when not given | src/dpMilestones.ts:25; src/ioccMilestones.ts:48; src/releaseSource.ts:248 | NAV-51 | OK |
| DP milestone "Done" | case and spaces ignored | src/dpMilestones.ts:26; src/dpMilestoneSprints.ts:46 | QV-24…26, DMS-02 | OK |
| Planned milestone statuses | Planned, ToBePlanned | src/dpMilestones.ts:72 | QV-54 | OK |
| DP release key | PsName + Release, else `#id` | src/dpMilestones.ts:29 | QV-56 | OK |
| DHFI date | Author Approval Date, else Closed Date | src/dpReleases.ts:89 | DP releases header | OK |
| Release-results cache | last 6 inputs | src/dpReleases.ts:110-116 | KB-27 | OK |
| Field-index shapes cache | cleared at 2000 | src/dpReleases.ts:34 | KB-27 | OK |
| Planning data file | `planning-data.json`, parts in `setup/` | src/planningSplit.ts:8-31 | GIT-41 | OK |
| Missing part file | empty for people / rules / scopes / links / release settings; browser's copy for capacity and Table defaults | src/planningSplit.ts:66-74 | GIT-42 | OK as documented; drives DEF-S16-02/-03 |
| Empty commit message | "Update planning data" | src/planningSplit.ts:135 | GIT-43 | OK |
| Matched Feature columns without a match | "—" in all three | src/components/matchedFeatureColumns.tsx:14-16 | QV-65 | OK |

**Defaults inventoried: 105.**

## 4. Counts

By severity: Critical 0 · High 3 · Medium 9 · Low 9 (total 21).

By category: Bug 7 (DEF-S16-01, -04, -05, -06, -07, -08, -16) · Weak Design 8 (-02, -03, -09, -10, -11, -14, -15, -17) · Improvement 3 (-12, -13, -18) · Open Item 2 (-19, -20) · Future Item 1 (-21).

## 5. Not covered

- The central Azure write guard (`requestAzure` / `assertWritableBase`, View as, rights) for the bulk writes is outside the slice; I did not re-verify that bulk Create refuses in View as or for a read-only role. The pop-ups' own `blocked` does not check either.
- The contents of the IndexedDB / localStorage copies on a real fresh or Git-less browser (DEF-S16-02, -03) were traced in the code, not observed in a browser.
- The size limits marked "not verified" in the register were not found in the requirements by a text search; there may be wording I missed.
- No browser check was made: all UI defaults here come from reading the code.
