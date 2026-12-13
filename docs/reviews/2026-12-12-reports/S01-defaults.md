# S01 — App shell, routing, theme, home, docs page — Design Defaults review

Reviewer role: **Design Defaults** (`docs/reviews/README.md`). Read-only. Slice S01, 43 files.

## 1. Files read

| File | Coverage |
|---|---|
| src/App.tsx | read in full (1–1014, in three parts) |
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

Read for evidence only (outside the slice, not reviewed line by line): `src/access.ts` (rightsFor), `src/businessTime.ts`,
`src/planningLock.ts`, `src/pageLayout.ts`, `src/usageCounts.ts`, `src/useDataMode.ts`, `src/download.ts`,
`src/cloudSnapshots.ts` (snapshotDataKeys), `src/pages/SnapshotsPage.tsx`, `src/useGitStorage.ts` (saveSnapshot),
`src/format.ts`, `docs/REQUIREMENTS-SPECIFICATION.md`, `docs/UI-STANDARDS.md` §12, `README.md`,
`docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`, `docs/SOFTWARE-COMPONENTS.md`.

## 2. Defaults register

`location | what it sets | default value | documented value | verdict`

### First run, landing page and menu

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| src/homeTiles.ts:30-32 | start view | `tiles` (any other stored value → tiles) | NAV-46 "the tile view (the default)" | OK |
| src/homeTiles.ts:37 | start page | tiles → `home`; classic → `mydash` | NAV-42, NAV-46 | OK |
| src/App.tsx:491 | page on load | `startPageOf(loadStartView())` | NAV-42 | OK |
| src/App.tsx:533 | page when the viewer may not open the requested one | first page of `pages` they may open, else `admin` | not documented as a fallback | OK, silent but safe (no page is shown that the roles exclude) |
| src/App.tsx:532 | Home in classic view | not allowed (hidden) | NAV-46 "no Home in the menu" | OK |
| src/App.tsx:946 | page when View as starts | the viewer's own start page (`mydash` in classic) | NAV-42 "View as also starts on Home" | Minor mismatch in classic view (DEF-S01-07 register note; not raised separately — a classic-view person has no Home page at all) |
| src/access.ts:221 (read for evidence) | menu areas before any roles file | **every area visible**, no action allowed | CON-101 "every menu area stays visible, but no action is allowed" | OK — fail-open on visibility, fail-closed on writes, as approved |
| src/access.ts:133 | role of a person not listed | `Team Member` | CON-101 / access.json defaultRole | OK |
| src/pages/registry.ts:8-34 | pages in the menu | 20 pages; `kpitracker` `hidden: true` | NAV-53, registry comments | OK |
| src/pages/registry.ts:45 | menu groups and their order | Data Insights, My Work, I&D Board, Release Details, Other views, On-Demand, Data & governance, Settings | NAV-53 | OK (I&D Board shown only while it holds a page, App.tsx:926-927) |
| src/App.tsx:560 | collapsed menu headings | `[]` — every heading expanded | NAV-17/NAV-37 | OK |
| src/App.tsx:554 | folded (icon) menu | `false` — menu shown with names | UI-16 | OK |
| src/menuLayout.ts:49 | menu layout without a file in Git | `emptyLayout()` — every added page in On-Demand | PGB-03, useMenuLayout.ts:11-14 | OK |
| src/menuLayout.ts:127 | placement of a page that has none | type `table-insights`, group `on-demand`, order MAX_SAFE_INTEGER, icon `▦`, owners `[]`, **not hidden** | PGB-04 | OK — a page is visible by default; its right is the On-Demand area (CON-103), not its group's |
| src/menuLayout.ts:92 | group of a page whose group is unknown/gone | `on-demand` | PGB-04 | OK |
| src/menuLayout.ts:86,114 | `acceptsPages` of a built-in group | `false`, except `on-demand` → `true` | PGB-02 | OK (narrowest default) |
| src/menuLayout.ts:86,156 | `acceptsPages` of a custom group | `true` | PGB-02 | OK |
| src/menuLayout.ts:21,29,33 | page kind / icon / limits | `table-insights`, `▦`; maxGroups 30, maxOwners 50, maxGroupName 40, maxLayoutPages 300 | PGB-01, PGB-05, PGB-08 | OK |
| src/menuLayout.ts:95 | `hidden` | absent unless `=== true` in the file | PGB-19 | OK |
| src/menuLayout.ts:304,312 | rights without the roles file | `{ setup: false, rows: false, owner: false }`, `canBuildDashboard` false | CON-101 fail closed | OK |
| src/App.tsx:574 | added pages shown in the menu | only when the viewer sees `ondemand` and the page is not hidden personally or globally | PGB-04, MYD-08 | OK |
| src/components/PersonalLayout.tsx:56 | "Reset menu" | `{ pinned: [], hidden: [] }` | MYD-07 | OK |
| src/App.tsx:383-384 | On-Demand page opened | the stored id, else `onDemand.pages[0]` | OND-01 | OK (silent fallback) |
| src/App.tsx:522-523 | backlog view opened | stored tab, else `views[0]`, else the Time Writing view | NAV-32 | OK (silent fallback) |
| src/App.tsx:541 | Windchill export opened | `''` → the import page | CON-85 | OK |

