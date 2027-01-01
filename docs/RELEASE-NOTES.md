# Release notes

Version history of the I&D Quality Demand Planning app, newest first. Every merged change bumps the version in `package.json` and adds its entry here, in the same pull request (CI-09; [CONFIGURATION-MANAGEMENT.md](CONFIGURATION-MANAGEMENT.md) §4): **major** for a change that breaks existing data, shared setup files or the way users work; **minor** for a new or changed feature; **patch** for a fix, a dependency update or documentation only. `pnpm test` fails when the newest version here is not the version in `package.json`. CI tags each version `vX.Y.Z` on its merge commit and publishes its GitHub release with the installers and this entry (CI-10); the build number of a version is the CI build of that merge (shown in the app under Force Update, and in `latest.json`). Open bugs and accepted limitations of every version are in [KNOWN-ISSUES.md](KNOWN-ISSUES.md); the third-party components of every version are in [SWBOM.md](SWBOM.md).

## v17.3.0 — 2027-01-01

**Changed**
- **Test application synchronization** — bring in the current app, workflow and documentation updates from Test v23.37.0 while retaining DemandPlanning release identity and release history (NAV-117, DOC-15, PGB-98).

NAV-117, DOC-15, PGB-98.

Author: Codex.

## v17.2.1 — 2026-12-24

**Fixed**
- **Version history pull requests** — show, search and export every pull request listed for a release; keep history checks independent of another repository's release count (DOC-15; TC-DOC-05, TC-DOC-13).

DF-1743; TC-DOC-05, TC-DOC-13.

Author: Codex.

## v17.2.0 — 2026-12-24

**Changed**
- **Latest Test sync** — bring in the current app, documentation and CI updates, including folded filter rows, KPI layout defaults, shared Epic selection and change-scoped E2E runs (UI-49, UI-55, UI-85, UI-86, UI-87, CI-24).

TC-UI-67, TC-UI-68, TC-DOC-05.

Author: Codex.

## v17.1.0 — 2026-12-24

**Added**
- **Version history authors** — show the GitHub accounts that merged each release’s pull requests, with search and export (DOC-15; TC-DOC-05).
**Fixed**
- **Table heading alignment** — match comfortable table heading insets to the values below (UI-43; TC-DOC-05).

## v17.0.3 — 2026-12-24

**Fixed**
- **Get started email detection** — ask for the actual Azure DevOps project and PAT when an older sample-project token was saved before setup (NAV-39; TC-NAV-39).

PR #59.

## v17.0.2 — 2026-12-24

**Fixed**
- **Get started email detection** — retain an Azure DevOps PAT entered before Git for its project organization, read more identity formats, and distinguish connection errors from token errors (NAV-39, NAV-41; TC-NAV-39, TC-NAV-41).

PR #58.

## v17.0.1 — 2026-12-23

**Fixed**
- **Version history** — show and search all pull requests for a release and use DemandPlanning history in the browser test (DOC-15; TC-DOC-05).

PR #57.

## v17.0.0 — 2026-12-23

**Changed**
- **Demand Planning app** — copy the current Test app into DemandPlanning, including Description in My dashboard (MYD-16). The separate Tool Validation Package view is removed.

## v16.3.0 — 2026-12-22

**Changed**
- **Table column options** — use the shared Column options experience across supported tables, including rearranging, resizing, visibility, wrapping and density controls (UI-76).
- **Pulse Check comparisons** — align cumulative totals with monthly release counts and support comparable period views (QV-128, QV-129, QV-130, QV-131).
- **Records and sample data** — add records ownership/history improvements and sample-data safeguards (REC-29, REC-30, REC-31, REC-32, REC-33, REC-34, REC-35, SMP-05, SMP-06).

TC-UI-68, TC-SMP-03.

## v16.2.1 — 2026-12-21

**Fixed**
- **Validation documentation and SBOM** — include the Tool Validation Package UAT case and regenerate the component inventory after the Electron update (DOC-18, CI-04).

## v16.2.0 — 2026-12-21

**Added**
- **Download the figures in Excel** — create editable Pulse Check period workbooks with source data and summaries (QV-105).
- **Team Capacity** — view capacity for a PI or date range (CAP-91).
- **IEN Pulse Check source** — count IEN releases from configured Epics as well as Windchill (STR-32).
- **Concept answers** — answer area-concept questions using the build's local documentation (HLP-17).

## v16.1.0 — 2026-12-21

**Added**
- **Connection presets from Git storage** — load and save shared connection presets without storing credentials (CON-160).
- **Stream mapping auto-refresh** — load newer stream configuration and exports as they become available (GIT-60).

## v16.0.1 — 2026-12-19

This DemandPlanning release includes pull requests #49 and #50 together.

**Fixed**
- **Ask the app feature lookup** — exact feature labels from release history now resolve to the current requirement before similarly worded page actions (HLP-13).

TC-HLP-13.

PR #49.

**Fixed**
- **Edit selected rows on On-Demand pages** — carry the source feature label into DemandPlanning's release history so Ask the app resolves it to the current requirement (OND-160…OND-163).

TC-HLP-13.

PR #50.

## v16.0.0 — 2026-12-19

**Changed**
- **Sync the current Test release bundle** — bring over the current backlog, Insights, Team Capacity, PI Review, page and settings updates, including the updated Digital Platform Epic handling (STR-25, KB-355). Keep the Tool Validation Package as a separate Documentation view (DOC-18) and retain the DemandPlanning version and repository identity.

NAV-65, STR-25, KB-355, DOC-18.

PR #48.

## v15.7.0 — 2026-12-18

**Added**
- **Ask the app** — answer questions from the current build’s bundled documentation in the browser (HLP-01…HLP-10).
- **Documentation phases** — group project documents by the validation package’s V-model phases (DOC-18).

DF-1587, DF-1596, SM-771; TC-HLP-05, TC-HLP-07, TC-HLP-09, TC-DOC-08.

PR #47.

## v15.6.0 — 2026-12-18

**Changed**
- **On-Demand page rights** — each page has owners and configurable contributors. Contributors may manage only the rows they added when that access mode is selected; owners manage the full page, its columns and insights. Page owners can change these rights from the page menu (PGR-01…PGR-05).

DF-1586, SM-770, LIM-716; TC-PGR-01, TC-PGR-02, TC-PGR-03.

## v15.5.0 — 2026-12-18

**Added and changed**
- **App address and desktop updates** — let the Tool Owner redirect the app to its new web address and repository; keep DemandPlanning as this repository's built-in update source (MOV-01…MOV-06).
- **Design defaults and dialogs** — add editable table, chart and pop-up defaults with live previews, optional alternating row colors and unsaved-change prompts (UI-45…UI-51).
- **Broadcasts, insights and navigation** — support assigned broadcast tasks and links to menu pages, configurable Insights rights, and Home shortcuts for adding page rows (BRD-13…BRD-21, RIN-01…RIN-03, NAV-62, KB-347).
- **Records, connection cleanup and fetch feedback** — open record forms in drawers, clarify failed connection refreshes, consolidate duplicate connections and load release code on demand (REC-18, CON-156…CON-158, FET-26…FET-27, NFR-08).

DF-1573…DF-1581, DF-1583…DF-1585, DF-1588; SM-763…SM-769, SM-772; LIM-710, LIM-712, LIM-713, LIM-715, LIM-718; TC-BRD-10…TC-BRD-14, TC-RIN-01…TC-RIN-04, TC-NAV-61, TC-FET-15, TC-CON-128, TC-UI-41…TC-UI-46, TC-REC-19, TC-MOV-01…TC-MOV-03.

## v15.4.0 — 2026-12-18

**Added**
- **Home shortcuts and broadcast notices** — add the latest Test navigation shortcuts and time-limited admin notices (PGB-40, NAV-60…NAV-61, BRD-01…BRD-12).
- **Interoperability release counts** — use the current document-title counting rule and remove the earlier release-tree interpretation (QV-103…QV-104).
- **Dependency and security updates** — sync the tested package updates from `ponkritz/Test`.

DF-1549, DF-1560…DF-1563, DF-1570…DF-1571, SM-760…SM-761; TC-QV-93, TC-BRD-01…TC-BRD-09, TC-PGB-31, TC-NAV-60.

## v15.3.0 — 2026-12-17

**Added**
- **My Dashboard** — personal tabs and insights now use work assigned to the current user (MYD-37…MYD-44).
- **Period comparisons and PI reporting** — previous-period and year-over-year comparison, PI/date-range release pages, and a PI Summary dashboard over the available data sources (QV-84…QV-86, QV-101…QV-102, PIS-14…PIS-19).
- **Simple Table charts** — choose columns, filter, sort and limit rows (CHT-84…CHT-89).

**Changed**
- **Interoperability release reporting** — refined release-tree naming, counting and the Release Notes completion rule (QV-97…QV-100).
- **PI Review** — Learnings and Struggles include every reviewed Feature (PIR-297).

DF-1526, DF-1530…DF-1548; SM-746…SM-753; TC-MYD-22…25, TC-QV-84…92, TC-CHT-73…79, TC-PIS-22…27, TC-PIR-407.

## v15.2.1 — 2026-12-17

**Fixed**
- **DFMEA summary** — update the reported failure-mode count to match the current table (DFMEA-DPH-001).

## v15.2.0 — 2026-12-17

**Added**
- **Interoperability release reporting** — count releases from the release tree and show the counted status and date range in Pulse Check (QV-90…QV-96).

**Changed**
- **Release completion** — use QA/QE-signed Release Notes or Verification Reports and limit supported documents to Documents, Artifacts, and Artifact Reviews (QV-98).
- **Stream naming** — show S&S IT as Service Platform across reports while keeping its stored key unchanged (STR-15).

**Fixed**
- **PI Review Insights** — include each month touched by the PI dates and count only the dates within the PI (PIS-13).
- **CI setup** — remove an unreachable Microsoft apt source before installing Chromium dependencies (CI-12).

DF-1520, DF-1521, DF-1525, DF-1527, DF-1528, DF-1533; TC-QV-75, TC-QV-79, TC-QV-81, TC-QV-83, TC-STR-16, TC-STR-17, TC-PIS-21.

## v15.1.0 — 2026-12-17

**Added**
- **Pulse Check periods and release insights** — date-range and PI periods, counted-release tables, and counted releases as a dashboard data source (QV-77, QV-80…83).
- **Release and stream views** — release count filters, clearer monthly Windchill reporting, and configurable stream roles.

**Changed**
- **Tool Validations** — improved source and column setup, validation entry states, and compact page layout (TVL-55…64).
- **PI Review** — clearer team/release identifiers and closure behavior (PIR-295, PIR-296).

DF-1523, DF-1524, DF-1480…DF-1489; SM-740…SM-744; TC-QV-65…69, TC-TVL-71…74, TC-PIR-406.

## v15.0.0 — 2026-12-17

**Changed**
- **PI Review Meeting** — updated default meeting flow, team dividers, per-team release and closure slides, discussion topics, tool insights, per-Epic slides, and actions from any slide (PIR-246…294).
- **Insights and reporting** — added PI Review insight slides and refinements to built-in reporting and dashboard presentation.
- **Maintenance** — synchronized source updates and dependency fixes through Test v21.0.0.

DF-1353…1364; SM-698…703; TC-PIR-385…404.

## v14.0.0 — 2026-12-15

**Added**
- **Formula columns** — authorized users can add shared formulas to Azure DevOps query tables and Release tables, preview the results, and use them in sorting, search and CSV exports (QFC-01–QFC-17).
- **Tool Validations columns** — the Tool Owner and co-owners can configure master-list columns, including source mappings, allowed values and calculated fields (TVL-44–TVL-50).

**Changed**
- **Breaking Tool Validations file change** — the first save, including an automatic merge by an authorized user, upgrades `tool-validations.json` to schema 2. Older clients cannot read schema 2, so update all clients before saving the master list (TVL-46, LIM-583).
- **Tool Validations sources** — sources have separate Table and Source tabs for their rows, mapping and merge controls (TVL-51–TVL-54).
- **PI Review Meeting** — General / Misc is excluded from the full deck by default and can be included in Groups setup (PIR-275–PIR-278, SET-56).
- **Dashboard and Release Details** — My hours uses the Team Capacity columns, Release Details streams can be pinned, and QMS-0025 columns in Releases share a tint (MYD-33–MYD-36, QV-74).

## v13.2.0 — 2026-12-15

**Changed**
- **PI Review Meeting** — the main meeting includes question and action slides, focus areas, and the team's action list. Authorized conductors can save actions to Git. The separate PI Review Testing preview is retired, and its links open PI Review (PIR-255–PIR-262).
- **PI Review filters and meeting setup** — filter Features by review status and the Summary by person and review status. Features in New are excluded from PI Review and its meeting counts. Dates and reminders are grouped in setup, and full meeting decks can show group dividers above per-person sections (PIR-249–PIR-254, PIR-270–PIR-274).
- **Tool Validations master list** — new and changed tools from eligible sources merge automatically. Source removals still use the explicit merge action (TVL-41–TVL-43).
- **Shared controls and tabs** — filters, toolbars and buttons use a consistent height, and tabs have a distinct selected state and focus ring (UI-42–UI-44).

**Added**
- **Formula date functions** — On-Demand formula columns support date construction, extraction, month offsets, month ends, and elapsed date units (OND-152).

**Fixed**
- **Risks slide** — long risk text wraps in the deck (PIR-204, KB-297).

## v13.1.0 — 2026-12-14

**Changed**
- **Between Sprints** — when today falls outside every Sprint, eligible forms and jobs use the last Sprint that ended within 30 days. Some creation forms also offer the next dated Sprint. Jobs recheck the Sprint before writing (NAV-59, KB-295).
- **PI Review completion reminder** — eligible Admins and Tool Owners now see the completion pop-up alongside Scrum Masters (PIR-230).
- **PI Review Meeting slides** — configure the Epics and exclusion tag for repeat carry-overs, see Completed and Supported release counts by stream and month, and see discussion topics grouped by person for Features marked Discuss during Meeting (PIR-239–PIR-248).

## v13.0.0 — 2026-12-14

