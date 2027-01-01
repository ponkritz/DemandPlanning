# Mind map of the app (AM-DPH-001)

What is in the app, what each part is connected to, and where to find it in the code and the requirements. For how data
moves, see [Data flow](DATA-FLOW.md).

## 1. From view to view

Read the chart from left to right. An arrow means: what you enter or see in the first view is used in the second. Each
number is a row of the table below it.

![Flow between the views: data sources and Admin on the left, then the pages where work and releases are entered, then the pages that check and sum them up, with Home on the right](diagrams/app-map.svg)

| No. | From | To | What goes over | Code |
|---|---|---|---|---|
| 1 | Azure DevOps cloud | Time Writing | Monthly Tasks with planned and actual hours | `myWork.ts` |
| 2 | Azure DevOps cloud | Backlogs | Epics, Features, User Stories and Tasks | `backlogView.ts` |
| 3 | Azure DevOps cloud | My Tasks [Board] | Your open items | `myWork.ts` |
| 4 | On-premises servers | Release details | Releases of each stream | `releaseOverview.ts` |
| 5 | Windchill | Release details | Release documents, as an export file | `windchillReleases.ts` |
| 6 | Files you upload | Release details | A Windchill export (CSV) | `useWindchill.ts` |
| 7 | Files you upload | On-Demand | Rows from Excel or CSV | `xlsx.ts` |
| 8 | Streams | Release details | Which query and columns each stream uses | `viewDefinitions.ts` |
| 9 | Feature setup | Backlogs | Template, DoD and stories of a new Feature | `featureSetup.ts` |
| 10 | Capacity & time | Time Writing | Last day to change plan and actuals | `planningLock.ts` |
| 11 | Capacity & time | Team Capacity | Hours per day, leave rules, thresholds | `capacity.ts` |
| 12 | People & access | Team Capacity | Who is counted, from when | `people.ts` |
| 13 | Time Writing | Team Capacity | Planned and actual hours per person | `teamCapacity.ts` |
| 14 | Time Writing | My dashboard | Your own hours | `dashboardSources.ts` |
| 15 | On-Demand | Release details | A value looked up by a formula column | `formulaLookups.ts` |
| 16 | On-Demand | Dashboards | Rows of a table page | `dashboardPages.ts` |
| 17 | On-Demand | My dashboard | Rows of a table page | `myDashboard.ts` |
| 18 | Release details | Backlogs | New Features, with Create Features | `dpBulk.ts` |
| 19 | Release details | Pulse Check | Completed and Supported releases per month | `pulseStreams.ts` |
| 20 | Release details | Dashboards | Tool Validations lists | `toolValidations.ts` |
| 21 | Backlogs | Risks, Improvements, AI Initiatives | The linked Features | `records.ts` |
| 22 | Backlogs | Backlog Health | Open work and missing DoD | `backlogHealth.ts` |
| 23 | Backlogs | My PI Review | Your Features of the PI | `piReview.ts` |
| 24 | Backlogs | PI Review | All Features of the PI | `piReview.ts` |
| 25 | Backlogs | Pulse Check | Features and User Stories in progress | `pulseCheck.ts` |
| 26 | My Tasks [Board] | Sprint check | Your open stories in past Sprints | `myWork.ts` |
| 27 | My Tasks [Board] | My dashboard | Your open work | `dashboardSources.ts` |
| 28 | Team Capacity | Dashboards | Hours per person and month | `dashboardHours.ts` |
| 29 | Team Capacity | Pulse Check | Capacity and hours of the month | `capacity.ts` |
| 30 | Team Capacity | PI Review | Hours per Epic and utilization, for the meeting | `piMeetingData.ts` |
| 31 | My PI Review | PI Review | The review of each Feature | `piReview.ts` |
| 32 | Risks, Improvements, AI Initiatives | PI Review | Open records, for the meeting slides | `improvements.ts` |
| 33 | Backlog Health | Home | Items to fix | `homeFigures.ts` |
| 34 | Team Capacity | Home | Planned share and overloaded people | `homeFigures.ts` |

- **To find where a number comes from:** start at the page that shows it and follow its arrows to the left.
- **To see what a change affects:** start at the page you change and follow its arrows to the right.
- **Risks, Improvements, AI Initiatives** are three pages that work the same way. **Release details** are all stream pages.
- **Not in the chart:** BRITE (no data yet), Table (Query) pages (one Azure DevOps query each), People, Role Guides, Tool Documentation and
  My Playground.

## 2. Every part and its connections

