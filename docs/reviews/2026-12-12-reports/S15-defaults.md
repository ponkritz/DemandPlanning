# S15 — Design Defaults review (review-defaults)

Slice S15: My work, activities, story templates, naming patterns, board. Read only; I made no edits. Each finding rests on reading the code and following its callers. I did not run tests or a browser.

## 1. Coverage list

- src/myWork.ts — read in full (510 lines)
- src/useMyWork.ts — read in full (40)
- src/pages/MyWorkPage.tsx — read in full (201)
- src/pages/MyActivitiesPage.tsx — read in full (681; read in two parts, 1–498 and 499–681)
- src/myStoryTemplates.ts — read in full (134)
- src/useMyStoryTemplates.ts — read in full (33)
- src/components/MyStoryTemplatesPanel.tsx — read in full (61)
- src/components/StoryTemplatesPanel.tsx — read in full (100)
- src/components/StoryTemplatePick.tsx — read in full (19)
- src/components/StoryEditor.tsx — read in full (120)
- src/myNamingPatterns.ts — read in full (36)
- src/namingPatterns.ts — read in full (106)
- src/components/NamingPatternsPanel.tsx — read in full (72)
- src/pages/DiscussionSearch.tsx — read in full (40)
- src/pages/SprintCheckPage.tsx — read in full (218)
- src/pages/BoardPage.tsx — read in full (394)
- src/dpBoardMatch.ts — read in full (93)
- src/useDpBoardColumn.tsx — read in full (21)
- src/components/DpBoardColumn.tsx — read in full (27)

I read these outside the slice only to trace defaults: src/capacity.ts:88,180-226 (capacity defaults), src/planningLock.ts:14-24, src/store.ts:8-40 and src/seed.ts (no capacitySettings in the seed), src/App.tsx:185-255,296,458,462,944,971-979, src/pages/registry.ts:17-19, src/useAccess.ts:25-95, src/viewAs.ts, src/azureClient.ts:206-245, src/useCan.ts, src/useFeatureSetup.ts:10-64, src/components/FeatureEditor.tsx:23-50,319, src/components/ReleaseFeatureEditor.tsx:20-39, src/components/MonthTasksDialog.tsx:25-27, src/toolQueries.ts:219-231, src/azureRead.ts:216.

