# I&D Quality Demand Planning

*Formerly “Demand Planning Hub”. The desktop installer and its update feed keep their file names (`Demand-Planning-Hub-Setup.exe`, `Demand-Planning-Hub-mac.dmg`) so installed apps keep updating.*

Windows desktop MVP for demand planning, effort tracking, capacity, release milestones, governance and monthly reporting.

**User guide: [docs/USER-GUIDE.md](docs/USER-GUIDE.md)** — how to use the app, task by task, with screenshots and short clips. In the app, open it from **Documentation** or from **User guide** in the profile menu. **Ask the app** in the top bar answers questions from it (HLP-01). **Documentation → Version history** lists each release with all pull requests named in its release notes. IDs: DOC-15.

**How it works:** [docs/TECHNICAL-DESIGN.md](docs/TECHNICAL-DESIGN.md) holds the detail of each feature, under its requirement ID.

## Current baseline

The app is written in TypeScript against the React API and rendered with Preact. An Electron shell makes the desktop app. It starts with synthetic sample data until you connect Azure DevOps and Git. IDs: NFR-10.

With the synthetic sample loaded and no roles file in force (the demo without Git storage) you are its sample user, a **Tool Owner with every right**: every page, Admin included, and **＋ Add page…** can be tried. What you add stays in the open app only — nothing is written to Azure DevOps or Git, and a reload forgets it. IDs: SMP-07, LIM-787.

Implemented in the MVP UI:

- **Menu**: Home, QMS-0025, Data insights, My work, Release Details, Insights, Data & governance and Admin. Each heading can be collapsed; the app remembers it in this browser. IDs: NAV-58.
- **Search pages and settings** (Ctrl K), Ask the app and the search on Home find every page, tab, document and setting. IDs: NAV-105, ADM-03.
- **Epics** are chosen everywhere with one searchable list, "#id title". IDs: UI-85.
- **Section index**: Documentation and Design defaults list their sections on the left, in groups with a filter. IDs: UI-63.
- **Team overview** (formerly the Dashboard): pick Year, Quarter and Month, then see the team's planned and actual hours, utilization and releases for that period. IDs: CAP-35, CAP-36, CAP-37, CAP-40, CAP-41, CAP-42, CAP-43, CAP-44, CAP-45, CAP-46, CAP-47, OV-15, OV-16.
- **Backlog Health** (what the Scrum Master needs from the backlog): open work in Sprints that have ended, Features without DoD, unassigned work — for everyone, with CSV export
- **People & access** (Admin): each person's Azure DevOps name, work email, roles and rights in one place. IDs: CAP-49, CAP-57, CAP-59, CON-104, CON-130, CON-131, CON-132, CON-133, CON-134.
- **Roles and access**: the roles Admin, Product Owner, People Manager, Scrum Master and Team Member decide which menu areas a person sees and what they may do.
- **People**: the people read from Azure DevOps, with their region, capacity and role. Admins can add details that Azure DevOps does not hold. IDs: CAP-58, CAP-59, CAP-60, CAP-61, CAP-62, CON-135.
- **View as** (Admins only): see the app as one person or one role sees it. Nothing is saved while you view as someone else.
- **Time Writing** (My work): your month on one page. Plan and record your hours on Azure DevOps Tasks, add ad-hoc work and see your totals. IDs: ACT-11, ACT-17, ACT-20, ACT-21, ACT-22, ACT-23, ACT-24…ACT-27, ACT-28, ACT-29, ACT-32, ACT-34, ACT-39…ACT-44, ACT-45…ACT-51, ACT-52, BKL-26, CAP-63, CAP-64.
- **Sprint check**: move your open User Stories from past Sprints to the current one, and check the states of your items.
- **Feature setup per Epic** (Settings): the optional User Stories, title fields, Acceptance Criteria (Feature DoD) and the default hours of a new month Task for each Epic
- New work items are **always assigned** — to the person chosen, else the creator
- Person boxes (Time Writing, My Tasks [Board], Sprint check, Team / Individual) that list everyone on click and narrow as you type
- **Sharing through a private Git repository**: planning data, the shared connection setup, on-premises view data and Windchill exports. Use **Load from Git** to read them.
- **Windchill exports**: import a Windchill search exported to CSV. It becomes a page under Release Details that lists the releases and their documents.
- **IEN (Capabilities)**: a Windchill stream (key ECP). Import its export under a name that starts with "ECP"; each release is a project with its documents. IDs: STR-19.
- **Tables** follow one design default: resize and move columns, sort, filter, group, export, and choose the columns you see. With **Wrap text** on, a table takes the full width of its panel and long text wraps at its column's width. IDs: LIM-14, LIM-103, OND-132, UI-24, UI-25…UI-28, UI-78.
- **Charts** name their axes and can show **Data labels** (the values on the bars, points and slices).
- **Design defaults** (Admin → Design defaults): the team's shared design, with a tab for each kind of component, from Page layout to UI defaults. Each tab shows its values and fixed rules; **Edit…** changes them with a preview. **Dates & numbers** sets one on-screen format for everyone: dates as 2026-12-18, 18 Dec 2026 or 18/12/2026, the hour decimals, the thousands separator and the number style 1,234.5, 1.234,5 or 1 234,5; exports, Git files and Azure DevOps keep their own formats. IDs: UI-45…UI-47, UI-50, UI-51, UI-52…UI-59, UI-80, UI-81, LIM-719.
- **KPI tiles with a change**: a tile that compares shows its change one way on every page — +, − or ±0 with the difference, green or red when one direction is good, and "against" what it is compared with (Pulse Check's Change, Team overview). IDs: UI-82.
- **Group by on every table** (UI-61, UI-62): every table has **Group by** in its filter row. It lists the columns whose values repeat. Values that differ only in case form one group (LIM-720).
- **Filter rows on one line** (UI-49): the filters of a table or dashboard stand on one line. **▾ More filters (n)** shows the rest, and **▾** folds the row.
- **A table's actions on the right** (UI-83): **＋ Add row**, **＋ New template**, the bulk edit of the ticked rows and **Create Features (n)** stand on the right of the table, before **Columns** and **Export** — not among the filters, and still shown when the filters are folded.
- **Content / Model Releases**: the Content stream also lists the model releases from the Service Platform Windchill export. IDs: CMR-01…CMR-21.
- **Content releases by Title**: Content names each release by its document title everywhere.
- **Stream names**: the streams DP, CP and IOCC are shown as Digital Platform, Clinical Platform and Interoperability. IDs: LIM-600, LIM-601, STR-11…STR-14.
- **Stream name**: the Windchill stream S&S IT is shown as Service Platform. IDs: LIM-683, STR-15.
- **Stream name**: the Windchill stream ECP is shown as IEN (Capabilities). Its key stays ECP. IDs: STR-19.
- **Faster Digital Platform pages**: Digital Platform and the streams read like it (a copy made with Duplicate stream…) no longer keep the window busy without end. Coming back to such a page, or switching to another page and back, reuses the QMS-0025 match. The first opening after new data still takes a few seconds with a large board. IDs: NFR-12, KB-361, LIM-785.
- **Streams and their sources**: Admin → Streams → Stream mapping shows each stream with its sources under it, each with its role. IDs: LIM-735, STR-16, STR-20.
- **＋ Add stream…** is always on the Stream mapping. The Tool Owner adds a stream there and picks its Epics from a list. An added stream works like the other streams. IDs: STR-17, STR-18.
- **Duplicate stream…**: ⋯ on a stream's row of the Stream mapping makes a copy of the stream with its rule, matching, Epics and query. Both read the same data until you change the copy's query. IDs: LIM-736, LIM-737, STR-21…STR-23.
- **Several sources under one stream**: ⋯ on an Azure DevOps stream's row of the Stream mapping → **Further sources…** adds Azure DevOps connections, Windchill exports and manual uploads (a CSV file imported through Import Windchill export) to the stream. Its counts are added up everywhere (Pulse Check, Download (Excel), Monthly pack, My dashboard, PI Review); a release found in two of its sources counts once. The stream's menu entry opens its own (first) source. Download (Excel) names each row's **Source** and **Source type** (Azure DevOps, Windchill, Manual upload). IDs: STR-42…STR-46, LIM-795…LIM-797.
- **Save the connection presets from the app**: Admin → Streams → Connection presets → **Save connections as presets…** writes the Stream mapping's connections to `connection-presets.json` in Git storage, without any PAT. IDs: CON-162.
- **A copy of Digital Platform has its own Epics** (STR-25): its QMS-0025 match searches the Epics set in its **Edit**, and **Admin → Streams → Bulk creation** has a row for its own bulk creation Epic. It also has its own bulk creation dates and milestone Sprints (Off until turned on, STR-28).
- **Streams load from Git by themselves** (GIT-60…GIT-62): the Stream mapping, the Windchill exports and added streams load at start, every 5 minutes and when you open a stream page — no pop-up unless the load fails. After a new release the app shows **Loading the new version…** and loads it (UPD-10).
- **Pedestal and DHFI removed**: the retired data sets of Digital Platform are gone. A saved connection named after one is an ordinary connection under Other views. IDs: STR-24.
- **Tool Validations**: the built-in source is shown as "Tool List [TFS]". IDs: TVL-57.
- **Tool Validations**: each other source has its own tab. IDs: TVL-58.
- **Tool Validations**: on a source's tab a switch **Table · Source** chooses the view (Table first); each tab keeps its own choice. IDs: TVL-76.
- **Tool Validations**: each other Tool List source is one tab with the views **Preview before merge · Source Mapping** — the rows as mapped with **Merge into master list…**, and the mapping. A manual list has its table page there too, as the first view **Working Page**. IDs: TVL-87, TVL-88.
- **Every Release page looks the same**: the source bar, up to three count tiles, then the tabs Releases and Source data. IDs: QV-70, QV-72, QV-73, QV-74, QV-84, TVL-23, UI-33.
- **Interoperability** is counted by its document titles, whatever its query returns. IDs: LIM-711, QV-36, QV-90…QV-103, QV-104.
- **Formula columns**: add a column that is worked out from other columns to the Source data and Releases tables and to On-Demand pages, also with a value looked up in an On-Demand page (XLOOKUP, VLOOKUP). IDs: LIM-587, LIM-588, LIM-807, OND-145…OND-152, OND-201, QFC-01…QFC-19.
- **Tool Validations master list**: the tools, their validations and when each expires, with an Expiry list, the master list, sources and setup. IDs: GIT-17, LIM-583, LIM-660, TVL-01…TVL-18, TVL-24…TVL-30, TVL-32, TVL-34…TVL-54, TVL-57…TVL-64.
- **Tool Validations from two queries**: the stream can read the Tool List query and the Validation Documents query together. IDs: TVL-19…TVL-22, TVL-31, TVL-33.
- **Stream mapping** shows every connection. A renamed connection can no longer empty the master list. IDs: CON-153…CON-155, KB-339, KB-340, LIM-659, TVL-55, TVL-56.
- **In use and Clean up duplicates…**: Stream mapping shows which connections a stream reads, and removes duplicates. IDs: CON-156…CON-158.
- **Counted releases as a data source**: My dashboard and PI Review Insights can read the rows of Pulse Check's Counted releases. IDs: QV-77, QV-97.
- **Pulse Check → Streams not counted**: leave chosen streams out of Pulse Check's counts. IDs: QV-66, QV-67.
- **Pulse Check → Counted releases**: one table of every release behind the Completed and Supported counts. IDs: LIM-617, LIM-618, OI-51, QV-58, QV-66, QV-75, QV-76.
- **Pulse Check → PI and Date range**: count the releases of a PI or of any date range up to 3 years. IDs: LIM-670…LIM-674, QV-80…QV-83.
- **Pulse Check → this period against another**: compare the Completed and Supported counts of two periods (Month, Quarter, Half-year, PI and Date range). IDs: QV-101, QV-102.
- **Pulse Check → Download (Excel)**: one Excel file of a quarter, half-year, year, PI or date range — one sheet per period with every release behind its counts, every Feature and User Story, with their dates. IDs: LIM-773, QV-105.
- **Pulse Check workbook: Summary from the data, with charts**: the Summary counts the rows of the file with Excel formulas, shows the app's numbers beside them and a line chart of the months. IDs: QV-108.
- **Pulse Check → this period against another**: two line charts, shown at once in the Year, Quarter, Half-year, PI and Date range views — the completed releases per month and their running total (which ends at the period table's Total, exactly), the period beside the one compared with (Compare with: Previous period or Same period last year; a Year against last year), with Years / Periods 2 · 3; the Month view keeps the Completed and Supported chart. Each chart exports as an image, Excel or CSV, and the period tables export too. IDs: QV-110, QV-111, QV-112, QV-128, QV-129, QV-130, QV-131.
- **IEN Pulse Check source**: the Tool Owner chooses whether Pulse Check counts IEN from its Windchill exports (default), from the Features of chosen Epics (also those under their child Epics), or from both — one count on every part of Pulse Check, and the same number on My dashboard, in the Monthly pack and in PI Review. IDs: LIM-783, LIM-784, STR-32…STR-37.
- **Release pages → PI and Date range**: every Release page can show a PI or a date range. IDs: LIM-693, LIM-694, QV-84…QV-86.
- **BRITE**: a place at the root of Release Details, not set up yet — it will list releases once its exports and rules are known.
- Separate Board view for the parent/child tree, state filters and release Feature/Story/Task creation; Azure DevOps handles connection settings, saved PAT and data fetch ([setup](docs/azure-devops-connection.md)).
- Capacity from Azure Time Writing Tasks (Pulse Check → Last month): who is overloaded or has free time, hours per stream, and absence.
- Compact header (page title, one data status with Refresh, month where used, theme) and data notices shown once, not per page
- Read-only release source: a second Azure project queried with a saved WIQL query, releases listed per stream from the Area Path and cross-checked against Time Writing items

- Unified dashboard for plan, actuals, variance, ad-hoc work, utilization and milestones
- Activity register with process owners, resources, bands and measurable complexity
- Monthly planning and actuals; automatic month-level ad-hoc classification after planning freeze
- **Month locks**: each month has a last day to update the plan and a last day to update the actuals. Admins set the days. IDs: MON-25.
- **Business time is UTC**: the app decides which month a date falls in by UTC. IDs: NAV-51.
- **Between Sprints**: when no Sprint holds today, the app uses the Sprint that ended last. IDs: NAV-59, PIR-25.
- TFS/Windchill/manual release staging model
- JSON backup and restore of the browser data (Admin → Data & history)
- Owner, Admin, Process Owner, Contributor and Viewer role model
- Resource list read from Azure (Assigned To), with region, role and reporting line kept in the shared app data; admin-controlled master data

## Documentation

**SWBOM.** `docs/SWBOM.md` and `docs/swbom.cdx.json` list every third-party component with its version, licence and hash. Regenerate them with `pnpm swbom`.

The same documents are in the app under **Data & governance → Documentation**. They come with each build. The tabs are grouped by V-model phase (DOC-17).

- [User guide](docs/USER-GUIDE.md): for end users — how to set up the app and do each task. IDs: DOC-12…DOC-14.
- [Validation package](docs/VALIDATION-PACKAGE.md): the index of the validation documents, with the V-model map and the approval table.
- [Data flow](docs/DATA-FLOW.md): a chart of where the data comes from, where it is kept and where it goes. IDs: DOC-29.
- [Requirements specification](docs/REQUIREMENTS-SPECIFICATION.md): user requirements (UR), system requirements (SR) and detailed "shall" requirements with rationale, verification method, priority and use-case trace.
- [Traceability matrix](docs/TRACEABILITY-MATRIX.md): generated by `pnpm trace`; the chain from use case to test case and software component, with the gap list.
- [Known issues](docs/KNOWN-ISSUES.md): known bugs, open issues needing a decision, accepted residual risks and limitations.
- [Software components](docs/SOFTWARE-COMPONENTS.md): every source file by layer, the third-party components (SOUP) with versions and licences, the platforms, and the known vulnerabilities with their handling.
- [Security assessment](docs/SECURITY-ASSESSMENT.md): code analysis and penetration test of the build, the product security risk assessment, and the mitigations traced to requirements and test cases.
- [DFMEA](docs/DFMEA.md): design failure modes per function with severity, occurrence, detection, controls traced to requirements, and open actions.
- [Development process](docs/DEVELOPMENT-PROCESS.md): the life cycle mapped to ISO 13485 §7.3 / §4.1.6, IEC 62304 and the FDA Computer Software Assurance guidance, the change procedure and the gaps.
- [Technical design](docs/TECHNICAL-DESIGN.md): how the app does what the requirements say — the architecture overview and the detail of each requirement area.
- [Test plan](docs/TEST-PLAN.md): test cases with steps and acceptance criteria for every requirement, and the coverage matrix.
- [Verification plan](docs/VERIFICATION-PLAN.md) and [UAT plan](docs/UAT-PLAN.md).
- [Azure DevOps connection setup](docs/azure-devops-connection.md).
- [Day-to-day demo deck](Demand-Planning-Demo-Day-to-Day.html): an HTML presentation for a hands-on session. Open it in a browser.

## Run

The browser app loads each page when you first open it, so the first download is small (NFR-08).

Requires Node.js and pnpm.

```powershell
pnpm install
pnpm dev
```

Desktop development:

```powershell
pnpm dev:desktop
```

Validation and Windows installer:

```powershell
pnpm lint
pnpm build:web
pnpm build
```

macOS disk image (on a Mac): `pnpm build:mac` (universal: Intel + Apple silicon).

### Desktop downloads

**Installers are built only where asked for (CI-14).** CI builds the Windows installer while `BUILD_WINDOWS_INSTALLER` is `true`, and the macOS image while `BUILD_MACOS_INSTALLER` is `true`.

**When the app moves (App address, MOV-01…MOV-06).** The Tool Owner sets the new web address in **Admin → Pages & reports → App address**. Every old copy then points to the new place.

CI packages a Windows installer (`Demand-Planning-Hub-Setup.exe`) and a universal macOS disk image (`Demand-Planning-Hub-mac.dmg`). It publishes them on the `desktop-latest` release:

- Windows: `https://github.com/ponkritz/Test/releases/download/desktop-latest/Demand-Planning-Hub-Setup.exe`
- macOS: `https://github.com/ponkritz/Test/releases/download/desktop-latest/Demand-Planning-Hub-mac.dmg`

**Updating the desktop app.** The desktop app checks for a new build at start and every 4 hours. Choose **Update now** to install it.

**After a new release, an open page loads the new version** (UPD-07). The app says so and offers to load it.

The installers are not code-signed. Windows asks for *More info → Run anyway*; macOS needs *right-click → Open* the first time.

## GitHub Actions deployment

### Versions, build identity and Force Update

The version is in `package.json`; the app and the release tags show it as **vX.Y.Z**. [docs/RELEASE-NOTES.md](docs/RELEASE-NOTES.md) is the version history. Every merged change gets a version from its change note.

The sidebar shows the version, build ID and build date. The Force Update dialog also shows the source commit.

**Force Update** loads the newest build of the web app.

An update waits for unfinished forms, pending saves and running fetches.

Every push and pull request to `main` runs the checks, the tests and the build (CI-15). IDs: CI-14.

A version tag runs the same pipeline and publishes a GitHub Release. It needs no personal token.

Every push to `main` also deploys the browser version to GitHub Pages at `https://ponkritz.github.io/DemandPlanning/`.

## Data and security boundary

### Azure dashboard mapping (v1.0.0)

**Team / Individual.** Pulse Check → Last month shows everyone, or one person.

Dashboard and its insights read the same Azure DevOps items as Backlogs.

The month Task is the source of the hours: its Original Estimate is the plan and its Completed Work the actual.

The six-month table counts only month-named Tasks (see **Time Writing naming**).

NPRA Hours are a separate Feature category and do not change utilization. Only weekdays count as working days.

**Team Capacity** (Data Insights): how much time each member has in the month, and how their planned and actual hours compare. IDs: CAP-65…CAP-72, CAP-74, CAP-75, CAP-77, CAP-78, CAP-79…CAP-83, CAP-84, CAP-85, CAP-86, SET-46, UI-37.

**Team Capacity tabs** (CAP-87…CAP-90): the first tab, **Team members**, is Team Capacity as before. Then come Team overview's tabs: **Workload**, **Streams**, **Plan quality**, **Old Calculation** and **Definitions**. Each has its own Year / Quarter / Month and filters, so the numbers match Team overview. Added tabs (＋ Add tab) come last. Rights do not change.

**Team Capacity by PI and Date range** (CAP-91…CAP-93): Team members has the Release pages' control **Show: Selected month / PI / Date range**. Selected month (the top-bar month) is the default and works as before. For a PI or a Date range every figure is the sum of the months of the period — whole months only: a month only partly in a Date range is left out, and the period bar and ⓘ say which months are counted. Utilization and the statuses are worked out from the sums. ⓘ says how.

**Charts on Team Capacity** (PGB-39): KPI tiles and charts over the Team workload table.

**Tabs on Team Capacity** (PGB-41…PGB-43): the Tool Owner and the co-owners of Team Capacity add their own tabs with **⋯ → ＋ Add tab…** — a table, Insights or a dashboard, as on an added page (PGB-34). The tabs come after Team Capacity's own content. **Tabs…** renames, reorders and removes them. The Tool Owner names the co-owners with **⋯ → Co-owners…**. Everyone else sees the tabs read only. The list is kept in `builtin-page-tabs.json` in Git.

**Tabs on Team Capacity** (PGB-41…PGB-43): the Tool Owner and the co-owners of Team Capacity add their own tabs with **⋯ → ＋ Add tab…** — a table, Insights or a dashboard, as on an added page (PGB-34). The tabs come after Team Capacity's own content. **Tabs…** renames, reorders and removes them. The Tool Owner names the co-owners with **⋯ → Co-owners…**. Everyone else sees the tabs read only. The list is kept in `builtin-page-tabs.json` in Git.

### Capacity, absence and utilization

The capacity view on **Pulse Check → Last month** and the Dashboard use the same capacity model: working days, hours per day, absence and holidays. IDs: CAP-38, CAP-39.

**Baselines was removed** (NAV-65). The Baselines page, its estimation rules and the Task plan check are gone, and so is the Baselines right in Role rights (CON-159). The rules and release scopes stay in Git for older app versions. IDs: LIM-760.

**Time Writing naming.** A Task counts for a month when its title starts or ends with that month and year.

**My Tasks [Board].** The page lists the New and Active items assigned to you, with a count in the sidebar. Change their state, Sprint and effort from the board. IDs: ATM-31, ATM-32, ATM-34.

**Fetch at start.** Each start fetches the Time Writing connection and the read-only connections that have a PAT in this browser. The on-premises streams follow, also in the web app; without VPN the data saved to Git stays. IDs: GIT-47, FET-29.

**Edit a server.** **Edit…** in My settings → Connections changes a server's address once for all its connections. IDs: CON-257, CON-261.

**My dashboard and team insights.** The app opens on **My dashboard**. It shows your hours against your capacity, your open work and your streams. IDs: MYD-37…MYD-40, MYD-41…MYD-44. The Azure DevOps work source offers Description as a text field (MYD-16).

**People** (Data Insights). The people of the team as a page of its own: the list and editor of Admin → People & access → People. IDs: CAP-120.

**PI Review** (Data Insights). Its last tab, **Setup**, holds the setup of the reviews and the meeting (SET-80). Choose a **PI** and see its Features, their reviews and who still has to review. IDs: LIM-574, PIR-01…PIR-18, PIR-49, PIR-205, PIR-253, PIR-254.

**Writing the PI review.** **Review…** opens a form with Learnings, Struggles, Move to next PI and the other fields. The app posts the review as a comment on the Feature. IDs: CON-113, PIR-13, PIR-14, PIR-17, PIR-18, PIR-24, PIR-25, PIR-26, PIR-27, PIR-28, PIR-32, PIR-48, PIR-49, PIR-131, PIR-194.

**The review heading.** Every review the app posts starts with "Feature Review for PI …". Only a comment with that heading counts as a PI review. IDs: PIR-48…PIR-50.

**PI Review starts from** a shared date. PIs that ended before it are not offered. IDs: PIR-33, PIR-251.

**State filter on My PI Review.** Show only the Features in the chosen Azure DevOps states. IDs: PIR-211.

**PI review reminder.** Before a PI closes (by default 10 days before its end), the app reminds everyone who still has Features to review. IDs: PIR-214…PIR-217.

**PI Review meeting date.** The Scrum Master and the Tool Owner set each PI's meeting date in PI Review → Setup → Dates and reminders. IDs: PIR-218…PIR-222.

**Summary of review completion.** PI Review has the tabs **Features** and **Summary**. The Summary shows tiles and a table of review completion per person. IDs: PIR-223…PIR-226, PIR-249, PIR-250.

**Review completion pop-up.** In the last 3 working days before the PI Review meeting, the Scrum Master, Admin and Tool Owner see who has not reviewed yet. IDs: PIR-230…PIR-233, PIR-252.

**Review filter on My PI Review.** Show the Features by review status: reviewed, not reviewed, or reviewed for another PI. IDs: PIR-212.

**The top of My PI Review.** The switch **Features assigned to me / My Epics (as Product Owner)** sits with the page actions. IDs: PIR-213.

**Reading the Discussions on My PI Review.** The page reads your Features' Discussions when it opens. IDs: PIR-63.
**Columns and Preview My PI Presentation on My PI Review.** My PI Review offers every PI Review column; the columns you saw before stay the default. **Preview My PI Presentation** always shows one slide per reviewed Feature, with your Learnings and Struggles, and gives a copy to download (.pptx or HTML). On someone else's list only their Product Owner sees Preview, the download and Export. IDs: PIR-408…PIR-411.

**The Product Owner of an Epic.** Set each Epic's Product Owner in **Admin → PO & Team mapping → Product Owners**. IDs: EPS-11, PIR-68…PIR-71, SET-38.

**Edit review…** changes your own newest review for the chosen PI. IDs: PIR-34.

**Reviews written in the old format** do not count. The app offers to rewrite them with the new heading. IDs: PIR-75…PIR-78, PIR-81.

**Who changes a page — set on the page** (PGR-01…PGR-05). The person who adds an On-Demand page is its Owner (or picks someone else; PGR-10), with the Co-owners they name. The owners choose **who contributes**: everyone, the people named, or only the owners. A contributor changes only the rows they added. Change it in ⋯ → **Page rights…**.

**Tabs on Team Capacity** (PGB-41…PGB-43): the Tool Owner and the co-owners of Team Capacity add their own tabs with **⋯ → ＋ Add tab…**. **Tabs…** renames, orders and removes them. Everyone else sees them read only.

**A button on Home for a page.** When you add or edit a page, tick **Show a button on Home** and give it a label. IDs: LIM-710, NAV-60, NAV-61, NAV-62, PGB-40.

**Resource Mapping on Home.** When the On-Demand page **Resource Mapping** exists, Home shows a tile for it. IDs: NAV-55.

**Write one review for several Features.** In My PI Review, tick two or more Features and write one review for all of them. IDs: PIR-36, PIR-37, PIR-80, PIR-82…PIR-84, PIR-130…PIR-133, PIR-134.

**A changed review shows when it was updated.** IDs: PIR-38.

**Your own Features are read when PI Review opens**, and again when you choose another PI. IDs: PIR-35.

**PI reviews stored in Git, one file per person.** The app keeps a copy of the PI reviews in the Git data repository. IDs: DSC-01…DSC-14, LIM-461…LIM-466.

**Conduct PI Meeting.** The meeting leads build the PI Review Meeting as an HTML file and as a .pptx, and save a copy in Git. IDs: PIR-40…PIR-47, PIR-64…PIR-67, PIR-166, PIR-180.

**The team's actions in the PI Review Meeting.** The meeting lists the actions the team agreed. IDs: PIR-255…PIR-262.

**The PI Review Meeting on screen.** **Open PI Meeting** shows the meeting in the app, one slide at a time. IDs: CON-150, CON-151, KB-294, PIR-106, PIR-168, PIR-180…PIR-189.

**The executive slides.** After the Summary the meeting shows an executive summary per Epic, with the closed, moved and open Features. IDs: LIM-340, OI-27, PIR-51…PIR-62, PIR-85, PIR-208…PIR-210, PIR-239…PIR-241, PIR-242…PIR-245, PIR-246, PIR-247, PIR-248.

**Saved Meeting presentation settings are stored in full.** IDs: PIR-200.

**The default flow of the PI Review Meeting.** A team that never saved its Meeting presentation gets the default deck. IDs: LIM-596…LIM-599, PIR-281…PIR-294.

**Still open.** Each team divider shows the team's Features that are still open. IDs: PIR-295.

**Feature ID and Epic ID in PI Review.** The Features table shows both IDs. IDs: PIR-296.

**Teams in the PI Review Meeting.** Name the teams that present, and the Epics of each team, in PI Review → Setup. IDs: PIR-86…PIR-90, PIR-96…PIR-99, PIR-166, PIR-270…PIR-274, PIR-275…PIR-278, PIR-279, PIR-292, SET-39.

**Check the Agenda and the teams before the meeting is built.** The app shows what is missing before it builds the whole meeting. IDs: PIR-234…PIR-238, PIR-280.

**Team, Story reviews and discussion colours.** Each Feature slide shows its team, the Story reviews and a colour for the review advice. IDs: PIR-99…PIR-103.

**Title page, footer, slide order and analytics layout.** Set them in **Edit meeting presentation…**. IDs: PIR-104…PIR-109.

**Hours of a PI that started before Time Writing in the app** come from the historical hours. IDs: PIR-150…PIR-157.

**The PI Review Meeting in the team's PowerPoint template.** Upload the team's template; the .pptx uses its layouts and placeholders. IDs: PIR-110…PIR-118, PIR-190, PIR-198.

**The meeting per Assigned To, with Releases per Epic.** The Feature slides are grouped by the person they are assigned to. IDs: PIR-158…PIR-166, PIR-198, PIR-208.

**Learnings and Struggles per person.** The meeting has one slide per person instead of one slide per Feature. IDs: LIM-440, LIM-442, PIR-199, PIR-201…PIR-203.

**Learnings and Struggles of every reviewed Feature** are shown, not only those of the Epics tagged to a team. IDs: LIM-690, PIR-276, PIR-297.

**The Tools slides.** The meeting shows the tool validations right before the Risks. IDs: PIR-227…PIR-229.

**Your own slides from Insights.** Insights in PI Review → Summary can become slides of the meeting. IDs: PIS-01…PIS-12, PIS-13.

**PI Review → Summary is a dashboard.** Add KPI tiles and charts with **＋ Add block…**. IDs: PIS-14…PIS-18.

**Features closed in the PI.** The table Review completion by person counts each person's Features closed in the PI. IDs: PIS-19.

**Risks.** **Home → Record Risk** opens a drawer to record a risk with its title, rating and owner. IDs: PIR-204, REC-18, RSK-01…RSK-11.

**Scope for Improvements and AI Initiatives.** Home also has **Record Improvement** and **Record AI Initiative**. They work like Record Risk. IDs: AII-01…AII-07, IMP-01…IMP-06.

**Risks, Improvements and AI Initiatives: pages, rights and setup.** Each kind has a page under Data Insights, its own rights and its own setup. IDs: REC-01…REC-09.

**Fields of risks, improvements and AI initiatives.** The managers of a kind set its fields: add, rename, order and remove them. IDs: RCF-01…RCF-17.

**A list for the title.** The title field can start from a list of values. IDs: RCF-15…RCF-17.

**Examples for each value, and Paste values….** Each dropdown value can have examples. Paste many values at once. IDs: RCF-18…RCF-22.

**Record pop-ups show just the field and its count.** IDs: RCF-21.

**Order, columns and Insights on the records pages.** Each records page has the tabs **Data** and **Insights**. IDs: LIM-493, REC-10…REC-17, UI-40.

**Co-owners and History on the records pages.** The Tool Owner names the co-owners of Risks, Improvements or AI Initiatives (⋯ → Page rights…, the same pop-up as an added page's); they manage everyone's entries there and may name more co-owners. A row opens the entry in a drawer with its History: who changed what, and when. IDs: LIM-791, LIM-792, REC-29…REC-35.

**Who adds Insights on the records pages.** Each page has its own right to add and change Insights. IDs: LIM-713, RIN-01…RIN-03.

**Create Feature from an improvement or an AI initiative.** The managers create an Azure DevOps Feature from an entry, under a set Epic. IDs: RFE-01…RFE-08.

**More placeholders for the Feature slide**, such as {FeatureDescription}. IDs: PIR-196, PIR-197.

**The HTML deck in the team's template.** Conduct PI Meeting draws its slides in the format of the team's template. IDs: PIR-167…PIR-173.

**Features moved to a later PI.** A Feature counts in each PI its Iteration Path was in. IDs: PIR-91…PIR-95.

**What the Review meeting advice shows.** The values of the advice field are set in **Edit form…**. IDs: PIR-194, PIR-195.

**The PI Review form setup.** The Scrum Master and the Tool Owner change the review form in **PI Review → Setup → Review form**. IDs: CON-114, PIR-19…PIR-22, PIR-29…PIR-31.

**Your own My dashboard.** Add, move and remove blocks on My dashboard: KPI tiles, charts and tables. IDs: MYD-14…MYD-25, QV-97.

**My hours** on My dashboard has the columns of Team Capacity's table. IDs: MYD-33…MYD-35.

**Release counts and Signed by me** are removed from My dashboard. The release counts are on Pulse Check. IDs: MYD-31.

**Your own views.** **Customize** shows, hides and orders the sections. **Customize menu** pins and hides pages. IDs: MYD-36.

**Settings pages and sections.** Settings has one page per area, each with its sections.

**Back up and clean up the connections.** Download a backup of every connection, then remove the ones you do not need. IDs: CON-88.

**Azure connections.** Add any number of Azure DevOps connections, each with a base URL, project, PAT and an optional WIQL query.

**Azure DevOps views.** Each connection can have a view name and a menu entry.

**Git storage for planning data.** Mappings and capacity settings are kept in the Git data repository. IDs: GIT-41, GIT-42…GIT-44, LIM-380.

**Everyone sees what is saved to Git.** The app checks Git every 5 minutes and when you come back to its window.

**Newer data in Git, per page.** The app warns you only on the page whose data someone else changed.

**Two people saving the same shared file both keep their change.** The app merges the saves.

**Regions, roles and regional holidays.** Give each person a region and a role; the region decides the public holidays.

**Holidays and common activities.** Map an Epic or a Feature as Holidays (absence) or as a Common activity (reserved time).

### Read-only release source and connection roles

Each Azure DevOps connection has a **role**: *Time tracking (Read & Write)* or *Release source (Read only)*. A read-only connection never writes.

### Get started and Settings pop-ups

**Get started.** A new user sees the few things to set up, in order, with their status and a button to each.

**Guided tour.** The first time the app opens, a short guided tour of fifteen steps starts by itself. IDs: DOC-16, TOUR-01…TOUR-10.

**Work email.** The app reads your work email from your Azure DevOps token as you save it; it is shown under **My settings → Your work email**. IDs: CON-259.

**Look & feel** (profile menu): page layout, theme, menu, and whether the app remembers your tabs and filters, one tab each. Until you change the page layout, the team default of Admin → Design defaults applies. IDs: NAV-50, SET-18, UI-58, UI-87.

**Pop-ups.** In Settings, adding or editing opens a pop-up over the page. IDs: UI-48.

**Confirmations are app pop-ups.** Remove, reset, discard and one-click writes ask in the app's own pop-up — the question, what will happen, Cancel, then the action (e.g. Remove server) — never in a browser box. Cancel, × and Escape change nothing. IDs: UI-84.

**All shared Feature setups.** Admin → Feature setup → **All Epic setups** lists every Epic's setup.

**Your own User Story on New Feature.** Enter a title to also create your own story under the new Feature.

**Acceptance Criteria (Feature DoD) is mandatory.** Every new Feature needs its Acceptance Criteria (its Definition of Done). IDs: BKL-53.

**Background jobs.** Create Feature, Sprint check → Move and Time Writing → Save run in the background. **Background jobs** shows their progress and results.

**New Feature on one page, Epic first.** Choose the Parent Epic first; it decides the title fields, the Acceptance Criteria and the stories. IDs: BKL-63, BKL-64, BKL-67.

**Start date and Time Writing months.** New Feature has a Start date and lists one Time Writing row per month. IDs: BKL-31, BKL-32, BKL-66, MON-25, MON-26.

**＋ Time Writing Task for several months.** Add Tasks for the header month and for the next months in one pop-up. IDs: BKL-34.

**Hours per User Story.** A Feature can track its hours per User Story. IDs: BKL-55…BKL-57, BKL-62.

**Assigned to and months you already have.** The pop-up asks who the Task is for, and skips months the person already has. IDs: BKL-35, BKL-37.

**Time Writing titles follow the Feature name.** When a Feature is renamed, its Time Writing story and Tasks take the new name. IDs: BKL-36, BKL-54, CON-144.

**Complete children per Epic.** Each Epic can offer, or not offer, "Complete children" on its Features. IDs: BKL-38.

**Profile, Person and footer.** The profile button opens My settings and your views. Some pages let you choose the person. IDs: FET-22, FET-25, NAV-47…49, NAV-57.

**The Close pop-up** lists what would close, then closes it. IDs: BKL-39.

**Close Task.** Close one or more month Tasks from Time Writing or My Tasks [Board]. IDs: BKL-42, BKL-43.

**Hours in the Close pop-up.** Change a Task's Original Estimate and Completed Work before it closes. IDs: BKL-58, BKL-59.

**Holidays already added for you.** Time Writing shows the public holidays already counted for you in the month. IDs: ACT-38, CAP-73, CAP-76.

**Hours make work Active.** Entering hours on a month Task sets it, its story and a New Feature above it to Active. IDs: ACT-24, ACT-25, BKL-41.

**DoD and User Stories by Release Classification.** Each Epic can set its own DoD and stories per Release Classification value. IDs: DPF-07, DPF-08.

**User Story templates.** Admin → Feature setup → **User Story templates** keeps stories to reuse. IDs: STT-01, STT-02, STT-03, STT-04…STT-07.

**Home.** The app opens on **Home**: one tile per area, each with its pages. IDs: NAV-42…44, NAV-46, NAV-53, NAV-56.

**One way to create a Feature.** Every page creates a Feature with the same New Feature form and rules.

**Fix a broken fetch from Get started.** When the Time Writing data cannot be fetched, Get started opens with the reason and the steps to fix it.

**Resources: remove a person, see who counts.** Capacity & time → Capacity shows who counts in the month and how many hours they have.

**Connections in one table.** **My settings → Connections** is the one place for the Git storage, every Azure DevOps server and your tokens. The Tool Owner sets names, order, instructions, address, Mandatory or Optional, and whether Get started opens by itself. IDs: CON-258, CON-260, CON-261, NAV-102. Get started takes the Azure DevOps token also before the Git storage is connected (NAV-103).

**Get started: enter it right there.** Paste the token of each connection directly in Get started.

**One Time Writing Task rule.** Every month Task is "<Month> | <Feature>" under "<Feature> - Time Writing", assigned to you. IDs: BKL-60.

**One way to add a User Story.** Every form adds a story with the same rules.

**New Feature form.** Choose the Parent Epic, Priority and dates. The app writes them to Azure DevOps and reads them back. IDs: BKL-23, BKL-65.

**Release Classification.** An Epic that needs a classification gives its setup a Release Classification list field. IDs: BKL-33, DPF-09.

**Release Classification detected from the release number.** The app can fill in the classification from the release number. IDs: DPF-10…DPF-12.

**Starter views per role.** Admins set up read-only views for each access role. IDs: SET-21…SET-25.

**Other views are yours.** The shared Streams file holds only the Stream mapping. Your other views stay on your computer. IDs: CON-119…CON-124, SET-20.

**Load latest Release Details when the Stream mapping changed.** A pop-up offers to load the new setup. IDs: GIT-29…GIT-31, GIT-32, GIT-33…GIT-35, GIT-36, GIT-37, GIT-38.

**Remove or delete a shared view for everyone** (Tool Owner). IDs: CON-109, CON-110, CON-111, CON-112, CON-116, GIT-26.

**Shared connections are merged, and lost ones can be restored.** IDs: CON-98, CON-99.

**Title fields per Epic.** A Feature setup can name up to five title fields for its Epic.

**Review of Deliverables story.** New Feature offers this built-in story as an option.

**Time Writing User Story paths.** The Time Writing story gets the Feature's Area Path and the current Sprint. IDs: BKL-60, NAV-59.

### Shared layout, themes and clock

**Required fields** (UI-41). A required field ends with a red \*; a form with one shows **\* Required** at its top.

**Alternating section highlight on Admin pages** (UI-42). Every second panel has a light tint.

**Buttons.** Each button's colour shows what it does: main, secondary, save or delete.

**Team overview.** Opens on **Overview**: six tiles with links to the details.

*Team overview is moving to Team Capacity (OV-17).* Its tabs other than Overview and Utilization are now on Team Capacity. The page shows a notice with **Open Team Capacity →**. A later version removes it (OI-52).

**Insights (Dashboard).** A health score and short insights from the same Time Writing rows.

**Screen sizes.** Wide screens show the full sidebar; tablets a rail of icons; phones a ☰ menu.

**Layout.** Shared rules for tables, panels, charts and pages, the same on every page.

### Views for everyone

The Tool Owner (and anyone holding the right *Table, chart and page defaults*, such as the Admin) sets how tables and page filters look **the first time** for everyone (UI-20…UI-23):

- **Tables**: **Save view for everyone** (in the table's **Column options**) saves a table's columns, widths and sort for everyone.
- **Which view you see**: your own view, else the view for everyone, else the built-in view.
- **Changed columns**: columns that no longer exist are ignored; columns added after the view was saved come at the end and are shown.
- **Page filters**: some pages remember their period and filters, and can save them for everyone.
- **One Column options on every table** (UI-76): every table — the QMS-0025 board included — has one **Column options** button that opens the same pop-up: tick columns on or off, move them with ↑ ↓ or by dragging, **Show all**, **Reset defaults**, then **Cancel** or **Apply**. The choices you saved before are kept.

### Sprint check

**My Work → Sprint check.** **Move to current PI + Sprint** moves your User Stories that are still in a past Sprint. IDs: ATM-33, BKL-60, BKL-61.

### Backlog Health

**Data & governance → Backlog Health** lists what the Scrum Master must fix in the Time Writing backlog. IDs: CON-152.

### My settings and Admin

Settings are split in two (v7.28.0):

- **My settings** — click your name at the bottom of the sidebar. It holds what only you use, kept on this computer. IDs: SET-55, SPD-08, SPD-36.
- **Admin** — the shared setup, in nine pages. IDs: SET-26, SET-27, SET-37, SET-42, SET-55.
- **Where the former pages went**: each old settings page and where it is now. IDs: SET-28, SET-42.
- **Settings right where they count**: a small **⚙** next to a tile or panel opens only the setting it uses. The page ⚙ "Settings for <page>" is solid orange on every page. IDs: SET-46…SET-54, SET-57.

**Admin → Overview** lists what is left to set up, each with a link to the setting.

Every section shows a **scope chip** that says whom a change affects.

**Connection speed** (My settings) shows how fast each connection is on this computer and its network. IDs: SPD-01…SPD-08, SPD-29…SPD-36.

**My naming patterns** (My settings): your own release naming patterns for IOCC, Content and Tool Validations. IDs: QV-60.

**My page usage** (My settings, off by default): counts how often you open each page. The counts stay in this browser.

**My Playground** (menu): pages of your own that only you see — not the Tool Owner, not someone viewing the app as you. Everyone has it: choose **＋ Add page** in the group and pick a Table or Table + Insights, of your own rows or of an Azure DevOps query. They are saved to your own file in Git (`my-playground/<your work email>.json`), so they follow you to every computer; you need Git storage that can be written and your work email. The Tool Owner can move and rename the group in Admin → Pages & reports → Menu groups & pages but not remove it. IDs: PGB-90…PGB-97, LIM-800…LIM-802.

**My views moved to My Playground**: on your first start of this version, each of your own views (My settings → My views) becomes a Table (Query) page in My Playground with the same name and query, and the My views section is gone. Views that cannot move yet (no Git storage, no work email) wait in My settings → My views, which says why; nothing is lost. IDs: PGB-94, PGB-95.

**Delete a view of your own from its page**: **⋯** → **Delete this view…**. IDs: SET-19.

**Delete a Windchill export from its page**: **⋯** → **Delete this export…**. IDs: CON-118, LIM-151.

### Setup per Epic (Feature setup)

**Admin → Feature setup → Setup per Epic** shows an Epic's whole setup on one screen.

- a **preview** of a new Feature under that Epic: its title, Description (DoD and field lines), User Stories and month Task hours;
- Four sections, in the order a Feature is built: Fields & title, Definition of Done, User Stories, Estimate.
- **Use my own version (only me)** edits your personal copy of the Epic's setup.
- **One Save to Git** (bottom bar) saves fields, DoD, stories and Task together; *Discard* drops every change.
- **The divider** between the Epic list and the setup can be dragged (or moved with ← → after Tab) to make the list wider or narrower; double-click puts it back. The width is kept for you in this browser. IDs: CON-163.

All Epics holds the defaults. An Epic without its own setup uses them.

### Epic setup

**Admin → Feature setup** holds, per Epic, the extra fields its new Features carry. IDs: SET-42.

- **Fields & title**: each field has a label, a type and a rule for when it is empty.
- **Value lists**: the drop-down values, shared by every Epic, one per line.
- **Copy to Epics** gives other Epics the same fields and pattern (e.g. a stream whose Epics are split by leader), then Save to Git.

A Text field with an on-premises field becomes a drop-down of that field's values.

The fields apply to every new Feature under the Epic, also in bulk creation.

### Roles and access

**Admin → People & access → Role rights** decides what each person sees and may do. Choose members by name.

Each role has default rights. The table of roles and their defaults is in TECHNICAL-DESIGN.md (Settings). IDs: CON-150, PUB-03.

**Role rights is a permission matrix**: each menu area and each action is a row.

- **Read-only until the roles are loaded**: the app changes nothing until it has read the roles from Git. IDs: CON-101.
- **Buttons say why they are greyed out**. IDs: CON-102.
- **On-Demand rights**: who sees the On-Demand pages, who sets them up and who edits their rows.
- **Pages and menu groups**: who manages the pages and menu groups.
- **Build On-Demand Dashboards**: who adds and arranges the blocks of every On-Demand Dashboard.
- **Publish report pages**: who may publish report pages as interactive HTML. IDs: PUB-03.
- The app keeps the last roles it read from Git in the browser. While your email is not known, the *Everyone else* role applies.
- **Every save is a Git save, with its change log**: each save in People & access is one commit with its log entry. IDs: GIT-43, PAL-04.
- **Who changed what: History and Change log**: the app logs who changed what in People and access, and when. IDs: LIM-560, LIM-561, PAL-01…PAL-09.
- **Fill the log from Git history…**: the Tool Owner can fill the log once with older changes from the Git history. IDs: LIM-562, PAL-10…PAL-12.
- Roles decide what the app shows and does. They are not a security boundary: each person's PAT and GitHub token decide what they can read or change.

### Broadcasts

**Broadcasts**: an Admin or the Tool Owner shows the team a notice for a set number of days. IDs: BRD-01…BRD-12, LIM-705.

**Links and tasks**: a broadcast can carry up to three links, to a page of the app or to a web page. The Page field is searchable and lists every page of the menu, in menu order, with its group: the built-in pages, the Release Details streams, the added pages of every group and the Admin pages. Someone who cannot open the page sees that their role cannot open it. IDs: BRD-13…BRD-20, BRD-21, BRD-37, LIM-712.

### Ask the app

**App actions** shows shortcuts and tasks for the pages available to the current viewer, including added tables, dashboards and release views. Type a page name or choose **What can I do here?** (HLP-16).

Choose **Admin settings** in Ask the app to open permitted sections and editors. Page capabilities determine available actions. Git restrictions apply when saving (HLP-14, HLP-15).

Choose a page-specific question or search by task, feature name or requirement ID. Spelling suggestions and checks for missing data or disabled saves run locally (HLP-11…13).

**Concept answers** (HLP-17): ask "concept of Time Writing", "what is Pulse Check", "how does Tool Validations work" or "explain streams" and Ask the app shows that area's concept from the User guide's **Concepts** chapter — a heading, one sentence, short bullets with a bold term each and why it works that way — with links to the pages it names and **Open in the User guide →**. Every page of the menu and every core term has one. The concepts are written texts of the build: nothing is generated, sent or stored (LIM-782).
**Other words, comparisons and related concepts** (HLP-18…HLP-20): abbreviations, synonyms and misspelled words find the same answers ("Read as: …" says how a question was read), "X vs Y" shows both sides, and **Related concepts** under an answer are asked with one click. Retired requirements are never an answer (HLP-21).

**Ask the app** (HLP-01…HLP-10): a button in the top bar opens a panel that answers "how do I…", "where do I find…" and "what can the app do?" from the app's own documents. It searches in your browser; nothing leaves the computer (LIM-717).

### Sharing through Git

Shared data lives in a **separate private GitHub repository**. Set it in **My settings → Connections (Git storage)**. IDs: GIT-24.

The files in the data repository, what each holds, and who writes and reads it, are listed in TECHNICAL-DESIGN.md (Git storage). IDs: GIT-41, LIM-380.

- **Load everything from Git** (Admin → Data & history) loads all shared data at once and lists what was loaded.
- **Default connection setup.** At start, the app adds the shared connections you do not have yet. IDs: CON-141, CON-142.
- **Load everything from Git** is also in **My settings → Connections (Git storage)**.
- **Default connection setup**: connections you did not change follow Git; connections you changed stay as they are.
- **Git history** (Admin → Data & history) lists every save to Git storage with its details, owner and email, your own changes first. IDs: GIT-67, GIT-68.
- **A repository the token cannot read is not empty.** The app says when the token cannot see the repository. IDs: GIT-25.
- **After changing the repository**, the first sync only adds connections. It removes or replaces none. IDs: GIT-26.
- **Removed in Git, removed here.** A shared connection removed in Git is removed at the next start for everyone who did not change it.
- **One Time Writing connection.** Settings says when a backlog view reads the same project and team as the Time Writing connection.
- **Fetch falls back to Git.** When a fetch fails, the view loads its data from Git and says why.
- **Tokens.** Each user needs a fine-grained GitHub token for the data repository: read-only to view, read and write to save.
- **Duplicates.** Settings offers to remove duplicate Time Writing connections.

### Historical hours; QE Mapping removed

**Admin → Data & history → Historical hours** brings the hours of earlier months into the reports. Upload an Excel file or load it from Git. IDs: CAP-79, GIT-40.

**QE Mapping was removed.** The QE now comes from the On-Demand page Resource Mapping. IDs: CON-117, DPF-02, EPS-09, GIT-28, LIM-130, MYD-30, NAV-54.

**Calculation profile terms.** Pulse Check → Last month shows Utilization, Funded Hours, Absence and NPRA Hours, each with its formula.

**Utilization formula.** A calculation profile shows its formula as a sentence. Tick the terms to change it.

### On-Demand pages

**On-Demand** is a menu group of pages the team sets up itself, with no new release. **CoNQ** (Cost of Non-Quality) is there from the start. IDs: OND-18, OND-19.

- **Built-in lists**: a column can take its choices from a shared list. IDs: CON-115, LST-01…LST-15.
- **Set up columns…** adds, renames, orders and removes columns. Each column has a type. IDs: OND-22, OND-23, OND-25.
- **Formula columns**: a column whose value is worked out from other columns of the row, like in Excel. IDs: LIM-555, OND-145…OND-151, OND-152.
- **Nothing is lost silently.** Before a change touches saved values, the app lists what happens and asks.
- **A row in a drawer**: click a row to see all its values and its History on the right. IDs: OND-27.
- **Rows**: search, sort, export, add, edit and hide rows. IDs: OND-20, OND-21, OND-39, OND-40.
- **Replace…**: replace one value with another in every row that holds it. IDs: OND-100…OND-102.
- **Edit selected rows** (OND-160…OND-163): tick rows, choose **Edit selected rows (n)…**, pick the fields, give one value and **Save to Git** (PGR-07).
- **Bulk upload**: download an Excel template, fill it in and upload it to add or change many rows. IDs: OND-103…OND-108, OND-140, OND-141.
- **Start from a file**: a new table page can start from an Excel or CSV file. IDs: OND-136…OND-139.
- **Every save goes straight to Git.** Each change is saved as its own commit. IDs: OND-30.
- Without the rights, without Git storage, or with the sample data loaded, the page is read only and says why.
- **Row files and row locks**: the Tool Owner can convert a page so that each row is its own file and many people can edit at once.
- **Page files named after the page**: a new page is kept in the data repository under its name and ID. IDs: OND-120…OND-131, OND-133.
- **Insights**: each page has the tabs **Data** and **Insights**. Insights holds charts and tables built from the page's rows. IDs: OND-24.
- **Live | Sample**: show 50 made-up rows instead of the live data.
- **Export PDF…**: export chosen charts as a PDF.
- **Publish interactive HTML…**: one offline `.html` file that works like a small dashboard. IDs: OND-90…OND-99, OND-143.
- **Insights filter row**: the page's owners can add a period and filters to the Insights tab. IDs: OND-50…OND-60.

### Pages & menu (page builder)

As a **Tool Owner** you add your own pages and use them at once. **Admin → Pages & reports → Menu groups & pages** lists every group and added page.

- **Page types**: Table (Build your own), Table (Query), Insights and Dashboard. IDs: PGB-22…PGB-31.
- **＋ Add page…**: choose the type, a name, an icon and the menu group.
- **Tabs on an existing page**: **⋯ → ＋ Add tab…** adds a tab that is a page of its own. IDs: PGB-33…PGB-35, PGB-37, PGB-38.
- **＋ Add insights…**: add a KPI tile, chart, table or narrative to a page you may change. IDs: PGB-36.
- **The Add page pop-up is never stuck**: you can close it while the page is saved. IDs: GIT-46, PGB-32.
- **Menu groups** (PGB-44): every group moves with **↑ ↓**, the built-in groups too, for everyone. Admin is always last. **Restore the default order** goes back. You can add groups of your own.
- **The order of the pages** (PGB-45…PGB-47): the Tool Owner moves each group's pages with **↑ ↓**: the tool's own pages first, then the added pages.
- **The two tables always open in menu order** (PGB-48): sorted by another column, ↑ ↓ wait and the panel offers **Sort by Order**.
- **Pages of the tool** (PGB-49…PGB-51): **Edit…** on a page of the tool moves it to another group — a group of your own too, e.g. PI Review and Backlog Health into "Scrum activities" — gives it another name in the menu or hides it; who may open it does not change. **Restore the default pages** puts them all back.
- **On-Demand and Other views** (PGB-52) can be removed from the menu when they hold no added page, and restored; Other views' connections stay in Admin → Streams.
- **Tool Validations sources** (NAV-63): a source of Tool Validations is in the menu under Release Details, right after Tool Validations.
- **Pages**: edit, order, hide, show and remove added pages.
- **Who may do what**: the Tool Owner, group co-owners and page co-owners.
- **Unique page names**: no two pages of the menu can have the same name.
- **Co-owners from a list**: pick co-owners from the people the app knows.
- **Saved in Git** as `menu-layout.json`. Two people changing the menu at once keep both changes.

### On-Demand Dashboard pages

An **On-Demand Dashboard** is a read-only page type. Add it with **＋ Add page…**.

- The **filter row**: Year, Quarter and Month, and the filters the owners added.
- The **KPI tiles**: one number each.
- The **tabs** and the **chart and table panels** of the chosen tab.

The app remembers your tab, period and filters. The data comes from the saved rows of table pages, or from Azure DevOps queries. IDs: OND-143, OND-144.

**Building it**: roles with **Build On-Demand Dashboards** and the page's co-owners build the dashboard.

**Azure DevOps queries as data sources** (DSH-17…DSH-23, MYD-26). A block can also read an Azure DevOps query, with **all its columns as fields**:

- **The queries the app already reads**: each stream's query, the Tool Validations queries and your own views.
- **Any other saved query**: add it with **⋯ → ＋ Add Azure query…**.

Each viewer reads a saved query with their own PAT when the dashboard opens. The app writes nothing to Azure DevOps.

### Chart options

The charts of **Insights** and of **On-Demand Dashboards** share one set of options, on the tabs of the chart editor.

- **Types**: bar, line, pie, pivot table, Pareto, KPI, simple table and narrative. IDs: CHT-02, CHT-12.
- **Measures**: count of rows, sum, average, minimum, maximum and distinct count. IDs: CHT-07.
- **Orientation**: horizontal bars (as before) or **vertical columns**, both stacked by the second field (CHT-01).
- **Series**: stacked or grouped bars. IDs: CHT-40.
- **Group dates by**: Day, Week (ISO, from Monday), Month (as before), Quarter or Year when a Date column is used (CHT-03).
- **Pivot table**: rows by up to 3 fields and columns by up to 2. IDs: CHT-74…CHT-82, LIM-104.
- **Simple table**: the rows themselves, with the columns you tick. IDs: CHT-84…CHT-89, LIM-692.
- **Value name**: the name of the measured value in the legend, tables and tooltips. IDs: CHT-83.
- **Show**: Top 5, 10, 15 or 20 + **Other** (the rest summed, last) or all categories (CHT-04).
- **Running total** and **Percent of total** (bar, line; percent also for summary tables; Count or Sum only) (CHT-05, CHT-06).
- **Target line**: a fixed number with an optional label, dashed, on bar, line and Pareto charts (CHT-08).
- **Colours**: pin a colour to a value. Every chart of the page uses it. IDs: CHT-09, CHT-41, CHT-42.
- **Width** and **Height**: ⅓, ½ (as before), ⅔ or Full of the row, and Small, Medium (as before) or Large — see *Chart sizes* below (CHT-11, CHT-15, CHT-16).
- **X axis name** and **Y axis name** (bar, line, Pareto; optional, up to 60 characters): empty shows the automatic name, given as the placeholder (CHT-24).
- **Chart elements**: the owners choose the heading, legend, axes, data labels and grid lines of each chart. IDs: CHT-26…CHT-35.
- **Show as**: a KPI shows as a card or as a panel. IDs: CHT-36, CHT-37.
- **Rows behind a chart**: click a bar, slice or point to list the rows it counts. IDs: CHT-10.

Charts saved before keep their look. An older app version drops the newer options when it saves (LIM-23).

### The chart editor

The chart pop-up (＋ Add chart / table, Edit…) and the Dashboard block pop-up (＋ Add block…, Edit…) hold their fields in **tabs** instead of one long form (CHT-70…CHT-73):

The tabs of the chart editor: Data, Filters, Format and Elements. Each tab's fields are listed in TECHNICAL-DESIGN.md (Chart options).

Only the tabs the type takes are shown. The editor opens on **Data**. IDs: CHT-38.

Long labels wrap onto two lines and end in "…" (CHT-23).

**A short chart header**: the title and **ⓘ**. The details are in ⓘ. IDs: CHT-25, CHT-39, DSH-13, OND-61.

### Narratives

A **Narrative (text)** is a chart type: a few plain sentences about a measure. IDs: CHT-60…CHT-69.

- **Automatic sentences**: total, highest and lowest category, and change.
- **Rules**: up to 20 rules of your own, such as "If Total > 100 then say …".
- **Set up** in the chart pop-up, with a preview.
- It sits in the chart grid and is part of the PDF and HTML exports, as plain text.

An app version without narratives (10.3 and earlier) drops them and removes them when it saves the page or dashboard (LIM-50): update every app before using them on shared pages.

### Chart sizes

Charts sit on a **chart grid** on the **Insights** tab, on **On-Demand Dashboard** pages and on **Team overview → Streams** (Epic mix by month, Overrun hours, Ad-hoc hours) (CHT-15…CHT-19, CHT-43…CHT-50):

- **The grid**: 12 columns and rows of about 40 px. Each chart has a width and a height on the grid.
- **For everyone (the owners)**: set each chart's size, or drag the charts in **Arrange charts**.
- **For yourself**: drag a chart's bottom-right corner to resize it for you only.
- **KPI cards**: 3 columns × 3 rows each, in a row above the charts. IDs: CHT-51…CHT-54.
- **Equal heights**: a chart fills its rows, so the charts of one row are equally tall. IDs: CHT-55, CHT-56.
- The **⋯ menus** of cards, charts and blocks open on top of the page and are never cut off (KB-88).
- Older app versions show the nearest preset size and ignore newer layout options (LIM-36, LIM-41). IDs: LIM-46.

### Monthly pack

**Pulse Check → Monthly pack** prepares the two slides of the monthly call: the 2x2 and the Performance Pulse. Download them as a .pptx.

### Insights workspace

**Retired** (v1.23.0, MYD-12): its views are covered by the Team overview's tiles and tabs and by the Monthly pack.

### Publish a report page as interactive HTML

The **report pages** can also be published as an offline HTML file: Team Capacity, Team overview, the Release pages and more. IDs: PUB-01, PUB-02, PUB-03.

- **What the file holds**: the page as you see it when you publish: its KPI tiles and its tables. IDs: LIM-402, PUB-04, PUB-05, PUB-06, PUB-15.
- **Team overview is published whole** (PUB-16): untick a tab to leave it out. IDs: LIM-405.
- **The same offline file as the On-Demand pages**: one `.html` file that makes no request and holds no token (OND-94). IDs: PUB-11.
- **People's figures**: the pop-up asks how to publish them, with the safe choices first. IDs: LIM-404, PUB-07, PUB-08, PUB-09, PUB-10, PUB-15.
- **Publish now, or on a schedule**. IDs: LIM-407, PUB-12, PUB-14, PUB-17, PUB-18, PUB-18…PUB-20.

### Release Details and Windchill exports

**NPRA (non-project related activities).** Internal meetings and trainings are Time Writing Tasks tagged **NPRA**.

**Team Holidays and Training.** The absence Epic holds each person's PTO, sick leave and training stories.

**Rearrange columns.** Drag a column heading, or use **Column options**. The app remembers the order per view.

**DP → QMS-0025 match.** The DP table shows the Feature and User Story on your Time Writing board that match each release.

**CP release names.** CP reads each release name from its container title.

**View notes.** Notes about a view are behind **⋯ → About this source…** (QV-70).

**Successor and Predecessor IDs.** A view of your own shows the linked items.

**Rich-text fields** show as plain text, with the full text on hover.

**DP.** Release Details → DP shows the DP query as a table. Choose the columns to show.

**DP counts.** The DP page counts its releases by the month of the DDT Date.

**DP Month & Year.** The DP table shows the month of the DDT Date and each milestone with its month and status.

**DP planned releases.** A release without a DDT Date is listed in the months of its planned milestones.

**DP QE and Create Features.** The DP table shows each release's type and QE. Tick releases and create their Features. IDs: DPF-02.

**Type the formula (fx).** Type a calculation profile's utilization formula as in Excel.

**Content Create Features.** Tick Content releases and create a Feature for each.

**Release naming patterns.** Say how a release is named from a document title, per stream. IDs: CON-140.

**Epics to match Features in.** Choose the Epics whose Features are matched with each stream's releases.

**Release counts.** The Completed and Supported releases of CP, DP and IOCC for the month.

**IOCC bulk Features and bulk creation Epics** (Admin → Streams → Bulk creation, shared and your own in one table)**.** Create IOCC Features by the DP rules.

**Bulk creation Epics are mapped, none built in.** Each stream creates its Features under the Epic mapped for it. IDs: CNB-01, DPF-04, QV-59.

**DP bulk creation dates and Time Writing months.** DP Create Features sets each Feature's Start and Target date from the DP query. IDs: DPF-13…DPF-16, UI-30.

**Create Feature on a DP release** uses the same rules as DP Create Features. IDs: BKL-66, DPF-17, DPF-18.

**Month Tasks tick box on every New Feature** — *retired by BKL-66*. A month gets a Task when it has hours. IDs: BKL-48, BKL-49.

**Sprint from.** A User Story of an Epic's setup can take its Sprint from a DP milestone date. IDs: EPS-10.

**Sprint from: a date between two Sprints.** The story goes to the last Sprint that finished before the date. IDs: EPS-10, LIM-435.

**DP milestone Sprints** (a preview, off by default). The app moves and closes the milestone User Stories of each DP release. IDs: DMS-01…DMS-19.

- **PRD, SFV, DT: moved, then closed** when the milestone is Done. IDs: DMS-02.
- **IQOQ: only moved**, never closed.
- **The gap rule.** A done day between two Sprints uses the last Sprint before it.
- **Nothing on a guess.** The app skips a release when the match is not clear, and says why.
- **Where the dates come from, where it writes.** It reads the DP data and writes only to the Time Writing connection.
- **The switch.** Turn the automatic updates on or off in **Admin → Streams → Bulk creation → DP milestone Sprints**.
- **Once a day per person** (DMS-21).
- **Last run and Next run — on this computer** (DMS-22, DMS-23). IDs: LIM-496.
- **Who it runs for.** It runs by itself for a person whose roles allow all the needed changes.
- **Where you see it.** Release Details → DP has the column **Milestone User Stories**. IDs: LIM-436.
- **Limits.** Not yet tried against a live Azure DevOps organisation (LIM-431). See also LIM-432…LIM-436 in `docs/KNOWN-ISSUES.md`.

**Added streams.** The Tool Owner adds a Release page for a new stream: Admin → Streams → Stream mapping → **＋ Add stream…**. IDs: CON-143, STR-01…08, STR-17.

**Zoom in the desktop app.** The sidebar has a zoom control; Ctrl −, Ctrl + and Ctrl 0 work too.

The on-premises views are listed under **Release Details**. **Import Windchill export** takes a Windchill search exported to CSV. IDs: CON-108.

**Joiners and leavers.** Each person has **Time tracking started** and **Left on** dates. Capacity counts only the days in between.

**Monthly pack in the team template.** Upload the team's PowerPoint template. It is kept only in the private data repository.

**Monthly pack KPIs.** Override any KPI for the month; the calculated value is shown next to it.

**Which Features get a month Task.** Time Writing lists your open Features that still need a month Task.

**Leave, training and the ＋ Time Writing Task button.** Time Writing lists your leave and training stories apart. IDs: ACT-30, ACT-31, ACT-33, ACT-35, ACT-36, ACT-37.

**QMS-0025 shows your work first.** The backlog opens filtered to you.

**Month Tasks up to the Target date** *(removed in v2.0.0)*.

**Shared activities.** A Feature owned by someone else is offered when you worked on it before or it @mentions you.

### Monthly locking and ad-hoc Tasks

Planning locks by default at the end of the 5th of the month (UTC). Actuals lock at the end of the 5th of the next month. IDs: ACT-53, CAP-86, MON-26, MYD-32.

Feature closure counts need a finished state (Closed, Resolved, Completed or Done) and a close date (FET-23). IDs: FET-24.

Refresh Azure once after an update to fill the new fields. `pnpm test:azure` runs the Azure mapping tests.

### Backlogs, columns, refresh and current iterations

The Azure fetch reads only the selected team's Epic backlog.

The app stores fetched items with their organization, project and team. **Save and refresh data** saves a connection and fetches it. IDs: SPD-09, SPD-10.

### Azure PAT profiles

Connection settings can hold several named configurations. Exactly one is active for Time Writing.

**Backlogs** is an expandable table of Epic → Feature → User Story → Task, with State and Assigned to filters. IDs: BKL-12, BKL-45, BKL-46.

**New User Story.** **＋ User Story** on a Feature row opens a short form.

**Edit.** **Edit** on a row reads the item fresh from Azure DevOps and lets you change its title, assignee, state and Sprint.

**Column options**: show, hide and order the columns, in the same pop-up as every other table. The app saves them in this browser. IDs: BKL-47, UI-20, UI-76.

Order is a displayed root-row number, not a write to Azure backlog priority.

### Large browser datasets and storage recovery

App data is kept in **IndexedDB**. PATs, connection settings and column choices are small separate browser settings.

The app saves automatically. When a save fails, it keeps the last good data, shows a warning and offers a JSON backup.

If an old version shows a storage-full warning, first export a JSON backup with the button of the warning, then restore it in the new version (Admin → Data & history → Backup and restore). IDs: STO-10.

`pnpm test:azure` runs the Azure and storage tests, including a 14,000-item backlog.

New Features are assigned to the work email saved on the Time Writing connection.

The creation form reads the team's iterations. The Sprint that holds today (UTC) is offered first.

No production data, tenant identifiers, access tokens, client secrets or employee information belong in Git. The local adapter persists synthetic development records in browser storage.

Shared data is kept in the private Git data repository. Each save is a commit. A save is refused when the file changed since it was loaded, unless the app can merge it. IDs: GIT-17.

## Production prerequisites

1. A fine-grained GitHub token per user for the private data repository. 2. Windows code-signing and an approved distribution route. 3. A UAT owner, a rollback procedure and operating support.

## Planned adapters

- `IndexedDBStateRepository` — offline/local app cache with legacy localStorage migration and JSON recovery
- `ReleaseImportAdapter` — mapped CSV/Excel exports from TFS and Windchill (Windchill CSV exports are imported under Release Details; mapping them to releases is still to come)
- `ReportingAdapter` — PDF, PNG and 2-slide PowerPoint generation
- `InsightsAdapter` — governed AI summaries with source traceability

## Maintenance-risk controls

The solution is documented, typed, version-controlled and built on adapters, to reduce the single-maintainer risk. Before production, name a second maintainer and use pull-request review.
