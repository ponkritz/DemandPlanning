# S04 — Git storage: hook, queue, trees, watch, snapshots — Design Defaults review

Reviewer role: **Design Defaults** (`docs/reviews/README.md`). Read-only; nothing in `/home/user/Test` was changed.

## 1. Files read

| File | Coverage |
|---|---|
| `/home/user/Test/src/useGitStorage.ts` | read in full (1–1298, in three parts) |
| `/home/user/Test/src/gitStorage.ts` | read in full (1–373) |
| `/home/user/Test/src/gitTrees.ts` | read in full (1–121) |
| `/home/user/Test/src/gitSaveQueue.ts` | read in full (1–249) |
| `/home/user/Test/src/gitWatch.ts` | read in full (1–153) |
| `/home/user/Test/src/gitSnapshots.ts` | read in full (1–64) |
| `/home/user/Test/src/cloudSnapshots.ts` | read in full (1–56) |
| `/home/user/Test/src/components/GitStorage.tsx` | read in full (1–60) |
| `/home/user/Test/src/components/OlderCopies.tsx` | read in full (1–54) |
| `/home/user/Test/src/components/RetiredFiles.tsx` | read in full (1–77) |
| `/home/user/Test/src/retiredData.ts` | read in full (1–33) |
| `/home/user/Test/src/pages/SnapshotsPage.tsx` | read in full (1–87) |
| `/home/user/Test/src/settingSaves.ts` | read in full (1–108) |
| `/home/user/Test/src/accessSave.ts` | read in full (1–27) |
| `/home/user/Test/src/versionHistory.ts` | read in full (1–90) |
| `/home/user/Test/src/components/VersionHistory.tsx` | read in full (1–34) |

Documents compared: `docs/REQUIREMENTS-SPECIFICATION.md` (GIT-01…GIT-47, SNP-04…09, HIS-04, KPT-03, CON-25, CON-88, CON-99, CON-109…123, OND-31…35, OND-135, DOC-15), `README.md` (§ Git storage, § snapshots), `docs/CONFIGURATION-MANAGEMENT.md`, `docs/SECURITY-ASSESSMENT.md`, `docs/DFMEA.md`, `docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`.

