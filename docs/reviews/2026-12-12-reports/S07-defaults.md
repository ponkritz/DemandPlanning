# S07 — Page framework: page files, settings, tabs, types, rows, locks — Design Defaults review

Reviewer role: Design Defaults (`docs/reviews/README.md`). Read-only review; no file under `/home/user/Test` was
changed. IDs `DEF-S07-nn`, in order of severity.

## 1. Files read (all 32, each read in full)

| File | Coverage |
| --- | --- |
| /home/user/Test/src/pageFiles.ts | read in full (148 lines) |
| /home/user/Test/src/pageFilesGit.ts | read in full (233) |
| /home/user/Test/src/pageNames.ts | read in full (35) |
| /home/user/Test/src/usePageNames.ts | read in full (10) |
| /home/user/Test/src/pageSettings.ts | read in full (213) |
| /home/user/Test/src/components/PageSettings.tsx | read in full (62) |
| /home/user/Test/src/usePageSettingsGear.ts | read in full (8) |
| /home/user/Test/src/pageTabs.ts | read in full (118) |
| /home/user/Test/src/usePageTabs.tsx | read in full (78) |
| /home/user/Test/src/components/PageTabs.tsx | read in full (200) |
| /home/user/Test/src/pageType.ts | read in full (151) |
| /home/user/Test/src/usePageTypeChoice.tsx | read in full (22) |
| /home/user/Test/src/components/PageTypeField.tsx | read in full (14) |
| /home/user/Test/src/pageLayout.ts | read in full (32) |
| /home/user/Test/src/pageEdits.ts | read in full (25) |
| /home/user/Test/src/components/PageDialogs.tsx | read in full (206) |
| /home/user/Test/src/components/PageGitNotice.tsx | read in full (34) |
| /home/user/Test/src/pages/PagesMenuPage.tsx | read in full (243) |
| /home/user/Test/src/pageSpeed.ts | read in full (178) |
| /home/user/Test/src/usePageSpeed.ts | read in full (13) |
| /home/user/Test/src/rowFiles.ts | read in full (117) |
| /home/user/Test/src/rowPageGit.ts | read in full (173) |
| /home/user/Test/src/rowLocks.ts | read in full (123) |
| /home/user/Test/src/useRowLocks.ts | read in full (89) |
| /home/user/Test/src/components/SectionTabs.tsx | read in full (21) |
| /home/user/Test/src/components/EditorTabs.tsx | read in full (31) |
| /home/user/Test/src/components/ResultTabs.tsx | read in full (29) |
| /home/user/Test/src/qePage.ts | read in full (44) |
| /home/user/Test/src/useQeSource.ts | read in full (18) |
| /home/user/Test/src/components/QePageFields.tsx | read in full (33) |
| /home/user/Test/src/components/QePick.tsx | read in full (26) |
| /home/user/Test/src/components/GapsPanel.tsx | read in full (16) |

Read for evidence outside the slice (not reviewed): `src/useGitStorage.ts` (lines 855–885, 758–800), `src/pages/OnDemandPage.tsx`
(lines 99–160, 320–360, 460–510), `src/settingsTabs.ts` (190–203), `src/App.tsx` (967–970),
`docs/REQUIREMENTS-SPECIFICATION.md`, `docs/UI-STANDARDS.md` §7 and §12, `docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`.

## 2. The central question: is row locking on or off by default, and does it fail open?

**On/off.** Row locking is **off by default for every page as created**. `useRowLocks` is active only when
`page?.storage === 'rows' && git.connected && !git.isSample` (`src/useRowLocks.ts:28`), and a page becomes `storage:'rows'`
only after a Tool Owner runs **Convert…** (`src/pages/PagesMenuPage.tsx:107`, OND-32). Every new page is a single file, so
two people editing the same row are resolved by "later save wins" (LIM-24) with no lock and no sign of it in the drawer.
Matches OND-31/OND-35 and LIM-24 (accepted by the product owner 2026-11-23) → documented, recorded as DEF-S07-06.

**Default lock duration.** 15 minutes (`defaultTimeoutMinutes`, `src/rowLocks.ts:51`), 1…240 configurable; warning 2 minutes
before (`warningLeadMs`), renewal every 2 minutes only after input (`shouldRenew`), draft kept 24 h (`draftLifeMs`). All four
agree with OND-36 and OND-37.