**Changed**
- **New Feature and ad-hoc Time Writing** — choose the Parent Epic first, then complete the Feature, acceptance criteria, User Stories and Time Writing on one page. A monthly Task is created only when that month has entered or default hours. An ad-hoc Task created after the planning lock can receive its Original Estimate at creation, and that estimate contributes to plan totals (BKL-63–BKL-67, DPF-17, DPF-18, MON-26).
- **People & access** — changes save directly to Git along with their change log. Authorized users can read a person's History or filter the shared Change log, and a Tool Owner can fill it from Git history (PAL-01–PAL-12).
- **Forms** — required fields are marked consistently and show feedback when left empty (UI-41).

**Added**
- **Ad-hoc reporting** — Time Writing, Team Capacity and My dashboard show ad-hoc planned and actual hours and their share where applicable (ACT-53, CAP-86, MYD-32).
- **PI Review** — Scrum Masters see review completion and pending counts before the meeting. Full meeting decks start with a confirmation of the agenda and groups (PIR-230–PIR-238).
- **On-Demand formula columns** — build and preview formulas using other columns in the same row. Formula results support sorting, filtering, export and published HTML (OND-145–OND-151).

**Fixed**
- **Slides and record controls** — sanitize slides before displaying them, retain keyboard focus when reordering preview slides, and preserve dropdown values when pasting or renaming (PIR-189, PRT-15, PRT-17, RCF-03, RCF-22).

## v12.2.0 — 2026-12-13

**Added**
- **PI Review Meeting tools** — show the tools validated in the PI, counts by source, and upcoming expiries (PIR-227, PIR-228).
- **Tool Validations sources** — open each source in its own tab and create a manual-list table when adding a source. The master list adds tools through sources and removes sourced tools when they are no longer present in any Tool List source (TVL-37–TVL-40).

**Changed**
- **Home and navigation** — QMS-0025 sits below Home and My dashboard moves to My work. Sidebar headings, Home links and record buttons have updated styling (NAV-58).
- **Web and desktop runtime** — render through Preact compatibility to reduce the first download. Desktop installer builds are enabled separately with `BUILD_WINDOWS_INSTALLER` and `BUILD_MACOS_INSTALLER` (NFR-10, CI-14, CI-15).

**Fixed**
- **PI Review data and drafts** — preserve preview notes typed while Git loads. Review checks use fresh Git folders, retry records that could not be verified or saved, and retain an Azure DevOps read path when a stored review file cannot be used (PRT-12, PRT-15, PRT-20, DSC-05, DSC-08, DSC-09).
- **Write checks and failed saves** — apply field-specific Azure DevOps permissions and period locks when writing hours. Meeting saves require current access roles from Git. Failed Git saves stay in the queue for retry (CON-94, CON-101, CON-105, MON-25, TC-PIR-200, GIT-17, GIT-27).
- **Record number fields** — accept plain decimals and reject unsupported numeric formats before saving (RCF-04, KB-282).

## v12.1.0 — 2026-12-11

**Added**
- **PI Review meeting date and follow-up** — set the meeting date in PI Review setup. Review reminders continue until the day before the meeting. Afterward, people can move Features they marked Yes in their review, along with their open User Stories, to the PI specified in the review (PIR-218–PIR-222).
- **PI Review Summary** — see completion totals, pending reviews by person, and time to the meeting. Authorized users can set up shared charts (PIR-223–PIR-226).
- **PI Review Testing preview** — open the full PI Review Meeting with added question and action slides, focus areas, and an action list. The preview keeps its own arrangement and actions and supports PowerPoint and HTML downloads (PRT-01, PRT-10–PRT-21).

**Fixed**
- **Moves to between PIs** — suggest the next dated PI when today falls between two dated PIs (PIR-25, KB-270).
- **Dependencies** — updated compatible build and desktop packages.

## v12.0.1 — 2026-12-09

**Changed**
- **PI Review reminder** — the pop-up shows how many Features need review, the PI closure date and the days remaining. Choose Later or Open My PI Review (PIR-214, TC-PIR-296).

## v12.0.0 — 2026-12-09

**Added**
- **Risks, Improvements and AI Initiatives** — records support shared Insights, table layouts and row ordering, adaptive titles, and dropdown examples entered directly or pasted. Managers can create an Azure DevOps Feature with optional action items from an improvement or AI initiative (REC-10–REC-17, RCF-15–RCF-22, RFE-01–RFE-08, UI-40).
- **PI Review reminders and filtering** — people with assigned Features still awaiting review see a reminder when their PI is nearing closure. My PI Review adds a review status filter (PIR-212–PIR-217).
- **DP milestone Sprints** — the Admin panel shows when the job last ran and when it can run again on the current device (DMS-22, DMS-23).

**Changed**
- **Breaking record file changes** — some new record settings and values use file formats that older clients cannot open. Update web and desktop clients before saving adaptive titles, dropdown examples, shared order or charts, or linked Feature settings (REC-17, RCF-09, RCF-20, RFE-08).
- **Access for people with several roles** — a permission allowed by any of their roles takes effect. To withhold a permission, remove or deny it across all roles the person holds (CON-94, CON-104, CON-130, LIM-510).
- **Windchill model releases** — use the same date and source rules as S&S IT, with configurable release-folder depth and diagnostics when no model releases are counted (CMR-13–CMR-21).

**Fixed**
- **Build and test dependencies** — updated compatible dependencies and made the GitHub mock and fetch timestamp checks deterministic (TC-GIT-28, TC-SPD-16).

## v11.0.0 — 2026-12-08

**Added**
- **Risks, Improvements and AI Initiatives** — dedicated pages and recording forms with shared Git storage, role-based management, searchable records and configurable fields (RSK-01–RSK-11, IMP-01–IMP-06, AII-01–AII-07, REC-01–REC-09, RCF-01–RCF-14).
- **PI Review** — shared review files are organized by PI and person. My PI Review adds a State filter. Meeting decks include per-person Learnings and Struggles, open risks, and repeat carry-over and long-running Feature reporting (DSC-01–DSC-14, PIR-201–PIR-207, PIR-211).
- **Content / Model Releases** — model releases identified from the S&S IT Windchill export appear with Content releases. PI meeting release totals include the mapped Windchill and model releases once (CMR-01–CMR-12, PIR-208–PIR-210).

**Changed**
- **Breaking record format change** — saving field definitions migrates the affected Risks, Improvements or AI Initiatives file to schema 2. Earlier app versions refuse that file. Update all clients before saving field definitions (RCF-01, RCF-09).
- **Desktop builds** — repositories build and publish installers when `BUILD_INSTALLERS` is `true`. CI still checks that the desktop app starts when installer publishing is disabled (CI-14, CI-15).
- **Startup and meeting settings** — more screens and actions load on demand to reduce the first download. Saved meeting presentation settings retain their full configuration, and Discussion reads skip work items whose source reports no comments (NFR-08, PIR-200, PIR-205).

## v10.10.1 — 2026-12-07

**Changed**
- **GitHub Actions** — updated the checkout, Node and pnpm setup, artifact upload and download, and GitHub Pages setup actions used by CI. The workflows pin each action to its commit SHA (CI-09–CI-12).

## v10.10.0 — 2026-12-07

**Changed**
- **DP milestone closure** — eligible PRD, SFV and DT User Stories can close when the milestone status is Done. A story stays in its current Sprint when no eligible Sprint can be resolved from the milestone date, and the report and background job show why (DMS-02, DMS-05, DMS-06).
- **DP milestone job frequency** — Feature matches are reused for the day on the current device, and the automatic job runs at most once a day per person (DMS-10, DMS-21, LIM-437).
- **Web startup** — on-premises view copies from Git load one file at a time after shared setup and the startup Time Writing fetch. Each view becomes available as its file is read (GIT-47, FET-21, SPD-33, LIM-438).

## v10.9.0 — 2026-12-07

**Added**
- **DP milestone Sprints preview** — the app can move milestone User Stories to the appropriate Sprint and close eligible PRD, SFV and DT stories. IQOQ stays open for verification. Automatic updates are off by default, require the appropriate permissions, and skip ambiguous matches (DMS-01–DMS-19, EPS-10).
- **Connection speed** — measurements now include Git copies, Git storage at startup and page rendering. My settings lists every configured connection and shows when a measurement is unavailable. The measurements stay on the current device (SPD-29–SPD-36).
- **Desktop leave confirmation** — closing, reloading or updating the desktop app asks for confirmation while Time Writing has unsaved hours or a save or background job is running (ACT-49, ACT-52).

**Fixed**
- **Time Writing fetch performance** — the DP milestone plan is calculated only when automatic updates are enabled or a page needs it. Close-date history lookups are cached by work-item version so a later fetch can reuse the result (DMS-20, KB-253, FET-24, KB-252).

## v10.8.0 — 2026-12-07

**Changed**
- **Time Writing drafts and saves** — edited or newly selected rows are marked Unsaved. A save locks only the rows it is writing, so other rows stay editable and their changes are kept for the next save. Save and conflicting actions are disabled while the current save runs (ACT-39–ACT-42, ACT-44).
- **Leaving Time Writing** — navigation, changes to Month or Person, View as, and the guided tour ask before discarding edits. The web app also uses the browser warning for closing or reloading the tab. A save already in progress continues in the background (ACT-45–ACT-47, ACT-49–ACT-51, LIM-420).

**Fixed**
- **Failed saves and context changes** — failed rows keep their draft values for retry. Changing the month or person starts with an empty draft, so selected rows and hours cannot carry over (ACT-43, ACT-48, KB-250, KB-251).
- **Build and test dependencies** — updated compatible packages and configured browser tests to run multiple preview servers on the updated Vite version.

## v10.7.0 — 2026-12-06

**Added**
- **Connection speed** — My settings shows recent Azure DevOps fetch measurements and a Normal or Heavy classification for each connection. Measurements and overrides stay on the current browser or desktop app. Admins can configure the shared classification thresholds. The classification is informational in this release (SPD-01–SPD-08).

**Changed**
- **Refresh after a save** — supported edits update the loaded Time Writing backlog with the records verified in Azure DevOps. Creates, bulk closes, parent changes and failed writes still trigger a full refresh (SPD-09, SPD-10, ATM-06, ATM-09).
- **Code cleanup** — consolidated duplicate helpers and removed unused code and styles.

## v10.6.0 — 2026-12-06

**Added**
- **Quick start and guided tour** — the second Documentation tab offers a short guide and clip. The fifteen-step tour highlights the buttons and fields new users need, starts once before Get started, and can be replayed from the profile menu (DOC-16, TOUR-01–TOUR-10).
- **Schedule report publishing** — publish interactive HTML daily or weekly when the report page is open. Team overview can include all selected tabs in one file (PUB-16–PUB-20).
- **Hours per User Story for an Epic** — turn on tracking for the Epic’s open Features, including future ones, while allowing individual Features to opt out (BKL-62).

**Changed**
- **Git storage and the User guide** — storage configuration is in My settings → Servers and PATs. The User guide, screenshots and clips reflect the updated app (SET-55, DOC-12–DOC-14).

**Fixed**
- **Work item edit layouts** — the Assigned to picker fits beside State in the edit form (UI-39, KB-249).
- **Dependencies and test coverage** — updated compatible dependencies and made the Time Writing contrast check independent of the monthly plan lock (ACT-33).

## v10.5.0 — 2026-12-06

**Added**
- **Publish report pages as interactive HTML** — Team Capacity, Team overview, KPI tracker, Release pages, Snapshots and Backlog Health offer an offline interactive file with the displayed KPI tiles and filtered tables. A dedicated publishing permission controls access. Reports with member figures default to totals only, and suppress figures from fewer than three people by default (PUB-01–PUB-15, LIM-401–LIM-404).

**Changed**
- **Team Capacity completion status** — Planning not completed includes members with no planned work. Actuals not completed applies when actual work falls below the configured share of planned work during the actuals update window. The Not completed tile counts both statuses (CAP-85).

**Fixed**
- **Report file publishing** — Publish now uses a file target identifier accepted by the browser picker and Windows desktop. Older access files keep roles they omit without permissions (PUB-11, OND-73, KB-248, CON-103).

DF-800–DF-803, SM-473, TC-PUB-01–TC-PUB-07.

## v10.4.0 — 2026-12-04

**Added**
- **Page tabs and Insights** — add, name and arrange tabs on existing pages, add Insights to a dashboard or table, and build KPI tiles and charts from Team Capacity’s filtered workload. Shared tab layouts and Team Capacity charts are saved in Git (PGB-33–PGB-39).
- **Team Capacity status** — separate Plan and Actual statuses use configurable thresholds and utilization bands. The view opens grouped by Role and Region, with subtotals and a shared status filter. The Stream filter remains available for narrowing work (CAP-66, CAP-72, CAP-80–CAP-84, UI-35–UI-37).
- **Publishing controls for Time Writing** — interactive HTML defaults to totals without names and suppresses figures covering fewer than three people. Publishers can explicitly choose named results or allow synthetic sample hours, with those choices stated in the export (OND-143, OND-144).

**Changed**
- **Time Writing** — the activities controls stay in the page header. Training remains with work, while the Leave and holidays block shows each regional holiday once and provides Edit hours for eligible users. Staff can add a User Story or Task under their own absence Feature (ACT-31–ACT-38, CAP-73, CAP-76, SET-48).
- **Person picker and fetch results** — person pickers omit people marked Not part of the team. Fetch outcomes and errors are recorded in Background jobs (NAV-57, FET-22, FET-25).

**Fixed**
- **Shared controls and Git saves** — release-page controls share one row, filter lists open fully above short panels, and Add page reports failed or timed-out GitHub requests without leaving the dialog stuck (QV-73, UI-33, UI-38, PGB-32, GIT-46).
- **Build dependencies** — updated compatible build-time package versions.

- Align the Team Capacity Reset filters button with its filter controls (CAP-80, TC-CAP-50).

## v10.3.0 — 2026-12-03

