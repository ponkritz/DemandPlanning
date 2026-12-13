# S01 — App shell, routing, theme, home, docs page — Code review (CR)

Role: `review-code` (types, lint, security, performance, memory, dependencies, build/CI).
Checks run as evidence: `npx tsc -b` (clean), `pnpm lint` (oxlint: 0 errors, 15 warnings), `pnpm test`
(1513 pass, 0 fail), `pnpm -s build:web` (chunk sizes below).

## 1. Files read

| File | Coverage |
|---|---|
| src/App.tsx | read in full (1013 lines, in 3 parts) |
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

Read as supporting evidence (not part of the slice, not reviewed line by line): `src/markdown.ts`,
`src/components/Markdown.tsx`, `vite.config.ts`, `index.html`, `dist/index.html`, `tests/csp.test.mjs`,
`electron/desktop-update.cjs` (grep only), `.github/workflows/build-and-deploy.yml`,
`src/gitStorage.ts` (normalizeSetupLinks only), `docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| CR-S01-01 | Open Item | High | .github/workflows/build-and-deploy.yml:393-396, 435-437, 479-481, 513-516 | The rolling `desktop-latest` installers — which every installed desktop app downloads and installs by itself — are published without any end-to-end gate, and the macOS image is published without **any** test job. `publish-windows` has `needs: validate-and-package` (lint + unit tests) only; `publish-macos` has `needs: package-macos`, and `package-macos` has `needs: release-commit` and runs no `pnpm test` / `pnpm test:e2e` at all. The web deploy is likewise gated on `build-web-site` (unit tests) but not on `end-to-end`. Only the *tagged* release checks E2E (`needs.end-to-end.result == 'success'`, line 191). | `publish-windows: if: github.ref == 'refs/heads/main' && vars.BUILD_INSTALLERS == 'true'` / `needs: validate-and-package`; `publish-macos: needs: package-macos`; `package-macos: needs: release-commit` with steps `pnpm install`, `pnpm build:web`, `electron-builder --mac dmg`, checksum, upload — no test step. Auto-install path: `src/components/BuildStatus.tsx:30-36` (quiet `updater.check()` at start and every 4 h → "Update available" toast) and `electron/desktop-update.cjs`. This is `docs/CODE-REVIEW-BACKLOG.md` CR-P1-08 / CR-PB-06, re-checked here: **still open**, and wider than described (macOS is untested, not just un-E2E-ed). | Gate `publish-windows`, `publish-macos` and `deploy-web-site` on `end-to-end` (and on `validate-and-package` for macOS) for the exact commit, as the tag job already is. | High |
| CR-S01-02 | Improvement | Medium | src/docs/index.ts:3-48, src/pages/DocsPage.tsx:21 | The Documentation chunk is 5.16 MB (1.59 MB gzip) — 21 whole documents inlined as JS strings — and opening a tab parses the chosen document synchronously on the main thread (`REQUIREMENTS-SPECIFICATION.md` is 1.2 MB, `TEST-PLAN.md` 1.1 MB). | `pnpm -s build:web`: `dist/assets/DocsPage-Wc7U_TP7.js 5,155.81 kB │ gzip: 1,588.18 kB` (next largest app chunk: `index` 899 kB, `AdminPage` 322 kB); `import requirements from '../../docs/REQUIREMENTS-SPECIFICATION.md?raw'`; `const blocks = useMemo(() => parseMarkdown(doc.source), [doc])`. | Split per document (`import.meta.glob` with lazy `?raw` import per file, loaded when its tab is chosen) so only the opened document is downloaded and parsed; consider parsing in chunks or a worker for the two largest. | High |
| CR-S01-03 | Weak Design | Medium | src/App.tsx:160-163, 171-181, 185, 294, 408, 757 | Module-global state and refs are written **during render**: `setLockSettings(...)`, `setToolDocumentsQuery(...)`, `setAccessRoles(...)`, `setAzureEmails(...)`, `setToolMasterList(...)`, `pageDraws().begin(...)`, `gitData.current = {...}`, `onFetched.current = ...`. Under StrictMode double-render or a render React discards, these globals are still mutated, so lock settings, access roles and the Tool Validations master list that *write paths* read can come from a render that was never committed. | `src/App.tsx:160` `setLockSettings(capacityContext(store.state))`; `:171` `gitData.current = { available: …, load: … }`; `:757` `if (store.ready) pageDraws().begin(drawKey, Boolean(tour))`. `pnpm lint` reports `src/App.tsx:171:10` and `:185:12` `react(refs): Cannot access refs during render`. | Move these into effects (or pass the values as props/context) so no shared mutable state is written in the render phase. | High |
| CR-S01-04 | Improvement | Medium | src/store.ts:50, src/browserState.ts:90 | Every state change deep-clones the whole `AppState` (all fetched Azure work items included), and the debounced save clones it again before writing the complete state to IndexedDB. With tens of thousands of fetched items each edit costs two full copies plus a whole-state write. | `function update(mutator) { setState((current) => mutator(structuredClone(current))) }`; `const snapshot = structuredClone(state)` in `createStateWriter`; the save effect runs on every `state` change with a 200 ms debounce (`src/store.ts:28-41`). | Keep the fetched work items in a store of their own (or write them to a separate IndexedDB record) so an edit does not clone and rewrite the whole data set; or clone only the mutated branch. | High |
| CR-S01-05 | Improvement | Medium | src/menuLayout.ts:122, 128, 136 | `placementOf` calls `findGroup`, which rebuilds **and sorts** the whole group list on every call; `pagesOfGroup` calls `placementOf` twice inside its sort comparator, and `App` calls `placementOf` per menu entry, per Home link and per name row on every render. The menu therefore rebuilds the group list O(pages · log pages · groups) times per render. | `export const findGroup = (layout, id) => menuGroups(layout).find(…)` with `menuGroups` doing `builtInGroups.map(...)` + `Object.entries(...).filter(...).map(...).sort(...)`; `pagesOfGroup`: `.sort((a, b) => placementOf(layout, a.id).order - placementOf(layout, b.id).order || …)`; callers `src/App.tsx:574, 581, 587-589, 899, 929, 942`. | Compute the group map once per layout (memoize on the layout object) and pass placements into the sort instead of recomputing them per comparison. | High |
| CR-S01-06 | Weak Design | Medium | src/useMenuLayout.ts:16, 24, src/menuLayout.ts:256, 303-306, 311-313 | Page and group ownership — which decides page setup, row editing and dashboard building — is read from a **local-storage cache** of the shared layout when Git has not answered yet (`cached()` is the initial state and is used until `load()` returns). A value edited in local storage grants `owner` rights in the UI for setup, rows and dashboard building; only the Git token's own permissions stop the resulting writes. | `function cached(): MenuLayout | null { … localStorage.getItem(cacheKey) … }`; `useState<State>(() => ({ scope: '', layout: cached() ?? emptyLayout(), … }))`; `pageRights()` / `canBuildDashboard()` decide on `isPageOwner(layout, pageId, viewer.email)` with that same `layout`. | Treat the cached layout as display-only: until `loaded && fresh`, fall back to the roles-based rights (`viewer.can(...)`) for ownership decisions, as `readOnly` already does elsewhere (CON-101 fail-closed). | Medium |
| CR-S01-07 | Improvement | Medium | src/App.tsx:90, 112-121 | The lazy split of the settings dialog does not work: `components/PageSettings.tsx` is both statically imported (`PageSettingsButton`, `SettingGear`) and lazily imported (`SettingsDialog`) by `App.tsx`, so its code sits in the 899 kB shell chunk. The comment above the `lazy` block says the opposite. | Build output: `[INEFFECTIVE_DYNAMIC_IMPORT] src/components/PageSettings.tsx is dynamically imported by src/App.tsx but also statically imported by src/App.tsx, dynamic import will not move module into another chunk.` Comment at `src/App.tsx:112`: "Dialogs open on a click … so their code loads when first shown." | Move `PageSettingsButton` / `SettingGear` to their own module so the dialog really splits, and correct the comment. (The same warning is reported for `pages/OnDemandPage.tsx`, outside this slice.) | High |
| CR-S01-08 | Future Item | Low | vite.config.ts:22-35, dist/index.html:4 | The Content-Security-Policy is delivered only as a `<meta http-equiv>` tag, so it cannot carry `frame-ancestors`, and no `X-Frame-Options` is set anywhere: a page holding PATs and Git tokens in local storage can be framed by any site. `connect-src 'self' https:` also allows any https host (deliberate for on-prem servers). | `contentSecurityPolicy = ["default-src 'self' file:", … "frame-src 'none'", … "form-action 'none'"]` — no `frame-ancestors`; the built page shows the policy in a meta tag only. | Where the web app is hosted, send CSP (with `frame-ancestors 'none'`) as a response header; keep the meta tag for the desktop `file:` page. | High |
| CR-S01-09 | Weak Design | Low | src/components/BuildStatus.tsx:21, src/components/DesktopDownload.tsx:8, src/App.tsx:260 | Three different tests for "this is the desktop app": `window.location.protocol === 'file:'`, `window.azureDevOps` and `window.azureDevOps` again. In `pnpm dev:desktop` (the Electron window loads `http://127.0.0.1:5173`) `BuildStatus` shows the web "Force Update" and hides the real updater, while `DesktopDownload` hides the download links. | `const desktop = window.location.protocol === 'file:'` vs `if (typeof window !== 'undefined' && window.azureDevOps) return <p className="desktop-note">Desktop app</p>` vs `if (… || window.azureDevOps || …)`. | One helper (`isDesktop()`), used everywhere — preferably the bridge check, which does not depend on how the page is loaded. | High |
| CR-S01-10 | Improvement | Low | src/browserState.ts:19-30 | `validateBackup` casts `value as AppState` and then checks only the top level: `capacitySettings`, `resourceProfiles`, `releaseSourceSettings`, `tableDefaults`, `setupLinks`, `releasePlans`, `baselineRules`, `releaseScopes` are accepted with arbitrary contents, and the same function validates data read back from IndexedDB. Traced consumers in this slice normalise before use (`normalizeSetupLinks` keeps https only, `normalizeTableDefaults`, `normalizeReleaseSourceSettings`), so no injection path was found — but the guarantee rests on every consumer normalising. | `const state = value as AppState` followed by one long top-level predicate; `(state.capacitySettings !== undefined && (!state.capacitySettings || typeof state.capacitySettings !== 'object' …))`. | Validate these records field by field at the boundary (as `validAzureWorkItem` does) so no consumer has to be trusted to normalise. | Medium |
| CR-S01-11 | Bug | Low | src/App.tsx:399, 403 | `defaultStreams.find((stream) => stream.rule === 'tool')!` — a non-null assertion on a lookup by data. If the built-in Tool Validations stream is ever renamed or its rule changed, `toolStream.name` throws during `App`'s render and the whole app shows the ErrorBoundary screen (no page works). | `const toolStream = defaultStreams.find((stream) => stream.rule === 'tool')!` then `streamPatterns(store.state.releaseSourceSettings, toolStream.name)`; the only such stream is `src/streams.ts:22` `{ name: 'Tool Validations', source: 'azure', rule: 'tool', fuzzy: false }`. | Export the tool stream as a named constant from `streams.ts` (typed non-optional), or guard the lookup and degrade the Tool Validations features instead of failing the shell. | High |
| CR-S01-12 | Improvement | Low | src/components/Clock.tsx:7-14 | `Clock` (a 1 Hz `useNow(1000)` component) is exported but used nowhere; it ships in the shell chunk. Only `ThemeToggle` from this file is used (`src/App.tsx:21`). | `git grep -n "<Clock"` → no match; `useNow(1000)` appears only in this file. | Delete `Clock` (and its `localTimeZone`/`timeZoneLabel` use) or document where it is meant to be shown; keep `docs/SOFTWARE-COMPONENTS.md` in step. | High |
| CR-S01-13 | Improvement | Low | vite.config.ts:19-20, tests/csp.test.mjs:12 | A comment disagrees with the code: the CSP comment says the policy allows "the Microsoft sign-in in a frame", while the policy sets `frame-src 'none'` (and the test asserts `'none'`, with its own comment saying the sign-in is in the backlog). | `// … GitHub, Microsoft Graph); the Microsoft sign-in in a frame; no plugins …` next to `"frame-src 'none'"`. | Drop that clause from the comment. | High |
| CR-S01-14 | Improvement | Low | src/components/DesktopDownload.tsx:15, 18, 23 | The two installer links open in the same tab without `rel`, while the checksums link alone uses `target="_blank" rel="noreferrer"`; the dialog points to the release page for SHA-256 instead of showing the expected hashes, so a hand-downloaded installer is in practice never verified. (The in-app updater *does* verify — see "Verified" below.) | `<a className={…} href={desktopDownloads.windows}>` (no `rel`) vs `<a href={desktopDownloads.checksums} target="_blank" rel="noreferrer">`. | Use one link pattern (UI-STANDARDS) and show the current SHA-256 of each file next to it, read from the release's `SHA256SUMS*.txt`. | High |
| CR-S01-15 | Weak Design | Low | src/components/ErrorBoundary.tsx:9, 21 | Every caught render error is written to the browser console with its message and component stack, and the message is rendered on screen. Nothing in this slice puts a PAT into an error message, but the app's error strings carry URLs and server answers, so the console is an uncontrolled sink for whatever a lower layer puts in a message. | `componentDidCatch(error, info) { console.error('Render failed', error, info.componentStack) }`; `<p><strong>This view could not be drawn.</strong> {this.state.error.message}</p>`. Whether any thrown message can contain a token was **not verified**. | Log a fixed string plus the error name, and keep tokens out of error messages at the source (checked in the Azure/Git slices). | Low |

