# I&D Quality Demand Planning

One place for the quality team's demand, capacity, hours and releases. It is a web app and a desktop app for Windows and macOS.

The app reads work items from Azure DevOps and releases from Windchill exports or uploaded files. It writes hours and work items to Azure DevOps in the cloud. The team's shared setup is kept in a private Git repository. There is no server of its own.

**New here?** Read the [Quick start](docs/QUICK-START.md), then the [User guide](docs/USER-GUIDE.md). Both are also in the app under **Tool Documentation**. **Role Guides** tells each role what to do in the app, when and where, and has a Word kit for new joiners and for each role. **Ask the app** in the top bar answers questions from them.

**Taking over the app?** Start with the [handover](docs/HANDOVER.md) and the [mind map](docs/APP-MAP.md).

## What it does

This is the short list. The User guide has the steps, and the [technical design](docs/TECHNICAL-DESIGN.md) has the detail of each requirement ID.

### Home, menu and search

- **Home** shows up to seven cards for your role, your pinned pages and every page you may open (NAV-106…NAV-112).
- **Search the app** (Ctrl K) finds pages, tabs, documents, settings and work items (NAV-105, NAV-113…NAV-115).
- **Customize menu** pins and hides pages. A Tool Owner or Admin sets the cards and pins of each role (NAV-109, NAV-110).

### My work

- **Time Writing**: plan and book your month's hours on Azure DevOps Tasks, add ad-hoc work and see your totals (ACT, MON).
- **My Tasks [Board]**: change the state, Sprint and effort of your items (ATM).
- **Sprint check**: move your open User Stories from past Sprints to the current one (BKL-61).
- **My PI Review**: write the review of your Features. One text can serve several Features (PIR).
- **My dashboard**: your hours, open work and streams. You choose the blocks. **Completed work** lists what you closed (MYD).

### Backlogs and new work items

- **QMS-0025** shows the Time Writing backlog as Epic → Feature → User Story → Task (BKL).
- **New Feature** creates a Feature with its stories and month Tasks by the setup of its Epic. Every page uses the same form (BKL-63…BKL-67).
- **Backlog Health** lists work in ended Sprints, Features without a Definition of Done and unassigned items.

### Team Capacity

- Capacity, planned and actual hours, and utilization for a month, quarter, year, PI or date range (CAP).
- A holiday calendar per region, from Excel or typed: each person loses only the public holidays and wellness days between their first and last day (CAP-132). Every role can change it on Time Writing (Holiday Calendar), and it writes the hours and the list of holidays to the holiday Tasks (CAP-140…CAP-143).
- A Leave Calendar in a pop-up on Time Writing: each person picks their own leave days, and the hours and dates go to their leave Task; a People Manager sees everyone's dates (CAP-144…CAP-153).
- The Tool Owner can edit, size, move or hide every visual, and add tabs (CAP-127…CAP-130, PGB-41).

### Pulse Check

- Completed and supported releases of every stream, for a month, quarter, half-year, year, PI or date range (QV).
- Compare two periods, download the rows behind the counts as an Excel file, and build the **Monthly pack** slides (QV-105, PCK).
- **Monthly snapshots** keep the figures of each month as they were (PSN).

### PI Review and the PI Review Meeting

- See who has reviewed which Feature, and who still has to (PIR-223).
- Build the meeting deck in the team's PowerPoint template, show it on screen, and save the actions (PIR-110, PIR-168, PIR-255).

### Release Details

- One page per stream: Digital Platform, Clinical Platform, Interoperability, Content / Model Releases and the Windchill streams (QV-70, STR).
- The page Actuals: last month's time, until it is locked or marked as done (ACT-55…ACT-58).
- Lists of people offer active people only (NAV-116).
- A monthly reminder until each Windchill export is uploaded, with a guide of filters, steps and pictures (CON-272…CON-278).
- A Windchill file of one month or year can be added to the documents already there (CON-279).
- The Tool Owner can add a stream, copy one, or give a stream several sources (STR-17, STR-21, STR-42).
- **Create Features** makes Features for the releases you tick (DPF, CNB).
- **Tool Validations** keeps the list of tools, their validations and when each one expires (TVL).

### Risks, Improvements and AI Initiatives

- Record one from **Home**. Each kind has its own page, fields, history and charts (RSK, IMP, AII, REC).

### On-Demand pages

- Add tables, query tables, Insights and dashboards without a new release (OND, PGB, DSH).
- Tables have formula columns with lookups, Excel upload and bulk edit (OND-145, OND-103, OND-160).
- **My Playground** holds pages that only you see (PGB-90).

### Charts, KPI cards and narratives

- Every chart shares one editor and one set of options. Click a bar or slice to see its rows (CHT).