### Home tiles

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| src/App.tsx:688-705 | tiles and their order | mywork, mydash, insights, I&D Board, release, planning, [resource-mapping], ondemand, [custom groups], records, admin, my | NAV-42, NAV-53, NAV-55, PGB-04 | OK |
| src/pages/HomePage.tsx:6 | links shown per tile | `6`, then "+n more" | NAV-43 "at most six shown" | OK |
| src/homeTiles.ts:24 | tile without a way in | dropped | NAV-43 | OK |
| src/pages/HomePage.tsx:13 | search box / expanded tiles | empty / none | NAV-44 | OK |
| src/App.tsx:690 | My Work badge | shown only when the person is known and items are loaded | NAV-43 | OK |

### Theme, appearance, zoom

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| src/theme.ts:7,22 | theme preference | `system` (follow the computer); any invalid stored value → system | UI-01, SET-30 | OK |
| src/theme.ts:11 | toggle order | system → light → dark → system | UI-01 "Auto → Light → Dark" | OK |
| src/theme.ts:18-23 | `?theme=` in the URL | applied once **and written to local storage** | UI-02 | OK |
| src/main.tsx:9 | when the theme is applied | before the first paint | UI-01 | OK |
| src/pageLayout.ts:5 (read for evidence; used by LookAndFeel) | page margins / border | 10 / 20 / 10 / 20 px, border on; range 0–64 | NAV-50 | OK |
| src/desktopZoom.ts:8 | desktop zoom | `{ auto: true, factor: 1 }` | UI-14 "Auto (on by default)" | OK |
| src/desktopZoom.ts:4,6 | zoom limits | hand: 50–200 % in 10 % steps; Auto: 67–100 % in 5 % steps, never zooming in | UI-14 | OK |
| src/desktopZoom.ts:5 | design size Auto fits | 1440 × 880 | UI-14 "about 1440 × 880" | OK |
| src/desktopZoom.ts:27 | a stored zoom with a missing `auto` | `auto: true` (`raw.auto !== false`) | — | OK (Auto is the safe default) |
| src/components/ZoomControl.tsx:24-25 | zoom on start / resize in the desktop app | recomputed from the window and **written to local storage** without a user action | UI-14 (Auto recomputes at start and on resize) | OK, but it is a silent first-run write (noted) |
| src/components/LookAndFeel.tsx:36 | the info text of Start view and menu | "Tiles open on Home **with the menu hidden**" | NAV-46: the tile view has "Home first in the menu" | **Wrong — DEF-S01-02** |

