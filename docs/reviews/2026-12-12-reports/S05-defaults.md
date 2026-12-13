# S05 — Access control, people, roles, Admin page, settings tabs — Design Defaults review

Reviewer role: Design Defaults. Read-only review; nothing in `/home/user/Test` was changed.

## 1. Files read (28)

| File | Coverage |
|---|---|
| src/access.ts | read in full (344 lines) |
| src/useAccess.ts | read in full (87) |
| src/useCan.ts | read in full (24) |
| src/viewAs.ts | read in full (41) |
| src/components/ViewAsDialog.tsx | read in full (25) |
| src/components/AccessPanel.tsx | read in full (151) |
| src/people.ts | read in full (161) |
| src/components/PeoplePanel.tsx | read in full (355) |
| src/ownerPeople.ts | read in full (53) |
| src/ownerMapping.ts | read in full (25) |
| src/epicOwners.ts | read in full (92) |
| src/components/ProductOwnersPanel.tsx | read in full (61) |
| src/components/ProductOwnerFilter.tsx | read in full (8) |
| src/useOwnerFilter.ts | read in full (17) |
| src/usePersonScope.ts | read in full (31) |
| src/personalViews.ts | read in full (83) |
| src/usePersonalViews.ts | read in full (108) |
| src/roleStarters.ts | read in full (111) |
| src/components/RoleStarterViews.tsx | read in full (93) |
| src/components/TeamFilterBar.tsx | read in full (17) |
| src/usageCounts.ts | read in full (43) |
| src/components/UsagePanel.tsx | read in full (20) |
| src/adminOverview.ts | read in full (92) |
| src/components/AdminOverview.tsx | read in full (35) |
| src/setupGuide.ts | read in full (77) |
| src/components/SetupGuide.tsx | read in full (95) |
| src/pages/AdminPage.tsx | read in full (519) |
| src/settingsTabs.ts | read in full (204) |

Read for evidence only (not part of the slice): `src/azureClient.ts` (guard default), `src/accessSave.ts`,
`src/meetingWrites.ts`, `src/gitStorage.ts` / `src/gitTrees.ts` (viewAs guard), `src/useGitStorage.ts:1095-1103`,
`src/planningLock.ts:14-18`, `src/azureCredentials.ts:122-126`, `src/App.tsx:270-290`,
`src/components/StoryTemplatesPanel.tsx:14-22`, `docs/REQUIREMENTS-SPECIFICATION.md`, `README.md`,
`docs/UI-STANDARDS.md` §12, `docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`.

## 2. The central question: what may a person do before anything is configured?

**First run, no `access.json` at all: "sees everything, changes nothing" — plus one write.**

- `src/access.ts:220-221` — `rightsFor(null, email, bootstrap)` returns
  `{ areas: new Set(allAreas), actions: new Set(bootstrap ? ['access.manage'] : []), roles: [], restricted: false }`.
  So **every menu area is visible and no action is allowed**; in bootstrap (Git storage read succeeded and the file is
  absent, `src/useAccess.ts:49`) the single action `access.manage` is granted, i.e. the viewer may write the first
  `access.json` to the shared data repository and nothing else.
- Every write boundary defaults to refusing: `azureClient.ts:202` `writesAllowed = () => false`,
  `accessSave.ts:24` `streamsAllowed = false`, `meetingWrites.ts:23` `allowed = () => false`,
  `useCan.ts:7,10` `CanContext = () => false`, `ReadOnlyContext = true`,
  `access.ts:310-322` `toolOwnerExists/canManagePages/canManageStreams` return `false` without a policy.
  **Judgement: correct and safe.** This is the behaviour CON-101 requires and KB-71 ("access failed open") is
  genuinely fixed — re-checked, not assumed.
- **Unknown person, person in no team (with a policy loaded):** `access.ts:222-223` — not listed ⇒ the policy's
  `defaultRole`; no default role ⇒ no areas and no actions ("Settings only"). There is no team concept in access:
  "in no team" and "unknown" are the same case.
- **Default admin:** nobody is an admin by default. The first person who presses *Set up roles* becomes Admin —
  `AccessPanel.tsx:67` `setDraft(defaultPolicy(access.email))` with `access.ts:144`
  `members: isEmail(adminEmail) ? { [normalEmail(adminEmail)]: ['Admin'] } : {}`. Documented (README line 449,
  "starts from the table above with you as Admin"). Without a work email the save is refused with a clear reason
  (`access.ts:341`). **Judgement: right.**