**Changed**
- **The settings icons are orange** — every ⚙ that opens settings (the item ⚙ "Change <setting>", the page ⚙ "Settings for <page>" and the ⚙ PI Review Setup) is now drawn in orange instead of the accent colour, so it is easier to find: its own tokens `--settings-icon`, `--settings-icon-hover` and `--settings-icon-soft` for the light and the dark theme, different from the accent colour and from the amber of warnings; contrast 4.30:1 light and 7.69:1 dark on a tile or panel (at least 3:1 required). Nothing else changes: the same buttons, the same pop-ups, a disabled ⚙ stays muted, no ⚙ in print (SET-54).
- **Training on My Tasks [Board]** (product owner, 3 Dec 2026: "Training is not showing up in My Tasks Board - the whole Feature is not showing up") — your training under the Team Holidays and Training Epic is now listed like your other work: your training User Stories, your Tasks and Bugs under them, and your own Feature there while it holds pending training of yours; opened with ▸, that Feature shows its training stories only. On the board that Feature offers no Close Feature, Complete children or ＋ Time Writing Task, and a training User Story under it closes alone, so your leave is never closed or written to from the board. PTO, Sick Leave and Unplanned Leave stay off the board (ATM-34; ATM-04 reworded).
- **Unchanged**: leave and training are still not counted in "tasks missing", not moved by Sprint check and not judged by its State checks; My dashboard's My open work still leaves out all work under that Epic (MYD-03), so its counts can be lower than the board's.
- **Historical hours on Team Capacity** (product owner, 3 Dec 2026: "Add Historical Data into Team Capacity") — Team Capacity counts the imported Historical hours by the rule of the report pages: a month before the cut-off shows the imported planned and actual hours, leave and holidays (Azure DevOps Time Writing Tasks of that month left out), a month from the cut-off on Azure DevOps only — never both. The people of the history are listed for those months (also someone who has left, with the profile from People); imported Expected hours count as planned work, so the person is not flagged Planning not updated; a member's imported rows read "(Historical hours)" without a link; the intro and ⓘ name the source (CAP-79, HIS-05).

**Removed**
- **The Testing menu, Planning Overview and Capacity vs Actual** — at the product owner's request (3 Dec 2026: "Delete the menu Testing and both the pages under it.") the **Testing** heading, shown to the Admin role only, and its two trial pages are gone: not in the menu, on Home, in the search, in Customize menu or among the pages with a ⚙. A pin, a hidden-page entry or a page count kept for them from an earlier version is left out without an error. Nothing is deleted from the Git data repository and no shared setting changes: Utilization bands, Standard deductions, Funded hours per day and Holidays and common activities stay as they are for the pages that still use them (NAV-56; ACT-01, OVW-01…OVW-08, CVA-01…CVA-06, UC-29, UC-30, UR-26, UR-27, SR-30 and SR-31 retired; SET-50, SET-52, FET-23, CAP-68, CAP-74, UC-28, UR-25 and SR-29 changed). The built-in menu group Testing is removed as well: an older shared menu layout that still names it is read without an error, its group entry is dropped and a page placed in it is listed under On-Demand (PGB-02, PGB-04 changed). Test case TC-NAV-56; TC-OVW-01…03 and TC-CVA-01…03 retired; DFMEA DF-779 (DF-55, DF-56 retired; DF-54, DF-62, DF-138 changed); security SM-463 (SM-34, SM-35 retired; SM-33 changed).

## v10.2.1 — 2026-12-03

**Fixed**
- **Time Writing: a leave or training row says what it is** — under the Team Holidays and Training Epic every row of a person shows the same Feature title, and the pill said only "Leave" or "Training", so a PTO row and a Sick Leave row looked the same. The pill now names the type — **PTO**, **Sick Leave**, **Unplanned Leave** or **Training** — read from the row's User Story title, else from the month Task's title, in Your activities and in the Leave and training suggestions; "Leave" only when neither title says which. A User Story with a title of its own (a named training, for example) shows that title in the small line under the row. Display only: no Azure DevOps item, hours figure or export changes (ACT-30).

TC-ACT-25.

## v10.2.0 — 2026-12-03

**Changed**
- **v3 is the default calculation** — without a default chosen in Admin → Capacity & time → Calculation profiles, capacity is now worked out with **v3 — Current with standard deductions**: the monthly standard deductions (Travel, Breaks, Meetings) come off every capacity figure — Time Writing's Capacity tile, the dashboards, Team Capacity, the Monthly pack and the PI deck. A v2 default saved before this release reads as v3, so everyone gets the deductions (184 h − 40 h holidays − 10 h deductions = 134 h); a profile an Admin makes the default with **Make default** from now on is kept (CAP-77, CAP-78, CAP-75; KB-240).
- **Release counts and Signed by me removed from My dashboard** — for everyone (product owner, 2 Dec 2026): My dashboard's built-in sections are now My hours, My open work and My streams and releases. A saved layout or a shared default that still lists the two sections opens without them, keeps the order of the rest and shows no warning. The release counts stay on the CP / DP / IOCC pages, in Pulse Check, in the Monthly pack and under Admin → Streams → Release counts (MYD-31; MYD-13 retired; QV-58, MYD-14 changed).
- **Time Writing items are listed, not counted** — Time Writing stories and month Tasks never count as work: not in Sprint check's Move to current PI + Sprint, no State check rule triggered or satisfied by one (an Active Feature whose only Active story is its Time Writing story is flagged), and not in Backlog Health's tile numbers, tab counts or "n of m" counts. They stay traceable: listed in In older Sprints and Unassigned after the other rows and below a State check, marked "Time Writing · not counted" (in the CSV the Work Item Type says so); the tile hints add "+ k Time Writing, not counted". Work User Stories that hold a month Task count as work (ATM-33, CON-152).
- **Settings right where they count** — a tile, panel or figure that depends on a shared setting has a small ⚙ next to its name that opens **only that one setting** in a pop-up (e.g. Time Writing's and Team Capacity's Standard deductions, the Month locks from Time Writing's "last day" tile, each Team overview insight's own thresholds), shown only to people whose role may change it; in **View as** the ⚙ follows the viewed rights and every editor in its pop-up is read only — nothing is saved (SET-46, SET-48…SET-51, SET-53). The item ⚙ is not printed and is never part of an export, a snapshot or the Monthly pack.
- **Settings for <page> lists the page's settings** — the ⚙ at the top right of Time Writing, My Tasks [Board], My dashboard, Team overview, Team Capacity, Planning Overview, Capacity vs Actual, Pulse Check and each Release Details page lists the individual settings used on that page, each one click away, instead of whole Admin sections as tabs (SET-52; SET-32…SET-36 retired).
- **One editor per setting** — the Capacity and absence form is split into Standard deductions, Funded hours per day, Team Holidays and Training Epic, Utilization bands and NPRA maximum, each edited and saved on its own (**Edit…** per row in Admin → Capacity & time → Capacity), the same in Admin and in the pop-ups; a save writes only that setting, with one Changes entry that states the value as stored (not rounded), and a typed value that cannot be saved is refused with the reason instead of being replaced by a built-in value (SET-47). Only capacity values read from the browser store, Git or a backup are still replaced by their defaults (SET-03 reworded, OI-05).
- **Settings icons in the accent colour** — every ⚙ that opens settings (the ⚙ next to a tile or title, the ⚙ at the top right of a page, ⚙ PI Review Setup) is drawn in the app's accent colour, in the light and the dark theme, so it stands out from the other buttons (SET-54).
- **UI standard** — UI-STANDARDS §6 gains "Setting of an item" and "Colour of the settings icons"; "Settings of a page" is a list instead of tabs (§9, §11 and the UI skills follow).

**Removed**
- The Signed by me panel and its signature counting (`SignedByMe`, `mySignatures`, `my-signatures.test`) and the My dashboard Release counts panel (`ReleaseCountsPanel`); the Admin entry of release counts is kept (MYD-31).

**Added**
- **Version history** — the Documentation page has a **Version history** tab, right before Release notes: every version of the app as a table with **Date**, **Version**, **Kind** (Added, Changed, Fixed …), **Changes** and **PR**, one row per release, newest first, with a Kind filter, search, Reset filters and Export (DOC-15).
- **Time Writing items in the current PI + Sprint** — a new Time Writing story and month Time Writing Task (every page: New Feature and Complete children, bulk Create Features, Time Writing, ＋ Time Writing Task) are created in the PI + Sprint current on the day they are created, as operational details, and are not moved later; the Edit form still keeps their iteration. Without a current Sprint (iterations unreadable, no Sprint around today) they go to the project root as before and the result says so (BKL-60; BKL-28, BKL-14 and BKL-56 changed).
- **Move Time Writing items to the current Sprint** — Sprint check shows how many of your open Time Writing stories and month Tasks of this month and later are still at the project root and moves them once to the current PI + Sprint, after a pop-up naming the items and the Sprint, as a background job (Iteration Path only; needs the right to move items to another Sprint) (BKL-61).

## v10.1.0 — 2026-12-02

**Dependencies**
- Updated build dependency overrides for cross-spawn, tar and minimatch.

**Changed**
- **PI Review Meeting: Learnings and Struggles per person** (PIR-199; TC-PIR-274). The meeting (HTML deck and .pptx) has a new slide kind after the Struggles: one slide per Assigned To with their Learnings and Struggles side by side; the same point written for several Features is shown once with all their Feature IDs; at most two slides per person, the rest counted in a last point. The existing Learnings and Struggles slides are unchanged and can be hidden in the meeting presentation setup.
- **Hours per User Story** (BKL-55…BKL-57; TC-BKL-44…TC-BKL-46; DF-759; SM-454). A Feature can be switched to track hours per User Story — in the New Feature form ("Track hours per User Story") or later in Admin → Feature & PI setup → Hours per User Story (Tool Owner, Admin and Scrum Master by default, the right "Edit the shared Feature setup"); kept in Git as story-hours.json. On such a Feature, ＋ Time Writing Task on a User Story row puts the person's month Task "{Month} | {Story}" under that story, reused, never a second one; Feature totals, capacity and utilization are unchanged.
- **PI Review setup is an Admin page of its own** — right after PO & Team mapping, with one tab each, shown one at a time: **Review start** (PI Review starts from), **Review form**, **Meeting presentation**, **Groups** (moved from PO & Team mapping) and **PowerPoint template**. Each tab keeps its right ("PI Review: set up the review form"), its panel, its pop-up and its save to Git. **Feature & PI setup** is now **Feature setup** (Setup per Epic, Lists, User Story templates) and **PO & Team mapping** keeps Product Owners and Team members. Old links, Search settings, the ⚙ PI Review Setup of My PI Review and PI Review (the tab Review form) and a page remembered on the old PI Review form or Groups open the new tab (SET-42, SET-26, SET-27, SET-28, SET-39).
- **Three levels of Admin navigation** — an Admin section can now have sub-sections shown as a second row of tabs, each with its own rights and remembered per section; no section uses them yet, and the Meeting presentation stays one tab (SET-43; LIM-391).
- **Calculation versions** — the built-in profiles are now named **v1 — Old Calculation**, **v2 — Current** (formerly "Current (v4)", still the default) and **v3**; Team Capacity follows the default profile, so with v2 it no longer takes the standard deductions off until v3 is made the default (CAP-75).

**Added**
- **Hours in the Close pop-up** — under each Time Writing Task being closed, its Original Estimate and Completed Work can be changed and are saved just before it closes; a locked month's hours are read only, with the reason; a Task whose hours could not be saved stays open (BKL-58).
- **The hours confirmation stands out** — "I have updated my Time Writing hours" is a highlighted box until ticked, and the reason Close is disabled is shown next to it (BKL-59).
- **Holidays already added for you** — Time Writing lists the public holidays already counted for the person in the month (everyone's and their region's), with hours, and says not to add them as leave; a warning when the region is not set (CAP-73).
- **Calculation v3 with standard deductions** — a new built-in calculation profile, **v3 — Current with standard deductions**: the Travel, Breaks and Meetings hours per person per month come off every capacity figure (Time Writing, My dashboard, Team overview, Pulse Check, Planning overview, Monthly pack, PI Review Meeting, Team Capacity), pro-rated for a person employed part of the month; Time Writing's Capacity hint names them; any profile can tick **Standard deductions** and a typed formula can read [Standard deductions] (CAP-74, CAP-67, KB-239).
- **Change a holiday's hours on Time Writing** — each holiday listed under "Holidays already added for you" has **Edit hours…**: a pop-up changes its hours (for example a half day) for everyone in its scope. A holiday of your own region needs no further right; one for everyone or another region needs "Holidays and common activities". The hours follow the month's locks — Original Estimate and Completed Work while planning is open, only Completed Work after the planning lock, nothing after the actuals lock — and are written to the holiday's month Task in Azure DevOps (CAP-76, CAP-73).

## v10.0.0 — 2026-12-02

**Changed**
- **Git storage migration (GIT-41…GIT-45):** the first **Save to Git** moves the shared planning settings into seven JSON files under `setup/` in one commit. Later saves write only the parts that changed. Once the parts exist, updated clients read them. Older clients continue using `planning-data.json`, whose values then diverge. Update all web and desktop clients before editing shared settings. This migration leaves private Tool Validation Package files in their existing folder.
- **Team Capacity (CAP-68…CAP-72, ACT-11):** the team list includes members without Time Writing, highlights missing plans and shows when a person starts counting. Equivalent names and email matches can recover profile dates. Time Writing displays one percentage of capacity.
- **PI Review (PIR-190, PIR-194…PIR-198):** the meeting deck and template checker read text produced by additional PowerPoint editors. Feature slides use the configured meeting advice and supported review fields; long person names retain their saved arrangement. Template files belong in private storage.

## v9.3.1 — 2026-12-01

**Changed**
- Team Capacity now alternates white and light-gray rows in the Team workload and member Time Writing tables, with corresponding dark surfaces in the dark theme (CAP-66).

## v9.3.0 — 2026-11-30

**Added**
- Team Capacity shows full and net capacity, planned and actual utilization and member-level Time Writing Tasks. Filter by period, role, region, member, stream and Product Owner. Net capacity deducts regional holidays, shared monthly deductions and recorded PTO, falling back to planned PTO only when an actual is missing (CAP-65…CAP-67).

## v9.2.0 — 2026-11-30