KNOWN-ISSUES / CODE-REVIEW-BACKLOG entries rechecked:
- KB-242 (holiday offered as leave Feature, src/myWork.ts): **fixed** in code. `leaveTaskCandidates` skips shared-time Features (`|| shared(item)) continue`, myWork.ts:166). `monthTaskCandidates` drops holiday Features (myWork.ts:204-205). `addActivityChoices` drops holiday Features (myWork.ts:257).
- No CODE-REVIEW-BACKLOG entry names a file of this slice (git grep over both documents).
- SE-108 (streams review, FeatureEditor pre-selecting an Epic): the call sites in this slice still pass a "default" Epic, which the editor ignores. See DEF-S15-13.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S15-01 | Bug | High | src/pages/SprintCheckPage.tsx:53,65,132,174-175; src/useMyWork.ts:19 | **Sprint check pre-ticks every move candidate, including another person's User Stories.** `skipMove` starts empty and is reset to empty after Find current Sprint and after each change of target or states, so every listed story is ticked. The list is built for `my.me`. When the top-bar Person picker names someone else, `my.me` becomes `{ name: chosen }`, so the list holds that person's stories, all ticked. One "Move N items" confirm then rewrites their Iteration Paths. UI-STANDARDS §12: "other people's items start unticked". ATM-08 speaks of "my pending User Stories". The same page also offers State-check Close / Set Active / Move to PI on the other person's Features (`stateChecks(azure.items, my.me…)`, :67). (Theme 13) | `const [skipMove, setSkipMove] = useState<Set<number>>(new Set())`; `checked={!skipMove.has(item.id)}`; `me = viewed ?? (chosen && chosen !== nameFromEmail ? { name: chosen } : …)`. Sequence: Person → "Ana" → Find current Sprint → Move N items → OK. Ana's past-Sprint stories are moved. | When the person shown is not the viewer, start every row unticked (or offer Move only for yourself). Say on the panel whose items are listed. | High |
| DEF-S15-02 | Bug | High | src/pages/MyActivitiesPage.tsx:116-118,146-147,273-274,301-304,467; src/capacity.ts:88; src/seed.ts (no capacitySettings) | **Time Writing writes with capacity-setting defaults when the shared planning data has not loaded.** `locks = capacityContext(store.state)`. Without capacitySettings (new browser or desktop, or Git storage that cannot be read) this gives the built-in absence Epic **37778**, lock days 5 / 4 and **no month locks**. The page then (a) offers the person's leave Features under the team's real absence Epic as **work** suggestions, and Save writes "<Month> \| <Feature>" under a new "<Feature> - Time Writing" story instead of the leave stories; (b) accepts planned hours for a month an Admin locked with Lock now (`checkHours` reads `planLocked`); (c) creates new Tasks without the ad-hoc tag after a lock. The app already has a "locks loaded" guard (`locksLoaded: !git.connected \|\| ['synced','saving','empty'].includes(git.status)`, App.tsx:462). It feeds only the automatic Month Task states, not this page. (Themes 8, 17) | `const locks = capacityContext(store.state)`; `defaultCapacitySettings = { absenceEpicId: 37778, … }`; `if (planLocked && entry.planned?.trim()) return …`. | Pass the same loaded flag to Time Writing. Disable Save / Add and say "Shared settings not loaded" until the capacity settings are synced, or treat unknown locks as locked. | Medium (the window is a first start or a failed Git read; IndexedDB keeps the last copy for returning users) |
| DEF-S15-03 | Bug | Medium | src/pages/SprintCheckPage.tsx:132,173 | **Overlapping current Sprints: the first one is pre-selected as the move target.** `setTarget(found[0]?.sprint.path ?? '')` picks the first pair whatever the overlap. UI-STANDARDS §12 says that with several (overlapping PI / Sprint) "nothing is chosen". The New User Story form already does this right: it clears the choice and asks the person to pick (StoryEditor.tsx:58-60). (Theme 17) | `setPairs(found); setTarget(found[0]?.sprint.path ?? '')` | Pre-select only when `found.length === 1`. Otherwise leave the target blank and disable Move until one is chosen. | High |
| DEF-S15-04 | Bug | Medium | src/pages/MyWorkPage.tsx:58,71,136,138,191; src/pages/registry.ts:18; src/components/MonthTasksDialog.tsx:27 | **My Tasks [Board] uses two different months.** The tile "{month} tasks missing" and the shared-Feature notice use `utcMonthLabel()`, the current UTC month. "＋ Time Writing Task" opens with the header month (`month={headerMonth}`), but My Tasks hides the header month picker (`usesMonth: false`). So it opens on whatever month was last picked on another page. Example: pick October on Time Writing, then go to My Tasks. The tile says "December 2026 tasks missing", and ＋ Time Writing Task proposes October. UI-STANDARDS §12: Period is the top-bar month, and a default must be the same everywhere. | `const month = utcMonthLabel()`; `<MonthTasksDialog … month={headerMonth}`; `{ id: 'mywork', … usesMonth: false }`; `const start = month && /^\d{4}-\d{2}$/.test(month) ? month : …` | Use one month on the page: show the header month picker on My Tasks and drive both from it, or start the dialog on the tile's month. | High |
| DEF-S15-05 | Bug | Medium | src/pages/MyActivitiesPage.tsx:301,467; src/useFeatureSetup.ts:19,63-64; src/App.tsx:975 | **The Epic setup's default month-Task hours are silently dropped while the Feature setup is not loaded.** `setupHours(featureSetup, epicId)` reads `setups.shared`. Without a cached copy (first start, or a read that failed) that is `null`, so new month Tasks are created with no Original Estimate (BKL-28 expects the setup's default). `useFeatureSetup` has a `loaded` flag, but App passes only `featureSetup.setups`. (Theme 8) | `hours = typed \|\| planLocked ? undefined : setupHours(featureSetup, epicOf(candidate.feature)?.id)`; `return { setups, …, loaded: fresh, … }`; `featureSetup={featureSetup.setups}` | Pass `loaded` and hold Save, or warn that the default hours are not applied. | Medium (cached copy in localStorage covers returning users) |
| DEF-S15-06 | Bug | Medium | src/pages/BoardPage.tsx:209-211,312-317,367 | **Tool Validations counts show 0 when the master list is not loaded, and the two branches fall back differently.** With one query, `toolMonthStatus(masterFile?.tools ?? [], …)` turns a master list that is not loaded (no Git, still loading) into 0 validations and 0 supported, shown as real figures. With two queries, the same call gets `masterFile?.tools`; `undefined` falls back to the report's tools (toolQueries.ts:230-231). The not-fetched Signed documents panel also says "Supported counts 0 until it is fetched" rather than showing "—". (Theme 7) | `toolMonthStatus(masterFile?.tools ?? [], { supportedKeys: masterFile ? … : new Set<string>() })` vs `toolMonthStatus(masterFile?.tools, { report: toolTwo.report })` | Show "—" with "master list not loaded" (as the release counts do with `noData`), and use one fallback rule for both branches. | Medium |
| DEF-S15-07 | Bug | Medium | src/pages/MyActivitiesPage.tsx:466-478 | **Add a new activity → Save activity reports "could not be added" after the Task was created.** `ensureMonthTask` creates the Task first, then `updateAzureTimeWritingEffort` writes the hours. If the hours write fails, the catch shows `failure.message` or "The activity could not be added.", with no Task ID. The typed hours are kept but the Task already exists, so the message misleads (saveAll handles this case: "Task #… added, its hours not saved"). A retry does not duplicate (ensureMonthTask reuses the Task). (Themes 14, 17) | `const result = await ensureMonthTask(…); … if (effort.plan != null \|\| effort.actual != null) await updateAzureTimeWritingEffort(…)` … `catch (failure) { const text = failure instanceof Error ? failure.message : 'The activity could not be added.'` | Report the created Task as saveAll does (MyActivitiesPage.tsx:320), and refresh. | High |
| DEF-S15-08 | Bug | Medium | src/components/NamingPatternsPanel.tsx:39 | **Audit entry of a shared naming-pattern change names a fixed actor.** The entry is shared with the planning data in Git. (Theme 3) | `state.audits.unshift({ …, actor: 'u-owner', action: 'Update', entity: 'ReleaseSourceSettings', entityId: \`naming:${stream}\` …` | Record the signed-in person (work email / name). | High |
| DEF-S15-09 | Weak Design | Medium | src/pages/MyWorkPage.tsx:55,191-196; src/pages/MyActivitiesPage.tsx:121-124 | **The two My Work pages assign new work to different people by default.** When Person shows someone else, My Tasks still gives the viewer as the default assignee of ＋ Time Writing Task, ＋ User Story and New Feature (`meEmail = assign?.me \|\| azure.creatorEmail`). Time Writing assigns new work to the person shown (ACT-14) or refuses. The same action ("add my month Task under this Feature") creates a Task for the viewer on one page and for the person shown on the other. UI-STANDARDS §12: same default on every page. | `const meEmail = (assign?.me \|\| azure.creatorEmail).trim().toLowerCase()` vs `const assignee = (self ? assign?.me \|\| azure.creatorEmail : assign?.canChoose ? otherEmail : '')` | Use one rule: default to the person shown, with the same right check and refusal text. | High |
| DEF-S15-10 | Bug | Low | src/pages/MyActivitiesPage.tsx:95,657 | **A failed Sprint read is shown as "No current or future Sprint".** The rejection handler sets `iterations` to `[]`, so the select says there is no Sprint. The reason (PAT, network, rights) is never shown, and the iterations are never read again. (Theme 7) | `readAzureIterations(…).then(…, () => { if (live) setIterations([]) })`; `storyPairs.length ? 'Choose a Sprint' : 'No current or future Sprint'` | Keep the error, show it, and offer ↻ Reload as StoryEditor does. | High |
| DEF-S15-11 | Bug | Low | src/pages/MyActivitiesPage.tsx:651,677 | **"Open New Feature" does nothing when no Active Epic is listed.** The button is enabled, closes the pop-up and sets `featureOpen`, but the editor renders only when `(chosenEpic ?? epics[0])` exists. Nothing opens and nothing is said. | `disabled={Boolean(blocked) \|\| !azure.config \|\| Boolean(createWhy)}`; `{featureOpen && azure.config && (chosenEpic ?? epics[0]) && <FeatureEditor …` | Disable the button with "No Active Epic" (as MyWorkPage does), or open the form without the gate (it starts blank anyway, BKL-23). | High |
| DEF-S15-12 | Weak Design | Low | src/components/StoryEditor.tsx:58-60; src/pages/MyActivitiesPage.tsx:95 | **The two User Story forms pre-select the Sprint differently.** BKL-27 says one rule. The New User Story form silently pre-selects the only **future** Sprint when no current one exists; Time Writing pre-selects only a single current Sprint. In a plain select a future Sprint looks like any other: the "Future" optgroup is not visible on the closed control. | `else if (!current.length && future.length === 1) setSprintPath(future[0].sprint.path)` vs `if (current.length === 1) setSprint(current[0].sprint.path)` | Use one shared pre-selection helper. If the future case is wanted, say it on the form. | High |
| DEF-S15-13 | Weak Design | Low | src/pages/MyWorkPage.tsx:54,150; src/pages/MyActivitiesPage.tsx:677; src/components/FeatureEditor.tsx:49-50 | **Each page passes its own "first Epic" default to New Feature, and the editor ignores it.** My Tasks passes the lowest-ID non-Removed Epic, Closed and the absence Epic included (`epics[0]`). Time Writing passes the alphabetically first Active Epic. FeatureEditor starts the Parent Epic blank (`parentChoice` undefined → `dp?.epic ?? null`, BKL-23). The defaults are dead, but they still gate the button (My Tasks enables ＋ New Feature when only Closed Epics exist). Rechecks SE-108. | `setEditor({ parent: epics[0] })`; `mode={{ parent: (chosenEpic ?? epics[0])! }}`; `const parent = parentChoice === undefined ? dp?.epic ?? null : parentChoice` | Drop the fake parent from the mode for a new Feature, and gate on Epics the editor can offer. | High |
| DEF-S15-14 | Improvement | Low | src/myNamingPatterns.ts:8,17-25; src/pages/BoardPage.tsx:187-189 | **"My naming patterns" are not tied to a person, unlike "My templates".** The patterns are kept per browser under one key, and View as does not hide them. A second person on the same browser, or an Admin viewing as someone, gets the first person's release names on the Release pages. My story templates are keyed by work email and hidden in View as (STT-05, STT-07, myStoryTemplates.ts:9,109). Counts are unaffected (SE-06). | `const storageKey = 'demand-planning-my-naming-patterns-v1'`; `export const myPatternsFor = (stream) => Object.hasOwn(mine, stream) ? mine[stream] : undefined` | Key the patterns by work email and ignore them in View as, as the templates do. | High |
| DEF-S15-15 | Weak Design | Low | src/components/NamingPatternsPanel.tsx:24,45,49; src/namingPatterns.ts:106 | **The fallback "saved, else built-in, else none" exists twice, and the copies differ.** The panel uses plain property access; `patternsFor` uses `Object.hasOwn` (SE-09). With no shared or built-in patterns (e.g. Tool Validations), the personal-mode status reads "No patterns of your own: the  patterns apply — none…" with an empty word. (Theme 5) | `saved?.[stream] ?? defaultNamingPatterns[stream] ?? []` vs `(saved && Object.hasOwn(saved, stream) ? saved[stream] : undefined) ?? …`; `` `the ${saved?.[stream] ? 'shared' : defaultNamingPatterns[stream] ? 'built-in' : ''} patterns apply` `` | Use `patternsFor` in the panel, and word the empty case. | High |
| DEF-S15-16 | Weak Design | Low | src/dpBoardMatch.ts:51,71,82,92; src/streams.ts:27 | **The match threshold default of 80 is written four more times** as parameter defaults instead of using `defaultMatchThreshold`. A change of the documented default would miss these. (Theme 5) | `threshold = 80` (×4); `export const defaultMatchThreshold = 80` | Default the parameters to `defaultMatchThreshold`. | High |
| DEF-S15-17 | Improvement | Low | src/pages/MyActivitiesPage.tsx:501,664-665 | **Hours fields with no value show a grey "0" placeholder.** A Task without an Original Estimate looks like it has 0 h planned. (Theme 7) | `placeholder="0"` on Planned / Actual | Use "—" or an empty placeholder. | High |
| DEF-S15-18 | Improvement | Low | src/useMyWork.ts:8,13,19,33-36 | **A Person chosen once stays chosen on every later visit and overrides your own email identity.** The choice is stored in localStorage. My Tasks, Time Writing and Sprint check open on that other person's work, Sprint check with the moves pre-ticked (DEF-S15-01). NAV-47 says "kept in this browser", so this is documented, but it is a risky default. | `useState(() => localStorage.getItem(nameKey) ?? '')`; `me = … chosen && chosen !== nameFromEmail ? { name: chosen } : …` | Keep the choice for the visit (session) only, or start on Me and show the remembered person as a one-click option. | High |
| DEF-S15-19 | Improvement | Low | src/pages/MyActivitiesPage.tsx:121-124 | **In View as a person with an email, Time Writing treats the viewed person as "self".** `my.me.email` is set, so `self = true`, `assignee` = the viewer's own email and `blocked = ''`. Save and Add are offered and are refused only by the central guard (azureClient.ts:242, `assertNotViewingAs`), so nothing is written. The page does not say it is read only before the click. (Theme 2: no write escapes; the guard is central.) | `const self = !my.chosenName \|\| Boolean(my.me.email) \|\| …` | Add a View-as reason to `blocked` (as holidayBlocked and the Git writers do). | High |
| DEF-S15-20 | Weak Design | Low | src/components/NamingPatternsPanel.tsx:32-43,55-67 | **The shared naming-pattern writer checks no right itself.** `apply` calls `store.update` with no check; only the hidden buttons (`canManage`) protect it. (Theme 1) | `const apply = (next) => { if (personal) {…} store.update((state) => { … }) }` | Check the right (and View as) inside `apply`. | High |
| DEF-S15-21 | Improvement | Low | src/components/StoryTemplatesPanel.tsx:35 | **Removing a linked shared template asks with `window.confirm`** rather than the §4 confirmation pop-up. It changes the draft only; Save to Git is the shared write. (Theme 12) | `if (uses && !window.confirm(\`“${item.title}” is linked in …\`)) return` | Use the shared confirmation Modal. | High |
| DEF-S15-22 | Open Item | Low | src/pages/MyWorkPage.tsx:39-40 | **The default type chip "Feature" of My Tasks is documented only in a code comment.** Neither README.md (My Tasks section) nor ATM-31 says the list opens on Features. | `// Opens on Features …`; `useState('Feature')` | Write the default in README and ATM-31 (or open on All). | High |
| DEF-S15-23 | Improvement | Low | src/myWork.ts:404-418 | **`monthsUntilTarget(…, max = 24)` is dead code.** It came from retired ATM-21, and no production code calls it (only tests). | `export function monthsUntilTarget(monthLabel, targetDate, max = 24)` | Remove it, or document the limit if it is reused. | High |
| DEF-S15-24 | Improvement | Low | src/myWork.ts:236; src/pages/BoardPage.tsx:82 | **Fallback names that read as data.** A shared Feature with no Assigned To shows "owner nobody". The "view for everyone" of the QMS-0025 columns is attributed to "a Tool Owner" when the saver's name is unknown, both in the commit message and in `{ by }`. | `owner: feature.assignedTo.trim() \|\| 'nobody'`; `const by = views.who \|\| 'a Tool Owner'` | Say "Unassigned" / "unknown". Never attribute a shared change to a role name. | High |