- **Last admin:** a save that would take `access.manage` from the saver is refused (`access.ts:299-301, 338-343`),
  so an editor cannot lock *themselves* out in one step; the team can still end up with a single holder — see
  DEF-S05-08.
- **The one permissive default:** once the starting matrix is saved, `defaultRole: 'Team Member'`
  (`access.ts:133`) gives **every email not listed** `azure.write, work.edit, work.state, work.move, work.hours,
  work.comment, data.export` (`access.ts:129, 142`) — write access to Azure DevOps for anyone who can open the app
  with a PAT, including someone who typed a colleague's email. This is **after** configuration, not before, so it is
  not Critical by the brief's rule, but it is the most consequential default in the slice (DEF-S05-01).
- **Starter views (`roleStarters.ts`)**: nothing is written to shared storage on first run. `applyStarters` only
  writes `localStorage` (`roleStarters.ts:92-101`, `saveAzureConnectionProfile`), the copy carries `token: ''`
  (`:77`), and `App.tsx:275-278` requires `access.policy` and `startersBlocked` to be empty, so during bootstrap
  (no policy) no starter is copied and the person's roles are `[]`. **Safe.**
- **Default scope (whose data):** team/everyone, never "mine only" — `usePersonScope.ts:10-11`
  (`PulseCheckPage.tsx:180` passes `'team'`), `TeamFilterBar.tsx:8,12` ("All" region / "All" roles),
  `useOwnerFilter.ts:12` + `epicOwners.ts:77` (nothing chosen ⇒ `keepsOwner` true for every row). Judgement:
  acceptable — these are pages whose menu area is already role-gated (`insights`) and the data is the team's work
  items, not personal data; the choice is remembered per browser only, never shared.

## 3. Defaults register