Read a row from left to right: the part, what it reads or writes, where it is set up, the file to open first in the
code, and its requirement areas.

### Data comes from

| Part | Connected to | Set up in | Code | Requirements |
|---|---|---|---|---|
| Azure DevOps cloud | Work items and hours, read and write | My settings → Connections | `azureClient.ts`, `useAzureWorkspace.ts` | FET, CON, IF |
| On-premises servers | Releases of the streams, read only | Admin → Streams | `electron/azure-devops.cjs` | CON, QV |
| Windchill | Release documents, from an export file | The stream's page | `useWindchill.ts`, `windchillExport.ts` | CON, QV |
| Files you upload | Excel, CSV, templates, backup | The page that asks for it | `xlsx.ts` | OND, HIS, STO |

### Kept in Git storage

| Part | Connected to | Set up in | Code | Requirements |
|---|---|---|---|---|
| Planning data | People, capacity, all shared options | Admin | `planningSplit.ts`, `gitStorage.ts` | GIT, SET |
| Roles and rights | Every page and button | Admin → People & access | `access.ts` | CON, PAL |
| Stream mapping | Release details, Pulse Check | Admin → Streams | `viewDefinitions.ts` | STR, CON |
| Pages and their rows | On-Demand pages, dashboards, records | On the page | `pageFiles.ts`, `onDemand.ts` | OND, GIT |
| PI reviews and meetings | PI Review, My PI Review | PI Review → Setup | `piReviewStore.ts`, `piMeetingFile.ts` | DSC, PIR |
| Last data fetched | On-premises and Windchill data | Written after a fetch or an upload | `gitSnapshots.ts`, `windchillSnapshots.ts` | GIT |

### Admin

| Part | Connected to | Set up in | Code | Requirements |
|---|---|---|---|---|
| Overview | State of every setting | Admin | `AdminOverview.tsx` | ADM |
| Streams | Release details, Pulse Check, bulk Features | Admin | `StreamSources.tsx`, `BulkEpicsPanel.tsx` | STR, DMS |
| Feature setup | New Feature, Create Features | Admin | `EpicFeatureEditor.tsx`, `featureSetup.ts` | EPS, STT, LST |
| PO & Team mapping | Owner filters, PI Review | Admin | `epicOwners.ts` | EPS |
| People & access | Capacity, rights of every page | Admin | `AccessPanel.tsx`, `people.ts` | SET, PAL |
| Capacity & time | Team Capacity, Pulse Check, dashboards | Admin | `capacity.ts`, `CapacitySettingEditors.tsx` | CAP |
| Holiday and Leave Calendar | Time Writing, Team Capacity; leave Tasks | Admin | `LeaveCalendarPanel.tsx`, `HolidayCalendar.tsx` | CAP |
| Pages & reports | Menu, Monthly pack, reminders | Admin | `PagesMenuPage.tsx`, `menuLayout.ts` | PGB, BRD, MOV |
| Design defaults | Every table, chart and pop-up | Admin | `tableDefaults.ts`, `designTabs.ts` | UI |
| Data & history | Git storage, historical hours, backup | Admin | `HistoryPanel.tsx`, `GitHistoryPanel.tsx` | GIT, HIS, STO, SMP |

### Shared functions

| Part | Connected to | Set up in | Code | Requirements |
|---|---|---|---|---|
| Ask the app and search | Guide, pages, settings, work items | — | `askTheApp.ts`, `appSearch.ts` | HLP, NAV, TOUR |
| Charts and formulas | Dashboards, Insights, release tables | On the page | `InsightCharts.tsx`, `onDemandFormula.ts` | CHT, QFC |
| Publishing | A page as one HTML file | On the page | `publishReport.ts` | PUB |
| Speed of connections | Fetches from every server | Admin → Capacity & time | `connectionSpeed.ts` | SPD |
| Desktop app and updates | Windows app, GitHub Releases | Admin → Pages & reports | `electron/main.cjs`, `electron/desktop-update.cjs` | DSK, UPD, MOV |
| Build and tests | GitHub Actions on every change | `.github/workflows` | `scripts/traceability.mjs`, `scripts/e2e-select.mjs` | CI, NFR |

### Home

| Part | Connected to | Set up in | Code | Requirements |
|---|---|---|---|---|
| Home | Lead cards per role, pins and own choice; every page | Admin → Pages & reports → Home & pins per role | `HomePage.tsx`, `homeCards.ts`, `roleHome.ts`, `appHomeTiles.ts` | NAV |
| Backlogs | Epics, Features, stories, Tasks | My settings → Connections | `BoardPage.tsx`, `backlogView.ts` | BKL, ACT |

