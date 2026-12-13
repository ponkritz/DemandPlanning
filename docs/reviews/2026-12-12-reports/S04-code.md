# S04 — Git storage: hook, queue, trees, watch, snapshots — Code review (CR)

Role: `review-code` (standards, safety, performance). Read-only; no file under `/home/user/Test` was changed.
Checks run for evidence: `npx tsc -b` (clean), `pnpm lint` (exit 0, 15 warnings repo-wide, one in this slice).

## 1. Coverage list

| File | Coverage |
|---|---|
| src/useGitStorage.ts | read in full (1–1298, in three parts) |
| src/gitStorage.ts | read in full |
| src/gitTrees.ts | read in full |
| src/gitSaveQueue.ts | read in full |
| src/gitWatch.ts | read in full |
| src/gitSnapshots.ts | read in full |
| src/cloudSnapshots.ts | read in full |
| src/components/GitStorage.tsx | read in full |
| src/components/OlderCopies.tsx | read in full |
| src/components/RetiredFiles.tsx | read in full |
| src/components/VersionHistory.tsx | read in full |
| src/retiredData.ts | read in full |
| src/pages/SnapshotsPage.tsx | read in full |
| src/settingSaves.ts | read in full |
| src/accessSave.ts | read in full |
| src/versionHistory.ts | read in full |

Read for evidence outside the slice (not reviewed in full): `src/viewDefinitions.ts` (1–40, `clean`), `src/azureCredentials.ts`
(17–130), `src/myViews.ts` (47–53), `src/domain.ts:159`, `src/components/ui.tsx:139–142`, `src/useSharedLists.ts`,
`src/baseline.ts:43`, `src/capacity.ts:110`, `src/App.tsx:172,185`.

## 2. Secrets verdict (the slice's hard constraint)

**No PAT or token path into a committed payload was found.** Traced:
- Git token: `src/gitStorage.ts:43,59-61` (localStorage key only) and `headers()` at `:103` (Authorization header only). It is
  never put in a URL, never logged, and never part of a commit body or commit message (`signMessage`, `saverTag` at `:249-267`
  carry only a cleaned display name and work email).
- Connection objects written to Git go through the allowlist `clean()` (`src/viewDefinitions.ts:16-23`), which drops `token`
  and `creatorEmail`; `snapshotFile()` (`src/gitSnapshots.ts:20`) uses it, and `AzureConnectionProfileSummary`
  (`src/azureCredentials.ts:17`) has no token field at all.
- Snapshots (`src/cloudSnapshots.ts:20-29`) copy an explicit allowlist of `AppState` keys, and `src/domain.ts` holds no
  credential field (grep for token/pat/password/secret: only an unrelated comment). `withoutMyViews` removes My views.
- Settings saves (`src/settingSaves.ts`) and access saves (`src/accessSave.ts`) carry numbers, labels and policy only.
- `src/versionHistory.ts` and `VersionHistory.tsx` are pure text; no `dangerouslySetInnerHTML` anywhere in the slice, and
  stored strings are rendered as React text children.