| Location | What it sets | Default value | Documented value | Verdict |
|---|---|---|---|---|
| access.ts:221 | rights with no policy | all menu areas, **no action** | CON-101 (read-only, every page shown) | Right |
| access.ts:221 | rights in bootstrap | + `access.manage` only | CON-101 bootstrap | Right |
| access.ts:132 | starting policy `schema` | 1 | — | Right |
| access.ts:133 | `defaultRole` of the starting policy | **Team Member** (⇒ Azure write for everyone unlisted) | not stated in REQ or README | **Wrong (DEF-S05-01)** |
| access.ts:135 | Tool Owner starting rights | every area, every action | README role table | Right |
| access.ts:136 | Admin starting rights | all but `streams.manage`, `pages.manage`, `dashboards.build`, `pireview.setup` | README, CON-93, CON-106, EPS-04 | Right |
| access.ts:138 | Product Owner starting rights | 7 areas + work actions, bulk, assign others, baselines, export, pack text, publish | README | Right |
| access.ts:139 | People Manager starting rights | + insights, my work, snapshots; `pireview.post`, `pireview.conduct`; **no** publish | README ("except publishing") | Right |
| access.ts:141 | Scrum Master starting rights | insights (CON-150), `setup.feature`, `setup.epic`, `pireview.setup`, `lists.manage`, `pireview.conduct`, publish | README, KB-200, CON-150 | Right |
| access.ts:142 | Team Member starting rights | overview, my work, board, release, docs, ondemand + work actions + export | README | Right |
| access.ts:144 | first saver's roles | `['Admin']` for their email | README line 449 | Right |
| access.ts:205 | `defaultRole` read from a file | `null` when the value is not a known role (silent) | — | Weak (DEF-S05-06) |
| access.ts:207 | Tool Owner missing from a file | every area and action | CON-93 | Right |
| access.ts:214 | `permissions` written on save | 13 | DMS-13 | Right |
| access.ts:255 | read-only reason text | "the access roles are not loaded yet…" | CON-102 | Right |
| useAccess.ts:11-13,46-47 | policy source when Git is not connected | last `access.json` cached in this browser, **one key for all repositories** | CON-101 allows the cache; per-repository not stated | **Wrong (DEF-S05-02)** |
| useAccess.ts:24 | viewer identity | `azure.creatorEmail`, '' with the sample | CON-41 | Right |
| useCan.ts:7,10 | no provider | `can = false`, `readOnly = true` | CON-101 | Right |
| viewAs.ts:10,36 | View as | off; needs `access.viewAs` **and** a loaded policy; guard label '' | CON-89…92 | Right |
| ViewAsDialog.tsx:8-10 | pop-up pre-selection | kind = person, role = **Team Member**, person = none | §12 ("nothing pre-selected with several values") | Weak (DEF-S05-13) |
| people.ts:13,56 | People Status filter | Active + Left | CAP-58 ("starts on Active and Left") | Right |
| people.ts:63-64 | filter read-back limits | ≤50 values of ≤100 chars, text ≤200 | UI-23 | Right |
| PeoplePanel.tsx:78 | Email column | hidden | CAP-58 ("hidden by default") | Right |
| PeoplePanel.tsx:147 | People sort | by Person (name), ascending | §12 ("by name otherwise") | Right |
| PeoplePanel.tsx:283 | Mark as left date | `utcToday()` | CAP-59 ("default today"), NAV-51 (UTC) | Right |
| PeoplePanel.tsx:285,293 | "Also remove their app access" | ticked when the person has roles and access is editable | §12 exception list + CAP-59 ("ticked") | Right |
| PeoplePanel.tsx:305-307 | bulk edit values | nothing chosen; clearing is its own tick and asks to confirm | CON-135 (AR-010) | Right (KB-124 fixed) |
| PeoplePanel.tsx:237 | App access roles field | multi-select, nothing ⇒ default role | CON-104 | Right (KB-77 fixed) |
| ProductOwnersPanel.tsx:32 | Product Owners sort | Epic ID ascending | §12 ("by number for work items") | Right |
| ProductOwnersPanel.tsx:44,47 | Product Owner pre-selection | the saved owner, else "No Product Owner" | EPS-11 | Right |
| ProductOwnerFilter.tsx:7 | Product Owner filter | hidden when no Epic has an owner; nothing chosen ⇒ all | PIR-69, §12 | Right |
| useOwnerFilter.ts:12 / epicOwners.ts:77 | remembered filter | per page in this browser, `[]` on anything invalid | PIR-69 | Right |
| usePersonScope.ts:11 | Team / Individual | `'team'` for Pulse Check; invalid stored value ⇒ that default | — | Right |
| usePersonScope.ts:15 | Individual person | "me" (connection email) | comment + NAV-47 | Right |
| usePersonScope.ts:23-28 | team filter | no region, no roles (whole team) | — | Right |
| TeamFilterBar.tsx:8,12 | region / roles | All / All | comment "Nothing chosen = the whole team" | Right |
| personalViews.ts:11 | personal views | empty (no pinned, no hidden, no filters) | MYD-06…09 | Right |
| personalViews.ts:18-21 | read-back limits | ≤200 ids of ≤80 chars, a filter ≤20 000 chars | MYD | Right |
| personalViews.ts:67 | mine over the admin's defaults | per page; menu only when the person set none | MYD-06…09 | Right |
| usePersonalViews.ts:57 | save-to-Git delay | 1 500 ms after the last change | GIT-18 | Right |
| usePersonalViews.ts:62-102 | who may write the shared defaults | **no check in the module or in `writeViewsDefaults`** | CON-133 pattern (guard at the storage boundary) | Weak (DEF-S05-05) |
| roleStarters.ts:19,50 | starters file | empty; ≤200 views read, invalid ones dropped | SET-21 | Right |
| roleStarters.ts:77 | the My view a starter becomes | `role: 'reference'`, `mine: true`, `token: ''`, **`showInMenu: true`** | SET-21/23 do not state the menu default (`defaultShowInMenu('reference')` is false) | Weak (DEF-S05-14) |
| roleStarters.ts:86 | starters applied | nothing without a repository or a work email | SET-23 | Right |
| RoleStarterViews.tsx:15 | new starter draft | empty name/server/project/query, **no role** (Save refused) | SET-21 ("at least one role") | Right |
| RoleStarterViews.tsx:30 | panel visibility | only `storage.shared` and not viewing as | SET-21 | Right |
| usageCounts.ts:10,15,26 | My page usage | **off**; on ⇒ counts from zero today (UTC); off ⇒ counts deleted | NAV-45 ("off by default") | Right |
| usageCounts.ts:17 | count read-back | integer, >0, <1e9, known page ids only | NAV-45 | Right |
| usageCounts.ts:42 | usage list order | most used first, then label | NAV-45 | Right |
| adminOverview.ts:27 | no `access.json` | item "No access roles yet", tone **warn** ("Attention") | ADM-01 ("required first") | Weak (DEF-S05-16) |
| adminOverview.ts:28 | no Tool Owner | item, tone warn | ADM-01, CON-93 | Right |
| adminOverview.ts:33-34 | no Epic / shared Feature setup | tone info ("Optional") | ADM-01 | Right |
| adminOverview.ts:35-36 | health order | todo, warn, info, ok | ADM-01 | Right |
| AdminOverview.tsx:32 | latest changes shown | 5 | ADM-01 | Right |
| setupGuide.ts:38-72 | "configured" thresholds | git: connected (read-only still Done); pat: connection+PAT and no auth failure; email: non-empty; fetch: fetched and no problem; region: region set; streams: every stream **and** data set connected | NAV-38…41 | Right |
| setupGuide.ts:40 | data repository shown | `philips-internal/InD_DemandPlanningStorage`, branch `main` | `defaultGitRepository` (gitStorage.ts:32) | Right |
| SetupGuide.tsx:86 | "Four steps" line | hard-coded 4 | derived count used in the eyebrow | Weak (DEF-S05-12) |
| settingsTabs.ts:92,118,173,180 | Admin page opened | `home` (Overview), and for any page the viewer may not see | SET-26 ("the page opened first") | Right |
| settingsTabs.ts:202 | section shown | the one asked, else remembered, else the first | SET-26, §12 | Right |
| settingsTabs.ts:22-86 | section rights | `home` and `rights` need nothing (everyone); `mapping` read-only for all | SET-27, SET-30, CON-93 | Right |
| settingsTabs.ts:77-85 | Data & history sections | views, shared, history, changes, sample (**no Git storage**) | SET-26 still lists Git storage there | Weak (DEF-S05-10) |
| AdminPage.tsx:89 | "Reason for change" | **"Approved operational extension"** | §12 names this exact case; MON-23 optional | **Wrong (DEF-S05-03)** |
| AdminPage.tsx:93 | lock clock | `useNow(60000)` → client clock | NAV-51 (UTC moment) | Weak (DEF-S05-15) |
| AdminPage.tsx:395-396 | default lock days | plan 5, actuals 4 (1–28) | MON-21 (5 and 4) | Right |
| AdminPage.tsx:148 | person status "today" | `utcToday()` | NAV-51 | Right |
| AdminPage.tsx:158 | policy used when none is loaded for a People save | `defaultPolicy(access.email)` (saver ⇒ Admin) | README line 449 | Right |
| AdminPage.tsx:411 | People `defaultRole` shown | `access.policy?.defaultRole ?? null` ⇒ "None" | CAP-58 | Right |
| AdminPage.tsx:441 | shared User Story templates editable | `can('setup.values')` only | SET-31 ("the value lists **or** the shared Feature setup") | **Wrong (DEF-S05-04)** |
| AdminPage.tsx:103-109 | team read | only on the People & access / PO & Team mapping pages, per org/project/team | CAP-51 | Right |
| AccessPanel.tsx:23 | "Check access" permission | `azure.write` | — | Right (a real example, read-only) |
| AccessPanel.tsx:71 | "Everyone else" select | the policy's value; "No role (Settings only)" offered | CON-42 | Right |
| AccessPanel.tsx:28,45 | who may change access | Git connected, token can write, not the sample, `access.manage` | CON-134, CON-102 | Right |
| AccessPanel.tsx:32 | stale draft | Save refused when the base sha differs | CON-132 (AR-002) | Right (KB-121 fixed) |

