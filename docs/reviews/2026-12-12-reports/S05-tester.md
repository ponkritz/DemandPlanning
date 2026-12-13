# S05 — Access control, people, roles, Admin page, settings tabs — **Tester** report

Reviewer role: Tester (`docs/reviews/README.md`). Read-only; nothing under `/home/user/Test` was changed.
Checks run: `npx tsx --test tests/access.test.mjs tests/view-as.test.mjs tests/people.test.mjs tests/admin-pages.test.mjs`
→ **29 pass, 0 fail**. One scratch proof script was run from
`/tmp/claude-0/s/308997833259/scratchpad/s05/proof.mjs` (imports the app's own `src/azureClient.ts`; no network, no repo write).

## 1. Files read

### Source (28/28, each read in full)
| File | |
|---|---|
| src/access.ts | read in full (343) |
| src/useAccess.ts | read in full (86) |
| src/useCan.ts | read in full (24) |
| src/viewAs.ts | read in full (41) |
| src/components/ViewAsDialog.tsx | read in full (25) |
| src/components/AccessPanel.tsx | read in full (150) |
| src/people.ts | read in full (160) |
| src/components/PeoplePanel.tsx | read in full (354) |
| src/ownerPeople.ts | read in full (52) |
| src/ownerMapping.ts | read in full (25) |
| src/epicOwners.ts | read in full (91) |
| src/components/ProductOwnersPanel.tsx | read in full (61) |
| src/components/ProductOwnerFilter.tsx | read in full (8) |
| src/useOwnerFilter.ts | read in full (17) |
| src/usePersonScope.ts | read in full (31) |
| src/personalViews.ts | read in full (82) |
| src/usePersonalViews.ts | read in full (107) |
| src/roleStarters.ts | read in full (111) |
| src/components/RoleStarterViews.tsx | read in full (92) |
| src/components/TeamFilterBar.tsx | read in full (17) |
| src/usageCounts.ts | read in full (42) |
| src/components/UsagePanel.tsx | read in full (20) |
| src/adminOverview.ts | read in full (91) |
| src/components/AdminOverview.tsx | read in full (35) |
| src/setupGuide.ts | read in full (76) |
| src/components/SetupGuide.tsx | read in full (94) |
| src/pages/AdminPage.tsx | read in full (518) |
| src/settingsTabs.ts | read in full (203) |

### Tests (22/22)
`tests/access.test.mjs`, `tests/admin-access-fixes.test.mjs`, `tests/admin-overview.test.mjs`,
`tests/admin-pages.test.mjs`, `tests/people.test.mjs`, `tests/people-access.test.mjs`,
`tests/person-not-team.test.mjs`, `tests/personal-views.test.mjs`, `tests/role-starters.test.mjs`,
`tests/epic-owners.test.mjs`, `tests/resources.test.mjs`, `tests/usage-counts.test.mjs`,
`tests/setup-guide.test.mjs`, `tests/view-as.test.mjs`, `tests/targeted-settings.test.mjs`,
`e2e/admin-seven-pages.e2e.mjs`, `e2e/people.e2e.mjs`, `e2e/person-not-team.e2e.mjs`,
`e2e/epic-product-owner.e2e.mjs`, `e2e/role-starter-views.e2e.mjs`, `e2e/home-resource-mapping.e2e.mjs`
— **each read in full**. `e2e/targeted-settings.e2e.mjs` (681 lines): read in full in two parts (1–250 directly,
250–681 via the saved tool output, plus the View-as block 510–600 re-read directly).

Read as supporting evidence (outside the slice, cited below): `src/azureClient.ts` (guard, `writePermissions`,
`requestAzure`), `src/workItemEdit.ts`, `src/useGitStorage.ts` (write functions), `src/App.tsx` (starter views,
`windchill.import`), `tests/git-watch.test.mjs`, `tests/publish-report.test.mjs`,
`tests/dp-milestone-sprints-job.test.mjs`, `tests/team-capacity.test.mjs`, `e2e/shell.e2e.mjs` (TC-ACC-04,
TC-CON-58), `e2e/time-writing-leave.e2e.mjs` (View as), `docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`,
`docs/TEST-PLAN.md`.

## 2. Function-to-test map

"outside slice" = the proving test lives in another suite; it still counts as coverage.

### src/access.ts
| Export / branch | Proven by |
|---|---|
| `roles`, `areas`, `actions`, `actionGroups` | access.test.mjs:316 (removed keys), admin-pages/targeted-settings indirectly |
| `isEmail`, `normalEmail` | access.test.mjs:40,47 (invalid email dropped, case folded) |
| `defaultPolicy` | access.test.mjs:15,70,88,121 |
| `parseAccess` — JSON error, non-policy, unknown keys | access.test.mjs:40,48,49 |
| `parseAccess` — legacy (pre-CON-94) migration | access.test.mjs:45,147-155 |
| `parseAccess` — `insights` back-fill | access.test.mjs:74-82 |
| `parseAccess` — `scrumMasterInsights` / `formerScrumMasterAreas` (v<11) | access.test.mjs:86-117 |
| `parseAccess` — `since` 3 | access.test.mjs:226-236; 4 access.test.mjs:44; 5 dashboard-pages.test.mjs (outside); 6 pi-review-form.test.mjs; 7 pi-review-setup.test.mjs; 8 shared-lists.test.mjs; 9 pi-meeting-arrange.test.mjs; 10 access.test.mjs:93-101; 12 publish-report.test.mjs:37-46; 13 dp-milestone-sprints-job.test.mjs:148-157 |
| `parseAccess` — Tool Owner absent ⇒ all rights | access.test.mjs:141 |
| `serializeAccess` (round trip, `permissions: 13`) | access.test.mjs:39,103,162 |
| `rightsFor` — union, default role, deny wins, no policy, bootstrap | access.test.mjs:9-33,145-176,243-253 |
| `rightsFor` — **unknown person with `defaultRole: null`: actions empty** | **none** (only `areas.size` asserted, access.test.mjs:33) |
| `rightsChanges`, `accessChangedText` | git-watch.test.mjs:108-121 (outside slice) |
| `writeBlockedReason` (read-only, missing list, `where`) | access.test.mjs:282-287; `where` ≠ 'in Azure DevOps' branch: **none** |
| `cellOf`, `setCell` (allow/deny/unset, empty deny removed) | access.test.mjs:169-181 |
| `explainAccess` (allowed/denied/no role/no policy) | access.test.mjs:175-183 |
| `withMemberRoles` | access.test.mjs:293-306 |
| `keepsManager` (incl. empty email, denied own right) | access.test.mjs:50-52,185 |
| `toolOwnerExists`, `canManageStreams`, `toolOwnerChange`, deny-aware holders | access.test.mjs:119-143, admin-access-fixes.test.mjs:22-41 |
| `canManagePages` | admin-access-fixes.test.mjs:33-35 |
| `accessChangeProblem` | admin-access-fixes.test.mjs:43-56 |
| `isArea` | indirect only (cellOf/setCell) |

### src/useAccess.ts, src/useCan.ts, src/viewAs.ts
| Export / branch | Proven by |
|---|---|
| `useAccess` (whole hook: load, cache, bootstrap, error keeps last policy, guards, save) | **none behavioural** — only source regexes (admin-access-fixes.test.mjs:68,112) |
| `useAccess` → `setViewAsGuard` wiring (line 57) | **none** |
| `useAccess` → `canViewAs(ownRights)` gate on `viewAs` (line 53) | **none** |
| `useAccess` → `streamsAllowed` from **viewed** rights (line 59) | **none** |
| `useCan` / `CanContext` default `() => false`, `ReadOnlyContext` default `true` | **none** |
| `useWriteBlock` (`why`, `note`, `noteFor`) | **none** |
| `canViewAs` | view-as.test.mjs:10-14, access.test.mjs:194,249,254 |
| `viewAsRights` (person with/without email, role, deny) | view-as.test.mjs:16-22, access.test.mjs:196 |
| `viewAsLabel`, `viewAsPeople` | view-as.test.mjs:23-26 |
| `setViewAsGuard` / `assertNotViewingAs` (Git + Azure refused) | view-as.test.mjs:29-40 (guard set **by the test**, not by the app) |
| `viewingAs()` | meeting-writes.test.mjs, role-starters.test.mjs (outside slice) |

### src/people.ts, PeoplePanel, AdminPage people paths
| Export / branch | Proven by |
|---|---|
| `personStatus`, `statusText` (incl. future `leftOn`, last day) | people.test.mjs:9-25 |
| `teamPeople` (removed, keep, spelling) | person-not-team.test.mjs:14-28 + e2e/person-not-team |
| `readPeopleFilters` | table-views.test.mjs (outside slice) |
| `emptyFilters`, `filtersChanged`, `filterPeople` | people.test.mjs:28-50 |
| `missingOf`, `formOf`, `profilePatch`, `sameRoles`, `formError` | people.test.mjs:49-62 |
| `patchProfiles` (merge, clear, no mutation) | people.test.mjs:64-69 |
| `patchText` | **none** |
| `setRolesFor` (order, skip no-email, clear, no-op) | people.test.mjs:70-82 |
| `linkProfile` (move, merge, fold, errors) | team-capacity.test.mjs:194-237 (outside slice); `!to.trim()` branch: **none** |
| PeoplePanel drawer save (profile + roles, Mark as left revokes access) | e2e/people.e2e.mjs:56-127 |
| Bulk dialogs (nothing pre-chosen, clear confirms) | e2e/people.e2e.mjs:225-267 + admin-access-fixes.test.mjs:147 (source regex) |
| `AdminPage.saveRoles` refusal when `!accessEditable` (AdminPage.tsx:157) | **none** |
| `RemoveDialog` `tooEarly`, revoke unticked when `accessReason` | **none** |
| Drawer `rolesReason` (no email in Azure) | **none** |

### AccessPanel
| Branch | Proven by |
|---|---|
| matrix render, Allow/Deny/unset, search, Check access | e2e/shell.e2e.mjs TC-CON-58 (outside slice) |
| draft base / stale notice / guarded save | admin-access-fixes.test.mjs:75-99 (behaviour on `saveAccessChecked`, panel only by regex) |
| Remove access of an access-only email | e2e/people.e2e.mjs:301-312 |
| **`GiveAccessDialog`** (email validation, ≥1 role, `normalEmail`) | **none** (no unit, no E2E) |
| bootstrap "Set up roles →" | **none** |
| `directBlocked` reason branches | **none** |

### Owners / epics
| Export | Proven by |
|---|---|
| `ownerRows`, `ownerEditBlock` (each reason alone) | epic-owners.test.mjs:161-180; reason **precedence** combos: none |
| `epicIdOf`, `featureOwner`, `ownedEpics`, `ownedFeatures`, `sameOwnerEmail`, `ownerName` | epic-owners.test.mjs:54-69 |
| `ownerOptions`, `keepsOwner`, `offeredOwners`, `ownerStreamKeys` | epic-owners.test.mjs:114-128 |
| `meetingOwners`, `streamOwners` | epic-owners.test.mjs:135-158 |
| `readOwnerFilter` / `writeOwnerFilter` (cap 200, non-array, remove on empty) | **none** (E2E:129-133 only shows it is remembered) |
| `useOwnerFilter`, `ProductOwnerFilter` (hidden when no PO) | **none** (positive path: e2e/epic-product-owner:118) |
| ProductOwnersPanel Edit→Save to Git | e2e/epic-product-owner.e2e.mjs:88-113, e2e/admin-seven-pages:181-201; read-only for a Team Member :253-264 |
| `knownPeople`, `teamPeopleOnce`, `ownerOptions`/`ownersFromList` (ownerPeople.ts) | page-builder.test.mjs, tool-validations tests (outside slice) |

### Views / scope / starters / usage / overview / guide / tabs
| Export | Proven by |
|---|---|
| `personalViewsPath`, `parseViews`, `serializeViews`, `withDefaults`, `arrangeSections`, `moveSection`, `withDefaultEntry/Entries` | personal-views.test.mjs:5-43, table-views.test.mjs |
| `viewEntryKey`, `viewMetaKey`, `parseViewMeta` | table-views.test.mjs (outside slice) |
| `usePersonalViews` (hook: debounce 1500 ms, conflict retry, defaults merge, `saveDefaults` fresh read) | **none** |
| `usePersonScope`, `useTeamFilter`, `TeamFilterBar` | **none** (no unit, no E2E) |
| `starterProblem`, `parseStarters`, `serializeStarters`, `withStarter`, `withoutStarter`, `startersFor`, `applyStarters`, `appliedStarters`, `starterCopy`, `startersBlocked` | role-starters.test.mjs:13-73 |
| starter views end-to-end (admin saves, member copies, deletes, stays gone) | e2e/role-starter-views.e2e.mjs |
| `applyStarters` called with **own** roles (App.tsx:278) | **none** |
| RoleStarterViewsPanel hidden / blocked without `storage.shared`; Remove… ; Git conflict text | **none** |
| `loadUsage`, `setUsageEnabled`, `recordVisit`, `usageRows` (off, on, tamper, broken storage) | usage-counts.test.mjs:7-34 |
| `UsagePanel` (tick, "Start again from zero" disabled when empty) | e2e/shell.e2e.mjs mentions the panel; the buttons: **none** |
| `setupGaps`, `adminHealth`, `searchSettings`, `settingsIndex` | admin-overview.test.mjs:8-50; `readonly`/`access` tone rows partly (`:15`) |
| `AdminOverview` component (publish tray, `showChanges`) | e2e/admin-seven-pages.e2e.mjs:47,136-138 |
| `setupSteps`, `requiredOpen`, `fetchProblemKind` | setup-guide.test.mjs:9-93 |
| `SetupGuide` / `StepInput` (email validation, Detect, connect error) | **none** (guide only closed in E2E helpers) |
| `adminSections`, `settingsPages(For)`, `sectionAllowed`, `sectionsFor`, `subSectionsFor`, `shownSettingsTab`, `resolveSettings`, `readSettingsTab`, `rememberedSection`, `saveSettingsSection`, `pickSection`, `settingsLabel` | admin-pages.test.mjs:15-214 + e2e/admin-seven-pages |
| `saveSettingsTab` | indirect only (readSettingsTab:178) |
| `AdminPage` `sees` lists.manage bypass (line 312) | **none** (and dead — see TST-S05-12) |

### Denial coverage per capability (the question asked)
* **Blanket refusal for every capability**: `tests/access.test.mjs:243-247` loops over **all** `actions` and asserts
  `rightsFor(null, …).actions.has(key) === false`, and `:251-252` asserts bootstrap grants exactly `['access.manage']`.
  So "no policy ⇒ nothing allowed" is proven for every capability, as is "Deny wins" and "Not set ⇒ not allowed"
  (`:165-181`) for representative keys.
* **Per-capability *enforcement* refusal** (a holder-less person actually being stopped at the write/UI) is proven only
  for: `work.state`, `work.move`, `work.comment`, `work.hours`, `azure.write`, `work.edit` (guard, access.test.mjs:198-216),
  `pireview.post` (epic-owners.test.mjs:71-112), `streams.manage` (admin-access-fixes.test.mjs:101-123),
  `access.manage` (`saveAccessChecked`, :43-73), `setup.epic` (UI only, e2e/admin-seven-pages:261),
  `storage.shared` (sections + Reset button, e2e/admin-seven-pages:140-143), `people.edit`, `pireview.setup`,
  `streams.options`, `capacity.*`, `pack.setup`, `layout.defaults`, `ondemand.*`, `pages.manage`, `dashboards.build`
  (section/ⓘ visibility and `itemSettingFor`, admin-pages.test.mjs:73-97, targeted-settings.test.mjs:70-93).
* **No test anywhere** (0 occurrences in `tests/` and `e2e/`): **`windchill.import`**, **`capacity.history`**
  (see TST-S05-06). `azure.createForOthers`, `work.bulk`, `baselines.edit`, `release.counts`, `pack.text`,
  `people.capacityRoles`, `access.viewAs` have a rights-level assertion but no refusal test at their enforcement point.
* **Fail-open found**: `work.state` / `work.move` / `work.hours` are **not** enforced on the Edit form path, and the
  suite asserts the fail-open as correct (TST-S05-01).

### Edge identities
| Case | Proven by |
|---|---|
| unknown person (not in members) | access.test.mjs:24-31 (default role), :31 (empty email) |
| person in no team / no default role | access.test.mjs:32-33 (areas only; actions not asserted) |
| person with several roles / conflicting Allow+Deny | access.test.mjs:29-30,166-176; withMemberRoles:293-306 |
| role missing from the file | access.test.mjs:46,112-113 |
| missing access.json (bootstrap) | access.test.mjs:250-254 (pure); hook/UI path: **none** |
| malformed access.json | access.test.mjs:48-49 (parse throws); **what the app then shows/keeps: none** |
| email case / whitespace | access.test.mjs:18-21,40,297 |

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| TST-S05-01 | Bug | **Critical** | src/access.ts:39-42; src/azureClient.ts:224 (`case 'edit-work-item': return ['work.edit']`); src/workItemEdit.ts:60-71; **tests/access.test.mjs:204** | **The per-field capabilities `work.state`, `work.move` and `work.hours` are not enforced on the Edit form, and the test suite codifies the fail-open.** CR-P1-03 / CR-PB-02 are **still open**. A role with Allow on "Edit the fields" and **Deny** on "Change the state", "Move to another Sprint or PI" and "Enter planned and actual hours" can still write System.State, System.IterationPath and CompletedWork to Azure DevOps. | Ran against the app's own client with `guardAzureWrites((p) => p === 'work.edit')` and `operation: 'edit-work-item'`, `edit: { state: 'Closed', iterationPath: 'P\\S2', completedWork: 40 }` → **1 request sent**, body `[{"op":"test","path":"/rev"…},{"op":"add","path":"/fields/System.IterationPath"…},{"op":"add","path":"/fields/System.State","value":"Closed"},{"op":"add","path":"/fields/Microsoft.VSTS.Scheduling.CompletedWork","value":40}]`. The suite asserts the needed rights are exactly `['work.edit']` (`assert.deepEqual(writePermissions({ operation: 'edit-work-item' }), ['work.edit'])`), so the hole is locked in: fixing the code would break the test. | Derive the rights from the fields in the edit (state→`work.state`, iterationPath→`work.move`, originalEstimate/completedWork→`work.hours`, rest→`work.edit`) and change the assertion. **New test** `tests/access.test.mjs` "an edit that changes state, Sprint or hours needs those permissions": with only `work.edit` allowed, `requestAzure({operation:'edit-work-item', edit:{state:'Closed'}})` **rejects** with the missing-permission reason and `fetch` is never called; with `work.edit`+`work.state` an edit of title+state succeeds; a mixed edit (title+hours) with hours denied is refused **as a whole** (nothing partially written). Mirror it in the desktop proxy test. | **High** (executed) |
| TST-S05-02 | Bug | **High** | src/useGitStorage.ts:539-543 (`writeEpicSetup`), :1077-1081 (`writeRoleStarters`); src/ownerMapping.ts:18-25; src/components/ProductOwnersPanel.tsx:23,33-38; src/components/RoleStarterViews.tsx:17,30-33 | **Two shared-file writes are gated by the UI only, and no test asserts refusal for a person without the right.** `access.json` has `saveAccessChecked` (proved by admin-access-fixes.test.mjs:58-63) and the stream mapping has `assertCanManageStreams` inside Git storage (CON-133, :101-123), but `epic-setup.json` (`setup.epic`) and `other-views/role-starters.json` (`storage.shared`) are written with no capability check: the only barrier is `blocked`/`admin` computed in the component. The suite therefore cannot catch a fail-open here — `ownerEditBlock` returning a string (epic-owners.test.mjs:172-179) and a disabled button (e2e/admin-seven-pages:262) both keep passing if the write becomes reachable. | `async function writeEpicSetup(text, sha, commitMessage) { if (!config || !token) throw …; if (isSample) throw …; return trackWrite(…) }` — no right. Same shape for `writeRoleStarters`. No test in `tests/` or `e2e/` calls either write without the right. | Guard both writes inside Git storage as CON-133 does (a `setSetupGuard` / `setSharedSetupGuard` fed from `useAccess`). **New tests**: (a) unit — with the guard set to "not allowed", the Epic-setup write **rejects** and `fetch`/the fake GitHub receives nothing; same for role starters; (b) E2E — a Scrum Master without `setup.epic` on PO & Team mapping: the Edit button is disabled **and** `gh.read('epic-setup.json')` is byte-identical after an attempted forced click (`dispatchEvent('click')`), as e2e/targeted-settings.e2e.mjs:573-576 does for Month locks. | High |
| TST-S05-03 | Open Item | **High** | src/useAccess.ts:56-62 (`setViewAsGuard`, `guardAzureWrites`, `setStreamsGuard`, `setMeetingWriteGuard`); src/viewAs.ts:36-41 | **The View-as write boundary is proven only in isolation, never as wired by the app.** `tests/view-as.test.mjs:29-40` sets the guard **itself** (`setViewAsGuard('Pat Manager')`) and then checks `assertNotViewingAs`; nothing asserts that `useAccess` sets it. Deleting line 57 of `useAccess.ts` would leave every unit test and every E2E green (grep: `setViewAsGuard` appears only in `tests/view-as.test.mjs` and `tests/meeting-writes.test.mjs`, neither of which reads `useAccess.ts`; `admin-access-fixes.test.mjs:112` checks `setStreamsGuard` only). No E2E presses a Save while View as is on: e2e/shell.e2e.mjs:821-840 only looks at the menu, e2e/targeted-settings.e2e.mjs:548-577 proves the controls are **disabled** (so the guard is never reached), e2e/time-writing-leave.e2e.mjs:496-514 types hours and then discards. Related: `useAccess.ts:59` computes `streamsAllowed` from the **viewed** rights, so viewing as a Tool Owner opens the stream-mapping guard; the only remaining barrier is `assertNotViewingAs` inside the Git writers — untested in combination. | `useEffect(() => { setViewAsGuard(active ? viewAsLabel(active) : ''); return () => setViewAsGuard('') }, [active])` — no test references this line. | **New E2E** (TC-ACC-04 extension): with a fake GitHub + fake dev.azure.com, an Admin views as a **Tool Owner**, opens a page whose Save is reachable (Role rights "Reload from Git"/a Product Owner edit, or an On-Demand row), forces the save, and the test asserts the error text "Read only while viewing as …" **and** that the fake GitHub recorded **no** PUT and Azure **no** PATCH. **New unit test** of `useAccess` (see TST-S05-04) asserting `viewingAs()` is the viewed label while a View as is on and `''` after Exit. | High |
| TST-S05-04 | Open Item | **High** | src/useAccess.ts:1-86 (whole file); src/useCan.ts:7-23; src/usePersonalViews.ts:1-107 | **The hooks that decide access at runtime have no behavioural test at all.** Untested branches: the quiet reload keeping the last policy on a read error (`:39-42`), `cachedPolicy()` from `localStorage` (`:12,46`), the `bootstrap` computation (`:49` — `loaded && !error && !policy`), `active = viewAs && canViewAs(ownRights)` (`:53`, i.e. a viewer who loses `access.viewAs` while impersonating), `save()` re-parsing and caching (`:66-71`), and the four guard effects. `useCan`'s fail-closed defaults (`CanContext` `() => false`, `ReadOnlyContext` `true`) and all of `useWriteBlock` are untested. `usePersonalViews` (1.5 s debounce, `GitConflictError` retry, `saveDefaults` fresh-read merge) is untested. | `tests/admin-access-fixes.test.mjs:68` `assert.match(read('src/useAccess.ts'), /saveAccessChecked\(git\.writeAccess, base, policy, email, message\)/)` is the only "coverage" of the hook — a source regex. | Add `tests/use-access.test.mjs` driving the hook with a fake `GitStorage`/`AzureWorkspace` (the repo already renders nothing in Node, so test the extracted logic or use a tiny React test renderer): assert (1) a malformed `access.json` keeps the previous policy **and** exposes `error`, with `readOnly` false only because a policy is cached; (2) read succeeded + no file ⇒ `bootstrap` true and `can('access.manage')` true, every other action false; (3) a reload that removes `access.viewAs` ends the impersonation (`viewingAs === null`); (4) the guards set from the hook refuse an Azure write and a Git write. | High |
| TST-S05-05 | Weak Design | Medium | tests/admin-access-fixes.test.mjs:66-72, 95-99, 107-123, 138-145, 147-156; tests/admin-pages.test.mjs:168-174, 199-202; tests/targeted-settings.test.mjs:236-252 | **A large part of this slice's "tests" assert source text, not behaviour.** `CON-133` and `CON-135` are entirely `assert.match(readFileSync(...), /…/)` over `PeoplePanel.tsx`, `AzureConnections.tsx`, `AdminPage.tsx` and `AccessPanel.tsx`; they pass when the code is present but dead and fail on any harmless rename or reformat. They give false confidence: e.g. `admin-access-fixes.test.mjs:122` checks every `<AzureConnections …/>` tag contains `canManageStreams={access.canManageStreams}` but nothing checks the prop is honoured at the write. | `const dialog = panel.slice(panel.indexOf('function BulkDialog('), panel.indexOf('// CAP-61')); assert.match(dialog, /const \[value, setValue\] = useState\(''\)/)`. | Keep at most one structural assertion per invariant and move the rest to behaviour: the bulk-dialog start state is already proven by e2e/people.e2e.mjs:225-267, so `CON-135`'s regexes can go; replace the `CON-133` regexes with guard-level tests (set the guard off, call the exported `shareViews`/`removeSnapshots` paths, assert the throw). | High |
| TST-S05-06 | Open Item | Medium | src/access.ts:53 (`windchill.import`), :87 (`capacity.history`); src/App.tsx:918,977; src/settingsTabs.ts:81; src/pages/AdminPage.tsx:350 | **Two capabilities are never named by any test.** `git grep -c "'windchill.import'" tests e2e` → **0/0**; same for `'capacity.history'`. `windchill.import` gates the Windchill menu entry (App.tsx:918) and the import page (App.tsx:977, else a notice); `capacity.history` gates the Historical hours section. Worse, the panel behind it gets `editable={git.connected && !git.readOnly && !git.isSample}` with **no** `can('capacity.history')` (AdminPage.tsx:350), so the right is enforced by navigation alone and nothing tests either layer. | `history: <HistoryPanel … editable={git.connected && !git.readOnly && !git.isSample} …/>` (AdminPage.tsx:350); `...(access.can('windchill.import') ? [navButton('windchill', …)] : [])` (App.tsx:918). | **New unit test** in `admin-pages.test.mjs`: `sectionsFor('storage', can('capacity.history'))` contains `history` and `sectionsFor('storage', can())` does not (the negative half exists at :86 — add the positive). **New test** that `HistoryPanel` is passed `can('capacity.history')` and refuses the import without it. **New E2E**: a Team Member sees no Windchill menu entry and opening `page=windchill` shows the "Your role does not include importing Windchill exports" notice with no upload control. | High |
| TST-S05-07 | Open Item | Medium | src/pages/AdminPage.tsx:156-163 (`saveRoles`), :131-132 (`accessReason`); src/components/PeoplePanel.tsx:110-120, 180, 272-276 | **The second line of defence on app-access saves is untested.** `saveRoles` throws `accessReason` when `!accessEditable`, and `PeoplePanel.saveRoles` records a failed job and rethrows; no test reaches either. The E2E only checks the **button** is disabled (e2e/people.e2e.mjs:137-138). The drawer's `rolesReason` ("Azure DevOps has no email for this person…") and `RemoveDialog`'s `tooEarly` / revoke-disabled branches have no test. | `if (!accessEditable) throw new Error(accessReason)` — no caller in any test; `rolesReason = !entry.email ? '…' : accessReason` — `!entry.email` never exercised. | **New unit test** for the extracted refusal (or E2E): with `access.can('access.manage')` false, a role change records a failed Background job naming "Manage access" and `access.json` in the fake GitHub is unchanged. **New E2E step** in TC-CAP-31: open a person with no email in Azure DevOps → Edit → the App access roles field is disabled with that reason; Mark as left… with a `leftOn` before `joinedOn` shows the error and keeps the button disabled. | High |
| TST-S05-08 | Open Item | Medium | src/components/AccessPanel.tsx:75, 113-114, 134-150 | **"Give access by email…" has no test of any kind.** Its validation (`missing`: not an email ⇒ "Enter an email address."; no role ⇒ "Choose at least one app access role."), the lower-casing through `normalEmail`, the "This person is in Azure DevOps" hint and the failure path are untested. The nearest coverage, admin-access-fixes.test.mjs:134-137, calls `saveAccessChecked(withMemberRoles(…))` directly — the dialog is never rendered — and `Give access by email` appears in **no** E2E file. Also untested: the bootstrap "Set up roles →" button (:67) and every `directBlocked` reason (:45). | `const missing = !isEmail(typed) ? 'Enter an email address.' : !chosen.length ? 'Choose at least one app access role.' : ''` — no test references `GiveAccessDialog`. | **New E2E** in e2e/people.e2e.mjs (TC-CON-94): Role rights → Give access by email… → a malformed address keeps Save disabled with the reason; `  Contractor@Example.com  ` + Team Member saves `contractor@example.com: ['Team Member']` in the fake GitHub and the row appears in "Access for emails not in Azure DevOps"; an Admin choosing Tool Owner gets "Not saved: Only a Tool Owner…" and the file is unchanged. | High |
| TST-S05-09 | Open Item | Medium | src/usePersonScope.ts:10-31; src/components/TeamFilterBar.tsx:4-17 | **Zero coverage for the Team/Individual scope and the Pulse Check region/role filter.** `usePersonScope`, `useTeamFilter` and `TeamFilterBar` appear in no test and no E2E (`git grep -l usePersonScope tests e2e` → empty; "Last month for" → empty; `demand-planning-overview-team-filter-v1` appears only in the source). Untested branches: the saved view accepted only for `'team'`/`'individual'`, the `catch` around `localStorage`, the stored filter being validated against `regions`/`resourceRoles` (a tampered value must be dropped), `scope` falling back to `my.me` when no person is picked, and every segmented button. The file comments also name pages that no longer use it ("shared by the Dashboard and Monthly Time Writing" / "Dashboard (team)" — the only caller is `PulseCheckPage.tsx:180,193`), which misleads whoever writes the missing test. | `return { region: regions.find((region) => region === saved.region), roles: Array.isArray(saved.roles) ? resourceRoles.filter(…) : [] }` — never executed by a test. | **New unit test** `tests/person-scope.test.mjs`: a stored `{region:'Mars',roles:['Pirate','QE']}` reads as `{region:undefined,roles:['QE']}`; a throwing storage gives `{roles:[]}`; `usePersonScope` returns `view = defaultView` for an unknown saved value and `who === 'Team'` in team view. **New E2E step** on Pulse Check: Region India then Roles QE narrows the figures, the choice survives a reload, All restores them. | High |
| TST-S05-10 | Open Item | Medium | src/components/RoleStarterViews.tsx:30-33, 59, 68, 84-90; src/App.tsx:278 | **Starter views: the denial side and the "own roles" rule are untested.** `visible = admin && !viewingAs` hides the whole panel, `blocked` disables Add/Edit/Remove — no test covers either (e2e/role-starter-views.e2e.mjs uses an Admin only and never looks at the panel as a Team Member or while viewing as). The Remove… dialog and the `GitConflictError` message (:43) are untested. And `applyStarters(file, access.ownRights.roles, …)` (App.tsx:278) — the rule "their own roles, never a role viewed as" stated in roleStarters.ts:63 — would still pass every test if it were changed to `access.rights.roles`. | `const visible = admin && !viewingAs; … if (!visible) return null` — no assertion anywhere; `startersFor` is tested with a hand-written role list only (role-starters.test.mjs:32-34). | **New E2E**: a Team Member on Data & history → Other views sees no "Starter views per role" panel; the Admin while viewing as a Team Member sees none either. **New unit test**: with a policy where the viewer is an Admin viewing as a Scrum Master, the copy step uses the Admin's roles (assert on the recorded `applied` ids), i.e. the viewed role brings no starter view. | High |
| TST-S05-11 | Open Item | Medium | docs/TEST-PLAN.md:653 and :4358; docs/REQUIREMENTS-SPECIFICATION.md:547 | **CR-PB-13 confirmed still open** (re-checked, not assumed). MON-14 ("write only Original Estimate and/or Completed Work …, then read the Task back and verify it", Ver. `T`, active) is traced in the §7 matrix to **TC-MON-04**, which is marked `*(Retired — see TC-ACT-11)*`; TC-ACT-11 (:2216) cites **ACT-15 only** and checks menu placement, not the write or the read-back. So an active, verification-bearing requirement has no active case. Nothing in this slice's tests reaches MON-14. | `**TC-MON-04 Staging, validation and save** — *(Retired — see TC-ACT-11)* Req MON-11…14…` vs matrix row `| MON-11, MON-12, MON-14, MON-16, MON-17 | TC-MON-04 |`. | Link MON-14 to an active case that asserts the patch contains **only** `OriginalEstimate`/`CompletedWork` (+Tags for MON-15) and that the read-back verifies the saved values, and make `scripts/traceability.mjs --check` fail when an active requirement's only case is retired. | High |
| TST-S05-12 | Open Item | Low | src/pages/AdminPage.tsx:312 | **The `lists.manage` co-owner bypass is dead code and untested.** `const sees = (action) => can(action) || (action === 'lists.manage' && listsOwner)` — but no section in `adminSections` has `lists.manage` in `needs` (`src/settingsTabs.ts:36-39`: Lists, templates and Hours per User Story are `scope: 'everyone'` with no `needs`), so the bypass can never change what `sectionsFor`/`subSectionsFor` return. The comment above it ("so Lists is shown to them too") therefore disagrees with the code. No test names `listsOwner`. | `git grep -n listsOwner tests e2e` → no match; `git grep -n "lists.manage" src/settingsTabs.ts` → no match. | Either drop the bypass (and the comment) or give the Lists section `needs: ['lists.manage', …]`. **New unit test** either way: `sectionsFor('epics', can())` with and without the co-owner flag, asserting the intended behaviour explicitly. | High |
| TST-S05-13 | Weak Design | Low | tests/targeted-settings.test.mjs:188; tests/epic-owners.test.mjs:172-179; tests/people.test.mjs:7 | **Assertions that cannot distinguish right from wrong output.** `for (const id of Object.keys(settingsCatalogue)) assert.equal(typeof settingValueText(id, context), 'string', id)` passes for `''` and for any wrong text. `ownerEditBlock` is checked one reason at a time, so the **precedence** that matters (sample before read-only before the missing right, ownerMapping.ts:19-23) is unproven: a reordering keeps all six assertions green. The people fixture derives `status` from the function under test (`entry()` calls `personStatus`), so a wrong `personStatus` would shift the filter expectations rather than fail them (mitigated by the separate status test). | see locations. | Assert the actual strings in `settingValueText` (several already are — extend the loop to a table). Add a combined-reason case: `ownerEditBlock({connected:false, isSample:true, readOnly:true, canEdit:false})` → the connect reason, and `{connected:true,isSample:true,readOnly:true,canEdit:false}` → the sample reason. Build the people fixture with a literal `status`. | High |
| TST-S05-14 | Open Item | Low | src/people.ts:118 (`patchText`), :141-150 (`linkProfile` empty target); src/epicOwners.ts:76-81; src/access.ts:257-262 (`where`) | **Small untested exports and branches.** `patchText` (used in every People History entry and Background job, PeoplePanel.tsx:100-101) has no test — a wrong rendering of `undefined`/`''` ("cleared") would show up only by eye. `readOwnerFilter`/`writeOwnerFilter` have no test (the 200-item cap, a non-array value, removal when the choice is emptied). `writeBlockedReason`'s non-Azure `where` branch (OND-07 wording) is untested. `linkProfile`'s `!to.trim()` guard is untested (the `from === to` half is). | `git grep -l patchText tests e2e` → empty; `git grep -l readOwnerFilter tests e2e` → empty. | Add to `people.test.mjs`: `patchText({region:'US', role:undefined, leftOn:''})` → `'region = US, role = cleared, leftOn = cleared'`. Add to `epic-owners.test.mjs`: a tampered `localStorage` value (`'7'`, `'{"a":1}'`, 300 entries) reads as `[]`/is capped, and `writeOwnerFilter(page, [])` removes the key. Add `writeBlockedReason(true, ['ondemand.edit'], 'on this page')`. | High |
| TST-S05-15 | Open Item | Low | src/components/UsagePanel.tsx:12-17; src/components/SetupGuide.tsx:20-56; src/components/AdminOverview.tsx:15-34; src/components/ViewAsDialog.tsx:7-24 | **Four components of the slice have no test of their own interactive logic.** `UsagePanel`: the tick, the "Start again from zero" button and its `disabled={!total}`, and the singular/plural line. `SetupGuide.StepInput`: the email check, "Detect from my token" (found / not found / error), the connect failure note and the `secret` field never being `type="email"`. `AdminOverview`: `showChanges`, the "Nothing required is open." line and the 5-item audit cut. `ViewAsDialog`: Start disabled until a person is chosen, two people with the same name told apart by email. Where the UI is reached in E2E it is only closed (helpers dismiss Get started). | `git grep -l UsagePanel tests e2e` → empty (only `e2e/shell.e2e.mjs` mentions the text "My page usage"). | One E2E per component, small: My settings → My page usage (tick, open two pages, counts shown, Start again from zero disabled at 0 then resets), Get started (a wrong email refused with "Enter an email address.", Detect with no work item shows the "Type it instead" note), Admin → Overview with a role without `storage.shared` (no Latest changes — exists at e2e/admin-seven-pages:138; add the "Nothing required is open." case), View as… (Start disabled until a person is picked). | High |
| TST-S05-16 | Bug | Low | src/components/AccessPanel.tsx:60 | **KB-53 (reopened) confirmed still open in this slice, and nothing tests it.** The panel tells the viewer their roles follow "the email on your Time Writing connection (Admin → Streams → the connection's email field)", but the work email is set in **My settings → Your work email** (`settingsTabs.ts:132` moves `connections:email` → `my/email`). No test checks that user-facing texts name a settings place that exists. | `None is set{access.policy ? ', so the default role applies' : ''}` preceded by `(Admin → Streams → the connection's email field)`; `docs/KNOWN-ISSUES.md:56` lists exactly this line as still wrong. | Fix the text and add a repo-wide unit test: every `Admin → <page>` / `My settings → <section>` phrase in `src/**` resolves through `resolveSettings` to an existing page and section (the data for it already exists in `settingsTabs.ts` and `settingsIndex`). | High |
| TST-S05-17 | Open Item | Low | src/components/ProductOwnerFilter.tsx:7; src/useOwnerFilter.ts:12-15 | **The "no Product Owner anywhere ⇒ no filter" branch is never asserted in the browser.** `e2e/epic-product-owner.e2e.mjs` sets a Product Owner first and then uses the filter; it never asserts the filter is **absent** before that (the unit side is covered by `ownerOptions(file([])) === []`, epic-owners.test.mjs:116). `useOwnerFilter` itself (initial read, `offeredOwners` narrowing after a PO is removed) has no test. | `return filter.options.length ? <MultiSelect …/> : null` — no E2E assertion of the `null` case. | Add one line at the start of TC-PIR-68: before the Product Owner is set, `await expect(page.getByRole('button', { name: /^Product Owner: / })).toHaveCount(0)`; and after removing the Product Owner again, the remembered choice drops out of the filter bar. | High |

## 4. Not covered / could not judge

* **`e2e/targeted-settings.e2e.mjs` lines 250–681** were read through the saved tool output rather than the Read tool
  (size), except 510–600 which I re-read directly. I judged the View-as block and the print/export block from the text I
  read; the colour-contrast blocks (lines ~600–681) I read but did not re-verify numerically.
* **Flaky waits**: I found **none** in the 7 E2E files of this slice. Every step waits for an element, a detachment or a
  condition; the `until(check, what)` helpers (admin-seven-pages:169, epic-product-owner:81, role-starter-views:21) poll
  a **condition** with a 50 ms tick and a 60 s ceiling, which is correct under `E2E_CPU_SLOWDOWN=4`. The one
  screenshot-only wait (role-starter-views:47) waits for the sidebar's geometry, not a time. No `waitForTimeout`,
  no bare sleep. (`e2e/shell.e2e.mjs:1264` delays a *route* on purpose — outside this slice.)
* **I did not run** `pnpm test`, `pnpm lint`, `npx tsc -b` or `pnpm test:e2e` in full (time); the four suites I ran are
  green and the Critical finding was proved by executing the product code.
* **Whether the UI actually refuses** what `sectionsFor`/`itemSettingFor` hide is judged from the code and the existing
  E2E only; I did not build and drive the app myself.
* `docs/CODE-REVIEW-BACKLOG.md` re-checks limited to the three entries named in my task (CR-P1-03, CR-PB-02, CR-PB-13);
  all three are **still open** (TST-S05-01, TST-S05-11). From `docs/KNOWN-ISSUES.md` I re-checked KB-71 (access
  fail-open — **fixed**, CON-101 holds in code and is tested), KB-77 (one app access role — **fixed**, multi-select +
  CON-104 test), KB-49 (Tool Owner lock not enforced by Git — **still true, accepted**; TST-S05-02 shows the same shape
  for `epic-setup.json`, which is *not* accepted anywhere) and KB-53 (**still open**, TST-S05-16).

## 5. Counts

By severity: **Critical 1** (TST-S05-01), **High 3** (02, 03, 04), **Medium 7** (05–11), **Low 6** (12–17). Total **17**.

By category: **Bug 3** (01, 02, 16), **Open Item 11** (03, 04, 06, 07, 08, 09, 10, 11, 12, 14, 15, 17 → 12 — see note),
**Weak Design 2** (05, 13). *(Open Item count is 12; total 17 = Bug 3 + Open Item 12 + Weak Design 2.)*