**Changed**
- **PI review form: "No Learnings" / "No Struggles" beside the label** — product owner, 30 Nov 2026: "Move the Check Box next to Learnings". The tick box now sits on the Learnings and Struggles label line, right of the label, instead of a loose row under the text box (PIR-131).
- **Close asks before discarding arrangement changes** — Close, × or Escape with changes not saved asks **Keep editing** / **Discard changes** (PIR-187; LIM-322). A new question in the meeting, hence a minor release.
- **Scrum Masters see Team insights** — after this update the Scrum Master role sees **Team overview, Pulse Check, PI Review and the KPI tracker** by default, so the Scrum Master can open PI Review and conduct the PI Review Meeting (product owner, decision D3). A roles file (`access.json`) saved before gets Team insights **for the Scrum Master only, and only where that role still has the former starting menu areas**; a Scrum Master whose areas were changed, and every other role, stay as set; nothing is removed. An Admin can untick Team insights for the role in Admin → People & access → Role rights. The People Manager keeps conducting (D4) (CON-150, MYD-05, PIR-180).
- **"Also save a copy to Git" for Download HTML in Conduct** — a tick box next to **Download HTML** in the meeting's Conduct footer, ticked by default; the copy is saved in Git only when it is ticked, and it is unticked and disabled with the reason where the copy cannot be saved (decision D5) (CON-151, PIR-47, PIR-188).
- **Links outside a PowerPoint template are removed from the PI Review Meeting's .pptx** — pictures, objects (OLE), video and audio linked to a web address or a file path, on the template's masters, layouts or the slides used, are removed from every deck, so opening it fetches nothing; the Meeting template panel names what is removed after the upload. Hyperlinks in the text are kept. This is the **recommended default of decision D6 — the product owner may change it** (PIR-110, PIR-112; KB-191).
- **The Monthly pack's template is checked like the meeting's** — at most 2,000 parts, no unsafe part names, no macros, ActiveX, .potx or DOCTYPE, at upload and again before Download .pptx (PCK-08; KB-194).
- **Open (PI Review Meetings) refuses a saved file with planted links or redirects** and offers Download instead (PIR-47; KB-198).
- **Arrange slides uses a Show tick box** instead of Hide / Show buttons, as the Slides list of the setup does; its moves are **↑** / **↓** like the setup's, and after a move the focus stays on the row, and each section says how many slides it has ("3 slides") (PIR-186; KB-223, KB-227).
- **Fit to window / Actual size** under the slide of Open PI Meeting: Actual size shows the 1280 × 720 slide at its size, so browser zoom enlarges its text; Fit to window stays the default. The downloaded file keeps fitting the window (PIR-186; KB-222, LIM-360).
- **The one-group pop-up's main action is Update group**: it changes the list, Save to Git saves it; every ↑ / ↓ of the setup is named "Move {name} up / down" (PIR-86, PIR-106; KB-228).
- **UI standards** (approved by the product owner on 30 Nov 2026): ↑ / ↓ are allowed button symbols; new rules for a file upload (the shared FileButton), a slide viewer and unsaved changes in a full-size pop-up (UI-STANDARDS §3, §4, §4b, §6).
- **Edit meeting presentation… and Upload template… are their panel's action**, with the reason line under the heading, as Edit groups… (PIR-58, PIR-110; KB-227).

**Fixed**
- **The PI meeting's arrangement and HTML copy go to the PI the meeting was built for** — when the PI was changed on PI Review while Open PI Meeting was building, the first PI's meeting opened on the second PI's page and its Save arrangement to Git and Download HTML wrote into the second PI's folder. The meeting now carries its PI; a build that ends after the PI was changed is not opened, and Background jobs says so (PIR-187, PIR-188; KB-179).
- **A newer arrangement saved by someone else is kept** (product-owner decision D1, "Keep theirs, tell me") — a Save from a meeting opened before another conductor saved used to replace their arrangement. Now theirs is kept, the failed Background jobs entry and a warning on the meeting name who saved it, **Reload their arrangement** shows it, and Save is disabled until then (PIR-187; KB-180, LIM-323).
- **No Save after the arrangement could not be read** — when the saved arrangement could not be read or used (offline, refused, another schema, broken, another PI), Save arrangement to Git is disabled with the reason instead of overwriting it; without Git storage the meeting says that no saved arrangement is read (PIR-183, PIR-187; KB-181).
- **Long PI names** — a PI name cut to the folder's 40 characters no longer ends in "-" or ".", which made every save of that PI fail (PIR-183; KB-182, LIM-324).
- **Meeting settings saved at about the same time both survive** — Edit groups… and Edit meeting presentation… saved by two admins meanwhile now merge key by key instead of one change being lost (PIR-58; KB-201).
- **One bad value no longer refuses the PI Review form file** — a meeting presentation value that cannot be used takes its default with a note in the panel; the review form is still read (PIR-58; KB-202).
- **Ticking a release-based stream keeps the saved ones**, also a stream no longer in the list or written in another case (PIR-58; KB-203).
- **Meeting presentation help** says the sections are per person and that the dark title slide stays dark in print (KB-204, KB-205); PIR-100's contrast for the default Struggles colour corrected to 13.7:1 (KB-206); the meeting's slide scope has no fail-open default (PIR-181; KB-207).
- Accepted: the meeting presentation defaults are not stored, so a default changed in the code changes every team's deck (LIM-340).
- **Git storage checks the right itself** before saving a PI Review Meeting, its slide arrangement or a PowerPoint template ("PI Review Meeting: conduct", "PI Review: set up the review form", "Monthly pack: setup"), and the templates are no longer saved with a read-only token; each writer writes only its own file (PIR-47, PIR-110, PIR-187, PCK-08; KB-190).
- **"$'" or "$&" in the Org name or a Monthly pack text no longer damages the .pptx** (PIR-112, PCK-08; KB-192); characters XML does not allow (U+FFFE, U+FFFF, a lone surrogate) are left out (PIR-113; KB-193); the built-in template takes only a #rrggbb accent (PIR-118; KB-195).
- **The .pptx no longer copies the template's comment authors**, and a template slide hidden in PowerPoint no longer hides the deck's Title, divider, Feature or closing slides (PIR-112, PIR-160; KB-196, KB-197).
- **CI: the pull-request version check after a fresh release** — a pull request that took in a release commit made just after its base was recorded no longer fails "leave the version alone" (CI-09, KB-209).
- **PI Review Meeting slide content** — a Feature slide with a Product Owner shows its four facts on one row and no longer loses its byline and Story reviews in the HTML deck (PIR-68); the Topics for discussion tooltip reads "#ID Title" without a filler (PIR-65); Summary by Epic has one row per Epic, also when two Epics have the same title (PIR-68).
- **One person, one section** — the sections per person follow the key that Move and Hide use: names that differ only in letter case are one section, and a person called "Unassigned" is not merged with the Features without an Assigned To (PIR-158, PIR-182); an Assigned To that is only an e-mail address stays "Unknown" — nothing from the address goes into the deck (PIR-43, LIM-351); an Assigned To of only spaces is "Unassigned" on every slide (PIR-99).
- **Saved meetings** are listed again when Git storage is connected to another repository or branch (PIR-47).
- **Readable footer on template slides** — the slide number and footer text take the theme's dark or light text where the grey would not read on the slide's background, e.g. on a dark divider (PIR-169).
- Each team member's booked hours stay on every Feature slide (product-owner decision D2; LIM-350).
- **Upload template… / Replace template… can be reached and used with the keyboard** — in the PI Review Meeting template panel and in the Monthly pack setup (PIR-110, PCK-08; KB-220).
- **Remove template says what changes**: Download .pptx, Conduct PI Meeting (and its copy in Git) and Open PI Meeting use the built-in look; saved meetings keep theirs (PIR-110; KB-221). While a template is saved the reason line says so, and "Loading the template…" is announced (KB-227).
- **The meeting on screen works with the keyboard and screen readers**: the Review / Conduct choice with the arrow keys and a greyed, skipped Conduct when it cannot be used; a slide change announces the slide's name; closing the meeting returns the focus to Open PI Meeting; on My PI Review a disabled Open PI Meeting always shows its reason (PIR-181, PIR-186; KB-224, KB-225, KB-226).
- **In the HTML file the slide overview is modal** (Tab no longer reaches the slides under it), template titles are headings and template pictures are named by their alternative text (PIR-46, PIR-169; KB-229). Meetings saved by earlier versions still open from the app (PIR-47).

## v9.1.0 — 2026-11-30

**Changed**
- **My naming patterns no longer change shared figures** (QV-60, SE-06) — your own IOCC, Content and Tool Validations patterns name only the releases of that stream's Release page for you (⋯ → About this source says so); Pulse Check, the Year chart, My dashboard, the Completed and Supported counts, the Release counts, the PI Meeting, the Monthly pack and the Tool Validations master list always count with the shared patterns. **Figures that can move:** only for a person who has set own patterns — their IOCC, Content and Tool Validations Completed / Supported counts (and the pack, PI Meeting and master list they build) go back to the shared figures everyone else already sees; nothing changes for anyone without own patterns.
- **A custom stream cannot take a built-in stream's connection** (STR-08, SE-08) — a name or earlier name such as "DP Completed" that would win "DP [Completed Releases]" from DP is refused when added, changed or read from Git; "DP Labels" stays allowed.
- **Names like "constructor" or "toString" are refused for custom streams** (STR-05, SE-09) — such a stream in `custom-streams.json` no longer breaks Pulse Check, My dashboard, the pack and the Release pages for everyone.
- **Release-source settings cleared for everyone stay cleared** (GIT-14, SE-10) — loading a planning file without them clears this browser's, so a later save no longer writes them back.
- **Stream mapping results in Background jobs** (CON-143, SE-11) — Set up, Save and refresh data and Save stream mapping to Git report "saved to the shared setup", "saved here only" or "not to Git" in Background jobs instead of inside the Other views panel.
- **Create Feature titles carry the stream's name** (QV-46, SE-13) — "Content | …", not the connection's view name "Content [Completed Releases] | …"; the QMS-0025 search uses the stream's name as the program, so a release's match score in the QMS-0025 match column can change where the view name differs from the stream's name. A Feature an earlier version titled with the view name is still a 100% match and is not created twice. No release count changes.
- **The custom streams file is guarded inside Git storage** (STR-07, CON-133, SE-94).
- **The HTML PI Review Meeting in the team's PowerPoint template** — with the template in Storage, Conduct PI Meeting (the file presented and its copy in Git) now draws the Title, each person's divider, one Feature slide per reviewed Feature and the closing slide from the template, as Download .pptx does: the template slide's background (its own, else its layout's, else its master's — picture, colour or gradient), the master's and layout's shapes and pictures, and its text boxes, shapes, pictures and tables at their places, in the theme's fonts and colours, with the placeholders filled ({PITitle}, {ScrumMaster}, {Date}, {AssignedTo}, {Learnings} …) and the template's fixed text as written (PIR-167, PIR-168, PIR-171). Every other slide keeps the HTML deck's look; the slide number and the Org name sit where the template's layout puts its footer, on every slide but the Title and the closing slide (PIR-169). Pictures go into the file (PNG, JPEG or GIF, at most 512 KB each and 2 MB in all; others left out with a note) and the file's policy is unchanged (PIR-170, PIR-173). Without a template, or with one that cannot be used, the HTML deck is as before, with a note (PIR-172). PIR-105, PIR-112, PIR-113, PIR-115, PIR-117, PIR-118, PIR-159, PIR-160 and PIR-165 amended.
- **New permission "PI Review Meeting: conduct"** (`pireview.conduct`, Role rights → Reports and sharing; permissions 10) decides who sees Conduct PI Meeting and Download .pptx and who uses Conduct: Tool Owner, Admin, Scrum Master and People Manager in the starting matrix (People Manager keeps conducting, as today). An existing roles file keeps it for every role that holds "PI Review: post the review of a Feature" or "PI Review: set up the review form" (e.g. the People Manager), so whoever conducted before still can; an Admin can change it in Role rights (PIR-180).
- **Time Writing: User Story ID and Task ID** — Your activities is now the shared table and shows, after Activity, the month Task's parent **User Story ID** and its **Task ID**, each opening the item in Azure DevOps and sortable; both are shown at first and can be hidden (and shown again) with **Columns**, kept in your browser, and Export (Excel / CSV) writes them. The Feature in Activity is the one above that User Story, so a Task tagged to the wrong Feature shows where it sits; a Task without a parent User Story shows "—" (ACT-29, ACT-02). Planned and Actual carry their unit in the heading (Planned (h), Actual (h)).
- **Time Writing titles follow the Feature name — any separator** — a Time Writing story "{Feature} | Time Writing", "{Feature} _ time writing", "{Feature}-Time Writing" and so on is renamed with its Feature like "{Feature} - Time Writing", keeping the separator and spelling typed; a story without month Tasks follows when its name is an earlier title of the Feature (its Azure DevOps history). Leave kinds, holidays and people's own titles are still left alone (BKL-36; fixes KB-168).

**Added**
- **PI Review Meeting on screen: Review and Conduct** — product owner request of 30 Nov 2026 ("re-arrange in the output, not as part of setup … Re-arrange, Hide"): **Open PI Meeting** on PI Review and My PI Review shows the meeting in the app. **Review** (everyone, look only) shows the whole deck to the Scrum Master, Admin, Tool Owner and the PI Review leads, and to a Team Member or Product Owner only their own Features' sections and Features not reviewed — no overview slides (PIR-181). **Conduct** moves and hides **sections and single slides** (Up, Down, Hide / Show, Reset to setup order) and **Save arrangement to Git** keeps the arrangement with this PI's meetings (`arrangement.json`, a newer one saved by someone else kept); the slides on screen, Download HTML / .pptx, Conduct PI Meeting and the HTML copy in Git all follow it, in the team template's look too (its dividers and Feature slides; the closing slide stays last); new Features take their setup place, the next PI starts from the setup (PIR-182…PIR-189; PIR-40, PIR-47, PIR-106, PIR-112 changed).
- **Time Writing titles checked when Time Writing loads** — your own Features renamed directly in Azure DevOps get their Time Writing titles renamed silently, at most 10 Features per page load (BKL-54).
- **Fix Time Writing titles… on Backlog Health** — checks the Time Writing backlog, previews each stale story and month Task title (Feature, ID, type, from → to; the proven ones ticked) and renames the ticked ones in the background; needs "Edit the fields of a work item"; the title history is read for at most 50 Features per run (CON-144).