Themes checked in this slice and found clean:
- **Theme 8, story templates and area / iteration.** A picked template sets **only the title and description** (`fromTemplate`, myStoryTemplates.ts:134; StoryEditor.tsx:97). The Area Path is always the Feature's (addUserStory). The Sprint is required and never falls back (StoryEditor `required`, Save disabled without `sprintPath`; Time Writing refuses with "Choose the Sprint"). No template default reaches area, iteration, state or estimate.
- **Theme 15, `Math.max(...)`.** Used in dpBoardMatch.ts:34,57 only over names × versions, a few entries each.
- **Theme 16, raw template code.** None in these files.
- **Theme 6, cache scope.** No Git-scoped cache in the slice; the browser-wide personal patterns are DEF-S15-14.

## 3. Counts

By severity: Critical 0 · High 2 · Medium 7 · Low 15 (24 findings).
By category: Bug 10 · Weak Design 6 · Improvement 7 · Open Item 1 · Future Item 0.

## 4. Defaults register (S15)

| Default | Value | Location | Documented as | Verdict |
|---|---|---|---|---|
| Who "me" is | View as person, else Person chosen (if not your own name), else Time Writing email + its name | useMyWork.ts:19 | NAV-47, CON-90 | OK by spec; the remembered Person is risky (DEF-S15-18) |
| Person choice persistence | localStorage `demand-planning-my-name-v1`, '' when none | useMyWork.ts:8,13,35 | NAV-47 "kept in this browser" | Matches; risky (DEF-S15-18) |
| My dashboard self | viewed, else email(+name), else chosen name | myWork.ts:476-480 | NAV-47 | OK |
| Pending = not finished | finishedStates + removed + cut | myWork.ts:10-11 | ATM (owner decision 10) | OK |
| isMine | email when both known, else display name | myWork.ts:12-16 | README My Tasks | OK (emails lower-cased at read, azureRead.ts:216) |
| Training on board | `training: true` for my.pending; `{}` (false) for self.pending | useMyWork.ts:24,32 | ATM-34 | OK on board |
| Bucket order / rank | Feature, User Story, Auto Time Writing US, Bug, Task, Other; unknown types last | myWork.ts:18,24,84 | ATM-31 | OK |
| My Tasks type chip | 'Feature' | MyWorkPage.tsx:40 | not documented | DEF-S15-22 |
| My Tasks search | '' (all) | MyWorkPage.tsx:42 | README | OK |
| My Tasks expanded rows | none | MyWorkPage.tsx:45 | README | OK |
| My Tasks list order | ascending ID | MyWorkPage.tsx:69 | README / §12 | OK |
| Type column | hidden by default | MyWorkPage.tsx:182 | — | OK |
| "{month} tasks missing" month | current UTC month | MyWorkPage.tsx:58 | §12: top-bar month | DEF-S15-04 |
| ＋ Time Writing Task month | hidden header month | MyWorkPage.tsx:191 | BKL-22 "month in the header" | DEF-S15-04 |
| New-work assignee (My Tasks) | viewer's email (`assign.me \|\| creatorEmail`) | MyWorkPage.tsx:55 | CON-50/51 | DEF-S15-09 |
| New Feature "parent" | lowest-ID non-Removed Epic (ignored by editor) | MyWorkPage.tsx:54,150 | BKL-23 blank | DEF-S15-13 |
| Log length | 8 entries | MyWorkPage.tsx:74; SprintCheckPage.tsx:123 | — | OK |
| stateTone fallback | neutral | MyWorkPage.tsx:27 | — | OK |
| Sample close preview | Close pop-up opens with sample data, Close disabled | MyWorkPage.tsx:85 | BKL-39 | OK |
| Time Writing ticks | none ticked | MyActivitiesPage.tsx:74,159 | ACT-03 "nothing is chosen" | OK |
| Leave to add fold | closed | MyActivitiesPage.tsx:76 | ACT-31/33 | OK |
| Add a new activity kind | 'task' | MyActivitiesPage.tsx:82 | ACT-04 | OK |
| Epic in Add form | '' = All Epics | MyActivitiesPage.tsx:78,645 | ACT-04 | OK |
| Sprint in Add form | single current pair only; else blank | MyActivitiesPage.tsx:95 | BKL-27, §12 | OK; differs from StoryEditor (DEF-S15-12) |
| Sprint read failure | `[]` → "No current or future Sprint" | MyActivitiesPage.tsx:95 | — | DEF-S15-10 |
| Suggestion state filter | 'both' | MyActivitiesPage.tsx:99 | ACT-09 "Both (the default)" | OK |
| Close mode | off | MyActivitiesPage.tsx:102 | ACT-18 | OK |
| Hours range | 0–1,000, blank allowed | MyActivitiesPage.tsx:61 | ACT / MON | OK |
| Hours placeholder | "0" | MyActivitiesPage.tsx:501,664-665 | — | DEF-S15-17 |
| Default hours on new Task | Epic setup's Original Estimate; none when setup not loaded | MyActivitiesPage.tsx:301,467 | BKL-28 | DEF-S15-05 |
| Absence Epic | 37778 when settings missing | capacity.ts:88 via MyActivitiesPage.tsx:116-117, SprintCheckPage.tsx:60, MyWorkPage.tsx:59 | SET-02 (default 37778) | Documented; drives writes when not loaded (DEF-S15-02) |
| Lock days | plan 5th of M, actuals 4th of M+1; month locks none | planningLock.ts:14-18 | MON-06/07 | Documented; unloaded locks fail open (DEF-S15-02) |
| Time Writing assignee | self → viewer email; other → their email only with createForOthers | MyActivitiesPage.tsx:121-123 | ACT-14 | OK; View as reads as self (DEF-S15-19) |
| Monthly update % with nothing tracked | 0 % | MyActivitiesPage.tsx:176 | ACT-05 | OK |
| Deadline shown | plan last day, else actuals | MyActivitiesPage.tsx:178 | MON-21 | OK |
| Capacity tile without data | '—' with reason | MyActivitiesPage.tsx:565 | CAP-56 | OK (no fake 0) |
| Lists order | by Feature number, no Feature after | MyActivitiesPage.tsx:136; myWork.ts:469-472 | ACT-21, §12 | OK |
| Row stream fallback | 'No stream' | MyActivitiesPage.tsx:144,152 | — | OK |
| New Feature from Time Writing parent | chosen Epic, else first Active Epic (ignored) | MyActivitiesPage.tsx:677 | BKL-23 | DEF-S15-11/13 |
| Leave guard | asks when unsaved > 0 | MyActivitiesPage.tsx:235-247 | ACT-45/49 | OK |
| Move states | 'both' | SprintCheckPage.tsx:55; myWork.ts:278 | ATM-07 info | OK |
| Move target | first current pair | SprintCheckPage.tsx:132 | §12 (none on overlap) | DEF-S15-03 |
| Move ticks | all ticked | SprintCheckPage.tsx:53,174 | §12 (others unticked) | DEF-S15-01 |
| State-check rows | collapsed | SprintCheckPage.tsx:57 | ATM-29 | OK |
| Past Sprint | finish < today UTC; undated not past | myWork.ts:265-269 | ATM-08, NAV-51 | OK |
| TW move candidates | open, at project root, month ≥ current UTC month | myWork.ts:497-510 | BKL-61 | OK |
| Shared Feature owner fallback | 'nobody' | myWork.ts:236 | — | DEF-S15-24 |
| Leave story name fallback | me.name → Feature assignee → first story assignee → skip | myWork.ts:187-188 | ATM-27 | OK |
| Absence row label fallback | 'Leave' | myWork.ts:121 | ACT-30 | OK |
| sharedTimeAbove absence Epic | `?? -1` (none) | myWork.ts:151 | CAP-10/11 | OK |
| addActivityChoices Epics | Active; absence Epic only for story/work while pending | myWork.ts:249 | ACT-04, ACT-32 | OK |
| Assignable people | first name per email; duplicates show email | myWork.ts:284-290 | CON-50 | OK |
| monthsUntilTarget max | 24 | myWork.ts:406 | retired ATM-21 | Dead (DEF-S15-23) |
| withContext below | always | myWork.ts:425 | BKL-46 | OK |
| User Story Priority | 2 | StoryEditor.tsx:35 | BKL-19, README (default 2) | OK |
| User Story Risk | not set | StoryEditor.tsx:36 | README | OK |
| User Story Value area | Business | StoryEditor.tsx:37 | README (default Business) | OK |
| User Story assignee | me (viewer); others only with canChoose | StoryEditor.tsx:39 | CON-50/51 | OK |
| User Story Feature | row's Feature; list Feature-only, not Closed/Removed, by ID | StoryEditor.tsx:20-24 | BKL-19 | OK |
| User Story Sprint | single current; else single future; else blank + message | StoryEditor.tsx:58-60 | BKL-27 "current one preselected" | Future case undocumented (DEF-S15-12) |
| User Story State / Area | New / Feature's Area (not shown) | StoryEditor.tsx comment, addUserStory | BKL-27 | OK |
| Template pick | none ("Choose a template…"); fills title + description only | StoryTemplatePick.tsx:12-13; myStoryTemplates.ts:134 | STT-07 | OK (theme 8 clean) |
| Template order | shared fitting Epic, other shared, then "Mine"; each by title | myStoryTemplates.ts:118-126 | STT-07 | OK |
| Template epicId | Feature's parentId | StoryEditor.tsx:97 | STT-07 | OK |
| My templates limits | 100 / person, 20 people, 20,000 chars, 512 KB | myStoryTemplates.ts:10-14 | STT-05/06 | Matches |
| My templates storage key | `demand-planning-my-story-templates-v1`, keyed by email | myStoryTemplates.ts:9,67 | STT-05 | Matches |
| My templates in View as / no email | none shown, save refused | myStoryTemplates.ts:109-113; useMyStoryTemplates.ts:12,31 | STT-07 | OK (safe) |
| Bad / foreign file read | empty file | myStoryTemplates.ts:47-52 | STT-06 | OK |
| Secret-looking text | dropped on read, refused on save | myStoryTemplates.ts:25-43,76-77 | STT-06 | OK |
| New template id | `m-story`, `m-<title>` | myStoryTemplates.ts:90-95; MyStoryTemplatesPanel.tsx:24,27 | STT-06 | OK |
| My templates sort | title | MyStoryTemplatesPanel.tsx:48 | §12 by name | OK |
| Shared template editable | Git connected, writable, not sample, setup.values | StoryTemplatesPanel.tsx:22 | STT-01 | OK |
| Shared template commit message | "Update the User Story templates" | StoryTemplatesPanel.tsx:53 | — | OK |
| Template description max | 100,000 (shared) / 20,000 (mine) | StoryTemplatesPanel.tsx:79; MyStoryTemplatesPanel.tsx | STT-01/06 | OK |
| Template tags | none = Any Epic / Any value | StoryTemplatesPanel.tsx:41-42 | STT-01 | OK |
| Built-in naming patterns | Content `{*_RELEASE}*`; IOCC Conformance Verification / Test Tools | namingPatterns.ts:8-11 | QV-55 | Matches |
| Pattern limits | 10 / stream, 200 chars, 20 *, 30 streams, label 60 | namingPatterns.ts:12,18,93-100 | QV-55 | Matches (30 streams undocumented, minor) |
| Pattern fallback | saved → built-in → none (empty list kept = off) | namingPatterns.ts:106; NamingPatternsPanel.tsx:24 | QV-55 | Duplicated (DEF-S15-15) |
| Patterns panel stream | Content, else first | NamingPatternsPanel.tsx:23 | — | OK |
| Panel mode | 'shared' | NamingPatternsPanel.tsx:16 | — | OK |
| My naming patterns streams | IOCC, Content, Tool Validations | myNamingPatterns.ts:7 | QV-60 | Matches |
| My naming patterns storage | per browser, not per person, not hidden in View as | myNamingPatterns.ts:8 | QV-60 "this browser" | DEF-S15-14 |
| Release page scope | 'month' (header month) | BoardPage.tsx:152 | QV-16, §12 Period | OK |
| Match threshold | saved, else 80 | BoardPage.tsx:160; streams.ts:27 | QV (80 % by default) | OK; repeated (DEF-S15-16) |
| DP Select ticks | none; 100 % matches disabled | BoardPage.tsx:225,255 | DPF | OK |
| DP board Epics | [] = whole board | dpBoardMatch.ts:38 | QV-57 | OK |
| DP Feature title program | SourceProgram, else 'DP' | dpBoardMatch.ts:29 | BKL-24 | OK |
| DP no-match cell | "board not loaded" / "no match"; Create Feature blocked without an Epic | DpBoardColumn.tsx:24; ReleaseFeatureEditor.tsx:29 | QV-29 | OK |
| Tool Validations counts without master list | 0 / falls back to report | BoardPage.tsx:211,367 | TVL-36 | DEF-S15-06 |
| Count rules fallback | IOCC rules | BoardPage.tsx:344 | STR-03 | OK |
| Counts with no data | '—' placeholder / Admin-entered | BoardPage.tsx:345,348 | QV-58 | OK |
| canSetDefault (Board) | false | BoardPage.tsx:69 | BKL-47 | OK (safe) |
| View-for-everyone author | `views.who \|\| 'a Tool Owner'` | BoardPage.tsx:82 | BKL-47 | DEF-S15-24 |
| Source details rows | first 100 shown | BoardPage.tsx:92 | — | OK (count shown) |
| Discussion search query | '' | DiscussionSearch.tsx:16 | PIR-78 | OK |
| Discussion search sort | date, newest first | DiscussionSearch.tsx:37 | §12 | OK |

Defaults inventoried: 95 rows in the register, plus every literal default reviewed inside the findings.

## 5. Not covered

- I did not run the app or the tests. The two-month mismatch (DEF-S15-04) and the pre-ticked moves (DEF-S15-01) were traced in code, not reproduced in a browser.
- DEF-S15-02 / 05: I did not verify how long a fresh desktop or browser start runs before the Git planning data and Feature setup arrive. The code path is certain; how often it happens is not measured.
- The defaults inside components this slice only calls (CloseItemsDialog pre-ticks, MonthTasksDialog rows, FeatureEditor ticks, DpBulkCreate, MoveTimeWritingPanel, ReleaseView, CpReportView, QueryView, AzureWorkItemTree) belong to other slices. I read them only where cited.
- MyDashboardPage.tsx:156 reads `my.pending` (it follows the Person picker and includes training), while NAV-47 says My dashboard always shows you. That file is outside S15 and I did not check how App passes `my` to it. Worth a look by that slice's reviewer.