## 2. Defaults register of the slice

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| `gitStorage.ts:30` | planning data file | `planning-data.json` | GIT-13, README:465 | matches |
| `gitStorage.ts:32` | prefilled repository | `philips-internal/InD_DemandPlanningStorage`, branch `main`, path `planning-data.json` | GIT-13, CONFIGURATION-MANAGEMENT:17, README:460 | matches |
| `gitStorage.ts:35` | repositories moved away from | `ponkritz/DemandPlanningStorage` | GIT-24 | matches |
| `gitStorage.ts:48` | empty branch / empty path fallback | `main` / `planning-data.json` | GIT-13 (prefill); fallback itself undocumented | acceptable, same as prefill |
| `gitStorage.ts:42-43` | storage keys | `demand-planning-git-storage-v1`, `demand-planning-git-token-v1` | GIT-02 | matches |
| `gitStorage.ts:119` | GitHub request time limit | 120 000 ms (2 min) | GIT-46 "2 minutes" | matches |
| `gitStorage.ts:164` | repo-unreadable probe re-ask | 60 000 ms | GIT-25 "after a minute" | matches |
| `gitStorage.ts:223` | `fileCommits` page size | `count = 30`, clamped 1…100 | CON-99 "last 30 versions" | matches |
| `gitStorage.ts:290,301,320,342` | commit message when the caller's is blank | `Update <path>` / `Delete <path>` + `[by …]` tag | GIT-22 (tag); fallback text undocumented | acceptable |
| `gitStorage.ts:265-267` | commit author tag | app user name + work email, empty until `setCommitSaver` | GIT-22 | matches (GitHub account is the commit author; LIM-37) |
| `gitStorage.ts:143-151` | writability probe | PUT `.demand-planning-write-check` with body `{}` at repo root | not documented | **DEF-S04-07** |
| `gitStorage.ts:368-372` | load over unsaved changes | ask first (`confirmReplace`) | GIT-16, KNOWN-ISSUES OI-11 | matches, OI-11 confirmed closed |
| `useGitStorage.ts:65` | initial status | `loading` with config+token, else `off` | GIT-12 | matches; first run with no repository reads/writes nothing |
| `useGitStorage.ts:99` | cross-window channel | `demand-planning-git-saves-v1`, last 20 versions per file (`:103`) | GIT-19 | limit undocumented → **DEF-S04-10** |
| `useGitStorage.ts:115-128` | merge base of a queued save | version read/written here when queued, `null` when never read | GIT-17, KB-80 | matches (KB-80 fix present) |
| `useGitStorage.ts:239-240` | open-app check interval / focus gap | `watchIntervalMs` 5 min, `watchFocusGapMs` 60 s (`gitWatch.ts:11,13`) | GIT-18, README:250, LIM-25 | matches |
| `useGitStorage.ts:206` | check skipped | hidden window, `loading`/`saving`, sample data | GIT-18 | matches |
| `useGitStorage.ts:213` | a folder listing that fails | swallowed, no message | not documented | **DEF-S04-09** |
| `useGitStorage.ts:221-224` | newer planning data | loaded at once unless dirty | GIT-18 | matches |
| `useGitStorage.ts:148` | read-only state | only when the write check answered `false` (unknown ⇒ writable) | SNP-04 "unless … a token that can write" | **DEF-S04-08** |
| `useGitStorage.ts:258,424,…` | sample data | every write refused | GIT-09 | matches |
| `useGitStorage.ts:447` | removed-connections history depth | `count = 30` | CON-99 | matches |
| `useGitStorage.ts:510-514` | clean-up removes view data | every `azure-data/*.json` | CON-88 | matches |
| `useGitStorage.ts:1133-1165` | on-prem fetch pushed to Git | on, automatic, every fetch (also unchanged data), My views never (`:1145`) | CON-25, SET-17 | matches; CR-PB-03 re-checked, guard present |
| `useGitStorage.ts:1160-1161` | conflict on an `azure-data` push | re-read sha and write again (no freshness check) | CON-25 "retry once after a conflicting commit" | **DEF-S04-03** |
| `useGitStorage.ts:1131,1156,1234` | unchanged-save skip | local digest cache in `localStorage`; Windchill skips the save, `azure-data` does not | CON-25 (azure-data), CON-28 | inconsistent → **DEF-S04-06** |
| `useGitStorage.ts:345-347` | own Other views saved at sync | automatic with a write token; failure swallowed | CON-120 | **DEF-S04-11** |
| `useGitStorage.ts:317-326` | Other views moved to unassigned | automatic with a write token, once | CON-121 | matches |
| `useGitStorage.ts:768` | row-number tries | 6 | OND-33 (number undocumented) | acceptable |
| `useGitStorage.ts:851-864` | row locks location | branch `locks`, folder `locks/` when refused | OND-35 | matches |
| `useGitStorage.ts:960-965` | snapshot save | needs config+token, not sample, write check ≠ false | SNP-04 | see DEF-S04-08 |
| `useGitStorage.ts:1296` | no autosave of planning data | Save to Git is explicit, no debounce anywhere in the slice | GIT-06, GIT-08; SNP-02 (900 ms autosave) is retired | matches — no autosave to shared storage before a repository is chosen |
| `gitSaveQueue.ts:14` | save retries | `maxSaveTries = 3` | GIT-17 "at most three times" | matches |
| `gitSaveQueue.ts:15` | save stamp | `new Date().toISOString()` to the second, UTC | GIT-17 `[saved <UTC time>]` | UTC — no local-date naming; clock skew unguarded → **DEF-S04-04** |
| `gitSaveQueue.ts:117` | transient pause | 1000–2000 ms, one extra try | GIT-27 "once, after 1–2 s" | matches |
| `gitSaveQueue.ts:167` | who wins a merged entry | later `[saved]` time; mine on a tie or an unreadable remote stamp | GIT-17 "the later time wins" | tie/unknown default undocumented → **DEF-S04-04** |
| `gitSaveQueue.ts:68,81,92,104` | merge fallback when the remote text has an unexpected shape | `return mineText` ⇒ the remote file is replaced | GIT-17 "a newer file is never written over", HIS-04 | **DEF-S04-01** |
| `gitSaveQueue.ts:72` | merged history rows | `< cutoff`, at most 20 000, silently | HIS-04 (both documented) | matches; no notice when the cap truncates (DEF-S04-01 note) |
| `gitSaveQueue.ts:96` | merged KPI sheets | at most 20 | KPT-03 "at most 20 sheets" | matches |
| `gitSaveQueue.ts:186` | binary template | a newer save in Git is kept, never merged | GIT-17, PCK-08 | matches |
| `gitTrees.ts:34` | blob batching | 100 per GraphQL call, 4 GraphQL / 8 REST in parallel | not documented | acceptable |
| `gitTrees.ts:83,88,91` | multi-file commit | `tries = 3`, mode `100644`, `force: false` | OND-32, GIT-43 ("branch moved without force") | matches |
| `gitTrees.ts:119` | new branch refused | 403/404/409/422 ⇒ folder fallback | OND-35 | matches |
| `gitWatch.ts:72` | own versions kept per file | 20 | not documented | **DEF-S04-10** |
| `gitWatch.ts:147` | file this build cannot map | notice on every page, loader `reload` | GIT-20 | matches, safe default |
| `gitWatch.ts:114,127` | locks / `qe-mapping.json` | never raise a notice | OND-35, GIT-28 | matches |
| `gitSnapshots.ts:12-16` | on-prem data folder / what goes through Git | `azure-data/<id>.json`; only on-prem, non-Time-Writing | CON-25, CON-34 | matches |
| `gitSnapshots.ts:29-31` | a malformed snapshot file | whole file refused | CON-25 (implied) | safe default |
| `gitSnapshots.ts:58` | applying a snapshot | only a strictly newer `fetchedAt` | CON-34 "replacing the data here only when newer" | matches |
| `cloudSnapshots.ts:8-9` | snapshot folder / size cap | `lte-snapshots`, 50 MB | SNP-06, SNP-07, README:731 | matches |
| `cloudSnapshots.ts:27-31` | snapshot name and stamp | `{month}-{type}-{uuid}.json`, `createdAt` ISO (UTC), format version 2 | SNP-05, SNP-06 | matches; UTC, so two users get the same name for the same moment |
| `cloudSnapshots.ts:45` | snapshot write | no sha sent ⇒ never replaces an existing file; read back and compared | SNP-06 | matches, safe |
| `cloudSnapshots.ts:20-22` | snapshot contents | explicit key list, My views excluded | SNP-05, SET-17 | matches |
| `cloudSnapshots.ts:55` | history order | newest month first, then name | SNP-08 | matches |
| `SnapshotsPage.tsx:46` | restore file cap | 200 MB | not documented | acceptable |
| `SnapshotsPage.tsx:76` | snapshot table sort | month, descending | SNP-08 | matches |
| `SnapshotsPage.tsx:72` | restore confirmation | tick box, unticked | STO-… / SNP (not stated) | safe default |
| `GitStorage.tsx:32` | connect form start values | `defaultGitRepository` merged with the saved config | GIT-13 | matches |
| `GitStorage.tsx:34` | "Remember token in this browser" | **ticked** | GIT-02 names the behaviour, not the default; unticking never clears a stored token | **DEF-S04-02** |
| `GitStorage.tsx:41` | token field | `type="password"`, `autoComplete="off"` | STO-09 / GIT-02 | safe |
| `retiredData.ts:7` | retired shared files | `qe-mapping.json` only | GIT-28 | matches |
| `retiredData.ts:13` | downloaded copy name | `<file>-copy-<UTC date>.json` | GIT-28 | matches (UTC) |
| `retiredData.ts:21-28` | when Delete is offered | connected, not View as, not sample, not read-only, Tool Owner, copy downloaded | GIT-28 | matches, narrow and safe |
| `OlderCopies.tsx:15-16` | who may delete an older copy | Tool Owner only, blocked while a save is queued | OND-135 | matches |
| `accessSave.ts:24-27` | stream-mapping guard | `false` until a policy is loaded (fail closed) | CON-133 | matches, safe |
| `settingSaves.ts:14-24` | capacity parts and field ranges | fixed list; `hoursPerDay` min 0.25 step 0.25; `absenceEpicId` min 1; bands 1…100 | SET-47, CAP-82…85 | matches (values themselves default in `capacity.ts`: `hoursPerDay` 8, `absenceEpicId` 37778, bands 100/80, NPRA 20, deductions 0/0/0, `actualsNotUpdatedBelow`/`planningNotCompletedBelow` 50 — the 50 matches the field hint) |
| `settingSaves.ts:42` | upper bound when a field has no `max` | 1 000 000 | not documented | **DEF-S04-13** |
| `VersionHistory.tsx:32` | rows drawn / sort | `limit = 300`, version descending | DOC-15 "every version … newest first" | **DEF-S04-05** |
| `versionHistory.ts:22` | old kind names | New→Added, Updated→Changed, Fixes→Fixed | DOC-15 | matches |

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S04-01 | Bug | Critical | `src/gitSaveQueue.ts:68`, `:81`, `:92`, `:104` with `:165-172` | The default of every merge function, when the **remote** text is not the shape it expects, is to return the local text — and `writeQueuedText` then commits that text over the version just read. Another person's whole shared file is replaced silently, with `merged: false`, so the UI says plainly "Saved to Git." (`outcomeText`, `:248`). This contradicts GIT-17/HIS-04 ("a newer file is never written over"). | `mergeHistoryText`: `if (!mine \|\| !theirs \|\| !Array.isArray(theirs.rows)) return mineText`; `mergeViewsDefaultsText`: `if (!mine \|\| !theirs) return mineText`; `mergeKpiTrackerText`: `… !Array.isArray(theirs.sheets)) return mineText`; `mergeViewsBackupText`: `… !Array.isArray(theirs.views)) return mineText`. In `writeQueuedText` the merged value is used as `next` and written with `latest.sha`: `const written = await writeTextFile(target, token, next, latest.sha, …)`. Sequence: A has `history-hours.json` open; B (or a newer/older app build, a hand edit in GitHub, a partially written file) leaves the file as valid JSON without a `rows` array; A saves → `theirs` is rejected, A's text is written over B's file as a normal, successful save. | Never fall back to the local text when the remote text exists and cannot be merged: refuse the save (`GitQueueError`, change kept with Retry) or write to a side file, and tell the user which file in Git could not be read. | Medium (code path traced and certain; the trigger needs a remote file whose shape the merge rejects — a live example was not reproduced) |
| DEF-S04-02 | Bug | High | `src/components/GitStorage.tsx:34` with `src/useGitStorage.ts:251` and `src/gitStorage.ts:59-61` | "Remember token in this browser" starts **ticked**, and unticking it does not remove a token already in `localStorage`: `connect` only ever adds. A user who unticks the box to keep the token for the session alone still leaves the earlier token stored, and the next start silently connects with that old token (`useState(() => loadGitToken())`, `:64`), not with nothing. On a shared or handed-over computer the previous person's GitHub token keeps being used. | `const [remember, setRemember] = useState(true)`; `try { saveGitConfig(target); if (remember) saveGitToken(key) }` — no `removeItem` on the token key; `forgetGitStorage` is called only by Disconnect. GIT-02: "shall keep the GitHub token in localStorage … **only** when 'Remember token in this browser' is ticked, and otherwise in memory for the session." | Clear the stored token when the box is unticked (`localStorage.removeItem(tokenKey)`), and decide the default deliberately — unticked is the safer default for a credential; state the default in GIT-02 / the setup document. | High |
| DEF-S04-03 | Weak Design | Medium | `src/useGitStorage.ts:1160-1161` | The default conflict resolution for an on-prem view's data file is "write mine anyway": on `GitConflictError` the sha is read again and the same text written, with no comparison of fetch times. A desktop app with older data (a slow or paused machine) therefore replaces a newer fetch for everyone, although the reader side deliberately applies only newer data (`gitSnapshots.ts:58`). | `try { await writeTextFile(target, token, text, await fileSha(target, token), message) } catch (error) { if (!(error instanceof GitConflictError)) throw error; await writeTextFile(target, token, text, await fileSha(target, token), message) }` | Before the retry (and before the first write) compare `source.fetchedAt` with the `fetchedAt` in the file in Git and keep the newer one, as `applySnapshots` does; say "not replaced: a newer fetch is in Git". | High (code), Medium (that an older fetch in practice reaches the retry) |
| DEF-S04-04 | Weak Design | Medium | `src/gitSaveQueue.ts:15`, `:167` | Who wins an entry both people changed is decided by the **saving computer's own clock** (`saveStamp` = `new Date()`), and two fallbacks default to "mine wins": a tie (`change.at >= theirs`) and an unreadable remote stamp (`!theirs`). A machine whose clock runs ahead always wins, one behind always loses its edit to that entry — silently, reported as "Saved to Git — merged with a change by someone else." | `export const saveStamp = (date: Date = new Date()) => …`; `next = change.merge(change.base, change.text, latest.text, !theirs \|\| change.at >= theirs)` | Prefer the commit date GitHub gives (server time) over the client stamp when both exist, or at least record the local clock offset; document the tie and unknown-stamp rule in GIT-17, and name in the merged notice which side won the entries that clashed. | High (clock dependence), Medium (how often clocks skew here) |
| DEF-S04-05 | Bug | Medium | `src/components/VersionHistory.tsx:32` with `:26` | The default row limit is 300 while this build's release notes hold 388 releases, so the panel that says "Every version of this build's app, newest first" shows, by default, only the newest 300; the 88 oldest (including the "Before vX" entry) are not in the table until the reader filters or exports. DOC-15 also says "every version". | `<DataTable … limit={300} …>`; `info="Every version of this build's app, newest first…"`; `grep -c "^## v" docs/RELEASE-NOTES.md` → 388. `DataTable` shows "Showing the first 300 of 388 rows" (`DataTable.tsx:371`) but does not offer more. | Either drop the limit for this table (it is one row per release, static text) or raise it well above the release count and say in the panel that older versions are in Release notes / Export. | High |
| DEF-S04-06 | Weak Design | Medium | `src/useGitStorage.ts:1131`, `:1234` vs `:1156-1163` | The "unchanged, do not save" default is judged from a digest cache in this browser's `localStorage`, not from what is in Git, and it is applied to Windchill exports but not to `azure-data`: `pushWindchill` **skips the write** whenever the local digest matches, so if the file in Git was deleted or replaced by someone else (or the clean-up of CON-88 removed it) this computer never restores its data and tells the user "Unchanged since the last save to Git." | `if (digests[id] === digest) { note(id, 'info', 'Unchanged since the last save to Git.'); return }` — against `pushSnapshotNow`, which writes even when `unchanged` is true and only says so in the commit message. | Check the file's presence (or version) in Git before trusting the local digest, or make both paths behave the same way (always write, say "data unchanged" in the message). | High (code), Medium (frequency) |
| DEF-S04-07 | Weak Design | Low | `src/gitStorage.ts:143-151` with `src/useGitStorage.ts:139-147` | The default way to learn whether the token may write is to **send a PUT** to `.demand-planning-write-check` at the repository root, automatically at every start of every connected user, with no branch in the body and no `assertNotViewingAs()` guard — so the app issues a write request to shared storage while View as is on, and against the default branch rather than the configured one. Nothing is written only because the body `{}` has no `message`/`content`. | `const probe = await fetchImpl(fileUrl({ ...config, path: '.demand-planning-write-check' }), { method: 'PUT', …, body: '{}' })`; the comment claims "It has no content, so nothing is ever written." `writeTextFile`/`deleteFile` call `assertNotViewingAs()`, this does not. | Prefer the repository permissions answer alone (it is already read first) and drop the probe, or at minimum guard it with `assertNotViewingAs()`, send the configured branch and document the probe in SECURITY-ASSESSMENT. | High (code); "nothing is ever written" not verified against live GitHub |
| DEF-S04-08 | Weak Design | Low | `src/useGitStorage.ts:148`, `:963`, `src/pages/SnapshotsPage.tsx:22` | The writability default is fail-open: `readOnly` is true only when the check answered `false`, so when the check itself fails (`null`, e.g. the repository call was rate-limited) the app presents every save as possible. SNP-04 requires the snapshot buttons to be "disabled unless Git storage is connected **with a token that can write**"; with an unknown answer they are enabled and the save is attempted. | `const readOnly = connected && writable.key === accessKey && writable.value === false`; `if ((await writeCheck.current) === false) throw …`; `const writable = connected && !git.readOnly`. | Treat an unknown answer as "not known to be writable" for buttons that write to shared storage (disable with the reason, offer a re-check), as `moveOtherViews` already does with `=== true`. | High |
| DEF-S04-09 | Improvement | Low | `src/useGitStorage.ts:213` | A folder listing that fails in the open-app check is swallowed with no counter and no message, and `changedFiles` treats a missing listing as "nothing changed" (`gitWatch.ts:22-23`). If listings keep failing (token scope, rate limit, proxy), the default experience is an app that silently never reports other people's saves — the user has no sign that GIT-18 is not working. | `try { listings[folder] = … } catch { /* tried again at the next check */ }`; `if (!listing) return false` | Count consecutive failures per folder and, after a few, show a quiet line ("Changes by others cannot be checked: …") or record a background job. | High |
| DEF-S04-10 | Improvement | Low | `src/gitWatch.ts:72-77`, `src/useGitStorage.ts:103` | Two undocumented ring-buffer defaults of 20 decide what counts as "your own save": `ownKept = 20` per file and 20 announced versions per path from other windows. After more than 20 saves of the same file in one window, the oldest own version ids are forgotten, so a late listing or read of one of them is reported as "saved by someone else" — the class of problem KB-82 fixed. | `state.own[path] = [...list, …, version].slice(-ownKept)`; `otherWindows.current[path] = [...(…), sha].slice(-20)` | Keep own versions for a time window rather than a count (or raise the count well above a realistic burst of saves) and state the rule in GIT-19. | Medium (the 20-save burst needed was not reproduced) |
| DEF-S04-11 | Improvement | Low | `src/useGitStorage.ts:345-347` | The default at start is to save the person's own Other views to Git automatically, and a failure is swallowed entirely ("saved at the next start or change") — no note, no background job, so a person can believe their views are shared when they are not. | `try { await saveOwnOtherViews(email, [], …) } catch { /* saved at the next start or change */ }` | Record the failure as a background job (as `views:moved` does) or surface it in the sync note. | High |
| DEF-S04-12 | Improvement | Low | `src/retiredData.ts:3`, `src/components/RetiredFiles.tsx:7` | Both comments place the panel in "Admin → Data & history → **Connections in Git**", while GIT-28 names "Admin → Data & history → **Shared setup in Git**" (RELEASE-NOTES:1519 says "Data & sharing → Shared setup in Git"). Three names for one place; a reader of the code is sent to the wrong tab. | `// … in Admin → Data & history → Connections in Git: a notice while the file exists …` against GIT-28 "Admin → Data & history → **Shared setup in Git**". | Use the requirement's name in both comments (and settle the one name in GIT-28 and the release notes). | High |
| DEF-S04-13 | Improvement | Low | `src/settingSaves.ts:42` | A field without a `max` silently gets an upper bound of 1 000 000, and the refusal text then says only "enter a number of 0.25 or more" — so 1 000 000 funded hours per day is accepted and 2 000 000 is refused with a message that does not mention any ceiling. The bound is in no document. | `if (!Number.isFinite(number) \|\| number < field.min \|\| number > (field.max ?? 1000000) \|\| …) return \`${field.label}: enter a ${…}number ${field.max != null ? \`from ${field.min} to ${field.max}\` : \`of ${field.min} or more\`}.\`` | Give each capacity field a real `max` (hours per day, NPRA, deductions) and name it in the message and in the requirement. | High |