## 4. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S05-01 | Weak Design | High | src/access.ts:130-145 (`:133`, `:129`, `:142`) | The starting policy's **`defaultRole: 'Team Member'`** gives every email **not** listed in `access.json` write access to Azure DevOps (create, edit fields, change state, move, enter hours, comment) plus table export. The first admin saves this with one click from the bootstrap notice, and no document states that the shipped default for "Everyone else" is Team Member: CON-42 only allows "a role for everyone else (or none)", README's role table has no "(default)" row for it, and the identity it keys on is an **unverified typed email** (README line 436). An unlisted person who types any email therefore gets Azure DevOps write rights from the app by default. | `defaultPolicy()`: `defaultRole: 'Team Member'`; `'Team Member': { areas: [...], actions: [...workActions, 'data.export'] }` with `const workActions: Action[] = ['azure.write','work.edit','work.state','work.move','work.hours','work.comment']`. `rightsFor` (`:222-223`): `const assigned = listed.length ? listed : policy.defaultRole ? [policy.defaultRole] : []`. Sequence: bootstrap viewer presses *Set up roles* (`AccessPanel.tsx:67`) → Save to Git → any colleague who opens the app with a PAT and any email now holds the six work actions. | Start the shipped policy with `defaultRole: null` ("No role (Settings only)") or a read-only role, and make the first-run pop-up ask for the Everyone-else role explicitly; whichever is chosen, write it into CON-42/README as the documented default. | High |
| DEF-S05-02 | Bug | High | src/useAccess.ts:11-13, 41, 46-47 | The browser copy of the access policy is cached under **one key for every data repository** (`demand-planning-access-v1`), while the policy's scope is `owner/repo@branch:path` (`useGitStorage.ts:1296` `accessScope`). After the data repository is changed (KB-92 shows this happens), the **previous repository's roles stay in force**: while the new `access.json` loads, and permanently when the new file cannot be read, because the failure branch keeps `cachedPolicy()`. A person who is Admin or Tool Owner in repository A then holds those rights against repository B — including `access.manage`, `streams.manage` and the shared-Git writes they gate. | `const cacheKey = 'demand-planning-access-v1'` (no scope); `catch { setState((current) => ({ ...current, scope, policy: current.scope === scope ? current.policy : cachedPolicy(), … })) }`; `const [cached] = useState(cachedPolicy)`; `const current = state.scope === scope && scope ? state : { policy: cached, sha: null, error: '', loaded: !scope }`. Sequence: connect repository A (Admin there) → change Git storage to repository B whose `access.json` is absent-but-unreadable or malformed → the error path installs A's policy and `readOnly` stays false, so A's rights apply to B. | Key the cache by `accessScope` (and clear/ignore a cache from another scope); on a read failure in a new scope fall back to the fail-closed state, not to a foreign policy. | Medium (code path traced; impact assumes two data repositories, which KB-92 documents) |
| DEF-S05-03 | Weak Design | Medium | src/pages/AdminPage.tsx:89, 206, 213 | **"Reason for change" is pre-filled "Approved operational extension"** and written into the shared History entry of every lock change and into `monthLocks[month].reason` in Git, although nobody approved anything — including when only a default lock day is typed. `docs/UI-STANDARDS.md` §12 names this exact case ("never a placeholder that gets saved (e.g. not a 'Reason for change' that reads as an approval)") and MON-23 makes the reason optional. Reported four times before (DEF-14, UX-43, AR-013, SE-66) and still present in the code. | `const [reason, setReason] = useState('Approved operational extension')`; `detail: reason ? \`${detail} — ${reason}\` : detail`; `const next: MonthLock = { …, ...(reason ? { reason } : {}), updatedBy: access.email || 'Settings' }`. | Start the field empty; record nothing when it is empty, and require a typed reason for Lock now / a reopened month. | High |
| DEF-S05-04 | Bug | Medium | src/pages/AdminPage.tsx:441 | The shared **User Story templates** are editable only with `setup.values` ("Edit Epic setup value lists and User Story templates"), but SET-31 says templates are changed with "**the value lists or the shared Feature setup**". With the starting matrix the Scrum Master holds `setup.feature` and `setup.epic` but **not** `setup.values` (EPS-04: value lists are Tool Owner and Admin), so the default Scrum Master — an actor of UC-36 / UR-33 — sees the templates read-only with a reason, contrary to SET-31. | `<StoryTemplatesPanel … canEdit={can('setup.values')} />`; `StoryTemplatesPanel.tsx:22` `const editable = git.connected && !git.readOnly && !git.isSample && canEdit`; `access.ts:141` Scrum Master actions contain `setup.feature`, `setup.epic`, not `setup.values`. | Pass `can('setup.values') \|\| can('setup.feature')` (as SET-31 reads), or change SET-31/EPS-04 to say that only the value-list holders edit templates — one of the two is wrong. | High (code), Medium (which side is intended) |
| DEF-S05-05 | Weak Design | Medium | src/usePersonalViews.ts:62-70, 91-102; src/useGitStorage.ts:1099-1103 | Writing **everyone's** default views (`personal-views-defaults.json` in the shared data repository) has **no permission check of its own** — neither in the store nor at the storage boundary; the default is "allowed" and the only gate is each caller's own `canSetDefault` flag. This is the shape of KB-120/KB-166, which were fixed by putting the check in Git storage itself (CON-133): `writeCustomStreams`, `shareViews` and the meeting writers all refuse without the right, `writeViewsDefaults` does not. Any present or future caller that forgets the flag changes the layout, menu and filters everyone starts with. | `saveAsDefault: async () => { const text = serializeViews(…); const saved = await git.writeViewsDefaults(text, \`Default views from ${email \|\| 'an admin'}\`) }` — no right in scope; `async function writeViewsDefaults(text, commitMessage) { if (!config \|\| !token) throw …; if (isSample) throw …; return queueText(…) }` — only connection and sample checks. | Give `writeViewsDefaults` / `writeViewsDefaults`-backed calls the same guard pattern as `setStreamsGuard` (e.g. a `layout.defaults` / `storage.shared` guard set from `useAccess`), so the default is refusal. | High |
| DEF-S05-06 | Improvement | Medium | src/access.ts:205, 155, 176-178 | Invalid values in `access.json` fall back **silently**: a misspelled `defaultRole` becomes `null` (every unlisted person silently loses every area and action), a member whose roles are all unknown is dropped from `members` (that person silently falls back to the default role), and unknown areas/actions are dropped. The file is otherwise strict (a broken file throws and is reported, `:171-173`), so these silent demotions are the odd ones out and nothing tells the admin that part of the file was ignored. | `defaultRole: roles.includes(input.defaultRole as Role) ? input.defaultRole as Role : null`; `const assigned = pick(value, roles); if (isEmail(email) && assigned.length) members[…] = …`; `pick = (value, allowed) => Array.isArray(value) ? allowed.filter(…) : []`. | Collect what was dropped (unknown role names, invalid emails, an unknown `defaultRole`) and show it as a notice on Role rights, as the file-level error already is. | High |
| DEF-S05-07 | Open Item | Low | src/components/AccessPanel.tsx:60 | The panel sends people to a place that no longer exists for the work email: "Admin → Streams → the connection's email field". The email lives in **My settings → Your work email** — `settingsTabs.ts:132` moves `connections:email` to `{ tab: 'my', section: 'email' }`. This is the still-open part of KNOWN-ISSUES KB-53 (reopened), which names `AccessPanel.tsx:60` by line; re-checked against the code and **still open**. | `<>Your roles follow the email on your Time Writing connection (Admin → Streams → the connection's email field). None is set…</>`; `'connections:email': { tab: 'my', section: 'email' }`. | Name My settings → Your work email (as `App.tsx` and the Get started step do). | High |
| DEF-S05-08 | Weak Design | Low | src/access.ts:299-301, 338-343 | A policy may keep **exactly one** holder of "Manage access", and that holder is matched by an **unverified typed email**. The guard only protects the saver's own current email, so a team can be left with one admin whose email is a typo, or whose address changes; nothing in the app then grants access again (`access.manage` is needed to edit `access.json` from the app) and no document names the way out (editing `access.json` in GitHub). | `keepsManager = (policy, email) => Boolean(email) && rightsFor(policy, email).actions.has('access.manage')`; `accessChangeProblem` refuses only `!keepsManager(after, email)`; identity is `azure.creatorEmail` (`useAccess.ts:24`), typed in (README line 436). | Warn (not refuse) when a save would leave a single `access.manage` holder, and document the GitHub recovery path in README / KNOWN-ISSUES. | High |
| DEF-S05-09 | Improvement | Low | docs/REQUIREMENTS-SPECIFICATION.md:435 vs src/access.ts:319-323 | CON-93 still ends "**Without access.json there are no restrictions, as before**", which contradicts both CON-101 and the code: without a policy `canManageStreams` and `canManagePages` return `false` and no action is allowed. A requirement that disagrees with the (safer) code is a finding in its own right. | `export function canManageStreams(policy, rights) { if (!policy) return false; … }`; CON-93 text as quoted. | Delete that sentence from CON-93 (CON-101 governs) in the next change to the area. | High |
| DEF-S05-10 | Improvement | Low | docs/REQUIREMENTS-SPECIFICATION.md:948 vs src/settingsTabs.ts:77-85 | SET-26 lists **Data & history** as holding "Git storage with Load everything from Git, Other views …", but `adminSections.storage` has no Git storage section — SET-55 moved it to My settings → Servers and PATs (`AdminPage.tsx:477`), and only the code comment says so. The documented page content differs from the code. | `storage: [ { key: 'views' … }, { key: 'shared' … }, { key: 'history' … }, { key: 'changes' … }, { key: 'sample' … } ]` with `// SET-55: Git storage … is in My settings → Servers and PATs`. | Update SET-26's Data & history list (or mark the moved part) so the page's documented sections match. | High |
| DEF-S05-11 | Improvement | Low | src/components/PeoplePanel.tsx:94, 220, 282, 288, 328 | The page is **People & access** (SET-26), but its warning text and three eyebrows still say "People & roles": "remove the access in People & roles → Role rights …", `eyebrow="PEOPLE & ROLES · PERSON"`, `"PEOPLE & ROLES · BULK EDIT"`, `"PEOPLE & ROLES · CAPACITY"`. The pointer sends people to a page name that no longer exists. | Quoted strings at the named lines; `settingsTabs.ts:87` `resources: 'People & access'`. | Rename to "People & access" in the text and the eyebrows. | High |
| DEF-S05-12 | Improvement | Low | src/components/SetupGuide.tsx:86 | The guide hard-codes "**Four steps.**" while the same pop-up derives the count (`required.length`) for its eyebrow; a fifth required step would make the sentence wrong silently. | `<p className="muted">{doneCount === required.length ? 'You are set up.' : 'Four steps. ⓘ explains each one.'}</p>` next to `eyebrow={\`SETUP · ${doneCount} OF ${required.length} REQUIRED STEPS DONE\`}`. | Use `required.length` in the sentence. | High |
| DEF-S05-13 | Improvement | Low | src/components/ViewAsDialog.tsx:10, 23 | With "A role" chosen, the role is **pre-selected Team Member** and the View as button is enabled at once, so a slip starts a session as a role nobody picked (the person branch correctly disables the button until a person is chosen). §12: with several values nothing is pre-selected. Read-only, so the impact is confusion only. | `const [role, setRole] = useState<Role>(current?.kind === 'role' ? current.role : 'Team Member')`; `disabled={kind === 'person' && !chosen}`. | Start the role select on "Choose…" and disable View as until a role is picked. | High |
| DEF-S05-14 | Improvement | Low | src/roleStarters.ts:77 | A starter view's copy forces **`showInMenu: true`**, while a `reference` connection otherwise defaults to *not* in the menu (`azureCredentials.ts:124` `defaultShowInMenu = role === 'time-tracking' \|\| role === 'backlog-view'`). SET-21/SET-23 say the copy lands in the person's **My views**; neither says it also appears in their menu. The person's menu changes without them choosing. | `return { id: \`my-${view.id}\`, …, role: 'reference', showInMenu: true, query: view.query, mine: true, token: '' }`. | Either leave `showInMenu` unset (the role's default) or state the menu default in SET-21/SET-23 and in the panel's info text. | High |
| DEF-S05-15 | Open Item | Low | src/pages/AdminPage.tsx:93, 399 | Whether a month shows as Locked or Open is computed from the **client clock** (`useNow(60000)` → `new Date()`), so a machine with a wrong clock or a user who changes it sees a different lock state; NAV-51 fixes the lock *moment* in UTC but nothing fixes the clock source. The app has no server time (not verified beyond this: no time source other than `Date` exists in the slice or in `planningLock.ts`). | `const lockNow = useNow(60000)`; `planningLocked(capacity, month, lockNow)`, `actualsLocked(capacity, month, lockNow)`. Related: CODE-REVIEW-BACKLOG CR-PB-07 (re-checked: the day values 5/4 now match MON-21 and the comparison is UTC, so only the clock source remains). | Note the client-clock dependency in KNOWN-ISSUES, or compare against a time from a fetched Azure DevOps / GitHub response header. | Medium |
| DEF-S05-16 | Improvement | Low | src/adminOverview.ts:23, 27, 35-36 | On Admin → Overview, "**No access roles yet**" — the state in which nobody can change anything — is tone `warn` ("Attention") and is sorted **after** every open Get started step (`todo`), although ADM-01 asks for required items first and this is the most blocking one. | `fromSteps` get `tone: step.required ? 'todo' : 'info'`; `if (!facts.policy) checks.push({ …, tone: 'warn' })`; `const order = { todo: 0, warn: 1, info: 2, ok: 3 }`. | Give the no-policy check tone `todo` so it heads the list. | High |