**Fail-open / fail-closed matrix (traced through `rowLocks.ts` → `rowPageGit.ts` → `useRowLocks.ts`):**

| Situation | Default behaviour | Where | Verdict |
| --- | --- | --- | --- |
| No lock file | create the lock, edit allowed | `lockDecision` `rowLocks.ts:42` | correct (OND-35) |
| Own lock (other window) | take over | `rowLocks.ts:43` | correct |
| Someone else's lock, not expired | `held` → Edit blocked, holder named | `rowLocks.ts:44`, `rowPageGit.ts:154` | **fail closed, correct** |
| Lock **expired** | take over with a version-checked update | `rowLocks.ts:43`, `rowPageGit.ts:155` | correct (OND-35) |
| Lock file **unreadable** (bad JSON, no `at`/`expires`/`by`, future schema) | `parseLock` → `null` → `lockDecision(null,…)` → **`create`** → the file is overwritten, edit allowed, holder's next renew fails | `rowLocks.ts:23-30`, `rowLocks.ts:42`, `rowPageGit.ts:152-155` | **FAIL OPEN** → DEF-S07-02 |
| Lock **listing** fails (network, GitHub error) | `locks` stays `{}` → no ✎ badge, Edit looks free; but `take()` is server-checked and refuses | `useRowLocks.ts:36-40`, `:55`; notice at `OnDemandPage.tsx:322` | display fails open, **write fails closed** — acceptable, notice shown |
| No work email | Edit disabled with a reason | `OnDemandPage.tsx:150` | correct, but the fallback identity is a **display name** → DEF-S07-03 |

**Clock source / time zone.** Expiry is stored as an ISO instant (UTC), so there is no local-time-zone dependence; but both
the writer and the reader use the **unverified client clock**: `Date.now()` at `src/useGitStorage.ts:869/874` into
`newLock`/`renewLock`, and `Date.now()` at `src/pages/OnDemandPage.tsx:147/501` into `heldBy`/`isExpired`. Nothing caps or
sanity-checks `expires` on read. Consequences: DEF-S07-01 (a fast clock steals a live lock) and DEF-S07-05 (a far-future
`expires` blocks a row indefinitely).

## 3. Defaults register of the slice

`location | what it sets | default value | documented value | verdict`

### Row locks and drafts
| Location | What it sets | Default value | Documented value | Verdict |
| --- | --- | --- | --- | --- |
| `useRowLocks.ts:28` | whether locking runs at all | only `storage==='rows'` + connected + not sample → **off for a new page** | OND-31/OND-35, LIM-24 | matches |
| `rowLocks.ts:51` | inactivity timeout | `defaultTimeoutMinutes = 15` | OND-36 "15 minutes unless changed" | matches |
| `rowLocks.ts:51` | timeout range | 1…240 whole minutes | OND-36 "whole minutes, 1 to 240" | matches |
| `rowLocks.ts:52` | heartbeat interval | 2 min, only after input (`shouldRenew`) | OND-36 "every 2 minutes, only when there was input" | matches |
| `rowLocks.ts:54` | warning lead | min(2 min, timeout/2) | OND-36 | matches |
| `rowLocks.ts:68,74,79` | unset / unreadable / out-of-range `row-locks.json` | silently 15 minutes, no message | OND-36 silent on this | matches intent; silent (DEF-S07-08) |
| `rowLocks.ts:23-30` | an unreadable lock file | **"no lock"** → edit allowed, file overwritten | OND-35 names only "someone else's, not expired" / expired | **mismatch, fail open** (DEF-S07-02) |
| `rowLocks.ts:32` | expiry test | `Date.parse(expires) <= now`, client clock, no cap | OND-36 (no clock source named) | weak (DEF-S07-01, DEF-S07-05) |
| `rowLocks.ts:11,12` | where locks live | branch `locks`, folder `locks/` as fallback | OND-35, LIM-27 | matches |
| `rowLocks.ts:90` | draft life | 24 h, pruned when read | OND-37 "one day" | matches |
| `rowLocks.ts:89` | draft store | `localStorage`, key `demand-planning-row-drafts-v1`, per repo+page+row+person, no token | OND-37, LIM-28 | matches |
| `useRowLocks.ts:24` | session id | one random 10-char id per module load | not documented | acceptable |
| `useRowLocks.ts:51` | lock identity `by` | the `me` string — work email **else display name** (`App.tsx:970`) | OND-35 "Edit needs the viewer's work email" | **mismatch** (DEF-S07-03) |
| `useRowLocks.ts:43` | pruning drafts | on every open of a row-lock page | OND-37 | matches |
| `useRowLocks.ts:71` | release on leave | `pagehide`, keepalive, errors swallowed | OND-36 "best effort" | matches |
| `rowPageGit.ts:144-158` | takeover attempts | 2 retries, then `held` | not documented | acceptable |
| `PagesMenuPage.tsx:45` | who may change the timeout | Admin (`storage.shared`) or Tool Owner; read-only before roles load | OND-36 | matches (fail closed) |