### Re-checked entries of `docs/KNOWN-ISSUES.md` / `docs/CODE-REVIEW-BACKLOG.md` touching this slice

| Entry | Result of re-check |
|---|---|
| OI-11 (load from Git overwrites unsaved edits) | **Closed, confirmed**: `confirmReplace` guards Load latest, Update & load and the error-bar load (`GitStorage.tsx:18,36,51`, `gitStorage.ts:368-372`). |
| KB-73 (shared files last-writer-wins) | **Fixed in the main path** (queue + merge, `gitSaveQueue.ts:159-180`), but the merge **fallback** still writes over the remote file — see DEF-S04-01. |
| KB-80 (queued save took the wrong base) | **Fixed, confirmed**: the base is taken when the save is queued (`useGitStorage.ts:121`), plus the explicit `from` for arrangements (`:1044`). |
| KB-82 (own saves shown as newer) | **Fixed, confirmed** (`rememberOwn`, `busy`, `own` lists), with the 20-entry limit of DEF-S04-10. |
| KB-133 (files above 1 MB) | **Fixed, confirmed**: `contentText` falls back to the blob of the named sha (`gitStorage.ts:194-201`). |
| KB-180 (older arrangement replaced a newer one) | **Fixed, confirmed**: `queueText(..., from)` carries the version the deck was opened with. |
| KB-190 (meeting writers did not check the right) | **Fixed, confirmed**: `meetingWriter()` / `arrangementTarget` / `writeTemplateBytes` (`useGitStorage.ts:1029-1057`). |
| LIM-67 (readable answer kept for the session) | **Still true**: `probes` keeps a readable answer with no expiry (`gitStorage.ts:169-187`); accepted limitation, no finding. |
| CR-P1-04 / CR-PB-03 (a personal on-prem view reaches the shared snapshot upload) | **Not reproduced here**: the upload boundary refuses My views — `if (!config \|\| !token \|\| isSample \|\| profile.mine) return` (`useGitStorage.ts:1145`). Callers outside this slice were not reviewed. |
| CR-PB-07 (lock day and client-local time) | Not in this slice (`planningLock.ts`); only read through `settingSaves.ts:104`. |

## 4. Not covered

- The merge functions used by the queue that live outside the slice (`mergeOnDemandText`, `mergeRowText`, `mergeDashboardText`, `mergeSharedListsText`, `mergeMenuLayoutText`, `mergeStoryHoursText`, `mergeArrangementText`, `mergeToolValidationsText`, `mergePiFormText`, `mergeLockSettingsText`) — DEF-S04-01 names only the four merges inside `gitSaveQueue.ts`; whether the others have the same "return mine" fallback is **not verified**.
- `planningSplit.ts` (the seven part-file defaults of GIT-41/GIT-42), `pageFiles.ts` / `pageFilesGit.ts` / `rowPageGit.ts` / `rowLocks.ts` (lock branch name, lock timeout default, counter defaults), `viewDefinitions.ts`, `otherViews*.ts`, `capacity.ts` and `planningLock.ts` are read by this slice but belong to other slices; their own default values are listed in the register only where this slice reads them.
- No test run was needed to prove a finding; `pnpm test` / `npx tsc -b` were **not** run in this review.
- Whether GitHub can ever answer 2xx to the `canWrite` probe (DEF-S04-07) is **not verified** — that would need a live call, which a read-only review does not make.