**Known issues**
- KB-167 opened: a Task reported under the wrong Feature — not reproduced; to be checked with the new columns.

**Fixed**
- **Open PI Meeting showed slides without text** (product owner, 30 Nov 2026) — in the dark theme the slides on screen took the app's text colour (light on the white slide): the file's own font and text colour now reach each slide, and nothing of the app is passed on (PIR-189, KB-173).
- **Template text on navy shapes and tables** — text of the team template that has no colour of its own is now checked against what it is drawn on (its fill or gradient, the shape beneath a text box, a table cell) and takes the theme's readable colour there when it reads below WCAG AA (4.5:1, 3:1 for large text); a colour written on the text is kept unless it cannot be seen at all there. In the meeting on screen and the HTML file alike (PIR-168, KB-174).
- **A team template with an unusual colour map** no longer breaks the HTML deck and the meeting on screen: a text colour that names a theme slot the template does not have takes the usual one (PIR-168, KB-176). **Open PI Meeting** shows why when the slides cannot be built, instead of "Building the slides…" for ever (PIR-189, KB-177). Template slides with fixed text only (no placeholder) keep that text.
- **Who conducts, in the messages** — the meeting's messages name the "PI Review Meeting: conduct" right and its default holders — Scrum Master, Admin, Tool Owner and People Manager (People Manager was left out) (PIR-40, PIR-180, PIR-181, KB-178; SM-273).
- **My PI Review: Review only** — the meeting's mode bar on My PI Review no longer shows a Conduct it cannot use; a holder of "PI Review Meeting: conduct" is told to arrange and download it on PI Review (PIR-186, KB-175).

## v9.0.0 — 2026-11-30

**Changed**
- Align the application with the source repository. PI Review Meeting now groups Features by assignee, adds releases per Epic, and supports a template closing slide. Existing DemandPlanning-only views, controls and PowerPoint placeholder behavior outside the private Tool Validation Package are replaced by their source-version behavior. Check saved deck layouts and templates after upgrading (PIR-158…PIR-166).

**Retained**
- Documentation keeps the private Tool Validation Package: authorized users can list, search, refresh and download the original files on Web and Windows Desktop with a read-only GitHub token (DOC-15).

## v8.9.0 — 2026-11-30

**Added**
- Add `{ScrumMaster}` to slide 1 of a PI Review Meeting template to show the configured Scrum Masters by display name in alphabetical order. Unresolved names are omitted (PIR-159).

## v8.8.0 — 2026-11-30

**Added**
- PowerPoint Feature slides support `{FeatureDescription}` and `{DefinitionOfDone}`. Place them on slide 3 of the meeting template to show the description body and the leading Feature DoD from each Azure DevOps Feature. Add `{ExpectedStatusAtPIClosure}` to show Done for a Closed Feature, On Hold for a hold tag or title marker, or Not completed for open work moving to a later PI. Other open Features leave this value blank. Use `{ReasonForNotCompletingFeature}` for the optional move reason from the selected PI’s Feature review (PIR-158).

## v8.7.0 — 2026-11-30

**Changed**
- **My PI Review: Update review in one table** — the bulk pop-up shows every field per Feature: **Learnings**, **Struggles** and **Additional Remarks** are text cells in each row, next to Move to next PI, Reason (optional), Review meeting and Result; the section "For all Features", its "Keep each Feature's own / Use the shared text" and the column **Starts from** are removed. Each row is **preloaded** from that Feature's review (a Feature without one starts with the form's defaults, Move = No); **Apply to all…** fills a paragraph column for every row and asks first, naming the Features whose text it replaces (PIR-130, PIR-132, PIR-133; PIR-82, PIR-83 changed).
- **No Learnings and No Struggles** — the single tick box "No learnings or struggles" is split into two, one under each field, in the bulk table (per row), in Review… / Edit review… and in the Close pop-up; a review that says "None" there opens with the box ticked; older reviews still read (PIR-131; PIR-27 changed).
- **One way to update several reviews** — with two or more Features ticked in My PI Review, the row buttons Review… / Edit review… / Convert… are hidden and the **Actions** column heading shows **Update review for N…**; the bar shows only "N selected · Clear selection"; with one ticked the row buttons stay (PIR-134; PIR-36, PIR-80 changed).

**Added**
- **PI Review Meeting template (PowerPoint)** — Admin → Feature & PI setup → PI Review form → Meeting template: Upload template… / Replace template… / Remove template for a .pptx kept only in the Storage repository (`pi-meeting-template.pptx`), never in the app; its first three slides are the Title, Group divider and Feature slide layouts; the placeholders listed in a table, an unknown one named in a warning; the upload checked as untrusted input (size, zip bomb, part names, DOCTYPE, macros, three slides) (PIR-110, PIR-111).
- **Download .pptx** on PI Review next to Conduct PI Meeting — the whole meeting as one PowerPoint deck: the Title, each group's divider and one Feature slide per reviewed Feature from the template with the placeholders filled (Story reviews under the member's name, long text shrunk to fit), in the Slides order with the hidden slides left out; every other slide as PowerPoint text and tables in the template's look, charts as their tables with a note; slide number "n / N" left and the Org name right on every slide but the title; the Learnings and Struggles colours where the template sets no fill (PIR-112…PIR-117).
- **Built-in PowerPoint layout** — without a template the deck uses a layout like the HTML deck; Download built-in template gives it as a starting point (PIR-118).
- **Historical hours in the PI Review Meeting** — for a PI that started before Time Writing in the app, Hours per Epic, Utilization, the hours trend and the previous PI's hours (HTML deck and .pptx) take every month before the cut-off of Admin → Data & history → Historical hours from the history (per person and Epic) and the months from the cut-off on from Azure DevOps — never both for a month, the Dashboard's own merge (PIR-150, PIR-154, PIR-155, PIR-156, HIS-05).
- **Where the hours come from** — each such slide says once "Hours before {cut-off month} from Historical hours"; Epic and month rows holding them are marked "incl. historical"; a month before the cut-off without Historical hours shows "—" with the reason and is left out of the team utilization (PIR-151, PIR-153).
- **Team hours with mapped history** — before the cut-off a Feature's Team hours count the historical rows mapped to that Feature (the workbook's Feature column, now also headed just "Feature"), from it on Azure DevOps; the Team line says "before {cut-off month}: only Historical hours mapped to this Feature" (PIR-152, PIR-157, HIS-02, HIS-04, HIS-10).

**Documentation**
- **Independent review of streams and Epics** — `docs/reviews/2026-11-29-streams-epics-independent-review.md`: 108 merged findings (21 High), the as-built mapping table (one row per stream: source of truth, how it is read, Release page, Pulse Check rule, its Epics and where they are set), the settings-location register, the defaults register and the options for the Capabilities Epics; the review records findings against the upstream snapshot.

**Dependencies**
- oxlint 1.94.0 → 1.95.0 and @types/react 19.3.1 → 19.3.3, within their ranges; the SWBOM is regenerated.
- vite stays at 8.3.8: with vite 8.4.0, `vite preview` often did not start when several start at once (6 of 8 timed out after 30 s), which broke the end-to-end suite.

## v8.6.0 — 2026-11-29

**Added**
- **PI Review Meeting title page** — Org name, PI name and number (default "PI {PI}"), QMS, Author, Dept and Date (default "{date}") in Edit meeting presentation…, shown on the title slide in that order, empty ones left out; until one is filled in, the title slide keeps its Title and Subtitle (PIR-104).
- **Footer on every slide but the title** — the slide number "n / N" at the left corner, the optional footer text in the middle (empty for a new setup; a saved one stays) and the Org name at the right corner; the presenting controls sit below the slide (PIR-105).
- **Rearrange and hide slides** — a Slides list in Edit meeting presentation… with ↑ ↓ and Show per kind of slide; the Title always first and shown, the group sections one block; saved with the PI Review form in Git and read tolerantly (PIR-106, PIR-107).

**Changed**
- **Analytics slides, minimalistic** — Executive summary, Features per group, Review completion, PI-over-PI trend, Releases, Hours per Epic, Utilization and Trends start with KPI cards and show the chart left of the table, without frames; the figures are unchanged (PIR-108, PIR-109; PIR-41, PIR-58, PIR-64, PIR-66, PIR-98 updated).
- **Colour pickers** — the Accent, Learnings and Struggles colours of the meeting presentation are chosen with the colour picker instead of typing #rrggbb; the contrast checks stay (PIR-125).

DF-640…DF-644, SM-395, LIM-285, LIM-286; TC-PIR-109…TC-PIR-114.

## v8.5.0 — 2026-11-29