### First-run behaviour, seeded content

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| src/guidedTour.ts:58-59 | tour starts by itself | yes, when the flag is unset **and** Get started not dismissed **and** no required step done | TOUR-01 | OK |
| src/guidedTour.ts:54 | reading the flag | strict — only `"seen"` counts | TOUR-08 | OK |
| src/guidedTour.ts:5,66 | the one value the tour stores | `demand-planning-tour-v1` = `seen`, local only | TOUR-08, SM-478 | OK |
| src/App.tsx:623 | initial `tourPending` | computed with `requiredDone: 0` hard-coded, re-checked with the real count at :634 before the tour opens | TOUR-01 | OK |
| src/App.tsx:627,634 | tour writes | `markTourSeen()` only; no fetch, no Git write | TOUR-08 | OK |
| src/components/GuidedTour.tsx:23 | step shown first | step 1 of 15 (`tourSteps`) | TOUR-04, DOC-16 | OK |
| src/App.tsx:618,641 | Get started opens by itself | yes while a required step is open and it was not dismissed | NAV-33, NAV-39 | OK |
| src/App.tsx:646 | Get started after a fetch problem | opens once per failure, even after "Don't show again" | NAV-41 | OK |
| src/store.ts:9,20 | app state on a first run | `structuredClone(seedState)` | STO-02 | OK as a mechanism; **content: DEF-S01-01, DEF-S01-03** |
| src/seed.ts:3-42 | seeded content | 4 people (`*@example.invalid`), 4 activities, 4 efforts, 4 baselines, 1 period (2026-10, `planningLocked: true`), 1 release ("Sample Release A"), 3 masters | SET-12 "the seed state"; no requirement says it is marked as sample | **Not marked as sample — DEF-S01-01**; **dates fixed in the past — DEF-S01-03** |
| src/browserState.ts:76-84 | what a failed/absent read falls back to | IndexedDB → legacy localStorage (kept) → seed; **never a seed after a failed read** | STO-02, STO-03 | OK |
| src/store.ts:32-39 | browser save | 200 ms after a change | — | OK |
| src/App.tsx:512-518 | `?sample=1` in the URL | loads the synthetic Azure sample automatically, only when no work items are stored | **not documented** | **DEF-S01-04** |
| src/components/DataStatus.tsx:24 | what is offered with no data | "Fetch work items from Azure DevOps →" and "Load synthetic sample" (a click, never automatic) | FET, SET | OK |

### Data mode and scope before a connection exists

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| src/components/DataStatus.tsx:12,15 | status chip with nothing fetched | tone `neutral`, label "No data"; title "Nothing fetched yet" | FET-10, NAV-08 | OK |
| src/components/DataStatus.tsx:25 | sample marking | a standing warning notice while the Azure sample is loaded | — | OK — Azure sample data is distinguishable (`azureBacklogScope.sample`), unlike the seed (DEF-S01-01) |
| src/useDataMode.ts:22 (read for evidence) | Live \| Sample per added page | `live` | OND-63 "Live by default" | OK |
| src/components/ScopeChip.tsx:5-11 | what a setting's scope chip says | 5 fixed scopes; no default scope of its own (each caller names one) | SET-16 | OK |
| src/components/ScopeSwitch.tsx:9-15 | Team / Individual | no default of its own — taken from `usePersonScope` (outside the slice) | — | Not verified in this slice |
| src/App.tsx:265 | View as | `null` — nobody is viewed as | CON-89 | OK |
| src/App.tsx:276 | starter views | blocked with the sample, without Git or a work email, and in View as | SET-23 | OK |

### Update behaviour

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| src/components/BuildStatus.tsx:34 | desktop update check | quiet check 5 s after start, then **every 4 h**, by default, with no setting to turn it off | DSK-10, README:115 | Matches the documents; **no opt-out — DEF-S01-09 (Future Item)** |
| src/components/BuildStatus.tsx:38,58-64,85,87 | installing an update | **never by itself**: the notice offers Update now / Later; the install needs the dialog, the acknowledgement tick and "Download and install build n" | DSK-10, UPD-03 | OK — stated plainly: the desktop app does **not** download or install without being asked |
| src/components/BuildStatus.tsx:29 | dismissed build | `0` — the notice shows for any newer build | DSK-10 "Later hides it until a newer build appears" | OK |
| src/components/BuildStatus.tsx:33,43 | a failed quiet check | silent; shown only in the dialog | DSK-10 | OK |
| src/appUpdate.ts:26,34 | update request | `cache: no-store`, `credentials: omit`, `redirect: error`, 15 s timeout | UPD-05, NFR-03 | OK |
| src/appUpdate.ts:42-47 | reload block | blocked while busy / pending / unsaved without an export / not acknowledged | UPD-03 | OK |
| src/desktopDownloads.ts:2-7 | installer addresses | the fixed `desktop-latest` release of `ponkritz/Test` | README:112-113; constraint "only from the fixed desktop-latest release" | OK |
| src/components/DesktopDownload.tsx:9 | recommended installer | from the user agent; both always offered | — | OK |