### New page / page type / layout
| Location | What it sets | Default value | Documented value | Verdict |
| --- | --- | --- | --- | --- |
| `pageType.ts:26` | Add page type ticks | `own: true` (Table, Build your own) | PGB-22 "By default Table (Build your own) is ticked" | matches |
| `pageType.ts:114` | table source when the file has none | `'own'` | PGB-23 "absent → the team's own rows" | matches |
| `pageType.ts:87-105` | an unknown / invalid `source` | kept as `invalid`, page read-only with the reason | PGB-27/SM-375 | matches (safe) |
| `pageType.ts:39,147` | Edit page ticks | the page's own kind/source, family and source locked | PGB-26, DSH-01 | matches |
| `usePageTypeChoice.tsx:21` | `kind` while the ticks are not a type | `'table'` (button disabled by `result`) | not documented | acceptable |
| `PageDialogs.tsx:74-79` | new page name / description / icon / co-owners | `''`, `''`, `defaultIcon`, **no co-owners** | PGB-05 | matches (narrowest) |
| `PageDialogs.tsx:77` | new page menu group | the preset, else the first group that accepts pages, else ＋New group for a Tool Owner | PGB-05 | matches |
| `PageDialogs.tsx` (Add) | new page visibility | **shown in the menu** (no Hidden box on Add) | PGB-19 (hiding is an action, not a default) | matches; shared-by-design, no personal scope exists |
| `PageDialogs.tsx:146` | Edit page "Hidden" box | the page's stored `hidden`, default off | PGB-19 | matches |
| `PageDialogs.tsx:184` | new group "Accepts added pages" | **on** (`group?.acceptsPages ?? true`) | PGB-06 names no default | not documented (register only) |
| `PageTabs.tsx:53` | a tab's page | created **hidden**, host's group, host's co-owners, `tabOf` set | PGB-34 | matches (safe) |
| `pageTabs.ts:14` | tabs per page / name length | 8 tabs, 40 characters | PGB-37 | matches |
| `pageTabs.ts:97-101` | name of the generated insights tab | "Insights", else "Insights 2…" | PGB-36 | matches |
| `pageTabs.ts:21-31` | unreadable `tabs` entries | dropped silently; duplicates and self dropped; capped at 8 | PGB-37 | matches |
| `pageTabs.ts:34` | `tabOf` not valid | `''` (no host) | PGB-38 | matches |
| `pageLayout.ts:5` | page margins and border | 10 / 20 / 10 / 20 px, border **on** | NAV-50 "default 10 / 20 / 10 / 20 px" | matches |
| `pageLayout.ts:6` | margin range | 0…64, rounded, invalid → the default side value | NAV-50 "0 to 64 px" | matches |
| `pageLayout.ts:18` | border from a stored value | `raw.border !== false` → anything but `false` is "on" | NAV-50 | lenient coercion (DEF-S07-09) |
| `pageFiles.ts:19,43` | page file name | ≤60 chars / 120 bytes, empty → `"Page"` | OND-120 | matches |
| `pageFiles.ts:92-109` | which copy of a page is read | folder wins over file, then newest commit, then the named form, then the stem | OND-123 | matches |
| `rowFiles.ts:38`, `pageFilesGit.ts:167-168`, `rowPageGit.ts:55,114` | an unreadable `counter.json` | **`?? 1`** | OND-33 "the counter only goes up" | weak (DEF-S07-04) |
| `rowPageGit.ts:51,63` | retries | 6 counter tries, 5 key tries, then an error with "nothing was saved" | OND-33 | matches |
| `pageFilesGit.ts:61` | page-file save tries | `maxSaveTries`, then a kept change with Retry | GIT-17, GIT-27 | matches |
| `pageNames.ts:10-23` | name clash check | NFKC, case/space/zero-width-insensitive; empty name → no clash reported | PGB-15, PGB-16 | matches |

