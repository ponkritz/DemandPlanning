# S01 — App shell, routing, theme, home, docs page — Developer review

Role: Developer (independent review team). Read-only; no repository file was changed.

## 1. Coverage — files read

| File | Coverage |
|---|---|
| src/App.tsx | read in full (1–1013) |
| src/main.tsx | read in full |
| src/pages/registry.ts | read in full |
| src/pages/types.ts | read in full |
| src/pages/HomePage.tsx | read in full |
| src/homeTiles.ts | read in full |
| src/menuLayout.ts | read in full |
| src/menuPlace.ts | read in full |
| src/useMenuLayout.ts | read in full |
| src/ownedMenu.ts | read in full |
| src/store.ts | read in full |
| src/theme.ts | read in full |
| src/buildInfo.ts | read in full |
| src/headerSlot.ts | read in full |
| src/useModule.ts | read in full |
| src/dashboardAppCore.ts | read in full |
| src/appUpdate.ts | read in full |
| src/reviewEnv.ts | read in full |
| src/useNow.ts | read in full |
| src/browserState.ts | read in full |
| src/seed.ts | read in full |
| src/guidedTour.ts | read in full |
| src/components/GuidedTour.tsx | read in full |
| src/components/ErrorBoundary.tsx | read in full |
| src/components/BrandMark.tsx | read in full |
| src/components/ProfileMenu.tsx | read in full |
| src/components/Clock.tsx | read in full |
| src/components/BuildStatus.tsx | read in full |
| src/components/JobsIndicator.tsx | read in full |
| src/components/DataStatus.tsx | read in full |
| src/components/DesktopDownload.tsx | read in full |
| src/components/LookAndFeel.tsx | read in full |
| src/components/ZoomControl.tsx | read in full |
| src/desktopZoom.ts | read in full |
| src/desktopDownloads.ts | read in full |
| src/components/SettingsSearch.tsx | read in full |
| src/components/ScopeChip.tsx | read in full |
| src/components/ScopeSwitch.tsx | read in full |
| src/components/PersonalLayout.tsx | read in full |
| src/pages/BritePage.tsx | read in full |
| src/pages/DocsPage.tsx | read in full |
| src/docs/index.ts | read in full |
| src/components/PageDrawMark.tsx | read in full |