### Time and time zone

| Location | What it sets | Default value | Documented as | Verdict |
|---|---|---|---|---|
| src/App.tsx:506 | header month | `utcMonthKey()` — the current month in **UTC**, once at mount | NAV-11, NAV-51 | Value OK; **frozen for the session — DEF-S01-06** |
| src/useNow.ts:4 | tick of freshness labels | 30 000 ms | — | OK |
| src/components/DataStatus.tsx:11 | `useNow` on the status chip | 30 000 ms | — | OK |
| src/components/Clock.tsx:8-12 | clock tick and zone | 1 000 ms, **local** time with the zone shown | NAV-51 "Times shown to the user stay in the viewer's own time zone" | Correct for NAV-51; **the component is never rendered — DEF-S01-05** |
| src/buildInfo.ts / src/appUpdate.ts:10-12 | build time shown | viewer's own zone, zone name shown | NAV-51 | OK |
| src/planningLock.ts:14-15,20 (re-check, outside the slice) | lock days | plan 5th, actuals 4th of M+1, both ending at **midnight UTC** (`endOfUtcDay`) | MON-06, MON-07, NAV-51 | OK — the slice's clock and month default agree with NAV-51 |
| src/App.tsx:224,257 | Git waits at start | 10 s (connection setup), 60 s (snapshots) | KB-38, GIT-55 | OK |
| src/App.tsx:149 | idle wait | `requestIdleCallback` with a 5 s timeout | GIT-55 | OK |

### Stored keys a first run can write (this slice)

| Location | Key | Written on a first run? | Verdict |
|---|---|---|---|
| src/theme.ts:3 | `demand-planning-theme` | only with `?theme=` | OK |
| src/homeTiles.ts:29 | `demand-planning-start-view-v1` | only on a switch | OK |
| src/guidedTour.ts:5 | `demand-planning-tour-v1` | yes, when the tour starts by itself | OK (documented) |
| src/App.tsx:147 | `demand-planning-menu-mini-v1` | only on a click | OK |
| src/App.tsx:560-561 | `demand-planning-nav-collapsed-v1` | only on a click; retired keys dropped on read (NAV-52/53) | OK |
| src/App.tsx:383,528 | `demand-planning-on-demand-page-v1` | only on a choice | OK |
| src/pages/DocsPage.tsx:11 | `demand-planning-docs-tab-v1` | only on a choice (also written by App.tsx:527 "User guide") | OK, DOC-08 |
| src/useMenuLayout.ts:15 | `demand-planning-menu-layout-v1` | yes, once the layout is read from Git | OK |
| src/components/BuildStatus.tsx:10 | `demand-planning-update-dismissed-v1` | only on "Later" | OK |
| src/desktopZoom.ts:9 | `demand-planning-desktop-zoom-v1` | yes, in the desktop app at start (Auto) | OK, noted |
| src/browserState.ts:13-16 | IndexedDB `demand-planning-data-v1` / legacy `demand-planning-mvp-v1` | yes — the **seed state** is persisted ~200 ms after start | see DEF-S01-01 |
| src/usageCounts.ts:6 (read for evidence) | `demand-planning-usage-v1` | no — **off by default**, removed when turned off | OK, NAV-45 |