- Base64 transport is UTF-8-safe: `encodeBase64` uses `TextEncoder` and `decodeBase64` `TextDecoder` (`gitStorage.ts:95-96`) —
  no raw `btoa(text)`.

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| CR-S04-01 | Bug | High | src/gitSaveQueue.ts:176, 235; src/components/ui.tsx:140 | A queued save that fails with a network, timeout or HTTP 5xx failure is **dropped from the queue**, although its own message tells the user the change is kept and to press Retry. GIT-27's promise is only implemented for conflict exhaustion. | `writeQueuedText` ends `throw plainSaveError(failure, …)`, which returns a plain `Error` (`:135`); `SaveQueue.pump` keeps only `GitQueueError`: `if (failure instanceof GitQueueError) this.failed.set(...)` — any other failure is only rejected. `SaveQueueStatus` renders Retry only `if (state.failed)`, and `retryQueued()` then resolves `[]`. Trigger: go offline (or GitHub returns 503 twice) while saving `shared-lists.json`; `useSharedLists.save` records "Your change is kept here — press Retry" (`saveFailureText`, `:127-130`) in Background jobs, but no queue entry and no Retry button exist and the edit is not stored anywhere. | Keep every failed entry in `failed` (not just `GitQueueError`), or stop claiming "kept here — press Retry" for failures the queue discards. | High |
| CR-S04-02 | Bug | Medium | src/gitStorage.ts:115; src/gitSaveQueue.ts:119, 142-148, 161-177 | Any `TypeError` is classified as a GitHub network failure, so a programming fault inside a save is silently retried and reported to the user as "GitHub could not be reached (network, VPN or proxy)". | `export const isNetworkFailure = (error: unknown) => error instanceof TypeError || …`; `isTransient` builds on it, and the whole read/merge/write block of `writeQueuedText` (including `change.merge(...)`) is inside the `try`. Trigger: a merge function reading a field of an unexpected shape in a file saved by another app version (e.g. a non-object where an object is assumed) throws `TypeError` → retried once, then shown as a network problem. | Match network failures by message/`name` only, or wrap only the `fetch` call in the transient classification. | Medium |
| CR-S04-03 | Weak Design | Medium | src/gitStorage.ts:143-152 | The write-permission probe sends a **real PUT to the shared repository** and relies on GitHub rejecting it because `content` is missing; it is not blocked in View as and not skipped for the synthetic sample, and it runs on every connect and token change. | `const probe = await fetchImpl(fileUrl({ ...config, path: '.demand-planning-write-check' }), { method: 'PUT', …, body: '{}' })`; `if (probe.status === 400 \|\| probe.status === 422) return true`. No `assertNotViewingAs()` here, unlike every other write in the file (`:289, 300, 317, 341`). Called from `useGitStorage.ts:143` in an effect on `[config, token]`, with no `isSample` guard. | Infer write rights from the repository `permissions.push` / a HEAD-only check, or at minimum call `assertNotViewingAs()` and skip in sample mode, so a future API change cannot commit a junk file to the team repository. | High |
| CR-S04-04 | Improvement | Medium | src/gitStorage.ts:95; src/cloudSnapshots.ts:9, 42-47 | `encodeBase64` builds its binary string one character at a time over the whole file, while `bytesToBase64` three lines below chunks at 0x8000. With the 50 MB snapshot limit this is tens of millions of iterations plus several full copies of the payload on the main thread. | `for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte); return btoa(binary)` vs `:298` `for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(...))`; `maxSnapshotBytes = 50 * 1024 * 1024`, and `uploadSnapshot` additionally reads the whole body back (`readRawFile`) to compare. | Use the chunked loop for text too (one implementation for both), and lower the snapshot limit to what the browser can encode without a long freeze. | High |
| CR-S04-05 | Improvement | Medium | src/useGitStorage.ts:132, 149 | The whole planning data is normalised and serialised **on every render** of the component that owns the hook (App), only to compute `dirty`. | `const current = serializePlanning(planningData(store.state))` at module-hook body level (no `useMemo`); used only by `const dirty = connected && synced != null && current !== synced`. `planningData` runs `normalizeRules`, `normalizeScopes`, `normalizeProfiles`, `normalizeCapacitySettings` and a sort, then `JSON.stringify(data, null, 2)`. | Memoise on the parts of `store.state` it reads, or compare a cheap digest. | High |
| CR-S04-06 | Weak Design | Medium | src/useGitStorage.ts:62-1298 (return at :1296) | One 1298-line hook owns every Git concern (planning data, views, locks, pages, dashboards, snapshots, Windchill, templates, meetings, retired files) and returns a freshly built ~150-member object each render, so every consumer of `git` re-renders on any of its ~20 state changes and no `React.memo` on a `git` prop can hold. | Single `return { …150 keys… }` literal at `:1296`; state hooks at `:63-68, 72, 79, 88, 111, 130, 136, 201, 293-297, 631, 849, 1130`. | Split by area (planning, views, pages, snapshots) into separate hooks/contexts; expose stable callbacks and state separately. | High |
| CR-S04-07 | Bug | Medium | src/useGitStorage.ts:1296 | Refs are read during render for returned values, so those values are stale until an unrelated re-render: the only lint warning of the slice. | `streamsSaving: Boolean(viewsConfig && watch.current.busy[viewsConfig.path])`, `pageOthers`, `dashboardPathOf`, `onDemandHistory` all read `watch.current` / `stems.current` in the return literal. `pnpm lint`: `src/useGitStorage.ts:1296:1032: warning react(refs): Cannot access refs during render`. | Hold `busy` / page locations in state (or a store with a subscription) for anything the UI shows. | High |
| CR-S04-08 | Improvement | Medium | src/useGitStorage.ts:81, 715, 721; src/gitStorage.ts:165 | Unbounded in-memory caches: the full text of every shared file ever read or written, every row text by blob sha, and the repository probe map. Nothing is ever evicted during a session. | `const seenText = useRef<Record<string, string \| null>>({})`; `const rowTexts = useRef(new Map<string, string>())` (comment: "kept for this visit"); `noteRowPage` stores `seenText.current[…] = row.text` for every row of every page opened; `const probes = new Map<…>()` at module level. A long day on a repository with many row pages keeps every version of every row text in memory. | Bound the caches (LRU by path/sha, or drop a page's texts when it is left). | High |
| CR-S04-09 | Weak Design | Medium | src/gitStorage.ts:111, 131; src/gitTrees.ts:34-59 | Rate limiting is neither detected nor backed off: 403/429 answers are reported as a permission problem and never retried, while blob reads fan out 4 GraphQL + 8 REST requests at a time. | `failure()`: `if (response.status === 403) return new Error('GitHub refused to … the token needs Contents: Read and write … or the rate limit was reached.')`; `serverErrorStatuses = [500, 502, 503, 504]` only, so `isTransient` never covers 429/403; `export const blobBatch = 100, graphParallel = 4, restParallel = 8`. No `Retry-After` or `x-ratelimit-*` is read anywhere in the slice. | Read `x-ratelimit-remaining` / `Retry-After`, raise a distinct rate-limit error, and wait instead of telling the user their token lacks rights. | High |
| CR-S04-10 | Weak Design | Medium | src/gitSaveQueue.ts:15, 18, 166-167 | "The later save wins" in every merge is decided by the **saving browser's own clock**, with no server time: a machine whose clock runs ahead silently wins every field conflict and replaces other people's values. | `export const saveStamp = (date: Date = new Date()) => …` and the stamp travels in the commit message (`stampMessage`); `writeQueuedText`: `next = change.merge(change.base, change.text, latest.text, !theirs \|\| change.at >= theirs)` — and when the other side has no stamp (`!theirs`) mine always wins. | Prefer the commit date GitHub reports (server time) for ordering, or warn when the local clock differs from GitHub's `Date` header. | High |
| CR-S04-11 | Open Item | Medium | src/gitSnapshots.ts:24-33; src/useGitStorage.ts:1195 | Content read back from Git is persisted as a browser connection profile after only the id has been checked: the rest of the object is cast. A wrong (or hostile) `azure-data/*.json` creates a local connection with an arbitrary `url`, `baseUrl` and `role`, plus arbitrary extra keys. | `parseSnapshot` validates `file.connection.id`, `source.connectionId`, `items` and `fetchedAt`, then `return file as SnapshotFile`; no check of `connection.url`, `baseUrl`, `role` or unknown keys. `pullSnapshots`: `saveAzureConnectionProfile({ ...file.connection, token: '' })`, and `saveAzureConnectionProfile` persists `{ ...profile, … }` (src/azureCredentials.ts:119), so extra keys are stored too. | Run the connection through the same allowlist used for writing (`cleanView`) and validate `url`/`baseUrl` (https, expected hosts) before it is saved as a profile. | High |
| CR-S04-12 | Improvement | Medium | src/gitSaveQueue.ts:72, 96 | A merge silently truncates the merged result, so my save can drop rows another person just added, with no notice anywhere. | `…mergeKeyed(…)).filter((row) => String(record(row).month) < cutoff).slice(0, 20000)` and `…byKey(list(theirs.sheets), sheetName), mineLater)).slice(0, 20)`. Trigger: `history-hours.json` already at 20 000 rows; another person's rows merged in are cut off by the next queued save. | Refuse the save (or report what was dropped) instead of silently cutting the merged result. | High |
| CR-S04-13 | Improvement | Low | src/useGitStorage.ts:135, 142 | The raw PAT is embedded in composite strings held in React state, where a hash would do — the file it imports already has one. | `const accessKey = config && token ? \`${config.owner}/${config.repo}\|${token}\` : ''` and `const key = \`${config.owner}/${config.repo}\|${token}\`` stored via `setWritable({ key, value })`. `src/gitStorage.ts:166` has `tokenHash` for exactly this purpose. | Key the write check by `tokenHash(token)`. | High |
| CR-S04-14 | Improvement | Low | src/useGitStorage.ts:1145; src/gitSnapshots.ts:15-16 | The stated boundary "only on-prem connections other than Time Writing go through Git" is enforced by the single caller, not by the writer — contrary to the "every writer checks itself" rule adopted after KB-190/PM-49. | `pushSnapshotNow`: `if (!config \|\| !token \|\| isSample \|\| profile.mine) return` — no `sharedThroughGit(profile)`. Only `src/App.tsx:185` checks it. | Call `sharedThroughGit(profile)` inside `pushSnapshotNow` as well. | High |
| CR-S04-15 | Improvement | Low | src/useGitStorage.ts:991 | The workbook path guard collapses when the data file sits at the repository root: any `.xlsx` in the repository can then be read. | `if (!/\.xlsx$/i.test(path) \|\| path.includes('..') \|\| (base && !path.startsWith(\`${base}/\`)))` — with `base === ''` the folder check is skipped. | Compare against the listed workbooks (`listWorkbooks`) instead of a prefix. | High |
| CR-S04-16 | Improvement | Low | src/useGitStorage.ts:437, 553, 556, 1075 | Four inline lint suppressions of the same rule in one file; the dependency lists are knowingly incomplete. | `// eslint-disable-next-line react-hooks/exhaustive-deps` before `[config, token]` on `readUnassignedViews`, `retiredFileSha`, `readRetiredFile`, `readRoleStarters`. | Move the closed-over helpers into refs (as `trackReadRef`/`dropSeenRef` already do) and remove the suppressions. | High |
| CR-S04-17 | Improvement | Low | src/useGitStorage.ts:1198-1200, 1218-1220 | The whole source array is rebuilt two to three times per snapshot file. | `const result = applySnapshots(sources, [file], queryOf)` then `store.setState((state) => ({ …, azureSources: applySnapshots(state.azureSources, [file], queryOf).sources }))`; same twice in `pullSnapshot`. | Reuse the computed result, or apply once inside the updater. | High |
| CR-S04-18 | Improvement | Low | src/gitStorage.ts:92 | Casts that assert types the file may not have; they are harmless only because every value happens to pass a normaliser afterwards. | `releaseScopes: input.releaseScopes as ReleaseScope[], resourceProfiles: input.resourceProfiles as Record<string, ResourceProfile>, capacitySettings: … as AppState['capacitySettings']` (checked: `normalizeScopes`/`normalizeProfiles` reject non-arrays/non-objects). | Pass `unknown` into `planningData` and widen its parameter type, so the normalisers remain the only contract. | High |
| CR-S04-19 | Future Item | Low | src/gitStorage.ts:288-306 | No size check before a text or binary write (only snapshots have one): an oversized page or history file fails at the server with a generic message. | `writeTextFile` / `writeBinaryFile` send `encodeBase64(text)` with no limit; only `cloudSnapshots.ts:43` checks a size. | Check the encoded size against GitHub's contents-API limit and say so before sending. | High |
| CR-S04-20 | Improvement | Low | src/useGitStorage.ts:251-253 | The repository and token are written to local storage before the token is known to work, so an unusable token is remembered. | `try { saveGitConfig(target); if (remember) saveGitToken(key) } catch { … }` then `await load(target, key)`. | Store after the first successful read. | High |
| CR-S04-21 | Improvement | Low | src/pages/SnapshotsPage.tsx:46-47 | A restore parses up to 200 MB of JSON on the main thread in one call. | `if (file.size > 200 * 1024 * 1024) throw …; setBackup(validateBackup(JSON.parse(await file.text())))`. | Lower the limit or parse off the main thread. | High |

## 4. Re-checked register entries (never assumed)

| Entry | Result against the code |
|---|---|
| KB-80 (queued save used the wrong base) | **Fix present.** `useGitStorage.ts:121` takes the base when the save is queued (`const base = from !== undefined ? from : seenText.current[target.path] ?? null`), before `queue.current.enqueue`. |
| KB-82 (own saves shown as "newer data") | **Fix present.** `rememberOwn` keeps the written and the replaced version (`gitWatch.ts:74-78`), `busy` skips files with a save on its way (`newerFiles`, `:83-89`), and `checkForUpdates` filters with `unchangedHere` (`useGitStorage.ts:217-233`). |
| KB-92 / GIT-25 (404 taken for "file missing") | **Fix present.** Every read's 404 goes through `missing()` → `assertReadable` (`gitStorage.ts:189, 206, 272, 280, 309, 333, 350, 357`); `branchExists` too (`gitTrees.ts:103`). |
| LIM-67 (readable answer cached for the session) | **Still open, as documented.** `markReadable`/`probes` never expire a readable answer; only an unreadable one is retried after `probeRetryMs` (`gitStorage.ts:169-174`). |
| KB-133 / AR-008 (files above 1 MB) | **Fix present for the contents reads** (`contentText`, `gitStorage.ts:194-201`). Not present in `gitTrees.readBlobs` (`:56-59`): a blob the REST API will not return as base64 yields no map entry or a 403-based failure — see Not covered. |
| KB-180 / PIR-187 (older arrangement replaced a newer one) | **Fix present.** `writeMeetingArrangement` passes the opened-with base through `queueText(..., undefined, base)` (`useGitStorage.ts:1042-1045`), honoured at `:121`. |
| KB-190 / PM-49 (meeting writers did not check the right) | **Fix present.** `writeMeeting`, `writeMeetingArrangement` and `writeTemplateFile` go through `meetingWrites` (`useGitStorage.ts:1029-1061`). The same pattern is **not** applied to `pushSnapshot` — CR-S04-14. |
| CR-P1-04 / CR-PB-03 (a personal on-prem view can reach the shared snapshot upload) | **Guarded now**, two layers: `pushSnapshotNow` returns on `profile.mine` (`useGitStorage.ts:1145`) and `freezeSnapshot` drops My views (`cloudSnapshots.ts:25`, `withoutMyViews`). Confidence Medium: the `mine` flag comes from the caller's summary, and callers are outside this slice. |
| CR-P1-05/06, CR-PB-04 (SharePoint writes) | Not applicable to this slice: no SharePoint write path exists in these files. |
| CR-P1-08 / CR-PB-06 (release gating) | Out of this slice (CI), not judged. |

## 5. Not covered

- Behaviour of the lazily imported modules the hook drives — `pageFilesGit`, `rowPageGit`, `planningSplit`, `viewRemoval`,
  `otherViewsGit`, `meetingWrites`, `windchillSnapshots`, `windchillRemoval`, `dashboardPages` merges — is outside the slice;
  findings here stop at the call boundary.
- `src/gitTrees.ts:56-59`: whether a row blob too large for the REST blob API is reported or silently missing depends on
  `loadRowPage` in `rowPageGit.ts` (not in this slice). **Not verified.**
- PI Review Meeting HTML is read raw from Git (`useGitStorage.ts:1021-1027`) and written from the app; whether the renderer
  injects it as HTML (stored-XSS question) is decided outside this slice. **Not verified.**
- CSV formula injection: no CSV is produced in this slice (`exportEffortCsv`/`DataTable` export live elsewhere).
- Desktop proxy (`electron/*.cjs`), the updater and CI workflow permissions are not part of this slice.
- `npx tsc -b` first run in this environment failed with `TS2688 Cannot find type definition file for 'node'` and was clean on
  the second run; the clean run is the one quoted.

## 6. Counts

By severity: High 1, Medium 11, Low 9 (21 total).
By category: Bug 3, Weak Design 4, Open Item 1, Future Item 1, Improvement 12.