Read for evidence only (not part of the slice, not reviewed): `src/access.ts` (areas, `rightsFor`), `src/useAccess.ts`
(`sees`, `readOnly`), `src/useGitStorage.ts` (`connected`, `readOnly`), `src/gitSnapshots.ts` (`sharedThroughGit`),
`src/useAzureWorkspace.ts` (fetch listener), `src/components/PageGitNotice.tsx` (`onLoad`), `src/personalViews.ts`
(`arrangeSections`), `src/businessTime.ts`, `src/monthMath.ts`, `electron/desktop-update.cjs` (SHA-256 check).

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEV-S01-01 | Bug | High | src/browserState.ts:76-84, src/store.ts:20-26, src/App.tsx:882 | A corrupt or unparsable stored state blocks the app for good: the only offered action repeats the same failing read, and the message tells the user *not* to clear browser data, so there is no way out of the app. | `const legacy = legacyStorage.getItem(legacyStateKey); if (legacy !== null) { const state = validateBackup(JSON.parse(legacy))` — unguarded `JSON.parse`; `validateBackup` also throws on any IndexedDB record it does not accept (`state.schemaVersion !== 1 …`). store.ts catches only to set text: `.catch((error) => … setLoadError(\`Saved data could not be loaded. …\`))`, `ready` stays false, and App renders `<button … onClick={store.retryLoad}>Retry loading saved data</button>`, which only bumps `loadAttempt` and re-reads the same bytes. Trigger: a truncated/garbled value under `demand-planning-mvp-v1` (quota abort, extension, hand edit), or an IndexedDB record written by a build with another `schemaVersion`. | Separate "cannot read" from "cannot parse/validate": on a parse/validation failure offer "download the unreadable data as a file" and "continue with empty data (the old record is kept)", and do not attempt the legacy migration again once it failed. | High |
| DEV-S01-02 | Bug | High | src/main.tsx:11-15, src/components/ErrorBoundary.tsx:5-26 | The only error boundary is at the root, so any render error in any page unmounts the whole `App`: every piece of unsaved work held in React state (typed Time Writing rows, open dialogs, the leave-guard snapshot, the fetched preview) is lost, with no backup export offered. The file comment claims the opposite. | `<ErrorBoundary><App /></ErrorBoundary>`; the boundary's `render()` returns its own `<main>` instead of `this.props.children`, so the entire tree below unmounts. Comment at ErrorBoundary.tsx:4-5: "A render error in one view does not blank the whole app" — with a root-only boundary it does. "Try to continue" (`this.setState({ error: null })`) re-mounts the same tree, which re-renders the same page and normally throws again. The Force Update dialog offers "Export JSON backup" (BuildStatus.tsx:84); this screen offers none. | Wrap the page `Suspense` (App.tsx:957) in its own boundary so the shell, menu and header survive, and offer "Export JSON backup" on the error screen; on "Try to continue" go to a safe page rather than re-rendering the failing one. | High |
| DEV-S01-03 | Bug | Medium | src/App.tsx:185 | The automatic push of a freshly fetched on-prem view to shared Git storage has no View-as and no access-policy check, so a fetch made while "Viewing as" someone else writes to shared Git — contradicting the banner the app shows in that mode — and can also run before access.json is loaded, when the app is otherwise fail-closed read-only. | `onFetched.current = (profile, source) => { if (git.connected && !git.readOnly && !azure.isSample && sharedThroughGit(profile)) void git.pushSnapshot(profile, source) }` — no `access.viewingAs`, no `access.can(...)`, unlike every neighbouring auto-save (`startersBlocked({… viewingAs …})` line 276, `useMonthTaskStates({… viewingAs: Boolean(access.viewingAs) …})` line 462, `useDpMilestoneSprints` line 474). The banner at line 945 reads "read only: nothing is saved to Azure DevOps or Git". Neither `useAzureWorkspace.ts` nor `gitSnapshots.ts` knows about View as (no `viewingAs` occurrence), and ↻ Refresh (DataStatus.tsx:16) is not disabled in View as. Sequence: Admin → View as a person → ↻ Refresh with an on-prem shared view in the desktop app → snapshot committed to Git. | Add `&& !access.viewingAs` (and the rights check that other shared writes use) to the listener; better, keep one guard function used by every shared-storage write. | Medium |
| DEV-S01-04 | Bug | Medium | src/App.tsx:820-843 | "Load the newer data" stops at the first loader that throws: the remaining changed files are never loaded, and the notice reports a total failure even though earlier loaders already applied their data — a partial load reported as none. | `for (const loader of loaders) { if (loader === 'planning') await git.load(); else if … }` — no try/catch per loader; the rejection leaves the loop. `PageGitNotice.tsx:19`: `try { await onLoad() } catch (failure) { setError(\`The newer data was not loaded: …\`) }`. Trigger: two changed files (e.g. `access.json` and an On-Demand page) where the first read fails (token, 404, rate limit). | Run every loader, collect failures, and report "loaded X; not loaded Y: reason" — the pattern `loadEverything` already uses (App.tsx:304-316). | High |
| DEV-S01-05 | Bug | Medium | src/useModule.ts:19-29, src/App.tsx:420-422, 452-456, 800 | A lazily loaded module that fails to load (stale build after a deploy, offline) is swallowed with no error, no retry and no user-visible sign; the features it feeds then silently return empty results instead of failing. | `loadModule(load).then((value) => { if (active) setModule(value) }, () => undefined)` — the rejection is discarded and the effect does not re-run (`[load, module]`, both unchanged). Consequences in App: `toolDatasetList` = `!sources ? [] : …` (line 422) — the Tool Validations data sets vanish from every dashboard; `dashboardsReading` = `!dash ? [] : …` (line 800) — the "a dashboard reads this page" warning silently disappears; `usePublishScheduler({ … ready: Boolean(dash) })` (line 456) — scheduled publishes never run; `settingSaves ? settingSaves.settingValueText(…) : ''` (line 990) — ⚙ pop-ups show blank values. `isStaleBuildError` (appUpdate.ts:53) is never consulted on this path. | Keep the failure in the hook state, retry on a later render/interval, and surface it (a notice, or the stale-build screen when `isStaleBuildError` matches) instead of degrading to empty data. | High |
| DEV-S01-06 | Bug | Medium | src/App.tsx:506-508, src/pages/types.ts:7 | `setMonth` is typed as React's `Dispatch<SetStateAction<string>>` but resolves a functional update against the month captured in the current render, so two updates in one batch collapse into one month step. | `const setMonth = (value: string \| ((current: string) => string)) => { const next = typeof value === 'function' ? value(month) : value; …}` — `month` is the render's value, not the latest state. Trigger: a page calling `setMonth((m) => previousMonth(m))` twice in the same tick (double click on a "previous month" control, or two handlers in one event) moves back one month, not two. | Resolve the updater inside the state setter (`setMonthNow((current) => …)`) or make the prop take a plain string only. | High |
| DEV-S01-07 | Bug | Medium | src/App.tsx:531-537 | A viewer of the classic start view is put on **Settings** while access.json is still loading, and that fallback page is counted as a page visit. | `allowed` returns `false` for `home` in the classic view and `access.sees(area)` is fail-closed while no policy is loaded (`useAccess.ts:79` `rights.areas.has(area)` over a null policy), so `page = allowed(requested) ? requested : pages.find((entry) => allowed(entry.id))?.id ?? 'admin'` resolves to `admin` (its `areaOf` is `null`) until the roles arrive; `useEffect(() => { if (!touring.current) recordVisit(page) }, [page])` then records a visit for `admin`. | While `!access.loaded`, render a neutral "loading your access" state instead of falling back, and count a visit only for a page the person asked for. | Medium |
| DEV-S01-08 | Weak Design | Medium | src/App.tsx:160, 163, 171-181, 185, 293-294, 408, 757 | Module-global state is written from inside the render body. React may render a component without committing it (StrictMode double render, a discarded concurrent render), so these globals can be set by a render whose result is thrown away, and are read by other components later. | `setLockSettings(capacityContext(store.state))`, `setToolDocumentsQuery(…)`, `setAccessRoles(access.policy?.members)`, `setAzureEmails(…)`, `setToolMasterList(toolValidations.shown.tools)`, `if (store.ready) pageDraws().begin(drawKey, Boolean(tour))`, plus `gitData.current = {…}` and `onFetched.current = …` assigned during render. | Move these into effects keyed on their inputs, or pass the values through the existing contexts instead of globals; `pageDraws().begin` belongs in an effect/layout effect next to `PageDrawMark`. | High |
| DEV-S01-09 | Improvement | Medium | src/store.ts:49-51, src/browserState.ts:90 | Every state change deep-clones the whole app state twice — once for the mutation and once for the writer snapshot — including `azureWorkItems`, which holds every fetched work item. | `function update(mutator) { setState((current) => mutator(structuredClone(current))) }` and `const snapshot = structuredClone(state)` in `createStateWriter`. With a large backlog this runs on every keystroke-level update that touches the store. | Clone only the branches a mutation touches (or adopt an immutable-update helper), and let the writer rely on the already-immutable state object. | High |
| DEV-S01-10 | Weak Design | Medium | src/App.tsx:156-1013 | One 1013-line component holds routing, start-up orchestration (eight ordered effects with their own `useRef` latches), rights, 18 contexts, the whole menu, Home tiles and every page's props. Each of those concerns re-renders all the others, and the start-up order is expressed only in mutually dependent flags (`pulled`, `setupSynced`, `gitWaitOver`, `autoFetched`, `startFetchOver`, `snapshotWaitOver`, `snapshotsPulled`, `deduped`, `startersApplied`). | e.g. lines 190-263: four effects whose conditions cross-reference each other's state; `homeTiles`, `profileActions`, `menuNames`, `toolEnv` are rebuilt unmemoised on every render and handed to context providers (line 890). | Split into a routing/shell component, a start-up orchestrator (one state machine, testable on its own) and per-area providers; memoise the values handed to contexts. | High |
| DEV-S01-11 | Bug | Low | src/components/ZoomControl.tsx:13, 24-25 | Auto zoom is computed from `applied.current`, which is 1 until the bridge answers, so a resize in the first moments after start fits the window using already-zoomed CSS pixels and picks the wrong factor. | `const fitted = () => autoZoom(window.innerWidth * applied.current, window.innerHeight * applied.current)`; `applied.current` is only set in `bridge.get().then(…)` / `bridge.set(…).then(…)`. | Initialise `applied.current` from the stored factor (`loadZoom().factor`) or ignore resize events until the bridge has answered. | Medium |
| DEV-S01-12 | Bug | Low | src/components/ErrorBoundary.tsx:17, src/appUpdate.ts:16 | In the desktop app the stale-build screen's "Load the new version" button throws and does nothing. | `onClick={() => window.location.assign(freshLoadUrl(window.location.href))}` and `freshLoadUrl` → `updateUrls`, which throws `Web updates require an HTTP(S) app URL.` for a `file:` URL; nothing catches it. | On a non-HTTP origin use `window.location.reload()` (or `window.appUpdates.reloadIgnoringCache()`), and guard the call. | High |
| DEV-S01-13 | Bug | Low | src/components/BuildStatus.tsx:21, src/components/DesktopDownload.tsx:8, src/App.tsx:260 | Three different tests for "this is the desktop app" — the update dialog uses the URL protocol, the rest use the preload bridge — so a desktop build not served from `file:` offers the web Force-Update path, and the web app would offer the desktop updater if the bridge were ever present. | `const desktop = window.location.protocol === 'file:'` vs `if (typeof window !== 'undefined' && window.azureDevOps)` vs `if (… \|\| window.azureDevOps \|\| …)`. | One exported predicate (e.g. `isDesktopApp()`) used everywhere. | High |
| DEV-S01-14 | Bug | Low | src/App.tsx:944 | Clearing or part-typing the header month leaves the control empty while the app keeps the previous month: what the control shows and what the pages use disagree, with no message. | `onChange={(event) => /^\d{4}-(0[1-9]\|1[0-2])$/.test(event.target.value) && setMonth(event.target.value)}` — a non-matching value is dropped silently and the input is uncontrolled for that keystroke. | Keep a draft value and restore the last valid month on blur, or mark the field invalid. | High |
| DEV-S01-15 | Bug | Low | src/App.tsx:502, 533 | Clicking the page that is already shown asks the unsaved-changes question when the shown page is a fallback (`page !== requested`). | `const setPage = (next: Page) => { if (next === requested) setPageNow(next); else guarded(() => setPageNow(next), 'page') }` — the comparison is against `requested`, not against the rendered `page`. | Compare with `page`. | High |
| DEV-S01-16 | Improvement | Low | src/ownedMenu.ts:12 | The viewer's email is compared against normalised (lower-cased) owner emails without normalising it, so a mixed-case work email can be appended as a second owner entry until the parser normalises it on the next read. | `owners: owners.includes(email) ? owners : [...owners, email]`; owners come from `ownersOf` which maps through `normalEmail` (menuLayout.ts:58). | Use `normalEmail(email)` here, as `isPageOwner` does. | High |
| DEV-S01-17 | Improvement | Low | src/theme.ts:18-23 | A function named `read…` writes: `readThemePreference` persists `?theme=` into local storage as a side effect, which is why one caller has to pass `''` to avoid it. | `if (fromUrl) { const parsed = parseThemePreference(fromUrl); try { storage.setItem(themeStorageKey, parsed) } … }`; `LookAndFeel.tsx:27` calls `readThemePreference('')` to opt out. | Split into `readThemePreference()` and an explicit `applyThemeFromUrl()` called once in `main.tsx`. | High |
| DEV-S01-18 | Open Item | Low | src/components/BuildStatus.tsx:59 | The download progress bar divides by the reported total with no guard: a total of 0 yields `NaN` and `width: NaN%`. | `updater.onProgress(({ received, total }) => setProgress(Math.floor(received / total * 100)))`. Not reachable today — `electron/desktop-update.cjs:20` rejects a manifest whose `size < 1` — so this is an unguarded assumption, not an observed failure. | Guard with `total > 0` and show an indeterminate bar otherwise. | High |
| DEV-S01-19 | Improvement | Low | src/components/Clock.tsx:7-14 | `Clock` is dead code: nothing renders it (only `ThemeToggle` is imported, by `App.tsx:21` and `src/standalone/ViewerApp.tsx:5`), yet `docs/SOFTWARE-COMPONENTS.md:130` describes the file as the "Header clock in the viewer's time zone". | `grep -rn "\bClock\b" src` returns only the two `ThemeToggle` imports and the file itself. | Remove the component (and its `useNow(1000)` second-by-second render) or render it; correct the component register in the same change. | High |