No PAT, token, email or other secret is read or written by any file of this slice.

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S01-01 | Weak Design | Medium | src/seed.ts:3-42, src/store.ts:9,28-41 | A fresh install is seeded with **synthetic planning records that carry no "sample" marker**, and those records reach shared Git storage through the first LTE / PI Review snapshot. The Azure sample is marked (`azureBacklogScope.sample`, which makes `git.isSample` refuse every Git write); the seeded people, activities, efforts, baselines, periods, releases and masters are not, so nothing refuses or flags them. | `store.ts:9` `useState<AppState>(() => structuredClone(seedState))`; `browserState.ts:84` returns the seed for a new install; `store.ts:28-39` persists it. `seed.ts:6-9` people `owner@example.invalid`, `po-a@example.invalid`, `qe01/02@example.invalid`; `seed.ts:12-15` activities "Release verification", "Planning event"…; `seed.ts:33` release "Sample Release A". `src/cloudSnapshots.ts:20` `snapshotDataKeys = ['schemaVersion','people','activities','efforts','baselines','periods','releases','audits','masters', …]`; `src/useGitStorage.ts:964` `uploadSnapshot(config, token, freezeSnapshot(store.state, …))`; `src/pages/SnapshotsPage.tsx:67` "Save snapshot to Git". **Sequence:** install fresh → connect Git storage → Snapshots → "Save snapshot to Git" → the committed snapshot file in `lte-snapshots/` contains the four invented people with their e-mail addresses and the four invented activities, indistinguishable from real records. The same records go into every JSON backup (`src/download.ts:28`, reachable from the footer's Export JSON backup, App.tsx:667). | Mark the seed, e.g. a `seed: true` (or `sample: true`) field on the state that `freezeSnapshot`, `exportStateJson` and the Snapshots page read, and either refuse the snapshot or name the seed in the file and on the button; or ship an empty state and show the seed only on request (as the Azure sample is). | High |
| DEF-S01-02 | Bug | Low | src/components/LookAndFeel.tsx:36 | The Start view panel tells the person the tile view **hides the menu**. The code shows the menu in both views, and NAV-46 says the tile view has "Home first in the menu". The text describes the deferred future plan (KNOWN-ISSUES `OI-16`), not the build. | `LookAndFeel.tsx:36` `info="Tiles open on Home with the menu hidden; Classic opens on My dashboard with the menu."` vs `App.tsx:895` `{startView === 'tiles' && <div className="nav-section nav-home">…'Home'…}` — the whole `<aside className="sidebar">` (App.tsx:892) is rendered for both views, and NAV-46 (requirements:318) reads "the **tile view** (the default) opens on Home (NAV-42) **with Home first in the menu**". `docs/KNOWN-ISSUES.md:233` `OI-16 … in the tile view, hide the side menu on every page … deferred by the product owner` — still open. | Change the text to describe what the build does ("Tiles open on Home, which is first in the menu; Classic opens on My dashboard and has no Home"). | High |
| DEF-S01-03 | Bug | Low | src/seed.ts:12-34 | The seeded defaults are **dated in the past and start locked**: a fresh install (or "Reset synthetic MVP data", SET-12) gets the single period `2026-10` with `planningLocked: true` and a planning deadline of 2026-09-30, and baselines effective from 2026-09/10. Today is 2026-12-07, so the only period a new install has is a closed month two months back. | `seed.ts:30` `{ month: '2026-10', planningDeadline: '2026-09-30T23:59:59.000Z', actualsDeadline: '2026-11-05T23:59:59.000Z', planningLocked: true, actualsLocked: false, … }`; `seed.ts:24-27` baselines `effectiveFrom: '2026-10-01'` / `'2026-09-01'`; `seed.ts:12-21` activities and efforts in `2026-10`. Reached by any fresh install (`store.ts:9`) and by `store.ts:61-65` `reset()`. | Derive the seeded month from the current UTC month, or ship no period at all so the month is open; if the fixed dates are deliberate demo data, say so on the data (see DEF-S01-01). | High |
| DEF-S01-04 | Open Item | Low | src/App.tsx:512-518 | `?sample=1` in the address silently loads the synthetic Azure sample on start. It is a default-changing switch that appears in no document (`README.md`, `docs/REQUIREMENTS-SPECIFICATION.md`), unlike `?theme=` (UI-02). | `App.tsx:512` `const sampleRequested = useRef(new URLSearchParams(window.location.search).get('sample') === '1')`; :516 `if (!(store.state.azureWorkItems?.length)) void azure.loadSampleData()`. A link `…/?sample=1` opened on a browser with no stored work items puts the app into sample mode with no confirmation. (It cannot replace stored items — the guard at :516 — so no data is lost.) | Document the switch (a requirement row and README line) or remove it in favour of the "Load synthetic sample" button that already exists (`DataStatus.tsx:24`). | High |
| DEF-S01-05 | Open Item | Low | src/components/Clock.tsx:7-14 | The `Clock` component — with its 1 s tick default — is **never rendered anywhere**, while `docs/SOFTWARE-COMPONENTS.md` describes the file as the "Header clock in the viewer's time zone". The header has no clock (NAV-08 lists its contents and no clock among them). A document disagreeing with the code. | `grep -rn "Clock" src` returns only `Clock.tsx:7` (the definition) and the two `import { ThemeToggle } from './components/Clock'` lines (`App.tsx:21`, `src/standalone/ViewerApp.tsx:5`); no `<Clock`. `docs/SOFTWARE-COMPONENTS.md:130` `| Clock | src/components/Clock.tsx | Header clock in the viewer's time zone and the theme toggle button.` `docs/REQUIREMENTS-SPECIFICATION.md:281` (NAV-08) lists the header's contents without a clock. | Remove the dead component (and its 1 s interval) and correct the SOFTWARE-COMPONENTS row to "the theme toggle button", or render the clock if it is wanted. | High |
| DEF-S01-06 | Weak Design | Low | src/App.tsx:506 | The default header month is read **once at mount** and never re-evaluated, so an app left open across a UTC month boundary keeps showing the previous month as "the current month". The desktop app is typically left open for days. | `App.tsx:506` `const [month, setMonthNow] = useState(() => utcMonthKey()!)` — the initialiser runs once; nothing re-runs `utcMonthKey()`. NAV-11 (requirements:284) "shall default to the current month in UTC … the same month for every viewer". A session started on 31 October 23:50 UTC still defaults to October on 1 November. | Re-check the UTC month on a timer or on window focus and move the default month on while the person has not chosen one. | High |
| DEF-S01-07 | Bug | Low | src/docs/index.ts:26-48 | The Documentation tabs do not match DOC-01: **Release notes is the 4th tab** instead of near the end, and **UI standards** and **Code review backlog** are shown as tabs although DOC-01's list omits them. | `docs/index.ts:30` `{ file: 'RELEASE-NOTES.md', label: 'Release notes' }` is the fourth entry; :45-46 `CODE-REVIEW-BACKLOG.md`, `UI-STANDARDS.md`. DOC-01 (requirements:1036): "User guide (first…), Quick start (second…), Validation package, Requirements, Traceability matrix, Test plan, Verification plan, UAT plan, Known issues, Software components, Security assessment, DFMEA, Development process, Azure DevOps setup, Project plan, CP release reporting brief, SWBOM, Release notes, Configuration management." — 19 named, 21 bundled, and Release notes last there. (DOC-15's "Version history right before Release notes" is met, `DocsPage.tsx:30`.) | Either bring DOC-01's list and order in line with `src/docs/index.ts`, or re-order the array; one of the two is wrong and the register must be able to tell which. | High |
| DEF-S01-08 | Improvement | Low | src/ownedMenu.ts:12 + src/menuLayout.ts:66,95 | A save made through `ownedMenu` for a page that has **no placement yet** writes `order: Number.MAX_SAFE_INTEGER`, which the parser clamps to 100000 on the way back; the page silently becomes "placed" with a real order instead of keeping the documented "in name order after the placed ones". | `ownedMenu.ts:9` `const current = placementOf(menu.layout, pageId)` → for an unplaced page `order: Number.MAX_SAFE_INTEGER` (`menuLayout.ts:127`); :12 writes that order into the layout; `useMenuLayout.ts:40` serialises it (`menuLayout.ts:109` writes `order: page.order`); `menuLayout.ts:66` `number()` clamps to `Math.min(100000, …)`, so the file round-trips to `order: 100000` and `placementOf(...).placed` becomes true. | In `ownedMenu`, keep the order out of the written placement when the page was not placed (or clamp with the same `number()` rule before writing), so an embedded tab's save does not change the page's menu order. | Medium |
| DEF-S01-09 | Future Item | Low | src/components/BuildStatus.tsx:30-36 | The desktop app checks GitHub for a new build 5 s after start and every 4 hours **with no way to turn it off**. The behaviour matches DSK-10 and README:115, and it never installs anything by itself, but there is no setting for a user on a metered or restricted network. | `BuildStatus.tsx:34` `const first = window.setTimeout(quietCheck, 5000), timer = window.setInterval(quietCheck, 4 * 60 * 60 * 1000)`; the only user control is "Later" (`:38`), which hides the notice for that build (`dismissedKey`) but does not stop the checks. | Consider a "Check for updates automatically" switch in Look & feel (default on), so the only outbound request the desktop app makes without being asked can be turned off. | High |