### Tabs (first tab)
| Location | What it sets | Default value | Documented value | Verdict |
| --- | --- | --- | --- | --- |
| `SectionTabs.tsx:11-13` | first section | remembered section (localStorage, `remember` default **true**), unknown → `sections[0]` (`pickSection`) | UI-STANDARDS §12 "first tab … last choice remembered per page" | matches |
| `ResultTabs.tsx:13-18` | first tab | remembered in **sessionStorage**, unknown → `keys[0]`, `mainKey='main'`, `mainLabel='Releases'` | §7 "the choice is remembered per page" | **memory is per browser tab, not per page across visits** (DEF-S07-07) |
| `usePageTabs.tsx:18-20,32` | first tab of a page's own tabs | `localStorage` per page id, fallback `@main` (the page itself) | PGB-33, §12 | correct default, but not re-read when the page file arrives later (DEF-S07-07) |
| `EditorTabs.tsx:11,23` | first tab | **none** — the caller's `current`; no fallback when `current` matches no tab | §12 "first tab defined" | gap (DEF-S07-10) |

### Page speed, page settings, QE source, unsaved edits
| Location | What it sets | Default value | Documented value | Verdict |
| --- | --- | --- | --- | --- |
| `pageSpeed.ts:132-153` | is measurement on? | **on for every page opened, no switch, no opt-out** | SPD-34/SPD-35, accepted in LIM-425 | matches the documents; local-only, IDs/times only (DEF-S07-11) |
| `pageSpeed.ts:21,22` | kept measurements / page keys | 5 per page, 200 page keys (oldest opened dropped) | SPD-35 | matches |
| `pageSpeed.ts:55-68` | unreadable record | ignored part by part, empty store on bad JSON | SPD-35 | matches |
| `pageSpeed.ts:104,110` | median / longest freeze with no data | `0` / `null` | SPD-36, LIM-429 | matches |
| `pageSpeed.ts:137,152` | hidden window or a tour | the draw is not recorded | SPD-34, TOUR-09 | matches |
| **there is no slow/fast threshold in the slice** | classification of a page as slow | **none** (`medianMs` only) | SPD-07/SPD-36 "shown only, no class for pages" | matches — the brief's "slow threshold" does not exist by design |
| `pageSettings.ts:66` | rights that change an unlisted Admin section | `[]` → nobody | SET-53 | matches (fail closed) |
| `pageSettings.ts:160` | fixed Release-counts stream | `null` for a stream without counts → the editor shows nothing | SET-51 | matches (never another stream's counts) |
| `pageSettings.ts:182-186` | item ⚙ for an unknown key / inherited key | `null` (no ⚙); `Object.hasOwn` guard | SET-48…SET-53 | matches |
| `pageSettings.ts:213` | settings list of an unknown page | `null` → no page ⚙ | SET-52 | matches |
| `usePageSettingsGear.ts:6` | ⚙ without a provider | `{ page: null, item: () => null }` | SET-46 | matches (fail closed) |
| `useQeSource.ts:9` | QE pages without a provider | none | DPF-02 | matches |
| `qePage.ts:9-20` | default QE page | the page named **"Resource Mapping"**, columns still empty (`defaulted: true`) | EPS-09 "preselected and marked as the default" | matches |
| `qePage.ts:32-38` | unmapped source | `problem:'not-set'` / `'missing'`; hidden rows and empty pairs dropped | DPF-02 "the column is empty and its tooltip says what to set" | matches (no guessing) |
| `qePage.ts:14` | two pages named "Resource Mapping" | the first in array order | not documented | ambiguous (DEF-S07-12) |
| `qePage.ts:43` | old `qeColumns` setup | never guessed onto a page; a hint instead | EPS-09 | matches |
| `QePick.tsx:7` | QE of a release | `"Choose the QE…"` when nothing is mapped (nothing pre-picked) | DPF-06 | matches |
| `QePick.tsx:21` | Release Classification | `"— the Epic's default —"` (empty), detected value only as a hint | DPF-08/DPF-11 | matches |
| `pageEdits.ts:18-25` | leaving a page with edits | **warning by default**: any mounted editor registers its label and `PageGitNotice` asks before loading | GIT-18 | matches — but it guards *Load the newer data* only, not navigation (DEF-S07-13) |
| `PageGitNotice.tsx:16` | notice with no newer file | nothing shown; "Load" asks only when `unsaved.length` | GIT-18 | matches |
| `GapsPanel.tsx:12-14` | gap lists | `details open`, first 60 entries per list | not documented | acceptable |
| `PageTabs.tsx:40` | Git state used to decide tab ownership | **hard-coded `{connected:true, readOnly:false, isSample:false}`** | not documented | weak (DEF-S07-14) |

## 4. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DEF-S07-01 | Weak Design | Medium | `src/rowLocks.ts:32-34,36`; clock source `src/useGitStorage.ts:869,874`; `src/pages/OnDemandPage.tsx:147,501` | Lock expiry is decided entirely by each client's **unverified local clock**, with no skew tolerance and no server time. A browser whose clock runs ahead of the holder's by more than the timeout sees a live lock as expired and **takes it over** — the takeover is only version-checked, not time-checked, so it succeeds. The holder then loses the lock at their next renewal and both edits merge field by field. | `export const isExpired = (lock, now) => Date.parse(lock.expires) <= now`; `acquireLock(… Date.now(), timeoutMs)` (useGitStorage.ts:869); `lockDecision`: `if (existing.by… === me… \|\| isExpired(existing, now)) return 'takeover'` (rowLocks.ts:43). Sequence: A (correct clock) clicks Edit at 10:00, lock `expires` 10:15; B's clock reads 10:20 → B's Edit returns `takeover`, GitHub accepts the update of B's read sha; A keeps typing until its next renewal fails. | Derive `now` for the expiry test from a single trusted source (the commit date GitHub returns, or the lock's `at` plus the timeout compared against a clock offset measured once against the server's `Date` header), and refuse a takeover while the lock's `at` is in the taker's future. Say "the lock looks expired by your clock" rather than silently stealing. | High |
| DEF-S07-02 | Bug | Medium | `src/rowLocks.ts:21-30,41-45`; `src/rowPageGit.ts:150-158` | An **unreadable lock file defaults to "no lock"**: bad JSON, a missing `at`/`expires`/`by`, or a shape written by a future app version all parse as `null`, and `lockDecision(null, …)` returns `create`, so the next Edit **overwrites a live lock** and two people edit the same row at once. OND-35 defines only two refusals (someone else's unexpired lock; expired → takeover) and says nothing about an unreadable file, so the behaviour is also a document mismatch. The source comment states the intent, which does not make it safe. | `return at && expires && by ? {…} : null` (rowLocks.ts:28); `if (!existing) return 'create'` (rowLocks.ts:42); in `takeLock` the create conflicts, then `const decision = read.text == null ? 'create' : lockDecision(existing, who.by, now)` with `existing === null` → `'create'` → `writeTextFile(target, …, read.sha, …)` succeeds (rowPageGit.ts:152-155). Trigger: any `locks/<page>/<row>.json` this build cannot parse (a lock written by a newer version with a renamed field) while its holder is editing. | Treat an unparseable lock file as **held** for one timeout from its blob's commit date (fail closed), show "a lock file of this row cannot be read — it is treated as held until {time}", and let only the Tool Owner / page co-owners clear it with the existing Release lock. | High |
| DEF-S07-03 | Bug | Medium | `src/useRowLocks.ts:51`; identity built at `src/App.tsx:970`; gate at `src/pages/OnDemandPage.tsx:150` | The lock's identity defaults to **the person's display name when they have no work email**, although OND-35 requires the work email ("Edit needs the viewer's work email (it names the editor)"). `me` is `creatorEmail || my.self.me.name`, and the Edit gate only checks `!me`, so a nameless-email user edits with a name as `by`. Lock ownership is then compared by that name (`lockDecision`, `heldBy`), so two people with the same display name share each other's locks (each sees the other's lock as "its own" and takes it over), and the drawer's "Being edited by {email}" shows a name. | `const who = { by: me, name: me, session }` (useRowLocks.ts:51); `me={azure.isSample ? '' : azure.creatorEmail.trim().toLowerCase() \|\| my.self.me.name?.trim() \|\| ''}` (App.tsx:970); `const meReason = rowFiles && !me ? 'Set your work email …' : ''` (OnDemandPage.tsx:150); `existing.by.toLowerCase() === me.toLowerCase() → 'takeover'` (rowLocks.ts:43). Trigger: two people whose work email is unset and whose Azure DevOps display name is identical open the same row. | Require the work email for `by` on a row-file page (make `meReason` test the email, not `me`), or keep the name only as `name` and never as `by`. | High |
| DEF-S07-04 | Weak Design | Low | `src/pageFilesGit.ts:166-169`; same `?? 1` at `src/rowPageGit.ts:55,114`; `src/rowFiles.ts:36-39` | An unreadable or missing `counter.json` defaults to **1**. In `bringStrays` both counters are read with `?? 1`, so if the destination counter cannot be parsed the commit **writes the counter back to 1**, i.e. the shared next-ID counter goes down — against OND-33 ("the counter only goes up and is never below the page's highest ID + 1"). Today no ID is duplicated because every caller also passes `atLeast` from the rows it holds (`useGitStorage.ts:767`, `rowPageGit.ts:115`), so the damage is latent rather than visible. | `const mine = parseCounter(…) ?? 1`, `const theirs = parseCounter(…) ?? 1`, `files[…counter.json] = serializeCounter(Math.max(mine, theirs))` (pageFilesGit.ts:167-169); `parseCounter` returns `null` for anything not an integer in 1…maxSeq+1 (rowFiles.ts:38). | When a counter cannot be parsed, keep the other side's value or fail the commit with the reason; never default a shared monotonic counter to its lowest value. | High |
| DEF-S07-05 | Weak Design | Low | `src/rowLocks.ts:23-34` | Nothing caps `expires` when a lock is **read**: the 1…240-minute cap exists only for the setting (`parseLockSettings`) and for locks this app writes. A lock whose `expires` lies far in the future — written by a client with a badly wrong clock (the same root cause as DEF-S07-01) or edited by hand in Git — never expires, so the row is blocked for everyone until a Tool Owner or co-owner uses Release lock. | `parseLock` validates only that `expires` is an ISO date (`iso()` at `rowLocks.ts:19`); `isExpired` compares it as is; no `maxTimeoutMinutes` check on read. | Clamp a read lock to `at + maxTimeoutMinutes` (and treat `expires` before `at` as expired at `at`), and say in the drawer when a lock's own expiry was capped. | High |
| DEF-S07-06 | Open Item | Low | `src/useRowLocks.ts:28`; `src/pages/PagesMenuPage.tsx:107,150-156` | **Locking is off by default**: it exists only on pages a Tool Owner has converted to row files, and the Row locks panel's text ("On a table page converted to row files, Edit takes the row's lock") is the only place that says so. On every page that is still one file the drawer offers Edit with no indication that someone else may be editing the same row and that the later save wins (LIM-24). Re-checked LIM-24: still accurate and accepted by the product owner; the gap is the silence in the UI, not the merge rule. | `const active = Boolean(page?.storage === 'rows' && git.connected && !git.isSample)`; no lock UI path exists for `storage !== 'rows'` (`OnDemandPage.tsx:147` guards on `locking.active`). | Say in the row drawer of a one-file page that the row is not locked and the later save wins, so the default is visible on the page (UI-STANDARDS §12 last bullet). | High |
| DEF-S07-07 | Improvement | Low | `src/usePageTabs.tsx:20,32`; `src/components/ResultTabs.tsx:9-18`; `src/components/SectionTabs.tsx:12` | Three tab components choose the first tab three different ways: `SectionTabs` remembers in **localStorage** through `settingsTabs` (`remember` default **true**), `ResultTabs` in **sessionStorage** (forgotten when the browser tab closes, so "remembered per page" of §7 does not hold across visits), and `usePageTabs` in its own localStorage key, then passes `remember={false}` into `SectionTabs`. In `usePageTabs` the remembered tab is read **once, in the initial state**, so when the page's file has not arrived yet at mount (`page` undefined on a cold start) the page opens on `@main` and the remembered tab is dropped for that visit. | `const [chosen, setChosen] = useState(() => page ? readChosen(page.id) : mainKey)` (usePageTabs.tsx:32) with no effect that re-reads once `page` arrives; `function remembered(id){ … sessionStorage.getItem(storageKey) … }` (ResultTabs.tsx:11); `useState(() => remember ? rememberedSection(page) : undefined)` (SectionTabs.tsx:12). | One remembering helper for all three (one storage, one fallback rule), and read the remembered key in an effect keyed on the page id so a late-loading page still opens on its remembered tab. | Medium |
| DEF-S07-08 | Improvement | Low | `src/rowLocks.ts:73-80` | An invalid shared `row-locks.json` (bad JSON, `timeoutMinutes: 0`, `600`, `"15"`) **silently** becomes 15 minutes. The Row locks panel then shows "15 minutes" as if that were the saved value, so an Admin who typed a wrong value in Git sees no sign of it. | `return { timeoutMinutes: typeof n === 'number' && Number.isInteger(n) && n >= minTimeoutMinutes && n <= maxTimeoutMinutes ? n : defaultTimeoutMinutes }`; `catch { return defaultLockSettings() }`. The panel reads `store.lockSettings.timeoutMinutes` (`PagesMenuPage.tsx:154`). | Keep the fallback but report it: a warning on the Row locks panel naming the file and the value that was ignored. | High |
| DEF-S07-09 | Improvement | Low | `src/pageLayout.ts:18` | The page border defaults to on through `layout.border = raw.border !== false`, so any stored value that is not literally `false` — `0`, `"off"`, `null`, `"false"` — reads as **on**. A stored record written by another build or edited by hand can therefore show a border the person switched off. | `layout.border = raw.border !== false` inside `normalizePageLayout`. | `layout.border = typeof raw.border === 'boolean' ? raw.border : defaultPageLayout.border`. | High |
| DEF-S07-10 | Improvement | Low | `src/components/EditorTabs.tsx:11,23` | `EditorTabs` has **no default first tab and no fallback**: it renders `tabIndex={active ? 0 : -1}` from the caller's `current`, so if `current` matches no tab key every button is removed from the Tab order and no tab is highlighted — the tablist becomes unreachable by keyboard. UI-STANDARDS §12 asks for a defined first tab; the other two tab components fall back to the first key, this one does not. | `const active = tab.key === current` … `tabIndex={active ? 0 : -1}`; no `tabs.some(t => t.key === current)` fallback. Whether a caller can produce an unmatched `current` is **not verified**. | Fall back to `tabs[0].key` as `SectionTabs`/`ResultTabs` do (`pickSection`, `firstKnown`). | Medium |
| DEF-S07-11 | Future Item | Low | `src/pageSpeed.ts:132-153,20-22` | Page-draw measurement is **on by default with no opt-out and no delete button**, while the comparable "My page usage" (NAV-45) is opt-in. The record holds page keys, times and numbers only and never leaves the computer, but an On-Demand page's key repeats its name, so anyone sharing the browser profile can read which pages were opened. Re-checked LIM-425: accurate and accepted ("an opt-in was not asked for") — recorded here as a default worth revisiting, not as a defect. | `pageDrawTracker` records on every `begin`/`painted` with no setting consulted; `keptPageMeasurements = 5`, `maxPageKeys = 200`. | Offer the same opt-in (or at least a "Delete the measurements" button) as My page usage, so the two local records follow one rule. | High |
| DEF-S07-12 | Improvement | Low | `src/qePage.ts:14` | The default QE page is found with `find` on the normalised name, so with **two pages named "Resource Mapping"** (PGB-17 allows duplicates and `duplicatePageNames` exists for exactly that) the default is whichever comes first in the array — an arbitrary page silently becomes the QE source offered to the setup. | `export const resourceMappingPage = (pages) => pages.find((entry) => normalName(entry.name) === normalName(defaultQePageName))`; duplicates are a documented state (`pageNames.ts:27-31`, PGB-17). | When more than one page matches, offer none and say so ("two pages are named "Resource Mapping": choose one"). | High |
| DEF-S07-13 | Improvement | Low | `src/pageEdits.ts:6-25`; `src/components/PageGitNotice.tsx:24` | The unsaved-edit register is only consulted by **Load the newer data**. Leaving the page (menu click, another page) consults nothing here, so by default an open row edit, a columns pop-up or a kept change is dropped without a question — the register's own words ("what would be lost") promise more than the only caller delivers. | `unsavedEdits()` has one consumer in the slice: `onClick={() => { if (unsaved.length) setAsking(true); else void load() }}`. No navigation guard reads `useUnsavedEdits`. | Either read `useUnsavedEdits()` in the app's page switch and ask, or narrow the comment to what the register actually guards. | Medium |
| DEF-S07-14 | Weak Design | Low | `src/components/PageTabs.tsx:40-41` | Tab ownership is decided against a **hard-coded Git state** `{ connected: true, readOnly: false, isSample: false }`, so `ownedMenu` grants the host's co-ownership inside the tab even with a read-only token, no connection or synthetic sample loaded. No wrong write follows today — every action path re-checks the real `env.git` through `gitReasonOf` — so the default is safe only by a second check elsewhere. | `const owns = !tabsReason(env.viewer, layout, { connected: true, readOnly: false, isSample: false }, host)`; `const menu = owns ? ownedMenu(env.menu, tab.id, …) : env.menu`. | Pass `env.git` and add the ownership-only question as an argument of `tabsReason` (e.g. `tabsReason(…, { ignoreGit: true })`), so no component invents a Git state. | High |

### Re-checked entries of KNOWN-ISSUES / CODE-REVIEW-BACKLOG touching this slice
- **LIM-24** (one-file pages: later save wins; row files narrowed by locks) — still accurate; see DEF-S07-06.
- **LIM-27** (locks branch, fallback folder, refresh only on open / drawer / 5-minute check, crash holds the lock until expiry) — matches `useRowLocks.ts:41`, `useGitStorage.ts:855-865`; still open and accurate.
- **LIM-28** (drafts in one browser, one day) — matches `rowLocks.ts:89-112`; accurate.
- **LIM-116** (locks keyed by page id only, through renames) — matches `rowLocks.ts:14-18` and `OND-131`; accurate.
- **LIM-252** (an older build turns a Table (Query) page into a Build your own page) — the guard in this build is `parsePageSource`/`pageSourceOut` keeping an unknown source as `invalid` and read-only (`pageType.ts:87-113`); the limitation concerns other builds and remains.
- **LIM-424 / LIM-425 / LIM-429** (page-speed scope, no opt-in, median of 1…5) — all match the code; LIM-425 recorded as DEF-S07-11.
- **CR-PB-07** (defaults using client-local time) — about **month** locks, outside this slice; the same root cause is unfixed for **row** locks (DEF-S07-01, DEF-S07-05), where no requirement names a clock source at all.

## 5. Not covered
- Whether any caller of `EditorTabs` can pass a `current` that matches no tab (DEF-S07-10): the chart editor is outside the slice — **not verified**.
- Whether a GitHub blob can ever be read back half-written (one more way into DEF-S07-02): not tested; the finding does not depend on it (a future-version lock shape is enough).
- The desktop app's own copy of these defaults: no desktop file is in this slice, so "the same in web and desktop" could be checked only for the shared `src/` code, which both use.
- Running `pnpm test` / `npx tsc -b`: not needed — every finding is static and traced in the code.

## 6. Counts
By severity: **Medium 3** (DEF-S07-01, -02, -03), **Low 11** (DEF-S07-04 … -14). Critical 0, High 0.
By category: Bug 2, Weak Design 4, Improvement 6, Open Item 1, Future Item 1.