### Checks made that produced no finding

- **Desktop updater constraint.** `src/desktopDownloads.ts:2-6` points only at the fixed rolling release
  (`releases/download/desktop-latest/…`), and the renderer never downloads an installer itself: it calls
  `window.desktopUpdate.install()` (BuildStatus.tsx:61). The hash is enforced in the main process
  (`electron/desktop-update.cjs:9, 20, 55, 66`: fixed `releaseBase`, a `/^[0-9a-f]{64}$/` SHA-256 per file, and
  `if (received !== file.size || hash.digest('hex') !== file.sha256) throw …`). Nothing in this slice weakens it.
- **Web Force Update** uses `redirect: 'error'`, `credentials: 'omit'`, a timeout and a build-id cross-check of the
  returned HTML (appUpdate.ts:26-38) — no redirectable URL and no silent accept of an older page.
- **Local-storage reads in the slice are guarded** except the one in DEV-S01-01:
  `registry.ts:53` (`readCollapsedNav` try/catch), `desktopZoom.ts:23-29`, `App.tsx:383, 554, 560, 618, 623`,
  `homeTiles.ts:30`, `DocsPage.tsx:15`, `useMenuLayout.ts:16`, `BuildStatus.tsx:29`, `guidedTour.ts:62`.
- **`validateBackup` rejects unsafe work items** (`browserState.ts:5-10`, incl. the `^https://` URL check) and
  `createStateWriter` serialises writes (`:87-95`), so two rapid saves cannot interleave.