### Severity counts

| Severity | Count |
|---|---|
| Critical | 0 |
| High | 0 |
| Medium | 1 |
| Low | 8 |

### Category counts

| Category | Count |
|---|---|
| Bug | 3 |
| Open Item | 2 |
| Weak Design | 2 |
| Improvement | 1 |
| Future Item | 1 |

## 4. Re-checked register entries

| Entry | Touches | Re-checked result |
|---|---|---|
| `KNOWN-ISSUES` OI-09 — "Reset synthetic MVP data" has no confirmation and no audit (marked Closed) | src/store.ts:61-65 | **Confirmed closed.** `src/components/AzureConnections.tsx:379` asks with `window.confirm` before calling `onResetDemo`; `store.ts:62-64` writes an audit row ("Reset", actor `u-owner`) into the new state. |
| `KNOWN-ISSUES` OI-16 — future plan: hide the side menu in the tile view (marked Open) | src/App.tsx:892-938, src/components/LookAndFeel.tsx:36 | **Confirmed still open** — the menu is shown in the tile view. The settings text already describes the unbuilt plan: DEF-S01-02. |
| `KNOWN-ISSUES` LIM-408 — the tour's flag is per browser/install, not per person; where storage cannot be written the tour starts at most once per visit | src/guidedTour.ts:62-68, src/App.tsx:623-635 | **Confirmed accurate.** `markTourSeen` swallows the storage error (`guidedTour.ts:67`), and `tourPending` is per page load, so the tour starts again on the next visit. |
| `CODE-REVIEW-BACKLOG` CR-PB-07 — "default Actual cutoff the fifth of the following month; the active rule defaults to the fourth and uses client-local time" | NAV-51 check asked for in the brief | **Not a finding in this repository.** `src/planningLock.ts:14-15` plan lock day 5, actuals lock day 4 of M+1, exactly as MON-06/MON-07 (requirements:539-540) approve; `planningLock.ts:20` uses `endOfUtcDay` (`businessTime.ts:39` `T23:59:59.999Z`), so the client-local part is gone. The slice's own time defaults agree: `App.tsx:506` uses `utcMonthKey()`, and `Clock.tsx` shows local time only as a display, which NAV-51 explicitly allows. |