### Data insights

| Part | Connected to | Set up in | Code | Requirements |
|---|---|---|---|---|
| Team Capacity | Hours, people, capacity rules | Admin → Capacity & time | `TeamCapacityPage.tsx`, `teamCapacity.ts` | CAP, OV, OVR |
| Pulse Check | Releases of all streams, hours | Admin → Streams | `PulseCheckPage.tsx`, `MonthlyPackPanel.tsx`, `PulseSnapshots.tsx` | QV, PCK, PSN |
| PI Review | Features and Discussions of a PI | PI Review → Setup | `PiReviewPage.tsx`, `PiMeeting.tsx` | PIR, PIS |
| People | The people list of Admin | Admin → People & access | `AdminPage.tsx`, `people.ts` | CAP |
| Risks | Own file in Git, linked Features | Admin → Pages & reports | `RecordsPage.tsx`, `risks.ts` | RSK, REC, RCF |
| Improvements | Own file in Git, linked Features | Admin → Pages & reports | `RecordsPage.tsx`, `improvements.ts` | IMP, REC, RFE |
| AI Initiatives | Own file in Git, linked Features | Admin → Pages & reports | `RecordsPage.tsx`, `aiInitiatives.ts` | AII, REC, RIN |

### My work

| Part | Connected to | Set up in | Code | Requirements |
|---|---|---|---|---|
| My dashboard | Hours, tasks, any table page | On the page | `MyDashboardPage.tsx`, `myDashboard.ts` | MYD |
| Time Writing | Monthly Tasks, read and write; Leave Calendar and Holiday Calendar in a pop-up | Admin → Feature setup | `MyActivitiesPage.tsx`, `myWork.ts`, `leaveCalendar.ts`, `holidayCalendar.ts` | ACT, MON, TWN, CAP |
| Actuals | Time Writing of last month, until the lock or Mark as done | Admin → Capacity & time | `MyActivitiesPage.tsx`, `actualsPage.ts` | ACT |
| My Tasks [Board] | My open items, read and write | — | `MyWorkPage.tsx` | ATM |
| Sprint check | My stories in past Sprints | — | `SprintCheckPage.tsx` | ATM |
| My PI Review | Reviews on my Features | PI Review → Setup | `MyPiReviewPage.tsx` | PIR |

### Release details

| Part | Connected to | Set up in | Code | Requirements |
|---|---|---|---|---|
| Stream pages | On-premises query of the stream | Admin → Streams | `ReleasePage.tsx`, `QueryView.tsx` | QV, STR |
| Digital Platform | Create Features, milestone Sprints | Admin → Streams, Feature setup | `DpBulkCreate.tsx`, `dpBulk.ts` | DPF, DMS |
| Content / Model Releases | Create Features | Admin → Streams | `ContentBulkCreate.tsx`, `ModelReleases.tsx` | CMR, CNB |
| Tool Validations | Tools query, master list in Git | On the page | `ToolValidations.tsx` | TVL |
| Import Windchill export | Windchill, last export in Git | On the page | `WindchillViews.tsx` | CON, QV |
| BRITE | Nothing yet: rules to be defined | — | `BritePage.tsx` | CON |

### On-demand pages

| Part | Connected to | Set up in | Code | Requirements |
|---|---|---|---|---|
| On-Demand | Tables the team makes, rows in Git | ⚙ on the page | `OnDemandPage.tsx`, `onDemand.ts` | OND, PGR |
| Dashboards | Any table page, Azure queries | ⚙ on the page | `CustomDashboardPage.tsx`, `dashboard.ts` | DSH, CHT |
| Table (Query) pages | A query or WIQL, read only | ⚙ on the page | `QueryTablePage.tsx` | PGB |
| My Playground | Private pages of one person | On the page | `playground.ts` | PGB |

### Documentation and backlog checks

| Part | Connected to | Set up in | Code | Requirements |
|---|---|---|---|---|
| Backlog Health | Open work, missing DoD | — | `BacklogHealthPage.tsx`, `backlogHealth.ts` | CON |
| Role Guides | What each role does | `docs/roles/ROLE-GUIDES.md`, `docs/roles/kits/` | `RoleGuidesPage.tsx`, `roleGuides.ts`, `roleKits.ts` | DOC |
| Tool Documentation | The documents of this build | `src/docs/list.ts` | `DocsPage.tsx` | DOC |

## 3. The files in Git storage

