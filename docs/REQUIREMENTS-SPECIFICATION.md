# I&D Quality Demand Planning — System Requirements Specification

| | |
|---|---|
| Document | SRS-DPH-001 |
| Product version | The version in `package.json`, newest entry of [RELEASE-NOTES.md](RELEASE-NOTES.md) (build tracked by CI run number) |
| Baseline | `main` at the Feature-milestones removal, Dashboard tabs and query views (PR #29) |
| Status | As-built baseline, for review |
| Levels | §3 user requirements (UR) → §4 system requirements (SR) → §5 detailed requirements (prefix-NN) |
| Companions | [TEST-PLAN.md](TEST-PLAN.md) — test cases traced to every requirement ID below · [TRACEABILITY-MATRIX.md](TRACEABILITY-MATRIX.md) — generated end-to-end trace · [KNOWN-ISSUES.md](KNOWN-ISSUES.md) — open issues and known bugs · [VALIDATION-PACKAGE.md](VALIDATION-PACKAGE.md) — the package index |

## 1. Introduction

### 1.1 Purpose

This specification records, as verifiable requirements, what I&D Quality Demand Planning (formerly the Demand Planning Hub) does in the build named above. It is the reference for verification ([TEST-PLAN.md](TEST-PLAN.md)), for UAT, and for judging later changes.

### 1.2 Scope and system boundary

The **system** ("the app") is the I&D Quality Demand Planning single-page web application. It runs:

- in a browser from GitHub Pages; and
- inside the desktop shell (Electron; installer and update feed still named Demand-Planning-Hub) on Windows and macOS.

External systems, which the system uses but does not control:

| External system | Interaction |
|---|---|
| Azure DevOps Services / Azure DevOps Server | Reads work items, iterations, areas and fields over REST. Writes a constrained set of fields. PAT authentication. |
| GitHub (repository contents API, Git Data API) | Reads the shared planning data — one JSON file per part in `setup/` next to the configured data file (GIT-41), or the single `planning-data.json` while no part file exists — and writes the part files in one commit (GIT-43, GIT-44); reads and writes the other shared files. |
| GitHub Releases (`desktop-latest`) | Source of desktop installers and `latest.json`, for download and self-update. |
| Browser storage (IndexedDB, localStorage, sessionStorage) | Local persistence of app data, settings and credentials. |

Out of scope:

- server-side components;
- role rights enforced by a server (the app checks them itself);
- rendered PPT, PDF or PNG reports.

### 1.3 Conventions

The requirements are written to the characteristics of good requirements that the INCOSE *Guide for Writing Requirements* describes:

- necessary
- appropriate
- unambiguous
- complete
- singular
- feasible
- verifiable
- correct
- conforming

In practice:

- **Levels.** Requirements are kept at three levels, each traced to the level above:
  - **User requirements (UR-NN, §3)** state what the stakeholders need, in their words, with the use cases (§2) they come from. They are the design inputs in the sense of ISO 13485 §7.3.3.
  - **System requirements (SR-NN, §4)** state what the system provides for each user requirement, one per functional area; each names the detailed-requirement prefix that refines it. They are the software requirements of IEC 62304 §5.2.
  - **Detailed requirements (prefix-NN, §5 to §7)** are the verifiable "shall" statements that the test cases (TEST-PLAN.md §6) verify.
- **Wording.** Each requirement is a single "The app shall …" statement with one result. Where a statement lists alternatives, the list is closed and named. Vague terms ("user-friendly", "fast", "etc.", "and/or") are not used. Numbers carry units.
- **Definitions.** Terms with a specific meaning are defined in §1.4 and used consistently.
- **Conditions.** These are written as "When …" or "If …" clauses at the start of the statement.
- **Attributes.** Every requirement carries:
  - **ID**: unique and stable, never reused.
  - **Rationale**: why it is needed.
  - **Verification method**:
    - **T** Test: automated or manual execution with a pass/fail result.
    - **D** Demonstration: operating the app and observing the result.
    - **I** Inspection: reading code, configuration or documents.
    - **A** Analysis: calculation or reasoning from other evidence.
  - **Priority**:
    - **M** Must: release-blocking.
    - **S** Should.
    - **C** Could.
  - **Trace**: up to the use cases (§2) and, through the prefix, the system and user requirements (§3, §4); across to test cases (TEST-PLAN.md §6). The complete chain is generated in [TRACEABILITY-MATRIX.md](TRACEABILITY-MATRIX.md).
- **Rationale placement.** Rationale is kept out of the requirement text. Where several requirements share one rationale, the rationale is given once at the head of the group.
- **UI strings.** Quoted strings are the exact UI text and are part of the requirement.

Known deviations from the INCOSE guide:

- Some requirements describe as-built behaviour that has an open question attached. These are cross-referenced to the open issues (OI-NN) in [KNOWN-ISSUES.md](KNOWN-ISSUES.md) instead of being changed silently.
- This document is a self-assessment against the guide's characteristics. It has not been reviewed against a specific edition of the guide by an INCOSE-qualified reviewer.

### 1.4 Definitions

| Term | Definition |
|---|---|
| Connection | A saved Azure DevOps configuration in this browser. Fields: name, view name, show-in-menu, role, base URL (collection), project, optional team, PAT, optional WIQL query, creator email (the work email, required for Time Writing), optional API version. |
| Role (of a connection) | One of: `time-tracking` (Time Writing, read & write), `backlog-view` (read only), `release-source` (a stream's release documents, read only), `documents` (read only), `reference` (read only). |
| Active Time Writing connection | The selected `time-tracking` connection whose data feeds Dashboard, Monthly Time Writing and My Tasks [Board] (and Baselines until it was removed, NAV-65). |
| Month Task | An Azure DevOps Task whose title starts or ends with a month and year (§5.4). |
| Time Writing story | A User Story that is the parent of at least one Month Task, or whose title contains "Time Writing" (case-insensitive; space, `_` or `-` allowed between the words). |
| Absence Epic | The Epic whose ID is set in Capacity settings (default 37778). Tasks under it count as absence, not work. |
| Selected month | The month chosen in the month field of a page (`YYYY-MM`). Defaults to the current month in UTC (NAV-51). |
| Pending | Not in the state Closed, Resolved, Done, Completed, Removed or Cut (case-insensitive). |
| Me | The identity used for "my" work: the Feature creator email of the active Time Writing connection, or a person name chosen in the app. |
| Saved data | The app state in IndexedDB database `demand-planning-data-v1`, store `snapshots`, key `current`. |
| Sample mode | The state after "Load synthetic sample" (`azureBacklogScope.sample = true`), until a fetch from Azure replaces it. |
| Build number | The CI run number (`GITHUB_RUN_NUMBER`) of the build that produced the app. |

## 2. Stakeholders and use cases

Stakeholders:

- **Team member** (QE/QMS/CAPA): writes their own time.
- **Team lead / manager**: plans capacity and reviews utilization.
- **Process owner**: sets periods, baselines and estimation rules.
- **App owner**: connections, storage, releases and deployment.

| ID | Use case | Primary actor |
|---|---|---|
| UC-01 | Navigate between pages and see data status in one place | All |
| UC-02 | Configure Azure DevOps connections and menu views | App owner |
| UC-03 | Fetch Azure DevOps data and have it saved automatically | All |
| UC-04 | Enter monthly Original Estimate and Completed Work on Month Tasks | Team member |
| UC-05 | Review gaps: items not picked up for the month | Team member, lead |
| UC-06 | Work through items assigned to me (finish, move to the current Sprint, create month tasks) | Team member |
| UC-07 | Browse and extend the Time Writing backlog (create a Feature hierarchy) | Team member, lead |
| UC-08 | View read-only query views and the Releases register | Lead, app owner |
| UC-09 | Review team or individual capacity for a month (Dashboard → This month) | Lead, manager |
| UC-10 | Review trends and problem areas over 6 or 12 months (Dashboard → Trends) | Lead, manager |
| UC-12 | Keep baselines and the resource mapping in a private Git repository | Process owner |
| UC-14 | Configure capacity, periods, resources, master data; review the audit | Process owner |
| UC-15 | Back up, restore and recover local data | All |
| UC-16 | Update the web app to the latest deployed build | All |
| UC-17 | Install and update the desktop app | All |
| UC-18 | Explore the app with a synthetic sample dataset | All |
| UC-19 | Build, verify and deploy the app | App owner (CI) |
| UC-20 | Read the requirements, test plan and other project documents in the app | All |
| UC-21 | Review backlog hygiene for the whole team: work left in ended Sprints, Features without DoD, unassigned work (Backlog Health) | Scrum Master, lead |
| UC-22 | Decide which menu areas each role sees and what it may do, and assign roles to people by email | Admin |
| UC-25 | See the month's key figures, exceptions, timeline health and evidence-based insights on one page beside the Dashboard, and queue the insights for the Monthly pack | Lead, manager |
| UC-26 | Open the app on my own hours, work, streams and releases, and look at Pulse Check over a quarter, half-year or year | All; lead, manager |
| UC-27 | Bring the planned and recorded hours of the months before Time Writing in Azure DevOps — people who have left included — into the reports from the team's planning workbook, once, without writing to Azure DevOps | Lead, manager |
| UC-28 | Record my month in one place — add this month's tasks for my recurring work, enter planned and actual hours, add a new activity and see what is left before the deadline | Team member, admin |
| UC-32 | Create the Features of several DP releases at once — with the right DoD and User Stories for their release type — assigned to the people chosen | QE lead, manager |
| UC-33 | Create the Features of several Content releases at once, all assigned to one person | QE lead |
| UC-34 | Set up, per Epic, the extra fields a new Feature carries (e.g. Program, Platform) and their drop-down values, once for everyone | Tool Owner, Admin, Scrum Master |
| UC-35 | See what is left to set up and what is not yet shared, and find any setting quickly | Admin, Tool Owner |
| UC-36 | Keep User Stories as reusable templates, tag them to Epics and Release Classification values, and pick them into an Epic's setup so they stay in step; keep templates of my own | Tool Owner, Admin, Scrum Master, Team Member |
| UC-37 | Set up a table page of our own, fill it in together, and see it in charts of our own | Quality lead, Tool Owner, Admin |
| UC-38 | As a Tool Owner, add a page to any menu group or a new one without a new version of the app, and hand it to co-owners | Tool Owner, group and page co-owners |
| UC-39 | Keep one master list of the validated tools and see which validations are overdue or due soon | Tool Owner, QE lead, Team member |
| UC-40 | Review a PI with the team: its Features and what was written about each of them, in one place | Lead, manager, Scrum Master |
| UC-41 | Keep a shared list of the members of an Azure DevOps team and use it as the choices of a column | Tool Owner, Admin, Scrum Master, page owner |
| UC-42 | Share a report page as one offline file with people who do not use the app | Tool Owner, Admin, Product Owner, Scrum Master |
| UC-43 | Find my way around the app in a short guided tour, and take it again later | All |
| UC-44 | See how long each connection and each page takes on my computer, and go on after saving one item without a new fetch | All; Admin (the shared thresholds) |
| UC-45 | Have the milestone User Stories of a Digital Platform release put in the right Sprint and closed for me | QE lead, QE; Admin (the switch) |
| UC-46 | Tell the team the risks I see in my projects, and see the risks everyone recorded | All; Scrum Master, lead (the meeting) |
| UC-47 | Tell the team where we can improve and which AI initiatives we have, and see what everyone recorded | All |
| UC-48 | See the reviews of a PI at once, without reading every discussion from Azure DevOps again | All; Scrum Master, lead (the meeting) |
| UC-49 | Decide as an Admin which kinds of record the team uses, which fields they have, and who may see and change them | Admin; All |
| UC-50 | Count the Content releases and the model releases of the Windchill export as one stream | QE lead; Tool Owner (the folder filter) |
| UC-51 | Set up the fields of risks, improvements or AI initiatives: add, rename, order, hide or remove them | Manager of a kind (Tool Owner, Admin, Product Owner by default); All |
| UC-52 | Turn an improvement or AI initiative into a Feature with its User Stories, and follow its progress | Manager of improvements or AI initiatives with the right to create work items (Tool Owner, Admin, Product Owner by default) |
| UC-54 | See who changed what and when in People & access | People Manager, Admin, Tool Owner (the holders of Edit people or Edit roles and members) |
| UC-55 | Add a formula column to the table of a view or a Release page, shared with the team | People who set up the tables (Tool Owner, Admin), everyone who reads them |
| UC-56 | Build figures in PI Review and choose which of them become slides of the meeting | Scrum Master, Tool Owner (everyone who sees PI Review reads the Insights) |
| UC-57 | Send the team or some roles a notice for a number of days, or assign it to a few people as a task | Admin, Tool Owner (add, end, remove); All (see, dismiss) |
| UC-60 | Move the app to a new repository and owner without losing the people who use the old address or the installed desktop app. | Tool Owner, everyone |
| UC-58 | Add an On-Demand page with its owners and contributors, and let the team add and keep their own rows while the owners keep the page — without an Admin. | Page owners, Team Members |
| UC-59 | Ask in plain words how to do something or where to find it, and get the steps with their source | All |
| UC-24 | Prepare the two monthly Pulse Check slides (2x2 and Performance Pulse) for the month before the header month from the app's data, with the month's text kept in Git, and download them as .pptx | Lead, manager |

## 3. User requirements

User requirements are what the stakeholders of §2 need from the tool, written as needs, not as solutions. Each traces to the use cases it comes from and is refined by the system requirements of §4. They are the design inputs; the system and detailed requirements are the design outputs that implement them.

| ID | User requirement | Stakeholder | Use cases | Refined by |
|---|---|---|---|---|
| UR-01 | I need one place that shows the pages I use, how fresh the data is, which month is selected and what is still unsaved, so that I never work on stale data without knowing it. | All | UC-01 | SR-01, SR-03 |
| UR-02 | I need the tool to read our Azure DevOps backlogs (cloud and on-premises) and our Windchill exports with my own credentials, without any server component that IT would have to host. | App owner, lead | UC-02, UC-03 | SR-02, SR-03, SR-24 |
| UR-03 | I need to record my planned and actual hours per month on Azure DevOps Tasks, with deadlines and locks that the process owner controls, so that time writing is complete and on time. | Team member, process owner | UC-04, UC-05 | SR-04, SR-05 |
| UR-04 | I need to see and work through the items assigned to me — finish them, move them to the current Sprint, create this month's tasks — in bulk where possible. | Team member | UC-06 | SR-06 |
| UR-05 | I need new Features, User Stories and Tasks created in a consistent hierarchy with the agreed titles and a Definition of Done, so that the backlog stays uniform. | Team member, lead | UC-07 | SR-07 |
| UR-06 | I need read-only views of releases and documents (Azure DevOps Server queries, Windchill exports) with the unique releases and their milestones, and the link to the Feature that tracks each release. | Lead, app owner | UC-08 | SR-08, SR-39 |
| UR-07 | I need to review capacity, utilization, non-project time (NPRA) and trends per person, region, role and stream, so that I can balance the load. | Lead, manager | UC-09, UC-10 | SR-09, SR-10 |
| UR-09 | I need the shared planning data, the connection setup and the imported exports kept in a governed private repository so that the whole team sees the same data. | Process owner, app owner | UC-12, UC-13 | SR-12 |
| UR-10 | I need to configure capacity, periods, resources and master data, and to see who changed what. | Process owner | UC-14 | SR-14, SR-10 |
| UR-11 | I must not lose data: local data is saved automatically, can be backed up and restored, and a failure is shown, never hidden. | All | UC-15 | SR-15, SR-23 |
| UR-12 | I need to run the current release in the browser and on the desktop, with updates I can trust (verified downloads) and that never lose my settings. | All | UC-16, UC-17 | SR-16, SR-17 |
| UR-13 | I need a synthetic sample to explore and demonstrate the tool without real data. | All | UC-18 | SR-18 |
| UR-14 | The tool must be built, verified and deployed automatically, with evidence (lint, tests, build, checksums) for every release. | App owner | UC-19 | SR-21 |
| UR-15 | I need the requirements, test plan, validation package, setup guides and a user guide with screenshots available inside the tool, for the build I am running. | All | UC-20 | SR-19 |
| UR-16 | I need to see backlog hygiene for the whole team: work left in ended Sprints, Features without a Definition of Done, unassigned work. | Scrum Master, lead | UC-21 | SR-02 |
| UR-17 | I need role-based access: which areas each role sees and what it may change, assigned to people by their work email. | Admin | UC-22 | SR-02 |
| UR-21 | I need the monthly Pulse Check slides prepared from the data of the app, so that the monthly call takes minutes to prepare. | Lead, manager | UC-24 | SR-25 |
| SR-27 | The system shall give every user a My dashboard of their own hours, work, streams and releases that they can extend with own blocks. | UR-23 | MYD (§5.25) |
| SR-28 | The system shall import historical hours from a workbook into Git and count them in the reports before a cut-off month. | UR-24 | HIS (§5.26) |
| SR-29 | The system shall show a person's month on one Time Writing page: Tasks with planned and actual hours, missing ones, progress and deadline. | UR-25 | ACT (§5.27) |
| UR-29 | I need to create the Features of many DP releases in one go, each with the right Definition of Done and User Stories for its kind of release, assigned to the person I choose. | QE lead, manager | UC-32 | SR-33 |
| UR-30 | I need to create the Features of many Content releases in one go, each the same way, and give them all to one person. | QE lead | UC-33 | SR-34 |
| SR-35 | The system shall keep a shared Epic setup in Git (Feature fields, title pattern, value lists) and apply it to every new Feature. | UR-31 | EPS (§5.33) |
| SR-36 | The system shall give Admin an Overview of setup health, the shared changes not yet in Git, and a search over all settings. | UR-32 | ADM (§5.34) |
| SR-37 | The system shall keep a shared library of User Story templates in Git, and let each person keep templates of their own. | UR-33 | STT (§5.35) |
| UR-32 | I need one place that tells me what is not set up or not yet shared, with a way straight to the setting, and a quick way to find any setting and the recent changes. | Admin, Tool Owner | UC-35 | SR-36 |
| UR-33 | I need to write User Story details once as a template, so that a change of the template reaches every Epic that uses it. | Tool Owner, Admin, Scrum Master, Team Member | UC-36 | SR-37 |
| UR-34 | I need table pages of our own, with our columns and charts, shared with the team without a new version of the app. | Quality lead, Tool Owner, Admin | UC-37 | SR-38, SR-39, SR-42 |
| UR-35 | As a Tool Owner, I need to add pages and menu groups without a change of the code, and to give them co-owners. | Tool Owner, group and page co-owners | UC-38 | SR-40, SR-41, SR-42 |
| UR-36 | I need one list of every validated tool with its validity and due date, so that I see in time what must be validated again. | Tool Owner, QE lead, Team member | UC-39 | SR-43 |
| UR-37 | I need the Features of a PI and their reviews in one place, so that the PI Review covers what went wrong, what we learned and what moves on. | Lead, manager, Scrum Master, Feature owner | UC-40 | SR-44 |
| UR-38 | I need the people of our Azure DevOps team as a shared list for our own tables, without losing people already chosen. | Tool Owner, Admin, Scrum Master, page owner | UC-41 | SR-45 |
| UR-39 | I need to share a report page as an offline file, with people's figures protected unless I choose otherwise. | Tool Owner, Admin, Product Owner, Scrum Master | UC-42 | SR-46 |
| UR-40 | I need to be shown around the real screens the first time I open the tool, without anything being changed for me. | All | UC-43 | SR-47 |
| UR-41 | I need to know which connections are slow on my computer, and not to wait for a full fetch after saving one item. | All, Admin | UC-44 | SR-48 |
| UR-42 | I need the User Stories of a finished release milestone put in the right Sprint and closed, so that I do not do it by hand. | QE lead, QE, Admin | UC-45 | SR-49 |
| UR-43 | I need to record a risk in a minute and see all risks with who recorded them, also in the PI Review Meeting. | All, lead, Scrum Master | UC-46 | SR-50 |
| UR-44 | I need to record an improvement or an AI initiative in a minute, and see what everyone recorded. | All | UC-47 | SR-51 |
| UR-45 | I need the reviews of a PI to show at once, wherever they were written, with names only and no email address. | All, lead, Scrum Master | UC-48 | SR-52 |
| UR-46 | As an Admin, I need to choose which kinds of record we use, their fields, and who may see and change them, without losing entries. | Admin, All | UC-49 | SR-53 |
| UR-47 | I need the model releases of the Windchill export to count with the Content releases as one stream. | QE lead, Tool Owner | UC-50 | SR-54 |
| SR-55 | The system shall let permitted people set the fields of each kind of record, at most 30, kept in the data file of the kind. | UR-48 | RCF (§5.54) |
| UR-48 | As a manager of a kind of record, I need to set its fields and their order, and to be asked before recorded data is removed. | Managers of a kind, All | UC-51 | SR-55 |
| UR-49 | As a manager, I need to turn an entry into a Feature with its User Stories, and to be offered to close the entry when the Feature is done. | Managers of improvements and AI initiatives | UC-52 | SR-56 |
| UR-51 | As a manager of people or access, I need to see who changed what and when, kept for good and hidden from others. | People Manager, Admin, Tool Owner | UC-54 | SR-58 |
| UR-52 | I need formula columns on the tables from Azure DevOps that never show a wrong value and never write to Azure DevOps. | Tool Owner, Admin, All | UC-55 | SR-59 |
| UR-53 | As the person who prepares the PI Review Meeting, I need to build my own slides from figures, without showing what a person may not see. | Scrum Master, Tool Owner | UC-56 | SR-60 |
| UR-54 | As an Admin or Tool Owner, I need to show a notice to everyone or some roles for a number of days, and to end it early. | Admin, Tool Owner, All | UC-57 | SR-61 |
| UR-55 | I need to let named people add charts to the records pages without letting them change other people's entries. | Admin, Tool Owner, All | UC-49 | SR-62 |
| UR-58 | As a Tool Owner, I need to tell every copy of the app where it moved, and to decide whether the desktop app may follow. | Tool Owner, everyone | UC-60 | SR-65 |
| UR-59 | I need a snapshot of the previous month's figures that nobody can change afterwards. | Lead, People Manager | UC-24 | SR-66 |
| UR-56 | As the owner of an On-Demand page, I need to decide on the page who adds rows, so that no Admin is needed and nobody changes others' data. | Page owners, Team Members | UC-58 | SR-63 |
| UR-57 | I need to ask in my own words and get a short answer from the documents of the app, without my question leaving the computer. | All | UC-59 | SR-64 |
| UR-31 | I need each new Feature to carry the fields its Epic needs, from choices the team shares. | Tool Owner, Admin, Scrum Master | UC-34 | SR-35 |
| SR-38 | The system shall provide On-Demand table pages with typed columns, rows changed by permitted people and saved in Git, and an Insights tab. | UR-34 | OND (§5.36) |
| SR-39 | The system shall let the Tool Owner add release streams without a new app version and treat them like the built-in ones. | UR-34, UR-06 | STR (§5.37) |
| SR-40 | The system shall let permitted people add pages and menu groups, with co-owners, kept as one checked menu file in Git. | UR-35 | PGB (§5.37) |
| SR-41 | The system shall provide On-Demand Dashboards that their owners build without code from tiles, charts, tables and queries. | UR-35 | DSH (§5.39) |
| SR-42 | The system shall offer the chart types, sizes, labels, sorting and drill-down of a spreadsheet on Insights tabs and dashboards. | UR-34, UR-35 | CHT (§5.40) |
| SR-43 | The system shall keep one shared master list of validated tools from its sources, and show which are overdue or due soon. | UR-36 | TVL (§5.41) |
| SR-34 | The system shall create Features in bulk for Content / Model Releases, with a fixed DoD, User Stories and month Task, for one person. | UR-30 | CNB (§5.32) |
| SR-33 | The system shall create Features in bulk for Digital Platform releases, with the DoD, User Stories, dates and Tasks of the release type. | UR-29 | DPF (§5.31) |
| UR-24 | I need hours from months before we used Azure DevOps (including former members who cannot be assigned work there) in the same reports as today's, no month counted twice, so trends start from real history. | Lead, manager | UC-27 | SR-28 |
| UR-25 | I need to record my whole month on one page, so that I see what is left before the deadline. | Team member, admin | UC-28 | SR-29 |
| UR-23 | I need to start from my own hours, open work and releases, and to arrange my pages for every computer I use. | All; lead, manager | UC-26 | SR-27 |
| UR-19 | Credentials must stay on my computer, writes must go to Azure DevOps Services only, and no production data, tokens or employee details may enter the source repository. | App owner, security | UC-02, UC-12, UC-17 | SR-02, SR-17, SR-23, SR-24 |
| UR-20 | I need the tool usable on a phone or tablet as well as a desktop, accessible, and in light or dark mode. | All | UC-01 | SR-20 |

## 4. System requirements

System requirements state what the system provides for the user requirements, one per functional area. Each is refined by the detailed requirements with the prefix named in **Refined by** (§5 to §7); every detailed requirement therefore traces to exactly one system requirement through its prefix.

| ID | System requirement | Derived from | Refined by |
|---|---|---|---|
| SR-01 | The system shall provide one page frame with a menu, a header with the page title and data status, notices, pop-ups and a footer. | UR-01, UR-20 | NAV (§5.1) |
| SR-02 | The system shall manage the Azure DevOps and Windchill connections per browser, share the Stream mapping through Git and give access by role. | UR-02, UR-06, UR-16, UR-17, UR-19 | CON (§5.2) |
| SR-03 | The system shall fetch work items from Azure DevOps in batches, keep previews and saved caches apart, save fetched data automatically and show the data status and notices. | UR-01, UR-02 | FET (§5.3) |
| SR-04 | The system shall recognise Month Tasks and Time Writing stories from their titles and parent chain according to the naming rules. | UR-03 | TWN (§5.4) |
| SR-05 | The system shall provide Monthly Time Writing with planning and actuals locks, and check all edits before one save. | UR-03 | MON (§5.5) |
| SR-06 | The system shall provide My Tasks [Board] and Bulk actions: open items, close, move to the current Sprint, state checks and search. | UR-04 | ATM (§5.6) |
| SR-07 | The system shall provide the Time Writing backlog and create a Feature with its User Stories and month Task, read back after the save. | UR-05 | BKL (§5.7) |
| SR-08 | The system shall show the releases of each stream in read-only tables with sort, filter, search, CSV and the QMS-0025 match. | UR-06 | QV, OV-10 (§5.8) |
| SR-09 | The system shall provide Team Capacity over a period with utilization, overload, rebalancing and trends on one utilization model. | UR-07 | OVR, OV (§5.9) |
| SR-10 | The system shall compute capacity: working days, funded and available hours, absence, shared time, NPRA, utilization status, streams and people. | UR-07, UR-10 | CAP (§5.10) |
| SR-12 | The system shall keep planning data in a private Git repository, checked when read, with conflict detection and the token in this browser only. | UR-09, UR-19 | GIT (§5.12) |
| SR-14 | The system shall provide Settings for capacity, periods, resources, master data and the audit trail. | UR-10 | SET (§5.14) |
| SR-15 | The system shall persist the app state in IndexedDB, migrate legacy data, report save failures, and export and restore validated JSON backups without credentials. | UR-11, UR-19 | STO (§5.15) |
| SR-16 | The system shall emit build information and update the web app only to the deployed build, blocking the reload while work is unsaved. | UR-12 | UPD (§5.16) |
| SR-17 | The system shall run as a hardened desktop app with a read-only on-premises proxy and an updater that verifies SHA-256. | UR-12, UR-19 | DSK (§5.17) |
| SR-18 | The system shall provide a deterministic synthetic sample covering every model and shall mark sample mode. | UR-13 | SMP (§5.18) |
| SR-19 | The system shall show the project documents of its own build — the user guide with its screenshots and clips first — on the Tool Documentation page, rendered without HTML injection. | UR-15 | DOC (§5.19) |
| SR-20 | The system shall provide themes, accessible controls, visible actions and the product name and mark. | UR-20 | UI (§5.20) |
| SR-21 | The system shall be built, tested, packaged, published (installers with SHA-256 sums and `latest.json`) and deployed by CI on every pull request and push to main. | UR-14 | CI (§5.21) |
| SR-25 | The system shall make the Monthly pack, two slides for the month before the header month, as text and as a .pptx file. | UR-21 | PCK (§5.23) |
| SR-23 | The system shall meet the non-functional requirements on data volume, speed, timeouts, confirmed writes, PAT handling and content security. | UR-11, UR-19 | NFR (§6) |
| SR-24 | The system shall use the external interfaces as specified: Azure DevOps REST 7.1 with a limited set of writes, and the GitHub contents API. | UR-02, UR-19 | IF (§7) |
| SR-44 | The system shall provide PI Review: the Features of a PI with their latest review, a form to post one, and a meeting presentation. | UR-37 | PIR (§5.42) |
| SR-45 | The system shall keep built-in lists of Azure DevOps team members in Git, names only, for use as choices in On-Demand columns. | UR-38 | LST (§5.43) |
| SR-46 | The system shall let permitted people publish a report page as one offline, read-only HTML file, with per-person figures protected. | UR-39 | PUB (§5.44) |
| SR-47 | The system shall provide a guided tour that starts once by itself, can be repeated, and changes nothing. | UR-40, UR-20 | TOUR (§5.45) |
| SR-48 | The system shall measure how long each connection, Git storage and page takes, on this computer only, and show the result to the person. | UR-41 | SPD (§5.46) |
| SR-49 | The system shall set the Sprint of the milestone User Stories of Digital Platform releases from their dates, close those done, and report what it did. | UR-42 | DMS (§5.47) |
| SR-50 | The system shall let everyone record and see project risks, kept in one Git file, and give a PI's open risks to the PI Review Meeting. | UR-43 | RSK (§5.48) |
| SR-51 | The system shall let everyone record and see improvements and AI initiatives, each kind in its own Git file. | UR-44 | IMP (§5.49), AII (§5.50) |
| SR-52 | The system shall store PI reviews in Git per person and PI, checked against Azure DevOps every week, and fill the review pages from there. | UR-45 | DSC (§5.51) |
| SR-53 | The system shall give risks, improvements and AI initiatives a page each, with own rights, columns, views and charts, that Admin can switch on or off. | UR-46 | REC (§5.52) |
| SR-54 | The system shall count the model releases of the S&S IT Windchill export together with the Azure DevOps releases of Content / Model Releases. | UR-47 | CMR (§5.53) |
| SR-56 | The system shall let managers create one Azure DevOps Feature from an improvement or AI initiative and see its progress on the entry. | UR-49 | RFE (§5.55) |
| SR-58 | The system shall log every change of people, roles and rights in Git, in the same commit as the change, for managers to read. | UR-51 | PAL (§5.57) |
| SR-59 | The system shall let permitted people add formula columns to the tables of releases, team workload and records, stored as formulas only. | UR-52 | QFC (§5.58) |
| SR-60 | The system shall let builders make the PI Review Summary from blocks over any data source, and show a block as a slide of the meeting. | UR-53 | PIS (§5.59) |
| SR-61 | The system shall show short notices of the team on every page, for set days and roles, added by permitted people. | UR-54 | BRD (§5.60) |
| SR-62 | The system shall have a separate right per kind of record to change its Insights, given by role or to a named person. | UR-55 | RIN (§5.61) |
| SR-65 | The system shall keep the address of the app in one shared file, tell copies elsewhere that it moved, and let the desktop app follow with consent. | UR-58 | MOV (§5.64) |
| SR-66 | The system shall save a read-only snapshot of the previous month's figures once per month from the 15th. | UR-59 | PSN (§5.65) |
| SR-63 | The system shall keep the owners and contributors of each added page, and let contributors change only the rows they added. | UR-56 | PGR (§5.62) |
| SR-64 | The system shall answer typed questions from its own documents, in the browser only, with the source and the way to the page. | UR-57 | HLP (§5.63) |

## 5. Detailed requirements

The detailed requirements are grouped by functional area. Each group heading names its prefix and the use cases it serves; the system requirement it refines is the one that names the prefix in §4.

### 5.1 Navigation and layout (NAV) — UC-01

*Why: One place for refresh and notices, and a menu grouped by purpose, let people find their page at once.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| NAV-05 | **Views in the menu** — The menu shall list each view that is set to show in it as a page of its own. | T | M | UC-01, UC-02 |
| NAV-08 | **Header** — The header shall show the page title, the search, the background jobs, the data status, the theme and the profile. | I | M | UC-01 |
| NAV-09 | **Month on the page** — A page that counts by month shall show the month field in the page, not in the header. | D | M | UC-01 |
| NAV-10 | **Valid month** — The month field shall accept only a month of the form YYYY-MM. | T | M | UC-01 |
| NAV-11 | **First month** — The month field shall start with the current month in UTC. | T | S | UC-01 |
| NAV-12 | **Times on screen** — The app shall show times in the viewer's time zone and name the zone. | T | S | UC-01 |
| NAV-35 | **Description of a page** — The title of a page shall show the description of the page as its tooltip. | I | S | UC-01 |
| NAV-13 | **Data notices** — The app shall show its data notices once, below the header, on every page. | D | M | UC-01, UC-03 |
| NAV-14 | **Storage status** — The app shall show whether the data is saved locally, being saved or not saved. | D | S | UC-15 |
| NAV-15 | **Version** — The footer shall show the version and the build of the app. | D | M | UC-16 |
| NAV-16 | **Pop-up on top** — A pop-up shall stand above the whole page and block its scrolling. | D | M | UC-01 |
| NAV-17 | **Menu groups** — The menu shall show the pages in groups that the person can fold, with Home first and Admin last. | T | M | UC-01 |
| NAV-20 | **Pulse Check** — Pulse Check shall show the releases of the last month and of the current month, the last month's work, and the ongoing activities, each on a tab. | T | S | UC-01 |
| NAV-22 | **Default streams** — The app shall know the streams DP, CP, IOCC, Content, Tool Validations, S&S IT and ECP, and offer Set up for each one that is not connected. | T | S | UC-08 |
| NAV-23 | **Match a release with a Feature** — The app shall match a release with a Feature by name (60 %) and version (40 %), and count the match from the set threshold (default 80 %). | T | S | UC-08 |
| NAV-24 | **Set up connections** — The app shall keep one PAT per server and let each connection choose one of the servers. | T | S | UC-08 |
| NAV-26 | **Fuzzy match** — A match shall ignore spaces and punctuation, and never accept another version or a missing word of the name. | T | S | UC-08 |
| NAV-27 | **Write only to dev.azure.com** — The app shall write work items to dev.azure.com only, and refuse a write to any other server. | T | S | UC-05 |
| NAV-28 | **One PAT per server** — The app shall keep the PAT of a server once, so that a removed PAT stops every connection at once. | T | S | UC-05 |
| NAV-29 | **Connection removed in Git** — The app shall remove a connection that was removed in Git, with its data. | T | S | UC-08 |
| NAV-30 | **Duplicate connections** — The app shall keep one of several equal connections and refuse to save a duplicate. | T | S | UC-08 |
| NAV-32 | **Other views** — The menu shall list each view that belongs to no default stream under Other views. | T | S | UC-08 |
| NAV-31 | **Phones and tablets** — The app shall work on phones and tablets, with a menu behind ☰ up to 760 px. | T | S | UC-01 |
| NAV-33 | **Get started** — The app shall show a first-time user the setup steps with their status, and open them by itself while a required step is open. | T | S | UC-01 |
| NAV-34 | **Settings in pop-ups** — The app shall add and edit settings in pop-ups, and show only their values on the page. | T | S | UC-02, UC-14 |
| NAV-36 | **Background jobs** — The app shall run long writes in the background and show the progress and result of each one. | T | S | UC-07 |
| NAV-37 | **Fold all menu groups** — The menu shall offer Expand all and Collapse all. | T | S | UC-01 |
| NAV-38 | **Tokens in Get started** — The app shall take the token of each connection in Get started and keep it only in this browser. | T | M | UC-01 |
| NAV-39 | **Work email** — The app shall read the person's work email from Azure DevOps with their own PAT. | T | M | UC-01 |
| NAV-40 | **Short steps** — Each step of Get started shall show its status, its instructions, the token field and a link to create a token. | T | M | UC-01 |
| NAV-41 | **Failed fetch** — When a fetch fails, the app shall open Get started with the reason and the way to fix it. | T | M | UC-01 |
| NAV-42 | **Home** — The app shall open on Home, with a search, cards, Record buttons and a tile for each area. | T | M | UC-01 |
| NAV-43 | **Tiles on Home** — A tile shall link to at most 6 pages of its area, only those the person may open. | T | M | UC-01 |
| NAV-44 | **Search on Home** — The search on Home shall show only the tiles, pages and tabs that contain every typed word. | T | S | UC-01 |
| NAV-45 | **My page usage** — The app shall count a person's page opens only when they switch it on, and only on their computer. | T | C | UC-01 |
| NAV-46 | **Classic or tile view** — The app shall let each person choose whether it opens on Home or on My dashboard. | T | S | UC-01 |
| NAV-47 | **Person picker** — The header shall let a person choose whose work to show on Time Writing, My Tasks [Board] and Sprint check. | T | S | UC-01 |
| NAV-48 | **Profile menu** — The profile menu shall hold the person's name, settings, view choice, View as, search, tour and help. | T | S | UC-01 |
| NAV-49 | **Footer** — The footer shall show the version, the update and download buttons, and never cover the content. | T | S | UC-01 |
| NAV-50 | **Page margins** — Pages shall use the full width, with margins from 0 to 64 px that each person can change. | T | S | UC-01 |
| NAV-51 | **Business time** — The app shall decide every month, Sprint, lock and "today" by UTC. | T | M | UC-01, UC-04, UC-08 |
| NAV-52 | **Release Details** — The menu shall list BRITE and then all release streams from A to Z under Release Details. | T | S | UC-01 |
| NAV-53 | **Backlog Health in Data Insights** — The menu shall list Backlog Health in Data Insights, unless the Tool Owner moved it. | T | S | UC-01, UC-21 |
| NAV-54 | **No QE Mapping** — The app shall have no QE Mapping page, and ignore old pins and links to it. | T | M | UC-01, UC-21 |
| NAV-55 | **Resource Mapping on Home** — Home shall show a tile for the page Resource Mapping when the person may open it. | T | S | UC-21 |
| NAV-56 | **No Testing group** — The app shall have no Testing group, and move the pages of an old one to On-Demand. | T | M | UC-01 |
| NAV-57 | **People in the pickers** — The person pickers shall leave out people who are not part of the team. | T | S | UC-01 |
| NAV-58 | **Backlog under Home** — The menu shall show the Time Writing backlog directly under Home, and My dashboard first in My Work. | T | S | UC-01 |
| NAV-59 | **Between Sprints** — Between two Sprints, the app shall use the last Sprint that ended at most 30 days ago, and say so. | T | M | UC-06, UC-07, UC-28 |
| NAV-60 | **Quick links on Home** — Home shall show a button for each added page that is set to have one. | T | S | UC-21 |
| NAV-61 | **＋ Add page… on Home** — Home shall offer ＋ Add page… to a person who may add a page. | T | S | UC-21 |
| NAV-62 | **A page's button on Home adds a row** — The button of a table page on Home shall open an empty new row. | T | S | UC-21 |
| NAV-65 | **No Baselines** — The app shall have no Baselines page, and ignore old pins and links to it. | T | M | UC-01, UC-21 |
| NAV-100 | **No Snapshots** — The app shall have no Snapshots page, and leave the snapshot files in Git unchanged. | T | M | UC-01, UC-22 |
| NAV-101 | **No SharePoint** — The app shall have no SharePoint sign-in, link or KPI tracker page. | T | M | UC-01 |
| NAV-102 | **Get started can be switched off for everyone** — A person with the right shall be able to switch off the automatic Get started for everyone. | T | S | UC-01 |
| NAV-103 | **The Azure DevOps PAT can be entered at any time** — Get started shall take the organization and the PAT before the connection is known. | T | M | UC-01 |
| NAV-105 | **Every tab found by name** — The search shall find every tab and document that the person may open. | T | S | UC-01, UC-35 |
| NAV-106 | **Lead cards on Home** — Home shall show at most 7 cards with the most important pages of the person's roles. | T | M | UC-01 |
| NAV-107 | **Live figures on the cards** — A card shall show the figure of its page, or a description when no data is loaded. | T | S | UC-01 |
| NAV-108 | **Your pinned pages on Home** — The pages that a person pinned shall take the cards after the first one. | T | S | UC-01 |
| NAV-109 | **Home cards per role** — The app shall let a person with the right choose at most 7 Home cards for each role. | T | M | UC-01 |
| NAV-110 | **Pins per role** — The app shall let a person with the right choose at most 20 pinned pages for each role. | T | M | UC-26 |
| NAV-111 | **PI Review on Home when it is near** — Home shall show the PI Review cards only when the review is near, unless the person pinned the page. | T | S | UC-01 |
| NAV-112 | **Customize Home** — The app shall let each person choose their own 1 to 7 Home cards, and go back to those of their role. | T | M | UC-01 |
| NAV-113 | **Search the app** — Every page shall have a search that finds pages, tabs, documents and settings that the person may open. | T | M | UC-01, UC-35 |
| NAV-114 | **Search a work item** — The search shall find at most 8 work items by number or title, only those the person may see. | T | M | UC-01 |
| NAV-115 | **Troubleshooting** — The app shall list common problems with their solutions, and show at most 5 matching ones in the search. | T | M | UC-59 |
| NAV-116 | **Active people only** — Every list a person is picked from shall offer active people only; a person already chosen shall stay in the list. | T | M | UC-01 |
| NAV-117 | **Documentation group** — The menu shall have a group Documentation with the pages Role Guides and Tool Documentation, which keeps the saved settings of the group it replaces. | T | M | UC-01, UC-20 |
| NAV-63 | **Tool Validations sources under Release Details** — The menu shall list a source of Tool Validations directly after Tool Validations. | T | S | UC-08 |
| OV-11 | **Tabs over a period** — The tabs of Team Capacity, except Team members, shall count the one period and the filters of the page. | T | S | UC-01 |
| OV-12 | **Rebalancing** — Rebalancing shall move overload only to free hours of the same role in the same current or future month. | T | S | UC-01 |
| OV-14 | **One utilization model** — Team Capacity shall mark utilization above the overloaded threshold red and below the available threshold blue. | T | S | UC-01 |
| OV-15 | **Year, Quarter and Month** — Team Capacity shall let a person choose several years, quarters or months. | T | S | UC-09 |
| OV-16 | **One period hierarchy** — Quarters shall belong to the chosen years and months to the chosen quarters; with no year chosen, the current year counts. | T | S | UC-09 |

### 5.2 Azure DevOps connections and views (CON) — UC-02

*Why: The data comes from several Azure DevOps projects, servers and queries. Only some of them are pages; the others serve as background data.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| CON-01 | **Connections in My settings** — The app shall show the Azure DevOps connections in My settings → Connections. | D | M | UC-02 |
| CON-02 | **Connection form** — The app shall require a name, server and project for a connection, and a PAT while none is saved for its server. | D | M | UC-02 |
| CON-03 | **Show in menu by role** — The form shall set Show in menu to on for Time Writing and backlog views and to off for every other role, when the role changes. | T | M | UC-02 |
| CON-04 | **Name required** — The app shall refuse a connection without a name. | T | M | UC-02 |
| CON-05 | **Team or query required** — The app shall refuse a Time Writing connection or a backlog view that has no team and no query. | T | M | UC-02 |
| CON-06 | **API version** — The app shall refuse an API version that is not written like 7.1, 6.0 or 7.1-preview.4. | T | S | UC-02 |
| CON-07 | **PAT required** — The app shall refuse a new connection without a PAT, and keep the saved PAT when the field stays empty in an edit. | T | M | UC-02 |
| CON-08 | **https only** — The app shall accept only https addresses without a user name or password. | T | M | UC-02 |
| CON-09 | **Save and refresh data** — The app shall fetch the data of a connection at once after "Save and refresh data". | D | M | UC-02, UC-03 |
| CON-10 | **Time Writing in the menu** — The app shall list the Time Writing view in the menu unless its connection has Show in menu off. | T | M | UC-02 |
| CON-11 | **Name of the Time Writing view** — The app shall name the Time Writing view by the View name of its connection, or "QMS-0025" when there is none. | T | M | UC-02 |
| CON-12 | **Views in the menu** — The app shall list every other connection with Show in menu on as a read-only view. | T | M | UC-02 |
| CON-13 | **Menu state in the table** — The connection table shall show for each connection its name in the menu, or that it is hidden. | D | S | UC-02 |
| CON-14 | **Actions of a connection** — The connection table shall offer Fetch, Test, Edit, Clone and Remove for each connection. | D | M | UC-02 |
| CON-15 | **Remove a connection** — The app shall ask before it removes a connection, and say that the PAT is not revoked in Azure DevOps. | D | M | UC-02 |
| CON-16 | **Test a connection** — The app shall test a connection with one read-only query that returns no items. | T | S | UC-02 |
| CON-17 | **Connection presets** — The app shall offer each connection preset until it is set up or dismissed in this browser. | D | C | UC-02 |
| CON-18 | **Where PATs are kept** — The app shall keep connections and PATs only in the local storage of the browser or desktop app. | I, T | M | UC-02 |
| CON-19 | **On-premises mark** — The app shall mark each on-premises connection as "On-prem". | D | C | UC-02 |
| CON-20 | **Clone** — The app shall open a copy of a connection as a new connection and leave the original unchanged. | T | S | UC-02 |
| CON-21 | **Windchill host** — The app shall save the Windchill host in this browser only, with https and without a password (hidden, CON-33). | T | S | UC-02 |
| CON-22 | **Test the Windchill host** — The desktop app shall test the Windchill host with one read-only request and report the result (hidden, CON-33). | T | S | UC-02 |
| CON-23 | **Views in Git** — The app shall save every Azure DevOps connection without its PAT to Git. | T | S | UC-02 |
| CON-24 | **Restore from Git** — The app shall add or update the connections from Git after confirmation, and leave the other connections unchanged. | T | S | UC-02 |
| CON-25 | **On-premises data to Git** — The app shall save each successful fetch of an on-premises stream connection to Git, without the PAT. | T | S | UC-08 |
| CON-26 | **On-premises data from Git** — The web app shall load on-premises data from Git at start, and replace the data it holds only with a newer fetch. | T | S | UC-08 |
| CON-27 | **Windchill views** — The app shall let a person define a Windchill search with filter rows, without query syntax (hidden, CON-33). | T | S | UC-08 |
| CON-28 | **Fetch from Windchill** — The desktop app shall read a Windchill view read only, up to 20,000 results (hidden, CON-33). | T | S | UC-08 |
| CON-29 | **Windchill sign-in** — The desktop app shall open the Windchill sign-in in a separate window and neither read nor store the password (hidden, CON-33). | T | S | UC-08 |
| CON-30 | **Import a Windchill result** — The app shall import a saved Windchill result list and refuse any other file (hidden, CON-33). | T | S | UC-08 |
| CON-31 | **Windchill in the browser** — The web app shall read Windchill with the browser's own sign-in, up to 20,000 results (hidden, CON-33). | T | S | UC-08 |
| CON-32 | **Windchill tab** — The web app shall accept results only from the Windchill tab it opened, with a one-time code (hidden, CON-33). | T | S | UC-08 |
| CON-33 | **Views and exports in the menu** — The app shall list streams and their Windchill exports under Release Details, and all other views under Other views. | T | S | UC-08 |
| CON-34 | **Load from Git** — When a fetch fails, the app shall show the data saved in Git, with the reason and the fetch time. | T | S | UC-02 |
| CON-35 | **Read-only GitHub token** — The app shall check whether the GitHub token can write, and show the planning data read only when it cannot. | T | S | UC-02 |
| CON-36 | **Exports from Git** — The app shall load the imported Windchill exports from Git at start and on request. | T | S | UC-08 |
| CON-37 | **Move by state and person** — Bulk actions shall move only items in the chosen states New and Active, for the chosen person. | T | S | UC-06 |
| CON-38 | **Region and roles on Pulse Check** — Pulse Check shall count only the people of the chosen region and roles, with that region's public holidays. | T | S | UC-09 |
| CON-39 | **Two Time Writing connections** — When more than one Time Writing connection exists, the app shall name the active one and offer to remove the others. | T | S | UC-02 |
| CON-40 | **Backlog Health** — The app shall list the open items in ended Sprints, the Features without a DoD and the open unassigned items of the Time Writing backlog. | T | S | UC-21 |
| CON-41 | **Who the viewer is** — The app shall identify the viewer by their work email, and apply the default role when there is none. | T | M | UC-22 |
| CON-42 | **Roles in Git** — The app shall keep in Git, for each of 6 roles, which menu areas it sees and which actions it may do. | T | M | UC-22 |
| CON-43 | **Only allowed pages and actions** — The app shall show only the menu areas of the viewer's roles and refuse each action that no role allows. | T | M | UC-22 |
| CON-44 | **Edit the roles** — The app shall let only a person who may manage access change the roles, and never remove their own right to do so. | T | M | UC-22 |
| CON-45 | **One tab at a time** — My settings and Admin shall show one tab at a time and open the last tab again. | D | S | UC-02 |
| CON-46 | **Use as Time Writing** — The app shall let a person make a backlog view the only Time Writing connection after confirmation. | T | M | UC-02 |
| CON-47 | **Connections removed in Git** — At start, the app shall remove a connection that was removed from the shared setup and not changed on this computer. | T | M | UC-02 |
| CON-48 | **Backlog Health columns and people** — Each Backlog Health list shall show the ID, type, title, paths, state and dates of an item and have a person filter. | T | M | UC-21 |
| CON-49 | **Choose and sort columns** — Each Backlog Health list shall let the viewer choose, order and sort its columns, and export the list as shown. | T | S | UC-21 |
| CON-50 | **Every new item is assigned** — The app shall refuse to create a work item without the email of an assignee. | T | M | UC-06, UC-07 |
| CON-51 | **Create for other people** — The app shall let only a person with the right assign a new work item to someone else. | T | M | UC-22 |
| CON-52 | **Feature setup per Epic** — The app shall keep, per Epic, optional User Stories and the default hours of month Tasks in Git. | T | M | UC-14 |
| CON-53 | **Create a Feature from its setup** — When a Feature is created, the app shall offer the User Stories and month Task hours of its Epic's setup. | T | M | UC-07 |
| CON-54 | **State checks** — Bulk actions shall list each Feature or User Story whose state does not match its children, and offer a fix. | T | M | UC-06 |
| CON-55 | **Load everything from Git** — The app shall load each kind of shared data from Git on its own and report each result. | T | M | UC-12 |
| CON-56 | **Assignee of Create Feature** — The app shall suggest the person who creates the Feature as its assignee. | T | M | UC-08 |
| CON-58 | **Own and shared Feature setup** — The app shall use a person's own Feature setup before the shared one. | T | S | UC-07 |
| CON-60 | **A missing work email is named where it matters** — The app shall say on the Time Writing row that the work email is missing. | T | M | UC-02 |
| CON-63 | **Feature DoD required** — The app shall refuse to save a Feature setup whose own Feature DoD is empty. | T | M | UC-07 |
| CON-64 | **Remove a setup** — The app shall let a person remove their own Feature setup, or reset the shared one to the defaults, after confirmation. | T | S | UC-07 |
| CON-65 | **Links to items** — The app shall link each item number in Bulk actions to the item in Azure DevOps. | T | S | UC-06 |
| CON-68 | **A PAT stays with its server** — The app shall never send or move a PAT to another server. | T | M | UC-01 |
| CON-69 | **Safe CSV export** — The app shall write each CSV value so that a spreadsheet does not run it as a formula. | T | M | UC-08 |
| CON-70 | **Bad data does not blank the app** — When a page cannot be shown, the app shall show an error page with Reload, and refuse a file entry above 100 MB unpacked. | T | M | UC-01, UC-08 |
| CON-71 | **Unique releases of an export** — The app shall list each release of a Windchill export once, with its number of documents and its latest date. | T | M | UC-08, UC-09 |
| CON-72 | **Releases from Location** — The app shall read releases from the Location column when there is one, else from the document names. | T | M | UC-08, UC-12 |
| CON-73 | **Releases of a month** — A Windchill export page shall list by default the releases with a document dated in the chosen month. | T | M | UC-08 |
| CON-74 | **Add a member by name** — The app shall offer the people of the backlog by name when a role is given, and save their email. | D | S | UC-12 |
| CON-76 | **The built-in DP query** — The built-in DP connection shall read the Release items without Removed items, newest DDT date first. | T | S | UC-02 |
| CON-77 | **Data of an old query** — The app shall not use on-premises data from Git that was fetched with another query. | T | M | UC-02 |
| CON-78 | **Pasted queries** — The app shall run a pasted flat, tree or direct-links query read only, and refuse more than 20,000 links. | T | M | UC-02 |
| CON-79 | **Stream mapping for everyone** — At start, the app shall replace a changed stream connection with the shared one from Git. | T | M | UC-01, UC-02 |
| CON-80 | **The work email is personal** — The app shall never write a work email to the shared connection setup. | T | M | UC-01, UC-17 |
| CON-81 | **Successor and predecessor** — The app shall show the successor and predecessor IDs of each item in a view, when any item has them. | T | S | UC-09 |
| CON-82 | **Your work email** — The app shall keep the work email per computer, apart from the connections and the shared setup. | T | M | UC-01, UC-17 |
| CON-83 | **ECP** — The app shall count each ECP project of a Windchill export as one release. | T | M | UC-09 |
| CON-84 | **BRITE** — The app shall show BRITE under Release Details as not set up yet, and count nothing for it. | D | C | UC-09 |
| CON-85 | **Import for a stream** — The app shall open the import with the stream's name when a person sets up a Windchill stream. | T | M | UC-09 |
| CON-87 | **Several ECP exports** — The app shall keep each ECP export as its own page and as its own line in Pulse Check and the Monthly pack. | T | M | UC-09 |
| CON-88 | **Back up and clean up** — The app shall save a backup of all connections to Git before it removes them, and remove nothing when the backup fails. | T | M | UC-09 |
| CON-89 | **View as** — The app shall let only an Admin see the app as another person or role. | T | S | UC-12 |
| CON-90 | **View as a person** — View as a person shall show the app with that person's roles, own pages and personal views. | T | S | UC-12 |
| CON-91 | **View as a role** — View as a role shall show the app with only that role's areas and actions. | T | S | UC-12 |
| CON-92 | **View as is read only** — While View as is on, the app shall refuse every write and show whose view it is. | T | S | UC-12 |
| CON-93 | **Who changes the stream mapping** — The app shall let only a Tool Owner change the stream mapping and decide who holds that right. | T | M | UC-22 |
| CON-94 | **Role rights as a permission matrix** — The app shall allow an action when at least one of the person's roles allows it, and refuse it otherwise. | T | M | UC-22 |
| CON-95 | **Feature setup in layers** — The app shall take each Feature setup field from the nearest layer that sets it: own, Epic, All Epics. | T | S | UC-02 |
| CON-97 | **Setup per Epic on one screen** — The app shall edit the whole Feature setup of an Epic on one screen and save it with one Save to Git. | T | M | UC-02, UC-34 |
| CON-98 | **Merge into the shared setup** — Saving the shared connections shall keep the connections in Git that this computer does not know. | T | M | UC-08 |
| CON-99 | **Removed connections** — The app shall list the connections removed in the last 30 versions of the shared setup, and restore one on request. | T | M | UC-08 |
| CON-100 | **A connection without a role** — The app shall treat a connection without a role as read only. | T | M | UC-12 |
| CON-101 | **Access fails closed** — Until the roles are loaded, the app shall refuse every write and say why. | T | M | UC-22 |
| CON-103 | **On-Demand rights** — The app shall have separate permissions to see On-Demand pages, to set them up and to edit their rows. | T | M | UC-22, UC-37 |
| CON-104 | **Several roles per person** — The app shall let a person hold several roles and give them the sum of the rights. | T | M | UC-22 |
| CON-105 | **Fields without the right** — A form shall disable each field that the person may not change and name the missing right. | T | S | UC-22 |
| CON-106 | **Manage pages and menu groups** — The app shall let only the Tool Owner manage pages and menu groups by default. | T | M | UC-22, UC-38 |
| CON-107 | **Build dashboards** — The app shall let only the Tool Owner build On-Demand dashboards by default. | T | M | UC-22, UC-38 |
| CON-109 | **Remove for everyone** — The app shall let a Tool Owner remove a shared view for all users after confirmation, with a backup in Git. | T | M | UC-08 |
| CON-110 | **Delete for everyone** — Delete for everyone shall also delete the view's data in Git and keep other computers from writing it back. | T | M | UC-08 |
| CON-111 | **Removals reach every computer** — At the next start, the app shall apply each removal once, and never remove a PAT or a person's own view. | T | M | UC-08 |
| CON-112 | **Restore a removed view** — The app shall list removed views with who removed them and when, and restore one for everyone on request. | T | M | UC-08 |
| CON-113 | **Who may post a PI review** — The app shall let the assignee of a Feature, or a person with the right, post its PI review. | T | M | UC-22, UC-40 |
| CON-114 | **Who sets up the review form** — The app shall let the Scrum Master and the Tool Owner change the review form by default. | T | M | UC-22, UC-40 |
| CON-115 | **Who manages built-in lists** — The app shall let the Tool Owner, Admin and Scrum Master manage built-in lists by default. | T | M | UC-22, UC-41 |
| CON-117 | **QE Mapping area removed** — The app shall read a roles file that still lists the removed area QE Mapping, and keep every other right. | T | M | UC-22 |
| CON-116 | **No deletion of a shared view from its page** — The app shall offer no delete action for a shared view on the view's own page. | T | S | UC-08 |
| CON-118 | **Delete a Windchill export from its page** — The app shall delete an export in Git first and then here, and delete nothing when Git fails. | T | S | UC-08 |
| CON-119 | **Other views are saved per person** — The app shall save each person's Other views in a file of their own, apart from the stream mapping. | T | M | UC-02, UC-08 |
| CON-120 | **Only the creator sees an Other view** — The app shall load and show only the person's own Other views. | T | M | UC-02, UC-08, UC-12 |
| CON-121 | **Migration to an unassigned list** — The app shall move Other views out of the shared file to an unassigned list without losing one. | T | M | UC-02, UC-12 |
| CON-122 | **Assign an unassigned Other view** — The app shall let a person with the right assign an unassigned view to one person after confirmation. | T | M | UC-02, UC-14 |
| CON-123 | **Unassigned views are for admins** — The app shall show the unassigned views only to a person who may assign them. | T | M | UC-02, UC-22 |
| CON-124 | **Remove one of my Other views** — The app shall remove a person's own view on all their computers after confirmation, with a backup in Git. | T | M | UC-02, UC-08 |
| CON-130 | **A Deny counts for the Tool Owner** — The app shall decide who is a Tool Owner by the effective rights, so that a Deny counts. | T | M | UC-22 |
| CON-131 | **One rule on every save of the roles** — The app shall refuse to save roles that leave no Tool Owner or take away the saver's own right to manage access. | T | M | UC-22 |
| CON-132 | **No lost update of the roles** — The app shall not write roles over a version that someone else saved after the change was started. | T | M | UC-22 |
| CON-133 | **The stream mapping is guarded in Git storage too** — The app shall refuse to write the stream mapping to Git without the right to change it. | T | M | UC-02, UC-22 |
| CON-134 | **Access for emails not in Azure DevOps** — The app shall list each email with a role that is not a known person, and let an access manager add or remove it. | T | M | UC-22 |
| CON-135 | **Bulk edit starts with nothing chosen** — A bulk edit of people shall start empty, with Save disabled until a value is chosen. | T | M | UC-14, UC-22 |
| CON-140 | **Naming patterns in linear time** — The app shall match release naming patterns in linear time, and refuse a pattern above 20 asterisks or 200 characters. | T | M | UC-26 |
| CON-141 | **A PAT typed for a restore is for one server** — The app shall use a PAT typed for a restore only for the server chosen with it. | T | M | UC-02 |
| CON-142 | **Another server needs its own PAT** — The app shall ask for a new PAT when an edited or cloned connection moves to a server without one. | T | M | UC-02 |
| CON-143 | **Stream mapping results in Background jobs** — The app shall list each save of the stream mapping in Background jobs, with its result. | T | M | UC-08 |
| CON-144 | **Fix Time Writing titles** — The app shall preview Time Writing titles that do not match their Feature and rename only the ticked ones. | T | S | UC-21 |
| CON-150 | **The Scrum Master sees Team insights** — The app shall show Team insights to the Scrum Master by default. | T | M | UC-22, UC-40 |
| CON-151 | **Also save a copy to Git** — Conduct shall save a copy of the downloaded HTML file to Git only when the box is ticked (ticked by default). | T | M | UC-40 |
| CON-152 | **Time Writing items on Backlog Health** — Backlog Health shall list Time Writing items marked as not counted, and leave them out of its counts. | T | M | UC-21 |
| CON-153 | **Leaving a stream asks first** — The app shall ask before an edit takes a connection out of its stream or changes its role, and name the consequence. | T | M | UC-02, UC-39 |
| CON-154 | **Every connection of a stream** — The stream mapping shall show each connection of a stream with the role it has there. | T | M | UC-02, UC-08 |
| CON-155 | **Shared or own** — Other views shall mark each view as shared with everyone or as the person's own. | T | M | UC-02, UC-22 |
| CON-156 | **In use per connection** — The stream mapping shall show for each connection whether a stream reads it, and why not. | T | S | UC-02 |
| CON-157 | **Clean up duplicates** — The app shall offer to remove connections that no stream reads, with none ticked at the start. | T | S | UC-02 |
| CON-158 | **Backup before the clean-up** — The clean-up shall show the query of each connection and offer a backup file before removal. | T | S | UC-02 |
| CON-159 | **Baselines area removed** — The app shall read a roles file that still lists the removed area Baselines, and keep every other right. | T | M | UC-22 |
| CON-160 | **Connection presets from Git** — The app shall read the team's connection presets from Git storage at start, without PATs, tokens or passwords. | T | M | UC-02 |
| CON-161 | **No internal server names** — The code, tests and documents shall name no internal server or organization. | I | M | UC-02 |
| CON-162 | **Save the connection presets** — The app shall let a Tool Owner save the stream connections as presets in Git, without PATs, tokens or passwords. | T | M | UC-02 |
| CON-163 | **The divider of Setup per Epic** — The app shall let a person set the width of the Epic list between 200 and 600 pixels, by mouse and by keyboard. | T | S | UC-02 |
| CON-257 | **Edit a server** — The app shall put a changed server address on every connection of that server, and never send the old token to the new address. | T | S | UC-02 |
| CON-258 | **The shared list of connections** — The app shall show one row for each place that needs a token: the Git storage and each shared Azure DevOps server. | T | M | UC-01, UC-02 |
| CON-259 | **The work email comes from the token** — The app shall read the work email from the token of the Time Writing server, and not save a token that Azure DevOps refuses. | T | M | UC-01, UC-02 |
| CON-260 | **One place for connections and tokens** — The app shall show all connections and their tokens in one table, My settings → Connections. | T | M | UC-01, UC-02 |
| CON-261 | **The address and Mandatory or Optional** — The app shall let a person with the right set the address of a server and whether Get started requires it. | T | M | UC-01, UC-02 |
| CON-262 | **Data of your own views** — The app shall keep the on-premises data of a person's own view in that person's folder in Git. | T | M | UC-08 |
| CON-263 | **Move out of the shared folder** — The app shall move the data of a person's own view to their folder, and delete the shared copy only after the new one is written. | T | M | UC-08 |
| CON-264 | **The Product Owner sees Team insights** — The app shall show Team insights to the Product Owner by default. | T | M | UC-22, UC-26 |
| CON-265 | **No shared settings change in View as** — While View as is on, the app shall refuse each change of the shared settings. | T | M | UC-12, UC-22 |
| CON-266 | **Only the Tool Owner removes all connections** — The app shall check the right to change the stream mapping before it removes all connections. | T | M | UC-09, UC-22 |
| CON-267 | **A Windchill export needs the right** — The app shall let only a person with the import right import, change or delete a Windchill export. | T | M | UC-08, UC-22 |
| CON-268 | **The desktop app asks before a new Windchill host** — The desktop app shall send nothing to a new Windchill host before the person allows it. | T | M | UC-17 |
| CON-269 | **The shared setup files are guarded in Git storage too** — The app shall refuse to write a shared setup file to Git without the right of its page. | T | M | UC-22 |
| CON-270 | **A recorded change names the person** — The app shall record the work email of the signed-in person with every change of the planning data. | T | M | UC-12, UC-22 |
| CON-271 | **Rows belong to where they were fetched from** — The app shall not use the saved rows of a connection after its organization, project or query changed. | T | M | UC-08 |
| CON-272 | **Windchill exports in Admin** — The app shall show in Admin → Pages & reports → Reminders, for each Windchill export, whether this month's file is uploaded, the last upload, the newest document, the reminder, its audience and the guide. | T | M | UC-08 |
| CON-273 | **Check of the monthly upload** — The app shall count a Windchill export as uploaded only when its file was uploaded in the current month (UTC), due until the last day (default the 7th) and overdue after it. | T | M | UC-08 |
| CON-274 | **Monthly Windchill reminder** — The app shall show, until the file is uploaded, one pop-up at each start and a notice on every page to the people who may import Windchill exports, or to those of them chosen in Admin. | T | M | UC-08 |
| CON-275 | **How to export** — The app shall show for each Windchill export its guide: the filters to set, up to 20 steps with pictures, and the upload. | T | M | UC-08 |
| CON-276 | **Pictures of the guide** — The app shall let a person who may import Windchill exports add pictures from their computer or the clipboard, and save each as a new JPEG picture of at most 2,560 pixels wide in the Git data repository. | T | M | UC-08 |
| CON-277 | **Old export file** — The app shall ask before an upload when the newest document of the file is dated before last month. | T | M | UC-08 |
| CON-278 | **Large pictures in a guide** — The app shall show a guide in a full-size pop-up and, on a click, a picture twice as wide. | T | S | UC-08, UC-57 |
| CON-279 | **Add a file to an export** — The app shall, when chosen, add a Windchill file to the rows of an export: a row with the same Number and revision is replaced, every other row stays. | T | M | UC-08 |
| CON-108 | **Upload the latest export** — The app shall replace, when chosen, the data of a Windchill export with a newer file and keep its page, name and setup. | T | S | UC-08 |
| CON-102 | **Buttons without the right are disabled** — The app shall disable each button that starts an Azure DevOps change when the person lacks the right, and show why. | T | M | UC-22 |

### 5.3 Fetching and saving Azure DevOps data (FET) — UC-03

*Why: A fetch saves by itself, so nobody loses data by forgetting to save.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| FET-01 | **Fetch without a query** — Without a query, the app shall read all work items in the team's areas and their parents. | T | M | UC-03 |
| FET-02 | **Fetch with a query** — With a query, the app shall read its results and their parents. | T | M | UC-03 |
| FET-03 | **All or nothing** — The app shall read work items 200 at a time and import nothing when one read fails. | T | M | UC-03 |
| FET-04 | **Replace the saved data** — A fetch with items shall replace the saved items and write an audit entry. | T | M | UC-03 |
| FET-05 | **Empty result** — The app shall keep the saved data when a fetch returns nothing, and hold the result as a preview. | T | M | UC-03 |
| FET-06 | **Save the preview** — The app shall save a preview only when the connection is still the same. | T | M | UC-03 |
| FET-07 | **Data per connection** — The app shall save the items of each connection apart, with the time of the fetch. | T | M | UC-03, UC-08 |
| FET-08 | **Release source** — The app shall save the items of the release source with the time of the fetch. | T | M | UC-03, UC-08 |
| FET-09 | **Fetch all** — Fetch all shall read every connection, one after another. | D | M | UC-03 |
| FET-10 | **Refresh button** — The button ↻ shall fetch all connections, and be off while a fetch runs. | D | M | UC-01, UC-03 |
| FET-11 | **One fetch at a time** — The app shall refuse a second Time Writing fetch while one runs. | T | S | UC-03 |
| FET-12 | **Data status** — The header shall show the state and the age of the data. | D | M | UC-01 |
| FET-13 | **Preview notice** — The app shall offer to save or discard a preview. | D | M | UC-03 |
| FET-14 | **No data** — The app shall offer to fetch data or load the sample when it has no data. | D | S | UC-03, UC-18 |
| FET-15 | **Failed fetch** — The app shall keep the saved data when a fetch fails, and show the reason. | T | M | UC-03 |
| FET-16 | **Data of another team** — The app shall hide saved items that do not belong to the current team. | T | S | UC-03 |
| FET-17 | **Read only** — A fetch shall not write to Azure DevOps. | I, T | M | UC-03 |
| FET-18 | **Fields of a query** — The app shall keep the values of the fields that a query selects, with names and no emails. | T | M | UC-08 |
| FET-19 | **Names of the fields** — The app shall show the field names of Azure DevOps, else a readable form of the technical name. | T | S | UC-08 |
| FET-20 | **Fetch at start** — The app shall fetch the cloud connections that have a PAT at each start. | T | M | UC-03 |
| FET-21 | **Start-up fetch in the background** — The fetch at start shall wait at most 10 seconds for the shared setup, and run as a background job. | T | M | UC-03 |
| FET-22 | **Fetch Time Writing** — The header shall offer a fetch of Time Writing only. | T | M | UC-02 |
| FET-23 | **Finished items** — An item shall count as finished in the states Closed, Resolved, Completed and Done. | T | M | UC-02, UC-05 |
| FET-24 | **Closed date** — The app shall find the closed date of a finished item without one from its state change or history. | T | M | UC-02, UC-05 |
| FET-25 | **Results of a fetch** — The result of each fetch shall appear in Background jobs. | T | S | UC-03 |
| FET-26 | **Name the connections not fetched** — The result of a fetch shall name each connection that was not fetched. | T | S | UC-03 |
| FET-27 | **Failed is Failed** — Admin shall show a connection as Failed when its last fetch failed. | T | S | UC-03 |
| FET-29 | **On-premises streams at start** — At start, the app shall fetch on-premises streams whose data is more than one hour old. | T | S | UC-03 |
| FET-30 | **Start on the Time Writing connection** — The app shall start with the connection of Time Writing and never with the PAT of another one. | T | M | UC-01 |

### 5.4 Time Writing naming rules (TWN) — UC-04, UC-05

*Why: People name their User Stories freely, so the Month Task is what the app recognises.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| TWN-01 | The app shall treat a Task as a Month Task for month M when its title starts with M, given as a full or 3-letter English month name (case-insensitive, optional ".") followed by a 4-digit year, with any of the separators space `,` `.` `_` `/` `-` or none. | T | M | UC-04 |
| TWN-02 | The app shall treat a Task as a Month Task for month M when its title starts with `YYYY-MM`, `YYYY/MM` or `YYYY.MM` (month 1–12, optional leading zero) not followed by a digit. | T | M | UC-04 |
| TWN-03 | The app shall treat a Task as a Month Task for month M when its title ends with M in the forms of TWN-01 or TWN-02. Trailing spaces, `.`, `)` or `]` are allowed. A letter shall not come directly before the month name. | T | M | UC-04 |
| TWN-04 | When a title both starts and ends with a month, the leading month shall be used. | T | M | UC-04 |
| TWN-05 | The app shall not treat a month that appears only in the middle of a title as the Task's month. | T | M | UC-04 |
| TWN-06 | The app shall not treat a word that merely begins with a month name (e.g. "Octopus 2026", "Mayday 2026") as a month. | T | M | UC-04 |
| TWN-07 | The app shall take a Month Task's Feature and Epic from its parent chain, whatever the parent story is called. | T | M | UC-04 |
| TWN-08 | The app shall identify Time Writing stories per the definition in §1.4. | T | M | UC-05 |
| TWN-09 | **Where a new month Task goes** — A new month Task shall reuse the person's Task or the Feature's Time Writing story; when several fit, nothing shall be created. | T | M | UC-06 |

### 5.5 Monthly Time Writing (MON) — UC-04, UC-05

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| MON-06 | Planning for month M shall be locked when locked early in Settings → Period control (MON-23), or after its plan lock date (M's own, else default lock day of M, 5th unless changed, MON-21), which ends at midnight UTC (NAV-51). | T | M | UC-04 |
| MON-07 | Actuals for month M shall be locked when locked early, or after M's actuals lock date (M's own, else default day of M+1, 4th unless changed, MON-21), ending at midnight UTC (NAV-51). Both dates belong to M's entry. | T | M | UC-04 |
| MON-14 | Saving shall write only Original Estimate and/or Completed Work (and Tags when MON-15 applies) to each changed Task, then read back and verify. A change to a locked field is refused by the writer at write time (MON-25). | T | M | UC-04 |
| MON-15 | When planning is locked and a Task with no Original Estimate first receives Completed Work, the save shall add the tag `ad-hoc` to that Task. | T | M | UC-04 |
| MON-20 | **Ad-hoc tag on a late Task** — A month Task created after the planning lock shall be tagged `ad-hoc`. | T | M | UC-04 |
| MON-21 | **Default lock days** — Admin → Capacity & time → Month locks shall set the last day for the plan (default 5) and for the actuals (default 4 of the next month). | T | M | UC-04, UC-14 |
| CAP-154 | **Calendars in Admin** — Admin shall hold the page Holiday and Leave Calendar with both calendars, by default for every role. | T, I | M | UC-04, UC-14 |
| MON-22 | **Locks follow the clock** — Every page shall check the locks against the current time at least every minute. | T | M | UC-04 |
| MON-23 | **Period control** — Period control shall show whether plan and actuals are open, and let holders of the right change the last day or lock early with a reason. | T | M | UC-14 |
| MON-24 | **Where the locks are kept** — The lock days, dates and reasons shall be kept in Git with the shared settings. | T | M | UC-14 |
| MON-25 | **Month locks enforced where hours are written** — Every write of planned or actual hours shall be refused when its month is locked, whatever page it comes from. | T | M | UC-04 |
| MON-26 | **An ad-hoc Task may get an Original Estimate at creation** — An ad-hoc Task shall take planned hours when it is created, and not afterwards. | T | M | UC-04, UC-07, UC-28, UC-32 |

### 5.6 My Tasks [Board] (ATM) — UC-06

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| ATM-01 | **Whose work** — My Tasks shall show the work of one person, the signed-in person by default. | D | M | UC-06 |
| ATM-02 | **Person not known** — My Tasks shall ask who the person is when this is not known. | D | M | UC-06 |
| ATM-03 | **What is mine** — An item shall belong to a person when its assignee has the same email, else the same name. | T | M | UC-06 |
| ATM-04 | **Pending items** — My Tasks shall list the person's open items by ID, without Epics and leave. | T | M | UC-06 |
| ATM-05 | **Filter by type** — The app shall filter the list by type, with Feature chosen first. | D | S | UC-06 |
| ATM-06 | **Close and activate** — The app shall let a person close an item or set it to Active, after a confirmation. | T | M | UC-06 |
| ATM-07 | **Current Sprint** — Sprint check shall offer the PI and Sprint of today, else the last one that ended. | T | M | UC-06 |
| ATM-08 | **Move stories to the current Sprint** — Sprint check shall offer to move only the person's open User Stories of ended Sprints to the current Sprint. | T | M | UC-06 |
| ATM-09 | **Result of the move** — The move shall change only the Sprint, and report how many items moved and failed. | T | M | UC-06 |
| ATM-13 | **No writes** — The app shall switch off each write with sample data or without a PAT, and say why. | T | M | UC-06, UC-18 |
| ATM-14 | **Latest results** — The page shall show the last 8 results. | D | C | UC-06 |
| ATM-15 | **Search** — One search shall find items of every type by any word. | T | S | UC-06 |
| ATM-16 | **Help behind ⓘ** — The app shall show explanations behind ⓘ, not as text on the page. | D | C | UC-01 |
| ATM-17 | **Items below a Feature** — The app shall show the items below a Feature, one level at a time, whoever they belong to. | D | S | UC-06 |
| ATM-19 | **Create from My Tasks** — My Tasks shall offer New Feature and Complete children. | D | S | UC-06 |
| ATM-22 | **Shared activities** — The app shall suggest a month Task also for a Feature of someone else that names the person. | T | M | UC-04 |
| ATM-23 | **Missing month Tasks** — The app shall suggest a month Task for each open Feature on which the person has work. | T | M | UC-04, UC-06 |
| ATM-24 | **Leave and training** — Time Writing shall list the person's leave and training Features apart, and tick none of them. | T | M | UC-04 |
| ATM-25 | **Own Time Writing story** — A month Task shall go under the person's own User Story, never under someone else's. | T | M | UC-04 |
| ATM-26 | **One row per leave story** — The app shall show one row for each of the person's open leave stories. | T | M | UC-04 |
| ATM-27 | **Missing leave types** — The app shall offer to create the User Story and Task for each missing type of leave. | T | M | UC-04 |
| ATM-28 | **When a Feature is Active** — A Feature shall become Active only when one of its User Stories is Active. | T | M | UC-06, UC-28 |
| ATM-29 | **State checks** — Sprint check shall list items whose state does not fit the items below, and offer the correction. | T | M | UC-06 |
| ATM-30 | **PI mismatch** — Sprint check shall flag an active Feature in an older PI than its active User Stories. | T | M | UC-06 |
| ATM-31 | **Time Writing stories apart** — My Tasks shall show Time Writing User Stories under a type of their own. | T | S | UC-06 |
| ATM-32 | **Month Tasks of a story** — A Time Writing User Story shall open to its month Tasks and stand out while open. | T | S | UC-06 |
| ATM-33 | **Time Writing is not counted** — Sprint check shall not count or move Time Writing items. | T | M | UC-06 |
| ATM-34 | **Training** — My Tasks shall list the person's training, but not their leave. | T | M | UC-06 |
| ATM-35 | **Stories without a Sprint** — Sprint check shall list User Stories without a Sprint apart, and tick none of them. | T | S | UC-06 |
| ATM-36 | **No overwrite of a newer change** — The app shall refuse a change to an item that someone else changed since it was read. | T | M | UC-06 |

### 5.7 Time Writing backlog view (BKL) — UC-07

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| BKL-01 | **Tree of work items** — The backlog shall show the work items as a tree of Epic, Feature, User Story and Task. | D | M | UC-07 |
| BKL-02 | **Removed items** — The backlog shall leave out items in the state Removed. | T | M | UC-07 |
| BKL-03 | **Columns** — The backlog shall remember the chosen columns in this browser. | T | S | UC-07 |
| BKL-04 | **Title of a Feature** — The title of a new Feature shall be 1 to 255 characters, typed or built from the fields of its Epic. | T | M | UC-07 |
| BKL-08 | **Current Sprint** — The app shall create work only in a PI and Sprint that is not over. | T | M | UC-07 |
| BKL-09 | **Creator email** — The app shall create no Feature without the work email of its creator. | T | M | UC-07 |
| BKL-10 | **Complete Feature children** — The app shall add only the missing children of a Feature that has no other User Story. | T | M | UC-07 |
| BKL-11 | **Check after creating** — The app shall read back each item it created and name it in the result. | T | M | UC-07 |
| BKL-12 | **Source details** — The board shall offer the source rows and dates on a tab of their own, up to 100 rows. | D | C | UC-07 |
| BKL-13 | **Acceptance criteria required** — The app shall create no Feature without its Acceptance Criteria (Feature DoD). | T | M | UC-07 |
| BKL-14 | **Time Writing items** — A new Feature shall get its Time Writing User Story, and a Task for each month with hours. | T | M | UC-07 |
| BKL-15 | **Review of Deliverables** — The app shall offer the optional User Story “Review of Deliverables” for a new Feature. | T | M | UC-07 |
| BKL-19 | **New User Story** — The app shall let a person add a User Story to a Feature from its row. | T | M | UC-07 |
| BKL-20 | **Edit an item** — The app shall let a person edit a work item from its row, but never its type, parent or area. | T | M | UC-07 |
| BKL-21 | **Start with my items** — The QMS-0025 board shall open on the person's own items. |  T | M | UC-03 |
| BKL-22 | **Add a Time Writing Task** — The app shall let a person add the month Task from the row of a Feature or User Story. | T | M | UC-04 |
| BKL-23 | **Choose the Epic** — The New Feature form shall open without a parent Epic and create nothing until one is chosen. | T | M | UC-07 |
| BKL-24 | **Release number** — The app shall write a release number in a title without a “v”. | T | M | UC-07 |
| BKL-25 | **Your own User Story** — The app shall let a person add one User Story of their own to a new Feature. | T | S | UC-07 |
| BKL-26 | **One New Feature form** — Every page shall use the same form and rules for a new Feature. | T | M | UC-07, UC-28 |
| BKL-27 | **One way to add a User Story** — Every page shall use the same rules for a new User Story. | T | M | UC-07, UC-28 |
| BKL-28 | **One month Task** — A person shall have at most one Time Writing Task for each month and Feature. | T | M | UC-04, UC-07, UC-28 |
| BKL-31 | **Start date** — The New Feature form shall accept a start date, and refuse a target date before it. | T | M | UC-07 |
| BKL-32 | **Tasks up to the target date** — The app shall offer a Time Writing Task for each month up to the target date. | T | M | UC-07 |
| BKL-33 | **No release classification** — The New Feature form shall ask for a release classification only when the setup of the Epic has that field. | T | M | UC-07 |
| BKL-34 | **Several months** — The app shall let a person add Time Writing Tasks for several months in one step. | T | M | UC-07 |
| BKL-35 | **Task for another person** — The app shall let a person with the right add the month Tasks for someone else, and confirm before it changes existing hours. | T | M | UC-07 |
| BKL-36 | **Renamed Feature** — The app shall rename the Time Writing items of a Feature when its name changes. | T | M | UC-07 |
| BKL-37 | **Months in the background** — The app shall add the month Tasks as a background job, one per Feature and person at a time. | T | S | UC-07 |
| BKL-38 | **Complete children per Epic** — The app shall let the team switch Complete children on or off for each Epic (default on). | T | M | UC-07 |
| BKL-39 | **Close with its items** — Before closing, the app shall list the open items below, and close only the ticked ones, children first. | T | M | UC-04, UC-06 |
| BKL-40 | **Edit without a PAT** — The Edit form shall keep the PAT field open while a person types in it. | T | M | UC-04 |
| BKL-42 | **Close Task** — The app shall let a person close their own month Tasks, after they confirm their hours. | T | M | UC-04, UC-06 |
| BKL-43 | **Later months** — Closing a Feature shall set the unused Tasks of later months to 0 hours and Removed. | T | M | UC-06 |
| BKL-44 | **Assigned to in Edit** — The Edit form shall change the assignee only when the person picks one. | T | M | UC-04 |
| BKL-45 | **One scroll bar** — The QMS-0025 board shall have one vertical scroll bar. | T | M | UC-07 |
| BKL-46 | **State and Assigned to filters** — The QMS-0025 board shall filter by state (default New and Active) and by assignee. | T | M | UC-07 |
| BKL-47 | **Column view for everyone** — The app shall let a person with the right save the columns of the board for everyone. | T | S | UC-07 |
| BKL-49 | **Own User Story folded** — The part Your own User Story shall be closed when the form opens. | T | S | UC-07 |
| BKL-50 | **Open and close rows** — My Tasks shall show + and − only on rows that have children. | T | S | UC-07 |
| BKL-51 | **One name for the criteria** — The app shall call this field Acceptance Criteria (Feature DoD) on every page. | T | S | UC-07 |
| BKL-52 | **Priority** — The New Feature form shall offer the priorities 1 to 4 (default 2). | T | S | UC-07 |
| BKL-53 | **One field for the criteria** — The app shall save the acceptance criteria of a new Feature in its description only. | T | S | UC-07 |
| BKL-54 | **Titles checked at load** — The app shall correct the titles of Time Writing items when Time Writing loads, for up to 10 Features. | T | S | UC-07 |
| BKL-55 | **Hours per User Story** — The app shall keep in Git for which Features the team records hours per User Story. | T | M | UC-07 |
| BKL-56 | **Task under a User Story** — On such a Feature, the app shall add the month Task under the chosen User Story. | T | M | UC-07 |
| BKL-57 | **Switch hours per User Story** — The app shall let a person with the right switch the hours per User Story on or off for a Feature. | T | M | UC-07 |
| BKL-58 | **Hours in the Close pop-up** — The Close pop-up shall let a person correct their hours, and save them before it closes a Task. | T | M | UC-07 |
| BKL-59 | **Confirm the hours** — The Close pop-up shall close a month Task only after the person confirms their hours. | T | M | UC-07 |
| BKL-60 | **Sprint of Time Writing items** — The app shall create Time Writing items in the current PI and Sprint. | T | M | UC-07, UC-28 |
| BKL-61 | **Move Time Writing items** — The app shall let a person move their open Time Writing items from the project root to the current Sprint. | T | S | UC-06, UC-07 |
| BKL-62 | **Hours per User Story for an Epic** — The app shall let a person with the right switch the hours per User Story on for a whole Epic. | T | M | UC-07 |
| BKL-63 | **One page** — The New Feature form shall show all its parts on one page after the Epic is chosen, and say what is missing. | T | M | UC-07 |
| BKL-64 | **Order of the fields** — The New Feature form shall start with the Epic, then its title fields and the title. | T | M | UC-07 |
| BKL-65 | **PAT in the form** — The New Feature form shall ask for a PAT only when none is saved or the Sprints cannot be read. | T | M | UC-07 |
| BKL-66 | **Hours per month** — The New Feature form shall list each month with its hours, and create a Task only for a month with hours. | T | M | UC-07, UC-04 |
| BKL-67 | **User Stories of the form** — The New Feature form shall list the User Stories of the Epic's setup as tick boxes. | T | S | UC-07 |

### 5.8 Read-only query views and Releases (QV) — UC-08

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| QV-01 | **Name and age of the data** — A view shall show its connection, its number of items and when it was fetched, and offer a refresh. | D | M | UC-08 |
| QV-02 | **Before the first fetch** — Before the first fetch, a view shall say that it has no data yet. | D | M | UC-08 |
| QV-03 | **Columns of the query** — A view shall show the fields of its query as columns, in the order of the query, and name each field it does not know. | T | M | UC-08 |
| QV-04 | **Column headings** — A view shall use the field names of Azure DevOps as headings. | T | S | UC-08 |
| QV-05 | **Sort** — A view shall start in the order of its query and sort by a column when the person clicks its heading. | T | M | UC-08 |
| QV-06 | **Counts by state, type and person** — A view shall count its rows by State, Type and person, and show the overdue items and those changed in the last 7 days. | T | M | UC-08 |
| QV-07 | **Filter by state and type** — A view shall filter its rows by the chosen states and types. | D | S | UC-08 |
| QV-08 | **Search** — A view shall show only the rows in which a shown column contains the searched text. | T | S | UC-08 |
| QV-09 | **Export** — A view shall export the filtered rows with the shown columns. | T | S | UC-08 |
| QV-10 | **Rows drawn** — A view shall draw at most 500 rows, or fewer when Design defaults says so, and say when more rows match. | D | C | UC-08 |
| QV-11 | **Views do not count** — The app shall leave the items of read-only views out of the capacity, time and task figures. | T | M | UC-08 |
| QV-12 | **A page per view** — The app shall show each read-only view on its own page. | D | M | UC-08 |
| QV-13 | **Releases list** — The app shall list each release once, by name and number, with its documents, Feature and hours. | T | M | UC-08 |
| QV-14 | **Source rows** — A Release page shall also show the source rows of its releases. |  D | M | UC-08 |
| QV-15 | **Name and release columns** — A view shall show the columns Name and Release when an item has a release in its paths. | T | S | UC-08 |
| QV-16 | **Items of a month** — A view shall show by default only the items approved, or else changed, in the chosen month. | T | M | UC-08 |
| QV-17 | **Data per connection** — The app shall keep the data of each connection apart. | T | M | UC-08 |
| QV-18 | **Dates** — The app shall show dates in the viewer's time zone and assign them to a month by the UTC date. | T | M | UC-08 |
| OV-10 | **Summary lines of Pulse Check** — Pulse Check shall start with one line per read-only view: its releases approved in the month and their count. | T | S | UC-01 |
| QV-19 | **Feature of a release** — The app shall link each release to the Features of the Time Writing board that track it. | T | M | UC-08 |
| QV-22 | **DP page** — The DP page shall show one row per release with its milestones, Feature and hours, and offer Create Features. | T | S | UC-08 |
| QV-23 | **Bare field names** — A view shall resolve a field name without its prefix when exactly one field has that name. | T | M | UC-08 |
| QV-24 | **DP counts** — DP shall count a release as Completed in the month of its done DDT date, and as Supported with any milestone done in the month. | T | M | UC-08 |
| QV-25 | **DP in Pulse Check** — Pulse Check shall count the Completed and Supported releases of DP, each release once. | T | M | UC-08, UC-09 |
| QV-26 | **DP milestone names** — The app shall name the DP milestones DT, SFV, PRD and RPE. | T | S | UC-08, UC-09 |
| QV-27 | **Text of HTML fields** — A view shall show HTML values as plain text. | T | M | UC-08 |
| QV-28 | **Notes behind ⓘ** — A view shall keep its notes behind ⓘ and show only errors and warnings on the page. | T | S | UC-08 |
| QV-29 | **Match with the board** — The app shall show for each DP release the best matching Feature and User Story with its score, at a threshold of 80 % by default. | T | M | UC-02, UC-08 |
| QV-30 | **Column order** — The app shall let a person change the order of the columns and remember it for each view. | T | S | UC-08 |
| QV-31 | **Create a Feature from a release** — The app shall open the New Feature form filled in from a release that has no Feature. | T | M | UC-02, UC-08 |
| QV-32 | **Supported releases on Pulse Check** — Pulse Check shall list each Supported release of DP once, with its milestones and dates. | T | M | UC-09 |
| QV-33 | **Supported summary** — Pulse Check shall show the number of Supported releases per stream and in total. | T | M | UC-08, UC-09 |
| QV-34 | **Tool Validations per tool** — The app shall count Tool Validations by tool, each tool once per month. | T | M | UC-08, UC-09 |
| QV-35 | **Tool Validations page** — The Tool Validations page shall show its table without the State, Type and People filters. | D | S | UC-08 |
| QV-36 | **IOCC counts** — IOCC shall count a release as Completed when its Release Notes or Verification Report is signed in the month, and as Supported when one of these or its Release Plan is. | T | M | UC-08, UC-09 |
| QV-37 | **IOCC groups** — The IOCC page shall group its rows by up to 3 levels. | T | S | UC-08 |
| QV-38 | **Column widths** — A wider column shall not make the other columns of its table narrower. | T | S | UC-08 |
| QV-39 | **Match of Windchill releases** — The app shall show the best matching Feature of each Windchill release and offer to create one. | T | M | UC-02, UC-08 |
| QV-41 | **CP releases** — The app shall read the CP releases from the release tree and assign each document to its nearest release. | T | M | UC-02, UC-08 |
| QV-42 | **QA/QE signature** — The app shall count a CP signature only with a name, a valid date and a QA or QE role. | T | M | UC-02, UC-08 |
| QV-43 | **CP counts** — CP shall count a release as Supported when a document is signed by QA or QE in the month, and as Completed when its main Release Notes is. | T | M | UC-02, UC-08, UC-09 |
| QV-44 | **CP release names** — The app shall take the CP release names from the Names connection, and show whether a name is certain. | T | M | UC-02, UC-08 |
| QV-45 | **CP page** — The CP page shall show the releases of the month with their signature evidence and data issues, and export the evidence. | T | M | UC-02, UC-08 |
| QV-46 | **Match on the other pages** — The IOCC, Content and Tool Validations tables shall show the best matching Feature and User Story of each release. | T | M | UC-02, UC-08 |
| QV-47 | **Releases and Source data** — A Release page shall show its releases and its source rows on two tabs, with the releases first. | T | M | UC-08 |
| QV-48 | **Actions of a Release page** — A Release page shall show the refresh as an icon button and its other actions in the ⋯ menu. | T | M | UC-08 |
| QV-49 | **PF release titles** — The app shall read the name and number of a CP release titled like "PF2.0 Name-Number" from its title. | T | M | UC-08 |
| QV-50 | **Periods of Pulse Check** — Pulse Check shall count the releases of a month, quarter, half-year, year, PI or date range, and compare them with the period before. | T | M | UC-26 |
| QV-51 | **Speed of Pulse Check** — Pulse Check shall calculate unchanged data only once, and read a release tree of 4,000 documents in less than 1 second. | T | M | UC-26 |
| QV-52 | **Content by title** — The app shall count each document title of Content as one release, unless a naming pattern names it. | T | S | UC-26 |
| QV-53 | **DP month and milestones** — The DP table shall show the month of the DDT date, and the date and status of each milestone. | T | S | UC-26 |
| QV-54 | **DP without a DDT date** — The app shall list a DP release without a DDT date in the months of its planned milestones, and not count it. | T | S | UC-26 |
| QV-55 | **Naming patterns** — The app shall name releases by shared patterns per stream, up to 10 patterns of 200 characters. | T | S | UC-26 |
| QV-56 | **DP Supported** — DP shall count as Supported only the releases listed for the month. | T | M | UC-26 |
| QV-57 | **Epics to match** — The app shall match the releases of a stream only with Features under the Epics chosen for it, or with the whole board when none is chosen. | T | S | UC-02 |
| QV-58 | **The same counts everywhere** — The Release pages, Pulse Check and the Monthly pack shall show the same Completed and Supported counts. | T | S | UC-02 |
| QV-59 | **Bulk Feature creation for IOCC and configurable bulk Epics** — The app shall create the Features of several releases at once, under the bulk Epic set for the stream. | T | S | UC-02 |
| QV-60 | **My naming patterns** — A person's own naming patterns shall change only the names on their own Release pages, never a shared figure. | T | S | UC-08 |
| QV-62 | **One layout of the Release pages** — Each Release page shall show, in this order, its period, at most 3 count tiles, and the tabs Releases and Source data. | T | S | UC-08 |
| QV-63 | **Results in Background jobs** — A Release page shall list the result of each action in Background jobs. | T | S | UC-08 |
| QV-64 | **Counts from data only** — The app shall count releases only from the data of a stream, never from entered or guessed numbers. | T | S | UC-08 |
| QV-65 | **Feature, planned and booked hours** — The release tables shall show the matching Feature with the planned and booked hours of its Tasks. | T | S | UC-08 |
| QV-66 | **Streams not counted** — Pulse Check shall let a person leave streams out of its totals, and mark those streams. | T | S | UC-26 |
| QV-67 | **Streams not counted for everyone** — The app shall let a person with the right save the streams not counted as the start value for everyone. | T | S | UC-26 |
| QV-70 | **Source of the data** — A Release page shall show the source and age of its data in its ⋯ menu. | T | S | UC-08 |
| QV-72 | **CP over all months** — The CP page shall also list the releases signed in any month, with the counts still for the chosen month. | T | S | UC-08 |
| QV-73 | **One row at the top** — A Release page shall show its period, refresh, ⋯ and ⚙ on one row. | T | S | UC-08 |
| QV-74 | **Columns from the board** — The release tables shall mark the columns that come from the Time Writing board with one tint and a hint. | T | S | UC-08 |
| QV-75 | **Counted releases** — Pulse Check shall list every release behind its counts, so that the rows of a stream equal its figure. | T | M | UC-26 |
| QV-76 | **Columns of Counted releases** — The Counted releases table shall show for each release its stream, kind, date, months and source, and offer export. | T | M | UC-26 |
| QV-77 | **Counted releases as a data source** — The app shall offer the counted releases as data for My dashboard and the PI Review charts. | T | M | UC-26 |
| QV-80 | **Period choice** — Pulse Check shall offer a date range of up to 3 years, and remember the chosen period for each person. | T | M | UC-26 |
| QV-81 | **Count by date range** — A date range shall count each release once, by the UTC day of its evidence. | T | M | UC-26 |
| QV-82 | **Count by PI** — A PI shall count each month whose 15th day is inside the PI's dates. | T | M | UC-26 |
| QV-83 | **Counted releases of a PI or range** — The Counted releases list and its export shall hold exactly the releases of the chosen PI or date range. | T | M | UC-26 |
| QV-84 | **Period on the Release pages** — Each Release page shall offer a month, a PI, a date range and all months, and count like Pulse Check. | T | M | UC-08, UC-26 |
| QV-85 | **Rules per stream** — A Release page shall apply its stream's own counting rule to a PI or date range. | T | M | UC-08, UC-26 |
| QV-86 | **What was counted** — A Release page shall state the period and the counting rule behind ⓘ. | T | M | UC-08, UC-26 |
| QV-97 | **Completed and Supported once** — The dashboard data shall count a release that is Completed in the period only as Completed. | T | M | UC-26 |
| QV-101 | **Compare two periods** — The Month view shall compare the Completed and Supported releases per stream with the previous period or the same period last year. | T | S | UC-26 |
| QV-102 | **Remember the comparison** — The app shall remember for each person which period the charts compare with. | T | S | UC-26 |
| QV-104 | **Interoperability by title** — The app shall count IOCC releases by their document titles, whatever the kind of query. | T | M | UC-08, UC-09 |
| QV-105 | **Download (Excel)** — Pulse Check shall offer an Excel file of a period with its summary, its counted releases and its work items. | T | S | UC-26 |
| QV-108 | **Formulas in the workbook** — The workbook shall calculate its summary with formulas and show whether each count matches the app. | T | S | UC-26 |
| QV-110 | **Completed releases per month** — The Year view shall show a line chart of the Completed releases per month for the year and the year before. | T | S | UC-26 |
| QV-111 | **Cumulative chart** — The Year view shall show a line chart of the running total for the year and the year before. | T | S | UC-26 |
| QV-112 | **Charts per view** — The Year view shall show only the two line charts of QV-110 and QV-111. | T | S | UC-26 |
| QV-128 | **Running total** — Each line of the cumulative chart shall end at the total of its period. | T | S | UC-26 |
| QV-129 | **Charts of the other periods** — The Quarter, Half-year, PI and Date range views shall show the monthly and the cumulative chart against the compared period. | T | S | UC-26 |
| QV-130 | **Two or three periods** — The line charts shall show 2 periods by default, or 3 when the person chooses so. | T | S | UC-26 |
| QV-131 | **Export of the charts** — The app shall export each line chart as a picture, an Excel file or a CSV file. | T | S | UC-26 |
| QV-132 | **State, Type and People are filters** — The app shall show State, Type and People as filters on one line, with the number of rows for each value. | T | M | UC-08 |
| QV-133 | **Streams without data** — Pulse Check shall show "—" with the reason for a stream without data, and name it below the total. | T | S | UC-02 |
| QV-134 | **One row for the period** — Pulse Check and the Release pages shall show the period and its fields in one row on the page. | T | M | UC-26 |

### 5.9 Dashboard (OVR) — UC-09, UC-10

OVR-01 to OVR-08 are [retired](RETIRED-REQUIREMENTS.md): OV-11 to OV-14 replaced them. OVR-09 still applies.

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| OVR-09 | Overrun hours shall be Completed Work above Original Estimate on Tasks that have an estimate. Ad-hoc hours shall be Completed Work on Tasks tagged `ad-hoc`. | T | M | UC-10 |

### 5.10 Capacity model (CAP) — UC-09, UC-14

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| CAP-01 | **Working days** — The app shall count each Monday to Friday of a month as a working day. | T | M | UC-09 |
| CAP-02 | **Funded hours** — The funded hours of a person shall be the working days times the working hours per day (default 8). | T | M | UC-09 |
| CAP-04 | **Regional holidays** — A public holiday of a region shall count as absence for every person of that region. | T | M | UC-09 |
| CAP-07 | **Status** — The app shall call a person Overloaded above 100 % utilization, Has capacity below 80 % and Balanced in between, by default. | T | M | UC-09 |
| CAP-08 | **Streams** — The app shall take the Epics above the booked month Tasks as streams, except the absence Epic. | T | M | UC-09 |
| CAP-09 | **People** — The app shall count the assignees of month Tasks as people, except "Unassigned". | T | M | UC-09, UC-14 |
| CAP-10 | **Holidays and common activities** — The app shall let a person with the right mark an Epic or Feature as a holiday or common activity, for everyone or one region. | T | S | UC-14 |
| CAP-11 | **Shared time** — The app shall count shared time for each person of its region, not for its assignee. | T | S | UC-09, UC-14 |
| CAP-12 | **Shared time in views** — The person and region views shall include the shared time of the chosen people. | D | S | UC-09 |
| CAP-13 | **NPRA** — The app shall count non-project activities (NPRA) apart from stream work, and flag a person above the monthly maximum (default 20 h). | T | M | UC-09, UC-14 |
| CAP-14 | **Start and leaving date** — The app shall count a person's capacity only between their start and leaving date. | T | M | UC-09 |
| CAP-15 | **Default start date** — The app shall use the default start date for each person without their own. | T | M | UC-09 |
| CAP-16 | **Absence Epic** — The app shall count training under the absence Epic as NPRA and everything else there as absence. | T | M | UC-05, UC-06 |
| CAP-29 | **People from Azure DevOps** — The app shall list the people of the Time Writing team and all assignees of the fetched work. | T | S | UC-14 |
| CAP-30 | **Read the team** — The app shall read the team members from Azure DevOps by itself, and never write them. | T | S | UC-14 |
| CAP-32 | **Training** — The app shall count a month Task as training when its title or tag, or its User Story's title, says so. | T | M | UC-05, UC-09 |
| CAP-33 | **Not part of the team** — The app shall leave a person marked as not part of the team out of every capacity figure. | T | M | UC-14 |
| CAP-34 | **Capacity of the month** — Admin shall show how the capacity of the month is calculated and who is not counted. | T | M | UC-14 |
| CAP-36 | **Standard Hours** — The app shall take the Standard Hours (default 32 h per person per month) off in each profile that uses them. | T | M | UC-09 |
| CAP-37 | **Shared time in the old calculation** — The profile v1 shall count only the shared-time groups that are ticked in it. | T | M | UC-09 |
| CAP-38 | **Utilization** — Utilization shall be the utilized hours divided by the available hours, on every page. | T | M | UC-09, UC-14 |
| CAP-39 | **Utilization tab** — The Utilization tab shall show per person how the utilization is made up, for a month and for the whole period. | T | M | UC-09 |
| CAP-40 | **Unplanned leave in the old calculation** — The profile v1 shall count leave without an estimate as planned. | T | M | UC-09 |
| CAP-41 | **Calculation profiles** — The app shall let a manager of shared settings define up to 20 calculation profiles. | T | M | UC-09 |
| CAP-42 | **Default profile** — The app shall calculate every utilization figure with the default profile, and show its formula. | T | M | UC-09 |
| CAP-43 | **Lock figures** — The app shall let an Admin lock the figures of a month, and unlock them only with a reason. | T | M | UC-09 |
| CAP-44 | **View with another profile** — The app shall let an Admin view the figures with another profile, for themselves only. | T | M | UC-09 |
| CAP-45 | **One name per figure** — The app shall use the same name for a capacity figure on every page. | T | M | UC-09 |
| CAP-46 | **Bucket rules** — The app shall let a manager of shared settings set the words and tags that mark leave, training and NPRA. | T | M | UC-09 |
| CAP-47 | **Insight thresholds** — The app shall let a manager of shared settings change the limits behind the insights of Team Capacity. | T | M | UC-09 |
| CAP-49 | **People & access** — The app shall show each person's email, access, region, role and status on one page. | T | M | UC-09 |
| CAP-51 | **Name and email** — The app shall take the name and work email of a person from Azure DevOps only. | T | M | UC-09 |
| CAP-52 | **Names in a profile** — A calculation profile shall define its hours, its kinds of absence and the names of its figures. | T | S | UC-09 |
| CAP-53 | **Edit a built-in profile** — The app shall let a manager change a built-in profile and set it back, but not delete it. | T | S | UC-09 |
| CAP-54 | **Utilization formula** — The profile editor shall show the utilization formula and let a manager choose its parts. | T | S | UC-09 |
| CAP-55 | **Typed formula** — The profile editor shall accept a typed formula of up to 1,000 characters and refuse an invalid one. | T | S | UC-09 |
| CAP-56 | **Find a person's hours** — The app shall find a person's own hours under every name with their work email, and say why when they have none. | T | M | UC-04 |
| CAP-57 | **Roles that count** — The app shall let a manager set which team roles count in the capacity; Lead and Manager do not count by default. | T | M | UC-09 |
| CAP-58 | **People list** — The People list shall show each person once, with filters and an export. | T | M | UC-14 |
| CAP-59 | **Person drawer** — The app shall save the changes of a person's profile and access in one commit. | T | M | UC-14, UC-22 |
| CAP-60 | **Change several people** — The app shall let a person with the right set the region, role or access of several people in one save. | T | M | UC-14, UC-22 |
| CAP-61 | **Notes on People** — The People page shall show its notes behind ⓘ and its warnings in one line. | T | S | UC-14 |
| CAP-62 | **Reporting lines** — Admin shall show who reports to whom, and name circular lines. | T | S | UC-14 |
| CAP-63 | **Leave and holidays come off the capacity when planned** — The app shall take leave and holidays off the capacity with their actual hours, or their planned hours when none are recorded. | T | M | UC-09, UC-04 |
| CAP-64 | **Planned and Actual without absence** — The planned and actual hours shown against capacity shall not include absence. | T | M | UC-04, UC-09 |
| CAP-65 | **Team Capacity** — Team Capacity shall show for each member the available hours after all leave, the planned and actual hours and the utilization. | T | M | UC-09 |
| CAP-66 | **Team Capacity tiles, filters and member detail** — Team Capacity shall show the team's totals as tiles, a row per member, and the Tasks of one chosen member. | T | M | UC-09 |
| CAP-67 | **Standard deductions per person per month** — The app shall let a manager set monthly hours for travel, breaks and meetings that come off the capacity. | T | M | UC-09 |
| CAP-68 | **A person's profile found despite another spelling** — The app shall find a profile despite another case, other spaces or another name with the same email, and never guess between two. | T | M | UC-09 |
| CAP-69 | **Counted from** — Team workload shall show from which day a person counts and where that date comes from. | T | M | UC-09 |
| CAP-70 | **Dates saved under a name not in Azure DevOps** — The app shall warn about saved dates whose name is not in Azure DevOps, and offer to link them to a person. | T | M | UC-09 |
| CAP-71 | **Everyone in the team on Team Capacity** — Team workload shall list every team member of the month once, also without Tasks. | T | M | UC-09 |
| CAP-72 | **Planning not completed** — The app shall mark a person whose planned hours are below the set share (default 50 %) of their available hours. | T | M | UC-09 |
| CAP-73 | **Holidays already added for you** — Time Writing shall list the public holidays that already count for the person. | T | M | UC-09 |
| CAP-74 | **Standard deductions in the v3 calculation** — A profile that uses the standard deductions shall take them off in proportion to the days employed. | T | M | UC-09 |
| CAP-75 | **Calculation versions** — The app shall offer the built-in profiles v1, v2 and v3, with v3 as the default. | T | M | UC-09 |
| CAP-76 | **Change a holiday's hours on Time Writing** — The app shall let a person change the hours of their own region's holiday, and only a person with the right change another one. | T | M | UC-09 |
| CAP-77 | **v3 is the default calculation** — The app shall use the profile v3 until a manager chooses another default. | T | M | UC-09 |
| CAP-78 | **A v2 default saved before v3 became the default reads as v3** — The app shall read a default of v2 that was saved before v3 existed as v3. | T | M | UC-09 |
| CAP-79 | **Historical hours on Team Capacity** — Team Capacity shall count imported hours before the cut-off month and Azure DevOps from it on, never both for one month. | T | M | UC-09 |
| CAP-80 | **Group by on Team Capacity** — Team workload shall group its members by role and region by default, with a subtotal per group. | T | M | UC-09 |
| CAP-81 | **Status on the Utilization bands** — The status of a member shall follow the utilization bands set in Admin. | T | M | UC-09 |
| CAP-82 | **Actuals not completed** — In the last 7 days of a month and until it closes, the app shall mark a person whose actual hours are below the set share (default 50 %) of their plan. | T | M | UC-09 |
| CAP-83 | **Colours of the actual hours** — Team workload shall colour a member's actual hours by their status. | T | S | UC-09 |
| CAP-84 | **Plan status and Actual status** — Team workload shall show a plan status and an actual status for each member, filter by both, and mark a month that is not finished. | T | M | UC-09 |
| CAP-85 | **Tile Not completed** — Team Capacity shall count the people whose planning or actuals are not completed. | T | M | UC-09 |
| CAP-86 | **Ad-hoc plan and actual on Team Capacity** — Team Capacity shall show the planned and actual ad-hoc hours and their share. | T | M | UC-09 |
| CAP-87 | **The tabs of Team Capacity** — Team Capacity shall have the tabs Overview, Team members, Workload, Streams, Plan quality and Utilization. | T | M | UC-09 |
| CAP-89 | **Tabs over a period** — Each tab of Team Capacity shall count the period and filters above the tabs. | T | M | UC-09 |
| CAP-90 | **Team Capacity rights** — The app shall show Team Capacity only to a role with the area Team insights. | T | M | UC-09 |
| CAP-91 | **Team Capacity by PI and Date range** — Team Capacity shall also count a PI or a date range. | T | M | UC-09 |
| CAP-121 | **Team overview is retired** — A link to the former page Team overview shall open Team Capacity. | T | M | UC-09 |
| CAP-123 | **One period for every tab** — Team Capacity shall have one Period choice above its tabs and remember it for each person. | T | M | UC-09 |
| CAP-124 | **One filter row above the tabs** — Team Capacity shall have one row of six filters that applies to every tab. | T | M | UC-09 |
| CAP-125 | **One place per question** — Team Capacity shall show each figure in one place only. | T | M | UC-09 |
| CAP-126 | **Definitions from every tab** — Team Capacity shall explain every formula, limit and source behind the link Definitions. | T | M | UC-09 |
| CAP-127 | **Edit every visual** — The app shall let a person with the right edit, move and hide each visual of Team Capacity, for everyone. | T | M | UC-09 |
| CAP-128 | **Size and position of a visual** — A visual of Team Capacity shall take one of 4 widths and one of 4 heights. | T | M | UC-09 |
| CAP-129 | **Columns, tiles and lines of a visual** — The app shall let a person with the right leave out columns and tiles of a visual and set its number of lines (3 to 50). | T | M | UC-09 |
| CAP-130 | **Another chart in place** — The app shall let a person with the right replace a visual by another chart over the same hours, and bring the first one back. | T | S | UC-09 |
| CAP-131 | **One row for period and filters** — Team Capacity shall show the period and the filters in one row. | T | M | UC-09 |
| CAP-132 | **Holiday calendar** — The app shall take off each person's capacity only the calendar days of their region between their first and last day. | T | M | UC-09, UC-14 |
| CAP-133 | **Upload a holiday calendar** — The app shall read up to 1,000 days from an Excel or CSV file, and save nothing when a row is not clear. | T | M | UC-14 |
| CAP-134 | **Holiday hours to the Tasks** — The app shall write the calendar's hours per month only to the holiday Tasks that the person ticks. | T | M | UC-14 |
| CAP-135 | **Your holidays from the calendar** — Time Writing shall name the calendar days that come off the person's capacity, and those that do not. | T | S | UC-09 |
| CAP-136 | **Full day per holiday** — Each calendar day shall take off one full working day (8 h by default), and 0 h on a Saturday or Sunday. | T | M | UC-09, UC-14 |
| CAP-137 | **Day from the date** — The app shall work out the day of the week of each calendar day from its date, in the list, the form and the Excel file. | T | S | UC-14 |
| CAP-138 | **Type is a label** — The type of a calendar day shall be any text of up to 60 characters or empty, and shall change no hours, Task or upload. | T | M | UC-14 |
| CAP-139 | **A calendar per region** — The Holiday Calendar shall show one calendar for each region of the app with its holidays marked, by month or by year. | T, I | M | UC-14 |
| CAP-140 | **Holiday Calendar** — The app shall offer the Holiday Calendar in a pop-up on Time Writing and in Admin → Holiday and Leave Calendar. | T, I | M | UC-09, UC-14 |
| CAP-141 | **Who may change the holidays** — Only a person with the right "Holiday Calendar: add, change, remove and upload days" shall change the calendar (default: every role). | T | M | UC-14 |
| CAP-142 | **Holidays saved at once** — Each change of the calendar shall be saved to Git at once, and shall keep the days that another person saved meanwhile. | T | M | UC-14 |
| CAP-143 | **List of holidays in the Task** — Update Tasks shall write the month's holidays into the description of each ticked holiday Task, and keep all other text there. | T | M | UC-14 |
| CAP-144 | **Leave Calendar** — The Leave Calendar shall show each person their own leave days, and offer no other person. | T, I | M | UC-04 |
| CAP-145 | **Picking leave days** — A person shall pick full or half days of PTO, Sick Leave or Unplanned Leave, but no weekend day or public holiday of their region. | T | M | UC-04 |
| CAP-146 | **Hours follow the leave days** — Save shall write the days times the hours per day as the hours of the month's leave Task, while the month is open. | T | M | UC-04 |
| CAP-147 | **Leave days in the Task** — Save shall write the leave days into the description of the leave Task, and keep all other text there. | T | M | UC-04 |
| CAP-148 | **Actual hours of leave** — Save shall write the days as actual hours only when the person chooses it in the question of Save, the Task has actual hours, or its planned hours can no longer change. | T | M | UC-04 |
| CAP-149 | **Missing leave Task** — Save shall create the month's leave Task, and its User Story, when the person has none for that type. | T | M | UC-04 |
| CAP-150 | **Who sees everyone's leave** — Only a person with the right "Leave Calendar: see the leave dates of everyone" shall see the leave days of others there (default: People Manager and Tool Owner). | T | M | UC-09 |
| CAP-151 | **Leave of everyone** — The view Everyone shall list each person's leave days of the month per type, with their hours, read only. | T | M | UC-09 |
| CAP-152 | **Unsaved leave days** — The app shall ask before it discards leave days that are not saved. | T | M | UC-04 |
| CAP-153 | **Calendars on Time Writing** — Time Writing shall open the Leave Calendar and the Holiday Calendar in a pop-up each, and keep what is typed on the page. | T, I | M | UC-04, UC-14 |
| CAP-92 | **One count over a period** — A figure over several months shall be the sum of its months, and a date range shall count whole months only. | T | M | UC-09 |
| CAP-93 | **The period said** — Team Capacity shall name the period and the days that it leaves out. | T | S | UC-09 |
| CAP-120 | **People as a page of its own** — The app shall offer the People list as a page in the menu for each person who may edit people. | T | S | UC-14 |

### 5.12 Git storage (GIT) — UC-12

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| GIT-01 | **Valid repository** — The app shall accept only a valid owner, repository, branch and path to a `.json` file. | T | M | UC-12 |
| GIT-02 | **Token** — The app shall keep the GitHub token after the session only when the person ticks to remember it. | T | M | UC-12 |
| GIT-03 | **Planning data** — The planning data in Git shall hold only its known fields, in schema 1. | T | M | UC-12 |
| GIT-04 | **Load the planning data** — Loading from Git shall replace the planning data in the app with the data in Git. | T | M | UC-12 |
| GIT-05 | **Invalid file** — The app shall load nothing from a file that is not valid JSON or not schema 1. | T | M | UC-12 |
| GIT-06 | **Save to Git** — Save to Git shall write the planning data with the person's description as the commit message. | T | M | UC-12 |
| GIT-07 | **Conflict** — The app shall refuse a save when someone else changed the same data in Git, and say what to do. | T | M | UC-12 |
| GIT-08 | **Unsaved changes** — The app shall show when the planning data has changes that are not in Git. | T | M | UC-12 |
| GIT-09 | **Sample data** — The app shall refuse to save sample data to Git. | T | M | UC-12, UC-18 |
| GIT-10 | **Disconnect** — Disconnect shall remove the Git connection and its token from this browser only. | T | S | UC-12 |
| GIT-11 | **Refused by GitHub** — The app shall explain in words why GitHub refused a request (401, 403, 404). | T | S | UC-12 |
| GIT-12 | **Load at start** — The app shall load the planning data from Git once at each start. | D | S | UC-12 |
| GIT-13 | **Prefilled connection** — The form for Git storage shall be filled in except for the token. | T | M | UC-12 |
| GIT-14 | **Shared defaults** — The planning data shall also hold the table defaults and the settings of the Release pages. | T | M | UC-12 |
| GIT-16 | **Ask before loading** — The app shall ask before a load replaces changes that are not saved. | T | M | UC-12 |
| GIT-17 | **Queued saves** — The app shall write saves of shared files one after another, merge them with the changes of others, and try a conflict up to 3 times. | T | M | UC-12 |
| GIT-18 | **Newer data in Git** — The app shall look for newer files in Git every 5 minutes and name them on the page that uses them. | T | M | UC-12 |
| GIT-19 | **Own saves** — The app shall never report a save of this window as newer data. | T | M | UC-12 |
| GIT-20 | **Load the newer data** — The app shall load only the files of the current page, and ask first when typed changes would be lost. | T | M | UC-12 |
| GIT-21 | **New pages appear** — The app shall show a page that someone else added without a reload. | T | M | UC-12, UC-38 |
| GIT-22 | **Who saved** — Every commit to the data repository shall name the person who saved. | T | M | UC-12 |
| GIT-23 | **Changed access** — The app shall apply changed access roles without a reload, and tell a person what changed for them. | T | M | UC-12, UC-22 |
| GIT-24 | **Former repository** — The app shall warn when the connection names the former repository, and switch only when the person says so. | T | M | UC-12 |
| GIT-25 | **Repository not readable** — The app shall change nothing on this computer when the repository or branch cannot be read. | T | M | UC-12, UC-22 |
| GIT-26 | **Other repository** — The first sync with another repository shall add connections but remove or replace none. | T | M | UC-12 |
| GIT-27 | **GitHub does not answer** — The app shall try a save once more when GitHub does not answer, and then keep it with Retry. | T | M | UC-12 |
| GIT-28 | **Retired files** — The app shall let a Tool Owner delete a file from Git that the app no longer uses, after a copy is downloaded. | T | M | UC-12 |
| GIT-29 | **Changed Stream mapping** — The app shall load a changed Stream mapping from Git once per version. | T | M | UC-12 |
| GIT-30 | **Load that failed** — The app shall show a pop-up when the changed Stream mapping could not be loaded. | T | M | UC-12 |
| GIT-31 | **Reason and connection form** — That pop-up shall name each failed part and offer the connection form and Retry. | T | M | UC-12 |
| GIT-32 | **GitHub is down** — That pop-up shall let a person go on without the load only when GitHub does not answer. | T | M | UC-12 |
| GIT-40 | **Large files** — The app shall read a shared file above 1 MB in the same version as its listing. | T | M | UC-12, UC-27 |
| GIT-41 | **One file per part** — The app shall keep the planning data in seven files, one per part. | T | M | UC-12 |
| GIT-42 | **Read the parts** — The app shall read the part files when one exists, name a missing part and use its default. | T | M | UC-12 |
| GIT-43 | **Move to parts** — The first save shall write all parts in one commit and leave the former single file unchanged. | T | M | UC-12 |
| GIT-44 | **Only what changed** — A later save shall write only the parts that changed, in one commit. | T | M | UC-12 |
| GIT-45 | **No token in the files** — A part file shall never hold a token or a PAT. | T | M | UC-12 |
| GIT-33 | **Loads in the background** — The app shall load data from Git as a background job. | T | M | UC-12 |
| GIT-34 | **One load at a time** — The app shall run only one load from Git at a time. | T | M | UC-12 |
| GIT-35 | **Pop-up stays closed** — The pop-up of a failed load shall stay closed while a load runs. | T | M | UC-12 |
| GIT-36 | **Load latest Release Details** — This load shall read only the Stream mapping and newer Windchill exports. | T | M | UC-12, UC-08 |
| GIT-37 | **Load everything from Git** — The app shall let a person load all shared data in one step, from Git storage. | T | M | UC-12 |
| GIT-38 | **Two kinds of load** — Load everything and Load latest Release Details shall never run at the same time. | T | M | UC-12 |
| GIT-46 | **Time limit** — The app shall give up a GitHub request after 2 minutes and keep the change. | T | M | UC-12 |
| GIT-47 | **On-premises data after start** — The web app shall load the data of on-premises views after the start, one file at a time. | T | M | UC-12 |
| GIT-60 | **Stream mapping loads itself** — The app shall load a newer Stream mapping without a click. | T | M | UC-12 |
| GIT-61 | **Exports load themselves** — The app shall load newer Windchill exports and streams without a click. | T | M | UC-12 |
| GIT-62 | **Check on a stream page** — The app shall look for newer data when a person opens a stream page, at most once a minute. | T | M | UC-12 |
| GIT-63 | **Removed export** — The app shall not bring back a Windchill export that the person removed on this computer. | T | M | UC-12 |
| GIT-67 | **Git history** — The app shall list the commits of the data repository with date, change, owner and email, 100 at a time. | T | S | UC-12 |
| GIT-68 | **Details of a save** — Git history shall show what each save changed, up to 30 changes, and start with the person's own. | T | S | UC-12, UC-35 |
| GIT-69 | **Only what you may change** — A save shall write only the parts that the person has the right to change. | T | M | UC-12 |
| GIT-70 | **Unreadable file** — The app shall never write over a file in Git that it cannot read. | T | M | UC-12 |
| GIT-71 | **Deleted page** — The app shall not bring back a page that someone deleted in Git. | T | M | UC-12, UC-37 |
| GIT-72 | **Limits of a file** — The app shall refuse a save over a limit of the file, and never cut the data to fit. | T | M | UC-12, UC-37 |
| GIT-73 | **Two additions at once** — The app shall keep both items when two people add one at the same time. | T | M | UC-12, UC-41 |
| GIT-74 | **App's own tags** — The app shall remove its own tags from a text that a person typed in a commit message. | T | M | UC-12 |
| GIT-75 | **Form after a failed connection** — The form shall keep what was typed when connecting fails, and show the reason. | T | M | UC-12 |
| GIT-76 | **Failed save** — The app shall keep the changes and their description after a failed save, and offer the save again. | T | M | UC-12 |
| GIT-77 | **Views of one person** — The app shall write the views of a person only to that person's own file. | T | M | UC-12 |

### 5.14 Settings (SET) — UC-14

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| SET-01 | **Sections** — The settings shall be split into sections with a link to each. | D | S | UC-14 |
| SET-02 | **Capacity settings** — The app shall offer the absence Epic, funded hours per day (default 8) and the utilization limits (default 80 % and 100 %). | D | M | UC-14 |
| SET-03 | **Invalid stored values** — The app shall use the default for a stored capacity value that is missing or not valid. | T | M | UC-14 |
| SET-04 | **Audit entry** — Each save of the capacity settings shall write an audit entry. | T | S | UC-14 |
| SET-07 | **People** — The app shall let a person with the right set the region, role and manager of each person. | T | M | UC-14 |
| SET-08 | **Reporting lines** — The app shall refuse that a person reports to themself, and name circular reporting lines. | T | M | UC-14 |
| SET-09 | **Holidays and regions** — The app shall list the regional holidays of the month and the people without a region. | D | S | UC-14 |
| SET-11 | **Latest changes** — Admin → Overview shall show the 5 latest changes made on this computer. | D | M | UC-14 |
| SET-12 | **Reset the sample** — The app shall let a person reset the app to its start data. | D | C | UC-14 |
| SET-13 | **Manager not on the board** — The app shall accept a manager who has no Time Writing Tasks, by name. | T | S | UC-14 |
| SET-16 | **Who a setting is for** — Each section shall say whether its settings are for this person, this computer or everyone. | I | S | UC-14 |
| SET-19 | **Delete an own view** — The app shall let a person delete their own view from this computer, after a confirmation. | T | S | UC-14 |
| SET-20 | **Other views in Admin** — Admin shall list the views without an owner, and let an Admin assign them. | T | S | UC-14 |
| SET-21 | **Starter views** — The app shall let an Admin set up starter views for one or more roles. | T | M | UC-14, UC-22 |
| SET-22 | **Starter views in Git** — The app shall keep the starter views in one file in Git, never with a PAT. | T | M | UC-14 |
| SET-23 | **Copy of a starter view** — Each person shall get each starter view of their roles once. | T | M | UC-14 |
| SET-24 | **No copy** — The app shall copy no starter view without a work email or Git storage, and say why. | T | M | UC-14 |
| SET-25 | **Starter views in My Playground** — The app shall turn each copied starter view into a private page. | T | S | UC-14 |
| SET-26 | **Admin pages** — Admin shall hold ten pages, each with its sections. | T | M | UC-01, UC-14 |
| SET-27 | **Only what you may change** — Admin shall show a section only to a person with a right for it. | T | M | UC-14, UC-22 |
| SET-28 | **Former places** — A link to a former place of a setting shall open its present place. | T | S | UC-14, UC-35 |
| SET-29 | **Moved sections** — The Streams page of Admin shall hold the Epics to match and the bulk creation. | T | S | UC-14 |
| SET-30 | **Look & feel** — Each person shall be able to set their page layout, theme, zoom and start view. | T | S | UC-01, UC-14 |
| SET-31 | **Lists for everyone** — Everyone shall be able to read the lists and the User Story templates. | T | M | UC-14, UC-22 |
| SET-37 | **PO & Team mapping** — Admin shall have one page for the Product Owners and the team members. | T | M | UC-14, UC-40 |
| SET-38 | **Product Owners** — The app shall let a person with the right name the Product Owner of each Epic. | T | M | UC-14, UC-40 |
| SET-39 | **Teams** — The teams of the PI Review shall be set in the setup of the PI Review. | T | M | UC-40 |
| SET-40 | **Team members** — Admin shall show the reporting lines as a tree. | T | S | UC-14 |
| SET-41 | **Former team tree** — A link to the former team tree shall open Team members. | T | S | UC-14, UC-35 |
| SET-42 | **Setup of the PI Review** — The setup of the PI Review shall have five parts: dates and reminders, review form, meeting presentation, teams and PowerPoint template. | T | M | UC-14, UC-40 |
| SET-43 | **Sub-sections** — A section shall be able to have its own second row of tabs. | T | C | UC-14 |
| SET-46 | **Setting next to its figure** — The app shall offer the setting behind a figure with ⚙ beside that figure. | T | S | UC-14 |
| SET-47 | **One editor per setting** — A shared setting shall have the same editor everywhere, and its save shall change only that setting. | T | M | UC-14 |
| SET-48 | **Settings on Time Writing** — Time Writing and My Tasks shall offer ⚙ for the deductions, month locks, holidays and absence Epic. | T | S | UC-14 |
| SET-49 | **Settings on My dashboard** — My dashboard and Team Capacity shall offer ⚙ beside the figures that depend on a shared setting. | T | S | UC-14 |
| SET-50 | **Settings on the tiles of Team Capacity** — The tiles of Team Capacity shall offer ⚙ for the setting behind their figure. | T | S | UC-14 |
| SET-51 | **Settings on Pulse Check** — Pulse Check and the Release pages shall offer ⚙ for the settings behind their counts. | T | S | UC-14, UC-07 |
| SET-52 | **Settings of a page** — The ⚙ of a page shall list all settings that the page uses and the person may change. | T | S | UC-14 |
| SET-53 | **Who sees ⚙** — The app shall show ⚙ only to a person with the right to change the setting. | T | M | UC-14 |
| SET-54 | **Colour of ⚙** — Each ⚙ shall be orange, with a contrast of at least 3:1. | I, T | S | UC-14 |
| SET-55 | **Git storage** — Each person shall set their Git storage in My settings, and its token shall stay on this computer. | T | M | UC-14 |
| SET-56 | **General / Misc** — The app shall let the team include General / Misc in the PI Review meeting (default off). | T | M | UC-14 |
| SET-57 | **Filled ⚙ of a page** — The ⚙ of a page shall be a filled orange button. | I, T | S | UC-14 |
| SET-70 | **No Release counts page** — The app shall not let a person type release counts. | T | M | UC-14 |
| SET-71 | **Bulk creation in one place** — The app shall offer the Epics for bulk creation, shared and own, in one table. | T | M | UC-14, UC-02 |
| SET-80 | **PI Review setup is the last tab of PI Review** — PI Review shall show its setup as the last tab, to the people who may change it. | T | M | UC-14, UC-40 |
| SET-81 | **Values that are not valid are named** — The app shall name a stored capacity value that is not valid, and the value it uses instead. | T | S | UC-14 |

### 5.15 Local storage, backup and recovery (STO) — UC-15

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| STO-01 | The app shall save the app state to IndexedDB 200 ms after the last change, with saves queued in order. A save shall count as done only when its transaction completes. | T | M | UC-15 |
| STO-02 | On start, the app shall load IndexedDB. Otherwise it shall migrate the legacy localStorage copy `demand-planning-mvp-v1` (keeping it), and otherwise it shall use the seed state. | T | M | UC-15 |
| STO-03 | When saved data cannot be read, the app shall not fall back to the seed state and shall not overwrite the saved data. It shall show "Saved data could not be loaded. Nothing was overwritten." and a "Retry loading saved data" button. | T | M | UC-15 |
| STO-04 | When a save fails, the app shall show a global error with "Export JSON backup now" and "Retry browser save". | T | M | UC-15 |
| STO-05 | While a local save is pending, the app shall warn before the page is unloaded. | D | S | UC-15 |
| STO-06 | "Export current JSON backup" shall download the full app state as `demand-planning-backup-YYYY-MM-DD.json`. | T | M | UC-15 |
| STO-07 | **What a restore refuses** — A restore shall refuse a file that is over 200 MB or not a valid backup, and leave the existing data unchanged. | T | M | UC-15 |
| STO-08 | Restore shall require the confirmation checkbox. | T | M | UC-15 |
| STO-09 | PATs, connection profiles and the Git token shall never be part of the app state, a JSON backup or a Git file. | I, T | M | UC-15 |
| STO-10 | **Backup and restore** — Admin → Data & history → Backup and restore shall be open to everyone: the state of the browser save, **Export current JSON backup** (STO-06), **Retry browser save** and the restore of a backup (STO-07, STO-08). | T | M | UC-15 |
| STO-11 | **Damaged saved data**: when the saved data was read but is damaged, the app shall offer **Download the damaged data** and **Start with empty data**. The damaged data shall stay in this browser under a key of its own. | T | M | UC-15 |
| STO-12 | **Restore names the shared data**: before a backup is restored, the app shall name the shared parts that differ, and say that the next Save to Git gives them to everyone. | T | M | UC-15 |

### 5.16 Web update (UPD) — UC-16

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| UPD-01 | The build shall emit `build-info.json` with app, formatVersion, version, buildId, builtAt, revision and buildNumber, and inject `<meta name="app-build-id">` into the HTML. | T, I | M | UC-16, UC-19 |
| UPD-02 | "↻ Force Update" shall open a dialog showing the running version, build number, build ID, built time and revision, and the deployed build. | D | M | UC-16 |
| UPD-03 | The reload shall be blocked, with the first applicable reason shown, while: a fetch is running; a save is pending; a failed save or an unsaved preview exists without a JSON export; or the acknowledgement is not ticked. | T | M | UC-16 |
| UPD-04 | The app shall reload only when the fetched HTML's build id equals the deployed manifest's build id. Otherwise it shall show "The deployment is still propagating, or the server returned an older page. Please retry shortly. Nothing was reloaded." | T | M | UC-16 |
| UPD-05 | The update check shall use no-store, no credentials, no redirects and a 15 s timeout. | T | M | UC-16 |
| UPD-06 | Force Update shall not clear IndexedDB data, PAT settings or column preferences. | T | M | UC-16 |
| UPD-07 | **A newer version was published** — When a page cannot load because a newer build replaced it, the app shall say so and keep all data. | T | M | UC-16 |
| UPD-10 | **The new version loads without a click** — The app shall then load the new version by itself, at most once a minute. | T | M | UC-16 |

### 5.17 Desktop app and updater (DSK) — UC-17

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| DSK-01 | The web app shall offer "⬇ Desktop app" with the Windows (.exe) and macOS (.dmg, universal) downloads from the `desktop-latest` release, recommending the detected OS. | D | M | UC-17 |
| DSK-02 | The desktop window shall run with contextIsolation on, nodeIntegration off and sandbox on. It shall deny new windows, opening https links in the system browser. | I | M | UC-17 |
| DSK-03 | The desktop app shall accept IPC requests only from its own main frame (the bundled index.html, or the dev server origin). | T | M | UC-17 |
| DSK-04 | **Operations of the desktop proxy** — The desktop proxy shall allow only its listed read operations and four write operations of Azure DevOps. | T | M | UC-17 |
| DSK-05 | The desktop proxy shall try API versions 7.1, 6.0 and 5.0 on a version error, and shall remember the working one per collection. | T | M | UC-17 |
| DSK-06 | The desktop proxy shall not follow redirects. It shall report a redirect as a sign-in problem. | T | M | UC-17 |
| DSK-07 | "Check for updates" shall read `latest.json` from `https://github.com/ponkritz/Test/releases/download/desktop-latest/` and report an update only when its buildNumber is greater than the installed one. | T | M | UC-17 |
| DSK-08 | The desktop updater shall download only the installer named for this OS from that fixed address. It shall install it only when its size and SHA-256 equal `latest.json`, and shall delete it otherwise. | T | M | UC-17 |
| DSK-09 | On Windows the updater shall start the verified installer and close the app. On macOS it shall open the verified disk image. | D | M | UC-17 |
| DSK-10 | The desktop app shall check quietly 5 s after start and every 4 hours. It shall show "Update available" with "Update now" and "Later". "Later" shall hide the notice until a newer build appears. | D | S | UC-17 |
| DSK-11 | **Reading further comments** — The desktop proxy shall accept a continuation token (at most 2,048 characters) only when it reads comments. | T | M | UC-17, UC-40 |
| DSK-16 | **No ChatGPT** — The desktop app shall not show a ChatGPT panel or button. | T | M | UC-12 |
| DSK-17 | The desktop app shall deny every browser permission, except the clipboard and full screen in its own window. | T | M | UC-17 |

### 5.18 Sample data (SMP) — UC-18

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| SMP-01 | "Load synthetic sample" shall replace the Time Writing cache and release source with a deterministic generated dataset, without reading from or writing to Azure DevOps, and shall audit "Load sample". | T | M | UC-18 |
| SMP-02 | When saved Azure data exists, loading the sample from Settings shall ask for confirmation first. | D | M | UC-18 |
| SMP-03 | In sample mode the app shall show "Showing a synthetic sample dataset, not Azure DevOps data. Refresh from Azure to replace it." | D | M | UC-18 |
| SMP-04 | **What the sample covers** — The sample shall cover every kind of data the pages use: people, streams, absence, holidays of three regions and releases. | T | S | UC-18 |
| SMP-05 | **No write with the sample** — While the sample is loaded, every write to Azure DevOps shall be refused before it is sent. | T | M | UC-18 |
| SMP-06 | **Reset synthetic MVP data** — The reset shall name what it replaces, ask for confirmation and be recorded in the History. | T | M | UC-18 |
| SMP-07 | **The sample user is a Tool Owner** — With the sample loaded and no roles file, the viewer shall have every right, and every save to Git shall be refused. | T | M | UC-18 |
| SMP-08 | **Streams in the sample** — With the synthetic sample loaded, its Tool Owner (SMP-07) may add, change, duplicate and remove streams. They shall stay in the sample only: nothing is written to Git or kept in the browser, and the team's own streams are back when the sample is left. | T | S | UC-18 |
| SMP-09 | **The sample stays the sample until real data replaces it**: the app shall treat the loaded data as the synthetic sample until a fetch of real data is saved. Another connection, a failed fetch or a preview shall not change this. Until then every write of SMP-05 and every save to Git stays refused. | T | M | UC-05 |
| SMP-10 | **No sample person reaches Git**: the people of the synthetic sample shall be marked and never written to Git. When real data replaces the sample, its people and its release documents shall be removed. | T | M | UC-05 |

### 5.19 Documentation (DOC) — UC-20

*Why: The people who use the app find its documents in the app itself, for the version they run.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| DOC-01 | The Tool Documentation page shall show each Markdown document in `docs/` as one entry of its section index (UI-63). | T | M | UC-20 |
| DOC-02 | The page shall show the documents bundled with the running build. | I | M | UC-20 |
| DOC-03 | The page shall render headings, paragraphs, nested lists, tables, rules, inline code, bold, italic and links as formatted text. It shall not inject HTML from the documents. | T, I | M | UC-20 |
| DOC-04 | A link to another bundled document shall open that document in the page, at the linked section when an anchor is given. A link to a section shall scroll to it. | T, D | M | UC-20 |
| DOC-05 | Only https links shall be clickable external links, opening in a new tab. Links of any other scheme shall be shown as plain text. | T | M | UC-20 |
| DOC-06 | The page shall show an "On this page" list of the document's level-2 sections, linking to each: at the right of the document, above it on a narrower window. | D | S | UC-20 |
| DOC-07 | "Download .md" shall download the shown document under its file name. | D | S | UC-20 |
| DOC-08 | The page shall remember the selected document in localStorage `demand-planning-docs-tab-v1`. | D | C | UC-20 |
| DOC-09 | **Validation Package** — The repository shall hold a Validation Package, indexed in `docs/VALIDATION-PACKAGE.md`, from requirements to known issues. | I | M | UC-20 |
| DOC-10 | **Traceability matrix** — A script shall generate the traceability matrix from use case to component, and tests shall fail on a gap. | T | M | UC-19, UC-20 |
| DOC-11 | **Checks of the Validation Package** — Tests shall fail when a required section is missing, an ID is used twice, or a cited ID does not exist. | T | M | UC-20 |
| DOC-12 | **User guide** — The User guide shall describe every task a user does in the running version, step by step. | T, I | S | UC-20 |
| DOC-13 | **Pictures and clips** — Pictures and clips of the guide shall be files of the app, each with a text for who cannot see it. | T | S | UC-20 |
| DOC-14 | **Pictures with synthetic data only** — Pictures and clips shall be made from synthetic data only. | T, I | S | UC-20 |
| DOC-15 | **Version history** — The Tool Documentation page shall list every version with its date, kind, changes and author, and every distinct pull request named in that release's notes. | T, I | S | UC-20 |
| DOC-16 | **Quick start** — The Quick start shall lead a new person through set-up, finding their way and daily work. | T, I | S | UC-20 |
| DOC-17 | The Tool Documentation page shall group the documents of its index under the phases of the V-model map in VALIDATION-PACKAGE.md §1.1, in phase order. | T | M | UC-20 |
| DOC-28 | Retired requirements, with the test cases and design that cover only them, shall be kept in `docs/RETIRED-REQUIREMENTS.md`, not in the documents in force. | T | M | UC-20 |
| DOC-29 | **Data flow** — `docs/DATA-FLOW.md` shall show where the data comes from, where it is kept and where it goes. | T | S | UC-20 |
| DOC-30 | Fixed, closed, retired and resolved issues shall be kept in `docs/FIXED-ISSUES.md`, with their ID and the change that closed them; `docs/KNOWN-ISSUES.md` shall list only what is open or accepted, with the count of both. | T | M | UC-20 |
| DOC-31 | A link from one document to another file of the repository shall lead to a file that exists, and a test file named in an active test case of the Test plan shall exist. The release notes are left out: they are history. | T | M | UC-20 |
| DOC-32 | `docs/HANDOVER.md` shall name the main change of every major version, every open issue of `docs/KNOWN-ISSUES.md`, and only issues that are still open. | T | M | UC-20 |
| DOC-33 | **Mind map** — `docs/APP-MAP.md` shall show every page, data source and file, and how they are connected. | T | M | UC-20 |
| DOC-34 | Failure modes, risks and mitigations of a removed function shall be kept in `docs/RETIRED-REQUIREMENTS.md`, not in the DFMEA or the security assessment. | T | M | UC-20 |
| DOC-35 | **Role guides** — Role Guides shall show for each of the six roles what it does, when and where, and a table of who may do what, and open on the person's own role. | T | M | UC-20 |

### 5.20 User interface (UI)

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| UI-01 | **Theme** — The app shall offer the themes Auto, Light and Dark, and remember the choice. | T | S | UC-01 |
| UI-02 | **Theme in a link** — The app shall apply the theme named in a link. | T | C | UC-01 |
| UI-03 | **Names of icon buttons** — Every button with only an icon shall have a name for screen readers. | I | S | UC-01 |
| UI-04 | **Tabs and headings for screen readers** — Tab rows and sortable headings shall tell a screen reader which one is chosen. | I | S | UC-08, UC-09 |
| UI-05 | **Colours of buttons** — The colour of a button shall show its purpose, in light and dark. | D | S | UC-01 |
| UI-06 | **Name and mark** — The app shall show the name I&D Quality Demand Planning with its mark in the menu, the window title and the tab icon. | T | S | UC-01 |
| UI-07 | **One table design** — The app shall use one shared table for its lists of records. | T | M | UC-08, UC-09 |
| UI-08 | **Own table layout** — A table shall let the person resize, move, hide and sort its columns, and remember this per table. | T | M | UC-08, UC-09 |
| UI-09 | **Wrap and density** — A table shall offer wrapped text and two row densities. | T | S | UC-08 |
| UI-10 | **One Export** — A table shall have one Export, as Excel or CSV, with all filtered rows and the shown columns. | T | M | UC-08, UC-09 |
| UI-11 | **Dates and numbers in exports** — An export shall write dates as real dates and numbers as real numbers. | T | M | UC-08 |
| UI-12 | **Table defaults** — The app shall let a person with the right set the table features, export formats and start values for everyone. | T | M | UC-14 |
| UI-13 | **Same table on every page** — Each page with records shall use the shared table; summary tables stay plain. | T | M | UC-01, UC-02, UC-03 |
| UI-14 | **Zoom in the desktop app** — The desktop app shall offer a zoom from 50 to 200 %, and an automatic zoom that fits the window. | T | S | UC-01 |
| UI-15 | **Time Writing and My Tasks** — The app shall use the page names Time Writing and My Tasks [Board] everywhere. | T | S | UC-01 |
| UI-16 | **Fold the menu** — The app shall let the person fold the menu to icons, and remember this. | D | S | UC-01 |
| UI-17 | **Axes and data labels** — Every chart with axes shall name them, and every chart shall offer data labels. | D | S | UC-01 |
| UI-18 | **Keyboard in pop-ups** — A pop-up shall be usable with the keyboard only, and close with Escape. | T | M | UC-01 |
| UI-19 | **Click beside a pop-up** — A click beside a pop-up with input shall not close it. | T | M | UC-01 |
| UI-20 | **Table view for everyone** — The app shall let a person with the right save the view of a table for everyone. | T | S | UC-08, UC-14 |
| UI-21 | **Which view wins** — A table shall show the person's own view, else the view for everyone, else the built-in one. | T | S | UC-08, UC-14 |
| UI-22 | **Columns of a saved view** — A saved view shall apply only to columns that exist. | T | S | UC-08 |
| UI-23 | **Filters for everyone** — The app shall let a person with the right save the filters of a page as the start value for everyone. | T | S | UC-14, UC-26 |
| UI-24 | **Scroll bar in view** — A table wider than its box shall keep its horizontal scroll bar in view. | T | S | UC-08, UC-09 |
| UI-25 | **Group by** — A table shall group its rows by up to four columns, with the number of rows per group. | T | S | UC-08, UC-37 |
| UI-26 | **Filter by column** — A table shall filter its rows by the text or the values of each column. | T | S | UC-08, UC-37 |
| UI-27 | **Open and close groups** — A grouped table shall let the person open and close one group or all groups. | T | S | UC-08, UC-37 |
| UI-28 | **Groups in a view** — A saved view shall keep the grouping and the column filters of a table. | T | S | UC-08, UC-14, UC-37 |
| UI-29 | **Only visible rows** — On a grouped table, Export, selection and next row shall leave out the rows in closed groups. | T | S | UC-08, UC-37 |
| UI-30 | **Full-size pop-up** — A pop-up with a long list shall use the full window, and scroll only the list. | T | M | UC-32 |
| UI-31 | **Row that cannot be ticked** — A table shall say why a row cannot be ticked. | T | S | UC-40 |
| UI-32 | **Border of fields** — The border of a field shall have a contrast of at least 3 : 1, in light and dark. | T | S | UC-40 |
| UI-33 | **One row at the top** — A page shall show its period and its page actions on one row, with ⚙ last. | T | S | UC-40 |
| UI-35 | **Subtotals of groups** — A grouped table shall be able to show subtotals for each group. | T | S | UC-09 |
| UI-36 | **Coloured figures** — A coloured tile or cell shall keep a text contrast of at least 4.5 : 1, and never put the colour in an export. | T | S | UC-09 |
| UI-37 | **Built-in grouping** — A table may start with a built-in grouping that applies until the person or a saved view changes it. | T | S | UC-09 |
| UI-38 | **An open drop-down list is never cut off by its panel** — An open list shall show whole, also over the content below its panel. | T | S | UC-09 |
| UI-39 | **A field in a pop-up's row of fields stays in its column** — A field in a pop-up shall never overlap the next field. | T | M | UC-07 |
| UI-40 | **A table's controls on one line** — A table may show its filters, search, grouping and actions on one line. | T | S | UC-49 |
| UI-41 | **Every mandatory field is marked** — A form shall mark each required field with a red * and show which one is still empty. | T | M | UC-01 |
| UI-42 | **Alternating section highlight on Admin pages** — An Admin page with several panels shall tint every second one. | T | S | UC-01 |
| UI-43 | **One control height in every filter bar, controls row and toolbar** — All fields and buttons of a filter bar or toolbar shall be 36 px high. | T | S | UC-01 |
| UI-44 | **Tabs look like tabs** — Every tab row shall have the same look. | T | S | UC-01 |
| UI-45 | **Design defaults, set the shared-settings way** — Admin shall show the design defaults as summaries with Edit…, and save a change only with Save. | T | S | UC-14 |
| UI-46 | **Which default wins** — The person's own choice shall win over the page's setting, then the design default, then the built-in value. | I | S | UC-14 |
| UI-47 | **Pop-up sizes from the Design defaults** — The design defaults shall set the sizes of the three kinds of pop-up. | T | S | UC-14 |
| UI-48 | **The unsaved-changes question in every pop-up and drawer** — A pop-up or drawer shall ask before it closes with unsaved changes. | T | S | UC-01 |
| UI-50 | **A live preview of the design defaults** — The design defaults shall show a live preview before they are saved. | T | S | UC-14 |
| UI-49 | **One filter row you can fold** — A filter row shall be one line that the person can fold, with the rest behind More filters. | T | S | UC-01 |
| UI-61 | **Group by on every table** — Every table with a column whose values repeat shall offer Group by. | T | S | UC-08, UC-01 |
| UI-62 | **Same value, one group** — Group by shall ignore case and outer spaces. | T | S | UC-08 |
| UI-63 | **Three navigation layers** — Every page shall be reached in at most three steps: group, page, tab. | T | M | UC-19 |
| UI-80 | **Number style** — The design defaults shall offer three number styles; files and Azure DevOps always get plain numbers. | T | C | UC-14 |
| UI-81 | **One formatter for dates and numbers on screen** — The app shall format every date and number on screen with one shared formatter. | T | S | UC-14 |
| UI-84 | **No browser confirmation pop-ups** — The app shall ask each confirmation in its own pop-up, never in one of the browser. | T | M | UC-01 |
| UI-85 | **One Epic picker** — The app shall use one searchable picker wherever an Epic is chosen. | T | S | UC-14 |
| UI-86 | **Rows and counts the same on every table** — A table shall draw at most the set number of rows (default 1,000) and say how many of how many it shows. | T | S | UC-14 |
| UI-87 | **Remember my tabs and filters** — The app shall remember each person's last tab, period and filters, unless they switch this off. | T | S | UC-14 |
| UI-88 | **Text not cut in fields and buttons** — A field or button shall show the full height of its text, and end a too long text with "…". | T | M | UC-01 |
| UI-89 | **Short help texts** — A help text shall have at most 60 words per paragraph. | T | S | UC-01 |
| UI-90 | **Saved settings as a list** — A page shall show saved settings as a list with one line and one Edit… per setting. | T | S | UC-01 |
| UI-91 | **No page scrolls sideways** — No page shall scroll sideways from a width of 320 px. | T | S | UC-01 |
| UI-92 | **Page actions wrap** — Page actions that do not fit on one line shall wrap inside the page. | T | S | UC-01 |
| UI-93 | **Keyboard place kept** — When a pop-up closes, the keyboard focus shall go back to the control that opened it. | T | S | UC-01 |
| UI-94 | **Names in the menu** — The name of a menu group shall be bold and at least as large (14 px) as the names of its pages. | T | S | UC-01 |
| UI-95 | **Top bar on a phone** — Up to 760 px, the top bar shall put its status, theme and profile behind one ⋯ button. | T | S | UC-01 |
| UI-96 | **Pop-up buttons in view** — The buttons of a pop-up shall stay in view while its content scrolls. | T | S | UC-01 |
| UI-97 | **Tap targets on a phone** — Up to 760 px, buttons, links and check boxes shall be at least 24 × 24 px. | T | S | UC-01 |
| UI-98 | **Readable text** — Text shall have a contrast of at least 4.5 : 1 on every background, in light and dark. | T | S | UC-01 |
| UI-99 | **Enter in a person list** — Enter in an open person list shall never submit the form around it. | T | M | UC-01 |
| UI-82 | **One KPI tile with a change (delta) built in** — Every KPI tile that shows a change shall show it in the same way, with its sign and what it is compared with. | T | C | UC-09, UC-26 |
| UI-83 | **A table's own actions stay with its actions** — The buttons of a table shall stand with its actions, never on its filter line. | T | M | UC-08 |
| UI-52 | **Design defaults page** — Admin shall show the design defaults on their own page, with an index of 14 kinds of component. | T | S | UC-14 |
| UI-53 | **Size of a pop-up** — A pop-up shall take a share of the window (30 to 100 %) between a lower and an upper limit. | T | S | UC-14 |
| UI-54 | **Size of a drawer** — A drawer shall be sized by the same rule as a pop-up, with its own values. | T | C | UC-14 |
| UI-55 | **KPI tiles per row** — The app shall show 4, 5 or 6 KPI tiles in a row on a wide screen, or choose the number itself. | T | C | UC-14 |
| UI-56 | **Start of filter rows** — The design defaults shall set whether filter rows start open or folded. | T | C | UC-14 |
| UI-57 | **Dates and numbers on screen** — The app shall show all dates and numbers in the format of the design defaults. | T | C | UC-14 |
| UI-58 | **Team page layout** — The app shall use the team's page layout for each person without their own. | T | S | UC-01, UC-14 |
| UI-59 | **Fixed rules** — Each tab of the design defaults shall show the fixed rules of its component. | T | C | UC-14 |
| UI-51 | **Alternating row colours** — The design defaults shall offer tinted rows for every table, off by default. | T | C | UC-14 |
| UI-78 | **Wrap text uses the table's full width** — A table with wrapped text shall fit its box without scrolling sideways. | T | S | UC-08 |
| UI-76 | **One column settings design: Column options on every table** — Every table shall offer the same Column options pop-up to show, hide and order its columns. | T | S | UC-08, UC-14 |

### 5.21 Build and deployment (CI) — UC-19

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| CI-01 | **Checks on a pull request** — Every pull request to main shall run lint, version check, unit tests and the web build on Windows, and check the desktop app. | I | M | UC-19 |
| CI-02 | Where the desktop installers are built (CI-14), every push to main shall build the macOS universal disk image (not for pull requests: macOS runners often queue). | I | M | UC-19 |
| CI-03 | Where the desktop installers are built (CI-14), a push to main shall publish the installers, their SHA256SUMS files and `latest.json` to the `desktop-latest` prerelease. | I, D | M | UC-19 |
| CI-04 | A push to main shall run the tests, build the web app, and deploy it to GitHub Pages only after every end-to-end scenario passed; the installers (CI-03) wait for them too. | I, D | M | UC-19 |
| CI-05 | The build shall fail when the package version is not `x.y.z`, or when a release tag does not equal the version. | T | M | UC-19 |
| CI-06 | **End-to-end tests** — The UAT scenarios shall run automatically in a browser on the built app with synthetic data; a failed scenario fails the run. | T | M | UC-19 |
| CI-07 | **Least rights in CI** — CI jobs that run dependency code shall have read-only rights; only publishing and the release commit may write. | I | M | UC-19 |
| CI-08 | **Software bill of materials** — The repository shall hold a generated list of every component with exact version, licence and hash, and tests shall fail when it is out of date. | T | M | UC-20 |
| CI-09 | **A version for every change** — Every merged change shall get a semantic version and a release note from its change note; a pull request without one fails. | T | M | UC-19, UC-20 |
| CI-10 | **Tag and release** — Each push to main that passes shall be tagged and released with the notes of its version and the installers built. | T, I | M | UC-19 |
| CI-11 | **Release commit** — After each push to main, CI shall write the version, the release notes and the generated documents in one commit. | T, I | M | UC-19 |
| CI-12 | **Nightly slow-machine tests** — Every night all end-to-end scenarios shall run on main with the processor slowed down four times. | T, I | S | UC-19 |
| CI-13 | **UI design skills** — The repository shall hold one UI design skill per kind of component, and tests shall fail when one names a missing building block. | T | S | UC-19 |
| CI-14 | **Installers can be switched off** — The Windows and the macOS installer shall each be built only when their Actions variable is `true`. | T, I | M | UC-19 |
| CI-15 | **Desktop app check** — Every pull request and push shall start the packaged desktop app on Windows and fail when it does not open, render or stay isolated. | T, I | M | UC-19 |
| CI-16 | **UI lint** — Tests shall fail when a source file gains a breach of the five counted UI rules. | T | S | UC-19 |
| CI-17 | **Handover document** — `docs/HANDOVER.md` shall name every file with the built-in repository name and every Actions variable, and hold no secret. | T | S | UC-19 |
| CI-24 | **Only the scenarios of what changed** — A pull request shall run the end-to-end scenarios of the changed areas and a fixed core, and all of them when shared code changes. | T | S | UC-19 |

### 5.23 Monthly pack (PCK) — UC-24

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| PCK-01 | **Two slides** — Pulse Check → Monthly pack shall show the slides **Performance Pulse** and **2x2** for the month before the header month. | D | M | UC-24 |
| PCK-02 | **Set-up of the pack** — The slide lines and KPI Pulse rows shall be set for everyone in Admin → Monthly pack and kept in Git. | T | M | UC-24 |
| PCK-03 | **Releases on the slides** — The pack shall list per line the releases of the month and the Features closed under its Epics. | T | M | UC-24 |
| PCK-04 | **KPI Pulse** — Each KPI Pulse row shall show its Epic count, its utilization or the value typed for the month. | T | M | UC-24 |
| PCK-05 | **Generated text** — The pack shall write the capacity line, the summary sentence and the yearly change by itself, and an overload risk from 100 % utilization. | T | M | UC-24 |
| PCK-06 | **Typed text and download** — The other boxes shall hold text typed per month, saved in Git, copied as text and downloaded as .pptx. | T | M | UC-24 |
| PCK-07 | **Typed value instead of a calculated one** — A typed value shall replace a calculated KPI for the month until **Use calculated** clears it. | T | M | UC-24 |
| PCK-08 | **The team's PowerPoint template** — The download shall fill the team's own template (.pptx, at most 10 MB), changing only the text of its boxes. | T | M | UC-24 |
| PCK-09 | **Typing does not recount** — Typing in a box shall not recount the data. | T | S | UC-24 |
| PCK-10 | **Bullets** — Every typed box shall let a person add, edit and remove bullets, also between the generated ones. | T | S | UC-24 |
| PCK-11 | **Capabilities bullet** — Actions/Deliverables Realized shall end with the Features of the chosen Epics that have actual hours in the month. | T | S | UC-24 |
| PCK-12 | **Capabilities count** — Key takeaways shall show the count of the Capabilities bullet. | T | S | UC-24 |

### 5.25 My dashboard and team insights (MYD) — UC-26

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| MYD-01 | **My dashboard** — Each person shall have a dashboard with only their own work. | T | M | UC-26 |
| MYD-02 | **My hours** — My dashboard shall show the person's planned hours, recorded hours and utilization for the month. | T | M | UC-26 |
| MYD-03 | **My open work** — My dashboard shall count the person's open work items, and those that need attention. | T | M | UC-26 |
| MYD-04 | **My streams and releases** — My dashboard shall list the streams that the person worked on and their releases of the month. | T | M | UC-26 |
| MYD-05 | **Team insights** — Team Capacity, Pulse Check and PI Review shall need an access area of their own. | T | M | UC-26 |
| MYD-06 | **Customize** — The app shall let each person hide and move the sections of My dashboard. | T | M | UC-26 |
| MYD-07 | **Customize menu** — The app shall let each person pin and hide the pages of their menu. | T | M | UC-26 |
| MYD-08 | **Filters kept** — The app shall remember each person's period and filters on Team Capacity and Pulse Check. | T | S | UC-26 |
| MYD-09 | **Views on every computer** — The app shall keep the views of a person in Git and load them on each computer. | T | M | UC-26 |
| MYD-10 | **Overview of Team Capacity** — The Overview of Team Capacity shall show plan accuracy, plan health and delivery, and repeat no figure of the tiles above. | T | M | UC-26 |
| MYD-11 | **Tabs of Team Capacity** — Team Capacity shall show its workload, streams and plan quality on separate tabs. | T | M | UC-26 |
| MYD-12 | **No Insights workspace** — The app shall have no separate Insights workspace. | I | M | UC-26 |
| MYD-14 | **Own blocks** — The app shall let each person add up to 20 blocks of their own to My dashboard. | T | M | UC-26 |
| MYD-15 | **Data for the blocks** — A block shall use only data that is loaded and that the person's role may see. | T | M | UC-26 |
| MYD-16 | **Azure DevOps work** — The app shall offer the person's Features, User Stories and Tasks as data for a block. | T | S | UC-26 |
| MYD-17 | **Releases per stream** — The app shall offer the releases as Pulse Check counts them as data for a block. | T | S | UC-26 |
| MYD-18 | **Capacity and utilization** — The app shall offer the figures of Team Capacity per person and month as data for a block. | T | S | UC-26 |
| MYD-21 | **Historical hours and exports** — The app shall offer the historical hours and each Windchill export as data for a block. | T | S | UC-26 |
| MYD-22 | **Pulse Check and the pack** — The Monthly pack shall not be data for a block. | I | C | UC-26 |
| MYD-23 | **Own layout** — The layout of My dashboard shall belong to one person and never be read for another. | T | M | UC-26, UC-22 |
| MYD-24 | **Period of the blocks** — The blocks of a person shall share one period (default the current year). | T | S | UC-26 |
| MYD-25 | **Completed releases** — The app shall offer the completed releases per stream and month as data, equal to Pulse Check. | T | S | UC-26 |
| MYD-26 | **Queries as data** — The app shall offer each query that it reads as data for a block. | T | S | UC-26 |
| MYD-30 | **Removed data source** — A block over a removed data source shall stay, say so, and offer its removal. | T | S | UC-26 |
| MYD-31 | **Three sections** — My dashboard shall have three built-in sections: My hours, My open work, My streams and releases. | T | M | UC-26 |
| MYD-36 | **Pin a stream** — The app shall let a person pin each stream page of the menu. | T | S | UC-26 |
| MYD-32 | **Ad-hoc hours** — My hours shall show the ad-hoc hours, planned and actual, with their share. | T | M | UC-26 |
| MYD-33 | **Months of My hours** — My hours shall show the chosen month and the six before it, with the columns of Team Capacity. | T | M | UC-26 |
| MYD-34 | **Same figures** — My hours and Team Capacity shall show the same figures for the same person and month. | T | M | UC-26 |
| MYD-35 | **Overrun** — My hours shall show the overrun of the month above its table. | T | S | UC-26 |
| MYD-37 | **Only my rows** — A block on My dashboard shall show only the rows that belong to the person. | T | M | UC-26 |
| MYD-38 | **Team-wide data** — A block over data without a person shall show all rows and say that it is team-wide. | T | M | UC-26 |
| MYD-39 | **One rule** — The chart, its table, its rows and its export shall use the same rows of the person. | T | M | UC-26 |
| MYD-40 | **Me is not stored** — A block shall never store who the person is. | T | M | UC-26 |
| MYD-41 | **Own tabs** — The app shall let each person add up to 8 tabs to My dashboard. | T | S | UC-26 |
| MYD-42 | **Blocks on a tab** — The app shall let each person add up to 20 blocks to each of their tabs. | T | S | UC-26 |
| MYD-43 | **Tabs are private** — The tabs shall belong to one person and never be read for another. | T | S | UC-26 |
| MYD-44 | **Older app version** — An older app version shall keep the tabs of a person. | I | C | UC-26 |
| MYD-65 | **Completed work** — The app shall offer a list of the person's closed Features and User Stories on an own tab. | T | S | UC-26 |
| MYD-66 | **Period of Completed work** — A tab with Completed work shall have one period: a year, a PI or a range of dates. | T | S | UC-26 |
| MYD-67 | **What Completed work lists** — Completed work shall list the closed Features and User Stories of the person, and mark other rows as not counted. | T | S | UC-26 |
| MYD-68 | **Summary and export** — Completed work shall show its totals per Epic and export both tables. | T | S | UC-26 |
| MYD-69 | **Kept with the person's views** — The app shall keep the choices of Completed work with the views of the person. | T | C | UC-26 |

### 5.26 Historical hours (HIS) — UC-27

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| HIS-01 | **Historical hours page** — Admin shall have a **Historical hours** page that shows the import, its cut-off month and its counts, and lets holders of the right upload, replace or remove it. | T | S | UC-27 |
| HIS-02 | **Reading the Excel file** — The app shall read an .xlsx of at most 30 MB from its sheet with a person, a month and expected or actual hours. | T | S | UC-27 |
| HIS-03 | **Cut-off month** — Only rows before the cut-off month (default October 2026) shall be imported; every other row shall be listed with its reason. | T | S | UC-27 |
| HIS-04 | **Saved in Git** — The import shall be saved to the Git data repository and never to Azure DevOps; two people's imports shall be merged row by row. | T | S | UC-27 |
| HIS-05 | **History before the cut-off, Azure DevOps after** — Reports shall count imported hours before the cut-off month and Azure DevOps hours from that month on. | T | S | UC-27 |
| HIS-06 | **Names in the file** — Each name shall be matched to a team member before saving, and be changeable. | T | S | UC-27 |
| HIS-07 | **Rows without an Epic** — Rows without an Epic shall be listed per stream, and each stream shall be assignable to an Epic. | T | S | UC-27 |
| HIS-08 | **Choices kept** — A new upload shall keep the earlier name and stream choices; replacing or removing the history is one commit. | T | C | UC-27 |
| HIS-09 | **People who left** — People who left shall show by name in the months of their history. | T | S | UC-27 |
| HIS-10 | **Feature ID column** — A row with a Feature ID shall count under that Feature and its Epic; rows that disagree shall be listed before saving. | T | S | UC-27 |
| HIS-11 | **From Git storage** — The page shall offer the .xlsx files of the data repository's folder and its `history/` folder. | T | S | UC-27 |
| HIS-12 | **Holidays, leave and trainings** — Imported holidays, leave and trainings shall count only for the person of the row. | T | S | UC-27 |
| HIS-13 | **Rows for a group** — A row for a group such as All or All-NL shall count for each member of that region. | T | S | UC-27 |
| HIS-14 | **How numbers are read** — Epic and Feature numbers shall be read as Excel writes them; other text shall be listed before saving. | T | S | UC-27 |
| HIS-15 | **Change the cut-off without a new upload** — A change of the cut-off month in the import check shall apply at once to every count and list. | T | S | UC-27 |
| HIS-16 | **Tag column** — A **Tag** column shall tag the rows, so that trainings and NPRA count as such. | T | M | UC-27 |

### 5.27 Time Writing (ACT) — UC-28

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| ACT-02 | **Time Writing page** — Time Writing shall show the figures of the month for one person, and that person's activities below. | T | M | UC-28 |
| ACT-03 | **Your activities** — Time Writing shall list the person's month Tasks with planned and actual hours, and save them with one button. | T | M | UC-28 |
| ACT-04 | **Add a Time Writing task** — The app shall let a person add a month Task to one of their own active or new Features. | T | M | UC-28 |
| ACT-08 | **Add a User Story** — The app shall let a person add a User Story to the chosen Feature. | T | M | UC-28 |
| ACT-09 | **Filter the suggestions** — The app shall filter the suggested items by the state of their Feature, and add all shown in one step. | T | M | UC-28 |
| ACT-05 | **Monthly update** — Time Writing shall show the share of updated activities, the last day to update, and the missing items. | T | S | UC-28 |
| ACT-06 | **Saves in the background** — Each save shall run in the background and report what was added, updated and failed. | T | M | UC-28 |
| ACT-07 | **On a phone** — Time Writing shall show one card per row on a phone. | I | S | UC-28 |
| ACT-11 | **KPI cards** — Time Writing shall show the capacity, planned hours and actual hours of the month, without leave and holidays. | T | S | UC-28 |
| ACT-14 | **Another person** — The app shall let a person see the month of someone else, and save for them only with that right. | T | S | UC-28 |
| ACT-15 | **First in My Work** — Time Writing shall be the first page of its menu group for each role that may use it. | T | M | UC-28 |
| ACT-16 | **Add a Feature** — The app shall open the New Feature form for the shown person and month. | T | M | UC-28 |
| ACT-17 | **Add a Task** — The app shall let a person add a work Task to an open User Story. | T | M | UC-28 |
| ACT-18 | **Close Features** — The app shall let a person close Features from Time Writing, and close only their own items by default. | T | M | UC-04 |
| ACT-20 | **Pop-up for a new activity** — The form for a new activity shall open as a pop-up. | D | S | UC-04 |
| ACT-21 | **Order of activities** — Time Writing shall list activities by Feature ID, the lowest first. | T | S | UC-04 |
| ACT-22 | **Cards stay in view** — The cards shall stay in view while the person scrolls. | T | S | UC-04 |
| ACT-23 | **Features Working on** — This card shall count each Feature with a month Task of the person once. | T | M | UC-04 |
| ACT-24 | **New becomes Active** — Saving hours shall set a new month Task and its User Story to Active, and never reopen a closed one. | T | M | UC-04, UC-06 |
| ACT-25 | **Feature becomes Active** — The Feature above an active Time Writing User Story shall become Active when it is still New. | T | M | UC-04 |
| ACT-26 | **Month Task states** — The app shall close the person's month Tasks after the actuals lock or when their Feature is closed. | T | M | UC-04 |
| ACT-27 | **User Story closes** — The app shall close the person's Time Writing User Story when all its Tasks are closed. | T | M | UC-04 |
| ACT-28 | **How capacity is made up** — The Capacity tile shall show which hours were taken off. | T | S | UC-04 |
| ACT-29 | **IDs in the table** — Your activities shall show the IDs of the User Story and the Task as links, and export them. | T | M | UC-28 |
| ACT-30 | **Kind of leave** — A leave or training row shall show its type: PTO, Sick Leave, Unplanned Leave or Training. | T | M | UC-28 |
| ACT-31 | **Public holidays are not leave** — The app shall count a public holiday once, and never offer it as leave. | T | M | UC-28, UC-09 |
| ACT-32 | **Items under the leave Epic** — The app shall let a person add a User Story or Task under their own leave Feature. | T | M | UC-28 |
| ACT-33 | **Leave below the work** — Your activities shall list work and training first, then leave and public holidays in one block. | T | S | UC-28 |
| ACT-34 | **Actions in one row** — The title, the actions and Save shall stand in one row that stays in view. | T | S | UC-04 |
| ACT-35 | **Outline of the leave block** — The block of leave and holidays shall have an outline on all sides. | T | S | UC-28 |
| ACT-36 | **Colour of the leave block** — The block of leave and holidays shall have its own colour, with text contrast of at least 4.5:1. | T | S | UC-28 |
| ACT-37 | **Every holiday listed** — The block shall list each public holiday of the person's region in the month, read only. | T | S | UC-28 |
| ACT-38 | **Holidays in one place** — Time Writing shall show each public holiday once, and say that it is not leave. | T | S | UC-28 |
| ACT-39 | **Unsaved row** — The app shall mark each row that is not saved with a colour and the word Unsaved. | T | M | UC-28 |
| ACT-40 | **When the mark goes** — The mark shall go when the row is saved or its first value is back. | T | M | UC-28 |
| ACT-41 | **Rows being saved** — While a save runs, the app shall lock only the rows that it writes. | T | M | UC-28 |
| ACT-42 | **Change during a save** — The app shall keep a change made during a save as an unsaved change. | T | M | UC-28 |
| ACT-43 | **Failed row** — A row that could not be saved shall keep what was typed, and be named with the reason. | T | M | UC-28 |
| ACT-44 | **One save at a time** — Only one save of Time Writing shall run at a time. | T | M | UC-28 |
| ACT-45 | **What is unsaved** — Every question about unsaved changes shall use the same count. | T | M | UC-28 |
| ACT-46 | **Leaving the page** — The app shall ask before a person leaves Time Writing with unsaved changes. | T | M | UC-28 |
| ACT-47 | **Other month or person** — The app shall ask before a change of month or person drops unsaved changes. | T | M | UC-28 |
| ACT-48 | **Nothing carries over** — Values typed for one month or person shall never appear in another. | T | M | UC-28 |
| ACT-49 | **Closing the browser** — The browser shall warn when a person closes or reloads the page with unsaved changes. | T | M | UC-28 |
| ACT-50 | **Leaving during a save** — A running save shall go on after the person leaves the page, and Background jobs shall name a failed row. | T | M | UC-28 |
| ACT-51 | **Tour** — The tour shall ask before it drops unsaved changes, and not start by itself over them. | T | M | UC-28 |
| ACT-52 | **Closing the desktop app** — The desktop app shall ask before it closes with unsaved changes or a running job. | T, I | M | UC-28 |
| ACT-53 | **Ad-hoc hours** — Time Writing shall mark ad-hoc Tasks and show their planned and actual hours with their share. | T | M | UC-28 |
| ACT-54 | **Settings not loaded** — Time Writing shall save nothing until the shared settings are loaded once. | T | M | UC-28 |
| ACT-55 | **Actuals page** — The app shall show the page Actuals, Time Writing of last month, until the actuals of that month are locked. | T | M | UC-28 |
| ACT-56 | **Actuals in the menu** — The app shall leave Actuals out of the menu and the search when it is not available. | T | M | UC-28 |
| ACT-57 | **Actuals message** — The app shall show on every page, while Actuals is available, one message with the last day to change the actuals. | T | M | UC-28 |
| ACT-58 | **Mark actuals as done** — The app shall let a person mark the actuals of the month as done, which hides the page and the message for that person. | T | M | UC-28 |

### 5.31 DP releases: bulk Features (DPF) — UC-32

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| DPF-04 | **Create Features** — The app shall let a person create Features in bulk for all ticked releases, and name the result of each. | T | S | UC-32 |
| DPF-05 | **Existing Feature** — The app shall not create a Feature for a release that a Feature already matches 100 %. | T | S | UC-32, UC-33 |
| DPF-06 | **Assigned to** — The app shall create Features only when each release has a person assigned. | T | M | UC-32, UC-33 |
| DPF-07 | **Setup per classification** — The setup of an Epic shall keep its own acceptance criteria and User Stories for each Release Classification. | T | M | UC-32, UC-07 |
| DPF-08 | **Classification per release** — Bulk creation shall offer the Release Classification of each release, filled in from its number. | T | M | UC-32 |
| DPF-09 | **No built-in lists** — The app shall offer only the Release Classification values of the Epic's own setup. | T | M | UC-32, UC-07 |
| DPF-10 | **Rules for the classification** — The app shall let a person with the right set which part of a release number gives which classification. | T | M | UC-32 |
| DPF-11 | **Detected classification** — The app shall fill in the classification by these rules, and leave it empty when no rule fits. | T | M | UC-32 |
| DPF-12 | **Order of the columns** — The app shall always show release name, version and Release Classification in this order. | T | S | UC-32 |
| DPF-13 | **Bulk creation dates** — The app shall let a person with the right choose which columns give the start and target date. | T | M | UC-32 |
| DPF-14 | **Dates of the Features** — Bulk creation shall fill in the start and target date, and say when a date is missing or not valid. | T | M | UC-32 |
| DPF-15 | **Start after target** — The app shall skip a release whose start date is after its target date. | T | M | UC-32 |
| DPF-16 | **Month Tasks** — Bulk creation shall offer a Time Writing Task for each month from start to target (default off). | T | M | UC-32 |
| DPF-17 | **One release** — Create Feature on one release shall open the form filled in by the same rules. | T | M | UC-32, UC-07 |
| DPF-18 | **Same rules** — Bulk creation and Create Feature shall give the same Feature for the same release. | T | M | UC-32 |
| DPF-19 | **No Feature made twice** — The app shall skip a release when a Feature with its title is already under the Epic. | T | M | UC-32, UC-33 |
| DPF-20 | **No Feature under a Removed or Cut Epic** — The app shall create no Feature under an Epic in the state Removed or Cut. | T | M | UC-32, UC-33 |
| DPF-21 | **Result of bulk Create Features** — The result shall list a Feature that was created but is not complete, with its ID. | T | M | UC-32, UC-33 |

### 5.32 Content releases: bulk Features (CNB) — UC-33

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| CNB-01 | **Create Features for content releases** — The Content releases table shall create for each ticked release a Feature with its two User Stories and a month Task of 4 hours. | T | S | UC-33 |
| CNB-02 | **One person for all** — The pop-up shall ask for one person to whom all items are assigned, and not create without one. | T | S | UC-33 |

### 5.33 Epic setup (EPS) — UC-34

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| EPS-01 | **Epic setup** — Admin → Feature setup → Setup per Epic shall hold per Epic up to 12 Feature fields, an optional title pattern and shared value lists. | T | M | UC-34 |
| EPS-02 | **New Feature asks for the fields** — New Feature shall ask for the fields of its Epic; an empty **Block** field shall stop the creation. | T | M | UC-34 |
| EPS-03 | **Fields in bulk creation** — Bulk creation shall fill the Epic's fields from the release and skip a release whose **Block** field is empty. | T | M | UC-34, UC-32, UC-33 |
| EPS-04 | **Two rights** — Editing the Epic setup and editing its value lists shall each have their own right. | T | M | UC-34, UC-22 |
| EPS-05 | **Copy to Epics** — **Copy to Epics** shall give the chosen Epics the fields and the title pattern of the Epic shown. | T | S | UC-34 |
| EPS-06 | **Text field filled from the releases** — A Text field with an on-prem field shall offer the values found in the loaded releases (at most 500). | T | M | UC-34 |
| EPS-07 | **One place for the fields** — Feature fields shall be set only in the Epic setup. | T | M | UC-34 |
| EPS-10 | **Sprint from** — A User Story of the Epic setup shall take its Sprint from a chosen date column of a Digital Platform release, or else use the default Sprint. | T | M | UC-34, UC-32 |
| EPS-11 | **Product Owner of an Epic** — Admin → PO & Team mapping shall hold one Product Owner per Epic, or none. | T | M | UC-34, UC-40 |
| EPS-12 | **No QE of a release** — Release Details (table, Create Features, Create Feature) and Setup per Epic shall not show, ask for or fill in a QE or Possible QE of a release. A Feature setup saved by an older version with `qePage` or `qeColumns` shall load without them, and the next save shall drop them. | T | M | UC-32, UC-34 |
| EPS-13 | **Each field needs its own label**: Setup per Epic shall refuse Save to Git when a field's label is blank, used twice in the Epic, or Feature or Month. The message names the Epic and the labels. | T | M | UC-34 |
| EPS-14 | **User Stories per Release Classification**: the own set of a Release Classification value shall keep up to 1,000 User Stories, as the Epic does. At the limit ＋ Add User Story is disabled. | T | M | UC-34 |

### 5.34 Admin overview, search and history (ADM) — UC-35

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| ADM-01 | **Admin → Overview** — Admin → Overview shall list the open set-up steps and the problems of the shared setup, each with a link to its page. | T | S | UC-35 |
| ADM-02 | **Changes not yet in Git** — Shared changes not yet saved to Git shall show on the Overview, and as a count beside the Admin heading of the menu. | T | S | UC-35 |
| ADM-03 | **Search the app** — **Search the app** (Ctrl K) shall find any page, tab, document and setting the person may open. | T | S | UC-35 |
| ADM-05 | **Warnings on the Feature setup** — The Overview shall warn about a bulk creation Epic that is missing or has no Feature setup, and about an empty DoD. | T | S | UC-35 |

### 5.35 User Story templates (STT) — UC-36

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| STT-01 | **User Story templates** — Admin shall hold a shared library of up to 200 User Story templates, tagged by Epic and Release Classification. | T | M | UC-36 |
| STT-02 | **Linked templates** — A User Story added from a template shall follow the template's current text until it is unlinked. | T | M | UC-36, UC-07 |
| STT-03 | **The list of templates** — The templates shall be a searchable table that names where each is used. | T | S | UC-36 |
| STT-04 | **My templates** — Everyone who sees the section shall be able to keep templates of their own. | T | S | UC-36 |
| STT-05 | **Own templates are personal** — Own templates (at most 100) shall stay in this browser and never go to Git. | T | S | UC-36 |
| STT-06 | **Checks on own templates** — The app shall refuse an own template that is not valid or looks like it holds a PAT or token. | T | M | UC-36 |
| STT-07 | **Where a template is picked** — A User Story form shall offer the shared templates first and the person's own under **Mine**. | T | S | UC-36, UC-07 |

### 5.36 On-Demand pages (OND) — UC-37

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| OND-01 | **On-Demand in the menu** — The app shall list the On-Demand pages in their menu group for each role that may see On-Demand pages. | T | M | UC-37 |
| OND-02 | **CoNQ** — The app shall offer the page CoNQ while Git holds no On-Demand page, and create it with its first save. | T | M | UC-37 |
| OND-03 | **Data table** — The app shall show the rows of a page in a table with search, sort, column choice and export. | T | M | UC-37 |
| OND-05 | **Set up columns** — The app shall let a person with the setup right add, change, order and remove columns, up to 60 columns with 200 options each. | T | M | UC-37, UC-41 |
| OND-06 | **No silent loss of values** — The app shall list the affected values and ask before it saves a column change that affects them. | T | M | UC-37 |
| OND-07 | **Rights on a page** — The app shall disable each action that the person may not do, and show the missing right. | T | M | UC-37, UC-22 |
| OND-08 | **One file per page** — The app shall keep each page in one JSON file in Git, with up to 5,000 rows and 900 KB. | T | M | UC-37, UC-12 |
| OND-10 | **Add, rename, hide and delete a page** — The app shall let a person with the right add, rename and hide a page, and only the Tool Owner delete one. | T | M | UC-37 |
| OND-11 | **Insights tab** — The app shall show the charts and tables of a page on its Insights tab, each with the rows it counts. | T | M | UC-37 |
| OND-12 | **Kinds of insights** — The app shall offer bar, line and pie charts and pivot tables, each with a table view. | T | M | UC-37 |
| OND-13 | **Measures** — The app shall count rows, or add up or average a Number column, and count each row once in a total. | T | M | UC-37 |
| OND-14 | **Filters of a chart** — The app shall let an owner filter each chart by values and by month, and show the filters under its title. | T | M | UC-37 |
| OND-15 | **Add and edit a chart** — The app shall let a person with the setup right add, edit, move, size and remove charts, with a live preview. | T | M | UC-37 |
| OND-16 | **Charts in the page file** — The app shall save up to 40 charts with a page and merge the changes of two people by chart. | T | M | UC-37 |
| OND-17 | **A chart that lost its column** — When a chart's column is removed or no longer fits, the app shall show the reason in place of the chart. | T | M | UC-37 |
| OND-18 | **Row key** — The app shall give each new row a unique key that never changes. | T | M | UC-37 |
| OND-19 | **Row ID** — The app shall give each row the next free ID number when it is saved, and never change or use a number again. | T | M | UC-37 |
| OND-20 | **Who added a row** — The app shall record who added a row and when, and show both. | T | M | UC-37 |
| OND-21 | **Row history** — The app shall record who changed which value of a row and when, for the last 100 changes. | T | M | UC-37 |
| OND-22 | **Long text** — A Long text column shall hold up to 10,000 characters. | T | M | UC-37 |
| OND-23 | **Currency** — A Currency column shall hold an amount with its currency, and use the column's default currency when none is given. | T | M | UC-37 |
| OND-24 | **No sum over currencies** — The app shall add up the amounts of one currency at a time and never convert an amount. | T | M | UC-37 |
| OND-25 | **Column description** — The app shall show the description of a column (up to 300 characters) with its field and its heading. | T | S | UC-37 |
| OND-26 | **Files of older versions** — The app shall read page files of older versions and keep the ID, key and history of each row when columns change. | T | M | UC-37, UC-12 |
| OND-27 | **Row drawer** — The app shall open a row in a drawer with all its values, its history, and buttons for the previous and next row. | T | M | UC-37, UC-22 |
| OND-28 | **A row is saved at once** — The app shall save a row to Git at once and merge it with the changes of others, where the later save wins. | T | M | UC-37, UC-12 |
| OND-29 | **Edit a row** — The app shall refuse a row with an invalid value or an empty required field, and ask before it discards changes. | T | M | UC-37 |
| OND-30 | **Page changes are saved at once** — The app shall save each change of columns, names and charts to Git at once, and keep a failed change for Retry. | T | M | UC-37, UC-12 |
| OND-31 | **Row files** — The app shall be able to keep each row of a page in a file of its own, up to 5,000 rows. | T | M | UC-37, UC-12 |
| OND-32 | **Convert to row files** — The app shall let only the Tool Owner convert a page to row files, in one commit that keeps every value and ID. | T | M | UC-37, UC-12 |
| OND-33 | **Save on a row-file page** — The app shall write only the files of the changed rows, and give each new row a unique ID. | T | M | UC-37, UC-12 |
| OND-34 | **Two saves of the same row** — The app shall merge two saves of the same row field by field, where the later value wins. | T | M | UC-37, UC-12 |
| OND-35 | **Row lock** — While a person edits a row of a row-file page, the app shall let no one else edit that row. | T | M | UC-37, UC-12 |
| OND-36 | **Lock time** — The app shall release a row lock after 15 minutes without activity (1 to 240, set by an Admin), and warn 2 minutes before. | T | M | UC-37 |
| OND-37 | **Draft of a closed edit** — The app shall keep the unsaved values of a timed-out edit for one day in the browser and offer to restore them. | T | M | UC-37 |
| OND-38 | **Release a stuck lock** — The app shall let the Tool Owner and the co-owners release another person's row lock. | T | M | UC-37, UC-38 |
| OND-39 | **Hide a row** — The app shall let an editor hide a row, and leave hidden rows out of tables, charts and exports. | T | M | UC-37 |
| OND-40 | **Delete a row** — The app shall let only the Tool Owner delete a row for good, and only a hidden one. | T | M | UC-37 |
| OND-50 | **Filter row of Insights** — The app shall apply the filter row of the Insights tab to every chart and table of the page. | T | S | UC-37 |
| OND-51 | **Set up the filter row** — The app shall let a person with the setup right choose a period column and up to 6 filter columns. | T | S | UC-37, UC-22 |
| OND-52 | **The filter setup in the page file** — The app shall save the filter setup with the page, and leave out a filter whose column is gone, with a note. | T | S | UC-37, UC-12 |
| OND-53 | **Period and filters** — The filter row shall offer year, quarter and month, then the chosen filters, and state how many rows count. | T | S | UC-37 |
| OND-54 | **Rows that pass** — The app shall count a row only when it is in the chosen period and passes every filter. | T | S | UC-37 |
| OND-55 | **Each viewer's own choice** — The app shall remember each viewer's filter choice for that person only. | T | S | UC-37, UC-26 |
| OND-56 | **A page without a filter setup** — The app shall show no filter row on a page without a filter setup. | T | M | UC-37 |
| OND-57 | **Currency filter** — The filter row shall filter a Currency column by one currency and by amount, without conversion. | T | S | UC-37 |
| OND-58 | **Currencies offered** — The currency filter shall offer the currencies found in the rows and start with the most frequent one. | T | S | UC-37 |
| OND-59 | **Invalid amount range** — The app shall not apply an amount range whose start is above its end, and shall show an error. | T | S | UC-37 |
| OND-60 | **Charts follow the currency filter** — The app shall show the charts of a Currency column in the currency chosen in the filter row. | T | S | UC-37 |
| OND-61 | **One main action per page** — A page shall show one main action and put its other actions in the ⋯ menu. | T | S | UC-37 |
| OND-62 | **Advice for large pages** — The app shall advise the Tool Owner to convert a page with more than 500 rows or 600 KB to row files. | T | S | UC-37 |
| OND-63 | **Live or Sample** — The app shall let each viewer switch a page between its real rows and sample rows, for that viewer only. | T | S | UC-37 |
| OND-64 | **Sample rows** — The app shall make 50 sample rows that fit the page's columns, the same rows each time. | T | S | UC-37 |
| OND-65 | **Sample is marked** — The app shall show a warning on every page and dashboard that shows sample rows. | T | S | UC-37, UC-38 |
| OND-66 | **Sample is never saved** — While a page shows sample rows, the app shall save nothing of that page to Git. | T | M | UC-37 |
| OND-67 | **Sample exports are marked** — The app shall mark each export of sample rows as sample data, in its file name and its content. | T | S | UC-37, UC-38 |
| OND-68 | **Export PDF** — The app shall offer the charts of a page or dashboard as a PDF to everyone who sees the page. | T | S | UC-37, UC-38 |
| OND-69 | **PDF choices** — The app shall let the person choose the charts, filters, page size, orientation and footer of the PDF. | T | S | UC-37, UC-38 |
| OND-70 | **PDF content** — The PDF shall show the charts as on screen in light colours, with no chart split over two pages and every row of a table. | T | S | UC-37, UC-38 |
| OND-71 | **PDF footer** — Each PDF page shall show the page name, the export time and the page number. | T | S | UC-37, UC-38 |
| OND-72 | **PDF in the desktop app and the browser** — The desktop app shall save the PDF where the person chooses; the web app shall open the browser's print dialog. | T | S | UC-37, UC-38 |
| OND-73 | **Who publishes** — The app shall let only the Tool Owner and the co-owners publish a page as an interactive HTML file. | T | S | UC-37 |
| OND-75 | **Sample is never published** — The app shall refuse to publish a page that shows sample rows. | T | M | UC-37 |
| OND-76 | **One published file** — The app shall write each publish of a page to the same file, chosen by the person. | T | S | UC-37 |
| OND-78 | **Publish on a schedule** — The app shall let a publisher set a daily or weekly publish on their computer. | T | S | UC-37 |
| OND-79 | **When a schedule runs** — The app shall run a schedule only while it is open, and run a missed publish once at the next start. | T | S | UC-37 |
| OND-90 | **Interactive HTML file** — The published file shall show the charts, filters and rows offline in any current browser, read only. | T | S | UC-37 |
| OND-91 | **Rows in the published file** — The published file shall hold only the rows that pass the publisher's filters, and never a hidden row. | T | M | UC-37 |
| OND-92 | **Published dashboard** — A published dashboard shall hold only the rows that its charts count. | T | M | UC-37 |
| OND-93 | **Header of the published file** — The published file shall name who published it, when, with which filters and how many rows. | T | S | UC-37 |
| OND-94 | **The published file is safe** — The published file shall reach no network, run only its own code and hold no token. | T | M | UC-37 |
| OND-95 | **Filters in the published file** — The filters of the published file shall offer only the values that the file holds. | T | S | UC-37 |
| OND-96 | **Filters of a scheduled publish** — A scheduled publish shall use the filters saved with the schedule. | T | S | UC-37 |
| OND-97 | **Use of the published file** — The published file shall offer tooltips, table views, drill-down and a list of its rows with search and export. | T | S | UC-37 |
| OND-98 | **Viewer built with the app** — The app shall build the viewer of published files itself, below 600 KB and without a network request. | I | S | UC-37 |
| OND-99 | **Warning before publishing** — The app shall state before each publish which rows the file holds and that anyone who gets the file can read them. | T | S | UC-37 |
| OND-100 | **Replace a value** — The app shall replace a value in all visible rows of a column after a preview of the changes. | T | S | UC-37 |
| OND-101 | **Replace is one change** — The app shall save a replace as one change, record it in each row's history and skip rows locked by others. | T | S | UC-37, UC-12 |
| OND-102 | **Right to replace** — The app shall offer Replace only to a person who may edit the rows. | T | S | UC-37 |
| OND-103 | **Excel template** — The app shall offer an Excel template of a page, with the rows shown or empty. | T | S | UC-37 |
| OND-104 | **Checks in the template** — The template shall check typed values in Excel by the type of each column. | T | S | UC-37 |
| OND-105 | **Upload Excel** — The app shall read an .xlsx or CSV file and show which rows it adds, updates or refuses before it saves. | T | S | UC-37 |
| OND-106 | **Upload saves valid rows** — The app shall save the valid rows of an upload as one change and leave out the rows with errors. | T | S | UC-37, UC-12 |
| OND-107 | **Upload limits** — The app shall refuse an upload above 10 MB, 5,000 rows in the sheet or 2,000 added or updated rows. | T | S | UC-37 |
| OND-108 | **Formulas in an upload** — The app shall store an uploaded text that a spreadsheet would run as a formula as plain text. | T | S | UC-37 |
| OND-132 | **Group and filter by column** — The app shall group the rows of a page by a column and filter them by the values of each column. | T | S | UC-37 |
| OND-120 | **Page file names** — The app shall name the file of a new page after the page and its ID. | T | M | UC-37, UC-38 |
| OND-121 | **Older app versions** — The app shall write a note to Git that tells older app versions to update. | T | M | UC-37 |
| OND-122 | **Both forms of file names** — The app shall read page files named with the page ID only and with the name and the ID. | T | M | UC-37, UC-12 |
| OND-123 | **Two files of one page** — When Git holds two files of one page, the app shall use the newer one and flag the other. | T | M | UC-37 |
| OND-124 | **Rename moves the file** — The app shall rename the file of a renamed page in the same commit. | T | M | UC-37, UC-38 |
| OND-125 | **Convert keeps the name** — The app shall give the folder of a converted page the name of its file. | T | S | UC-37 |
| OND-127 | **Where the file is now** — The app shall name the current path of a page file in its messages. | I | S | UC-37 |
| OND-128 | **Minimum version** — The app shall warn when the data repository needs a newer app version. | T | S | UC-37 |
| OND-129 | **Save during a rename** — The app shall move row files that were saved under an old page name into the page's folder. | T | M | UC-37 |
| OND-130 | **Delete removes every file** — Deleting a page shall delete every file and folder of that page in one commit. | T | M | UC-37, UC-38 |
| OND-131 | **The page ID is the identity** — The app shall identify a page by its ID in locks, menus, views and links. | I | C | UC-38 |
| OND-133 | **Older pages keep their files** — The app shall never move the file of a page made before the current file names. | T | M | UC-37, UC-38 |
| OND-134 | **Dashboard file names** — The app shall name the file of a dashboard's blocks after the page's own file. | T | M | UC-38 |
| OND-135 | **Delete the older copy** — The app shall let only the Tool Owner delete the older copy of a page, after it lists what is deleted. | T | M | UC-37, UC-38 |
| OND-136 | **Start from a file** — The app shall let a person make the columns and rows of a new page from an .xlsx or CSV file. | T | S | UC-37 |
| OND-137 | **Suggested columns** — The app shall suggest a name and type for each column of the file and let the person change both. | T | S | UC-37 |
| OND-138 | **Save a start from a file** — The app shall save the new columns and the valid rows as one change after a preview. | T | S | UC-37, UC-12 |
| OND-139 | **Right to start from a file** — The app shall offer Start from a file only on a page without columns and only with the setup right. | T | S | UC-37 |
| OND-140 | **New columns in an upload** — The app shall offer to add the columns of an uploaded file that the page does not have, with none ticked. | T | S | UC-37 |
| OND-141 | **Right to add columns** — The app shall let only a person with the setup right add columns with an upload. | T | S | UC-37 |
| OND-142 | **New columns meet Git** — The app shall refuse an upload that adds a column whose name was added in Git in the meantime. | T | S | UC-37 |
| OND-143 | **Published hours without names** — A published dashboard shall hold Time Writing hours only as totals without names, and hide each figure from fewer than 3 people, by default. | T | M | UC-37 |
| OND-144 | **Choices for published hours** — The app shall let the publisher include names, small groups or sample hours, with a warning in the file. | T | M | UC-37 |
| OND-145 | **Formula column** — The app shall offer a column that is computed for each row from the other columns and cannot be typed in. | T | M | UC-37 |
| OND-146 | **Formula language** — A formula shall use the operators, conditions and column names of an Excel-style formula, and follow a renamed column. | T | M | UC-37 |
| OND-147 | **Who writes formulas** — The app shall let only a person with the setup right change a formula, with a preview of the first 3 rows. | T | M | UC-37 |
| OND-148 | **Invalid formula** — The app shall refuse an invalid formula with the reason, and a formula above 1,000 characters. | T | M | UC-37 |
| OND-149 | **A row without a result** — The app shall show "—" with the reason for a row whose formula has no result. | T | M | UC-37 |
| OND-150 | **Computed values in use** — The app shall sort, filter, group, export and publish computed values like typed ones. | T | M | UC-37 |
| OND-151 | **Formula in the page file** — The app shall save only the formula, never its values, and keep a formula that it cannot compute. | T | M | UC-37 |
| OND-152 | **Date functions** — A formula shall offer the 7 date functions EDATE, EOMONTH, YEAR, MONTH, DAY, DATE and DATEDIF. | T | M | UC-37 |
| OND-160 | **Edit several rows** — The app shall let a person change up to 500 selected rows together: an owner any row, a contributor only the rows they added. | T | M | UC-41 |
| OND-161 | The app shall set one value per chosen field in every selected row, and an empty value shall clear the field; it shall refuse a value that does not fit the column and refuse to clear a required field. | T | M | UC-41 |
| OND-162 | The app shall save all changed rows in one save to Git and add one History entry to each changed row. | T | M | UC-41 |
| OND-163 | The app shall skip each selected row that, at save time, is hidden, locked by another person, not the person's to change or removed, and shall list each skipped row with its reason in Background jobs. | T | M | UC-41 |
| OND-201 | **Look up a value in another On-Demand page** — A formula shall look up a value in another shared page with XLOOKUP and VLOOKUP, and never read a hidden row or a private page. | T | S | UC-37 |
| OND-202 | **Number and text functions in a formula** — A formula shall offer 10 number functions and 12 text functions that work like the Excel functions of the same name. | T | M | UC-37 |
| OND-203 | **Choice functions in a formula** — A formula shall offer IFS, SWITCH, IFERROR and ISBLANK. | T | M | UC-37 |
| OND-204 | **Working-day functions in a formula** — A formula shall offer WEEKDAY, ISOWEEKNUM, NETWORKDAYS and WORKDAY, with Monday to Friday as working days. | T | M | UC-37 |
| OND-205 | **Totals from another On-Demand page** — A formula shall offer COUNTIFS, SUMIFS and AVERAGEIFS over another shared page, in less than 8 seconds for 5,000 rows over 5,000 rows. | T | M | UC-37 |
| OND-206 | **List of functions** — The Formula field shall list its 47 functions with what each one does and an example. | T | S | UC-37 |
| OND-207 | **Formula columns in charts** — The app shall offer Formula columns in charts, KPI cards and filters as columns of their result type. | T | M | UC-37, UC-38 |
| OND-208 | **Median** — The app shall offer the median of a Number or Currency column as a measure, except in pie, Pareto and stacked charts. | T | S | UC-37, UC-38 |
| OND-209 | **Row ID finds the rows on every page** — An upload shall find the rows by the column Row ID, and be refused when it cannot tell the row's ID from a page column named ID. | T | M | UC-37 |
| OND-210 | **Two columns of the same name** — An upload shall be refused when a header fits two columns of the page. | T | M | UC-37 |
| OND-211 | **The row limit at the save**: an upload shall be refused as a whole when the page in Git, with the new rows, has more than 5,000 rows. | T | M | UC-37 |
| OND-212 | **The same file adds its rows once** — The app shall add the rows of the same file only once, also after a retry. | T | M | UC-37 |
| OND-213 | **No work email in a published page** — A published file shall hold no work email address. | T | M | UC-37 |

### 5.37 Custom streams (STR) — UC-02, UC-08, UC-37

*Why: A new stream can be added without a change of the app, with one of the release rules the app already has.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| STR-02 | **Added streams everywhere** — The app shall show an added stream in every place that shows the built-in streams. | T | M | UC-08 |
| STR-03 | **Release rules** — The app shall offer six release rules for an added stream, each named after the stream that it follows. | T | M | UC-08 |
| STR-04 | **Feature matching** — The app shall let the Tool Owner set the matching, Epics and earlier names of an added stream. | T | S | UC-08 |
| STR-05 | **Check of the streams file** — The app shall use only the valid streams of the file in Git, up to 30, and name each refused one. | T | M | UC-02 |
| STR-06 | **Change a stream** — The app shall let the Tool Owner change, rename and remove an added stream, and keep its data. | T | M | UC-02 |
| STR-07 | **Right to change streams** — The app shall let only a person with the right change the streams, and refuse it while the roles are not loaded. | T | M | UC-22 |
| STR-08 | **Built-in connections are safe** — The app shall refuse a stream name that would take the connection of a built-in stream. | T | M | UC-02, UC-08 |
| STR-11 | **Shown names** — The app shall show DP as Digital Platform, CP as Clinical Platform and IOCC as Interoperability. | T | M | UC-08, UC-50 |
| STR-12 | **Stored keys** — The app shall keep the stored keys of the streams unchanged. | T | M | UC-08, UC-02 |
| STR-13 | **Names claim nothing** — A connection shall never belong to a stream because of the shown name of that stream. | T | M | UC-02, UC-08 |
| STR-14 | **Long names** — A long stream name shall wrap, or be cut with the full name in a tooltip. | T | S | UC-08 |
| STR-15 | **Service Platform** — The app shall show S&S IT as Service Platform. | T | M | UC-08, UC-50 |
| STR-16 | **Stream mapping** — Admin shall list each stream with its sources below it. | T | M | UC-02, UC-08 |
| STR-17 | **Add a stream** — The app shall let the Tool Owner add a stream that works like a built-in one. | T | M | UC-02 |
| STR-18 | **Choose the Epics** — The app shall let the Tool Owner pick the Epics of a stream from a list with search. | T | M | UC-02 |
| STR-19 | **IEN (Capabilities)** — The app shall show ECP as IEN (Capabilities). | T | M | UC-08, UC-50 |
| STR-20 | **One own source** — An added stream shall have one source of its own, and further sources only when the Tool Owner adds them. | T | S | UC-02 |
| STR-21 | **Duplicate a stream** — The app shall let the Tool Owner copy a stream under a new name, and warn that its releases count twice. | T | M | UC-02 |
| STR-22 | **Copy of Digital Platform** — A copy of Digital Platform shall read and count its releases as Digital Platform does. | T | M | UC-02, UC-08 |
| STR-23 | **Source of a copy** — The app shall add a connection of its own for the copy of an Azure DevOps stream. | T | M | UC-02 |
| STR-24 | **Removed data sets** — The app shall have no data sets Pedestal and DHFI, and keep their connections as ordinary ones. | T | M | UC-02 |
| STR-25 | **Epics of a copy** — A copy of Digital Platform shall use its own Epics and its own Epic for bulk creation. | T | M | UC-02 |
| STR-26 | **Look of a copy** — A copy of a built-in stream shall look like a built-in stream in Stream mapping. | T | M | UC-02 |
| STR-27 | **Counts of a copy** — The page of a copy of Digital Platform shall show the same count tiles as Digital Platform. | T | M | UC-02 |
| STR-28 | **Dates of a copy** — A copy of Digital Platform shall have its own bulk creation dates and milestone Sprints (default off). | T | M | UC-02 |
| STR-32 | **Source of the IEN counts** — The app shall let the Tool Owner choose whether IEN counts from Windchill exports, Epics or both (default Windchill). | T | M | UC-02 |
| STR-33 | **IEN from Epics** — With Epics as source, each closed Feature under a chosen Epic shall count as one completed release. | T | M | UC-02 |
| STR-34 | **IEN on Pulse Check** — Every count of IEN on Pulse Check shall use the chosen source. | T | M | UC-02 |
| STR-35 | **IEN from both** — With both sources, a release with the same project number shall count once. | T | M | UC-02 |
| STR-36 | **Source is named** — Pulse Check shall say from which source IEN counts. | T | S | UC-02 |
| STR-37 | **IEN on other pages** — My dashboard, the Monthly pack and the PI Review shall count IEN as Pulse Check does. | T | M | UC-02 |
| STR-42 | **Several sources** — The app shall let the Tool Owner give a stream up to 10 further sources. | T | M | UC-02 |
| STR-43 | **Sum of the sources** — The counts of a stream shall be the sum of its sources. | T | M | UC-02 |
| STR-44 | **Same release in two sources** — A release that is in two sources shall count once, by its name and number. | T | M | UC-02 |
| STR-45 | **Manual upload** — An uploaded file shall be able to be a source, and the Excel download shall name the type of each source. | T | M | UC-02 |
| STR-46 | **Source of two streams** — The app shall say when a source counts under two streams. | T | S | UC-02 |
| STR-47 | **Short form** — The form for a stream shall show its main fields and fold the others. | T | S | UC-02 |

### 5.38 Page builder (PGB) — UC-38

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| PGB-01 | **Page types** — An added page shall be a Table, a Table with Insights or a Dashboard. | T | M | UC-38 |
| PGB-02 | **Menu groups** — The app shall let the Tool Owner set for each menu group whether it accepts added pages and who co-owns it. | T | M | UC-38 |
| PGB-03 | **Menu layout file** — The app shall keep the menu layout in one file in Git and merge the changes of two people. | T | M | UC-38 |
| PGB-04 | **Menu follows the layout** — The menu, Home and the header shall follow the menu layout. | T | M | UC-38, UC-01 |
| PGB-05 | **Add a page** — The app shall let a person with the right add a page with a type, name, icon and group. | T | M | UC-38 |
| PGB-06 | **Own groups** — The app shall let the Tool Owner add, rename and move groups, and remove an empty one. | T | M | UC-38 |
| PGB-07 | **Edit a page** — The app shall let a person with the right change the name, icon, group and co-owners of an added page. | T | M | UC-38 |
| PGB-08 | **Rights of the Tool Owner** — The Tool Owner shall be able to change every group and every added page. | T | M | UC-38, UC-22 |
| PGB-09 | **Rights of a group co-owner** — A group co-owner shall be able to add and change the pages of their group, but not delete them. | T | M | UC-38 |
| PGB-10 | **Rights of a page co-owner** — A page co-owner shall be able to set up, fill and hide their page only. | T | M | UC-38 |
| PGB-11 | **Owner by work email** — The app shall recognise an owner by their work email, and allow no change while the roles are not loaded. | T | M | UC-38, UC-22 |
| PGB-12 | **Menu groups & pages** — Admin shall list all groups and added pages, with the person's own rights. | T | M | UC-38 |
| PGB-13 | **Older pages** — The app shall show a page from before the menu layout in On-Demand, with its content unchanged. | T | M | UC-38 |
| PGB-14 | **Emails of co-owners** — The menu layout shall hold no personal data other than the work emails of the co-owners. | I, T | S | UC-38 |
| PGB-15 | **Unique page name** — The name of a page shall be unique in the menu, whatever its case and spaces. | T | M | UC-38 |
| PGB-16 | **Name check** — The app shall refuse a page name that is in use, while it is typed. | T | M | UC-38 |
| PGB-17 | **Two pages of one name** — The app shall keep two pages that got the same name, show each with its group, and warn in Admin. | T | M | UC-38 |
| PGB-18 | **Pick co-owners** — The app shall let a person pick up to 50 co-owners from the people it knows. | T | M | UC-38 |
| PGB-19 | **Hide a page** — The app shall let an owner hide a page from the menu for everyone, and show it again. | T | M | UC-38 |
| PGB-20 | **Delete a page** — The app shall let only the Tool Owner delete a page. | T | M | UC-38 |
| PGB-21 | **Team members in the pickers** — The app shall offer the members of the Azure DevOps team as co-owners. | T | S | UC-38 |
| PGB-22 | **Choice of the type** — The app shall offer the four parts of a page as tick boxes and refuse a combination that does not work. | T | M | UC-38 |
| PGB-23 | **Page over a saved query** — A table page shall be able to show a saved Azure DevOps query, and keep only the reference to it. | T, I | M | UC-38 |
| PGB-24 | **Rows of a query page** — A query page shall read its rows with each viewer's own PAT, read only, up to 5,000 rows and 30 columns. | T | M | UC-38 |
| PGB-25 | **Insights of a query page** — The charts of a query page shall use the same rows as its table. | T | M | UC-38 |
| PGB-26 | **Fixed source** — The app shall not change a page between own rows and a query. | T | M | UC-38 |
| PGB-27 | **Check of the source** — The app shall show a page with an invalid query reference read only, with the reason. | T | M | UC-38 |
| PGB-28 | **Own query** — The app shall let a person type a query (WIQL) of up to 50,000 characters, check it and test it. | T | M | UC-38 |
| PGB-29 | **Own query in the file** — The page file shall keep an own query as text with its server and project, never a PAT or rows. | T | M | UC-38 |
| PGB-30 | **Run an own query** — The app shall run an own query read only, with each viewer's own PAT. | T | M | UC-38 |
| PGB-31 | **Change the query** — The app shall let an owner change the query of a query page. | T | M | UC-38 |
| PGB-32 | **Add page never hangs** — The Add page pop-up shall stay usable after a refused, failed or slow save. | T | M | UC-38 |
| PGB-33 | **Rights on tabs** — The app shall let a person change the tabs of a page only when they may change that page. | T | M | UC-38 |
| PGB-34 | **Add a tab** — The app shall let an owner add up to 8 tabs to a page, each a page of its own. | T | M | UC-38 |
| PGB-35 | **Change the tabs** — The app shall let an owner rename, order and remove the tabs of a page, and keep the page of a removed tab. | T | M | UC-38 |
| PGB-36 | **Add insights** — The app shall let a person add a chart to any page that they may change, from the page they are on. | T | M | UC-38 |
| PGB-37 | **Tabs in the page file** — The app shall keep the tabs in the page file and merge the changes of two people. | T | M | UC-38 |
| PGB-38 | **Lost tabs** — The app shall warn when an older app version dropped the tabs of a page, and offer to put them back. | T | M | UC-38 |
| PGB-39 | **Insights of Team Capacity** — The app shall let a person with the right add charts to Team Capacity, for everyone. | T | M | UC-38 |
| PGB-40 | **Button on Home** — The app shall let an owner give a page a button on Home. | T | S | UC-38 |
| PGB-44 | **Order of the groups** — The app shall let the Tool Owner change the order of all menu groups and go back to the default order. | T | M | UC-38 |
| PGB-45 | **Order of built-in pages** — The app shall let the Tool Owner change the order of the built-in pages of a group. | T | M | UC-38 |
| PGB-46 | **Tab pages in the list** — Admin shall list the page of a tab under the page that shows it. | T | S | UC-38 |
| PGB-47 | **Page renamed elsewhere** — The app shall show a page that someone else renamed with its new name, without a reload. | T | M | UC-38 |
| PGB-48 | **Lists in menu order** — The lists of groups and pages shall always open in the order of the menu. | T | M | UC-38 |
| PGB-49 | **Move a built-in page** — The app shall let the Tool Owner move a built-in page to another group. | T | M | UC-38 |
| PGB-50 | **Rename a built-in page** — The app shall let the Tool Owner give a built-in page another name in the menu, up to 40 characters. | T | S | UC-38 |
| PGB-51 | **Hide a built-in page** — The app shall let the Tool Owner hide a built-in page from the menu. | T | S | UC-38 |
| PGB-52 | **Remove a built-in group** — The app shall let the Tool Owner remove only the groups On-Demand and Other views, when they hold no added page. | T | S | UC-38 |
| PGB-90 | **My Playground** — The app shall give each person a menu group with private pages that only they see in the app. | T | M | UC-38 |
| PGB-91 | **Private pages in Git** — The app shall keep the private pages of a person in one file of their own in Git. | T | M | UC-38 |
| PGB-92 | **Types of private pages** — A private page shall be a table page of any type, but not a dashboard. | T | S | UC-38 |
| PGB-93 | **My Playground in Admin** — The app shall let the Tool Owner move and rename My Playground, but not see or change its pages. | T | S | UC-38 |
| PGB-94 | **My views moved** — The app shall turn each older own view into a private page, and delete the view only after it is saved. | T | M | UC-14 |
| PGB-95 | **No My views** — The app shall no longer offer own views in My settings. | T | S | UC-14 |
| PGB-96 | **View as and the sample** — The app shall show no private page in View as or with the sample data. | T | M | UC-38 |
| PGB-97 | **No shared page in My Playground** — The app shall not let a shared page move into My Playground, or a private page out of it. | T | S | UC-38 |
| PGB-98 | **Pages without a group** — The app shall show an added page whose menu group no longer exists in Data Insights. | T | M | UC-38 |
| PGB-41 | **Tabs on Team Capacity** — The app shall let the Tool Owner and the co-owners add up to 8 tabs to Team Capacity. | T | M | UC-38 |
| PGB-42 | **Tabs of Team Capacity in Git** — The app shall keep the added tabs of Team Capacity in Git and never lose one when two people save. | T | M | UC-38 |
| PGB-43 | **Co-owners of Team Capacity** — The app shall let only the Tool Owner name the co-owners of Team Capacity. | T | S | UC-38 |

### 5.39 On-Demand Dashboard pages (DSH) — UC-38

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| DSH-01 | **Dashboard page** — The app shall let a person with the right add a dashboard page to a menu group. | T | M | UC-38 |
| DSH-02 | **Layout** — A dashboard shall show its filters, its tiles and then its tabs with charts and tables. | T | M | UC-38 |
| DSH-03 | **Data of a block** — A block shall use a table page, the Time Writing hours, the Tool Validations lists or an Azure DevOps query. | T | M | UC-38 |
| DSH-04 | **No other data** — The app shall drop a block over any other kind of data, and say why. | T | M | UC-38 |
| DSH-05 | **Block** — A block shall be a tile, a chart or a table that counts, sums or averages one column. | T | M | UC-38 |
| DSH-06 | **Charts and tables** — Charts shall offer a table view, and tables shall offer a total and an export. | T | M | UC-38 |
| DSH-07 | **Filters** — A dashboard shall filter by year, quarter and month, and by up to 6 own filters. | T | M | UC-38 |
| DSH-08 | **Dashboard file** — The app shall keep each dashboard in one file in Git, with up to 40 blocks and 10 tabs. | T | M | UC-38 |
| DSH-09 | **Who builds** — The app shall let only the co-owners and the people with the right build a dashboard. | T | M | UC-38, UC-22 |
| DSH-10 | **Block without data** — A block without data shall say so, and never stop the other blocks. | T | M | UC-38 |
| DSH-11 | **Remembered choices** — The app shall remember the tab, period and filters of each person. | T | S | UC-38, UC-26 |
| DSH-12 | **Results** — The result of each change shall appear in Background jobs, with Retry after a failure. | T | M | UC-38 |
| DSH-13 | **Compact page** — A dashboard shall show one main action and keep the others in its menu ⋯. | T | S | UC-38 |
| DSH-14 | **Export with a total** — The export of a summary table shall hold all rows and the total. | T | S | UC-38 |
| DSH-15 | **Copy a block** — The app shall let a builder copy a block within a dashboard or to another one. | T | S | UC-38 |
| DSH-16 | **Time Writing hours** — The app shall offer the planned and booked hours as Team Capacity counts them as data for a block. | T | S | UC-38, UC-22 |
| DSH-17 | **Queries of the app** — The app shall offer each query that it already reads as data for a block. | T | S | UC-38 |
| DSH-18 | **Add a query** — The app shall let a builder add up to 10 saved Azure DevOps queries to a dashboard. | T | S | UC-38 |
| DSH-19 | **Read with your own PAT** — An added query shall be read with the PAT of each viewer, read only, and its rows never saved. | T | S | UC-38 |
| DSH-20 | **Fields of a query** — The columns of a query shall become fields with a fitting type, and people shall show by name, never by email. | T | S | UC-38 |
| DSH-21 | **Caps** — A query shall give at most 5,000 rows and 30 columns, and the block shall say when it is cut. | T | S | UC-38 |
| DSH-22 | **When a query is read** — The app shall read added queries when the dashboard opens and on Refresh, never by itself. | T | S | UC-38 |
| DSH-23 | **Rights to read** — A block shall show data only to a person who may see its source, and say why else. | T | S | UC-38, UC-22 |

### 5.40 Chart options (CHT) — UC-37, UC-38

The options are one implementation for the Insights tab of the table pages (OND-11…OND-17) and the blocks of the On-Demand Dashboard pages (DSH-05, DSH-06): the same file fields, validation, aggregation, drawing and editor.

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| CHT-01 | **Bar chart** — A bar chart shall show horizontal bars or vertical columns, and may be stacked by a second column in up to 5 colours. | T | M | UC-37, UC-38 |
| CHT-02 | **Donut and KPI** — The app shall offer a donut with its total in the middle, and a KPI that shows one number. | T | M | UC-37, UC-38 |
| CHT-03 | **Dates in groups** — A chart shall group dates by day, week, month, quarter or year. | T | M | UC-37, UC-38 |
| CHT-04 | **Top values** — A chart shall show all values, or the top 5, 10, 15 or 20 with the rest as "Other". | T | M | UC-37, UC-38 |
| CHT-05 | **Running total** — A bar or line chart shall be able to show a running total of a count or a sum. | T | S | UC-37, UC-38 |
| CHT-06 | **Percent of total** — A chart shall be able to show each value as a share of the total. | T | S | UC-37, UC-38 |
| CHT-07 | **More measures** — A chart shall offer Minimum, Maximum, Median and Distinct count besides Count, Sum and Average. | T | M | UC-37, UC-38 |
| CHT-08 | **Target line** — A chart with a value axis shall be able to show a target line with a label. | T | S | UC-37, UC-38 |
| CHT-09 | **Colour per value** — The app shall let an owner give a value one colour in every chart of the page, for everyone. | T | S | UC-37, UC-38 |
| CHT-10 | **Rows behind a number** — The app shall list the rows behind a bar, slice or point when the person clicks it. | T | M | UC-37, UC-38 |
| CHT-11 | **Chart width** — The app shall show a chart at half width by default, and at full width on a narrow screen. | T | S | UC-37, UC-38 |
| CHT-12 | **Pareto** — The app shall offer a Pareto chart with the cumulative share and a line at 80 %. | T | M | UC-37, UC-38 |
| CHT-13 | **Chart options in the file** — The app shall save only the options that differ from the default, and leave out an option that it does not know. | T | M | UC-37, UC-38 |
| CHT-14 | **Options that fit** — The chart editor shall show only the options that the chosen chart type takes. | T | S | UC-37, UC-38 |
| CHT-15 | **Width choices** — A chart shall take one third, half, two thirds or the full width. | T | S | UC-37, UC-38 |
| CHT-16 | **Height choices** — A chart shall take a small, medium or large height, and draw itself to fit. | T | S | UC-37, UC-38 |
| CHT-17 | **Size for everyone** — The app shall let an owner set the size of a chart for everyone. | T | S | UC-37, UC-38 |
| CHT-18 | **Each viewer's own size** — The app shall let each viewer change the size of a chart for themselves and go back to the default. | T | S | UC-37, UC-38 |
| CHT-19 | **Size of built-in charts** — The app shall let a person with the right save the size of a built-in chart for everyone. | T | S | UC-09, UC-37 |
| CHT-22 | **Sizes in the file** — The app shall save the size of a chart as an option, and ignore a size that it does not know. | T | S | UC-37, UC-38 |
| CHT-23 | **Long labels** — A chart shall wrap a long label to at most 2 lines and show the full text as a tooltip. | T | M | UC-09, UC-37, UC-38 |
| CHT-24 | **Axis names** — The app shall let an owner name the axes of a chart, up to 60 characters each. | T | S | UC-37, UC-38 |
| CHT-25 | **Short chart header** — A chart shall show only its title, ⓘ and a "Filtered" mark in its header, and keep warnings visible. | T | S | UC-37, UC-38 |
| CHT-26 | **Hide the title** — The app shall let an owner hide the title of a chart, and keep it for screen readers. | T | S | UC-37, UC-38 |
| CHT-27 | **Hide an axis** — The app shall let an owner hide each axis and each axis name. | T | S | UC-37, UC-38 |
| CHT-28 | **Data labels** — The app shall let an owner choose the content, position and number format of the data labels. | T | S | UC-37, UC-38 |
| CHT-29 | **Labels fit** — Data labels shall never overlap or leave the chart. | T | S | UC-37, UC-38 |
| CHT-30 | **Data table under a chart** — The app shall let an owner show the numbers of a chart in a table below it. | T | S | UC-37, UC-38 |
| CHT-31 | **Gridlines** — The app shall let an owner show major and minor gridlines in both directions. | T | S | UC-37, UC-38 |
| CHT-32 | **Legend** — The app shall let an owner place the legend above, below, left or right of the chart, or hide it. | T | S | UC-37, UC-38 |
| CHT-33 | **Trendline** — The app shall be able to draw a linear trendline for each series of a bar or line chart. | T | S | UC-37, UC-38 |
| CHT-34 | **Who sets the elements** — The app shall let only an owner or builder change the elements of a chart, for everyone. | T | S | UC-37, UC-38 |
| CHT-35 | **Elements in the file** — The app shall save only the chart elements that differ from the default, and ignore unknown ones. | T | S | UC-37, UC-38 |
| CHT-36 | **KPI cards** — The Insights tab shall show its KPIs as a row of cards above the charts. | T | S | UC-37 |
| CHT-37 | **KPI as card or panel** — The app shall let an owner show a KPI as a card or as a panel, and never cut its number. | T | S | UC-37 |
| CHT-38 | **Preview beside the form** — The chart editor shall show a live preview beside its form, or below it on a narrow screen. | T | S | UC-37, UC-38 |
| CHT-39 | **Type behind ⓘ** — A chart shall name its type behind ⓘ and not above its title. | T | S | UC-37, UC-38 |
| CHT-40 | **Grouped bars** — A bar chart with a second column shall show its bars stacked or side by side. | T | S | UC-37, UC-38 |
| CHT-41 | **Own colours** — The app shall let an owner choose any colour for a value, by picker or as #rrggbb. | T | S | UC-37, UC-38 |
| CHT-42 | **Contrast of own colours** — The app shall warn when an own colour has a contrast below 3 : 1 with the background. | T | S | UC-37, UC-38 |
| CHT-43 | **Chart grid** — The app shall place charts on a grid of 12 columns on which they never overlap. | T | S | UC-37, UC-38 |
| CHT-44 | **Older sizes** — The app shall draw a chart with an older size as before. | T | S | UC-37, UC-38 |
| CHT-45 | **Smallest sizes** — The app shall keep a KPI at 2 × 3, a chart at 3 × 5 and a table at 4 × 4 grid cells or larger. | T | S | UC-37, UC-38 |
| CHT-46 | **Narrow screens** — On a screen below 720 px the app shall show the charts below each other at full width. | T | S | UC-37, UC-38 |
| CHT-47 | **Move a chart** — The app shall let an owner move a chart with the mouse or the keyboard, for everyone. | T | S | UC-37, UC-38 |
| CHT-48 | **Viewers do not move charts** — The app shall let a viewer resize a chart for themselves, but not move it. | T | S | UC-09, UC-37, UC-38 |
| CHT-49 | **Resize in steps** — The app shall resize a chart in whole columns and rows, and show the size while it changes. | T | S | UC-37, UC-38 |
| CHT-50 | **Places in the file** — The app shall save the place of a chart only once it was arranged, and correct a place outside the grid. | T | S | UC-37, UC-38 |
| CHT-51 | **KPI cards on the grid** — KPI cards shall stand above the charts, four in a row by default. | T | S | UC-37 |
| CHT-52 | **Size of a KPI card** — The app shall let an owner set the size of a KPI card for everyone, and a viewer for themselves. | T | S | UC-37 |
| CHT-53 | **Header of a KPI card** — A KPI card shall show its title, ⓘ and marks in one row. | T | S | UC-37 |
| CHT-54 | **Number of a KPI card** — The number of a KPI card shall grow with the card, from 20 to 72 px. | T | S | UC-37 |
| CHT-55 | **Match heights** — The app shall let an owner give all charts of a row the same height in one step. | T | S | UC-37, UC-38 |
| CHT-56 | **Panels fill their rows** — A chart panel shall fill the rows of the grid that it takes. | T | S | UC-37, UC-38 |
| CHT-60 | **Narrative** — The app shall offer a panel that describes a measure in plain sentences, made in the browser without AI. | T | M | UC-37, UC-38 |
| CHT-61 | **Automatic sentences** — A narrative shall be able to state the total, the highest and lowest category, and the values above or below a limit. | T | M | UC-37, UC-38 |
| CHT-62 | **Change to the previous period** — A narrative shall be able to compare the latest period with the one before and name the biggest change. | T | M | UC-37, UC-38 |
| CHT-63 | **Rules of a narrative** — A narrative shall take up to 20 rules that show a sentence when a condition is met. | T | M | UC-37, UC-38 |
| CHT-64 | **Placeholders** — A rule's sentence shall take placeholders for numbers and names, and put them in as text. | T | M | UC-37, UC-38 |
| CHT-65 | **Look of a narrative** — A narrative shall show its sentences as a list, and mark each tone with a colour, an icon and a word. | T | M | UC-37, UC-38 |
| CHT-66 | **Narrative editor** — The chart editor shall check each rule of a narrative and say what is missing before it saves. | T | M | UC-37, UC-38 |
| CHT-67 | **Narrative in exports** — The PDF and the published file shall show the same narrative as the page. | T | S | UC-37, UC-38 |
| CHT-68 | **Narrative in the file** — The app shall save a narrative with its page and leave out each part that it does not know. | T | M | UC-37, UC-38 |
| CHT-69 | **Narrative is text only** — A narrative shall show names and sentences as text, never as markup. | T | M | UC-37, UC-38 |
| CHT-70 | **Tabs of the chart editor** — The chart editor shall sort its fields into tabs and show only the tabs that the chart type needs. | T | S | UC-37, UC-38 |
| CHT-71 | **Changes per tab** — Each tab of the chart editor shall show how many of its settings differ from the default. | T | S | UC-37, UC-38 |
| CHT-72 | **Errors per tab** — The chart editor shall mark each tab with an invalid field and open the first one on Save. | T | S | UC-37, UC-38 |
| CHT-73 | **Buttons in view** — The preview and the buttons of the chart editor shall stay in view while the form scrolls. | T | S | UC-37, UC-38 |
| CHT-74 | **Pivot table** — The app shall offer a pivot table with up to 3 row fields and 2 column fields. | T | S | UC-37, UC-38 |
| CHT-75 | **Subtotals** — A pivot table shall show a subtotal for each group and a total for the rows and the columns. | T | S | UC-37, UC-38 |
| CHT-76 | **Correct totals** — A pivot table shall calculate each subtotal and total from its rows, each row counted once. | T | M | UC-37, UC-38 |
| CHT-77 | **Open and close groups** — A pivot table shall let the person open and close one group or all groups. | T | S | UC-37, UC-38 |
| CHT-78 | **Build a pivot table** — The chart editor shall let an owner add, order and remove the row and column fields of a pivot table. | T | S | UC-37, UC-38 |
| CHT-79 | **Pivot table in the file** — The app shall save the added pivot fields as options and leave older files unchanged. | T | M | UC-37, UC-38 |
| CHT-80 | **Rows behind a cell** — The app shall list the rows behind each number of a pivot table, and export the table. | T | S | UC-37, UC-38 |
| CHT-81 | **Limits of a pivot table** — A pivot table shall draw at most 2,000 numbers and say when it shows less than all; its export is complete. | T | S | UC-37, UC-38 |
| CHT-82 | **Look of a pivot table** — A pivot table shall follow the table rules of the UI standard. | T | C | UC-37, UC-38 |
| CHT-83 | **Name of the value** — The app shall let an owner name the measured value, up to 60 characters. | T | S | UC-37, UC-38 |
| CHT-84 | **Simple table** — The app shall offer a table that lists the rows with the chosen columns in the chosen order. | T | S | UC-37, UC-38 |
| CHT-85 | **Sort and limit of a Simple table** — A Simple table shall sort by a chosen column and show up to 10,000 rows. | T | S | UC-37, UC-38 |
| CHT-86 | **Use of a Simple table** — A Simple table shall offer search, filter, grouping and export. | T | S | UC-37, UC-38 |
| CHT-87 | **Simple table in the file** — The app shall save the columns, sort and limit of a Simple table with its page. | T | M | UC-37, UC-38 |
| CHT-88 | **Missing column** — A Simple table shall leave out a column that no longer exists and say so. | T | S | UC-37, UC-38 |
| CHT-89 | **Where a Simple table works** — The app shall offer the Simple table on every page with charts, but never for Time Writing hours. | T | S | UC-37, UC-38, UC-56 |
| CHT-90 | **100% stacked** — A bar chart shall be able to show each bar as 100 % with the share of each part. | T | S | UC-37, UC-38 |
| CHT-91 | **Area over time** — The app shall offer a filled area over the periods of a Date column, with up to 5 areas. | T | S | UC-37, UC-38 |
| CHT-92 | **Heatmap** — The app shall offer a heatmap of two columns whose numbers have a contrast of at least 4.5 : 1. | T | S | UC-37, UC-38 |
| CHT-93 | **Planned against actual** — The app shall offer a chart that compares a planned and an actual column for each category. | T | S | UC-37, UC-38 |
| CHT-94 | **Waterfall** — The app shall offer a waterfall chart that shows how the categories add up to the total. | T | S | UC-37, UC-38 |
| CHT-95 | **Histogram** — The app shall offer a histogram of a Number or Currency column with its median and at most 60 steps. | T | S | UC-37, UC-38 |


### 5.41 Tool Validations master list (TVL) — UC-39

*Why: One master list keeps a validated tool and its expiry once it is listed, whichever source it came from.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| TVL-01 | **Sources** — Tool Validations shall take its tools from up to 20 sources: Azure DevOps queries, Windchill exports and manual lists. | T | M | UC-39 |
| TVL-02 | **Master list file** — The app shall keep the master list in one file in Git, with up to 5,000 tools, and name each entry that it cannot use. | T | M | UC-39 |
| TVL-03 | **One entry per tool** — The app shall show the same tool and version from several sources as one entry. | T | M | UC-39 |
| TVL-04 | **Tools from the query** — The app shall update the master list from the Tool Validations query on each fetch. | T | M | UC-39 |
| TVL-05 | **Tools from other sources** — The app shall show what changes before a person merges another source into the master list. | T | M | UC-39 |
| TVL-06 | **Due date** — The due date of a tool shall be its own due date, else its validation date plus its validity period (default 24 months). | T | M | UC-39 |
| TVL-07 | **Field mapping** — The app shall let an owner map the fields of a source, and mark a mapping that it guessed. | T | M | UC-39 |
| TVL-08 | **Expiry list** — The Expiry list shall show the overdue tools, then those due soon, then those without a due date. | T | M | UC-39 |
| TVL-09 | **Days ahead** — The Expiry list shall show the tools due in the next N days (default 60), set for the team and by each person. | T | M | UC-39 |
| TVL-10 | **Master list** — The Master list shall show every tool with the team's columns, a status filter, a search and an export. | T | M | UC-39 |
| TVL-11 | **Who changes the list** — The app shall let only the Tool Owner and the co-owners of the list change it. | T | M | UC-22, UC-39 |
| TVL-12 | **Results of saves** — The app shall show the result of each save of the list in Background jobs, with Retry after a failure. | T | S | UC-39 |
| TVL-13 | **One source for the counts** — The month counts of Tool Validations shall come from the master list, on every page. | T | M | UC-08, UC-39 |
| TVL-14 | **Tabs of the page** — The Tool Validations page shall show the Expiry list, the Master list, the queries, each other source, the owners' tabs and Setup as tabs. | T | M | UC-39 |
| TVL-15 | **Own tabs** — The app shall let an owner add up to 10 own tabs to the page. | T | S | UC-39 |
| TVL-16 | **Change own tabs** — The app shall let an owner rename, move and remove an own tab, and keep its page unless the Tool Owner deletes it. | T | S | UC-39 |
| TVL-17 | **Rights on own tabs** — The owners of the list shall have the rights of a page co-owner on each own tab. | T | S | UC-22, UC-39 |
| TVL-18 | **Tools as data source** — The app shall offer the master list and the expiry list as data for dashboards. | T | S | UC-38, UC-26, UC-39 |
| TVL-19 | **Two queries** — Tool Validations shall read one query for the tools and one for the signed documents. | T | M | UC-08, UC-39 |
| TVL-20 | **Completion date** — The app shall let a person with the right choose the field that gives the completion date (default Changed Date). | T | M | UC-08 |
| TVL-21 | **Completed and Supported** — A tool shall count as Completed when its completion date is in the month, and as Supported when a Quality role signed one of its documents in the month. | T | M | UC-08 |
| TVL-22 | **Same counts everywhere** — The page, Pulse Check and the Monthly pack shall show the same counts of validations. | T | M | UC-08, UC-39 |
| TVL-23 | **Count tiles** — The page shall show the counts of the month as small tiles in its header row. | T | M | UC-39 |
| TVL-24 | **Existing page as tab** — The app shall let an owner add a hidden On-Demand page as a tab. | T | S | UC-39 |
| TVL-25 | **Co-owners of the tab pages** — The app shall make the co-owners of the list co-owners of each tab's page. | T | S | UC-22, UC-39 |
| TVL-26 | **Hide the expiry status** — A chart over the tools shall let its owner leave out the expiry status. | T | S | UC-38, UC-39 |
| TVL-27 | **Highlight bands** — The app shall let an owner set up to 10 colour bands by the days left. | T | S | UC-39 |
| TVL-28 | **Highlighted rows** — The lists shall mark each tool with the colour and the text of its band. | T | S | UC-39 |
| TVL-29 | **Validation date from Azure DevOps** — A tool from Azure DevOps shall take its validation date from the mapped field, else from its completion date. | T | M | UC-39 |
| TVL-30 | **Azure DevOps tools are locked** — The app shall let a person change only the notes of a tool that comes from Azure DevOps. | T | M | UC-39 |
| TVL-31 | **Query tabs** — The query tabs shall show every row and column of their query, and mark the documents of tools that are not in the list. | T | M | UC-08, UC-39 |
| TVL-32 | **Category of a source** — Each added source shall be a Tool List or Validation Documents, and only a Tool List shall add tools. | T | M | UC-39 |
| TVL-33 | **Roles of the queries** — Stream mapping shall name the two queries Tool List and Validation Documents. | T | M | UC-08, UC-39 |
| TVL-34 | **Fields from Azure DevOps** — The master list shall take the ID, user, state and type of a tool from Azure DevOps. | T | M | UC-39 |
| TVL-35 | **Current Month Status** — The app shall show for each tool whether it is Completed or Supported in the month. | T | M | UC-39 |
| TVL-36 | **One count function** — Every count of Tool Validations shall come from the Current Month Status. | T | M | UC-08, UC-39 |
| TVL-37 | **One tab per page** — A table page that is both a source and an own tab shall show as one tab. | T | M | UC-08 |
| TVL-38 | **New manual list** — The app shall let an owner create the table page of a manual list while adding the source. | T | S | UC-08 |
| TVL-39 | **Tool in no source** — The app shall remove a tool that no source holds any more, and name it before a merge. | T | M | UC-08, UC-39 |
| TVL-40 | **No tools by hand** — The app shall take tools from sources only. | T | M | UC-39 |
| TVL-41 | **Automatic merge** — The app shall add and update the tools of a changed source by itself, and never remove a tool in this way. | T | M | UC-39 |
| TVL-42 | **Guessed mapping** — The app shall not merge a source by itself until an owner confirms its mapping. | T | M | UC-39 |
| TVL-43 | **Failed merge** — The app shall run one merge at a time and offer Retry after a failed one. | T | M | UC-39 |
| TVL-44 | **Columns of the team** — The master list shall show the columns that the owners define, the same for everyone. | T | M | UC-39 |
| TVL-45 | **Change the columns** — The app shall let an owner add, change, move, hide and remove columns, up to 30. | T | M | UC-39 |
| TVL-46 | **Columns in the file** — The app shall keep the columns in the file of the master list, and older app versions shall refuse that file. | T | M | UC-39 |
| TVL-47 | **Map a source to the columns** — The app shall let an owner map a field of a source to each column that is not calculated. | T | M | UC-39 |
| TVL-48 | **Calculated columns** — The app shall calculate Upcoming PRR and Validation Status, and let an owner type another value. | T | M | UC-39 |
| TVL-49 | **List columns** — A list column shall accept only its listed values, and mark another value from a source. | T | M | UC-39 |
| TVL-50 | **Columns everywhere** — The table, its filters, its export and the dashboards shall follow the columns of the team. | T | S | UC-39, UC-38 |
| TVL-52 | **Views of a source tab** — A source tab shall offer the rows of the source and its setup as two views. | T | M | UC-39 |
| TVL-53 | **Views of the query tabs** — The tab Tool List [TFS] shall offer the views Table and Source. | T | M | UC-39 |
| TVL-54 | **Remembered tab** — The page shall open on the tab and view that the person used last. | T | M | UC-39 |
| TVL-55 | **Changed connection** — The app shall merge nothing when the tools come from another connection than before, until an owner confirms it. | T | M | UC-08, UC-39 |
| TVL-56 | **Older list** — The app shall take over the connection of an older list only when no tool would be lost. | T | M | UC-39 |
| TVL-57 | **Name of the built-in source** — The app shall show the built-in source as Tool List [TFS]. | T | S | UC-39 |
| TVL-58 | **A tab per source** — Each other source shall have its own tab with its own name. | T | M | UC-39 |
| TVL-59 | **Type of a column** — The app shall let an owner change the type of a column, and say how many values this clears. | T | M | UC-39 |
| TVL-60 | **Status without a due date** — A tool without a due date shall show Validation In-Progress when it comes from the Tool List [TFS], else Need Info. | T | M | UC-39 |
| TVL-61 | **Starting columns** — The starting set of 17 columns shall hold no list column. | T | M | UC-39 |
| TVL-62 | **Remove the value lists** — The app shall let an owner turn all list columns into text in one step. | T | M | UC-39 |
| TVL-63 | **Calculated columns are not mapped** — The app shall never fill a calculated column from a source. | T | M | UC-39 |
| TVL-64 | **Compact page** — The page shall show its controls on one line and its explanations behind ⓘ. | T | S | UC-39 |
| TVL-65 | **Start on overdue** — The Expiry list shall start with the overdue tools only. | T | M | UC-19 |
| TVL-76 | **View switch** — A source tab shall switch its views with a switch, not with a second row of tabs. | T | S | UC-02 |
| TVL-87 | **Working Page** — The app shall let a person enter the rows of a manual list on the view Working Page of its tab. | T | M | UC-39 |
| TVL-88 | **Preview before merge** — The tab of a Tool List source shall offer the views Preview before merge and Source Mapping. | T | M | UC-39 |

### 5.42 PI Review (PIR) — UC-40

*Why: The reviews of a PI are written in Azure DevOps discussions. The app collects them, gives a form to write them and makes the meeting slides.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| PIR-01 | **PI Review page** — The app shall show the Features of a chosen PI with their PI reviews and Discussions on the page PI Review. | T | M | UC-40 |
| PIR-02 | **PI picker** — The app shall list the PIs newest first and choose the PI whose dates hold today (UTC). | T | M | UC-40 |
| PIR-03 | **Features of the PI** — The app shall list the Features whose Iteration Path is in the chosen PI, without Removed Features, New Features and Features under the absence Epic. | T | M | UC-40 |
| PIR-04 | **Features table** — The app shall show each Feature with its ID, title, Epic, state, assignee, target date, Iteration and number of comments, with filters, search and export. | T | M | UC-40 |
| PIR-05 | **Feature drawer** — The app shall show a Feature's Discussion as plain text, newest first, up to 1,000 comments. | T | M | UC-40 |
| PIR-06 | **Read all Discussions** — The app shall read all unread Discussions of the PI as one background job, 6 at a time, and wait up to 60 seconds once per Feature when Azure DevOps limits requests. | T | M | UC-40 |
| PIR-07 | **Latest review** — The app shall use the newest review headed for the chosen PI as the Feature's review. | T | M | UC-40 |
| PIR-08 | **Comment split into fields** — The app shall split a comment at its headings into Struggles, Learnings and Move to next PI. | T | M | UC-40 |
| PIR-09 | **Review columns** — The app shall show the date, comment, Struggles, Learnings and Move to Next PI of the latest review in the Features table. | T | M | UC-40 |
| PIR-10 | **Latest review in the drawer** — The app shall show the latest review with its fields above the Discussion in the Feature drawer. | T | S | UC-40 |
| PIR-11 | **Keyword fallback** — When a comment has no heading, the app shall suggest its fields from keywords and mark them as suggested. | T | S | UC-40 |
| PIR-12 | **The team's review formats** — The app shall also read the team's own review headings, for any PI number, as review fields. | T | S | UC-40 |
| PIR-13 | **Write a review** — The app shall post a review of one Feature to its Discussion after the person fills in the required fields and confirms. | T | M | UC-40 |
| PIR-14 | **The review comment's format** — The app shall post a review as a nested list with every typed text escaped and only the tags ul, ol, li and p. | T | M | UC-40 |
| PIR-15 | **Advice and remarks** — The app shall read the Review meeting advice and the Additional Remarks from a review and show each in its own column. | T | M | UC-40 |
| PIR-16 | **Assigned to filter and search** — The app shall filter the Features table by assignee and search every shown column and the whole latest comment. | T | S | UC-40 |
| PIR-17 | **My PI Review** — The app shall list the Features of a PI assigned to the person, with the status and date of their own review. | T | M | UC-40 |
| PIR-18 | **Closing a Feature** — When a person closes one Feature, the app shall offer its PI review and close the Feature after the review is posted, or when the person chooses to close without it. | T | M | UC-40 |
| PIR-19 | **PI Review form setup** — The app shall read the review form from one shared file in Git and use the built-in form when the file does not exist. | T | M | UC-40 |
| PIR-20 | **The form follows the setup** — The app shall show, post and read back the review fields as the form setup defines them. | T | M | UC-40 |
| PIR-21 | **Setup checks** — The app shall refuse a form setup with an empty, repeated or unreadable heading and name the field. | T | M | UC-40 |
| PIR-22 | **Edit form** — The app shall let a person with the setup right add, change, order and remove review fields, up to 15 fields with 2 to 10 options each. | T | M | UC-40 |
| PIR-24 | **My PI Review's filters** — The app shall let a person with the right to post reviews show another person's Features on My PI Review. | T | M | UC-40 |
| PIR-25 | **The next PI from today's PI by the Azure DevOps dates** — The app shall suggest as next PI the dated PI that starts first after today's PI, and warn when it must use the PI number instead. | T | M | UC-40 |
| PIR-27 | **No learnings or struggles** — The app shall offer a tick box No Learnings and a tick box No Struggles, each of which posts "None" for its field. | T | M | UC-40 |
| PIR-28 | **The reviewed PI in the headings** — The app shall write the reviewed PI in the Learnings and Struggles headings. | T | M | UC-40 |
| PIR-30 | **⚙ PI Review Setup** — The app shall show a ⚙ to the review form setup on PI Review and My PI Review to each person with the setup right. | T | M | UC-40 |
| PIR-31 | **Review form page** — The app shall show the review form setup to a person with the setup right, and disable Edit with the reason when it cannot be saved. | T | M | UC-40 |
| PIR-32 | **A clean review form** — The app shall keep the explanations of the review form behind ⓘ and show labels, errors and warnings on the form. | T | S | UC-40 |
| PIR-33 | **PI Review starts from** — The app shall ignore comments written before the PI Review start date (default 21 Sep 2026) and leave out PIs that ended before it. | T | M | UC-40 |
| PIR-34 | **Edit review** — The app shall let a person replace their own newest review of the chosen PI, and no other person's review. | T | M | UC-40 |
| PIR-35 | **PI Review reads my own Features' Discussions when it opens** — When PI Review opens or the PI changes, the app shall read the Discussions of the person's own Features, 3 at a time. | T | M | UC-40 |
| PIR-36 | **One review for several Features** — The app shall let a person tick 2 or more Features on My PI Review and update their reviews in one pop-up. | T | M | UC-40 |
| PIR-37 | **The bulk review as one background job** — The app shall post a bulk review as one background job, 3 Features at a time, and continue when one Feature fails. | T | M | UC-40 |
| PIR-38 | **Updated reviews** — The app shall show the update date of a review that was changed after it was written. | T | S | UC-40 |
| PIR-39 | **Review action** — The app shall name the review action "Review…" until the person has their own review of the chosen PI. | T | S | UC-40 |
| PIR-40 | **Conduct PI Meeting** — The app shall build the PI Review Meeting of the chosen PI for a person with the right to conduct it. | T | M | UC-40 |
| PIR-41 | **The slides and their order** — The app shall build the meeting's slides in one saved order, with the title slide first and at most 12 table rows on a slide. | T | M | UC-40 |
| PIR-42 | **A static snapshot of the PI's reviews** — The app shall build the meeting from the reviews at build time and print the build date and time on it. | T | M | UC-40 |
| PIR-43 | **One safe, self-contained file** — The app shall write the meeting as one HTML file that makes no request and holds no token and no email address. | T | M | UC-40 |
| PIR-44 | **A Feature's slide** — The app shall show a Feature's facts and its review on the Feature slide. | T | M | UC-40 |
| PIR-45 | **The Summary and the Themes** — The app shall count the Features of the PI by review result on the Summary slide and list every Learning and Struggle on the Themes slides. | T | M | UC-40 |
| PIR-46 | **Presenting** — The meeting file shall show one slide at a time, by keyboard and by button, and print one slide per page. | T | M | UC-40 |
| PIR-47 | **Download and Git copy** — The app shall download each meeting and save a copy of up to 5 MB in the private data repository without replacing an earlier copy. | T | M | UC-40 |
| PIR-48 | **The review heading** — The app shall start each review of a Feature in a PI with "Feature Review for" and the PI. | T | M | UC-40 |
| PIR-49 | **Only a headed comment is a PI review, for its PI only** — The app shall count a comment as a review only for the PI named in its review heading. | T | M | UC-40 |
| PIR-50 | **Older reviews no longer count** — The app shall show a Feature without a headed review for the PI as Not reviewed. | T | M | UC-40 |
| PIR-51 | **Executive summary** — The app shall show per Epic the Features in the PI, closed, carried forward and ad-hoc. | T | M | UC-40 |
| PIR-52 | **PI-over-PI trend** — The app shall compare the closed, carried forward and ad-hoc Features and the actual hours with the previous PI, and mark a value above 1.5 times the previous one as a spike. | T | M | UC-40 |
| PIR-53 | **Repeat carry-overs** — The app shall list each Feature carried forward in at least the set number of PIs in a row (default 2). | T | M | UC-40 |
| PIR-54 | **Releases in the PI** — The app shall show the Completed and Supported releases of each chosen stream for the PI and each of its months. | T | M | UC-40 |
| PIR-55 | **Hours per Epic and Utilization** — The app shall show the actual hours per Epic with their share, totalling 100 %, and the team's utilization per month of the PI. | T | M | UC-40 |
| PIR-56 | **Trends, peaks and spikes** — The app shall show line charts of hours, closed Features and ad-hoc Features, and mark each value above 1.5 times the PI average. | T | M | UC-40 |
| PIR-57 | **Long-running Features** — The app shall list the open Features of the chosen streams that are older than the limit of their Epic (default 6 months). | T | M | UC-40 |
| PIR-58 | **Meeting presentation settings and the template** — The app shall let a person with the setup right change the meeting's settings and save them in Git for everyone. | T | M | UC-40 |
| PIR-59 | **Colours** — The app shall refuse an accent colour with a contrast to white below 4.5:1. | T | M | UC-40 |
| PIR-60 | **Review completion and Topics for discussion** — The app shall show the share of reviewed Features per Epic and the points to discuss per person. | T | M | UC-40 |
| PIR-61 | **Honest, safe executive slides** — When a figure cannot be worked out, the app shall show "—" with the reason. | T | M | UC-40 |
| PIR-62 | **Epic order and sortable tables** — The app shall order the Epics on every slide by the saved setting and let the presenter sort each executive table. | T | M | UC-40 |
| PIR-63 | **The Discussions read are those of the date in use, and a Discussion not read can be read again** — The app shall discard a read that is out of date and offer Retry after a read fails or takes more than 90 seconds. | T | M | UC-40 |
| PIR-64 | **Every slide a 16:9 page** — The app shall draw every slide on a fixed 16:9 page of 1280 × 720 pixels. | T | M | UC-40 |
| PIR-65 | **Nothing overflows a slide** — The app shall continue content that does not fit on further numbered slides. | T | M | UC-40 |
| PIR-66 | **Charts within the slide** — The app shall draw every chart inside the slide, with the same scale on each part of a split chart. | T | M | UC-40 |
| PIR-67 | **Print and PDF on 16:9 pages** — The meeting file shall print exactly one slide per page. | T | M | UC-40 |
| PIR-68 | **The Product Owner in the PI Review Meeting** — The app shall show an Epic's Product Owner by display name on the meeting's per-Epic tables. | T | M | UC-40 |
| PIR-69 | **Filter by Product Owner** — The app shall filter PI Review and Team Capacity by the Product Owner of the Epic. | T | M | UC-40 |
| PIR-70 | **The Product Owner may post the reviews of their Epics** — The app shall let the Product Owner of an Epic post reviews of the Epic's Features. | T | M | UC-40 |
| PIR-71 | **My Epics (as Product Owner)** — The app shall let a Product Owner list the Features of their own Epics on My PI Review. | T | M | UC-40 |
| PIR-75 | **Old-format reviews found, never counted** — The app shall mark a comment with at least two of the three old section headings as an old-format review and not count it. | T | M | UC-40 |
| PIR-76 | **Convert… edits the old comment into the review format** — The app shall let the author turn an old-format comment into a headed review, prefilled from its text. | T | M | UC-40 |
| PIR-77 | **Where old-format comments show, and only the author converts** — The app shall show old-format comments on both review pages and let only their author convert them. | T | M | UC-40 |
| PIR-78 | **Search Discussions… and the temporary switch** — The app shall search the read Discussions of the PI and list up to 500 comments, newest first. | T | S | UC-40 |
| PIR-81 | **Move sentence in an old comment** — The app shall read a sentence that says whether the Feature moves as the answer to Move to next PI. | T | M | UC-40 |
| PIR-80 | **Update review for N… decides on the Discussions as Azure DevOps holds them** — The app shall read the ticked Features' Discussions again before it decides to replace a review or post a new one. | T | M | UC-40 |
| PIR-82 | **The bulk review as a per-Feature grid** — The app shall show one row of review fields for each ticked Feature, and copy a value to all rows on request. | T | M | UC-40 |
| PIR-83 | **Each row starts from that Feature's review** — The app shall prefill each row with the Feature's latest review, the person's own review first. | T | M | UC-40 |
| PIR-84 | **Preview, then 3 writes at a time with Retry failed** — The app shall show for each row whether it is posted, replaced, unchanged or blocked, and offer to retry only the failed rows. | T | M | UC-40 |
| PIR-85 | **Long-running in months** — The app shall count a Feature as long-running when it was created more than the set number of months ago (1 to 120, default 6). | T | M | UC-40 |
| PIR-86 | **Teams** — The app shall keep up to 20 teams in presenting order, each with up to 50 Epics, and no Epic in two teams. | T | M | UC-40 |
| PIR-87 | **The Agenda slide** — When teams are set up, the app shall list them in order on an Agenda slide after the title. | T | M | UC-40 |
| PIR-88 | **The teams in the deck** — When teams are set up, the app shall name the team of each Feature in the meeting. | T | M | UC-40 |
| PIR-89 | **Setting up the teams** — The app shall let a person with the setup right add, change, order and remove teams. | T | M | UC-40 |
| PIR-90 | **Teams read tolerantly** — The app shall leave out a team it cannot read, name it in a note and still load the other settings. | T | M | UC-40 |
| PIR-91 | **Features moved to a later PI count in the PI they were in** — The app shall count a Feature in each PI that it was in while that PI ran, before it moved to a later PI. | T | M | UC-40 |
| PIR-92 | **"Moved to PI X"** — The app shall label a moved Feature with the PI it moved to. | T | M | UC-40 |
| PIR-93 | **Reading the history** — The app shall read the change history of candidate Features read only, 3 at a time, and say how many it could not check. | T | M | UC-40 |
| PIR-94 | **A moved Feature is carried forward** — The app shall count a Feature moved to a later PI once as carried forward. | T | M | UC-40 |
| PIR-95 | **Scope of the moved Features** — The app shall count moved Features only in the meeting, not on PI Review and My PI Review. | T | M | UC-40 |
| PIR-96 | **Teams in saved settings** — The app shall keep the saved key of the teams unchanged, so that earlier settings load. | T | M | UC-40 |
| PIR-97 | **General / Misc** — When it is included, the app shall show the Features of no team in a last team named General / Misc. | T | M | UC-40 |
| PIR-98 | **The four counts per team** — The app shall count per team the Features in the PI, created, closed and carried forward. | T | M | UC-40 |
| PIR-99 | **By Assigned To** — The app shall start each person's discussion topics on a new slide, with unassigned Features last. | T | M | UC-40 |
| PIR-100 | **Discussion colours** — The app shall show Learnings on light green and Struggles on light red, or in two set colours with a contrast of at least 4.5:1. | T | M | UC-40 |
| PIR-101 | **The Story review heading** — The app shall count a User Story comment as a Story review only when it is headed "Story Review for PI" with the PI. | T | M | UC-40 |
| PIR-102 | **Team on the Feature slide** — The app shall show the owner and each person with work under the Feature, with their hours in the PI. | T | M | UC-40 |
| PIR-103 | **Story reviews on the Feature slide** — The app shall show the Story reviews after the owner's review, reading at most 200 Story Discussions. | T | M | UC-40 |
| PIR-104 | **The title page** — The app shall show the set title fields on the title slide and leave out empty ones. | T | M | UC-40 |
| PIR-105 | **The footer** — The app shall show the slide number, the footer text and the organisation name on every slide except the title. | T | M | UC-40 |
| PIR-106 | **Rearrange and hide slides** — The app shall let a person with the setup right order, show and hide each kind of slide except the title. | T | M | UC-40 |
| PIR-107 | **The slides in Git, read tolerantly** — The app shall load a saved slide order with unknown or missing kinds and put new kinds at their default place. | T | M | UC-40 |
| PIR-108 | **Analytics: KPI cards first** — The app shall start every analytics slide with 2 to 4 KPI cards. | T | M | UC-40 |
| PIR-109 | **Analytics: chart beside table, nothing else** — The app shall show the chart on the left and its table on the right of an analytics slide. | T | M | UC-40 |
| PIR-125 | **Colour picker** — The app shall let the person choose the meeting's colours with a colour picker. | T | S | UC-40 |
| PIR-130 | **The bulk review as one table** — The app shall show every field of the review form for each Feature in the bulk table. | T | M | UC-40 |
| PIR-131 | **"No Learnings" and "No Struggles"** — The app shall restore the typed text when a person unticks No Learnings or No Struggles. | T | M | UC-40 |
| PIR-132 | **Each row preloaded from that Feature's review** — The app shall split a row's starting review into the fields of the form. | T | M | UC-40 |
| PIR-133 | **Apply to all… for a paragraph** — The app shall ask before Apply to all… replaces text already written in a row. | T | M | UC-40 |
| PIR-134 | **One way to update several reviews** — When 2 or more Features are ticked, the app shall offer only the bulk update and hide the review actions of the rows. | T | M | UC-40 |
| PIR-110 | **The meeting's PowerPoint template in Storage** — The app shall accept a .pptx template of up to 10 MB with at least 3 slides and without macros, and keep it only in the private data repository. | T | M | UC-40 |
| PIR-111 | **The three layouts and the placeholders** — The app shall use template slides 1, 2 and 3 for the title, the person divider and the Feature, and warn about an unknown placeholder. | T | M | UC-40 |
| PIR-112 | **Download .pptx** — The app shall download the same meeting as a PowerPoint file in the look of the template. | T | M | UC-40 |
| PIR-113 | **The placeholders filled** — The app shall fill each known placeholder with its value, without an email address or an ID of a person. | T | M | UC-40 |
| PIR-114 | **Every other slide in the template's look** — The app shall draw the other slides as PowerPoint text boxes and tables on the template's layout. | T | M | UC-40 |
| PIR-115 | **The footer of the deck** — The app shall show the slide number and the organisation name on every PowerPoint slide except the title. | T | M | UC-40 |
| PIR-116 | **Charts as tables** — The PowerPoint file shall show the figures of each chart as a table. | T | M | UC-40 |
| PIR-117 | **The discussion colours in the deck** — The app shall colour Learnings and Struggles in the PowerPoint file unless the template sets its own fill. | T | M | UC-40 |
| PIR-118 | **Without a template** — Without a stored template, the app shall build the PowerPoint file with a built-in template. | T | M | UC-40 |
| PIR-150 | **Hours before the cut-off from Historical hours** — The app shall take the hours of a month from Historical hours before the cut-off and from Azure DevOps after it, never from both. | T | M | UC-40 |
| PIR-151 | **The slide says where the hours come from** — The app shall state on each slide with Historical hours that it holds them and from which month Azure DevOps counts. | T | M | UC-40 |
| PIR-152 | **The Team line when the PI starts before the cut-off** — The app shall state on the Team line that only Historical hours mapped to the Feature count before the cut-off. | T | M | UC-40 |
| PIR-153 | **A month before the cut-off without Historical hours** — The app shall show "—" with the reason, never 0, for a month before the cut-off without Historical hours. | T | M | UC-40 |
| PIR-154 | **Utilization and trends over the same months** — The app shall work out utilization and the hours trend over the same months of the PI. | T | M | UC-40 |
| PIR-155 | **The previous PI the same way** — The app shall work out the previous PI's hours by the same rule as this PI's hours. | T | M | UC-40 |
| PIR-156 | **The .pptx the same** — The PowerPoint file shall show the same hours, notes and reasons as the HTML file. | T | M | UC-40 |
| PIR-157 | **Team hours from Historical hours mapped to a Feature** — The app shall count a historical row with a known Feature ID in that Feature's team hours. | T | M | UC-40 |
| PIR-158 | **Sections per person** — The app shall group the Feature slides by assignee, in name order, each Feature once. | T | M | UC-40 |
| PIR-159 | **The person divider in the .pptx** — The app shall draw the divider of a person from the second slide of the template. | T | M | UC-40 |
| PIR-160 | **The closing slide** — When a template has more than 3 slides, the app shall end the meeting with its last slide. | T | M | UC-40 |
| PIR-161 | **Releases attributed to an Epic** — The app shall link each release of the PI to an Epic through the Feature that matches its name. | T | M | UC-40 |
| PIR-162 | **Hours and the average per Epic** — The app shall show per Epic the average hours per release, to one decimal. | T | M | UC-40 |
| PIR-163 | **Releases per Epic slides** — The app shall show one slide per Epic with its releases, hours and average. | T | M | UC-40 |
| PIR-164 | **A long Releases per Epic table runs on** — The app shall continue a long Releases per Epic table on further numbered slides with the header repeated. | T | M | UC-40 |
| PIR-166 | **Sections per person without teams** — Without teams, the app shall build the same sections per person and name no team. | T | M | UC-40 |
| PIR-165 | **{ScrumMaster}** — The app shall fill {ScrumMaster} with the active Scrum Masters, or with the author when there is none. | T | M | UC-40 |
| PIR-167 | **The template's background in the HTML deck** — The HTML file shall show the template's backgrounds on the title, divider, Feature and closing slides. | T | M | UC-40 |
| PIR-168 | **The template's format on those four kinds** — The HTML file shall show the template's shapes, text styles and pictures on the title, divider, Feature and closing slides. | T | M | UC-40 |
| PIR-169 | **The template's footer on every slide of the HTML deck** — The HTML file shall place the footer where the template places it. | T | M | UC-40 |
| PIR-170 | **The template's pictures in the HTML deck** — The HTML file shall embed only PNG, JPEG and GIF pictures of the template, up to 512 KB each and 2 MB in total. | T | M | UC-40 |
| PIR-171 | **The same slides as the .pptx** — With a template, the HTML file shall hold the same slides in the same order as the PowerPoint file. | T | M | UC-40 |
| PIR-172 | **Without a template, or one that cannot be used** — When the template cannot be used, the app shall build the HTML file in its own look and say why. | T | M | UC-40 |
| PIR-173 | **Template content in the HTML deck is untrusted** — The app shall escape every text of the template and write no markup from it to the HTML file. | T | M | UC-40 |
| PIR-180 | **Who conducts the PI Review Meeting** — The app shall let only a person with the right to conduct build, arrange and download the whole meeting. | T | M | UC-40 |
| PIR-181 | **Review — what each person may see** — The app shall show a person without the lead rights only the slides of their own Features and Epics. | T | M | UC-40 |
| PIR-182 | **A stable identity for every slide** — The app shall identify each slide by its kind and object, so that a saved order fits a rebuilt meeting. | T | M | UC-40 |
| PIR-183 | **Kept for this PI's meeting** — The app shall save the slide order of a PI's meeting in Git for that PI only. | T | M | UC-40 |
| PIR-184 | **Features, people and kinds that change** — The app shall ignore saved slides that no longer exist and put new slides at their setup place. | T | M | UC-40 |
| PIR-185 | **Used everywhere** — The app shall use the PI's saved slide order on screen, in the HTML file and in the PowerPoint file. | T | M | UC-40 |
| PIR-186 | **Conduct — arrange and hide in the output** — The app shall let a person who conducts move, hide and show single slides of this PI's meeting. | T | M | UC-40 |
| PIR-187 | **Save arrangement to Git** — The app shall not replace a slide order that another person saved after the meeting was opened. | T | M | UC-40 |
| PIR-188 | **Download in Conduct** — The app shall download the meeting in the order shown in Conduct. | T | M | UC-40 |
| PIR-189 | **The slides on screen safely** — The app shall show each slide on screen isolated from the page, without scripts and without requests. | T | M | UC-40 |
| PIR-190 | **The Template check** — The app shall show for each used template slide what it recognised and which placeholders are unknown. | T | M | UC-40 |
| PIR-194 | **Editable values of the Review meeting advice** — The app shall let a person with the setup right set 2 to 10 advice values, each with the parts it shows. | T | M | UC-40 |
| PIR-195 | **The Feature slide shows only that part** — The app shall show on the Feature slide only the parts that the advice names, and no slide for a Feature reviewed offline. | T | M | UC-40 |
| PIR-196 | **{FeatureDescription} and {DefinitionOfDone}** — The app shall fill these placeholders from the Feature's Description and Acceptance Criteria, up to 3,000 characters. | T | M | UC-40 |
| PIR-197 | **{Field:Name}, {ReasonForNotCompletingFeature} and {ExpectedStatusAtPIClosure}** — The app shall fill these placeholders from the review form fields, the reason for moving and the Feature's state. | T | M | UC-40 |
| PIR-198 | **{ScrumMaster} names the Scrum Masters** — The app shall list each active Scrum Master once, by display name in alphabetical order. | T | M | UC-40 |
| PIR-199 | **Learnings and Struggles per person** — The app shall show the Learnings and Struggles of each person on at most 2 slides. | T | M | UC-40 |
| PIR-200 | **Saved Meeting presentation settings are stored in full** — The app shall write every meeting setting with its value to Git, so that a new default does not change a saved setup. | T | S | UC-21 |
| PIR-201 | **Learnings and Struggles per person as a table** — The app shall show each point with the titles of its Features in one table per person. | T | M | UC-40 |
| PIR-202 | **Points of similar wording are one point** — The app shall join two points of a person when their wording is at least 80 % alike and their numbers and negations are the same. | T | M | UC-40 |
| PIR-203 | **The per-person slides take the place of the Feature slides** — The app shall hide the Feature slides by default and show the Learnings and Struggles per person instead. | T | M | UC-40 |
| PIR-204 | **The Risks slide** — The app shall list the open risks that name a Feature of the PI or no Feature, with at most 5 fields. | T | M | UC-40 |
| PIR-205 | **No request for a Discussion without comments** — The app shall not request the Discussion of a Feature whose comment count is 0. | T | M | UC-40 |
| PIR-206 | **Repeat carry-overs over a set number of PIs, and long-running Features** — The app shall list each repeated carry-over (2 to 8 PIs in a row) and each long-running Feature once, with the reason it is listed. | T | M | UC-40 |
| PIR-207 | **Assigned To on the risk slides** — The app shall show the assignee on the Repeat carry-overs and Long-running Features slides. | T | M | UC-40 |
| PIR-208 | **Releases in the PI reads the Windchill exports** — The app shall count the releases of a Windchill stream in the meeting as Pulse Check counts them. | T | M | UC-40 |
| PIR-209 | **Content / Model Releases counts in the meeting as on its page; one count per document** — The app shall count the Content / Model Releases of both sources over the PI, each release once. | T | M | UC-40 |
| PIR-210 | **No Release Classification for a Windchill row** — The app shall show "—" as Release Classification of a Windchill stream. | T | M | UC-40 |
| PIR-211 | **My PI Review's State filter** — The app shall filter My PI Review by the states of the listed Features. | T | M | UC-40 |
| PIR-212 | **My PI Review's review filter** — The app shall filter My PI Review by review status. | T | M | UC-40 |
| PIR-213 | **My PI Review's top: a short intro, the switch at the top, the help in ⓘ Info** — The app shall introduce My PI Review with one sentence and keep the other help behind ⓘ. | T | M | UC-40 |
| PIR-214 | **PI review reminder: the pop-up when the tool is opened** — When a review is due, the app shall show the person once per start how many Features they still have to review and when the PI closes. | T | M | UC-40 |
| PIR-215 | **PI review reminder: the notice on every page** — While a review is due, the app shall show the reminder on every page until the last review is written or the reminder period ends. | T | M | UC-40 |
| PIR-216 | **PI review reminder: who, which PI, which count** — The app shall remind only a person who has assigned Features without their own review in the PI. | T | M | UC-40 |
| PIR-217 | **PI review reminder: the days, set by the Admin of PI Review** — The app shall start the reminder a set number of days before the PI ends (1 to 60, default 10). | T | M | UC-14, UC-40 |
| PIR-218 | **PI Review meeting date per PI** — The app shall let a person with the setup right set one meeting date for each PI. | T | M | UC-14, UC-40 |
| PIR-219 | **The reminder runs until the day before the meeting, with both dates** — When a PI has a meeting date, the app shall remind until the day before the meeting and show both dates. | T | M | UC-40 |
| PIR-220 | **Which Features move after the meeting** — After the meeting date, the app shall find the person's Features whose review says they move to the next PI. | T | M | UC-40 |
| PIR-221 | **Ask first, then move** — The app shall move no Feature to its next PI before the person confirms the list. | T | M | UC-40 |
| PIR-222 | **The move** — The app shall move each confirmed Feature and its open User Stories to the next PI, and leave the User Stories when the Feature fails. | T | M | UC-40 |
| PIR-223 | **PI Review → Summary: the tab and one row per person** — The app shall show for each person the number of Features, reviewed, pending and not read, and the completion in percent. | T | M | UC-40 |
| PIR-224 | **PI Review → Summary: the KPI tiles and the data it uses** — The app shall show the review completion of the PI, the people with pending reviews and the days to the meeting. | T | M | UC-40 |
| PIR-225 | **PI Review → Summary: charts** — The app shall let a person who may build dashboards add charts to the Summary. | T | M | UC-40 |
| PIR-226 | **PI Review → Summary: its chart file and read-only use** — The app shall save the Summary's charts in Git without names, reviews or figures. | T | M | UC-40 |
| PIR-227 | **The Tools slides** — The app shall show the tool validations on at most 2 slides, with up to 8 overdue or expiring tools. | T | M | UC-40 |
| PIR-228 | **The Tools slide's data: read only, a snapshot** — The app shall read the tool validations for the meeting from Git and change nothing there. | T | M | UC-40 |
| PIR-229 | **The Tools slides: total, per source, completed in the PI** — The app shall show the number of tools in total and per source, and the validations completed in the PI. | T | M | UC-40 |
| PIR-230 | **Scrum Master completion pop-up: who and when** — The app shall show the completion pop-up to the Scrum Master, Admin and Tool Owner once a day on the last 3 weekdays before the meeting. | T | M | UC-40 |
| PIR-231 | **Scrum Master completion pop-up: what it shows** — The app shall show the completion in percent and the number of Features not reviewed per person. | T | M | UC-40 |
| PIR-232 | **Scrum Master completion pop-up: the figures and the reads** — The app shall open the completion pop-up only when the review status of every Feature is known. | T | M | UC-40 |
| PIR-233 | **One start pop-up at a time** — The app shall show the completion, reminder and move pop-ups one after the other. | T | M | UC-40 |
| PIR-234 | **Confirm the Agenda and the teams before the full deck is built** — The app shall ask the person to check the Agenda and the teams before it builds the whole meeting. | T | M | UC-40 |
| PIR-235 | **What the confirmation shows** — The confirmation shall show the teams with their Epics and Features, and the Epics in no team. | T | M | UC-40 |
| PIR-236 | **The confirmation without teams, and a hidden Agenda** — The confirmation shall say when no team is set up or the Agenda is hidden, and still let the person continue. | T | M | UC-40 |
| PIR-237 | **The actions of the confirmation** — The confirmation shall build the meeting on Continue and nothing on Cancel. | T | M | UC-40 |
| PIR-238 | **The confirmation reads the moved Features first** — The confirmation shall read the moved Features before it shows the counts per team. | T | M | UC-40 |
| PIR-239 | **Repeat carry-overs: the Epics that count** — The app shall let a person with the setup right choose up to 200 Epics that count for Repeat carry-overs. | T | M | UC-40 |
| PIR-240 | **Repeat carry-overs: the Features tagged as no carry-over** — The app shall leave a Feature with the set tag out of Repeat carry-overs. | T | M | UC-40 |
| PIR-241 | **Repeat carry-overs says what was left out** — The app shall state on the slide how many Features were left out by Epic and by tag. | T | M | UC-40 |
| PIR-242 | **Releases in the PI: Completed, Supported and each month** — The app shall count each release once over the PI, in its first month, so that the months add up to the total. | T | M | UC-40 |
| PIR-243 | **Which month of the PI a release belongs to** — The app shall count a month in the PI that holds its 15th day. | T | M | UC-40 |
| PIR-244 | **Supported per stream** — The app shall count the Supported releases of a stream as its Release page does, and show "—" with the reason for a stream without them. | T | M | UC-40 |
| PIR-245 | **The Releases in the PI slide** — The app shall show the completed releases per stream as a chart above a table of all counts. | T | M | UC-40 |
| PIR-246 | **Topics for discussion: only the Features to Discuss during Meeting** — The app shall take the topics only from reviews whose advice shows Learnings or Struggles. | T | M | UC-40 |
| PIR-247 | **Topics for discussion: one page per person, the points grouped** — The app shall list each person's topics in one table with similar points joined. | T | M | UC-40 |
| PIR-248 | **Each stream's breakdown by its own category** — The app shall break down the Completed releases of a stream by that stream's own category. | T | M | UC-40 |
| PIR-255 | **The team's actions in the PI Review Meeting** — The app shall add question slides with an action, up to 3 focus areas and an action list to the whole meeting. | T | M | UC-40 |
| PIR-256 | **The action slides in the arrangement** — The app shall let a person who conducts move and hide each action slide. | T | M | UC-40 |
| PIR-257 | **The actions kept in the same file per PI** — The app shall keep the actions of a PI in one file in Git and never overwrite a file it could not read. | T | M | UC-40 |
| PIR-258 | **Who writes the actions** — The app shall let only a person who conducts the whole meeting write actions, up to 50 per PI. | T | M | UC-40 |
| PIR-376 | **No second review after a lost answer** — The app shall post no bulk review to a Feature that has a newer review by the same person than the pop-up showed. | T | M | UC-40 |
| PIR-377 | **Another person's review is not copied** — The app shall not write a bulk row that starts from another person's review and has no change. | T | M | UC-40 |
| PIR-378 | **Convert… loses no line** — The app shall keep every line of an old comment in the converted review. | T | M | UC-40 |
| PIR-259 | **Save actions to Git** — The app shall merge the person's actions with the actions saved by others before it writes them to Git. | T | M | UC-40 |
| PIR-260 | **The downloads and the copy in Git carry the actions** — The downloaded files and the Git copy of the meeting shall hold the actions. | T | M | UC-40 |
| PIR-261 | **PI Review Testing retired** — The app shall open PI Review for a saved link to the removed page PI Review Testing. | T | M | UC-40 |
| PIR-262 | **Risks, improvements and AI initiatives in the meeting** — The app shall list up to 6 open improvements and up to 6 open AI initiatives in the meeting. | T | M | UC-40 |
| PIR-270 | **A divider per team in the sections per person** — The app shall show one divider before the first person of each team when the Team dividers slides are hidden. | T | M | UC-40 |
| PIR-271 | **What a team divider in the sections per person shows** — The divider shall name the team, its Epics and its people. | T | M | UC-40 |
| PIR-272 | **Setting: Show the counts on team dividers** — The app shall show the four counts on the team dividers only when the setting is on (off by default). | T | M | UC-40 |
| PIR-273 | **The team divider in the .pptx and in the template's look** — The app shall draw a team divider as its own slide, not from the person slide of the template. | T | M | UC-40 |
| PIR-274 | **Team dividers in the Slides list, Conduct and a scoped Review** — The app shall move and hide a team divider together with the person section it stands in. | T | M | UC-40 |
| PIR-275 | **General / Misc is optional in the PI Review Meeting** — The app shall include General / Misc in the meeting only when the setup says so (off by default). | T | M | UC-40 |
| PIR-276 | **What is left out when General / Misc is not included, and what stays visible** — The app shall leave the Features of no team out of the meeting's lists and counts, but keep their Learnings and Struggles. | T | M | UC-40 |
| PIR-277 | **Setting: Include General / Misc** — The app shall let a person with the setup right include General / Misc, and keep its name and Epics while it is off. | T | M | UC-40 |
| PIR-278 | **Where General / Misc is used when it is not included** — The app shall apply the General / Misc setting in the same way on every slide and in both files. | T | M | UC-40 |
| PIR-279 | **Features per team as a pie chart** — The app shall show the share of Features per team as a pie chart when at least 2 teams have Features. | T | M | UC-40 |
| PIR-280 | **The tick "Show the counts on team dividers" in the confirmation of the Conduct PI Meeting** — The confirmation shall save a changed tick for everyone before it builds the meeting, and build nothing when the save fails. | T | M | UC-40 |
| PIR-281 | **The default flow of the PI Review Meeting** — The app shall use the default slide order for a team that never saved its meeting settings, and keep a saved order. | T | M | UC-40 |
| PIR-282 | **Team dividers and Releases per team: one kind, one block per team** — The app shall show for each team its divider followed by its releases. | T | M | UC-40 |
| PIR-283 | **What a team divider of the new kind shows** — The divider shall name the team and its Epics and count its Features in the PI and still open. | T | M | UC-40 |
| PIR-284 | **Setting: the streams of each team** — The app shall let a person with the setup right choose up to 40 release streams for each team. | T | M | UC-40 |
| PIR-285 | **Releases per team: the slide** — The app shall show the Completed and Supported releases of the team's streams. | T | M | UC-40 |
| PIR-286 | **Closure slide** — The app shall show per team the Features closed in the PI and carried forward. | T | M | UC-40 |
| PIR-287 | **Improvements and AI initiatives: two slides** — The app shall show the improvements and the AI initiatives on two separate slides (hidden by default). | T | M | UC-40 |
| PIR-288 | **The question slides, Focus areas and the Action list in the Slides list** — The app shall let a person with the setup right show and hide the question slides and the action list. | T | M | UC-40 |
| PIR-289 | **Add an action from any slide** — The app shall let a person who conducts add an action to the action list from every slide. | T | M | UC-40 |
| PIR-290 | **Setting: Per-Epic slides** — The app shall let a person with the setup right add up to 20 slides for one Epic each, with their own title. | T | S | UC-40 |
| PIR-291 | **Per-Epic slides: the slide** — The app shall list every Feature of the Epic in the PI on its slide, oldest first. | T | S | UC-40 |
| PIR-292 | **Teams, not Groups** — The app and its documents shall say Team for a team that presents in the meeting. | T | M | UC-40 |
| PIR-293 | **Tools slides: shown, and the tools per source as a pie** — The app shall show the tools per source as a pie chart whose shares total 100 %. | T | M | UC-40 |
| PIR-294 | **Tools slides: expiry charts and each expiring tool's source** — The app shall show the tools by expiry status and by source, and name the source of each expiring tool. | T | M | UC-40 |
| PIR-295 | **Still open on the team divider and the Closure slide** — The app shall count per team the Features that are neither closed nor carried forward. | T | M | UC-40 |
| PIR-296 | **Feature ID and Epic ID in PI Review** — The app shall show the ID before the name of each Feature and Epic in the meeting, and both IDs in the Features table. | T | M | UC-40 |
| PIR-297 | **Learnings and Struggles not limited to the Epics of the teams** — The app shall show the Learnings and Struggles of every reviewed Feature of the PI, also of a Feature in no team. | T | M | UC-40 |
| PIR-253 | **PI Review leaves out the Features in the State New** — The app shall leave Features in the state New out of every list and count of PI Review. | T | M | UC-40 |
| PIR-254 | **The PI Review Meeting without the New Features** — The app shall leave Features in the state New out of every list and count of the meeting. | T | M | UC-40 |
| PIR-251 | **The PI Review start date is locked** — The app shall show the PI Review start date read only to every role. | T | M | UC-40 |
| PIR-252 | **The completion reminder described on PI Review → Setup** — The app shall describe the rules of the completion reminder on PI Review → Setup. | T | S | UC-40 |
| PIR-249 | **PI Review → Features: the Review filter** — The app shall filter the Features by reviewed, not reviewed and not read, by the assignee's own review. | T | M | UC-40 |
| PIR-250 | **PI Review → Summary: the Person and Review filters** — The app shall filter the Summary by person and review status, and work out its totals from the shown rows. | T | M | UC-40 |
| PIR-408 | **My PI Review: the columns of PI Review** — The My PI Review table shall offer every column of the PI Review Features table in the same order, and show 8 of them by default (10 in My Epics). | T | M | UC-40 |
| PIR-409 | **Preview My PI Presentation** — The My PI Review page shall show, for the list's slides of the PI Review Meeting, 1 or more slides for each reviewed Feature with both its Learnings and its Struggles, whatever the meeting setup or the PI's arrangement hides. | T | M | UC-40 |
| PIR-410 | **A copy of the presentation** — Preview My PI Presentation shall download the slides shown as a .pptx file and as an HTML file, and shall save nothing to Git. | T | M | UC-40 |
| PIR-411 | **Who may preview and export** — The My PI Review page shall offer Preview My PI Presentation, its downloads and Export only on the viewer's own list, or to the Product Owner of the Epics of all the Features listed. | T | M | UC-40 |

### 5.43 Built-in lists (LST) — UC-41

*Why: The members of an Azure DevOps team serve as choices in other tables. They are kept by identity ID, so a renamed person still matches and no email address is stored.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| LST-01 | **Built-in lists** — On-Demand columns shall take their choices from shared lists: team lists from Azure DevOps and the value lists of the Epic setup. | T | M | UC-41 |
| LST-02 | **One shared file** — Team lists shall be kept in one file in the Git data repository; an invalid file is refused as a whole. | T | M | UC-41 |
| LST-03 | **A team list** — Each of at most 50 team lists shall have a unique name, an Azure DevOps team as source, its members and a log. | T | M | UC-41 |
| LST-04 | **Names only** — A list shall hold the display name and the identity ID of up to 1,000 people, and no email address. | T | M | UC-41 |
| LST-05 | **Log of a list** — Each list shall keep its last 50 changes: who, when, and the names added, removed or renamed. | T | S | UC-41 |
| LST-06 | **Refresh** — **Refresh…** shall read the team from Azure DevOps and show what changes before it is saved. | T | M | UC-41 |
| LST-07 | **Edit and remove a list** — A list shall be editable, and removable only while no column uses it. | T | S | UC-41 |
| LST-08 | **Columns with a built-in list** — A Dropdown or Multi-select column shall be able to take its options from a built-in list. | T | M | UC-37, UC-41 |
| LST-09 | **What a row stores** — A row shall store the name and, for a person, the identity ID, so that a renamed person still matches. | T | M | UC-41 |
| LST-10 | **Replace and upload** — Replace and Excel upload shall accept only values of the list for such a column. | T | M | UC-41 |
| LST-11 | **People who left the list** — A value that is no longer in the list shall stay in the row, marked "not in the list". | T | M | UC-41 |
| LST-12 | **Who may change lists** — Changing lists shall need the right **Manage built-in lists** or being co-owner of a page or group; removing shall need the right. | T | M | UC-22, UC-41 |
| LST-13 | **Team lists from Azure DevOps** — Everyone who opens Admin → Feature setup → Lists shall see the team lists and the columns that use them. | T | M | UC-41 |
| LST-14 | **Nothing written to Azure DevOps** — Built-in lists shall be written to the Git data repository only, one commit per change. | T | M | UC-41 |
| LST-15 | **Two people with the same name** — Two people with the same name shall show with the first characters of their ID. | T | M | UC-41 |

### 5.44 Publishing report pages (PUB) — UC-42

*Why: People without the app need the figures of a report page. Per-person figures are protected by default.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| PUB-01 | **Publish interactive HTML** — Team Capacity, the read-only Release pages, BRITE and Backlog Health shall offer **Publish interactive HTML…** for one file per page. | T | M | UC-42 |
| PUB-02 | **Who may publish** — The button shall work only for people with the publish right who may see the page, and say why otherwise. | T | M | UC-42 |
| PUB-03 | **The publish right** — The right **Publish report pages as interactive HTML** shall at first belong to Tool Owner, Admin, Product Owner and Scrum Master. | T | M | UC-42 |
| PUB-04 | **Tables in the file** — The file shall hold each table of the page as shown: same columns, order and filters, with all its rows and its Total. | T | M | UC-42 |
| PUB-05 | **KPI tiles in the file** — The file shall hold each KPI tile shown, with its label and value. | T | M | UC-42 |
| PUB-06 | **Charts are not in the file** — Charts shall not be in the file; the file and the pop-up shall say so. | T | S | UC-42 |
| PUB-07 | **Per-person figures** — The app shall treat tables and tiles about named team members as per-person figures and count the people behind each. | T | M | UC-42 |
| PUB-08 | **People's figures** — The pop-up shall offer **Totals only** (default) or **By team member, with names**, and hide figures from fewer than 3 people by default. | T | M | UC-42 |
| PUB-09 | **Totals only** — With **Totals only**, a per-person table shall publish its Total row only, and no filter shall name a person. | T | M | UC-42 |
| PUB-10 | **Fewer than 3 people** — With hiding on, a figure from fewer than 3 people shall read "fewer than 3 people", and its value shall not be in the file. | T | M | UC-42 |
| PUB-11 | **The file** — The file shall work offline, be read only, hold no token or repository address, and state who published it, when and with which filters. | T | M | UC-42 |
| PUB-12 | **Publish now** — **Publish now** shall ask for the file the first time, remember it per page and computer, and run as a background job. | T | M | UC-42 |
| PUB-13 | **Not by the On-Demand scheduler** — The On-Demand scheduler shall never publish a report page. | T | S | UC-42 |
| PUB-14 | **Nothing to publish** — **Publish now** shall be disabled, with the reason, when the page shows no table or tile or when sample data is loaded. | T | S | UC-42 |
| PUB-15 | **Team Capacity's own tables** — The other tables of Team Capacity shall be published too; **Totals only** shall drop their person rows. | T | M | UC-42 |
| PUB-16 | **Team Capacity in one file** — Team Capacity shall be published in one file with the tabs the person ticks (all by default). | T | M | UC-42 |
| PUB-17 | **The publish pop-up** — The pop-up shall show what goes into the file, what does not, who can read it, the file and the schedule. | T | M | UC-42 |
| PUB-18 | **Schedule of a report page** — A person shall schedule a report page daily or weekly at a local time, kept on this computer only. | T | S | UC-42 |
| PUB-19 | **When a scheduled publish runs** — A schedule shall run only while its page is open on that computer, once for all missed times. | T | S | UC-42 |
| PUB-20 | **What a scheduled publish holds** — A scheduled run shall publish what the page shows at that moment, with the saved tabs and people's figures choice. | T | S | UC-42 |

### 5.45 Guided tour (TOUR) — UC-43

*Why: A new user sees where things are before any set-up. The tour never overlaps with Get started and changes nothing.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| TOUR-01 | **Starts by itself once** — The guided tour shall start by itself once per browser, for a person who has not set up anything yet. | T | M | UC-43 |
| TOUR-02 | **Never together with Get started** — Get started shall wait until the tour ends. | T | M | UC-43 |
| TOUR-03 | **Take the tour** — The profile menu shall offer **Take the tour** to everyone at any time. | T | M | UC-43 |
| TOUR-04 | **The steps** — The tour shall lead through 15 steps, from Home and the menu to Time Writing, My Tasks [Board] and My dashboard. | T, I | M | UC-43 |
| TOUR-05 | **The tour pop-up** — Each step shall highlight one element beside a pop-up with **Back**, **Next** and **Skip tour**. | T, D | M | UC-43 |
| TOUR-06 | **Keyboard and screen reader** — The tour shall be usable with the keyboard and a screen reader. | T | M | UC-43 |
| TOUR-07 | **Any data, any role, any width** — A step whose element is not on screen shall show its text without a highlight. | T, D | M | UC-43 |
| TOUR-08 | **Writes nothing** — The tour shall change no data and no setting; it stores only that it was seen. | T, I | M | UC-43 |
| TOUR-09 | **Back where you started** — When the tour ends, the app shall return to the page where it started. | T | M | UC-43 |
| TOUR-10 | **Points at the exact button** — Each step after the menu shall highlight only the button or field it names. | T, D | S | UC-43 |

### 5.46 Connection speed (SPD) — UC-44

*Why: Speed differs from computer to computer and from network to network, so it is measured and kept on each computer. The class is for information only.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| SPD-01 | **Every fetch is measured** — The app shall record the duration, items, requests and longest freeze of each successful fetch of a saved connection. | T | M | UC-44 |
| SPD-02 | **Longest freeze** — The longest freeze shall be the longest time the page did not respond during the fetch, or "Not measured" where the browser cannot tell. | T | M | UC-44 |
| SPD-03 | **Kept on this computer, numbers only** — The app shall keep the last 5 measurements per connection on this computer only, as numbers without content or names. | I, T | M | UC-44 |
| SPD-04 | **Normal or Heavy, per computer** — A connection shall be **Heavy** when it is over a threshold, and **Normal** again after three fetches at or under all of them. | T | M | UC-44 |
| SPD-05 | **Shared default thresholds** — The thresholds shall start at 5 s, 2,000 items and 0.5 s of freeze, and be changeable in Admin for everyone. | T | M | UC-44, UC-14 |
| SPD-06 | **Override, per computer** — A person shall set a connection to **Automatic**, **Always cache** or **Never cache** on this computer. | T | M | UC-44 |
| SPD-07 | **For information only** — The class and the override shall not change how a connection is fetched. | I, T | M | UC-44 |
| SPD-08 | **The Connection speed table** — My settings → Connection speed shall list every connection with its latest measurement, class with reason, and override. | T | M | UC-44 |
| SPD-09 | **A saved item is merged, not fetched again** — After a confirmed save of the items it names, the app shall put them into the loaded data without a new fetch. | T | M | UC-44, UC-04, UC-06 |
| SPD-10 | **When everything is fetched again** — The app shall fetch Time Writing again after a save that may have changed other items, or that failed or was not confirmed. | T | M | UC-44, UC-04, UC-06 |
| SPD-29 | **Every load is measured, whatever the source** — The app shall also measure each load of a connection's copy from Git, and name the source of each measurement. | T | M | UC-44 |
| SPD-30 | **What a Git copy measurement holds** — A Git copy measurement shall hold the reading time, the items of the file and the Git requests. | T | M | UC-44 |
| SPD-31 | **A class per source** — The app shall keep the measurements and the class of a connection separately for Azure DevOps and for the Git copy. | T | M | UC-44 |
| SPD-32 | **Every connection is listed** — A connection without a measurement shall show the reason: last fetch failed, no PAT, or not fetched yet. | T | M | UC-44 |
| SPD-33 | **Git storage at start is measured** — The app shall measure the reading of the shared files at each start. | T | M | UC-44 |
| SPD-34 | **How long a page takes to draw** — The app shall measure for each opened page the time until it is on screen, and its longest freeze. | T | M | UC-44 |
| SPD-35 | **Page measurements stay on this computer** — The app shall keep page measurements for at most 200 pages on this computer only, without content or names of people. | I, T | M | UC-44 |
| SPD-36 | **The tables Git storage and Pages** — Connection speed shall also show the measurements of Git storage and of each page, slowest first. | T | M | UC-44 |

### 5.47 DP milestone Sprints (DMS) — UC-45

*Why: The dates of a release are on-premises and its User Stories in the cloud. The app keeps the two in step, so nobody moves the User Stories by hand. IQOQ is always closed by a person.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| DMS-01 | **Which milestones** — The app shall look after the User Stories PRD, SFV, DT and IQOQ of each Digital Platform release. | T | M | UC-45 |
| DMS-02 | **Done** — A milestone shall count as done when its status is Done. | T | M | UC-45 |
| DMS-03 | **The Feature of the release** — The app shall look for the User Stories under the one Feature that matches the release. | T | M | UC-45 |
| DMS-04 | **The User Story of a milestone** — The app shall find the User Story of a milestone by the first word of its title, and skip an unclear one. | T | M | UC-45 |
| DMS-05 | **The Sprint of a date** — The app shall use the Sprint that holds the day on which the milestone was done, else the last one before it. | T | M | UC-45 |
| DMS-06 | **PRD, SFV, DT** — The app shall move the open User Story of a done milestone to that Sprint and close it. | T | M | UC-45 |
| DMS-07 | **IQOQ** — The app shall move the IQOQ User Stories to the latest of these Sprints, and never close them. | T | M | UC-45 |
| DMS-08 | **Only open User Stories** — The app shall change only the Sprint and state of open milestone User Stories. | T | M | UC-45 |
| DMS-09 | **Open Tasks** — The app shall not close a User Story that has an open Task. | T | M | UC-45 |
| DMS-10 | **By itself** — The app shall do this by itself after a fetch, at most once a day per person. | T | M | UC-45 |
| DMS-11 | **Current state first** — The app shall read the items again before it writes, and write only what is still due. | T | M | UC-45 |
| DMS-12 | **On-premises read, cloud write** — The app shall only read the on-premises server, and write to dev.azure.com only. | T | M | UC-45 |
| DMS-13 | **Who it runs for** — The app shall do this only for a person with the right, and with their own PAT. | T | M | UC-45 |
| DMS-14 | **The Admin switch** — The app shall let a person with the right switch this on or off for everyone (default off). | T | M | UC-45, UC-14 |
| DMS-15 | **Off is a preview** — While it is off, the app shall show what it would change and write nothing. | T | M | UC-45, UC-14 |
| DMS-16 | **Earliest day** — The app shall let a person set the first day from which done milestones count. | T | S | UC-45, UC-14 |
| DMS-17 | **Recorded** — The app shall record each changed User Story with its former and new Sprint and state. | T | M | UC-45 |
| DMS-18 | **Milestones in the table** — The Digital Platform table shall show the User Story of each milestone and what is due. | T | M | UC-45, UC-08 |
| DMS-19 | **One failure stops nothing else** — A failed User Story shall not stop the others. | T | M | UC-45, UC-44 |
| DMS-20 | **Work only where needed** — The app shall work out the plan only when it is shown or due to run. | T | M | UC-45 |
| DMS-21 | **Once a day** — The app shall match the releases to Features once a day on each computer. | T | M | UC-45 |
| DMS-22 | **Last run** — Admin shall show when this last ran on this computer, for whom and with what result. | T | S | UC-45 |
| DMS-23 | **Next run** — Admin shall say when this runs next on this computer, or why it does not. | T | S | UC-45 |

### 5.48 Project risks (RSK) — UC-46

*Why: Everyone who works on a project can report a risk in a few seconds, and everyone sees all risks. The titles already recorded are offered, so that the same risk gets the same name.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| RSK-01 | **Record Risk on Home** — Home shall show a **Risk** button to every role while Risks are on. | T | M | UC-46 |
| RSK-02 | **The Record risk form** — The form shall record one or more risks, each with a title (120 characters), a description (2,000) and Features. | T | M | UC-46 |
| RSK-03 | **Suggested risk titles** — The title field shall suggest up to 50 recorded titles and accept any other text. | T | M | UC-46 |
| RSK-04 | **The Features a risk applies to** — A risk shall name 0 to 20 Features, the person's own offered first. | T | M | UC-46 |
| RSK-05 | **The risks file** — Risks shall be kept in one file in the Git data repository (at most 1,000), without email address, PAT or token. | T | M | UC-46 |
| RSK-06 | **Saving** — A save shall be merged with the changes of others, refused when it holds a secret, and never written to Azure DevOps. | T | M | UC-46 |
| RSK-07 | **When a risk cannot be saved** — The save buttons shall be disabled, with the reason, when the risk cannot be saved to Git. | T | M | UC-46 |
| RSK-08 | **Everyone sees all risks** — The Risks page shall list all risks, open ones first, unless the managers set another order. | T | M | UC-46 |
| RSK-09 | **Change, close, reopen, remove** — The person who recorded a risk and holders of the risk right shall change, close, reopen and remove it. | T | M | UC-46 |
| RSK-10 | **The monthly question** — The app shall ask once a month whether the person sees any risks. | T | M | UC-46 |
| RSK-11 | **Answered for the month** — The answer shall be kept on this computer only; **Not now** shall ask again at the next start. | T | M | UC-46 |

### 5.49 Scope for Improvements (IMP) — UC-47

*Why: Improvements are recorded like risks, in a file of their own, so that an older version of the app can still read the risks.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| IMP-01 | **Record Improvement on Home** — Home shall show an **Improvement** button to every role while Improvements are on. | T | M | UC-47 |
| IMP-02 | **The Record scope for improvement form** — The form shall record one or more improvements with title, description and Features, under the limits of risks. | T | M | UC-47 |
| IMP-03 | **The improvements file** — Improvements shall be kept in one file in the Git data repository, under the same limits as risks. | T | M | UC-47 |
| IMP-04 | **Saving, and when an improvement cannot be saved** — A save shall follow the rules of risks: merged, refused with a secret or email address, never written to Azure DevOps. | T | M | UC-47 |
| IMP-05 | **Everyone sees all improvements; change, close, reopen, remove** — The page shall list all improvements; the recorder, holders of the right and co-owners shall change, close, reopen and remove them. | T | M | UC-47 |
| IMP-06 | **Not asked monthly, not in the meeting** — Improvements shall not be part of the monthly question or the PI Review Meeting. | T | M | UC-47 |

### 5.50 AI Initiatives (AII) — UC-47

*Why: AI initiatives are recorded like risks, with the tool, a status and the benefit. The tool is a name only: the app connects to no AI tool.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| AII-01 | **Record AI Initiative on Home** — Home shall show an **AI Initiative** button to every role while AI Initiatives are on. | T | M | UC-47 |
| AII-02 | **The AI initiative form** — The form shall record one or more initiatives with title, tool, status, benefit, description and Features. | T | M | UC-47 |
| AII-03 | **Tool** — The tool field shall suggest the recorded tools, start with three known ones, and accept any other name. | T | M | UC-47 |
| AII-04 | **The AI initiatives file** — AI initiatives shall be kept in one file in the Git data repository, under the same limits as risks. | T | M | UC-47 |
| AII-05 | **Saving, and when an AI initiative cannot be saved** — A save shall follow the rules of risks: merged, refused with a secret or email address, never written to Azure DevOps. | T | M | UC-47 |
| AII-06 | **Everyone sees all AI initiatives; change, remove** — The page shall list all initiatives; the recorder, holders of the right and co-owners shall change and remove them. | T | M | UC-47 |
| AII-07 | **Not asked monthly, not in the meeting** — AI initiatives shall not be part of the monthly question or the PI Review Meeting. | T | M | UC-47 |

### 5.51 PI review store (DSC) — UC-48

*Why: Reading all discussions of a large PI takes minutes. The reviews are therefore stored in Git, and only changed discussions are read again.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| DSC-01 | **Where the reviews are stored** — PI reviews shall be stored in the Git data repository in one file per PI and person. | T | M | UC-48 |
| DSC-02 | **The person's file** — The file shall hold each review's Feature, comment, dates, plain text and form fields, and a mark for each deleted comment. | T | M | UC-48 |
| DSC-03 | **Read strictly, with limits** — A file that is not valid or has over 500 reviews or 900,000 bytes shall not be used or overwritten. | T | M | UC-48 |
| DSC-04 | **Names only, no secrets** — The files shall hold display names only: no email address, PAT or token. | T | M | UC-48 |
| DSC-05 | **Written when the app posts** — After Azure DevOps confirms a review, the app shall store it in the author's file; a failure in Git never undoes the review. | T | M | UC-48 |
| DSC-06 | **When the store is not written** — The app shall not write the store in View as, with sample data, without Git storage or with a read-only token. | T | M | UC-48 |
| DSC-07 | **The check record** — One file shall record per Feature the comment count and the time of the last check. | T | M | UC-48 |
| DSC-08 | **Pages read the store** — PI Review, My PI Review and the Meeting shall fill from the store at once and mark Features changed since the last check. | T | M | UC-48 |
| DSC-09 | **The check against Azure DevOps** — The check shall read only the discussions that are new or changed since the last check, and never write to Azure DevOps. | T | M | UC-48 |
| DSC-10 | **Once a week, by itself** — The check shall start by itself when the last one is 7 or more days old. | T | M | UC-48 |
| DSC-11 | **Check now on My PI Review** — **Check now** shall check the person's own Features only. | T | M | UC-48 |
| DSC-12 | **First use** — The first check shall read all discussions of the offered PIs and show its progress. | T | M | UC-48 |
| DSC-13 | **The Meeting checks its PI first** — Before a meeting is built, the app shall check the changed Features of its PI and name those it could not check. | T | M | UC-48 |
| DSC-14 | **Loaded on demand** — The code of the store shall load only when it is used. | T | M | UC-48 |

### 5.52 Risks, improvements and AI initiatives: setup, pages and rights (REC) — UC-49

*Why: Each team decides which kinds of record it uses, which fields they have and who may change them.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| REC-01 | **Three pages** — The app shall have a page each for risks, improvements and AI initiatives. | T | M | UC-49, UC-46, UC-47 |
| REC-02 | **Actions on an entry** — The app shall let the recorder and the people with the right change, close and remove an entry. | T | M | UC-49, UC-46, UC-47 |
| REC-03 | **Record form** — The Record form shall only record new entries, and link to the list. | T | M | UC-49, UC-46, UC-47 |
| REC-04 | **Access per page** — Each of the three pages shall have its own access right, allowed for every role at first. | T | M | UC-49, UC-22 |
| REC-05 | **Right to manage** — Each kind shall have a right to change the entries of others. | T | M | UC-49, UC-22 |
| REC-06 | **Switch a kind off** — The app shall let a person with the right switch a kind off for everyone, and keep its entries. | T | M | UC-49 |
| REC-07 | **Optional fields** — Each optional field shall be optional, required or hidden, as set for the team. | T | M | UC-49, UC-46, UC-47 |
| REC-08 | **Setup in Git** — The app shall keep these settings in one shared file in Git. | T | M | UC-49, UC-14 |
| REC-09 | **Loaded when opened** — The three pages shall load only when a person opens them. | T | M | UC-49 |
| REC-10 | **Table functions** — The three tables shall offer columns, grouping, filters and export like an On-Demand page. | T | M | UC-49 |
| REC-11 | **Order of the entries** — The app shall let a person with the right move entries, for everyone. | T | M | UC-49 |
| REC-12 | **Default order** — The page shall show the order set for everyone until a person sorts the table. | T | M | UC-49 |
| REC-13 | **Insights** — Each of the three pages shall have a tab for charts over its entries. | T | M | UC-49 |
| REC-14 | **Shared charts** — The charts shall be the same for everyone and be changed only with the right. | T | M | UC-49 |
| REC-15 | **Two saves** — The app shall merge the changes of two people to the order and the charts. | T | M | UC-49 |
| REC-16 | **Risks slide** — The Risks slide shall list the open risks in the order of the page. | T | M | UC-49, UC-40 |
| REC-17 | **Older app versions** — An older app version shall refuse a file with an order or charts, and never write over it. | T | M | UC-49 |
| REC-18 | **Record in a drawer** — The Record form shall open in a drawer on Home. | T | S | UC-49, UC-46, UC-47 |
| REC-29 | **Co-owners** — Each of the three pages shall be able to have co-owners. | T | M | UC-49 |
| REC-30 | **Rights of a co-owner** — A co-owner shall be able to change every entry, the order and the charts of the page. | T | M | UC-49 |
| REC-31 | **Name the co-owners** — The app shall let the Tool Owner and the co-owners name the co-owners of a page. | T | M | UC-49 |
| REC-32 | **Entry in a drawer** — A click on a row shall open the entry with all its fields and its history. | T | M | UC-49 |
| REC-33 | **History of an entry** — The app shall record who changed which field of an entry, when, and from what to what. | T | M | UC-49 |
| REC-34 | **History files** — The app shall keep the last 100 changes of each entry in Git. | T | M | UC-49 |
| REC-35 | **Entry before history** — A failed save of the history shall never undo or block the entry. | T | M | UC-49 |
| REC-36 | **Your name first** — The app shall ask for the person's name before the Record form opens, when it is not known. | T | S | UC-46 |

### 5.53 Content / Model Releases (CMR) — UC-50

*Why: Model releases come from the S&S IT Windchill export and from Azure DevOps. Both count as one stream with the same Feature rules.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| CMR-01 | **The name** — The built-in stream "Content" shall be named **Content / Model Releases** wherever a stream name shows. | T | M | UC-50 |
| CMR-02 | **Stored data keyed by "Content" keeps working** — Connections and settings stored under the name "Content" shall keep working without a conversion. | T | M | UC-50 |
| CMR-03 | **Windchill folder filter, set up by the Tool Owner** — Holders of the stream right shall set the folder level (1 to 6, default 2) and up to 20 folder names that count as model releases. | T | M | UC-50 |
| CMR-04 | **Which Windchill documents count** — A document shall count only when its folder at the set level equals one of the set folder names, ignoring capitals. | T | M | UC-50 |
| CMR-05 | **How a counted Windchill document becomes a release** — The model folder below the group folder shall be the release, and its sub folder the release number. | T | M | UC-50 |
| CMR-06 | **One Releases table with the source** — The Release page shall list the Azure DevOps and Windchill releases in one table with the columns **Source** and **Group**. | T | M | UC-50 |
| CMR-07 | **One count** — Every count of the stream shall include its Azure DevOps and its Windchill releases, each once. | T | M | UC-50 |
| CMR-08 | **The same Feature rules for every row** — Windchill releases shall follow the same match and Create Feature rules as Azure DevOps releases. | T | M | UC-50 |
| CMR-09 | **When a part is missing** — When one source is missing, the page shall show the other one and say what is not included. | T | S | UC-50 |
| CMR-10 | **Custom streams** — A custom stream shall be able to use the rule of Content / Model Releases, but not its name. | T | M | UC-50 |
| CMR-11 | **Each document counts in one stream** — A document counted for Content / Model Releases shall not count for S&S IT. | T | M | UC-50 |
| CMR-12 | **Exports and snapshots** — The CSV shall carry the source of each release, and the Monthly pack shall show the stream under its pack label. | T | S | UC-50 |
| CMR-13 | **A model release is in the month its documents are dated in, as for S&S IT** — A Windchill release shall count in every month in which one of its documents is dated. | T | M | UC-50 |
| CMR-14 | **Why no Windchill release is counted** — When documents are read but no release counts, the app shall name the first step that left none, with the count of each step. | T | M | UC-50 |
| CMR-15 | **Folder names as written in other exports** — Folder names shall match regardless of the slash used, capitals and extra spaces. | T | M | UC-50 |
| CMR-16 | **More ways a Windchill export writes a date** — The app shall read export dates with a time zone or an offset without moving the date. | T | M | UC-50 |
| CMR-17 | **The date column** — The date of a document shall come from **Last Modified**, or else from the first other date column. | T | M | UC-50 |
| CMR-18 | **The same export as the S&S IT page** — The Windchill part shall read the same export and columns as the S&S IT page. | T | M | UC-50 |
| CMR-19 | **Release folder below the group folder** — The release folder shall be settable at 1 to 6 folders below the group folder (default 1). | T | M | UC-50 |
| CMR-20 | **Reading the releases at that depth** — The app shall read releases at the set depth and show the folders in between as **Grouping folder**. | T | M | UC-50 |
| CMR-21 | **The breakdown names the depth** — When the set depth gives no release, the app shall name the nearest depth that does. | T | M | UC-50 |

### 5.54 Records custom fields (RCF) — UC-51

*Why: Each kind of record needs fields of its own. They are kept in the data file of the kind, so one commit holds the fields and the values.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| RCF-01 | **Fields in the file** — The app shall keep the fields of a kind in the data file of that kind. | T | M | UC-51 |
| RCF-02 | **Change the fields** — The app shall let a person with the right add, change, move and remove the fields of a kind, up to 30. | T | M | UC-51 |
| RCF-03 | **Adaptive dropdown** — An adaptive dropdown shall offer the values in use, and accept a new one. | T | M | UC-51 |
| RCF-04 | **Recording the fields** — The Record form shall show the fields in their order and refuse a missing or wrong value. | T | M | UC-51 |
| RCF-05 | **Core fields** — The title and the status shall always stay. | T | M | UC-51 |
| RCF-06 | **Who changes the fields** — Only a person with the right to manage a kind shall change its fields. | T | M | UC-51, UC-49 |
| RCF-07 | **Remove a field or value** — The app shall ask before a removal deletes values, and say how many entries it changes. | T | M | UC-51 |
| RCF-08 | **Required field left empty** — The app shall keep entries without a newly required value, and say how many there are. | T | S | UC-51 |
| RCF-09 | **Strict check** — The app shall refuse a file with a field or value that is not valid, and name the reason. | T | M | UC-51 |
| RCF-10 | **Two saves** — The app shall merge the field changes of two people, and refuse the later one when both changed the same field. | T | M | UC-51 |
| RCF-11 | **Columns and export** — The table and its export shall show a column for each shown field. | T | M | UC-51 |
| RCF-12 | **Filters** — The page shall offer a filter for each dropdown, person and status field. | T | M | UC-51 |
| RCF-13 | **Fields on the slide** — The Risks slide shall show up to five fields, and name the ones left out. | T | M | UC-51, UC-40 |
| RCF-14 | **Loaded when needed** — The field settings shall load only when they are first used. | T | M | UC-51 |
| RCF-15 | **Title as a dropdown** — The app shall let the team turn the title into an adaptive dropdown. | T | M | UC-51 |
| RCF-16 | **Titles stay** — A change of the offered titles shall never change the title of an entry. | T | M | UC-51 |
| RCF-17 | **Risk category** — The title of a risk shall be called Risk category until the team renames it. | T | M | UC-51 |
| RCF-18 | **Examples of a value** — Each dropdown value shall be able to have an example text of up to 300 characters. | T | M | UC-51 |
| RCF-19 | **Examples while recording** — The form shall show the example of a value in the list and after the choice. | T | M | UC-51 |
| RCF-20 | **Examples in the file** — The app shall keep the examples with their value in the file. | T | M | UC-51 |
| RCF-21 | **Short form** — The form shall show no help text under its fields, only the character count. | T | M | UC-51, UC-46 |
| RCF-22 | **Paste values** — The app shall let a person paste a list of values with their examples. | T | M | UC-51 |

### 5.55 Create Feature from records (RFE) — UC-52

*Why: An improvement or AI initiative that is taken up becomes planned work in Azure DevOps without typing it again. One entry has one Feature.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| RFE-01 | **Who and where** — Improvements and AI Initiatives shall offer **Create Feature…** on open entries to holders of the manage right. | T | M | UC-52 |
| RFE-02 | **Epic for created Features** — Admin shall set one Epic per kind under which its Features are created. | T | M | UC-52 |
| RFE-03 | **The pop-up** — The pop-up shall ask for title, person, Acceptance Criteria and Sprint, and take up to 30 action items. | T | M | UC-52 |
| RFE-04 | **What is written** — The app shall create the Feature and one User Story per action item in Azure DevOps, and read them back. | T | M | UC-52 |
| RFE-05 | **The Feature on the entry** — The entry shall keep the ID of its one Feature; when that save fails, the app shall offer to link it, not to create it again. | T | M | UC-52 |
| RFE-06 | **The column Feature** — The page shall show the linked Feature with its state and its closed User Stories. | T | M | UC-52 |
| RFE-07 | **The offer to close** — When the linked Feature is closed, the app shall offer to close the entry, and never close it by itself. | T | M | UC-52 |
| RFE-08 | **Data file compatibility** — The file shall use the new format only while it holds an Epic or a linked Feature. | T | M | UC-52 |

### 5.57 People and access change log (PAL) — UC-54

*Why: A change of rights must be traceable: who changed what and when. The log is part of the same commit, and nothing in it is deleted.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| PAL-01 | **What is logged** — Every saved change of people, roles and rights shall be logged, one entry per field. | T | M | UC-54 |
| PAL-02 | **The log files** — The log shall be kept in Git in one file per year, with who, when, what, old and new value, and never a PAT or token. | T | M | UC-54 |
| PAL-03 | **Who and when** — An entry shall name the person who saved by work email, or by name when no email is known. | T | M | UC-54 |
| PAL-04 | **One commit with its log entries** — A save in People & access shall write the change and its log entries to Git in one commit, or nothing. | T | M | UC-54, UC-14, UC-22 |
| PAL-05 | **Kept for good** — The app shall never change or remove a log entry. | T | M | UC-54 |
| PAL-06 | **Managers only** — History and Change log shall show only to people who may edit people or manage access. | T | M | UC-54 |
| PAL-07 | **History in the person's drawer** — A person's drawer shall end with the history of their profile, roles and rights, newest first. | T | M | UC-54 |
| PAL-08 | **Change log on People & access** — People & access shall list the changes that belong to no single person in the table **Change log**. | T | M | UC-54 |
| PAL-09 | **What the log proves** — The Change log shall say what it records and that people who can write to the repository can change its files. | D | S | UC-54 |
| PAL-10 | **Fill the log from Git history** — The Tool Owner shall be able to fill the log with the changes found in the Git history. | T | M | UC-54 |
| PAL-11 | **Entries from Git history** — Entries from Git history shall name their commit and never be added twice. | T | M | UC-54 |
| PAL-12 | **Limits of the fill** — One run shall read at most 1,500 versions and continue there the next time. | T | M | UC-54 |

### 5.58 Formula columns in query tables (QFC) — UC-55

*Why: Tables that come from Azure DevOps take the same formula columns as the On-Demand tables, shared with the team.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| QFC-01 | **Which tables** — Formula columns shall be possible on the tables of the Azure DevOps views, Team workload, Risks, Improvements and AI Initiatives. | T | M | UC-55 |
| QFC-02 | **One formula language** — These Formula columns shall use the same formula language as the On-Demand pages. | T | M | UC-55 |
| QFC-03 | **Change Formula columns** — The app shall let a person with the right add, edit and remove Formula columns, with a preview. | T | M | UC-55 |
| QFC-04 | **Who may change** — Only a person with the right for table defaults shall change Formula columns, and everyone shall see them. | T | M | UC-55 |
| QFC-05 | **One file** — The app shall keep all these formulas in one file in Git, without their results. | T | M | UC-55 |
| QFC-06 | **Check of the file** — The app shall check the file when it reads it, and keep a formula that it cannot compute with a warning. | T | M | UC-55 |
| QFC-07 | **Columns of the source data** — A formula shall be able to use every column of the view and every other Formula column. | T | M | UC-55 |
| QFC-08 | **Columns of the releases** — A formula in a Releases table shall be able to use every column that the table shows. | T | M | UC-55 |
| QFC-09 | **Invalid formula** — The app shall refuse an invalid formula with the reason, and more than 10 per table. | T | M | UC-55 |
| QFC-10 | **Row without a result** — A row that cannot be computed shall show — with the reason. | T | M | UC-55 |
| QFC-11 | **In the table** — A Formula column shall sort, move and hide like any other column. | T | M | UC-55 |
| QFC-12 | **Export** — The export shall hold the results of a formula, never a text that a spreadsheet runs. | T | M | UC-55 |
| QFC-13 | **Not in charts** — Formula columns shall not be data for charts, dashboards, the Monthly pack or Pulse Check. | I | S | UC-55 |
| QFC-14 | **Cost** — The app shall compute a formula only for the rows that it needs. | T | S | UC-55 |
| QFC-15 | **Nothing written** — A Formula column shall never change Azure DevOps, and its text shall never run as code. | T | M | UC-55 |
| QFC-16 | **Older app versions** — An older app version shall show these tables without Formula columns and leave the file unchanged. | T | M | UC-55 |
| QFC-17 | **Renamed view** — Formula columns shall stay when a view is renamed. | T | S | UC-55 |
| QFC-18 | **No secrets** — The app shall refuse a Formula column that holds an email address, a PAT or a token. | T | M | UC-55 |
| QFC-19 | **Look up a value** — XLOOKUP and VLOOKUP shall find a value in the rows of an On-Demand page. | T | S | UC-55 |
| QFC-20 | **Same functions** — These Formula columns shall offer all functions of the On-Demand pages. | T | M | UC-55 |
| QFC-21 | **Team workload** — The app shall let a person with the right add up to 10 Formula columns to Team workload. | T | S | UC-55 |
| QFC-22 | **Risks, Improvements, AI Initiatives** — The app shall let a person with the right add up to 10 Formula columns to each of these tables. | T | S | UC-55 |

### 5.59 Insights as slides of the PI Review Meeting (PIS) — UC-56

*Why: The people who prepare the PI Review Meeting build their own slides from Insights, without a change of the app.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| PIS-01 | **Several data sources, one per Insight** — An Insight of the PI Review Summary shall read one data source of the list the person's rights allow. | T | M | UC-56 |
| PIS-02 | **Mark an Insight as a slide** — A builder shall mark an Insight as a slide of the PI Review Meeting, with a topic (40 characters) and a page (1 to 20). | T | M | UC-56 |
| PIS-03 | **One slide for each topic and page** — Insights with the same topic and page shall share one slide; the deck shall hold at most 10 Insight slides. | T | M | UC-56 |
| PIS-04 | **The slide kind Insights** — The slide list of the meeting shall have the kind **Insights**, hidden by default. | T | M | UC-56 |
| PIS-05 | **What an Insight slide shows** — An Insight slide shall show the title, measure, filters and row count, with the tile, chart, table or text of the Insight. | T | M | UC-56 |
| PIS-06 | **The PI as the period** — Insights with a date shall count only the days of the PI. | T | M | UC-56 |
| PIS-07 | **Snapshot with the conductor's rights** — The meeting shall keep the Insight rows as read when it was built, with the rights of the person who built it. | T | M | UC-56 |
| PIS-08 | **PowerPoint file** — In PowerPoint an Insight slide shall be a native slide with the figures of each chart in a table. | T | M | UC-56 |
| PIS-09 | **The existing slides stay** — The built-in slides shall stay unchanged beside the Insight slides. | T | M | UC-56 |
| PIS-10 | **Arrangement and the saved deck** — An Insight slide shall be moved and hidden like any other slide, and saved meetings shall open unchanged. | T | S | UC-56 |
| PIS-11 | **Rights and older app versions** — Only builders shall add or mark Insights; an older version of the app shall leave out what it does not know. | T | M | UC-56 |
| PIS-12 | **Who conducted: the first slide** — The first slide shall name the person who conducted the meeting. | T | M | UC-56 |
| PIS-13 | **Every month of the PI** — Release sources shall cover every month the PI touches and count only the days of the PI. | T | M | UC-56 |
| PIS-14 | **The Summary dashboard** — PI Review → Summary shall be a dashboard that offers every data source of My dashboard, except personal views. | T | M | UC-56 |
| PIS-15 | **The PI as the default period of the blocks** — Blocks shall start with the period of the chosen PI; a viewer's other period lasts for the visit. | T | M | UC-56 |
| PIS-16 | **Any block as a slide** — Any block of the Summary dashboard shall be markable as a slide. | T | M | UC-56 |
| PIS-17 | **Slides of the other sources** — Slides of the other sources shall use the data and the rights of the person who builds the meeting. | T | M | UC-56 |
| PIS-18 | **One file, the same rights** — All blocks shall stay in one file that only builders can change. | T | M | UC-56 |
| PIS-19 | **Features closed in the PI, per person** — The Summary shall show per person the Features assigned to them that were closed within the days of the PI. | T | M | UC-56 |

### 5.60 Reminders (BRD) — UC-57

*Why: Admins tell the team something for a set number of days. The app has no server, so a notice reaches a person when they open the app or load from Git.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| BRD-01 | **Reminder file** — The app shall keep up to 200 reminders in one file in Git. | T | M | UC-57 |
| BRD-02 | **Who may add reminders** — Only a person with the right shall add, end and remove reminders (default Tool Owner and Admin). | T | M | UC-57 |
| BRD-03 | **Message** — A reminder shall be plain text of up to 300 characters, marked Info or Warning. | T | M | UC-57 |
| BRD-04 | **Add a reminder** — A reminder shall have a start day, a number of days (1 to 30, default 7) and an audience. | T | M | UC-57 |
| BRD-05 | **List of reminders** — Admin shall list all reminders with their status, and let a person end or remove one. | T | M | UC-57 |
| BRD-06 | **When it shows** — A reminder shall show from its start day to its last day (UTC). | T | M | UC-57 |
| BRD-07 | **Who sees it** — A reminder shall show to its audience only, else to everyone. | T | M | UC-57 |
| BRD-08 | **Banner** — The app shall show up to three reminders on every page, and let a person dismiss each. | T | M | UC-57 |
| BRD-09 | **How it arrives** — The app shall read the reminders when it opens and after each load from Git. | T | M | UC-57 |
| BRD-10 | **Text only** — The app shall show a message as text only, never as a link or HTML. | T | M | UC-57 |
| BRD-11 | **Check of the right** — The app shall check the right again when it writes a reminder. | T | M | UC-57 |
| BRD-12 | **No server** — Reminders shall need nothing but the Git data repository. | I | M | UC-57 |
| BRD-13 | **Links** — A reminder shall carry up to three links, to a page of the app or an https address. | T | M | UC-57 |
| BRD-14 | **Open a link** — A link shall open its page in the app, or its address in a new tab. | T | M | UC-57 |
| BRD-15 | **Assigned to people** — The app shall let a person assign a reminder as a task to up to 50 people. | T | M | UC-57 |
| BRD-16 | **Task pop-up** — An open task shall show as a pop-up at each start until it is done. | T | M | UC-57 |
| BRD-17 | **Mark as done** — An assignee shall be able to mark their task as done. | T | M | UC-57 |
| BRD-18 | **Two people at once** — The app shall keep the Done marks of two people who save at the same time. | T | M | UC-57 |
| BRD-19 | **Completed** — A task shall be completed when every assignee has marked it as done. | T | M | UC-57 |
| BRD-20 | **Own mark only** — An assignee shall be able to change only their own Done mark. | T | M | UC-57 |
| BRD-21 | **Pages to link to** — A link shall be able to open every page of the menu. | T | S | UC-57 |
| BRD-37 | **Search the pages** — The list of pages for a link shall have a search and show the group of each page. | T | S | UC-57 |
| BRD-38 | **Repeat** — A reminder shall repeat weekly, monthly, quarterly, half-yearly or yearly when chosen, until an optional last day. | T | M | UC-57 |
| BRD-39 | **Day of a repeat** — A repeat by month shall start on the day of the start date, or on the last day of a shorter month. | T | M | UC-57 |
| BRD-40 | **Dismiss one repeat** — A dismissed reminder shall show again at its next repeat. | T | M | UC-57 |
| BRD-41 | **Done per repeat** — A repeating task shall be open again at each repeat and keep its earlier Done marks (the last 60 repeats). | T | M | UC-57 |
| BRD-42 | **Repeats in the list** — The list of reminders shall show how often each one repeats and the start of its next repeat. | T | S | UC-57 |
| BRD-43 | **Guide of a reminder** — A reminder shall hold a guide of up to 20 steps, each with a text and a picture, that its readers can open. | T | S | UC-57 |
| BRD-44 | **One place for reminders** — Admin shall show the team's reminders and the automatic reminders in one section. | T | S | UC-57 |

### 5.61 Who adds Insights on Risks, Improvements and AI initiatives (RIN) — UC-49

*Why: A person can be allowed to add charts without the right to change other people's entries.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| RIN-01 | **One Insights right per kind** — Risks, Improvements and AI Initiatives shall each have their own right to change Insights. | T | M | UC-49 |
| RIN-02 | **The Insights tab follows it** — Changing charts and tables of a records page shall need its Insights right or being co-owner of the page. | T | M | UC-49 |
| RIN-03 | **Named people** — An access manager shall be able to give an Insights right to one named person, whatever their role. | T | M | UC-49 |

### 5.62 The rights of an On-Demand page, set on the page (PGR) — UC-58

*Why: The owners of a page decide who adds rows to it, on the page itself. People change only what they added.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| PGR-01 | **The owners of a page** — The person who adds an On-Demand page shall be its owner; owners shall set up the page and change every row. | T | M | UC-58 |
| PGR-02 | **Who contributes** — A page shall name who adds rows: everyone who sees it (default), only the people named, or only the owners. | T | M | UC-58 |
| PGR-03 | **A contributor adds rows** — Only contributors and owners shall add rows; everyone who sees the page sees all rows. | T | M | UC-58 |
| PGR-04 | **A contributor changes only their own rows** — A contributor shall change only the rows they added; upload and replace are for owners. | T | M | UC-58 |
| PGR-05 | **Page rights on the page** — **Page rights…** shall let the owners and the Tool Owner set who changes the page. | T | M | UC-58 |
| PGR-07 | **Contributors can change every row** — Owners shall be able to let every contributor change every row of the page (off by default). | T | M | UC-58 |
| PGR-10 | **The Owner and the Co-owners** — A page shall have one Owner and any number of Co-owners with the same rights. | T | M | UC-58 |
| PGR-11 | **The same rights on a records page** — Risks, Improvements and AI Initiatives shall have the same **Page rights…**, with the Tool Owner as Owner. | T | M | UC-49, UC-58 |

### 5.63 Ask the app (HLP) — UC-59

*Why: People ask how something works or where it is. The answer comes from the documents of the app, so nothing leaves the computer.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| HLP-01 | **Ask the app in the top bar** — The top bar shall offer **Ask the app** to everyone who may open Documentation: a drawer that takes a question of up to 300 characters. | T | S | UC-59 |
| HLP-02 | **The documents and their passages** — Answers shall come only from the User guide, the README and the requirements of the running build. | T | S | UC-59 |
| HLP-03 | **The words of a question** — The app shall compare a question with the documents by its words, ignoring capitals, symbols, common words and word endings. | T | S | UC-59 |
| HLP-04 | **Ranking** — The app shall rank the matching passages and keep the best three, with the User guide before the README and the requirements. | T | S | UC-59 |
| HLP-05 | **Go to the page it names** — An answer shall offer at most three **Go to** buttons, only for places it names and the person may open. | T | S | UC-59 |
| HLP-06 | **One short answer, plain text, its source and its section** — The app shall show the best passage as one short plain-text answer with its source, and up to two others behind **More answers**. | T | S | UC-59 |
| HLP-07 | **What the app can do** — A question about what the app can do shall be answered with its purpose and its areas. | T | S | UC-59 |
| HLP-08 | **No answer** — When no passage matches, the app shall say so, suggest other words and offer the User guide. | T | S | UC-59 |
| HLP-09 | **In the browser only, loaded on demand** — Answers shall be made in the browser from the bundled documents: no server, no AI model, and no question stored or sent. | T, I | M | UC-59 |
| HLP-10 | **Pictures** — A User guide answer shall show the picture of its passage, or else the first one of its section. | T | S | UC-59 |
| HLP-11 | **Offline help** — The app shall recognise common task phrases, offer the correction of one misspelled word, and ask which one is meant when a capacity question is unclear. | T | S | UC-59 |
| HLP-12 | **Page help** — Help about the open page shall name its saving and missing-data problems without reading personal records. | T | S | UC-59 |
| HLP-13 | **Feature discovery** — Every visible page, setting, active requirement and named change of a minor or major release shall be findable in Ask the app. | T | S | UC-59 |
| HLP-14 | **Reminder actions** — Ask the app shall let holders of the reminder right list reminders and open a draft; saving stays a separate step with the normal checks. | T | S | UC-59 |
| HLP-15 | **Admin shortcuts** — Ask the app shall offer the Admin actions the person's rights allow, checked when shown and again when opened. | T | S | UC-59 |
| HLP-16 | **App actions** — Ask the app shall offer the pages, tasks and record commands the person may use, and store no viewer's actions in its index. | T | S | UC-59 |
| HLP-17 | **Concept answers** — A "what is" question shall be answered with the matching concept of the User guide, with up to four permitted **Go to** buttons. | T | S | UC-59 |
| HLP-18 | **Other words for the same thing** — Abbreviations, synonyms and misspellings shall find the word the documents use. | T | S | UC-59 |
| HLP-19 | **Comparisons** — A question that compares two things shall show the answers for both together. | T | S | UC-59 |
| HLP-20 | **Related concepts** — An answer shall offer at most three related concepts as follow-up questions. | T | S | UC-59 |
| HLP-21 | **Retired text is never an answer** — Retired requirements and sections shall not be in the index of Ask the app. | T | M | UC-59 |

### 5.64 Where the app lives — App address (MOV) — UC-60

*Why: When the repository or the web address changes, people with an old copy must find the new one. Updates follow a new repository only with consent, as it is a security risk.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| MOV-01 | **One shared file** — The new web address and repository of a moved app shall be kept in one file in the Git data repository. | T | M | UC-60 |
| MOV-02 | **App address** — The Tool Owner shall set the app address in Admin → Pages & reports; everyone else sees it. | T | M | UC-60 |
| MOV-03 | **The notice** — A copy at the old address shall say on every page that the app has moved, with the new link. | T | M | UC-60 |
| MOV-04 | **Dynamic desktop links** — The desktop download links shall lead to the repository of the app address, or else to the built-in one. | T | M | UC-60 |
| MOV-05 | **The desktop updater follows only with the person's consent** — The desktop app shall take updates from a new repository only after the person agrees in its own dialog. | T | M | UC-60 |
| MOV-06 | **A repository switch** — The update source shall be changeable only in builds that allow it (off by default). | T | M | UC-60 |
| MOV-08 | **A guide for the move** — `docs/MOVE-GUIDE.md` shall give every step of a move, its undo and a checklist, and hold no secret. | T | S | UC-60 |

### 5.65 The monthly snapshot of Pulse Check (PSN) — UC-24

*Why: The figures of a month must stay as they were reported, whatever changes later.*

| ID | Requirement | Ver. | Pri. | Trace |
|---|---|---|---|---|
| PSN-01 | **One snapshot per month** — From the **15th** (UTC) the app shall save the previous month's snapshot by itself, once, at the first start by someone with the right (PSN-05). A month missed is saved at a later start until the next 15th. | T | M | UC-24 |
| PSN-02 | **What it holds** — The snapshot shall hold the figures of the pages for the month: releases, work, hours, utilization, team members and Time Writing gaps. | T | M | UC-24 |
| PSN-03 | **It waits for complete data** — The app shall save by itself only with Time Writing data read on or after the 15th and release data read after the month ended. From the **20th** it shall also accept older release data and name it in the snapshot. A source or chosen page without data always waits. | T | M | UC-24 |
| PSN-04 | **Nothing changes it** — A snapshot shall be stored as finished tables in its own file, created once. The app shall not replace, edit or remove it; a later fetch, lock, setting or formula changes nothing in it. | T | M | UC-24 |
| PSN-05 | **Who may** — The right **Pulse Check: save the monthly snapshot and choose its pages** (permissions 18; at first Tool Owner, Admin and People Manager) shall be needed to save a snapshot and to choose its pages. | T | M | UC-24 |
| PSN-06 | **Monthly snapshots** — Pulse Check shall have the tab **Monthly snapshots** for everyone who sees Pulse Check: choose the month (**Snapshot of**) and the **Page**; who saved it and when; read-only tables. A file that cannot be read is refused as a whole with the reason. | T | M | UC-24 |
| PSN-07 | **Download (Excel)** — A snapshot shall download as one workbook with a sheet per table, for holders of the export right. | T | S | UC-24 |
| PSN-08 | **Save it by hand** — While the month due is not saved, the tab shall say what it waits for and offer **Save snapshot…** to holders of the right, with a confirmation that names older or missing data. | T | S | UC-24 |
| PSN-09 | **Pages in the snapshot** — Holders of the right shall choose the pages of the next snapshots with **Edit pages…**: the parts of PSN-02 (all at first), Risks, Improvements, AI Initiatives and shared On-Demand pages; 1 to 40. Saved months keep their pages. Private pages and dashboards are not offered. | T | M | UC-24 |
| PSN-10 | **Names of the pages** — A page of the snapshot shall be named **group → page → tab** as in the menu, in **Page**, **Edit pages…** and the list of pages; also in a month saved with the first, short names. A page no longer found keeps the name saved with it. | T | S | UC-24 |

## 6. Non-functional requirements

| ID | Requirement | Ver. | Pri. |
|---|---|---|---|
| NFR-01 | The app shall function with no server component other than static hosting and the external systems in §1.2. | I | M |
| NFR-02 | The app shall keep at least 14,000 work items in IndexedDB and reload them. | T | M |
| NFR-03 | Requests to Azure DevOps from the desktop proxy shall time out after 45 s. Web update checks shall time out after 15 s. | T | S |
| NFR-04 | Every write to Azure DevOps shall be confirmed by reading the item back. When confirmation is not possible, the app shall say the write could not be confirmed and shall not retry automatically. | T | M |
| NFR-05 | PAT input fields shall be password fields, and the desktop proxy shall remove the PAT from any Azure DevOps error text it returns. The redaction shall apply to the PAT as sent (trimmed). | I, T | M |
| NFR-06 | The desktop window shall open at 1440 × 920 px and shall not be resizable below 1024 × 700 px. | I, D | S |
| NFR-07 | The source repository shall contain no production data, tokens or employee details. | I | M |
| NFR-08 | **Small first download** — The first download shall hold only the shell and Home, and its main script shall stay under 300 KB compressed. | T | S |
| NFR-09 | **Content-Security-Policy** — The built app shall allow scripts only from its own files, requests only by https, and no frames or form posts. | T | S |
| NFR-10 | **Preact** — The app shall run on Preact, pinned to an exact version, with the behaviour of React. | T, I | S |
| NFR-11 | Reading the releases of a Windchill export of 40,000 rows shall take under 2 seconds on a CI runner, so the window never stops responding while an export is read. | T | M | UC-12 |
| NFR-12 | **A Digital Platform page stays responsive with large data** — With 1,500 releases and 7,500 board items, opening a Release page again shall block it for at most 2 seconds. | T | M | UC-12 |
| NFR-13 | Crafted or very long data (a rich-text field or comment of 300,000 characters, a chain of 10 formula columns) shall not freeze a page: each is read or checked in under 1.5 seconds on a CI runner. | T | M | UC-08 |
| NFR-14 | **One page that fails does not stop the app**: when a page cannot be drawn, the menu and the top bar shall stay. The page shall show the reason with **Try again**, **Go to Home** and **Export JSON backup now**. | T | M | UC-15 |

## 7. Interface requirements

| ID | Requirement | Ver. | Pri. |
|---|---|---|---|
| IF-01 | Azure DevOps: the app shall use REST API version 7.1 by default, or the connection's API version, falling back per DSK-05 in the desktop app. | T | M |
| IF-02 | **Writes to Azure DevOps** — The app shall write to Azure DevOps only to create work items, change their listed fields and add comments; it shall delete nothing. | I, T | M |
| IF-03 | GitHub: the app shall use the repository contents API with a fine-grained token that has Contents: Read and write. | I | M |

## 8. Open issues

The open issues (OI-NN: as-built behaviour that is ambiguous, inconsistent or may not match intent, each needing a decision from the product owner) and the known bugs are kept in one register, [KNOWN-ISSUES.md](KNOWN-ISSUES.md). Requirement rows that have an open issue attached refer to it by ID. None of them is changed silently.

## 9. Traceability

The complete trace — use case → user requirement → system requirement → detailed requirement → test case → UAT day → software component — is generated from these documents by `node scripts/traceability.mjs` into [TRACEABILITY-MATRIX.md](TRACEABILITY-MATRIX.md), and `pnpm test` fails when the generated matrix is out of date or a requirement is not covered. The forward trace from requirement to test cases is also kept by hand in [TEST-PLAN.md §7](TEST-PLAN.md#7-requirements-coverage-matrix).