- **Period/lock decisions use UTC, not the client clock:** `App.tsx:506` `utcMonthKey()`, `:422/:456` `utcToday()`.
  `useNow`/`Clock`/`DataStatus` local time is used for display only (`relativeTime`, `toLocaleTimeString`).
- **Fail-closed rights:** `useAccess.ts:55, 79` give `readOnly = !policy` and no areas without a policy, so no page in
  this slice renders with permissions "assumed granted" (the visible consequence is DEV-S01-07, not an over-grant).
- `menuLayout.ts` parse/merge, `menuPlace.ts`, `homeTiles.filterTiles`, `guidedTour.tourStartsByItself`,
  `desktopZoom.autoZoom/stepZoom`, `appUpdate.validateBuildInfo` and `theme.*` were traced for boundaries
  (empty input, missing fields, month 1, limits) with no defect found.
- `PersonalLayout.tsx:36` `byId.get(id)!` is safe: `arrangeSections` (`personalViews.ts:73`) filters the stored order
  to the available ids.

### Re-checked documents

- `docs/CODE-REVIEW-BACKLOG.md` — all 13 entries (CR-P1-01…08, CR-PB-01…13) concern Time Writing locks, Azure field
  permissions, snapshot upload scope, SharePoint, Feature closure and CI promotion. **None names a file of this slice**;
  nothing in S01 confirms or closes any of them. CR-PB-07's time-zone part is consistent with this slice's UTC use
  (`App.tsx:506`).
- `docs/KNOWN-ISSUES.md` — the entries touching this slice are closed and match the code: KB-05 (ErrorBoundary
  containing a throwing view — still only the root boundary, see DEV-S01-02), KB-92 (the read-only notice without
  "Set up roles" when the repository is unreadable — present at `App.tsx:951` via `isRepositoryUnreadable`).
  OI-16 (hide the side menu in the tile view) is still open and still unimplemented: the sidebar renders in both views
  (`App.tsx:892-939`).

## 3. Counts

By severity: **High 2**, **Medium 8**, **Low 9** — 19 findings.

By category: **Bug 12**, **Weak Design 2**, **Improvement 4**, **Open Item 1**, Future Item 0.