Shared data is in one private Git repository. This table says which part of the app owns which file.

| File or folder | Holds | Changed in |
|---|---|---|
| `setup/people.json` | Region, role and dates of each person | Admin → People & access |
| `setup/capacity.json` | Capacity rules, profiles, thresholds, month locks, holidays | Admin → Capacity & time |
| `setup/release-sources.json` | Release options per stream, bulk creation Epics | Admin → Streams |
| `setup/table-defaults.json` | Design defaults | Admin → Design defaults |
| `setup/setup-links.json` | Links and connections of the first setup | Admin |
| `setup/baseline-rules.json`, `setup/release-scopes.json` | Data of the removed Baselines page, kept | Nowhere |
| `planning-data.json` | The same data in one file, for versions before v15 | Nowhere |
| `access.json`, `people-access-log/` (with `backfill.json`) | Roles and rights; who changed them | Admin → People & access |
| `azure-views.json`, `azure-views-reset.json`, `azure-views-removed.json`, `azure-views-backups/` | Stream mapping, its resets, removals and backups | Admin → Streams; Data & history |
| `custom-streams.json`, `connection-presets.json` | Added streams; servers offered to everyone | Admin → Streams |
| `feature-setup.json`, `epic-setup.json` | DoD, stories, fields, lists, templates and Product Owner per Epic | Admin → Feature setup; PO & Team mapping |
| `shared-lists.json`, `story-hours.json` | Team lists; hours booked per User Story | Admin → Feature setup |
| `menu-layout.json`, `builtin-page-tabs.json` | Menu groups, added pages; tabs added to built-in pages | Admin → Pages & reports; the page |
| `on-demand/`, `dashboards/` | Added pages with their rows and dashboards | The page |
| `locks/`, `row-locks.json` | Who edits a row now; the lock setting | The page; Admin → Pages & reports |
| `table-formulas.json`, `windchill-analysis/` | Formula columns of release tables; Windchill analysis | The stream's page |
| `tool-validations.json` | Tool Validations master list | Tool Validations |
| `risks/risks.json`, `improvements/improvements.json`, `ai-initiatives/ai-initiatives.json`, `records-setup.json` | The records; their fields and rights | The page; Admin → Pages & reports |
| `pi-review/discussions/`, `pi-review/meetings/`, `pi-review-form.json`, `pi-meeting-template.pptx`, `pi-review-testing/` | Reviews; meetings with their `arrangement.json`; the setup and slide template; the team's actions of a PI | PI Review |
| `monthly-pack/`, `monthly-pack-setup.json`, `monthly-pack-template.pptx` | Text per month, setup and template of the pack | Pulse Check; Admin → Pages & reports |
| `pulse-snapshots/` (with `setup.json`) | One read-only snapshot per month; the pages it holds | Pulse Check → Monthly snapshots |
| `broadcasts.json`, `app-location.json` | Messages to users; the app's new address | Admin → Pages & reports |
| `windchill-reminder.json`, `windchill-guide/` | The monthly Windchill reminder and the export guide; the pictures of all guides | Admin → Pages & reports |
| `history-hours.json` | Hours before Azure DevOps Time Writing | Admin → Data & history |
| `other-views/` (with `role-starters.json`), `personal-views-defaults.json` | Each person's own views and, in a folder per person, their on-premises data, the starters per role; the views saved for everyone | The page |
| `my-playground/` | Private pages, a folder per person | My Playground |
| `azure-data/`, `windchill-data/` | The last on-premises data of the streams, and the Windchill data | Written after a fetch or an upload |

## 4. Follow a connection

- **From a page to its code and tests:** take its file and area from section 2. The area's rows are in the
  [Requirements](REQUIREMENTS-SPECIFICATION.md), the design in [Technical design](TECHNICAL-DESIGN.md), the tests in the
  [Traceability matrix](TRACEABILITY-MATRIX.md).
- **From a wrong number to its source:** open the page's ⓘ, then its settings page from section 2, then the file from
  section 3. Admin → Data & history → Git history shows who changed that file.
- **From a file of the code to its purpose:** [Software components](SOFTWARE-COMPONENTS.md) lists every file.
- **From a change to its risk:** the area's functions are in the [DFMEA](DFMEA.md) and the
  [Security assessment](SECURITY-ASSESSMENT.md).

## 5. Keep it current

After a change in the table of section 1, run `node scripts/app-map.mjs` to draw the chart again. `pnpm test` fails when the chart is
old, or when a page, an Admin page, a requirement area or a file in Git storage is missing here (DOC-33).