### Counts

- By severity: **High 1**, **Medium 6**, **Low 8** (15 total).
- By category: Open Item 1, Weak Design 4, Improvement 9, Bug 1, Future Item 1.

### Verified, no finding

- **Desktop updater (the slice's highest risk).** The download URL is a fixed constant, not fetched data
  (`src/desktopDownloads.ts:2-7`, `https://github.com/ponkritz/Test/releases/download/desktop-latest/…`), and nothing in
  this slice builds an installer URL from a manifest field. The in-app update path calls the Electron bridge
  (`src/components/BuildStatus.tsx:58-64` `updater.install()`), and the verification lives in
  `electron/desktop-update.cjs:20, 55, 66` — the manifest's `sha256` must match `/^[0-9a-f]{64}$/` and the stream is
  hashed and size-checked, with `throw new Error('The downloaded installer failed its checksum. Nothing was
  installed.')`; no fall-back installs on mismatch. No "install anyway" path exists in this slice. (`desktop-update.cjs`
  itself belongs to another slice and was only grepped, not read line by line.)
- **Web update path.** `src/appUpdate.ts:26, 34` fetch with `redirect: 'error'`, `credentials: 'omit'`,
  `cache: 'no-store'`, a 15 s timeout, strict `validateBuildInfo` and a build-id match against the served HTML before
  reloading; `updateUrls` refuses a non-http(s) app URL.
- **Markdown / docs rendering.** No `dangerouslySetInnerHTML` anywhere in `src` (`git grep` → no match). Documents are
  parsed to data and rendered as React elements; `linkTarget` (`src/markdown.ts:123-130`) accepts only `#anchor`,
  a bundled document name or `https://` — `javascript:` and `data:` links fall to `kind: 'none'` and render as text;
  images and video resolve only through `mediaUrl`'s bundled map (`src/docs/index.ts:53-57`). `SettingsSearch` renders
  matched text as children, no HTML.
- **CSP.** `tests/csp.test.mjs` checks the real `vite.config.ts`, and the built `dist/index.html` carries the policy as
  the first element of `<head>`, before the module script (checked in the build output above).
- **Secrets.** No PAT or token is written to the central state, the theme, `buildInfo` or the docs bundle. PATs stay in
  memory contexts (`src/App.tsx:447, 459, 462, 473, 665` and `listsEnv.patFor`) and in the per-server local-storage keys
  read through `loadServerPat`; `exportStateJson` (the backup button, `src/App.tsx:667`) exports `store.state`, which
  holds no token. No token reaches a URL, a log or a Git payload in this slice.
- **Prototype pollution.** `parseMenuLayout` builds fresh objects and only accepts ids matching
  `/^g-[a-z0-9][a-z0-9-]{0,37}$/` and `/^[a-z0-9][a-z0-9-]{0,39}$/`, so `__proto__` is rejected
  (`src/menuLayout.ts:38-39, 82, 90`); `readCollapsedNav` keeps strings only.
- **Listeners and timers.** Every `addEventListener`, `setTimeout`, `setInterval`, `ResizeObserver`, `MutationObserver`
  and bridge subscription in the slice is removed in its cleanup (`App.tsx:224, 257, 359, 557, 709-728`,
  `BuildStatus.tsx:30-36`, `GuidedTour.tsx:53, 78, 110`, `JobsIndicator.tsx:14-19`, `ProfileMenu.tsx:11-17`,
  `ZoomControl.tsx:21-31`, `Clock/ThemeToggle`, `store.ts:28-47`, `useNow.ts`).
- **Types.** `npx tsc -b` is clean; no `any`, no `@ts-` suppression and no `as any` in the slice. The one
  `as unknown as T` (`src/menuLayout.ts:349`) is inside the generic three-way merge and the result is re-parsed through
  `parseMenuLayout` (`:359`), so the cast cannot smuggle an invalid layout out.
- **Dependencies / workflow hygiene.** Runtime dependencies are only `react` and `react-dom`; every GitHub Action is
  pinned by commit SHA, `permissions` is `contents: read` at workflow level with per-job widening, and installs use
  `--frozen-lockfile`.
- **KNOWN-ISSUES re-checked for this slice.** KB-59 (CSP never exercised in the desktop `file:` app) — still open as
  written: `file:` is allowed in every directive, but nothing in the repository proves a desktop run. LIM-408 (the tour
  flag is per browser install) matches the code exactly (`src/guidedTour.ts:62-68`, `src/App.tsx:623-635`). KB-05 (an
  ErrorBoundary-contained throw) — the boundary is in place at `src/main.tsx:13`. KB-92's "read-only notice without
  *Set up roles* when the repository cannot be read" is as described (`src/App.tsx:951`).
- **CODE-REVIEW-BACKLOG re-checked for this slice.** CR-P1-08 / CR-PB-06 — **confirmed open here** (CR-S01-01). The
  other 11 entries concern Time Writing, Azure writes, SharePoint and closure rules, outside this slice; not judged.

## 3. Not covered

- `electron/desktop-update.cjs`, `scripts/desktop-manifest.cjs` and the rest of `electron/` were only grepped for the
  checksum path; they belong to another slice, so the updater's full redirect, path and temp-file handling is not judged
  here.
- `src/markdown.ts`, `src/components/Markdown.tsx`, `src/components/VersionHistory.tsx` and `src/download.ts` are the
  rendering and download path of `DocsPage` but are not in this slice; read enough to judge the injection question only.
- Runtime measurement of CR-S01-02, CR-S01-04 and CR-S01-05 (actual freeze and memory figures) was not done: the
  findings rest on the build output, the file sizes and the code paths, not on a profiler run.
- Whether any error message in the Azure/Git layers can contain a token (CR-S01-15) was **not verified**; it needs the
  Azure and Git slices.