### Sharing

- Export tables as CSV and charts as PDF. Publish a page as one offline HTML file (OND-90, PUB).

### Reminders

- An Admin or the Tool Owner shows the team a notice, with links to pages or web pages, once or repeated every week to every year, and a guide with pictures (BRD).

### Ask the app

- Type a question and get the matching steps from the documents of this build. It runs in your browser; nothing leaves the computer (HLP).

### Roles and Admin

- Roles decide what each person sees and may do. They are not a security boundary: your Azure DevOps token and your GitHub token decide what you can read or change (CON).
- **Admin** holds the shared setup in ten pages. **My settings** holds what only you use (SET).

## Install

| | Download | First start |
|---|---|---|
| Windows | [Demand-Planning-Hub-Setup.exe](https://github.com/ponkritz/Test/releases/download/desktop-latest/Demand-Planning-Hub-Setup.exe) | Choose *More info → Run anyway* |
| macOS | [Demand-Planning-Hub-mac.dmg](https://github.com/ponkritz/Test/releases/download/desktop-latest/Demand-Planning-Hub-mac.dmg) | Right-click → *Open* |

The installers are not code-signed, so the system asks the first time. The file names keep the app's former name, so that installed apps keep updating.

The desktop app looks for a new build at the start and every 4 hours. Choose **Update now** to install it. The web app offers to load a new version by itself (UPD-10).

You can try the app without an account: it starts with a synthetic sample (SMP-07).

## Develop

You need Node.js and pnpm.

```powershell
pnpm install
pnpm dev            # the web app
pnpm dev:desktop    # the desktop app
```

Before every push:

```powershell
npx tsc -b
pnpm lint
pnpm test
pnpm -s build:web
pnpm test:e2e:changed
```

`pnpm build` makes the Windows installer. `pnpm build:mac` makes the macOS image, on a Mac.

The app is written in TypeScript against the React API and rendered with Preact. Electron makes the desktop app (NFR-10).

The working rules are in [CLAUDE.md](CLAUDE.md); [AGENTS.md](AGENTS.md) points other coding agents to them.

## Release

CI checks every pull request. After a merge it sets the version from the change note, writes the release notes, tags the release and deploys the web app to GitHub Pages (CI-09…CI-11, CI-15).

It builds an installer only while its repository variable is `true`: `BUILD_WINDOWS_INSTALLER` or `BUILD_MACOS_INSTALLER` (CI-14).

[CONFIGURATION-MANAGEMENT.md](docs/CONFIGURATION-MANAGEMENT.md) has the full process. [RELEASE-NOTES.md](docs/RELEASE-NOTES.md) lists every version.

## Data and security

- **Tokens** stay in your browser or desktop app. They never go into Git or a backup.
- **Writes** go to Azure DevOps in the cloud only. On-premises servers are read-only.
- **Shared data** is in a separate private Git repository. Each save is a commit. Two people who save the same file both keep their change where the app can merge it (GIT-17).
- **App data** is stored in your browser. If it is damaged, the app offers to download it and to start with empty data (STO-11).
- **This repository** holds no production data, tokens or personal details. All samples are synthetic.

The [data flow](docs/DATA-FLOW.md) shows where the data goes. The [security assessment](docs/SECURITY-ASSESSMENT.md) has the risks and controls.

## Documentation

The [validation package](docs/VALIDATION-PACKAGE.md) lists every document, with its place in the V-model. The app shows the documents of its own build.

| To learn | Read |
|---|---|
| How to use the app | [Quick start](docs/QUICK-START.md), [User guide](docs/USER-GUIDE.md), [Azure DevOps connection](docs/azure-devops-connection.md) |
| What it must do | [Requirements](docs/REQUIREMENTS-SPECIFICATION.md), [UI standards](docs/UI-STANDARDS.md) |
| How it works | [Technical design](docs/TECHNICAL-DESIGN.md), [mind map](docs/APP-MAP.md), [data flow](docs/DATA-FLOW.md), [components](docs/SOFTWARE-COMPONENTS.md), [SWBOM](docs/SWBOM.md) |
| How it is tested | [Test plan](docs/TEST-PLAN.md), [verification plan](docs/VERIFICATION-PLAN.md), [UAT plan](docs/UAT-PLAN.md), [traceability matrix](docs/TRACEABILITY-MATRIX.md) |
| What can go wrong | [DFMEA](docs/DFMEA.md), [security assessment](docs/SECURITY-ASSESSMENT.md), [known issues](docs/KNOWN-ISSUES.md) |
| How it is changed | [Development process](docs/DEVELOPMENT-PROCESS.md), [configuration management](docs/CONFIGURATION-MANAGEMENT.md), [move guide](docs/MOVE-GUIDE.md) |