### Re-checked `docs/KNOWN-ISSUES.md` / `docs/CODE-REVIEW-BACKLOG.md` entries that touch this slice

| Entry | Claim | Found now |
|---|---|---|
| KB-71 | Access failed open; write guard allow-all | **Fixed** — `access.ts:221` no actions without a policy; `azureClient.ts:202` guard starts `() => false`; `accessSave.ts:24` `false`; `meetingWrites.ts:23` `() => false`; `useCan.ts:7,10` closed |
| KB-77 | One role per person replaced the others | **Fixed** — `PeoplePanel.tsx:237` multi-select, `access.ts:291-296` sets the roles as a whole |
| KB-121 | Draft saved over a newer `access.json` | **Fixed** — `AccessPanel.tsx:18,32,35,53` draft base + stale notice; `useAccess.ts:66` base defaults to the loaded version |
| KB-122 | People drawer / bulk skipped the Tool Owner rule | **Fixed** — one check inside the save (`accessChangeProblem`, `access.ts:338`); `AdminPage.tsx:161` goes through `access.save` |
| KB-123 | A Deny ignored for the Tool Owner | **Fixed** — `access.ts:307-308, 327` work from `rightsFor` (effective rights) |
| KB-124 | Bulk dialogs opened on the empty value with Save enabled | **Fixed** — `PeoplePanel.tsx:305-320, 337` nothing chosen, clearing confirmed |
| KB-125 | Access of emails not in Azure DevOps could not be removed | **Fixed** — `AccessPanel.tsx:75-83, 111-114` Remove… / Give access by email… through `access.save` |
| KB-200 | Default Scrum Master could not conduct the PI meeting | **Fixed** — `access.ts:141` Scrum Master has `insights` and `pireview.conduct` |
| KB-178 | Comment in `access.ts` left out People Manager as a default conductor | **Fixed** — `access.ts:69` names Tool Owner, Admin, Scrum Master and People Manager, matching `:139` |
| KB-53 (reopened) | Texts naming pages that do not exist, incl. `AccessPanel.tsx:60` | **Still open** — DEF-S05-07 (and DEF-S05-11 for "People & roles") |
| KB-49 | The Tool Owner lock is app-level only | **Still true, accepted** — `canManageStreams` is an app check; nothing in Git enforces it |
| LIM-15 | People lists only people known to Azure DevOps | **Still true by decision** — `AdminPage.tsx:115-116`, with Give access by email… as the stated way round |
| CR-PB-07 | Actual cutoff should be the 5th; rule uses the 4th and client-local time | **Day values agree with the approved MON-21** (plan 5, actuals 4, `planningLock.ts:14-15`) and the comparison is UTC; only the **client clock source** remains (DEF-S05-15) |
| CR-P1-03 / CR-PB-02 | Generic editor submits state/iteration/hours under general edit | **Not in this slice** — the permissions are split correctly in `access.ts:39-42`; enforcement is in `azureClient.ts` (another reviewer's slice) |

## 5. Counts

By severity: High 2, Medium 3, Low 11 — total 16. (No Critical: the pre-configuration default is fail-closed.)
By category: Bug 2, Weak Design 4, Open Item 2, Improvement 8, Future Item 0.

## 6. Not covered

- **Whether `defaultRole: 'Team Member'` was a product-owner decision.** No decision record names it; the docs I
  read (CON-42, README role table) do not state a shipped default for "Everyone else". DEF-S05-01 judges the code
  and the documentation gap, not the intent.
- **Which side of DEF-S05-04 is wrong** (SET-31's "value lists **or** the shared Feature setup" against EPS-04's
  value-list holders). Needs the product owner; the mismatch itself is certain.
- **The real-world likelihood of DEF-S05-02.** Verified in code; I did not run the app against two data
  repositories, so the sequence is traced, not observed.
- **Rights enforcement outside the slice** — the Azure write guard's per-field checks (`azureClient.ts`), Git
  storage's own guards other than the three I quoted, and `planningLock.ts`'s lock maths belong to other slices; I
  read only the lines quoted as evidence.
- **No test or build run.** No finding here needed `pnpm test` / `npx tsc -b` to prove; all evidence is static.