**Added**
- **Custom query (WIQL) for Table (Query) pages** — ＋ Add page… and Tool Validations ＋ Add tab… offer **Query: Saved query | Custom query (WIQL)** (Saved query first, as before). A custom query is a connection the app knows, the WIQL pasted from Azure DevOps (Edit query → WIQL — a flat list or a tree / direct-links query, checked with the same rules and messages as a stream connection's query) and a name; **Test query** runs it read only with your own PAT and shows the number of work items and the columns in the form (PGB-28, PGB-23, CON-78).
- **Stored as the query only** — the page file keeps `source.wiql` with the name, server, project and WIQL text (exactly one of a saved query and a custom query; the text capped at the stream queries' 50,000 characters), never a PAT or rows; a malformed one shows the page read only with the reason (PGB-29, PGB-27; LIM-266).
- **Read live like the stream queries** — each viewer reads the custom query with their own PAT through the stream queries' read-only WIQL runner; columns and their order come from its SELECT and ORDER BY; search, sort, Columns, Export, Group by / Filter by column and Insights work as for a saved query; without a PAT the page says why (PGB-30, PGB-24; LIM-267, LIM-268).
- **Change query…** — the page's owners change the query of a Table (Query) page from its ⋯ menu (saved ↔ custom, or edit the WIQL); the table's source stays fixed (PGB-31, PGB-26; LIM-269).
- **Features moved to a later PI stay in their PI's meeting** — the PI Review Meeting counts a Feature in a PI when its Iteration Path was in that PI: the history of the Features now in a later PI is read from Azure DevOps (the existing updates read, GETs only, a few at a time, once per page load, "Reading history · n of N") and a Feature that was in the PI is shown there as usual (PIR-91, PIR-93, PIR-95).
- **"Moved to PI X"** — the label on a moved Feature's slide and next to its title in the tables listing Features (PIR-92).
- **Carried forward by the move** — a moved Feature counts as carried forward even without Move to next PI = Yes, once when both; the Executive summary, Review completion, PI-over-PI trend, Repeat carry-overs and team dividers include it (PIR-94).
- **Nothing invented** — without a PAT, with the sample data or when a history cannot be read, those Features are left out and the job result says how many and why (PIR-93, LIM-263); a Feature moved twice counts in each PI it was in (LIM-264).
- **Features per group** — a slide after the Agenda with a bar chart beside a table: per group In the PI, Created during the PI, Closed and Carried forward, with totals; each group's divider shows the same numbers as KPI cards (PIR-98).
- **Feature slides by Assigned To** — inside each group the Feature slides by person, each person's first slide with a small heading (PIR-99).
- **Discussion colours** — Learnings on light green, Struggles on light red, both set in Edit meeting presentation… and refused below 4.5:1 contrast with the slide text (PIR-100, SM-382).
- **Team and Story reviews** — each Feature slide lists its Team with the hours booked in the PI (owner first); a member's comment headed "Story Review for PI …" on their User Story is shown after the owner's review; the Story Discussions are read in the same job, at most 200, those not read counted in the result (PIR-101…PIR-103, LIM-270, LIM-271).
- **PO & Team mapping** — a new Admin page right after Feature & PI setup with three sections and short descriptions only: Product Owners, Groups and Team members. Shown when your role may see at least one of them; the others are hidden. No file or key changes (SET-37).
- **Product Owners** — every Epic with its Product Owner in one table; Edit on a row picks the person, Save to Git saves it with the Epic setup (holders of “Edit the Epic setup”; read only with the reason for everyone else). Setup per Epic no longer shows or edits the Product Owner (SET-38, EPS-11, LIM-280).

**Fixed**
- **Form fields are clearly outlined** — the border of every input, pick list, text area and segmented control now uses a new colour token with at least 3:1 contrast against the page in the light and dark themes (WCAG non-text contrast); before, it was about 1.25:1 and the fields were hard to see, e.g. in the Change the query pop-up (UI-32).

**Changed**
- **Groups** — the presenting teams of the PI Review Meeting are now called Groups everywhere (Edit groups…, ＋ Add group…); the groups saved before are kept as they are (PIR-86…PIR-90, PIR-96).
- **General / Misc** — a built-in last group, name editable, with the Epics ticked for it and every Feature whose Epic is in no group (it replaces Other Features); shown only when it has Features (PIR-97).
- **Topics for discussion** — grouped by the Feature's Assigned To (Unassigned last), without the date; who raised a point only when it is someone else (PIR-99).
- **Groups** — the groups of the PI Review Meeting (Edit groups…, General / Misc) moved from the Meeting presentation panel to PO & Team mapping → Groups; the panel links there. The Agenda sentence stays in Edit meeting presentation… (SET-39, PIR-87, PIR-89, PIR-90).
- **Team members** — the Team tree moved from People & access to PO & Team mapping → Team members; an old link or Search settings ("team tree", "product owner", "presenting teams") opens the new place (SET-40, SET-41, CAP-62, SET-26…SET-28).

## v8.4.0 — 2026-11-27

**Added**
- **Start a Table (Build your own) from a file** — ＋ Add page… offers **Start from a file (optional)** while Table (Build your own) is ticked, and an empty Build-your-own page offers **Start from a file…** next to Set up columns…. The pop-up lists each column of the Excel or CSV file's header with its name, a **suggested type** (Number, Date, Currency, Long text, Dropdown with its options from the values, Text), Required and a sample value — all editable — and the preview of the rows; **Save to Git** adds the columns and the valid rows in one change, rows with errors left out and counted. Everything stays editable in Set up columns… (OND-136, OND-137, OND-138, OND-139, OND-142).
- **New columns from Upload Excel…** — columns of the file that the page does not have are listed with a tick box (unticked) and a suggested type; ticked ones are added as new columns in the same save with their values. Needs the right of Set up columns; otherwise the tick boxes are disabled with the reason (OND-140, OND-141).

**Changed**
- Upload Excel… lists unknown columns as columns to add (OND-105) and points a page without columns to Start from a file… (OND-107).

DF-575…DF-582, SM-360…SM-364; LIM-255…LIM-257; TC-OND-138…TC-OND-143.

## v8.3.0 — 2026-11-27

**Added**
- **Page type tick boxes** — ＋ Add page…, Edit and Tool Validations ＋ Add tab… choose the page type with four tick boxes: Table (Build your own), Table (Query), Insights, Dashboard. Only Dashboard alone, one table source, or one table source with Insights can be ticked; the other choices are disabled with the reason, and the form shows the resulting type in words (PGB-22, PGB-01, PGB-05).
- **Table (Query) pages** — a table of the rows and columns of a saved Azure DevOps query, picked as in the dashboards' Add Azure query…; only its reference is saved in the page's file in Git, never a PAT or rows. Each viewer reads the rows with their own PAT when the page opens and with ↻ Refresh; search, sort, Columns, Export and Group by / Filter by column work; the rows are read only. A viewer without a PAT sees the reason. With Insights, the charts read the same rows (PGB-23, PGB-24, PGB-25).
- **Fixed table source** — Edit keeps a page's table source (Build your own or Query); Insights can still be switched on and off. A page file's source is validated when read; an invalid one shows the page read only with the reason (PGB-26, PGB-27; LIM-260, LIM-253).

DF-567…DF-570, SM-356…SM-358; TC-PGB-17…TC-PGB-20.

- **Presenting teams in the PI Review Meeting** — in Admin → Feature & PI setup → PI Review form → Meeting presentation, **Edit presenting teams…** names the teams that present (name, short name, their Epics — an Epic in one team only — in order, ↑ ↓) and the Agenda sentence; saved with the PI Review form in Git (PIR-86, PIR-89).
- **Agenda slide** — after the title: "The following teams will present the Features they have been working on during PI {PI}" (a template) and the teams as a bulleted list, "Name (SHORT)" (PIR-87).
- **One section per team** — after the executive slides, each team's divider (its Features in the PI) and its Features with their reviews, then Other Features; without teams the deck is unchanged (PIR-88).
- **Read tolerantly** — a team in the file that cannot be used is left out with a note, never refusing the file (PIR-90, LIM-262).

DF-590…DF-593, SM-370; TC-PIR-87…TC-PIR-92.

## v8.2.0 — 2026-11-27

**Added**
- Backlog Health can check the team's Features for Active child User Stories and show which parents would change to Active. Review the list, including any Closed Features, before applying the updates (ATM-33).
- Demand Planning UI previews now use the app's stylesheet order and button classes. CI checks the preview instructions against the app entry points (CI-13).

## v8.1.0 — 2026-11-27

**Added**
- **UI design skills** — reusable guidance for each interface component, with checks that named building blocks exist (CI-13, TC-CI-09).

Synced ponkritz/Test through commit dcc705778d99a53019896e61a550cd3cca4c1b6e.

## v8.0.0 — 2026-11-27

**Changed**
- **PI Review** — reviews now use a heading that identifies their PI. Eligible older comments can be converted. The bulk update grid preloads each Feature’s own review, previews its intended change, and reports results with retry for failures (PIR-48…PIR-50, PIR-75…PIR-84).
- **Admin** — seven pages group the settings. Page settings open relevant sections in place. Shared access edits check for concurrent changes, and Git connection actions keep PATs tied to their servers (SET-26…SET-35, CON-130…CON-142).
- **Git refresh** — the required reload brings in the latest Release Details mapping. Loading everything is a separate action on the Git storage page (GIT-36…GIT-38).
- **Time Writing and capacity** — automatic month Task states follow logged hours and the Actuals lock. Planned leave and holidays reduce available capacity (ACT-23…ACT-28, CAP-63, CAP-64).

**Added**
- **PI Review Meeting** — build an offline presentation with executive metrics, Product Owner filters, and month-based long-running Feature limits. Save it to the team’s Git data repository where allowed (PIR-40…PIR-47, PIR-51…PIR-62, PIR-64…PIR-71, PIR-85, EPS-11).
- **Personal setup** — access-role starter views and local User Story templates add shortcuts for individuals. The New Feature form puts Feature DoD in one field and offers Priority (SET-21…SET-25, STT-04…STT-07, BKL-52, BKL-53).

Synced ponkritz/Test through commit `bb44a452859f92ef0b65a6b88cd415052dbcc35a`, using the completed Test2 sync at `31dcb9c329f1905c8d1b3cb2d00dd58e54fe745d` as the source baseline.

## v7.2.0 — 2026-11-26

**Added**
- **Resource Mapping on Home** — open the Resource Mapping table directly from Home when the page exists and you have access (NAV-55).

**Updated**
- **My Tasks [Board]** — use + and − to expand and collapse work items with children (BKL-50).

Synced Test2 through commit `31dcb9c329f1905c8d1b3cb2d00dd58e54fe745d`.

## v7.1.0 — 2026-11-26

**Added**
- **Bulk PI Review** — select eligible Features in My PI Review and submit one review to all of them. The job confirms which Features receive a new comment and which replace your existing review, checks each Feature again before writing, and reports each result (PIR-36, PIR-37, UI-31).

**Updated**
- **PI Review dates** — edited reviews show their latest update time while keeping the original date for PI matching (PIR-38).
- **Git reload** — Load everything from Git runs as a background job and shows progress and results in Background jobs. If it fails, the forced reload restores its retry and connection options (GIT-33…GIT-35).
- **App updates** — when a deployment replaces the code for an open view, use Load the new version to return to the current build (UPD-07).

Synced Test2 through commit `1fc9e4c5c9e3cc4417715ce5c89943273cf42141`.

## v7.0.0 — 2026-11-26

**Changed**
- **Other views move to per-person Git files** — the shared connection file keeps the Stream mapping. Existing Other views move to an unassigned list for admins to assign. New Other views follow the creator’s work email, with verified private storage required for saves and assignments. Existing server PATs and local My views stay on the device (CON-98, CON-119…CON-124, SET-20).
- **Load everything from Git** — the app asks users to reload once after upgrading and when a new Stream mapping version is detected. If every failed read is a server outage or network failure, users can continue for that session and retry at the next start (GIT-29…GIT-32).

**Maintenance**
- Updated dependencies and regenerated the software bill of materials (CI-08).

Synced Test2 through commit `682923743483a9b4fdde1bd9a0c5db755b8abb02`.

## v6.0.0 — 2026-11-26

**Changed**
- **Resource Mapping replaces QE Mapping** — select an On-Demand table and its product and QE columns in Epic setup. Reconfigure existing DP and IOCC mappings against the new source. The Tool Owner can download a copy of the retired Git file before deleting it (NAV-54, EPS-09, DPF-02, CON-117, GIT-28).
- **DP Feature creation** — single and bulk creation use the same release rules. Set start and target dates, choose whether to create month Tasks, and derive selected User Story sprints from milestone dates (DPF-13…DPF-18, EPS-10).
- **Other views** — delete personal views and eligible Windchill exports from their pages (SET-19, CON-116, CON-118).

**Added**
- **Azure DevOps query sources** — use authorized query results in shared dashboards or My dashboard (DSH-17…DSH-23, MYD-26).
- **Named page files** — newly created On-Demand pages and dashboards use readable Git filenames. Owners can review and clean up older copies. File moves and cleanup require a verified private repository (OND-120…OND-131, OND-133…OND-135, DSH-08).
- **PI Review** — Discussions for your own Features load when the page opens, so you can find and edit an existing review (PIR-35).

Synced Test2 through commit `779fbc69bdfd310cea2380b9b82b93bd37d94bed`.

## v5.7.0 — 2026-11-25

**Added**
- **Built-in lists** — configure a shared QE list from Azure DevOps team membership, review refresh changes, and use the list to populate columns in On-Demand tables (LST-01…LST-15, CON-115).

**Updated**
- **PI Review** — review eligible PIs from the configured start date and edit your own posted review from PI Review or My PI Review (PIR-19, PIR-33, PIR-34).

Synced Test2 through commit `19c411d`.

## v5.6.0 — 2026-11-25

**Added**
- **On-Demand table controls** — group and filter rows by column, use a horizontal scrollbar above the footer, and keep collapsed groups out of exports, select all, and row navigation (UI-24…UI-29, OND-132).
- **Pivot tables** — build pivots with nested rows and columns, subtotals, and a custom value label (CHT-74…CHT-83).

**Updated**
- **PI Review** — count a review for the selected PI, record when there are no learnings or struggles, and use the next PI from the Azure DevOps iteration tree. Authorized users can open PI Review Setup from its own page or from either review view (PIR-12…PIR-14, PIR-25…PIR-32).
- **Navigation** — find QMS-0025 under My Work and Backlog Health under Data & governance (NAV-53).
- **Git saves** — show clearer errors and retry once for eligible failures (GIT-27).

Synced Test2 through commit `dc7ffa6`.

## v5.5.0 — 2026-11-25

**Added**
- **My PI Review** — choose a PI, filter Features by person where allowed, and post a review to Azure DevOps. A review can also be added when closing a Feature. The next PI is suggested from Azure DevOps iteration dates (PIR-13…PIR-18, PIR-24, PIR-25, CON-113).
- **PI Review form setup** — authorized users can configure the shared form’s fields, options, defaults, and validation. PI Review also recognizes more comment headings and suggests sections from keywords when a comment has no headings (PIR-08…PIR-12, PIR-19…PIR-23, CON-114).
- **On-Demand table uploads** — download an Excel template with data validation, then preview an Excel or CSV upload and save its valid rows to Git (OND-103…OND-108).

**Updated**
- **Shared views** — Tool Owners can remove a shared view for everyone or delete it with its saved data. Removed connections can be restored, and personal views and PATs are preserved (CON-109…CON-112).

Synced Test2 through commit `e3a82b7`.

## v5.4.0 — 2026-11-25

**Added**
- **Replace values in a column** — preview and save a bulk replacement in QE Mapping or an On-Demand table. On-Demand replacements skip hidden and locked rows and record each change in row history (QEM-13, OND-21, OND-100…OND-102).

**Updated**
- **PI Review** — see each Feature’s latest comment and its date, Struggles, Learnings, and Move to Next PI in the table or drawer. These fields are read from Azure DevOps Discussions (PIR-07…PIR-10).

Synced Test2 through commit `24333e0`.

## v5.3.0 — 2026-11-25

**Added**
- **Tool Validations reporting** — browse the master and expiry lists, Tool List [TFS], Validation Documents [TFS], and custom tabs. Review due-date highlights and the current month’s status. Pulse Check, the Monthly Pack and dashboard sources use the shared validation data (TVL-01…TVL-36, MYD-15, QV-64).
- **Pulse Check reporting** — exclude selected streams from the Pulse Check totals and view cumulative completed releases by stream in the Year view (QV-66…QV-69, MYD-25).
- **Release Classification rules** — set classification rules based on the release number for bulk Feature creation (DPF-10…DPF-12).
- **PI Review** — select a PI, filter its Features and read their Azure DevOps Discussions individually or in a background job (PIR-01…PIR-06).

**Updated**
- **Release Details** — browse one alphabetical list, switch between Selected month and All months including on CP, and open source details from the page menu. Upload newer CSV exports from a Windchill page’s menu (NAV-52, QV-70…QV-72, CON-108).
- **Bulk Feature creation** — use shared mapped Epics for DP, IOCC and Content (QV-59, DPF-04, CNB-01, ADM-05).
- **Git storage** — load the active settings in Change connection, distinguish an unreadable repository from missing files, and preserve connections and PATs during the first sync after a repository switch (GIT-13, GIT-24…GIT-26).

Synced Test2 through commit `60e2518`.

## v5.2.0 — 2026-11-24

**Added**
- **Interactive HTML publishing** — export an offline copy of a table or dashboard with the selected rows, charts, KPIs and drill-down. The destination and schedule remain scoped to the publisher, repository configuration and page. Scheduled publishing checks current authorization and live data (OND-73, OND-76, OND-78, OND-79, OND-90…OND-99).
- **Personal dashboards and shared table defaults** — customize dashboard blocks and allow authorized users to publish default views for their team (MYD-14…MYD-24, UI-20…UI-23, BKL-47).
- **User guide** — open illustrated instructions and short clips made with synthetic data, alongside design documents and private tool validation downloads (DOC-12…DOC-16).

**Updated**
- **People and chart tools** — edit person profiles and access roles in the People view, arrange KPI cards with charts and add rule-based narratives (CAP-58…CAP-62, CHT-51…CHT-69).
- **Git storage** — new connections start with the updated team data repository. Existing connections can switch after confirmation (GIT-13, GIT-24).

Synced Test2 through commit `2abd8ba`. DemandPlanning release numbering is managed by its release workflow.

## v5.1.0 — 2026-11-24

**Added**
- Resize and arrange charts, choose grouped bars or KPI cards, and customize labels, colours, legends, and axes (CHT-15…50).
- Preview table pages with generated sample data, export selected charts to PDF, and publish or schedule standalone HTML to a chosen local file (OND-63…80).
- Manage dashboard view and edit permissions by role, and identify changes made by app users in verified private Git repositories (DSH-14…16, GIT-22…23).

## v5.0.0 — 2026-11-23

**Added**
- Filter On-Demand charts by period and configured fields, with viewer-specific selections and currency filtering (OND-50…60).
- Save table pages as one file per row, lock rows while editing, and hide or show pages and rows (OND-31…40, PGB-19…20, GIT-21).

**Changed**
- GitHub must confirm private storage before row data, locks, or viewer filter settings are written (OND-08, OND-31, OND-35, OND-55).
- Update all clients before converting existing table pages to row files. Conversion changes the saved format (OND-32).

## v4.3.0 — 2026-11-23

**Added**
- Show newer Git data on the affected page and reload that page from its notice (GIT-18…20).
- Enforce unique page names and improve the co-owner picker (PGB-15…18).

## v4.2.0 — 2026-11-23

**Added**
- Configure chart labels, colours, drill-down details and Pareto charts across supported views (CHT-01…14).
- Open On-Demand rows in a details drawer. Saving a row or editing page settings queues the change directly in Git (OND-27…30).

**Fixed**
- Capture the merge base when a save is queued so later edits and retries preserve changes made in the meantime (GIT-17, KB-80).

## v4.1.0 — 2026-11-23

**Added**
- Build and co-own Table or Table + Insights pages in menu groups, with Git-backed settings and rows (PGB-01…14, OND-01…26, CON-103, CON-106).
- Configure custom release streams and use consistent Release page counts, effort views and job feedback (STR-01…07, QV-62…65).
- Build On-Demand Dashboards with KPI tiles, charts and summary tables sourced from saved table pages (DSH-01…12).

**Changed**
- Assign multiple roles and explain restricted hours and move fields in Azure work item forms (CON-104, CON-105).
- Verify that Git storage is private before saving On-Demand pages, dashboards, or Page Builder menu settings, which can include work email addresses or filter values (OND-08, PGB-03, DSH-08).

## v4.0.0 — 2026-11-23

**Fixed**
- **QMS-0025 board: no extra page scrolling on Windows** — the board table no longer stops at 240 px (now 120 px, about three rows), and any page overflow the measurement misses is taken off the table, so the page does not scroll by a few pixels (BKL-45, KB-74).

TC-BKL-34.

- Removed a legacy dashboard containing embedded planning data from the public repository tree and recorded the code-review follow-up in the project backlog.

- Sync Test2's layout, Board filters, Team Overview, close workflow and Azure write-action handling (NAV-50, NAV-51, BKL-40…47, OV-15, CON-102).
- Store LTE and PI Review snapshots in the configured Git data repository (SNP-04…08). The desktop KPI tracker retains its SharePoint workbook reader.

## v3.21.0 — 2026-11-22

**Added**
- **Design documents** — browse, follow links and download the bundled as-built designs for app views, Settings, shared table defaults, runtime architecture and the module catalog from Documentation (DOC-13).

## v3.20.1 — 2026-11-22

**Fixed**
- **Desktop build** — restored the Git-storage interfaces used by shared Azure views, Epic setup, month controls and the Tool Validation Package, so clean macOS and Windows builds compile successfully.

CI-10, CI-11, CON-98, CON-99, EPS-04, MON-24.

## v3.20.0 — 2026-11-22

**Added**
- **Close confirmation** — closing a Feature or User Story now opens a focused confirmation dialog that clearly lists the selected work before the change is sent to Azure DevOps.

BKL-39.

## v3.19.0 — 2026-11-22

**Added**
- **Home navigation and activity controls** — imported the latest upstream Home tiles, profile controls, Time Writing task creation, background task action and usage views into DemandPlanning.

**Changed**
- **Safety and delivery controls** — added lazy page loading, sample-data write safeguards, content security policy coverage, removed-connection handling and the updated verification workflow.

NAV-48, NAV-49, ACT-20, ACT-22, SMP-01, CI-09, CI-11.

## v3.18.0 — 2026-11-20

**Imported upstream — tagged User Story templates**

- Added managed User Story templates that can be tagged to Epics and Release Classifications.
- Linked matching templates directly into the Feature setup and bulk creation flows.
- Retained DemandPlanning-specific storage, validation package, and release behavior.

## v3.17.0 — 2026-11-20

**Imported upstream — date-driven Feature planning and classification sets**

- Added Start Date planning and month Task generation up to a Feature's Target Date.
- Added DoD and User Story templates specific to each Release Classification, including bulk rows.
- Included the latest Azure DevOps and usability corrections while retaining DemandPlanning-specific storage and deployment behavior.

## v3.16.0 — 2026-11-20

**Imported upstream — Epic setup and personalised administration**

- Replaced fragmented Feature setup with a single Epic and Feature setup experience, including controlled inheritance and customization.
- Added Admin overview, settings search, personal views, and personal naming patterns.
- Added bulk QE selection, current on-prem field choices, and IOCC bulk-creation fixes.
- Included current dependency and security maintenance while retaining DemandPlanning-specific Git storage and release behavior.

## v3.15.0 — 2026-11-19

**Imported upstream — permissions, bulk creation, and release placeholders**

- Added the Tool Owner role and Allow/Deny/Not-set permission matrix for controlled access.
- Added IOCC bulk Feature creation and shared or personal bulk-creation Epic selection.
- Added entered CP, DP, and IOCC release-count placeholders when source data is unavailable.
- Retained DemandPlanning-specific Git storage, validation package, and web/Windows deployment behavior.

## v3.14.0 — 2026-11-19

**Imported upstream — stream Feature Epic mapping**

- Added shared settings to choose the Epic or Epics used when matching Features for DP, CP, IOCC, and Content streams.
- Matching and release views use the configured stream Epic set consistently.
- Retained DemandPlanning-specific Git storage, validation package, and web/Windows deployment behavior.

## v3.13.0 — 2026-11-19

**Imported upstream — personal release signatures and capacity clarity**

- My dashboard can show releases and documents signed by the current user in a selected period.
- Capacity uses only the configured team role, never app-access or people-manager permissions, and explains why a user is not counted.
- Added full-width PI checking in Sprint Check and refined New Activity as a pop-up.
- Retained DemandPlanning-specific storage, validation package, and web/Windows deployment behavior.

## v3.12.0 — 2026-11-19

**Imported upstream — Time Writing, Sprint Check and charts**

- Renamed the My Activities view to Time Writing and the Assigned to Me board view to My Tasks.
- Added a compact, icon-capable side menu, feature-closing workflow, and fuller Sprint Check with State fixes.
- Added chart axis names and configurable data labels, with shared display defaults.
- Included Electron 44.11.4 security maintenance while retaining DemandPlanning-specific storage, validation, and deployment behavior.

## v3.11.0 — 2026-11-18

**Imported upstream — desktop zoom controls**

- Added desktop zoom in/out controls and automatic fit-to-window scaling.
- Users can disable automatic scaling and retain their selected desktop zoom level.
- Retained DemandPlanning's controlled validation package, Git-backed planning storage, and web/Windows release pipeline.

## v3.10.0 — 2026-11-18

**Imported upstream — formula profiles, naming rules and Content bulk creation**

- Calculation profiles now support typed Excel-style utilization formulae with validation and a formula bar.
- Added editable naming patterns for Content and IOCC releases, used consistently in release views and reporting.
- Added bulk Feature creation for Content releases under Epic 22919; full (100%) matches are excluded from bulk selection.
- DP Supported reporting now includes only configured releases; included current dependency/security maintenance.

## v3.9.0 — 2026-11-17

**Imported upstream — DP bulk Feature creation**

- DP release records now expose Release Type, QE and candidate QEs.
- Added bulk Feature creation from the Epic 13946 setup, using the configured DP mapping and selected release rows.
- Retained DemandPlanning’s Git-backed storage, validation package, controlled documentation and web/Windows release pipeline.

## v3.8.0 — 2026-11-17

**Imported upstream — DP milestone planning visibility**

- DP releases without a DDT date are now shown in the months of their planned milestones, visibly excluded from completed-release counts.
- KPI Tracker remains available only through its direct route, rather than appearing in the main navigation.
- Retained DemandPlanning’s controlled document package, shared Git planning storage and web/Windows release pipeline.

## v3.7.0 — 2026-11-17

**Imported upstream — KPI Tracker and improved DP release details**

- Added a KPI Tracker that can read a SharePoint Excel workbook through the desktop bridge and store a controlled Git copy for shared reporting.
- DP tables now include Month & Year and Milestones columns; release records consistently expose the improved detail.
- Retained DemandPlanning’s Tool Validation Package, Git-backed planning storage, controlled document exports and web/Windows release pipeline.

## v3.6.0 — 2026-11-16

**Imported upstream — shared settings, calculation flexibility and reporting detail**

- Shared Git planning storage now detects changes made by other users while the app is open, and shares table defaults and release-match settings.
- Calculation profiles can be edited and reset to their built-in definitions, including a Top ÷ Bottom utilization formula builder.
- Monthly Pack now includes Projects & Services capabilities, supports long multi-line bullets, and counts capabilities in Key Takeaways.
- Content release naming now consistently follows the release Title; retained Tool Validation Package, shared storage controls and release pipeline.

## v3.5.0 — 2026-11-16

**Imported upstream — profile-based capacity inputs and people synchronization**

- People & Access can now retrieve display names and work-email values from Azure DevOps for consistent resource mapping.
- Calculation profiles now contain dedicated Funded Hours, Absence and NPRA settings; capacity cards and profile configuration are clearer and more focused.
- Included current upstream dependency/security maintenance while retaining DemandPlanning’s Tool Validation Package, Git-backed storage and web/Windows delivery.

## v3.4.0 — 2026-11-15

**Imported upstream — progressive Feature setup and Monthly Pack editing**

- Simplified Feature creation to a single progressive page: each section unlocks when its preceding details are complete.
- Added a **+** action below every Monthly Pack bullet to insert a new bullet directly in context.
- Included current dependency and security maintenance while retaining DemandPlanning’s Tool Validation Package, shared Git storage and web/Windows release pipeline.

## v3.3.0 — 2026-11-12

**Imported upstream — people, access and guided Feature creation**

- Consolidated people, access and capacity roles into a clearer Admin experience, including resource mapping and the choice to remove a person from capacity.
- Redesigned New Feature creation into four guided steps: Feature details, DoD, optional User Stories, and month estimates.
- Included current upstream security/dependency maintenance (Electron, Vite, React plugin, indexedDB test support and oxlint), while retaining DemandPlanning’s Tool Validation Package, shared Git storage and release pipeline.

## v3.2.0 — 2026-11-11

**Imported upstream — configurable calculations and insight controls**

- Added calculation profiles, including selectable funded working hours per day and a locked-figures snapshot for consistent month-level reporting.
- Added Admin-managed **Bucket rules** and **Insight thresholds**, with validation to prevent duplicate names and values.
- Improved utilization and workload calculations, including unplanned absence, and clarified labels across the dashboard and Pulse Check.
- Included upstream security/dependency maintenance while retaining DemandPlanning’s Tool Validation Package, shared Git storage and web/Windows delivery.

## v3.1.0 — 2026-11-08

**Imported upstream — capacity and workload improvements**

- Added **Team overview → Old Calculation** for a selected month: net capacity, plan, actuals, availability and utilisation by person, with a team total.
- Admins can set a shared **Standard Hours** breakdown and choose which shared-time groups count in the calculation; removed people are excluded from capacity and team totals.
- Added My Activities support for normal work Tasks, and clearer first-start guidance when an Azure DevOps fetch fails.
- Retained DemandPlanning’s Tool Validation Package, Git-backed planning/lock storage, web and Windows deployment, and private credential safeguards.

## v3.0.0 — 2026-11-07

**Imported upstream — major workflow change**
- Synced Test2 revision b75d753: standardised Feature, User Story and Time Writing Task creation so every entry point follows the same Epic setup, Area and Iteration rules.
- Added state propagation, streamlined My Activities, and a guided setup that can suggest the signed-in work email and links users to the token-creation pages.
- Included upstream dependency/security maintenance (MSAL 5.28.0, Vite 8.3.6 and undici 7.30.2), while retaining DemandPlanning’s web/Windows deployment, private Tool Validation Package and local credential protections.

## v2.0.0 — 2026-11-06

**Imported upstream — major workflow change**
- Synced Test2 revision 8497791: replaced the former Monthly Time Writing and Bulk Actions surfaces with My Activities, Sprint Check, Capacity vs Actual and Planning Overview.
- My Activities consolidates personal activity planning and reporting; the new views provide sprint hygiene and testing-focused capacity/delivery analysis.
- Retained DemandPlanning’s web/Windows deployment pipeline, private Tool Validation Package, browser-safe credentials and published-version safeguards.

## v1.11.0 — 2026-11-06

**Imported upstream**
- Synced Test2 revision 48be88a: training and leave are distinguished from the User Story or Task tags, including historical-hour imports; missing leave/training stories can be added through the monthly workflow.
- Included the upstream Personalize and View-as usability refinements, strengthened work-item field handling, and the associated validation, DFMEA, security and known-issue updates.
- Retained DemandPlanning release identity, browser/Windows deployment, private Tool Validation Package support and current monthly-lock safeguards.

## v1.10.1 — 2026-11-06

**Fixed**
- Made the browser end-to-end fixture helper platform-safe: Windows file URLs are now converted to native paths before Playwright uploads fixtures.

## v1.10.0 — 2026-11-06

**Imported upstream**
- Synced Test2 revision 01930cf: Plan and Actual lock dates now belong to the selected month in shared capacity settings, including defaults, independent early locks and audited reasons. The lock state refreshes across pages as time passes.
- Historical planning-workbook imports keep all rows while the selected cut-off is applied immediately, so moving the cut-off later includes the earlier month without a re-upload.
- Included upstream security/package maintenance, including the minimatch v9 override.
- Retained DemandPlanning's release identity, Windows/web deployment, private Tool Validation Package downloads and destination safeguards.

## v1.9.0 — 2026-11-06

**Imported upstream**
- Synced Test2 revision dd689e8: Admins can safely inspect the app as another person or role in a read-only session; all write paths are blocked while viewing as another identity.
- Resources can include Azure DevOps team members, assigned people, historical-hours people and manually added people, so mapping can be completed before time is recorded.
- Historical-workbook imports now accept the Epic/Feature number formats Excel commonly writes and identify unreadable values.
- Retained DemandPlanning's release identity, Windows/web deployment, private Tool Validation Package downloads and selected-month Plan/Actual lock persistence.

## v1.8.0 — 2026-11-06

**Imported upstream**
- Synced Test2 revision aa897ce: historical hours can be imported from the planning workbook into the private Git data repository and used in reporting before the Azure DevOps cut-off; group rows, holidays, leave and training are handled per the source data.
- Team and release reporting now treat a release as present in every month containing a dated source document; Pulse Check avoids unnecessary recalculation, and the navigation offers Expand all / Collapse all.
- Retained DemandPlanning's release identity, Windows/web deployment, selected-month Plan/Actual locks, private Tool Validation Package downloads and existing data safeguards.

## v1.7.0 — 2026-11-05

**Imported upstream**
- Synced Test2 revision e26eeb5: My dashboard as the start page; Team overview with six headline tiles and grouped analysis; personal sections, menu pins and saved filters in Git; Team insights access defaults; and calendar Quarter, Half-year and Year periods in Pulse Check. The retired hidden Insights workspace is removed.
- Imported release-title changes (no generated v prefix, existing titles still match), CP PF1.0/PF2.0 title parsing, and the dependency updates including Electron 44.10.2 and oxlint 1.91.0.
- Retained DemandPlanning's version history, destination deployment identity, private validation downloads, selected-month lock persistence and the Excel reader fix. macOS packaging remains disabled.

## v1.6.2 — 2026-11-04

**Fixed**
- Plan and Actual controls now belong to the selected work month. Defaults are the 5th of that month for Plan and the 5th of the following month for Actuals. Dates, independent Automatic/Locked/Unlocked modes and a required reason are saved explicitly, including months without an existing record.
- Save month controls persists to the configured private Git planning file when connected, with conflict detection for that month and preservation of other shared settings. Without Git, controls persist locally with a warning. Existing files without periods remain compatible; legacy same-month default Actuals dates are corrected.
- Manual Unlock now reopens entry after a deadline. Open Monthly and Task editor forms re-evaluate locks as time passes; staged saves recheck the current lock. No Azure hierarchy tagging or Access redesign is included in this fix.

## v1.6.1 — 2026-11-04

**Changed**
- Synced Test2 revision 45924db: updated build-time `@vitejs/plugin-react` from 6.1.2 to 6.2.1 and its lockfile, including semver 7.8.6. Destination version history, private validation document downloads, Excel reader fix and deployment settings are retained.

## v1.6.0 — 2026-11-03

**Added**
- Documentation → Tool Validation Package: browse, search, refresh and download the private repository's process references, blank templates, draft records and supporting registers in their existing formats, in Web and Windows Desktop. Uses Settings → Storage → Git storage; a PAT with Contents: Read on the private repository is sufficient.
- Files are retrieved on demand using authenticated GitHub API requests, including binary documents above 1 MB. Package contents and PATs are not bundled into the public app or saved in its data exports. Downloads do not indicate validation approval or execution.

## v1.5.1 — 2026-11-02

**Imported upstream**
- Synced Test2 revision e4700b5: connection backup/cleanup controls, blank Parent Epic on new Features, hardened imported links/rich text/Excel limits, and SHA-pinned GitHub Actions with Dependabot. Destination version and Windows-only deployment settings are retained.
- Synced Test2 revision 52c87da: editing a stream mapping opens its connection dialog; associated tests and documentation updated.
- Force-synced Test2 revision 6c94c9f, replacing the earlier table wrapper with its rebuilt table design and shared Table defaults settings. Destination release identity and deployment settings are retained.
- Synced Test2 revision caf75cb: multiple configurable ECP exports, QE Mapping add-row dialog with resource selection, consolidation/raw-data tabs and compact Release Details actions. Destination table controls, styling, version and release settings are preserved.

**Fixed**
- Table controls follow the app's existing theme, button shapes, spacing and menu styling. Resize guides appear on hover or focus; density stays consistent with existing tables.

## v1.5.0 — 2026-11-02

**Added**
- Shared table default across data views: adjustable widths, drag-and-drop and keyboard column ordering, selective columns, wrap text, Compact / Comfortable density and CSV / Excel export of displayed rows and selected columns. View preferences are saved per browser and table; Reset view restores defaults.

## v1.4.1 — 2026-11-02

**Changed**
- ECP's release table and its CSV name the columns **Project No** and **Project Name** instead of Release and Release name (CON-86, TC-CON-54).

### Imported upstream v1.14.0 — 2026-11-02

**Changed**
- **QRE is renamed ECP** (menu, Pulse Check, Monthly pack, Create Feature "ECP | …"); an export imported earlier as "QRE" shows as ECP (CON-83, CON-85).
- ECP reads a Location as "Parent folder/Project number Project name/Phase/…": the release is the **second folder**, shown as "<number> <name>" (e.g. "123456 Patient Monitor"), with every document under it; a leading "/" does not count, and a number that is not "PJ-…" is kept as written, never "v<number>" (CON-83, TC-CON-51).

### Imported upstream v1.13.1 — 2026-11-02

**Fixed**
- The QRE export did not reach the QRE page when its file was not called "QRE…": "＋ QRE" (and "＋ S&S IT") now import the file named after the stream, so it becomes that stream's page, Pulse Check and Monthly pack source (CON-85, TC-CON-53, KB-23).

### Imported upstream v1.13.0 — 2026-11-02

**Changed**
- **QRE**: a release is now the Location folder at index 2 whatever its name, and every document anywhere under it counts to it; a "PJ-<number> <name>" folder is still split into number and name. Folders deeper down are no longer read as projects of their own (CON-83, TC-CON-51).

### Imported upstream v1.12.1 — 2026-11-02

**Fixed**
- Leave in Bulk actions still showed "Choose story" when your leave Feature holds one story of yours per leave type (PTO, Sick Leave, Unplanned Leave): each open story of yours is now its own Leave row ("Your name › PTO"), and ticking it creates that month's Task under that story, never duplicated (ATM-26, TC-ATM-18, KB-22).

### Imported upstream v1.12.0 — 2026-11-02

**Added**
- **QRE** joins the default streams under Release Details → Windchill exports: each release is a project "PJ-<number> <name>" read from the Location path at index 2, otherwise read like S&S IT (month, Pulse Check, Monthly pack, QMS-0025 match, Create Feature "QRE | PJ-1234 Name") (CON-83, TC-CON-51).
- **BRITE** has a place at the root of Release Details, not set up yet (CON-84, TC-CON-52).

**Fixed**
- Leave in Bulk actions showed "Choose story" on a shared leave Feature where everyone keeps a story of the same title: your month Task now goes under your own story there (any title), else a new one of yours — never under a colleague's (ATM-25, TC-ATM-17, KB-21).

### Imported upstream v1.11.0 — 2026-11-02

**Added**
- Bulk actions lists your leave Features (PTO, Sick Leave, Unplanned Leave) in a separate **Leave** list, unticked and never counted as missing; tick the leave you take that month (ATM-24, TC-ATM-16).
- **＋ Time Writing Task** on every Feature and User Story row of the QMS-0025 backlog and of Assigned to Me adds this month's Task for you under that Feature, by the Bulk actions rules (BKL-22, TC-BKL-12).

**Changed**
- The QMS-0025 backlog opens filtered to you (Assigned to me ✕), with the items above and below yours; clear it to see everyone's until the next start (BKL-21, TC-BKL-12).

### Imported upstream v1.10.0 — 2026-11-02

**Changed**
- The Absence Epic is now **Team Holidays and Training** (same ID). Training under it — a Task, Story or Feature titled with "Training", such as each person's *Training - Time Writing* story — counts as NPRA, not absence; PTO, Sick Leave, Unplanned Leave and the common holidays stay absence. Bulk actions and Assigned to Me offer the month Task for your own Training story. Settings names the Epic accordingly (CAP-16, TC-CAP-06).

### Imported upstream v1.9.0 — 2026-11-02

**Fixed**
- The work email was lost after an app update (Force Update): the app read it from the first saved connection instead of the Time Writing one and then saved the empty value back (KB-20).

**Changed**
- Your work email is now a setting of its own: Settings → Azure DevOps → **Your work email**, the first section. It is not part of the Time Writing connection or the stream mapping, and updates, Git syncs and connection edits do not change it; the Time Writing connection form no longer asks for it. On the first start the email already on your Time Writing connection is taken over (CON-82, TC-CON-50; DFMEA DF-43; SECURITY-ASSESSMENT SM-22).

### Imported upstream v1.8.0 — 2026-11-02

**Changed**
- Time Writing prompts in Bulk actions and Assigned to Me now cover every Feature where you have a User Story in your name — in any state but Removed, your own Time Writing story included — as well as the Features assigned to you; before, only open stories that were not Time Writing stories counted, so Features shared with a colleague could be missed. On a shared Feature, each person's month Task goes under their own Time Writing story, never under the other person's (ATM-23, TC-ATM-15).

### Imported upstream v1.7.0 — 2026-11-02

**Changed**
- Settings is now its own menu group with one page per area (Azure DevOps, Storage, Access, Feature setup, and for shared roles Capacity & periods, Resources, Master data, Monthly pack, Audit) instead of tabs on one page; the header names the page. Long pages are split into sections shown one at a time — Azure DevOps: Servers and PATs, Stream mapping, Other views, Read-only sources, Synthetic sample; Storage: Git storage, Load from Git, Shared setup in Git, SharePoint; Capacity & periods: Capacity and absence, Holidays and common activities, Period control. The last page and section are remembered, and Get started and the menu's ＋ entries open the section they are about (SET-14, NAV-17, TC-SET-06; NAV-04 retired).

### Imported upstream v1.6.0 — 2026-11-02

**Added**
- Successor and Predecessor IDs: work items read from Azure DevOps keep the IDs of their Successor and Predecessor links (Dependency link type). A view of its own — a connection that is not a stream or a stream's data set, such as an on-prem release query — shows them as **Successor ID** and **Predecessor ID** columns, sortable, searchable and in the CSV. Stream views are unchanged (CON-81, TC-CON-49).

### Imported upstream v1.5.1 — 2026-11-02

**Fixed**
- New users got the admin's work email pre-filled on their Time Writing connection, and with it the admin's access role and "my" work (KB-19). The work email is now personal: it is never written to the shared connection setup in Git, an email in an older file is ignored, a sync keeps the email entered on the computer, and an email inherited from the file is cleared once so each user enters their own (CON-80, TC-CON-48; DFMEA DF-43; SECURITY-ASSESSMENT SM-22).

### Imported upstream v1.5.0 — 2026-11-02

**Added**
- Create Feature on every stream: the IOCC, Content and Tool Validations release tables now end with the same **QMS-0025 match** column as DP, CP and S&S IT — the matched Feature / User Story, else the closest item and **Create Feature** on every release without a Feature, titled "{stream} | {release name} | v{release}" (QV-46, TC-QV-26). Before, these streams offered it only on releases that were not tracked or matched below the threshold.

**Changed**
- The Time Writing Feature column of those tables keeps its match and hours but no longer has its own Create Feature button (one per release, in the new column).

### Imported upstream v1.4.2 — 2026-11-02

**Changed**
- Daily package update: Electron 44.10.0 → 44.10.1 (desktop runtime, patch release); tslib no longer needed in the lockfile. SWBOM regenerated (CI-08).

**Security**
- `pnpm audit`: 1 moderate finding before and after — GHSA-g3hv-75wg-m249 in the build-time minimatch 3.x, 5.x and 9.x copies of electron-builder, which have no patched release in their lines (accepted, KB-16); not shipped. Secret scan of tracked files and history: clean.

### Earlier v1.4.1 entry — 2026-11-01

**Changed**
- Pulse Check: the DP **Supported Releases** list under the release quadrants is folded by default, showing only its title and count; **Show list** opens it when needed and the app remembers the choice per viewer (QV-32, TC-QV-17).

## v1.4.0 — 2026-11-01

**Added**
- Automatic tagging: every merge to main that passes the Windows, macOS and end-to-end builds is tagged `vX.Y.Z` by CI and gets its own GitHub release with both installers, their checksums and its entry from these release notes; nobody tags by hand (CI-10, `scripts/release-entry.mjs`).

**Changed**
- CONFIGURATION-MANAGEMENT.md §2, §4, §5 and §7, README and CLAUDE.md: tagging is done by CI, not after the merge by hand.

**Known issues**
- v1.3.0 (commit `503232d`) has no tag: it was merged before tagging was automatic, and the tag could not be pushed from the development session (LIM-13).

## v1.3.0 — 2026-11-01

**Added**
- Release notes with a version history, and a configuration management plan ([CONFIGURATION-MANAGEMENT.md](CONFIGURATION-MANAGEMENT.md)); every merged change now bumps the version and adds its entry here (CI-09).
- The stream mapping set by an admin in the shared setup in Git (DP, CP, IOCC, Content, Tool Validations and DP's data sets) is enforced for every user at their next start; an admin's change is saved to Git on every Save or Set up, with **Save stream mapping to Git** to write it again (CON-79, #178).

**Changed**
- DEVELOPMENT-PROCESS.md §8 (configuration management) now points to the configuration management plan; CLAUDE.md asks for the version bump and the release-notes entry in every pull request.

## Before v1.3.0 — 17 October to 1 November 2026

Versions 1.0.0 (17 October 2026) to 1.2.2 were released without individual notes; their changes are in the Git history and the merged pull requests up to #177. The main features of that period:

- **Planning and time writing:** Monthly Time Writing with planning and actuals locks, ad-hoc tagging after the planning lock, Assigned to Me, Bulk actions (month Tasks up to the Target date, move to the current Sprint, state checks), shared-activity month Tasks, New Feature / New User Story / Edit work item forms with Discussion, background jobs.
- **Capacity and insights:** capacity model with joining and leaving dates, Dashboard, Pulse Check, Monthly pack (.pptx in the team template), Backlog Health.
- **Release details:** DP from its own query with DDT month counts and the QMS-0025 match; IOCC, Tool Validations and Windchill (S&S IT) release counting; CP release reporting from QA/QE signatures in the release-folder tree query; tree and direct-links queries; Create Feature from every release view.
- **Settings and sharing:** servers with one PAT each, stream mapping, access roles, Feature setup per Epic, shared setup in Git, QE Mapping.
- **Validation Package:** three-level requirements, generated traceability matrix, test, UAT and verification plans, DFMEA, security assessment, known issues, software components and SWBOM, development process, E2E suite, daily dependency and secret check.