## 5. Not covered

- **`src/components/ScopeSwitch.tsx` defaults**: the Team / Individual default and the person it starts on come from
  `usePersonScope` (not in this slice); the file itself carries no default. Not verified.
- **`src/components/BuildStatus.tsx` desktop side**: the `window.desktopUpdate` bridge (whether the installer is really
  taken only from `desktop-latest` and its SHA-256 verified) lives in the desktop main process, outside this slice. The
  renderer never downloads anything itself. Not verified here.
- **`src/pages/DocsPage.tsx` rendering defaults** (the Markdown renderer's own defaults, DOC-03/DOC-05) are in
  `src/markdown.ts` and `src/components/Markdown.tsx`, outside this slice.
- **`src/dashboardAppCore.ts`** is a re-export file only; the defaults of the three modules it re-exports
  (`useDashboardPage`, `dashboardPages`, `dashboardHours`) are outside this slice.
- **Visual defaults** (colours, tones of the Home tiles, `BrandMark` size 22, `menuPlace` edge 8 / gap 4,
  `GuidedTour` margin 8 / gap 12): judged only against UI-STANDARDS §12's rule that a default is visible and consistent;
  no contrast or layout measurement was made (that is the UI/UX reviewer's slice).
- `pnpm test` / `npx tsc -b` were **not** run: no finding here needed them (each is proved from the code and the
  documents).
