# I&D Quality Demand Planning — User guide

This guide shows how to use the app day to day: how to get started, find your way around, write your time, keep the backlog tidy, read the reports, build On-Demand pages and charts, and look after the shared setup. Each chapter is a set of short tasks with the steps to follow.

Every screenshot and clip in this guide was made from **synthetic data** — the app's built-in sample dataset and made-up pages, people and numbers (Ana Costa, Ben Okafor, Chen Wei and so on, all `@example.com`). None of it is real team data. The pictures are regenerated from the app itself, so they match the build you are reading this in; your own screen will show your team's data and may differ in details.

The clips have no sound. Every clip repeats steps that are written out in full next to it, so you never need to watch one to follow a task.

## Contents

1. [What's new — v10.25.1 to v15.29.0](#whats-new--v10251-to-v15290)
2. [Before you start](#before-you-start)
3. [Getting started](#getting-started)
4. [Finding your way around](#finding-your-way-around)
5. [Roles and rights](#roles-and-rights)
6. [Daily work](#daily-work)
7. [Reports](#reports)
8. [Release Details](#release-details)
9. [On-Demand pages](#on-demand-pages)
10. [Insights: charts, KPI cards and narratives](#insights-charts-kpi-cards-and-narratives)
11. [On-Demand Dashboards](#on-demand-dashboards)
12. [Sharing: PDF and interactive HTML](#sharing-pdf-and-interactive-html)
13. [Admin](#admin)
14. [Troubleshooting and FAQ](#troubleshooting-and-faq)
15. [About this guide](#about-this-guide)

## What's new — v10.25.1 to v15.29.0

This chapter lists what changed for you from version 10.25.1 to 15.29.0, grouped by area. For each change it says what it does for you, where to find it and how to use it. The version that brought it is in brackets. The full description of each area is in its own chapter.

### New in getting started and settings

**Git storage is in My settings** [v15.29.0]

Your data repository, your Git token and **Load everything from Git** are now with your Azure DevOps servers and PATs. All of them are set on this computer only.

1. Click your initial at the top right and choose **My settings**.
2. Open **Servers and PATs**. Git storage is under the servers.

Old links, the Get started step and **Search settings** open the new place.

**The shared planning data is one file per part** [v15.0.0]

People, capacity settings and the other shared parts each have their own file in Git. Two people who save different parts no longer get in each other's way. Update the app on every computer: an older version still shows the data as it was before the move.

**Settings right where they count** [v15.11.0, v15.12.0]

A tile or figure that depends on a shared setting has a small orange **⚙** after its name, if your role may change that setting.

1. Click the **⚙** next to the tile, for example **Capacity** on Time Writing.
2. Change the one setting in the pop-up and save it.

The **⚙** at the top right of a page, **Settings for <page>**, lists every setting the page uses. See [Admin](#admin).

**One Edit… per capacity setting** [v15.11.0]

In **Admin → Capacity & time → Capacity**, Standard deductions, Funded hours per day, Team Holidays and Training Epic, Utilization bands and NPRA maximum each have their own **Edit…**. A save changes only that setting.

**Admin pages rearranged** [v13.0.0, v14.17.0, v15.4.0]

Admin has nine pages: **Overview**, **Streams**, **Feature setup**, **PO & Team mapping**, **PI Review setup**, **People & access**, **Capacity & time**, **Pages & reports** and **Data & history**. Old links and Search settings open the new place.

**Version history on the Documentation page** [v15.9.0]

1. Open **Data & governance → Documentation**.
2. Choose the **Version history** tab. It lists every version with its date and changes, newest first. Filter it by **Kind**, or search it.

### New on Home and in the menu

**QMS-0025 and Backlog Health moved** [v10.38.0]

The QMS-0025 backlog is the last entry of **My Work**. **Backlog Health** is in **Data & governance**, before Documentation. The **I&D Board** heading is gone.

**A Resource Mapping tile on Home** [v12.3.0]

When the On-Demand page Resource Mapping exists and you may open it, Home has a tile that opens it.

**Results of a fetch in Background jobs** [v15.21.1]

The results of **⟳ Time Writing**, **↻ Refresh** / **Fetch all** and **Save preview** / **Discard** are now entries in **Background jobs** in the top bar, not a notice above every page. A failed fetch is an entry that needs a look.

### New in Time Writing

**Leave and holidays in a block of their own** [v15.21.2, v15.23.1, v15.24.0, v15.24.1]

In **Your activities**, your leave and the public holidays of the month sit below the work rows, in the **Leave and holidays** block. Your training rows stay with your work rows.

1. Open **My Work → Time Writing**.
2. Scroll to **Leave and holidays**. Each public holiday of your region is a row there, already taken off your capacity. Do not add it as leave.
3. To plan leave, open **▸ Leave to add (n)**, tick only the leave you take this month and enter its hours.

The card "Holidays already added for you" is gone: the holidays are rows of the block.

**Change a holiday's hours** [v15.6.0, v15.24.0]

1. In the **Leave and holidays** block, choose **Edit hours…** on the holiday's row.
2. Enter the hours, for example 4 for a half day, and save.

A holiday of your own region needs no extra right. One for everyone or for another region needs the right *Holidays and common activities*.

**The actions are on the top row** [v15.21.2]

**Your activities for <month>**, **＋ Add a new activity**, **Close Features**, **Close Tasks** and the save button share the page's top row. The row stays in view while you scroll.

**User Story ID and Task ID columns** [v14.26.0]

Your activities shows the **User Story ID** and the **Task ID** of each row. Click one to open the item in Azure DevOps. Hide them with **Columns**.

**Leave pills name the type** [v15.11.1]

A leave or training row shows **PTO**, **Sick Leave**, **Unplanned Leave** or **Training**, read from the User Story title or the Task title.

**Planned leave lowers your capacity at once** [v14.2.0]

Leave and holidays count as *actual if recorded, else planned*. Leave you plan ahead lowers your Capacity straight away. The **Planned hours** and **Actual hours** tiles leave out leave and holidays.

**New Time Writing items go in the current PI + Sprint** [v15.10.0]

A new Time Writing story or month Task is created in the PI and Sprint of the day it is created. When today is between Sprints, it goes to the last Sprint that ended (if it ended at most 30 days ago), and the result says so. Otherwise it goes to the project root, and the result says so.

**Month Task states kept for you** [v12.8.0]

After each fetch, the background job **Month Task states** closes your own month Tasks of a locked month and sets a New Task with hours to Active.

### New in My Work

**Edit hours when you close a Task** [v15.3.0]

1. Choose **Close** on a Feature or User Story.
2. Under each Time Writing Task being closed, check **Original Estimate (h)** and **Completed Work (h)**, and change them if needed.
3. Tick **I have updated my Time Writing hours**, then close.

**Training on My Tasks [Board]** [v15.13.0]

Your training under the Team Holidays and Training Epic is listed like your other work. PTO, Sick Leave and Unplanned Leave are not on the board: plan them on **Time Writing → Leave and holidays**.

**Your Time Writing stories have a chip of their own** [v12.6.0]

On **My Tasks [Board]**, the **Auto Time Writing US** chip lists your Time Writing User Stories. **+** on such a row opens its month Tasks.

**Move Time Writing items out of the project root** [v15.10.0]

1. Open **My Work → Sprint check**.
2. The panel **Time Writing items at the project root** counts your open Time Writing stories and month Tasks that have no Sprint.
3. Choose **Move Time Writing items to the current Sprint…** and confirm.

**Track hours per User Story** [v15.2.0, v15.28.0]

A Feature can have its month Tasks under each User Story instead of one Time Writing story. Tick **Track hours per User Story** in **New Feature**, or switch a Feature or a whole Epic on in **Admin → Feature setup → Hours per User Story**. See [Track hours per User Story](#track-hours-per-user-story).

**Person leaves out people not in the team** [v15.17.0]

The **Person** picker in the top bar and on My PI Review no longer lists people marked **Not part of the team** in People & access.

**New Feature: one acceptance field, and Priority** [v12.7.0, v13.1.0]

**Acceptance Criteria (Feature DoD)** is the one required acceptance field. **Description (optional)** is below it. The Feature section has **Priority** (1–4, default 2).

**Your own User Story templates** [v13.2.0]

Everyone can keep templates of their own under **Admin → Feature setup → User Story templates → My templates**. See [Your own User Story templates](#your-own-user-story-templates).

### New in PI Review

**PI Review and My PI Review** [v10.26.0, v10.33.0]

**Data Insights → PI Review** lists the Features of a PI and their Discussions. **My Work → My PI Review** lists your own Features of the PI.

1. Choose the **PI**.
2. Choose **Review…** on a Feature, fill in the form and press **Post to Azure DevOps**.

**Releases in the Insights of PI Review → Summary cover the PI's dates** (PIS-13)

An Insight over Releases per stream, Completed releases or Pulse Check · Counted releases shows every month the PI's dates touch, each with the releases of the PI's own days only. A PI ending on 9 December shows its releases of 1–9 December under December; those from 10 December on belong to the next PI.

**Only reviews headed "Feature Review for PI …" count** [v14.0.0]

The app writes this first line for you. A review without it shows **Not reviewed**. An old-format review of yours shows **Old format — convert**: press **Convert…** on My PI Review to rewrite it.

**Edit and update reviews** [v10.44.0, v12.2.0, v14.19.0]

- **Edit review…** changes your own review in place.
- Tick several Features on My PI Review and choose **Update review for N…** to fill in all their reviews in one table.

**The Summary dashboard** [PIS-14…PIS-18]

**PI Review → Summary** ends with the **Summary dashboard**, shared by the team.

1. Choose **＋ Add block…** (Tool Owner and the roles allowed to build On-Demand Dashboards).
2. Pick the block type and the **Data source** — any source of the app you may see, your On-Demand table pages included.
3. Tick **Show as a slide in the PI Review Meeting**, type the **Slide topic** and the **Page**, and choose **Add block**.

The blocks show the chosen PI; change **Year**, **Quarter** or **Month** to look at another period for yourself. **Conduct PI Meeting** puts the ticked blocks on slides such as **Quality – Pg 1**, always for the PI.

**Features closed in the PI** [PIS-19]

The Summary table's column **Features closed in the PI** counts each person's own Features (Assigned To) closed between the PI's start and finish. Click a count to see the Features; hide the column with **Columns**. In ＋ Add block… the people of the review offer the same number as **Features closed in the PI**.

**Product Owners review their Epics** [v14.5.0]

On My PI Review, **My Epics (as Product Owner)** lists the Features of the Epics you own.

**Conduct the PI Review meeting** [v12.9.0, v14.20.0, v14.25.0, v14.29.0]

1. On **PI Review**, choose **Conduct PI Meeting** to build the meeting as one HTML file, or **Download .pptx** for a PowerPoint deck.
   A pop-up first shows the **Agenda sentence**, the **teams** with their Epics and Features, **General / Misc** and the Epics in no team: check them, use **Edit teams…** or **Edit meeting presentation…** to correct them (Scrum Master, Tool Owner), then **Continue** (PIR-234…PIR-238). With teams, the Features moved to a later PI are read first; Continue waits until they are.
   General / Misc is **not included by default**: the meeting leaves out its Features, and the pop-up then says "Not included in the meeting: n Features, m people" (they stay in the Summary and the review). Tick **Include General / Misc in the PI Review Meeting** in **Admin → PI Review setup → Teams** to include it (PIR-275…PIR-278). The Learnings and Struggles of those Features are still on the Topics for discussion, Learnings, Struggles and Learnings and Struggles per person slides — they are not limited to the Epics tagged to a team (PIR-297).
2. **Open PI Meeting** shows it in the app. In **Conduct**, use **Arrange slides** to move and hide slides, then **Save arrangement to Git**.
3. **Download HTML** saves a copy in Git while **Also save a copy to Git** is ticked.

See [Present the meeting: Open PI Meeting, slides and the PowerPoint template](#present-the-meeting-open-pi-meeting-slides-and-the-powerpoint-template).

**The team's PowerPoint template** [v14.20.0, v14.31.0]

The Scrum Master or the Tool Owner uploads the template in **Admin → PI Review setup → PowerPoint template** with **Upload template…**. The **Template check** lists, per template slide, the placeholders found.

**Learnings and Struggles per person** [v15.1.0]

The meeting has one slide per person with their Learnings and Struggles side by side.

**Scrum Masters see the team insights** [v14.29.0]

The Scrum Master sees Team overview, Pulse Check, PI Review and the KPI tracker by default, so they can conduct the meeting.

### New in the reports

**Team Capacity** [v14.33.0, v14.34.0]

**Data Insights → Team Capacity** shows each member's capacity, planned and actual work for the month. It lists everyone in the team, also someone who has not written any time yet.

**Team workload grouped by Role, then Region** [v15.20.0, v15.22.0]

The table opens grouped by Role and, inside each role, by Region, with subtotals. **Group by** is on the filters' line, after **Reset filters**. The Product owner filter is gone: use **Stream**.

**Plan status, Actual status and "Not completed"** [v15.23.0, v15.25.0]

- **Plan status** reads **Planning not completed** when a member's planned work is below 50 % of their available hours.
- **Actual status** reads **Actuals not completed** in the last week of the month when their actual work is below 50 % of their plan.
- The tile **Not completed (people)** counts both.
- The **Status** filter shows one status, for example **Plan: Planning not completed**.

Set the shares with **Planning not completed below (% of available)** and **Actuals not completed below (% of plan)** in the Utilization bands.

**Actual hours highlighted** [v15.20.0]

The Actual work, Actual utilization and Actual free cells are tinted by their band, and amber when actuals are not completed.

**Historical hours on Team Capacity** [v15.15.0]

A month before the Historical hours cut-off shows the imported hours instead of Azure DevOps.

**v3 is the default calculation** [v15.5.0, v15.7.0]

The built-in calculation profiles are **v1 — Old Calculation**, **v2 — Current** and **v3 — Current with standard deductions**. v3 is the default: the monthly Travel, Breaks and Meetings hours come off every capacity figure.

**My dashboard is shorter** [v15.8.0]

Release counts and Signed by me are no longer on My dashboard. The release counts stay on the Clinical Platform, Digital Platform and Interoperability pages and in Pulse Check.

**Fix Time Writing titles on Backlog Health** [v14.27.0]

1. Open **Data & governance → Backlog Health**.
2. Choose **Fix Time Writing titles…**, check the list and choose **Rename n items**.

Time Writing stories and month Tasks are listed on Backlog Health but no longer counted [v15.10.0].

### New on the Release pages and in bulk creation

**Start and Target dates for Digital Platform bulk Features** [v11.1.0]

Digital Platform **Create Features** sets each Feature's Start date and Target date from the DRPE Date and the DDT Date. A tick box creates a Time Writing Task for every month between them.

1. To use other date columns, open **Admin → Streams → Bulk creation**.
2. Under **Digital Platform bulk creation dates**, choose **Edit dates…**, pick the columns and choose **Save to Git**.

**Create Feature on a Digital Platform release works like Create Features** [v11.3.0]

New Feature opens with the Digital Platform bulk creation Epic, the title, the Release Classification, the QE and the dates filled in.

**Sprint from** [v11.3.0]

In **Admin → Feature setup → Setup per Epic → User Stories**, each story has **Sprint from**. A story with, for example, **DDT Date (DT)** goes in the Sprint that holds that date of the Digital Platform release.

When that date falls between two Sprints, the story goes in the last Sprint that finished before it, and the note says so. A date inside a finished Sprint still keeps the default Sprint.

**Digital Platform milestone Sprints** (preview, Off by default)

The app can put the PRD, SFV and DT User Story of a Digital Platform release in the Sprint in which the milestone was done and close it, and move the IQOQ stories to the latest of those Sprints for a person to verify and close. See [Digital Platform milestone Sprints](#digital-platform-milestone-sprints) under Release Details.

1. To see what it would do, open **Admin → Streams → Bulk creation → Digital Platform milestone Sprints** and choose **Show the list**, or look at the column **Milestone User Stories** on **Release Details → Digital Platform**.
2. To switch it on (roles with *Stream options*), choose **Edit automatic updates…**, set **Automatic updates** to **On** and choose **Switch on and save to Git**.

**The QE comes from an On-Demand page** [v11.0.0]

The QE Mapping page is gone. Digital Platform and Interoperability take the QE from the **Resource Mapping** page or another On-Demand page, set under **QE from page** in Setup per Epic.

### New in On-Demand pages and dashboards

**Choose the page type with tick boxes** [v14.11.0]

**＋ Add page…** and **＋ Add tab…** offer **Table (Build your own)**, **Table (Query)**, **Insights** and **Dashboard**.

**Table (Query) pages** [v14.11.0, v14.14.0]

A Table (Query) page shows the rows of an Azure DevOps query, read with each viewer's own PAT. Use a saved query or paste a **Custom query (WIQL)**. **⋯ → Change query…** changes it. See [Table (Query) pages](#table-query-pages).

**Start a table from a file** [v14.13.0]

Make the columns and rows of a new Table (Build your own) page from an Excel or CSV file. **Upload Excel…** also offers to add the file's new columns. See [Start a table from a file](#start-a-table-from-a-file).

**Excel template and bulk upload** [v10.32.0]

**⋯ → Download Excel template…** and **⋯ → Upload Excel…** add and update many rows at once. See [Add and update many rows from Excel (bulk upload)](#add-and-update-many-rows-from-excel-bulk-upload).

**Replace a value in a column** [v10.27.0]

**⋯ → Replace…** changes one value in every row, for example when a QE hands over their work.

**Group by and Filter by column** [v10.41.0]

On-Demand tables group by up to four columns and filter under each heading. See [Group by and Filter by column](#group-by-and-filter-by-column).

**Pivot table with nested rows and columns** [v10.42.0]

The chart type **Pivot table** groups rows by up to three fields and columns by up to two, with subtotals.

**Built-in lists from Azure DevOps** [v10.45.0]

A column can pick from a team list, such as the QE list. See [Built-in lists: the QE list from Azure DevOps](#built-in-lists-the-qe-list-from-azure-devops).

**Azure DevOps queries as data sources** [v10.48.0]

A dashboard block can read a stream's query, the Tool Validations queries, your own views or a saved query added with **⋯ → ＋ Add Azure query…**.

**Tabs and insights on a page** [v15.21.0]

**⋯ → ＋ Add tab…** adds a tab to a page. **⋯ → ＋ Add insights…** adds a chart to a page you choose.

**Publish report pages as interactive HTML** [v15.26.0, v15.27.0]

Team Capacity, Team overview, the KPI tracker, each Release page, Snapshots and Backlog Health have **Publish interactive HTML…**.

1. Set the page's filters.
2. Choose **Publish interactive HTML…**. On Team overview, untick the **Tabs** you want to leave out.
3. Choose **Totals only** or **By team member, with names** under **People’s figures**, and press **Publish now**.

The new right *Publish report pages as interactive HTML* decides who may do this.

**Time Writing hours in a published dashboard** [v15.16.0, v15.18.0]

Blocks over the Time Writing hours are published as totals without names by default. Figures from fewer than 3 people are hidden.

### New in Other views, Git and access

**Broadcasts** [BRD-01…BRD-12]

A notice for the whole team, or some roles, at the top of every page for a set number of days.

1. As an Admin or the Tool Owner open **Admin → Pages & reports → Broadcasts** and choose **＋ Add broadcast…**.
2. Type the **Message** (plain text, up to 300 characters), choose **Info** or **Warning**, the **Start date** (today) and the **Number of days** (7; 1 to 30), and the **Audience** (empty: everyone). Choose **Add broadcast**.
3. Everyone in the audience sees it from the start day when they next open the app or load from Git. **Dismiss** hides it for you in this browser; after its last day it goes by itself. **End now** or **Remove** in the list stops it earlier.

**Links and tasks in a broadcast** [BRD-13…BRD-20]

1. In **＋ Add broadcast…**, choose **＋ Add link** (up to 3): **A page of the app** and the page (every page of the menu, grouped as in the menu: the built-in pages, your own added pages and the Release Details streams), or **A web link** and its address (it must start with https://), and the **Button text** if you want another one.
2. To give a few people a task, open **Assign to people** and tick them. Only they see it; the roles are not used.
3. Each of them gets a pop-up **A task for you** when they open the app — as the PI review reminder — with the message, the links and **Mark as done**. **Later** closes it until the next time they open the app; the notice stays at the top of every page.
4. When they have done it, they choose **Mark as done**: it is gone for them. The **Done** column of the list shows "1 of 2 done" (point at it for the names). When everyone is done, the broadcast is **Completed** and nobody sees it any more.

**Other views are yours** [v12.0.0, v11.2.0]

Your own views are saved in a file of your own in Git and nobody else sees them. Delete one from its page with **⋯ → Delete this view…**.

**Starter views for your role** [v12.5.0]

Your admin can give everyone with your role a starting set of views. They appear under **Other views** in your menu.

**Load latest Release Details** [v12.4.0]

When the shared Stream mapping changed, a pop-up asks you to **Load latest Release Details**. The load runs in Background jobs.

**Which connections are used, and cleaning up** [CON-156…CON-158]

1. Open **Admin → Streams → Stream mapping**. The column **In use** says **Used** for each connection a stream reads, and **Not used** (with why) for the others.
2. Choose **Clean up duplicates… (n)**. Each unused connection shows its server · project, when it was last fetched and its query (**Show the query**).
3. Tick the ones to remove. **Download backup (JSON)** keeps their definitions on your computer (never a PAT).
4. Choose **Remove … for everyone**. Each is backed up in Git; **Removed connections** can restore it.

**Remove a view for everyone** [v10.29.0]

The Tool Owner removes a shared view from every computer in **Admin → Data & history → Other views → ⋯ → Remove for everyone…**.

**Access for emails not in Azure DevOps** [v12.3.1]

Role rights lists the app access of emails that nobody in Azure DevOps has. You need the right to edit roles.

1. Open **Admin → People & access → Role rights**.
2. Under **Access for emails not in Azure DevOps**, choose **Give access by email…** to add an email and its roles.
3. Choose **Remove…** on a row to take that access away. It asks first.

## Before you start

### What the app is for

I&D Quality Demand Planning brings the team's demand, capacity and releases into one place. It reads the Time Writing backlog (QMS-0025) and the release streams from Azure DevOps, adds the team's own tables (On-Demand pages such as CoNQ), and keeps what the team shares — the setup, roles, pages and charts — in a private Git repository. It runs in a browser and as a desktop app for Windows and macOS.

### Three things to know

- **Your tokens stay with you.** Your Azure DevOps PAT and your GitHub token are kept only in your browser or desktop app. They are never saved to Git, to a backup or to SharePoint, and nobody else gets them.
- **Writes go to the cloud only.** The app writes work items only to Azure DevOps in the cloud (dev.azure.com). The on-premises Azure DevOps Server is always read only.
- **What you see depends on your role.** Your roles decide which pages you see and which buttons work. A greyed-out button always says why.

## Getting started

New to the app? The [Quick start](QUICK-START.md) shows the first steps on two pages.

<video controls muted preload="none" src="user-guide/media/clip-first-steps.webm" poster="user-guide/media/clip-first-steps.png" title="First steps in the app"></video>

*Clip: Home, the menu, My settings, Time Writing, My Tasks [Board] and My dashboard. The steps are written out in this chapter, [Finding your way around](#finding-your-way-around) and [Daily work](#daily-work).*

### Open the app

**In a browser.** Open the address your team uses for the app. The first time, each page loads for a moment ("Loading the page…"); after that it opens at once.

**As a desktop app.**

1. In the app (in a browser), press **⬇ Desktop app** at the bottom left of any page. The download for your computer is highlighted.
2. **Windows:** run `Demand-Planning-Hub-Setup.exe`. Windows SmartScreen may warn that the installer is not signed: choose **More info → Run anyway**.
3. **macOS:** open `Demand-Planning-Hub-mac.dmg` and drag the app into Applications. The first time, right-click the app and choose **Open**.

The desktop app keeps your data and tokens in your user profile. It checks for a newer version when it starts and every four hours — see [Updates of the desktop app](#updates-of-the-desktop-app).

### The guided tour

The very first time the app is opened in a browser or the desktop app, before anything is set up, a short **guided tour** starts by itself, before Get started. Its fifteen steps are those of the [Quick start](QUICK-START.md), each pointing at the exact button or field it names: Home, the menu, **↻ Refresh**, **Setup · n/4**, Background jobs, your initial (profile and My settings), the reason line of a greyed-out button, then on Time Writing the **month** in the top bar, **＋ Add a new activity**, the **Planned (h)** and **Actual (h)** columns and the save button, on My Tasks [Board] the type filter, **Edit** and **Close <type>**, and on My dashboard **＋ Add block…**.

1. Each step opens its page and outlines the button or field it explains, with a small pop-up next to it. The tour only points: nothing is clicked or saved.
2. Press **Next** (**Finish** on the last step) or **Back**. **Skip tour** or **Escape** ends it at once.
3. When it ends you are back on the page you started from, and Get started opens if setup steps are open.

- A step your role or data does not show is explained in the middle of the screen.
- The tour changes nothing: it only remembers, in this browser or desktop app, that it has been shown.
- **Take the tour** in your profile (your initial at the top right) shows it again at any time.

### The Get started pop-up

A new user sees **Get started**, a short list of what to set up, in order. Each step shows whether it is done, and you can fill in what it needs right there.

![The Get started pop-up with its four steps](user-guide/images/get-started.png)

1. **Connect Git storage.** Paste your GitHub token and press **Connect**. This brings in the team's connections, Feature setup, holidays and roles.
2. **Azure DevOps token (PAT)** of the Time Writing connection: paste it and press **Save PAT**.
3. **Your work email.** **Detect from my token** reads your email from a work item assigned to, created or changed by you; confirm it with **Save email**.
4. **Fetch data** with **Fetch now**.

Each step has **ⓘ Info**; a step waits until the one above it is done (*After the step above*). The optional steps under them (such as **Region and role**) can be done later.

The pop-up opens by itself while a required step is open, until you tick *Don't show again automatically*. The **Setup · n/4** button in the top bar opens it again at any time.

### Connect Azure DevOps: one PAT per server

Your Azure DevOps personal access token (PAT) is entered once per **server** and used by every connection on that server.

1. Click your initial at the top right and choose **My settings**.
2. Open **Servers and PATs**.
3. Paste the PAT of each server you use, and save. **＋ Add server** adds another server with its own PAT.

![My settings: your work email, servers and PATs, your own views](user-guide/images/my-settings.png)

- The PAT stays on this computer, in this browser or desktop app. It is never saved to Git or to a backup. Each person uses their own.
- The Time Writing PAT needs **Work Items (Read & Write)** to save hours and create work, and **Project and Team (Read)** to read the team.
- The on-premises server is read only: its PAT only needs read access.

### See how fast connections, Git storage and pages are

**My settings → Connection speed** shows what the app measured on this computer, in three tables. Nothing has to be switched on.

**Connection speed** has one row for every connection saved on this computer.

| Column | What it shows |
|---|---|
| Connection | The name of the connection. |
| Source | Where the data measured last came from: **Azure DevOps** (a fetch) or **Git copy** (the connection's data loaded from Git storage). |
| Last fetched | When that fetch or load started. If a later fetch failed, the line "Last fetch failed" with its date and time is shown below. |
| Duration (s) | How long it took, until the result was saved in the app (for a Git copy read when the app starts: until its file was read). |
| Items | How many work items it brought. |
| Requests | How many requests the app sent for it: to Azure DevOps or, for a Git copy, to Git. |
| Longest freeze (s) | The longest time the page stopped responding meanwhile ("Not measured" in a browser that cannot report it). |
| Class | **Normal** or **Heavy**, with the reason. |
| Override | Your choice for this computer: Automatic, Always cache or Never cache. |

- A connection that was never measured is listed too. In place of the numbers it shows why: **Last fetch failed** with the date and time (and the error, until you reload the app), **No PAT on this computer**, or **Not fetched on this computer yet**. Its class is "Not measured".
- A fetch that fails is not measured. Only its time is kept, until the next fetch that succeeds.
- A source is Heavy when the median of its last three measurements is over 5 seconds, the latest one brought more than 2,000 items, or it stopped the page for more than 0.5 seconds (the thresholds, unless an admin changed them). It returns to Normal after three in a row under all three.
- Azure DevOps and the Git copy are measured apart. Each keeps its own last five measurements and its own class; the row shows the one measured last.
- For now the class and the override are shown only. They do not change how a connection is fetched or loaded.

**Git storage** shows the read of the shared files when the app starts with Git storage connected: the planning data, the connection setup and the Windchill exports. The on-prem view data (web app) is read after the fetch at start, file by file, and each file is measured in the Connection speed table instead.

| Column | What it shows |
|---|---|
| Last read | When the latest read at start began. |
| Duration (s) | How long it took. |
| Median of the last n (s) | The middle value of the reads kept (up to five). |
| Requests | How many requests the app sent to Git in that time. |
| Longest freeze (s) | The longest time the page stopped responding meanwhile. |

It shows "Not read on this computer yet." until the app has started once with Git storage connected and the planning data loaded. A file a page reads later is not part of it.

**Pages** has one row for each page you opened, the slowest first.

| Column | What it shows |
|---|---|
| Page | The name the page has now. A page that no longer exists is not listed. |
| Last opened | When you last opened it. |
| Last draw (s) | How long it took to draw then, from opening it until it was on screen. |
| Median (s) | The middle value of the draws kept for that page (up to five). |
| Measurements | How many draws of that page are kept, 1 to 5. With one, the median is that single draw. |
| Longest freeze (s) | The longest time the page stopped responding in any of the draws kept. |

- The time ends when the page is first on screen. Data the page reads after that is not included.
- A view, an On-Demand page, a Settings page and a Windchill export each have their own row.
- Nothing is measured while the guided tour runs, when you leave the page before it is on screen, or while the window is hidden.
- Pages and Git storage have no class and no override.

Everything in the three tables stays on this computer, in this browser or desktop app: IDs, times and numbers only (the ID of an On-Demand page is made from its name). It is never saved to Git, a backup, a snapshot or SharePoint, and never sent anywhere. The figures belong to this computer and its network: the same connection or page can be slow here and fast on another computer.

An admin changes the three thresholds in **Admin → Capacity & time → Thresholds → Connection speed**.

After you save a single item on My Tasks, Sprint check or Time Writing, the app now updates that item on the page and does not fetch everything again. It still fetches everything when a save creates items, changes other items too, or could not be confirmed.

### Connect Git storage

What the team shares lives in a private GitHub repository: the planning data, the connection setup, roles, On-Demand pages, dashboards and the menu.

1. Open **My settings → Servers and PATs**. **Git storage** is under the Azure DevOps servers (or use step 1 of Get started).
2. The form starts with the team's repository and branch. Add your **GitHub token** and connect.

![My settings → Servers and PATs (Git storage)](user-guide/images/git-storage.png)

- Use a **fine-grained GitHub token** for that one repository: **Contents: Read-only** if you only read, **Read and write** if you save (for example rows, charts, baselines or people).
- With a read-only token the app shows the shared data, but saving buttons are greyed out with the reason.
- **The planning data is one file per part.** People, capacity settings, baseline rules, release scopes, setup links, Table defaults and the release-source settings each have their own file in the folder `setup/` next to the data file. The first **Save to Git** after the update moves them there in one commit (Background jobs: *Planning data moved to one file per part*) and leaves `planning-data.json` as it was, so older apps still open; update every computer, because an older app shows the data as it was at the move. After that, a save writes only the files you changed — a People change saves only `setup/people.json` (at once, with its change log entry). If a file is missing in Git, the Git storage notice names it and the next save writes it again.
- The token stays in your browser, like the PAT.
- **"… was not found, or the token cannot access it."** means your token cannot read the repository (or the branch is wrong). The app then keeps everything you had — your streams, connections and PATs — and changes nothing until the token works; ask for access to the repository. After you change the repository, your connections are kept: the first start only adds the new repository's connections. **My settings → Servers and PATs** and **Admin → Data & history → Connections in Git** tell you what differs.

### Your work email

The app recognises you by **your work email**, as Azure DevOps shows it. It finds your work on My Tasks [Board], drives your Time Writing prompts and your roles, and is assigned to the Features you create.

1. Open **My settings → Your work email** (click your initial at the top right, or your name at the bottom of the menu).
2. Type your email, or use **Detect from my token**, and save.

The email stays on your computer: it is not part of the shared setup, so updates, a sync from Git or a change to a connection never change it.

### Try it with the synthetic sample

You can look around before anything is connected.

1. Press **Load synthetic sample** (on a page with no data, or in **Admin → Data & history → Demo data**).
2. The banner "Showing a synthetic sample dataset, not Azure DevOps data" stays on every page while the sample is loaded.

- Nothing is written to Azure DevOps while the sample is loaded: every write is refused with "Synthetic sample data is loaded: nothing is written to Azure DevOps. Fetch your data first."
- On-Demand pages are read only while the sample is loaded.
- **↻ Refresh** in the top bar fetches your real data and replaces the sample.

## Finding your way around

### Home and the menu

The app opens on **Home**: one tile per area. Click a tile to open the area, or one of its small buttons to go straight to a page. **+n more** shows the rest; the search box at the top filters tiles and pages as you type. You only see what your roles may open; My Work shows how many open items you have.

![Home with the synthetic sample loaded](user-guide/images/home.png)

The menu on the left groups the pages: **Data Insights**, **My Work** (ending with the QMS-0025 backlog), **Release Details**, **Other views** (your own read-only views and the other Windchill exports, when you have any), **On-Demand**, **Data & governance** (with **Backlog Health** before Documentation) and **Admin**. QMS-0025 and Backlog Health were under **I&D Board** in earlier versions; that heading is gone, and who may open them has not changed.

![The menu](user-guide/images/menu.png)

- **Release Details** is one list: **BRITE**, then every stream — Azure DevOps and Windchill exports alike — from A to Z, then **＋ ECP export** and **Import Windchill export**.
- Click a group heading to fold or unfold it; **Expand all** / **Collapse all** do every group at once. The app remembers your choice.
- **«** in the menu header folds the menu to icons; **»** shows the names again.
- **Customize menu** (profile menu) pins or hides pages in your own menu. The entries of **Release Details** (Digital Platform, Clinical Platform and the other streams, the Windchill exports) have the **Pinned** box only: tick it to see the entry under **Pinned**. A stream that is not set up yet is listed as "not set up" and shows nowhere until it is.
- **A page's button on Home** (NAV-62): "＋ {its label}" in Home's head, next to Record Risk, for each page put on Home with **Show a button on Home**; for a table page it opens the page's **New row** form right there (Save to Git adds the row and Home stays), a Dashboard or query page opens. Each page put on Home with **Show a button on Home** (in ＋ Add page and in Admin → Pages & reports → Menu groups & pages → Edit), with its own label or the page name. **＋ Add page…** on Home (for those who may add pages) opens Add page with that box ticked; untick it in Edit to take the button away.
- **Classic view** (profile menu) opens the app on My dashboard instead of Home; **Tile view** switches back.

On a phone the menu is behind **☰** at the top left; it closes when you choose a page.

![The menu on a phone](user-guide/images/phone-menu.png)

### The top bar

![The top bar: Setup · n/4, ↻ Refresh, the month and your initial outlined](user-guide/images/qs-top-bar.png)

- The **page title** (hover it for what the page is for).
- **Setup · n/4** while Get started has open steps.
- **⟳ n running** while background jobs run (see below).
- The **data status** chip with **↻ Refresh**, which fetches every connection again.
- The **month** for pages that show one month.
- The **theme** button: **Auto → Light → Dark**.
- **Ask the app**: ask how to do something, where to find it or what the app can do (below).
- Your **profile** (your initial): My settings, Look & feel, Classic / Tile view, View as… (Admins), Search settings (**Ctrl K**, **⌘ K** on a Mac), Customize menu, **Take the tour** and **User guide**.

### Ask the app

**Ask the app** (top bar) answers questions such as "How do I add a broadcast?", "Where do I find Backlog Health?" or "What can the app do?" with the steps of this User guide, the README and the requirements of the version you use [HLP-01…HLP-10].

1. Choose **Ask the app** in the top bar. A panel opens on the right.
2. Type your question in **Your question** and press **Ask** (or Enter).
3. Read the answer: the best match in short, with its screenshot when the User guide has one and where it comes from (for example "User guide › Reports › Backlog Health"). **Show all** shows the whole passage; **More answers** shows up to two more.
4. Choose **Go to … →** under a passage to open the page or the Settings section it names, or **Open in Documentation →** to read the whole section on the Documentation page.

- "What can the app do?" lists the areas of the app.
- When nothing matches, the panel says so: try the name of the page or the button, or read the User guide.
- It searches the words of your question in the documents, in your browser. It does not understand the question as a person would, and answers only what the documents say. Nothing you type leaves your computer, and your questions are gone when you close the panel.

### Theme and zoom

- The theme button cycles **Auto** (follows your computer), **Light** and **Dark**. **Look & feel → Theme and zoom** sets the same.
- In the desktop app the profile menu also has the **zoom**.

![Home in the dark theme](user-guide/images/home-dark.png)

### Background jobs

Long actions run in the background so you can keep working: saving a New Feature, Sprint check moves, saving Time Writing, every save to Git, and the Refresh and Import of the Release pages.

- The top bar shows **⟳ n running** while they run. Click it to see each job's progress and its result: ✓ done, or ⚠ what failed and what was still created.
- **Fetch results are here too.** The result of **⟳ Time Writing**, of **↻ Refresh** and **Fetch all**, and of **Save preview** / **Discard** is an entry named after what was fetched, for example "Time Writing fetched from Azure DevOps and saved." A failed fetch is an entry that needs a look. Warnings about the data shown stay above the page.
- Pressing the same button again while its job runs does nothing. Closing or reloading the page while a job runs asks first.
- Jobs belong to this page load; they are not stored.
- **Some jobs start by themselves** after a fetch: **Month Task states** and, when it is switched on and your role allows it, **Digital Platform milestone Sprints** (see [Digital Platform milestone Sprints](#digital-platform-milestone-sprints)). Its result names every User Story it moved or closed — "3 moved and closed, 1 IQOQ moved, 1 moved, not closed, 1 failed", then per story the release, the milestone, the done day, the Sprint and the number. A story that failed is listed with Azure DevOps' reason and marks the job ⚠; the other stories are still done. No job is started when nothing is due.

![Background jobs after a row was saved to Git](user-guide/images/background-jobs.png)

### "Newer data in Git"

When someone else saves data that the page you are on uses, a notice appears on that page only, saying who saved it and when.

![The Newer data in Git notice on CoNQ](user-guide/images/newer-data.png)

- Press **Load the newer data** to read it. The page updates in place; the app is not reloaded.
- Your own saves never raise the notice.
- The app checks every few minutes, so the notice can take a moment to appear.

## Roles and rights

### What each role can do

Your app roles are set in **Admin → People & access**. Someone with several roles gets everything any of them allows — the highest access applies; a **Deny** on one of their roles takes a right away only when none of their other roles allows it. Everyone without a role gets the **Everyone else** role.

| Role | Sees | May |
|---|---|---|
| Tool Owner | everything | everything, including the stream mapping, the menu groups (Pages & reports) and building On-Demand Dashboards |
| Admin | everything | everything except the stream mapping, the menu groups and building dashboards |
| Product Owner | My dashboard, the QMS-0025 backlog, Backlog Health, Release Details, Baselines, Documentation, On-Demand | work items (also bulk create and for others), baselines, export, Monthly pack text, publish report pages as interactive HTML |
| People Manager | My dashboard, team insights, My Work, the QMS-0025 backlog, Release Details, Baselines, Snapshots, Documentation, On-Demand | the same as Product Owner except publishing report pages, plus posting PI reviews and conducting the PI Review meeting |
| Scrum Master | My dashboard, team insights, My Work, the QMS-0025 backlog, Backlog Health, Release Details, Documentation, On-Demand | work items (also for others), export, the shared Feature setup, the PI Review setup, conducting the PI Review meeting, publish report pages as interactive HTML |
| Team Member | My dashboard, My Work, the QMS-0025 backlog, Release Details, Documentation, On-Demand | their own work items, export |

*Team insights* are Team overview, Team Capacity, Pulse Check, PI Review and the KPI tracker. The right *Publish report pages as interactive HTML* (Tool Owner, Admin, Product Owner and Scrum Master to start with) publishes Team Capacity, Team overview, the KPI tracker, the Release pages, Snapshots and Backlog Health as a file (see [Publish interactive HTML](#publish-interactive-html)).

These are the starting rights. Your team may have changed them in **Role rights** (see [People & access](#people--access)).

The roles decide what the app shows and does. What you can actually read or change is still decided by your own Azure DevOps PAT and GitHub token.

### Why is a button greyed out?

A greyed-out button always comes with a **reason line** next to it (above the table for row buttons). Typical reasons:

- Your role does not allow the action — the line names the right and where an Admin changes it.
- The roles have not been loaded yet (see below).
- Git storage is not connected, or your GitHub token can only read.
- The synthetic sample is loaded.
- On an On-Demand page, someone else is editing that row.

![A viewer's CoNQ: Set up columns… is greyed out and the line says why](user-guide/images/disabled-reason.png)

### Read only until the roles are loaded

Until the roles file (`access.json`) has been read from Git, the app is **read only** for everyone: every page shows, but nothing can be changed, and a notice says so. Connect Git storage to load the roles.

![The read-only notice before the roles are loaded](user-guide/images/read-only.png)

If Git storage has no roles file yet, the first person may press **Set up roles**: it starts from the table above with that person as Admin.

### View as (Admins)

An Admin can see the app as a chosen person or as a role — their menu, their pages, their own My dashboard — to check what someone else sees.

1. Open the profile menu and choose **View as…**.
2. Choose **A person** (and the person) or **A role** (and the role), then **View as**.
3. A banner shows whom you are viewing as. Press **Exit View as** to go back.

![The View as pop-up](user-guide/images/view-as.png)

View as is read only: nothing is saved to Azure DevOps or Git while it is on. Reloading the page ends it.

![Viewing as the role Team Member](user-guide/images/view-as-banner.png)

## Daily work

### Write your time (Time Writing)

**My Work → Time Writing** is your month on one page: your month Tasks with planned and actual hours, and what is still missing.

![Time Writing for Chen Wei, with the synthetic sample](user-guide/images/time-writing.png)

![The top row of Time Writing: ＋ Add a new activity and the save button outlined](user-guide/images/qs-time-writing.png)

1. Check the month in the top bar.
2. In **Your activities**, enter **Planned (h)** (Original Estimate) and **Actual (h)** (Completed Work) for each activity.
3. Features without a Task this month are offered under **Suggested missing items**. Press **Add** (or **Add all**) to put them in your list; nothing is added unless you choose it.
4. Press **Save n activities** at the top. The save runs in the background; the top bar shows its result.

A row you changed, or ticked to add, turns amber over the whole row and says **Unsaved** under the activity name. These are the rows the save button counts. Type the saved value back, or untick the row, and the mark goes.

While a save runs:

- Only the rows being saved are read-only. They say **Saving…**.
- Every other row stays editable. What you change then is kept, marked **Unsaved** and saved with your next Save.
- One save runs at a time. Save, **＋ Add a new activity**, **Close Features**, **Close Tasks** and **Edit hours…** are greyed out until it ends; a line next to Save says why.

If a row could not be saved, the result names it with the reason. The row keeps the hours you typed and its **Unsaved** mark, so you can press Save again.

With unsaved changes the app asks before you lose them. Opening another page, changing the month or changing the person asks **Discard the unsaved Time Writing changes?** — **Keep editing** stays where you are, **Discard changes** drops what you typed and goes on. Starting **View as** and **Take the tour** ask the same.

In a browser, closing or reloading the tab asks too, with the browser's own question. The desktop app asks with its own box, **Leave Demand Planning Hub?** — **Stay** keeps the window and what you typed, **Leave** closes, reloads or updates it and drops what is not saved. The same box appears when you close the desktop app while a save or a background job is still running.

Nothing you type goes with you to another month or person: after a change of month or person the page starts anew, without typed hours and ticks. Choosing your own name instead of **Me** counts as a change of person.

If you leave while a save runs, the save goes on in the background. A row of it that fails after you chose **Discard changes** does not keep its hours; Background jobs names it.

- **The top row** holds **Your activities for <month>**, **＋ Add a new activity**, **Close Features**, **Close Tasks** and the save button, with the page's ⚙ last. It stays in view while you scroll.
- **User Story ID** and **Task ID** follow the Activity column. Click one to open the item in Azure DevOps. **Columns** hides or shows them; Export writes them.
- **＋ Add a new activity** adds your month Task under a Feature (choose an Active Epic, then one of its Features), a **User Story**, a work **Task**, or opens **New Feature**.
- The cards at the top show your Capacity, Planned and Actual hours with their share of capacity, **Features Working on** (the Features you have a Task under this month), and the **last day** to update the month. When you are not counted for capacity, the Capacity card says why.
- **How your Capacity is worked out** (CAP-63, ACT-28): your working days in the month × the hours per day (contractual), less your **leave** (PTO, sick, unplanned and other leave) and the **public holidays** of your region. Each leave or holiday Task counts its **actual if recorded, else planned**: the Completed Work once you book it, the Original Estimate until then — so leave you plan ahead lowers your capacity straight away. The Capacity card spells it out, e.g. "168h contractual − 88h leave − 16h holiday". **Planned hours** and **Actual hours** do **not** include leave and holidays (they are already taken off the capacity); trainings, other NPRA and common activities such as PI Planning do count. Leave you no longer take: set its Original Estimate to 0. Example (November 2026, 21 working days): 88 h of leave planned, a 16 h regional holiday and 40 h of work planned → Capacity 64 h, Planned 40 h = 63 % of capacity.
- **Leave and training rows say what they are.** Under your Feature of the Team Holidays and Training Epic every row has the same Feature title, so the pill next to it names the type: **PTO**, **Sick Leave**, **Unplanned Leave** or **Training** — read from the row's User Story title, else from the month Task's title. It says only "Leave" when neither title names the type; rename the User Story in Azure DevOps (e.g. "<Your name> | Sick Leave | Time Writing") to have it named. A User Story with a title of its own, such as a named training, shows that title in the small line under the row.
- **Close Features** and **Close Tasks** (next to Save) let you tick items and close your own open work after one confirmation.
- Each month has a last day for the plan and one for the actuals (by default the 5th of the month and the 4th of the next month). After the plan's last day the Planned hours of your existing Tasks are greyed out and only Actual can be changed; after the actuals' last day the month is locked. A Task you **add** after the plan's last day is tagged **ad-hoc** and can still get its Planned hours (Original Estimate) as you add it — the hours you type, else the stream's default — and they count in the month's plan; once it is added, its Planned hours are locked like the others. Ad-hoc Tasks carry an **Ad-hoc** mark in Your activities, and the line under the table shows your ad-hoc planned and actual hours with their share of all your planned and actual hours (the same figures are on My dashboard and, for the team, on Team Capacity).
- **New Time Writing items go in the current PI + Sprint.** A new Time Writing story or month Task is created in the PI and Sprint of the day it is created, and is not moved later. When today is between Sprints it goes to the last Sprint that ended, if that was at most 30 days ago. Without such a Sprint it goes to the project root, and the result says so (see [Sprint check](#sprint-check)).
- **Month Task states are kept for you.** Saving hours on a New Task sets it, its Time Writing story and a New Feature to Active (a Closed item is never reopened). After each fetch, the background job **Month Task states** (Jobs done) closes your own Tasks of a month whose actuals are locked, or whose Feature is finished, and your Time Writing story once all its Tasks are Closed. Other people's Tasks are never changed.

#### Leave and holidays

Your work rows come first in **Your activities**, and your training rows sit with them. Below them, the **Leave and holidays** block holds your leave and the public holidays of the month.

1. Find the public holidays. Each holiday of your region is a row of the block, and the block's heading names your region and the total holiday hours. They are already taken off your capacity, so do not add them as leave.
2. Plan your leave. Open **▸ Leave to add (n)**, tick only the leave you take this month, enter its hours and save.
3. Change a holiday's hours, for example for a half day. Choose **Edit hours…** on its row, enter the hours and save. A holiday of your own region needs no extra right; one for everyone or for another region needs *Holidays and common activities*.

- A holiday's hours follow the month locks and are written for everyone the holiday is for.
- A holiday row whose Task is assigned to someone else, or to nobody, is shown only: it is never saved, closed or counted as your work.
- If your region is not set, only the holidays for everyone are counted, and a warning says so.
- Export lists the work and training rows first, then leave and holidays.

### My Tasks [Board]

**My Work → My Tasks [Board]** lists your open Azure DevOps items: Features, User Stories, Bugs and Tasks, with a count in the menu.

![The My Tasks board](user-guide/images/my-tasks.png)

- Filter by type with the buttons above the table.
- **Training is listed, leave is not.** Your training under the Team Holidays and Training Epic shows like your other work: your training User Story ("<Your name> | Training | Time Writing", under **Auto Time Writing US**), your Tasks under it, and your Feature there while it holds open training of yours — **▸** on that Feature opens its training stories only. That Feature's row has no **Close Feature**, **Complete children** or **＋ Time Writing Task** (its other stories are your leave; add the month Tasks on **Time Writing**), and closing a training User Story closes that story alone. PTO, Sick Leave and Unplanned Leave are not on the board; plan them on **Time Writing → Leave and holidays**. Leave and training are never counted in *tasks missing*, and **My open work** on My dashboard leaves both out.
- **Edit** opens the item in place; **Close Feature** / **Close** finishes it (see below); **＋ User Story** adds a story under a Feature.
- **Person** in the top bar shows someone else's board (if your role allows). It leaves out people marked **Not part of the team** in People & access; **Me** is always offered. The same holds for Person on Time Writing, Sprint check and My PI Review.

### The QMS-0025 backlog

**My Work → QMS-0025** is the Time Writing backlog as a tree: Epic → Feature → User Story → Task.

![The QMS-0025 backlog](user-guide/images/backlog.png)

- **Filters**: Assigned to (you, by default), State and more; **Reset filters** clears them. **Expand all** opens every level; **›** opens one row.
- **⚙ Column Options** chooses the columns.
- **Source details** lists every fetched work item with its fields.
- On a row: **Edit**, **Close**, **＋ Feature**, **＋ User Story**, **＋ Task** and **＋ Time Writing Task**, as your role allows.

### Your own User Story templates

For User Stories you write often, keep templates of your own — any role can, also one that may only read the team's shared templates.

1. Open **Admin → Feature setup → User Story templates**. The team's shared templates are at the top (read only unless your role may edit them); **My templates** is under them.
2. **＋ New template…**: a title (placeholders such as {feature} allowed), a description (optional) and, if you like, the Epics and Release Classification values it is for. **Save**. **Edit…** changes one; **Remove…** asks first.
3. In **New User Story** (＋ User Story on a Feature) or **Your own User Story** on New Feature, choose **Start from a template**: the shared templates come first, yours under **Mine**. The title ({feature} becomes the Feature's title) and description are filled in; change them as you need, then Save.

Your templates are kept in **this browser** under your work email (My settings): only you see them, they are not in Git, a backup or SharePoint, and another browser or computer does not have them. A PAT or token typed into a template is refused. While viewing as someone else no personal templates are shown.

### Create a Feature

Every page creates a Feature with the same **New Feature** form: QMS-0025, My Tasks [Board], Time Writing and Create Feature on a Release page.

1. Press **＋ New Feature**. The form opens with only the **Parent Epic**: choose it first (choosing another Epic later starts its fields again).
2. **Feature** — fill in the Epic's title fields; the **Feature title** is built from them (you can still change it: once changed by hand it no longer follows the fields). Then Assigned to and **Priority** (1–4, default 2; Azure DevOps Priority field), **PI → Sprint** (loaded by itself when your PAT is saved; otherwise enter your PAT in the line shown there and press **Load Sprints**; **Use another PAT** beside it loads them with another PAT), Start date and Target date. The Feature is created as New, in the Area of the Parent Epic.
3. **Acceptance Criteria (Feature DoD)** — required (it is saved at the top of the Description as “Feature DoD: …”) and the Feature's only acceptance field; **Description** below it adds more text under the DoD.
4. **User Stories** — tick the stories to create, add your own; the ⓘ beside the heading says where they go.
5. **Time Writing** — one row per month from the Start date to the Target date, with Original Estimate and Completed Work. A month gets a Time Writing Task **only when it has hours**; the Epic's default estimate is filled in, so clear a month that needs no Task (Create Feature on a Digital Platform release fills in the first month only). A month whose planning has locked gets its Task tagged ad-hoc, with its estimate set when it is created.
6. Press **Create Feature** (a line beside it says what is still missing while it is greyed out). The Feature and its children are created in the background.

![The New Feature form](user-guide/images/new-feature.png)

- The Time Writing User Story is always created, also when no month has hours; add month Tasks later with **＋ Time Writing Task**.
- A new Feature stays **New** until one of its User Stories is Active.
- New work is always assigned — to the person chosen, else to you.
- The Time Writing story and the month Tasks of a new Feature are created in the PI + Sprint current on the day they are created.

### Track hours per User Story

Normally a Feature's month Time Writing Tasks sit under one Time Writing story. A Feature can instead track hours **per User Story**: each person's month Task ("{Month} | {Story}") goes under the User Story they work on. The Feature's totals, capacity and utilization stay the same.

**For a new Feature**

1. In **New Feature**, tick **Track hours per User Story** (not ticked by default).
2. Create the Feature as usual.

**For an existing Feature or a whole Epic** (roles with *Edit the shared Feature setup*: Tool Owner, Admin and Scrum Master to start with)

1. Open **Admin → Feature setup → Hours per User Story**.
2. In **Hours per User Story · Epics**, choose **Switch on** on an Epic to cover all its open Features, also new ones; they show **On (Epic)**. Or, in **Hours per User Story**, choose **Switch on** on one Feature.
3. Confirm with **Save to Git**.

A Feature switched off on its own stays off when its Epic is switched on. Closed, done and removed Features and Epics are not listed. On a Feature that tracks per story, **＋ Time Writing Task** on a User Story row adds your month Task under that story; it is reused, never added twice. Everyone else sees the tables read only, with the reason.

### Edit and close work

![A Feature row of My Tasks: Close Feature and Edit outlined](user-guide/images/qs-my-tasks.png)

- **Edit** on a row opens the item's fields; save to write them to Azure DevOps.
- **Close** (on a Feature or User Story) lists what would close, each with a tick box: your items start ticked, others' do not, and a parent closes only with everything below it. Under each Time Writing Task being closed you can change its **Original Estimate (h)** and **Completed Work (h)**; they are saved just before it closes. A locked month's hours are read only, with the reason.
- Before you close Time Writing Tasks, tick **I have updated my Time Writing hours**. Close stays greyed out until you do, and the reason is shown next to it. A Task whose hours could not be saved stays open.
- Closing a Feature before its last Time Writing month also sets the later months' Tasks to 0 h and Removed.

### Sprint check

**My Work → Sprint check** tidies up your Sprints.

![Sprint check](user-guide/images/sprint-check.png)

1. **Find current Sprint** works out today's PI and Sprint from the team's iteration dates. When today is between Sprints, it offers the last Sprint that ended (at most 30 days ago), marked "(today is between Sprints)". Before a move writes, the Sprint is checked again: if a new Sprint has started meanwhile, nothing is moved and the result names the Sprint now in use.
2. **Move to current PI + Sprint** lists your User Stories still in a past Sprint, in the states you choose (**New**, **Active** or **Both**). Confirm to move them.
3. **Time Writing items at the project root** counts your open Time Writing stories and month Tasks of this month and later that are still at the project root, without a Sprint. Choose **Move Time Writing items to the current Sprint…**: a pop-up names the items and the Sprint, and the move runs in Background jobs (only the Iteration Path changes; you need the right to move items to another Sprint).
4. **State checks** list your Features and User Stories whose state does not match their children. Open a row (**›**) to set a New User Story **Active** right there; an Active Feature in an older PI than its stories offers **Move Feature to <PI>**.

- Time Writing stories and month Tasks are never counted as work: Move to current PI + Sprint leaves them out, and State checks list them below a check, marked "Time Writing · not counted".

### My dashboard

**Data Insights → My dashboard** is your own month: your hours against your capacity, your open work, and your streams and releases.

![My dashboard](user-guide/images/my-dashboard.png)

![＋ Add block… and Customize outlined](user-guide/images/qs-my-dashboard.png)

- Each section links to the page where you act on it (Time Writing, My Tasks [Board]).
- **My hours** has exactly the columns of **Team Capacity** except Team member — Role, Region, Counted from, Full capacity, PTO, Holiday, Standard deductions, Available, Planned work, Plan utilization, Free / gap, Plan status, Ad-hoc plan (h, %), Actual work, Actual utilization, Actual free, Actual status and Ad-hoc actual (h, %), in the same order, with the same colours and tooltips — one row per month: this month on top, then the six months before it. The figures are those of your row on Team Capacity; a month you are not counted in shows the reason. Above the table, **Overrun** (recorded above the estimate) and **Ad-hoc planned · recorded** (your hours on Tasks tagged ad-hoc, with their share of your planned and recorded hours; "—" when there is nothing to share, or for a month of Historical hours) stay as tiles.
- My dashboard is **yours**: nobody else sees your blocks or your layout. An Admin's **View as** shows the default My dashboard of the viewed role, not yours.

#### Edit My dashboard

Its built-in sections — My hours, My open work and My streams and releases — are its **default blocks**. (Release counts and Signed by me are no longer on My dashboard; the release counts are on the Clinical Platform / Digital Platform / Interoperability pages and in Pulse Check.) You can add up to 20 blocks of your own and arrange everything.

**Add a block**

1. Press **＋ Add block…**.
2. On **Data**, type a **Title**, choose the type — KPI tile, Bar chart, Line chart, Pie chart, Pareto, Pivot table, Narrative (text) or Simple table — and the **Data source**.
3. Choose **Categories by** (or, for a Pivot table, **Rows** and **Columns** with **＋ then by**), the **Measure** and its column, and, when the source has dates, **Period filter on**.
4. Set the other tabs if you need them (**Filters**, **Format**, **Elements**; see [Add a chart or table](#add-a-chart-or-table)) and press **Add block**.

![The block pop-up: the data sources My dashboard can read](user-guide/images/my-dashboard-sources.png)

The data sources are what the app has already loaded:

- **Azure DevOps work** — Features, User Stories and Tasks by type, state, assignee, area, Epic, Feature, PI, Sprint, dates, hours and tags. A click on a bar lists the items with their #ID links. With only *My Tasks [Board]* you see your own items.
- **Releases per stream** — a row per release as Pulse Check counts it, except that a release **Completed** in the dashboard's period is not also **Supported** in it (in no month of the period), so a table of Completed, Supported and Total per stream counts it once, as Completed.
- **Completed releases per stream per month** — each stream's Completed releases in each month up to this one, as Pulse Check's Month tabs count them, with **Counted in Pulse Check** (Yes / No, from your own Streams not counted). A line chart by Month, split by Stream, with **Running total** is Pulse Check's Year chart.
- **Pulse Check · Counted releases** — the rows of Pulse Check's **Counted releases** table, month by month over the dashboard's period: Stream, Counted as (Completed / Supported), Release, Release type, Month, Date, Source, Data from, State, ID, Documents, Details, **Counted** (Counted / Not counted, from your own Streams not counted — the rows of a stream not counted stay) and **Entered by an Admin** (Yes / No). A release Completed in the dashboard's period has no Supported row in it (Pulse Check's own table lists it under both), so Completed + Supported counts it once: over October–November a release Supported in October and Completed in November is Completed only; over October alone it is Supported. Counts an Admin entered stay as entered. **Over a quarter or a year it is the sum of the months, not Pulse Check's Quarter view**: a release counted in two months has a row in each, so a Count counts it twice — use **Distinct count** of **Release key** to count it once; a Windchill export's release is Supported here and Completed in the Quarter view; counts an Admin entered have rows here and none in the Quarter view. Also offered in PI Review → Summary's Insights.
- **Capacity and utilization** — Team overview's figures per person and month.
- **The On-Demand table pages**, the **Time Writing hours**, the **KPI tracker** values, the **historical hours** and each **Windchill export**.
- **Azure DevOps queries** — each Release Details stream's query, the Tool Validations Tool List and Validation Documents queries and your own My views, with all their columns, as last fetched.

QE Mapping is no longer a source: a block you made over it earlier stays, says "This block’s data source (QE Mapping) was removed." and offers **Remove block…**.

**Only your rows.** Every block on My dashboard shows only the rows that are **assigned to you** — you being whoever uses the app (your work email, else the name you chose): Azure DevOps work and queries by **Assigned To**, the Time Writing hours, capacity and historical hours by **Team member**, a table page or the Tool Validations master list by its **Assigned To**, **Assignee** or **Owner** column. A name or an email counts, in any letter case. The block's ⓘ and the block pop-up say "Only yours: the rows whose … is you (n of m)." A colleague who adds the same block sees their own rows. A source that names no person — Releases per stream, Completed releases, Pulse Check · Counted releases, KPI tracker values, a Windchill export, the expiry list, a table without such a column — shows all its rows with the line **Team-wide: this source has no Assigned To**. Other dashboards and pages are not limited.

A source your role may not see is offered as "(not available)", and a block over it says "Not available for your role." A source whose data is not loaded yet offers the action that loads it (for example **Load the KPI tracker**).

**Tabs of your own**

1. Press **＋ Add tab…**, type a name (up to 40 characters, not Overview) and press **Add tab**. The tab opens; My dashboard's own content is the first tab, **Overview**.
2. On the tab, press **＋ Add block…** to add Insights — tiles, charts, Pivot tables, Simple tables and narratives — as on Overview (only your rows, as above).
3. The page's **⋯** renames the tab, moves it left or right, or removes it (with its blocks, after a question).

You can have 8 tabs of your own, each with up to 20 blocks. My dashboard opens on the tab you used last, on any computer. Only you see your tabs: they are kept with your personal views, never in a default for everyone. **Reset to the default My dashboard** resets Overview only. An older version of the app does not show the tabs but keeps them.

**Arrange it**

1. Press **Customize**. It lists every section and block.
2. Tick or untick an item to show or hide it; **↑ ↓** move it; set its **width** and **height**; **Edit…** and **Remove…** change a block of your own.
3. Press **Done**.

A block's **⋯** also has Move up, Move down, Edit… and Remove…; drag its bottom-right corner to resize it. **Reset to the default My dashboard** (in Customize) removes your blocks, order and sizes.

![My dashboard with two blocks of your own](user-guide/images/my-dashboard-custom.png)

![Customize: every section and block, with its size](user-guide/images/my-dashboard-customize.png)

- Your blocks have a **period** (Year / Quarter / Month, nothing ticked: the current year) with **Reset filters**; the built-in sections keep the header month.
- The layout is kept with your personal views: in this browser at once, and on every computer once Git storage and your work email are set.
- PDF export and interactive HTML are not offered for My dashboard: it is personal.

## Reports

### Team overview

**Data Insights → Team overview** shows the team at a glance for a period and a group of people.

![Team overview](user-guide/images/team-overview.png)

1. Choose the period with **Year**, **Quarter** and **Month** (nothing ticked: the current year and all its quarters and months).
2. Narrow by **Region**, **Role**, **Team member**, **Stream** and **Product Owner**. **Reset filters** goes back to the start.
3. Read the six tiles — Utilization, Overload and headroom, Plan accuracy, Plan health, Delivery and Forecast — and click one to open the tab that explains it.

The tabs: **Overview** (the first: the headline tiles and the demand against capacity), **Capacity and workload**, **Streams**, **Plan quality**, **Utilization**, **Old Calculation** and **Definitions** (every formula and threshold). Utilization is red at or above the overloaded threshold, blue below the available one, green in between.

### Pulse Check

**Data Insights → Pulse Check** is the monthly look back:

- **Releases · <last month>** — the releases of each stream in the month before the header month.
- **Last month** — utilization, who has capacity, Features and User Stories opened and closed per stream, and that month's Time Writing gaps. **Team / Individual** switches between everyone and one person; Region and Role narrow the team.
- **Ongoing activities** — work in progress per stream, with Target dates flagged when passed.
- **Current month releases**.
- **Monthly pack** (below).

**Streams not counted.** To leave a few streams out of the counts, tick them in **Streams not counted** in the filter bar (next to Period). They stay on the page, greyed and marked **Not counted**, and every release total, the Supported total and — for a quarter, half-year or year — the **Releases** and **Change** tiles leave them out (both periods, so the Change compares like with like). The ⓘ of each panel names them, and the Windchill exports export has a **Counted** column. A stream added later is counted. **Reset filters** counts every stream again. The **Work closed and opened** tables count every Epic, and the Monthly pack and other pages count every stream.

**Completed releases over the year.** With **Period** set to **Year**, the panel **Completed releases · {year}, cumulative** shows how the year's Completed releases add up month by month:

- one **line per stream**, adding up its Completed releases from January (**Per stream**);
- the **All streams** line, adding up all of them (**All streams**, off at first);
- a grey **column per month** with that month's sum (**Month sum**).

Tick or untick the three switches above the chart; your choice is kept for you. Point at a month to read each stream's total so far and the month's count (+n); **Data labels** writes each line's total at the current month and each column's sum. A month counts exactly as its Month tab counts it, so the totals agree with the monthly Pulse Check. The **Releases** row of the Year table above counts each release once over the year: a release counted in two months (for example a Service Platform release with documents dated in September and October) counts twice in the chart, so December can be higher than that row — the panel's ⓘ says so. Months still to come are empty. The table under the chart lists each month's Completed releases per stream with the **Month total** and the **Cumulative total**; **Export** saves it. Streams you left out with **Streams not counted** have no line and are not in the sums.

**This period against another.** The panel **Completed and Supported · {period} vs {period compared with}** sets each stream's **Completed** and **Supported** releases beside those of another period, as columns, with an **All streams** group — on **Releases** for its month, and after the period table for a Quarter, Half-year, Year, PI or Date range:

- **Compare with** → **Previous period** (the default) compares with the same period the table above uses: the month, quarter, half-year or year before, the PI before, or the same number of days just before a range.
- **Compare with** → **Same period last year** compares with the same months a year earlier (Q4 2026 with Q4 2025), the same days a year earlier for a range (29 February counts as 28 February), or for a PI the PI that ran a year earlier by its dates. When no such PI is known, only this period is shown and ⓘ says why.
- **Table** shows the numbers of both periods with the change (**Δ** and **%**; “—” when the other period had none). ⓘ names both periods with their dates.
- The numbers are the period table's, so **Previous period** shows exactly the table's figures. Streams you left out with **Streams not counted** stay greyed and are not in **All streams**. Your Compare with choice is kept for you.

**Which releases were counted.** Below the counts, the panel **Counted releases · {month or period}** lists every release behind the **Completed** and **Supported** numbers in one table, for all streams: on **Releases** for the month before the header month, on **Current month releases** for the header month, and with **Period** set to Quarter, Half-year or Year for that period (each release once, with the months it was counted in). Each row is one release counted one way — **Counted as** says Completed or Supported, so a release that is both has two rows — with its stream, release, date, month, where it came from (**Source**, **Data from**) and, where the data has them, a link, ID, State, document count and details such as DP's milestones. An empty cell means the stream's data does not carry that field. Count the rows of a stream and a kind (use **Group by** Stream, or **Filter by column**) and you get the number on the page.

- A number an Admin entered for a month without data shows as that many rows reading **(entered by an Admin)** — there are no releases behind it.
- Streams you left out with **Streams not counted** stay in the table, greyed, with **Counted** = Not counted; the panel's count leaves them out.
- **Export** saves the table (Excel or CSV) with the columns you show; **Columns** adds or removes columns.
- In a period view the Windchill streams' releases are listed as Completed, as the period table counts them under Releases; on the Month tabs they are Supported, as the Supported summary counts them.

**Counting by PI or by dates.** **Period** offers **PI** and **Date range** besides Month, Quarter, Half-year and Year:

- **Date range** — type **From** and **To** (both days count, at most 3 years). Every stream counts by the date it uses for a month: Digital Platform's DDT and milestone dates, Interoperability's Author Approval Date, Clinical Platform's QA/QE signatures, Tool Validations' completion date and Quality signatures, Content's approval date and the Windchill document dates. A release counts once over the range. The range is compared with the same number of days just before it. Dates are compared as **UTC days**, as months are.
- **PI** — pick a PI; its dates are shown beside its name. A PI counts the releases of **its months** (each month whose 15th day is inside the PI), exactly as the PI Review Meeting's **Releases in the PI**, so both show the same numbers, and compares with the previous PI. To count the PI's exact days instead, press **Use the PI's dates**: it switches to Date range with the PI's start and finish.
- The PI list needs the Time Writing iteration tree, read with your own PAT; with sample data or without a PAT the view says why, and Date range still works.
- The **Counted releases** table and its **Export** follow the period you chose. Counts an Admin entered for a month are not part of a PI or a range (as for a quarter). Your choice is kept for you; Month stays the default.

To chart the same numbers on **My dashboard**, add a block over **Completed releases per stream per month** ([Edit My dashboard](#edit-my-dashboard)): a **line** chart by Month, split by Stream, with **Running total** on.

The Tool Owner (and the Admin) can **Save view for everyone** beside the filter: that is the team default, kept in Git. Your own change is kept for you on every computer; **Use the view for everyone** goes back to the team default.

![Pulse Check → Last month](user-guide/images/pulse-check.png)

### Monthly pack

**Pulse Check → Monthly pack** prepares the two slides of the monthly call — the **2x2** and the **Performance Pulse** — for the month before the header month.

![The Monthly pack](user-guide/images/monthly-pack.png)

1. Check the generated lines: releases per slide line, utilisation, the year-on-year change and the KPI rows.
2. Type the rest as bullets: **+** next to a bullet adds one below it, **+ Add bullet** adds one at the end, **Enter** adds the next, **✕** removes one.
3. Press **Save to Git** so the team sees the same text. Nothing is saved until you do.
4. **Copy** a box or a slide into the PowerPoint template, or **Download .pptx** (both slides, 16:9).

What feeds each line and KPI row is set in **Admin → Pages & reports → Monthly pack**.

### PI Review

**Data Insights → PI Review** shows the Features of a PI and what was discussed on them in Azure DevOps — the starting point for the PI Review meeting. It writes to Azure DevOps only a review you post with **Review…** (below), as a new comment. It writes to Git only the meeting copies and slide arrangements saved when you conduct the meeting (see [Conduct the PI Review meeting](#conduct-the-pi-review-meeting-pi-review-leads-scrum-master-tool-owner)).

1. **Choose the PI.** The **PI** list in the table's filter bar holds the PIs of your Time Writing connection and of the fetched data, newest first. The **current PI** (its Sprint's dates cover today, in UTC) is chosen for you and marked **Current PI**. If two PIs are current at the same time nothing is chosen: pick one. If the iterations cannot be read, the latest PI with Features is shown and a warning says why. Your choice is remembered in this browser.
2. **Look at the Features.** The table lists the Features whose Iteration is in the PI (not Removed ones, not those under the absence Epic, and **not those in the State New** — a PI review is due only once a Feature has started; it appears after the next fetch once it is Active, Resolved, Closed or in any other State), by ID. The same Features are counted everywhere in PI Review: the Summary, My PI Review, the reminder, the completion pop-up and the PI Review Meeting. Tick **Also Features with User Stories in this PI** to add Features that stayed in an older PI while their stories moved on. Filter by **Epic**, **State** and **Assigned to**, search (the search looks in every column shown and the whole latest review), **Reset filters**, and **Export** (with the Export data right).

   **Feature ID and Epic ID** (PIR-296): the first column is the **Feature ID** and **Epic ID** follows Epic — each a link to the work item in Azure DevOps. The meeting shows the same IDs: "#110 Audits" on the team dividers and in a Feature slide's Epic, "#204 Title" for each Feature in Topics for discussion.
2. **Look at the Features.** The table lists the Features whose Iteration is in the PI (not Removed ones, not those under the absence Epic), by ID. Tick **Also Features with User Stories in this PI** to add Features that stayed in an older PI while their stories moved on. Filter by **Epic**, **State**, **Assigned to** and **Review** (**Reviewed**, **Not reviewed**, **Not read** — the Summary's rule: only a review by the Feature's Assigned To, headed for the PI, makes it Reviewed), search (the search looks in every column shown and the whole latest review), **Reset filters**, and **Export** (with the Export data right).
3. **Read a Discussion.** Click a Feature: a drawer opens with its details and its **Discussion** — every comment (up to the newest 1,000), newest first, as plain text. Formatting is not kept: a mention shows as **@Name** and an image as **[image]**. Use **↻ Read again** after new comments, ‹ › to go to the next Feature, and **Open in Azure DevOps →** to see the work item.

   **Your own Features are read for you.** When the page opens, and when you choose another PI, the app reads the Discussions of the Features **assigned to you** in that PI (matched by your work email, else your name, as in My PI Review), so **Edit review…** shows on the ones you already reviewed without opening them. Meanwhile the line above the table says "Reading your 2 Features’ Discussions…". Other people's Features are not read until you open them or click Read all. Nothing is read by itself with the synthetic sample, without a PAT or in View as. A Discussion read once is not read again in this page load (only ↻ Read again does).

4. **Read them all.** **↻ Read all Discussions** reads every Feature's Discussion in the background (the top bar shows "Reading Discussions · x of n"). If Azure DevOps asks the app to slow down it waits and tries again once; if it keeps asking, the job stops with "x of n read" — click again later to read the rest. The **Comments** column shows each Feature's count.
5. **See the latest review in columns.** Once a Feature's Discussion is read (in the drawer or with Read all), the columns **Date and Time of Comment**, **Comment**, **Struggles**, **Learnings** and **Move to Next PI** show its **latest review for the chosen PI** — the newest comment that starts with the heading **"Feature Review for PI 26.4"** (for PI 26.4), whoever wrote it. A Feature without such a comment shows **Not reviewed** in Date and Time of Comment (point at it to see why) — also when its Discussion holds older reviews without the heading: **only comments headed “Feature Review for PI …” count**, for the PI they name only. The date and time are in your time zone; a long text is cut in the cell, and pointing at it shows the whole text. Before the Discussion is read the cells show "—". Sort by any of them, search the comment text, filter with **Move to next PI** (Yes, No, Partly, Other text, Not given, Discussion not read) and **Review mode** (Discuss during Meeting, Offline Review, …), and **Export** them. **Review mode** shows the answer to "Advise to discuss the Feature during the Review meeting" and **Additional Remarks** the remarks. The drawer shows the same split under **Latest review**, above the Discussion (or "Not reviewed for PI 26.4" and why).

**How to write the review comment by hand so it counts and is split.** The easiest way is **Review…** (below): the app writes it for you. Writing it in Azure DevOps yourself, start with the line **Feature Review for PI 26.4** (the PI you review — without it the comment is no PI review, and for another PI it counts for that PI only), then the three headings, each followed by a colon — on their own lines or in one line. A later reply, even "Thanks!", does not replace it: only headed comments count.

```
Feature Review for PI 26.4
Struggles: the test rig arrived two Sprints late
Learnings: book the rig at PI planning
- share the lab calendar with the team
Move to next PI: Yes - waiting for the vendor's fix
```

The Feature then shows **Struggles** "the test rig arrived two Sprints late", **Learnings** "book the rig at PI planning · share the lab calendar with the team" (each line break shown as " · ") and **Move to Next PI** "Yes — waiting for the vendor's fix".

- Letter case does not matter, and these headings count too:

  | Column | Accepted headings |
  |---|---|
  | **Struggles** | Struggles, Struggle, Struggles of the Feature, Challenges, Issues, Problems, Blockers, Impediments, Risks (each also singular), Pain points, What went wrong, What didn't go well |
  | **Learnings** | Learnings, Learning, Learnings of the Feature, Lessons, Lesson, Lessons learnt, Lessons learned, Takeaways, What went well, Improvements, and at the start of a line Went well, Improve, Next time |
  | **Move to Next PI** | Whether the feature needs to be shifted to PI 26.4 (any PI number; also *moved* / *carried over*, and *Does the feature need to be …*), Move to next PI, Moved to next PI, Move to the next PI, Moving to next PI, Continue in next PI, Spill over, Spillover, Spill-over, Carry over, Carryover, Carry-over, and at the start of a line Next PI |

  Two headings of the same column (e.g. *Issues* and *Risks*) are joined.
- **The team's two formats both work** (sub-points as bullets, numbers or one per line):
  ```
  Learnings :                                    Learnings of the Feature
  - Start reviews earlier                        • Early alignment helped
  Struggles :                                    Struggles of the Feature
  1. Waiting for vendor documents                • Lab access delayed
  Whether the feature needs to be shifted to PI 26.4
  Yes - two stories left                         Whether the feature needs to be shifted to PI 26.4 : No
  ```
  The answer may follow on the next line, after a colon, a dash (also "Feature- Nil") or a "?", or after a space when it starts with Yes / No / Partly. The PI may be written "PI 26.4", "PI26.4", "PI-26.4" or "PI.26.4". "Nil" (or N/A) alone reads as none, like "None". The short form "Learning-good exposure, Struggle-long list CRs" counts when both are there. The PI named in the question is read from the comment (any number, so it works for every PI review) and shown after the answer, e.g. "Yes — two stories left · to PI 26.4".
- A heading counts at the **start of a line** (a bullet, number, # or bold before it is fine) followed by a colon, a dash (- – —) and a space, or nothing; **inside a line** when a colon follows it ("… Lesson: share the calendar"), and for *Struggle*, *Learning* and *Lesson* also a dash and a space ("… a learning – book the rig early"). "We had struggles with the rig" or "there were issues" is not a heading.
- Start the Move text with **Yes**, **No** or **Partly** (or Y / N) to use the filter; anything else (e.g. "N/A", "to be decided") is shown as written under Other text.
- **No field heading? Suggested values.** When the latest review has the "Feature Review for PI …" line but none of the field headings, the app looks for **keywords** sentence by sentence (a sentence ends at a line break or after ". ", "! ", "? "): *blocked, blocker, delay(ed), issue, problem, risk, escalated, dependency, waiting, rework, missed, slipped, could not, unable, late, impediment, struggle, challenge* go to **Struggles**; *learned, learnt, lesson, next time, improve, went well, worked well, better to, recommend, should have, takeaway, learning* to **Learnings**; *carry over, next PI, spill over, move to, moving to, continue in* to **Move to Next PI**. A sentence with words of two columns goes to both; "no blockers", "not blocked" or "wasn't late" are not taken. These texts are only a guess: the cell shows **(suggested)** before them in italics (pointing at it says "Suggested from keywords, not headings"), the drawer's Latest review says **Suggested from keywords**, and Export has a column **Split from** (Headings, Keywords or None). A suggested Move gets Yes / No / Partly only when the sentence says so right after the phrase, e.g. "Carry over to next PI — partly, the docs" → "Partly — the docs". Write the headings to be sure.
- A review with neither field headings nor keywords shows only its date and the whole comment.
- **The "Feature Review for PI …" line** must be the comment's **first** line (a bullet, "#", bold or Azure DevOps formatting before it are fine, and a colon after it). Letter case and spaces do not matter, and "PI26.4", "PI-26.4" or "PI 2026.4" are read too (PI 26.4 and PI 2026.4 are the same PI). "Feature Review" without a PI, "Feature Review for PI Planning", or the line further down the comment do not count. The whole comment is always shown next to the split, so check it when a section looks wrong.

The Discussions are read with your own PAT (Work Items, Read) and kept only until you reload the page. Tagging struggles and learnings in the app, saving them to Git and recording the Move to next PI decision come in later releases.

**PI Review starts from 21 September 2026.** PI Review and My PI Review offer only the PIs that had not ended by that date (PI 26.4 is the first), and they ignore comments written before it: the Discussion drawer shows only the later comments and says how many older ones were left out, and the columns, **Reviewed** in My PI Review and the review form's prefill use only the later ones. If a PI you chose before is older, the page opens on the current PI. The Scrum Master or the Tool Owner can move the date on **Admin → PI Review setup → Review form** (see below).

**The PI review reminder.** When the PI is about to close (10 days before its end date by default, the end date included), and you still have Features assigned to you that are **Not reviewed** on My PI Review for that PI, the tool reminds you: each time you **open** it (start it or reload the page — not when you change pages) a pop-up says how many Features are left and when the PI closes ("3 Features to review for PI 26.4 — PI 26.4 closes on 20 December 2026, in 5 days"). **Later** closes it until you open the tool again; **Open My PI Review** opens My PI Review on that PI with your Features. While reviews remain, a notice with the same count and **Open My PI Review →** stays at the top of every page; it goes as soon as your last review is written, and the reminder stops after the PI's end date. The count is the one My PI Review shows, so the two never disagree; the reminder waits until your Discussions are read and shows nothing if a read fails (My PI Review then offers Retry). The Scrum Master or the Tool Owner sets the number of days (1–60) on **Admin → PI Review setup → Dates and reminders → Team reminder — complete your reviews** (**Edit reminder…**, saved to Git); its summary shows from how many days before the PI ends it starts and that it runs until the day before the PI Review meeting.
**The Summary tab.** **Summary** shows the review completion of the PI per person. Filter it by **Person** (Unassigned included) and **Review** — **Reviewed** lists the people who reviewed every Feature, **Not reviewed** those with at least one Feature pending or not read — and **Reset filters**. The table, the Total row ("Total of the people shown" while filtered), the count, Export, the first three tiles and the charts follow the filters; **Days to the PI Review meeting** and the not-read warning stay for the whole PI. The filters are not remembered.
**The PI review reminder.** When the PI is about to close (10 days before its end date by default, the end date included), and you still have Features assigned to you that are **Not reviewed** on My PI Review for that PI, the tool reminds you: each time you **open** it (start it or reload the page — not when you change pages) a pop-up says how many Features are left and when the PI closes ("3 Features to review for PI 26.4 — PI 26.4 closes on 20 December 2026, in 5 days"). **Later** closes it until you open the tool again; **Open My PI Review** opens My PI Review on that PI with your Features. While reviews remain, a notice with the same count and **Open My PI Review →** stays at the top of every page; it goes as soon as your last review is written, and the reminder stops after the PI's end date. The count is the one My PI Review shows, so the two never disagree; the reminder waits until your Discussions are read and shows nothing if a read fails (My PI Review then offers Retry). The Scrum Master or the Tool Owner sets the number of days (1–60) on **Admin → PI Review setup → Review start → Review reminder** (**Edit reminder…**, saved to Git).

**The PI Review meeting and moving Features to the next PI.** The Scrum Master or the Tool Owner enters the date of each PI's PI Review meeting on **Admin → PI Review setup → Dates and reminders**, panel **PI Review meeting dates** → **Edit meeting dates…** (one date per PI, empty for none) → **Save to Git**. When the PI has a meeting date, the reminder above goes on until the day before the meeting, even after the PI has closed, and says both: "PI 26.4 closes on 11 December 2026 — in 2 days." and "PI Review meeting on 15 December 2026 — in 6 days."; on the meeting day it stops. From the day after the meeting, when you open the tool, a pop-up **Move N Features to PI X** lists your Features of that PI whose review — your own latest review for that PI — says **Move to next PI: Yes**, with the PI they move to and how many open User Stories go with them. **Later** closes it until you open the tool again; **Move N Features** sets the Iteration Path of each Feature and its open User Stories to that PI (the PI itself, not a Sprint; the State stays) and reports in Background jobs. Nothing moves until you click it. A Feature whose review says No or Partly, someone else's review, or a PI that is not in Azure DevOps's iteration tree is not offered. You need "Move to another Sprint or PI" (otherwise the button says why) and a connection on dev.azure.com; on-premises servers are read only and nothing is offered.

**The review completion pop-up (Scrum Masters, Admins and Tool Owners).** On the **last 3 working days before a PI's PI Review meeting** (Monday to Friday; the meeting day does not count — for a meeting on Tuesday 15 December: Thursday 10, Friday 11 and Monday 14 December), a Scrum Master who may open PI Review gets a pop-up the first time they open the tool that day: **Review completion for PI 26.4: 68%**, "34 of 50 Features reviewed (68%).", the meeting date and, under **Not reviewed yet**, each person with Features still to review, most first, and **Unassigned** last. When every Feature is reviewed it says "Every Feature of PI 26.4 has its review." — **once** for you and that PI, not again on the later days; if a review is deleted and the PI drops below 100%, the pop-up comes back once a day (and once more if it returns to 100%). A PI before **PI Review starts from** never gets the pop-up. **Open PI Review** opens PI Review → **Summary** on that PI (the same figures); **Close** closes it until the next day. It comes once a day per person and PI on each computer and browser, never together with the PI review reminder or the move pop-up (the other follows when you close the first). The figures come from the PI reviews stored in Git and, for the other Features, from their Discussions, read in the background; nothing is shown while a status is unknown, after a failed read, without a meeting date, on a weekend, in View as or with the sample. Regional holidays are not taken off the 3 days. These rules are fixed; **Admin → PI Review setup → Dates and reminders → Completion reminder — Scrum Master, Admin, Tool Owner** describes them, read-only.

#### Write the PI review in the app (from PI 26.4)

Instead of typing the headings yourself, fill in the review form; the app writes the comment in the standard format for you.

1. **Open the form.** Click **Review…** in the Feature's drawer (bottom right) or in the **Actions** column of its row — or open **My Work → My PI Review**, which lists only your Features of the PI with **My review** (Reviewed / Not reviewed) and its date. **Reviewed** means your review counts **for the PI chosen in the PI filter**: it starts with **"Feature Review for"** that PI ("Feature Review for PI 26.4" counts for PI 26.4 only, whatever its date). A review headed for another PI shows **Not reviewed** with "Last review 12 June 2026 (PI 2026.3)" under it, so you see why — write the review for this PI. **An older review without the heading no longer counts** (the product owner's decision, also for reviews posted since 21 September 2026): the Feature shows **Not reviewed** until you review it again — the ⓘ of the review column says so. Choosing another PI in the filter recomputes the column. Its filter row has **PI** (the current PI first) and **Person** (**Me** first) and **Reset filters** (back to Me and the current PI). A lead with "PI Review: post the review of a Feature" can choose another person in Person: the page then shows only that person's Features (their Assigned To, by work email where known) with **Their review** and its date, and Review… still follows the posting rights below. For everyone else Person is greyed out and the line under it says why.
2. **Who can post.** The Feature's **assignee** (your work email on the Time Writing connection is the Feature's Assigned To) and the **leads** (Tool Owner, Admin, People Manager — the right "PI Review: post the review of a Feature"). For anyone else the button is greyed out and says why; it is also greyed out with sample data, in View as, without the PAT, or on an on-premises connection (reviews go to dev.azure.com only).
3. **Fill in the paragraphs.** The form keeps its help behind **ⓘ How to fill in** (above the fields: what posting does, which answer is pre-selected and each field's help) and the **ⓘ** next to Preview; point at it or tab to it to read it. One point per line — each line becomes a bullet under its heading; a leading **-**, ***** or **•** is dropped, and numbered lines (**1.**, **2)**) become a numbered list.
   - **Learnings** and **Struggles** — required (write "None" if there are none). **No Learnings** (under Learnings) and **No Struggles** (under Struggles), not ticked, each write "None" in their own field and grey it out; untick to get back what you typed. A review that already says "None" there opens with the box ticked. A field the form setup does not have has no tick box.
   - **Move to next PI** — **Yes** or **No** (**No** is pre-selected). With **No**, nothing more is asked: Moves to and Reason are hidden, and a reason you typed is kept but not posted (the comment still names the next PI: "Whether the feature needs to be shifted to PI 27.1 : No"). With **Yes**, **Moves to** and **Reason** (optional) appear. Moves to is filled in with the PI after **today's PI** — whatever PI you are reviewing: the app finds the PI whose dates in Azure DevOps hold today (its own dates, else its Sprints'), then the PI that **starts next** (when two overlap, the one starting next). A Feature of PI 26.4 reviewed on 10 January 2027, during PI 27.1, gets PI 27.2; reviewed during PI 26.4, PI 27.1. Every PI in the iteration tree counts, also future ones, and names are read as typed in Azure DevOps — "PI 25.1", "PI.25.1", "PI 25.1 (Jan–Mar)", under a year folder, or in each team's subtree (one PI). When no later PI has dates, the next PI **by number** in the tree; **between two PIs** — the last PI has ended and the next one starts later (PI 26.4 ended 11 Dec 2026, PI 27.1 starts 10 Jan 2027) — Moves to is that next dated PI and the line says **Between PIs — from the Azure DevOps dates.** (no warning); when no PI has dates over today and no later PI has dates (or two PIs have dates over today), the app says the dates are missing and uses the next PI by number after the last PI that ended, else the year rollover — the last PI of a year moves to the next year's first (**PI 26.4 → PI 27.1**, PI 2026.4 → PI 2027.1), any other adds one; a year has 4 PIs unless a higher number is seen (PI 25.6 means 6). Under Moves to one short line says **From the Azure DevOps dates.**, or shows a **warning** when the dates were missing ("PI dates missing in Azure DevOps — check this PI."); the **ⓘ** beside it gives the details ("today (25 Nov 2026) is in PI 2026.4 (…); the next PI is PI 2027.1, starting …") and names up to five iteration names without a PI number ("PI Planning"). Change Moves to if needed.
   - **Advise to discuss the Feature during the Review meeting?** — **Discuss during Meeting** or **Offline Review** (required, no default).
   - **Additional Remarks** — optional.
   If the Feature already has a review, the form starts from it, so a correction only changes what is wrong. When that review was written for another PI, the line at the top says so ("written for PI 2026.3: check it before posting").
4. **Check the Preview.** It shows the comment as it will look in Azure DevOps — a bulleted list — for example:

   **Feature Review for PI 26.4**

   - Learnings of PI 26.4:
     - Book the rig early
     - share the lab calendar
   - Struggles of PI 26.4:
     - None
   - Whether the feature needs to be shifted to PI 26.5 : Yes
     - two stories left
   - Advise to discuss the Feature during the Review meeting : Discuss during Meeting
   - Additional Remarks:
     - Thanks to the lab team

   — posted from Demand Planning (PI Review)

   The first line, **"Feature Review for PI 26.4"**, and the headings name the **reviewed PI** — the PI chosen on the page (in the Close pop-up, the Feature's own PI); only a comment with that first line counts as the review of that PI, and PI Review shows the PI in its **Reviewed PI** column. Without a known PI ("PI" and a number) the form does not post; only the Close pop-up of a Feature in no PI posts without the first line — that comment then counts for no PI. The last line marks it as posted from the app; PI Review ignores it (the ⓘ next to Preview says so too). What you type is sent as text (a "<b>" stays "<b>"), never as formatting. If a line of yours looks like a heading (e.g. "Issues: …" inside Learnings), the form asks you to reword it, so the columns stay right.
5. **Post.** **Post to Azure DevOps** asks you to confirm, then posts the comment as you (your PAT). The result is under **Background jobs** ("Post review · #id"); the Discussion is read again and the columns show the new values. A posted comment cannot be deleted from the app: to correct it, write the review again (or use Edit review…) — the newest comment headed for the PI counts.

**Edit your review (My PI Review, PI Review).** When you have a review of a Feature headed for the chosen PI (your newest one for that PI), its row in **My Work → My PI Review** and on **PI Review** (and the Feature's drawer there, once its Discussion is read) has **Edit review…** in place of Review…. It opens the same form, filled in from that review ("Editing your review comment of …"). Change what you need and click **Save to Azure DevOps**, then confirm: the app **replaces that same comment** in the Discussion — Azure DevOps marks it edited; it keeps its "Feature Review for PI …" line, so it still counts for the same PI. An older review of yours without that line offers no Edit review…: use Review… to post a new one. The result is under **Background jobs** ("Edit review · #id") and the table shows the new values. Only your own review can be edited (Azure DevOps allows only the author); a lead looking at another person's Features uses Review…. If the edit fails, the form opens again with your text, the reason and **Post as a new review instead**.

**Convert a review written in the old format (temporary).** If you wrote your review as **Struggles / Learnings / Moving to next PI** without the heading "Feature Review for PI …", it does not count: the Feature shows **Not reviewed** with the flag **Old format — convert**. In **My Work → My PI Review**, press **Old format (n)** in the filter row to see those Features, then **Convert…** on the row: the review form opens filled in from your old comment (anything that fits no field is in Additional Remarks). Check the **Reviewed PI** (the page's PI is chosen), choose the Review meeting advice, look at the Preview and press **Save to Azure DevOps**: your old comment is replaced by the review in the new format, and the Feature shows **Reviewed**. Only the person who wrote the comment can convert it; for anyone else Convert… is disabled with "Only <author> can convert their comment". Leads see on **PI Review** who still has to convert: the **Old format** column and filter (after ↻ Read all Discussions), the old comments in the Feature's drawer, and **Search Discussions…** to search the comments read, e.g. for "Struggles".

**Write one review for several Features (My PI Review).** Tick the Features in **My Work → My PI Review** (the tick box in the heading ticks every row shown) and a bar appears: "3 selected · **Clear selection**". With two or more ticked, the row buttons (Review…, Edit review…, Convert…) are hidden and the **Actions** column heading shows **Update review for 3…**; with one ticked the row buttons stay. A greyed-out tick box cannot be ticked — point at it to see why (you may not post that Feature's review, the page is read only — View as, the sample, an on-premises server —, or its Discussion is still being read or could not be read). **Update review for 3…** opens one pop-up with the table **Features to review**: one row per Feature with every field — **Learnings** (and **No Learnings**), **Struggles** (and **No Struggles**), **Move to next PI**, **Moves to**, **Reason (optional)**, **Review meeting**, **Additional Remarks** — already filled from **that Feature’s review** (your review, someone else’s review of the PI, or your old-format comment; a Feature without one starts empty with Move = No). Change any cell per row. The grey row **All Features** sets a column for every row (**Apply to all**; for Learnings, Struggles and Additional Remarks **Apply to all…** first asks "Replace the Learnings of 2 Features?" when rows already have text there) or copies the value of the row you last clicked to the rows below it (**Fill down**); **Ctrl+D** in a cell copies the value of the row above. The **Result** column shows what saving does to each Feature: **Post** (a new comment — an old-format comment of yours stays, use Convert… to replace it), **Replace** (your review of {date}), **Unchanged** (exactly your review: not written) or **Blocked** (with the reason); click a row to see its comment in the **Preview**. **Post to 3 Features** (the Features written), then confirm: it runs as **one** entry under **Background jobs**, "PI review for 3 Features", writing **3 Features at a time** ("1 of 3 done · posting the review of #206…"). Before each write the Feature's Discussion is read again: if your review there changed in the meantime (or you posted one elsewhere), that Feature is skipped with the reason instead of being overwritten or reviewed twice. A failure on one Feature does not stop the others; at the end the job says, for example, "Posted 2 (#206, #209) · Replaced 1 (#205) · Unchanged 1 (#201) not written · Failed 1 (#207)." and names the reason of each failure; **Retry failed (1)** under the entry writes only the failed Features again, with the same comments. The table then shows the new reviews.

**Review the Features of your Epics (Product Owner).** When you are the Product Owner of an Epic (set by the Tool Owner, an Admin or a Scrum Master in **Admin → PO & Team mapping → Product Owners**, by your work email), **My Work → My PI Review** shows **Show: Features assigned to me | My Epics (as Product Owner)**. **My Epics** lists the chosen PI's Features of your Epics, also those assigned to others, with their Epic and Assigned to: **Review…**, **Edit review…** and **Update review for N…** work there as for your own Features, without the lead right. Your work email on the Time Writing connection must be the one saved for you. On **PI Review**, the **Release Details** pages and **Team overview**, the **Product Owner** filter keeps the Features (releases, streams) of the chosen Product Owners' Epics; the PI Review Meeting names each Epic's Product Owner.

**When you close a Feature** (Close in My Tasks [Board], Sprint check or Time Writing), the Close pop-up asks the same questions for that Feature (Learnings and Struggles optional, **Move to next PI = No** pre-selected — Moves to and Reason appear with Yes — the Review meeting advice required, the explanations behind ⓘ How to fill in) and **posts the review first, then closes** — headed "Feature Review for" the Feature's PI. If the review cannot be posted nothing is closed: choose **Close without the review** or **Cancel**. When several Features are closed at once, write their reviews in PI Review or My PI Review.

#### Conduct the PI Review meeting (PI Review leads, Scrum Master, Tool Owner)

**Conduct PI Meeting** at the top right of **PI Review** builds the presentation for the PI Review meeting from the reviews of the chosen PI. You see it with the right **PI Review Meeting: conduct** (by default Tool Owner, Admin, Scrum Master and People Manager; since 30 Nov 2026 the Scrum Master also sees PI Review in the menu by default).

In the meeting on screen (**Open PI Meeting** → **Conduct**), **Download HTML** saves a copy in Git only when **Also save a copy to Git** next to it is ticked — it is ticked when the meeting opens; untick it to download the file only. Where no copy can be saved (View as, the synthetic sample, no Git storage, a read-only Git token) the box is unticked and greyed out, and the reason is shown next to it.

1. **Choose the PI** and press **Conduct PI Meeting**. A pop-up shows the Agenda and the teams the deck will use (the same for **Download .pptx** and, with the whole deck, **Open PI Meeting**); press **Continue**. The build runs under **Background jobs** ("PI Review Meeting · PI 26.4"): it reads the Discussions not read yet, builds the slides and downloads the file **PI-Review-Meeting-PI-26.4-<date>-<time>.html**.
2. **A copy is kept in Git** — in the data repository, `pi-review/meetings/PI-26.4/`. In View as, with the synthetic sample, without Git storage or with a read-only Git token the copy is not saved: the **PI Review Meetings** panel says why before you build, and the file is still downloaded. If saving fails, the panel says so; your download is not affected.
3. **Present it.** Open the downloaded file in any browser (no app, login or network needed). → or Space for the next slide, ← back, Home / End for the first and last, **O** (or **Overview**) for 16:9 thumbnails of all slides — click one to go there, Escape to close. Every slide is a **16:9 page** that scales to the window (black bars at the sides or top on a window of another shape); a long table, list or review runs on to the next slides, “(2 of 3)”, and a text cut with “…” shows in full when you point at it. **Print** (or Ctrl+P, “Save as PDF”) gives one 16:9 page a slide, in colour.

The slides, in this order: the **title** (the PI, when it was built and by whom), the **Summary** (Features in the PI, reviewed and not, Move to next PI Yes — with the next PI — and No, Discuss during Meeting and Offline Review; then the same per Epic), one slide per Feature marked **Discuss during Meeting**, every **other reviewed Feature** grouped by Epic, one list of the Features **not reviewed** (and why), then the **Themes**: all Learnings, then all Struggles, each with its Feature ID. Each Feature slide shows its Epic, Assigned to, State, Learnings, Struggles, Move to next PI with the reason, the Review meeting advice, Additional Remarks, the fields added in PI Review Setup and who wrote the review when.

**The default deck** (PIR-281…PIR-294; for a team that never saved its Meeting presentation — a saved setup keeps its order and its hidden slides and gets the new kinds shown; to take the default deck with a saved setup, choose **Use the default flow** above the Slides list in **Edit meeting presentation…** and then **Save to Git**: it puts the slides in the default order and hides the others for everyone, and Cancel discards it): **Title**, **Agenda**, then for **each team** its **divider** (name, short name, Epics, the count In the PI) and its **Releases** slide (Completed and Supported of the team's streams), **Closure** (per team: Closed in the PI and Carried forward), **Topics for discussion** (the Learnings and Struggles of the Features whose review advice shows them), **Tools** (the tools per source as a pie; the expiry with a status pie, the expiring tools per source and their Source), **Risks**, **Improvements**, **AI initiatives**, the **Per-Epic slides** set up and the **Action list**. Every other kind described below — the Summary, the executive slides, the sections per person, the question slides and Focus areas — is hidden by default: tick **Show** in the Slides list of Edit meeting presentation…, or show it for one PI under **Arrange slides** in Conduct.

**Add an action from any slide** (PIR-289): in **Conduct**, **＋ Add action…** under every slide opens the Action list's pop-up (Action, Owner, Due date, QMS-0025 item ID) and adds the item to the one **Action list** slide at once; it is written to Git only with **Save actions to Git**. The button says why when the actions cannot be saved or the list holds 50 actions. In Arrange slides each team's block is a section **Team · name** (its divider and its Releases slide), moved or hidden as one.

**The executive slides** follow the Summary, before the Features to discuss: **Executive summary** (per Epic: Features in the PI, Closed in the PI — Closed or Done with the Closed Date inside the PI's dates —, Carried forward — Move to next PI = Yes in the review headed for the PI —, ad-hoc Features; a bar per Epic), **Review completion per Epic** (click a Not reviewed number to jump to the list), **PI-over-PI trend** (against the previous PI, ▲ / ▼), **Repeat carry-overs** (each Feature of the PI carried forward in at least N PIs in a row — N in the settings below, default 2 — or long-running by the months below, whatever its stream; each once, with **Listed for**, the PIs, the created date and the months open, and the Feature's **Assigned To**; only the Features of the Epics ticked under **Epics that count for Repeat carry-overs** — all while none is ticked — and not carrying the tag set below; a note under the table says how many Features each rule left out), **Topics for discussion** (only the Features whose advice is **Discuss during Meeting**; each person on a new slide with one table — Learnings, Struggles, Additional Remarks — the same and similar points joined with the titles of their Features; a long list runs on to "(n of N)" slides, nothing is cut), **Releases in the PI** (the streams ticked in the settings: per stream **Completed**, **Supported** and one column per month of the PI — "4 / 6" is 4 Completed and 6 Supported; a release counts in the month its Release page counts it, for the PI that holds that month's 15th day, each release once; Supported "—" when the stream has no Supported count; "(entered)" marks the counts an Admin entered for Digital Platform, Clinical Platform or Interoperability for a month without data; and the **Breakdown** of the Completed releases by the stream's own category — Release Classification for Digital Platform, Clinical Platform and the others (from the release number, by the stream's Epic), Type of Release for Interoperability, Periodic Review / New Validation for Tool Validations ("—" for now: where those values are kept is not known yet) — or "—" with the reason; a release without a number such as 2.1 counts as not classified; a Windchill stream — Service Platform, ECP or your own — counts the releases of its imported export with a document dated in a month of the PI, a month whose 15th is inside the PI, each once, as Pulse Check counts them, and shows "—" for the classification; Content / Model Releases counts what its page counts, Azure DevOps and model releases together, and Service Platform no longer counts those model documents), **Hours per Epic** with the Allocation % and **Utilization** (the Dashboard's numbers for the PI's months), **Trends, peaks and spikes** (the rule is on the slide: a spike is a point above 1.5 × the PI's average) and **Long-running Features** (open Features of the ticked streams, not in the State New, created more than their Epic's number of months ago — calendar months: created 20 May with 6 months is long-running from 21 Nov — with each Feature's limit and its **Assigned To**). Both risk slides show the Assigned To by display name only — an e-mail or none shows "—" — instead of the Product Owner. A value the app cannot work out — no PI dates, no Time Writing, no Release Details — shows **—** with the reason. While presenting, click a column header of a table (or Tab to it and press Enter) to re-sort it; press again for the other direction.

**Set up the presentation** (Scrum Master, Tool Owner): **Admin → PI Review setup → Meeting presentation → Edit meeting presentation…**. Set the title slide's **Title** and **Subtitle** and the **Footer text** shown on every slide next to the slide number (placeholders {PI} {date} {time} {builtBy} {team}; the preview shows the result), the **Team name**, the **Accent colour** (a colour too light to read on white is refused with its contrast ratio) and a **light or dark title slide**, **Order Epics by** (Epic ID or Number of Features), the **release-based streams** and **Long-running after (months)** — a table with the default row (6 months) and a row per Epic of those streams (empty: the default), and **Repeat carry-overs: carried forward in at least (PIs in a row)** — 2 to 8, default 2 —, **Epics that count for Repeat carry-overs** (nothing ticked: every Epic counts, the default; with Epics ticked, a Feature of another Epic or without an Epic is never on the slide) and **Leave out of Repeat carry-overs: Features tagged** (one Azure DevOps tag, e.g. "Not a carry-over"; empty: no exception — put the tag on a Feature in Azure DevOps and fetch again). **Show the counts on team dividers** (off by default) shows the four counts In the PI, Created during the PI, Closed and Carried forward on each team divider instead of the one count In the PI. Under **Releases per team** choose for each team the **streams** whose Completed and Supported releases its Releases slide counts (a team with no stream has no Releases slide; PIR-284, PIR-285). Under **Per-Epic slides** add a slide for any Epic with **＋ Add Per-Epic slide…** (the Epic and a Slide title; Edit…, Remove and ↑ ↓ in the table; at most 20, an Epic once): the slide lists every Feature of that Epic in the meeting with its State, Assigned To and Moved to (PIR-290, PIR-291). A file saved by a version that counted PIs shows a one-line note: the old PI values are not used (not converted to months); set the months again if they were set, and Save to Git. **Save to Git**: every meeting built afterwards uses it. Everyone else sees the settings read only. The **Agenda sentence** is set here too; the **teams** that present (Epic → Team, General / Misc last) are set in **Admin → PI Review setup → Teams → Edit teams…** — the panel's **Teams** row links there.

**The Feature slide of the team's PowerPoint template** (PIR-196, PIR-197). In **Admin → PI Review setup → PowerPoint template** the template's slide 3 is the Feature slide; besides {FeatureTitle}, {Learnings} and the others (the **Template placeholders** table lists them all) it can hold **{FeatureDescription}** and **{DefinitionOfDone}** (the Feature's Description and its Feature DoD, as plain text), **{ExpectedStatusAtPIClosure}** — **Done** for a Closed Feature, else **On Hold** with the tag "On Hold" or "[On-Hold]" in its title, else **Not completed** for an open Feature whose review says Move to next PI = Yes or that was moved to a later PI, otherwise empty — and **{ReasonForNotCompletingFeature}**, the optional reason written with Move to next PI = Yes in the Feature's review for this PI. On the Title (slide 1), **{ScrumMaster}** names the people with the **Scrum Master** role in **Admin → People & access** (active people, by display name, alphabetical); without any it is the Author of the title page. Upload the edited template, then use **PI Review → Download .pptx**. Without a template, the built-in Feature slide shows a Feature description and a Definition of Done box when a Feature has them.

The file is a **snapshot**: reviews written after you built it are not in it — build it again just before the meeting. Only comments headed “Feature Review for” the PI and written from the PI Review start date on count. The **PI Review Meetings** panel lists the saved meetings of the PI, newest first: **Download** saves one to your computer; **Open** shows it in a new tab with every slide one after another (to read or print — to present, Download it).

#### Present the meeting: Open PI Meeting, slides and the PowerPoint template

**Open PI Meeting** on PI Review (and My PI Review) shows the meeting in the app. **Review** is for everyone and is look only: a Team Member or Product Owner sees only the sections of their own Features. **Conduct** needs the right **PI Review Meeting: conduct**.

1. On **PI Review**, choose the PI and press **Open PI Meeting**.
2. Choose **Conduct**. **Arrange slides** lists the sections and their slides: **↑** and **↓** move one, the **Show** tick box hides or shows it, and **Reset to setup order** goes back to the setup's order.
3. Press **Save arrangement to Git**. Everyone who presents or downloads this PI's meeting gets the same order.
4. Choose **Download .pptx** for a PowerPoint deck, or **Download HTML** for the HTML file. With **Also save a copy to Git** ticked, the HTML copy is saved in Git too.

- **Previous** and **Next** (or ← →) move between slides. **Fit to window** is the default; **Actual size** lets browser zoom enlarge the slide.
- Closing with changes not saved asks **Keep editing** or **Discard changes**. If someone else saved a newer arrangement meanwhile, theirs is kept and **Reload their arrangement** shows it.
- **Download .pptx** is also on PI Review, next to **Conduct PI Meeting**: the whole meeting as one PowerPoint deck.
- **Learnings and Struggles per person** follow the Struggles: one slide per Assigned To with their Learnings and Struggles side by side. A point written for several Features shows once, with all their Feature IDs. Each person gets at most two such slides. Hide them in the meeting presentation setup if you do not want them.
- **Saved meetings**: the **PI Review Meetings** panel on PI Review lists the meetings saved in Git for the PI, newest first, with **Download** and **Open**.

**The team's actions in the meeting** (Scrum Master, Admin, Tool Owner, People Manager — the right **PI Review Meeting: conduct**)

The whole meeting has **question → action slides**, each right after its topic: **Service and capacity** after Utilization, **Our objectives** after Repeat carry-overs, **Quality health** after Long-running Features (not in the tool yet: a notice, no figures), **Learnings** after Struggles, **Risks** and **Improvements and AI initiatives** after Risks. Each ends in an **Action**. **Focus areas for the next PI** and the **Action list** come last, before the template's closing slide.

1. On **PI Review**, choose the PI, press **Open PI Meeting**, then **Continue**, and choose **Conduct**.
2. Go to a question slide and type its **Action** in the box under the slide. On **Focus areas for the next PI**, type up to three focus areas. On the **Action list**, choose **＋ Add action…**: the action, its owner (empty = you), a due date and, if there is one, the QMS-0025 item ID. **Change…** and **Remove…** are on each row. Under the **Risks** slide, **Record risk…** records a risk; under the **Improvements and AI initiatives** slide, the open improvements and AI initiatives are listed with **Create Feature…** on each row and **Record improvement…** below (each for the people with that right, as on its own page). The slide itself, and the downloads, show the open entries as a table.
3. Press **Save actions to Git**. The actions are kept for the PI in `pi-review-testing/PI-<pi>.json` (display names only) and everyone sees them the next time the meeting is opened or built. If someone else saved actions meanwhile, both are kept.
4. To move or hide an action slide, use **Arrange slides** (each action slide is a row with the pill **Action**) and **Save arrangement to Git**.

- **Conduct PI Meeting**, **Download .pptx** and the downloads in Conduct hold the action slides; the HTML copy in Git holds them too.
- In **Review**, and for everyone without the right, the action slides are read only. A deck of your own slides only (My PI Review) has no action slides.
- With the synthetic sample or without Git storage, the action slides say that the actions were not read, and **Save actions to Git** says why it is disabled.
- **PI Review Testing**, the preview page where the actions were first tried, is retired. What was saved there shows in the meeting.

**The team's PowerPoint template** (Scrum Master, Tool Owner)

1. Open **Admin → PI Review setup → PowerPoint template**.
2. Choose **Upload template…** and pick the .pptx. Its first three slides are the Title, the person divider and the Feature slide; with more than three slides, its last slide is the closing slide. **Download built-in template** gives the built-in layout as a start.
3. Read the **Template check**. For each template slide it lists the text boxes, table cells, paragraphs with text, the **Placeholders recognised** and the **Unknown placeholders**. A slide without text is named in a warning.

The template is kept in the Git data repository, never in the app. **Replace template…** uploads a newer one; **Remove template** goes back to the built-in look (saved meetings keep theirs). Pictures, objects, video and audio linked to a web address or a file path are removed from every deck, so opening it fetches nothing.

#### Change the review form (Scrum Master, Tool Owner)

The fields of the review form are a shared setup: when the review changes, the Scrum Master or the Tool Owner changes the form in the app, and everyone's next review uses it.

1. **Open it.** **Admin → PI Review setup → Review form** in the menu, or the **⚙** button (PI Review Setup) at the top right of **My PI Review** or **PI Review**. Both are shown only to people with the right "PI Review: set up the review form" (Scrum Master and Tool Owner by default; an Admin can change who has it in Role rights); everyone else's reviews simply follow the form. You see the form in use: each field with the heading it writes in the comment, its type, options, whether it is required and its default. Without a setup in Git it says *The built-in form*.
2. **Edit form…** opens the editor — the same column editor as **Set up columns…** on the On-Demand pages. For each field: **Name** (the label in the form), **Type** (**Long text** for a paragraph, **Dropdown (one value)** for a choice), **Required**, ↑ ↓ to reorder, ✕ to remove, the **Heading in the comment**, the **Default** of a Dropdown, a **Help text**, and the **options** of a Dropdown. **＋ Add field** adds one (at most 15); **Use the built-in form** starts again from the built-in fields. The **Comment preview** shows what a review written with the form looks like.
3. **Move to next PI** keeps its behaviour — Yes / No, the PI it moves to and the reason — so its name, type, options and Required are locked and it cannot be removed; its heading (with **{PI}** where the next PI is written), its default (No unless you change it) and its help can be changed. The other built-in fields keep their type. **{REVIEWED PI}** in any heading (at most once) is where the reviewed PI is written — the built-in Learnings and Struggles headings are "Learnings of {REVIEWED PI}" and "Struggles of {REVIEWED PI}"; a form saved before keeps its headings as saved.
4. **Save to Git.** The form is checked first: a heading that is empty, used twice, or already read as another field (for example "Issues" or "What went wrong" is read as Struggles, so older reviews would land in the wrong column) is refused, and a review written with every field must read back exactly. The result is in **Background jobs** ("PI Review form · Save to Git").

**PI Review start date (locked).** The tab **Dates and reminders** shows the date PI Review starts from (21 September 2026 unless another date was saved before 14 Dec 2026), read-only and marked **Locked**: nobody can change it in the app. PIs that ended before the date are not offered, and comments written before it are ignored.

PI Review reads your headings and still the built-in ones and the earlier formats, so older reviews keep their columns; each field you add is a column of its own in PI Review. **Edit form…** is greyed out, with the reason next to it, in View as (an Admin viewing as a Scrum Master sees the ⚙ and the page, read only), with the synthetic sample and without Git storage.

### Team Capacity

**Data Insights → Team Capacity** shows each member's capacity, planned work and actual work for one month.

1. Choose the month in the top bar.
2. Narrow the team with **Region**, **Role** or **Team member**, the work with **Stream** (the capacity stays each member's own), and the rows with **Status**. **Reset filters** clears them.
3. Read **Team workload**. It opens grouped by **Role**, then by **Region**, each group with its subtotals. Change the grouping with **Group by** on the filters' line, after Reset filters; your choice (also no grouping) is kept, and **Reset layout** goes back to Role and Region.
4. Choose one member to see their Time Writing Tasks of the month.

The Product owner filter is gone (v15.22.0): use **Stream**.

**Plan status and Actual status.** Each member has two status columns:

- **Plan status** — **Planning not completed**, **Overloaded**, **Balanced**, **Capacity** or **No capacity**, from the planned work against the available hours.
- **Actual status** — **Actuals not completed**, **Overloaded**, **Balanced**, **Capacity** or **No capacity**, from the actual work against the available hours.

The **Status** filter offers both, for example **Plan: Planning not completed** or **Actual: Overloaded**; Group by and Export offer both too.

**Ad-hoc plan and actual.** The tiles **Ad-hoc plan (h)** (next to Planned work) and **Ad-hoc actual (h)** (next to Actual work) show the hours of the month Tasks tagged ad-hoc — Tasks added after the month's planning lock — in their own colour, with their share of all planned or actual work ("—" when there is none). Team workload has the same four columns — **Ad-hoc plan (h)**, **Ad-hoc plan (%)**, **Ad-hoc actual (h)**, **Ad-hoc actual (%)** — per member, in each group's subtotal and in the Total / team row, and Export (CSV) includes them. The ad-hoc hours stay inside Planned work and Actual work; a month that comes from Historical hours shows "—" for them.

**Actual hours highlighted.** The **Actual work (h)**, **Actual utilization (%)** and **Actual free (h)** cells are tinted by their band (red or green), and amber when actuals are not completed. The **Actual work (h)** tile is tinted the same way for the team.

Example: in a month of 20 weekdays at 8 h, 160 h less 8 h regional holiday and 16 h standard deductions leaves 136 h; an 8 h PTO plan lowers it to 128 h until the actual is booked, and a booked 0 brings it back to 136 h. In **Admin → Capacity & time → Capacity**, **Edit…** on **Standard deductions** sets the monthly hours for travel, breaks and meetings (each 0 by default; you need *Capacity and absence, calculation profiles*), then Save to Git. The rows of both tables are shaded alternately, so a long row is easy to follow.

**Counted from** shows the day each member's capacity starts: their own Time tracking started "(own)" — "(saved as Example, Joy)" when it was found under another spelling — or the default Time tracking started "(default)". A joiner who shows up in months before their start with "(default)" has their date saved in People under a name Azure DevOps does not use. Team Capacity then warns "Dates saved for names with no work in Azure DevOps: …". Choose **Same person as…** next to the saved name, choose the person's Azure DevOps name (only people counted from the default are offered) and **Link to {name}**: the profile moves to that name with its dates, region, role and reporting line (fields the person already has are kept), and the months before the start are no longer counted. You need *Edit people*; the link is saved to Git at once, with its change log entry. The same button is in the drawer of a person with Status **Not in Azure DevOps** in **Admin → People & access → People**.

**Who is listed.** Team workload lists everyone in the team for the month: the members of the Time Writing connection's team (read from Azure DevOps once per session), the people with Tasks in the month and the people added in People — also a member who has not written any time yet, with the full month of capacity. People marked **Not part of the team**, in a team role not counted, or not employed in the month (before their Time tracking started, after their Left on) are left out. A person the team list spells differently from Assigned To ("Example , Joy" and "Example, Joy", or the same work e-mail) is one row.

**Planning not completed and Actuals not completed.** A member who has available hours in the month but whose own planned work is below 50 % of them — no planned work at all included — is highlighted: the row is tinted, the Plan status reads **Planning not completed**, and the Planning half of the tile **Not completed (people)** counts them. In the last week of the month until the actuals closure, a member whose actual work is below 50 % of their planned work reads **Actuals not completed**, counted in the Actuals half. Both shares are set in the Utilization bands: **Planning not completed below (% of available)** and **Actuals not completed below (% of plan)**, 50 by default. The Stream filter does not change the flag (it is about the person's own planning). Choose **Status → Plan: Planning not completed** to see only them and ask them to plan their month. Someone with no available hours (a whole month of leave) is not flagged, and neither is someone who has planned but not yet booked their hours. Export includes both statuses.

**Months before the Historical hours cut-off.** When Historical hours are imported (Admin → Data & history → Historical hours), a month before the cut-off shows the imported hours instead of Azure DevOps, the same way the Team overview and Pulse Check do: Expected counts as planned work, Actual as actual work, imported leave as PTO and imported holidays (also the rows for everyone and for each region, such as "All" and "All-Region A") as holidays. The Azure DevOps Time Writing Tasks of that month are left out, so nothing is counted twice; from the cut-off month on only Azure DevOps counts. People in the history are listed for those months — also someone who has left, with their region and role from People — and someone with imported Expected hours is not flagged as Planning not completed. The intro then ends "— from Historical hours, as every month before {cut-off}". Example: with the cut-off October 2026, choose August 2026 and one member: their Time Writing table lists "2026-08 | Alpha 1.0 (Historical hours)" with its Expected and Actual hours, without a link (it is not in Azure DevOps).

**Charts on Team Capacity.** Under the table, **Insights** shows charts over the table's rows, with its filters. The Tool Owner (or a role allowed to build dashboards) adds one with **＋ Add chart…** — e.g. a bar chart of *Planned work (h)* by *Team member* — and **Arrange on the page** moves (drag ⠿) and sizes (the corner) them for everyone; **Done arranging** ends it. Each chart's **⋯** edits, moves or removes it.

### Backlog Health

**Data & governance → Backlog Health** lists what needs attention in the backlog, for everyone:

- **In older Sprints** — open work whose Sprint has ended.
- **Features without DoD** — Features whose Description does not mention a DoD.
- **Unassigned** — open work nobody is assigned to.

![Backlog Health](user-guide/images/backlog-health.png)

Each tab has its own **Columns**, sorting by a column heading, filters for State, Iteration Path and person, and **Export**. **Export all lists** writes all three into one file.

**Fix Time Writing titles…** (top right; needs “Edit the fields of a work item”) finds Time Writing stories and month Tasks still named after an old Feature title — also for Features renamed directly in Azure DevOps — and lists them in a pop-up with Feature, ID, type and from → to. The ones the rules prove are ticked; a story named after something else is not. **Rename n items** renames the ticked ones in the background; Background jobs shows the result (BKL-36, CON-144).

### Risks, improvements and AI initiatives

**Home → Record Risk** (Record Improvement, Record AI Initiative) opens its form in a drawer from the right — Cancel and Save to Git at the bottom — and records an entry; **Data Insights → Risks** (Improvements, AI Initiatives) lists everyone's, with a filter for each dropdown field next to the search, **Reset filters**, **Export** and, on your own entries, **Change…**, **Close** / **Reopen** and **Remove…**.

**Who may add charts on the Insights tab** [RIN-01…RIN-03]. Each page has its own right, **"Risks: add and change Insights (charts and tables)"** (Improvements, AI initiatives alike), given by role in Admin → People & access → **Role rights**. To give it to a few people whatever their role, as an Admin or the Tool Owner:

1. Open **Admin → People & access**, click the person and choose **Edit**.
2. Open **Add Insights** and tick **Risks**, **Improvements** and/or **AI initiatives**. Choose **Save**.
3. The person can now use **＋ Add chart / table** on those pages' Insights tab. **Check access** says "Given to this person in People & access".

**Set up the fields** (holders of the kind's "change, close, reopen and remove anyone's …" permission; by default Tool Owner, Admin and Product Owner): Admin → Pages & reports → **Risks, improvements, AI initiatives** → the kind → **Fields of …** → **Edit fields…** (or the page's ⚙).

1. **＋ Add field…** — give it a name, a type (Text, Long text, Fixed dropdown, Adaptive dropdown, Date, Number, Assigned To) and whether it is Optional, Required or Hidden; for a dropdown add its values with **＋ Add value**. Press **Add field**.
2. Move fields with **↑** / **↓**: the order is the order of the form, the columns, the export and the Risks slide (at most five fields fit there).
3. **Edit…** renames a field or its values (recorded values keep their meaning) or changes whether it is shown; **Remove** takes a field out. The title and the Status cannot be removed; Open and Closed (Stopped) can only be renamed.
4. **Save to Git**. When the change removes values people recorded, the app asks first — **Delete values of risks?** names what goes and from how many entries; **Delete the values and save to Git** saves it in one commit. The app cannot bring them back; the Git history of the file keeps them.

Once a kind's fields are saved, its file has a newer format: everyone needs this version of the app to record or read that kind (KNOWN-ISSUES LIM-486).

### KPI tracker

The **KPI tracker** (from the Team Insights tile on Home) shows the team's KPI workbook from SharePoint, read only. The desktop app reads it live; everyone else sees the copy kept in Git.

## Release Details

### Release pages per stream

**Release Details** has one page per stream: **Digital Platform**, **Clinical Platform**, **Interoperability**, **Content / Model Releases** and **Tool Validations** from Azure DevOps Server (Content / Model Releases adds the model releases of the Service Platform Windchill export, below), and **Service Platform** and **ECP** from Windchill exports. The menu lists them in one list from A to Z. A stream that is not set up yet shows **＋** in the menu and leads to its setup.

**Interoperability is counted by document titles** (QV-104, QV-36). Since 18 Dec 2026 Interoperability is counted as it was before 17 Dec, whatever its query (flat or a tree query, FROM WorkItemLinks): each document's Title (and the stream's naming patterns) gives its release; a release is **Completed** in the month when its Release Notes (a Title with Release Notes or Notes) or Verification Report is signed (Author Approval Date) in it, and **Supported** when its Release Plan, Release Notes or Verification Report is. Release containers and folders are not releases, and there is no release-tree view, Release type from a container or QA/QE-signature rule for Interoperability any more (LIM-711). Clinical Platform keeps its release tree.

**Stream names** (STR-11…STR-14). Three streams are shown under their full names: **Digital Platform** (earlier DP), **Clinical Platform** (earlier CP) and **Interoperability** (earlier IOCC) — in the menu, on their pages, in Pulse Check, the Dashboard, the Monthly pack setup, the PI Review Meeting, the Insights and Admin. Only the shown name changed. The short names are still the keys: a connection is the stream's when its name is or starts with **DP**, **CP** or **IOCC** ("DP [Completed Releases]"; the page title shows it as "Digital Platform [Completed Releases]"), Features created by Create Features keep the title prefix "DP ; …", and saved filters, pins and settings keep working without any change. A connection or view you name "Digital Platform …" is **not** taken as the stream's — name it "DP …" for that. The Release Details menu is sorted by the shown names, so the three entries moved. The built-in source of the Tool Validations master list is shown as **Tool List [TFS]** (TVL-57), the name of its tab.

**Service Platform** (STR-15). The Windchill stream **S&S IT** is shown as **Service Platform** in the same way — in the menu and on Home, on its export page, in Pulse Check, the Monthly pack, the PI Review Meeting, the Insights and Admin. "S&S IT" is still its key: its Windchill export is the stream's when the export's name is or starts with **S&S IT** (**＋ Service Platform** fills that name in; the page title shows "S&S IT export" as "Service Platform export"), and saved settings, pins, the Monthly pack line Serviceability and Streams not counted keep working without any change. An export you name "Service Platform …" is **not** taken as the stream's — name it "S&S IT …". Files made before (an exported CSV, a published page, a .pptx) keep S&S IT.

Every Release page looks the same, top to bottom:

1. The **source bar** — on the right, **Show: Selected month / PI / Date range / All months** (see *Release pages by PI or by dates* below), **↻** to refresh or import, and **⋯**. The first line of **⋯** says where the data comes from and when it was fetched or imported; then Load from Git, Connection settings, Remove, and **About this source…** for the details of the data (month filter, items fetched, Digital Platform's milestone names).
2. The **counts** of the header month — **Releases in <month>**, **Completed**, **Supported** — with **What was counted** (with PI or Date range: of that period).
3. Two tabs: **Releases** and **Source data** (the raw rows, with search and Export).
4. The **Releases** table: Release name (▸ opens its documents), Release, the date, Documents, the stream's own columns, the Time Writing Feature with its planned and booked hours, and the **QMS-0025 match**. These four columns come from the **QMS-0025** board, not from the release's own source, so their headings and cells share one **soft tint** (in the light and the dark theme); point to ⓘ on a heading to read "From QMS-0025 (the Time Writing board)". A row's own colour (status or due date) stays on the other cells, and Export and the published pages have no colour.

**Release pages by PI or by dates.** **Show** offers **PI** and **Date range** besides Selected month and All months (QV-84…QV-86), the same controls as Pulse Check:

- **Date range** — it starts as the header month; change **From** and **To** (both days count, at most 3 years). A wrong range is explained under the bar and the last valid one stays. Each stream lists and counts by the date it uses for a month, as its **UTC day**: Digital Platform by the DDT Date (each milestone Done by its own date), Clinical Platform by each QA/QE signature, Interoperability, Content and custom streams by the approval date (else Changed Date), the Windchill pages and Content's Windchill part by each document's date.
- **PI** — pick a PI (its dates beside its name). It counts the PI's **months** (each month whose 15th day is inside the PI), as the PI deck and Pulse Check do; **Use the PI's dates** switches to a Date range over its exact days. The PIs come from the Time Writing iteration tree, read with your own PAT only while PI is chosen; without it the page says why and shows the selected month.
- The tiles read **Releases in {PI}** or **Releases in {From – To}**, and they, the **Releases** table and its **Counted as** column follow the period — the same numbers as Pulse Check for the same period. **What was counted** names the period and its rule. Counts an Admin entered for a month are not part of a period; **All months** still shows the header month's tiles.
- Your choice is remembered for each page in this browser; **Selected month** is the default. The **Tool Validations** page keeps the header month (its Current Month Status).

**Create Feature** on a release without a match opens the New Feature form, titled for that release. Load the QMS-0025 board first.

**Create Features** (Digital Platform, Interoperability and Content / Model Releases) ticks several releases and creates a Feature for each under the stream's **bulk creation Epic**. The Digital Platform and Interoperability pop-ups fill the window; Digital Platform also sets each Feature's Start and Target dates (DRPE Date and DDT Date by default, set in Admin → Streams → Bulk creation → Digital Platform bulk creation dates) and, with an optional tick box (not ticked by default), creates a Time Writing Task for every month from the Start date's month to the Target date's month instead of the current month only. No Epic is built in: until one is mapped, the button is disabled and says *"No Digital Platform bulk creation Epic is set: map it in Admin → Streams → Bulk creation."* **Open Bulk creation Epics** next to it takes you there. The Tool Owner enters the Epic ID under **Shared** and saves it to Git for everyone; anyone can enter their own under **Mine**, which is kept in this browser and used for them instead.

**Content / Model Releases.** The stream earlier called Content. Connections, Epics, naming patterns and Monthly pack lines set up for "Content" keep working: "Content" is still its stored name. Besides its Azure DevOps releases it counts the **model releases** filed in the **Service Platform Windchill export** (the export named "S&S IT"):

- The Tool Owner sets them in **Admin → Streams → Stream mapping**, on the row **Content / Model Releases · Model releases from Windchill** → **Edit…**: the **Folder level** (the 2nd folder of the Location by default) and up to 20 **Folder names** — the group folders that hold the model folders (e.g. GRP-A, GRP-B). A name matches only as a whole name, letter case ignored: "Models" matches "MODELS", not "Models 2". Without a name the stream reads Azure DevOps only.
- Each **model folder** directly inside a group folder is a release; a sub folder of it (e.g. "1.0", "v2.0") is its release number ("v2.0" and "2.0" are the same). A release counts once, however many documents it holds, with its newest document's date. A document lying directly in a group folder is listed as "not a release".
- **Release folder** (same dialog): how many folders below the group folder the release folder is — 1 by default (directly inside it). When a **grouping folder** such as a product line or a year sits between them ("…/Models/Line A/Alpha 2.1/…"), choose **2 folders below the group folder**; the dialog says which folder of the Location the releases are then read from ("Releases are read from folder 6 of the Location."). The grouping folder is shown in the Windchill documents tab's **Grouping folder** column and is not part of the release name; a document lying in a group or grouping folder is "not a release". When no release is counted, the warning on the page says how many releases another Release folder would count and where to set it.
- The **Releases** table lists both kinds in one table with a **Source** column (Azure DevOps or Windchill) and a **Group** column; the tab **Windchill documents** lists the counted export rows. The count (and Pulse Check, the Dashboard and the Monthly pack) adds both, each release once. These documents no longer count for Service Platform.
- New Features are titled with the release name (and number) only, e.g. "Model X 1.0"; Features already titled "Content | …" still match at 100 %.
- When the Service Platform export is not imported, or none of its documents is in the group folders, the page says so above the table.

**The QE of each release: the QE page** (Digital Platform and Interoperability). The Digital Platform table's **QE** column and the QE pre-filled on each row of Create Features come from an **On-Demand Table page** — the team's **Resource Mapping** page, or any other. Set it once per bulk Epic (roles allowed to edit the shared Feature setup): **Admin → Feature setup → Setup per Epic → the Digital Platform or Interoperability bulk Epic**, under User Stories:

1. **QE from page** — the page named *Resource Mapping* is already chosen ("Default: …"); pick another page if needed.
2. **Column with the Platform / Product** — the column that names the product (Digital Platform: the release's PsName, else its Program; Interoperability: the release name).
3. **Column with the QE** — a Text or Dropdown column; with a built-in list, the person's name as the list shows it now.
4. **Save to Git**.

The columns are remembered by their id, so renaming a column on the page keeps the setup. A row whose product is not on the page says *"no QE on the QE page for this product"*; pick the person in its drop-down and it is created. If the setup still shows *"The old QE Mapping columns (…) need choosing again on the QE page."*, it was set up for the removed QE Mapping: choose the page and its columns again.

*DPF-02, EPS-09*

#### Digital Platform milestone Sprints

Each Digital Platform release has milestone User Stories under its Feature on the QMS-0025 board: "PRD : Review of Deliverables (…)", "SFV : …", "DT : …" and one or more "IQOQ : …". The app can keep their Sprint and State for you. It is a **preview and Off by default**: while it is Off nothing is written and you only see what would be done.

**What it does when it is On**

- **PRD, SFV, DT.** When the milestone is **Done** in the Digital Platform query — PRD is the DRPC Date and Status, SFV the DRfH ones, DT the DDT ones — its User Story is moved to the Sprint whose dates hold the done day, and then closed. A finished Sprint counts: the story goes where the work was done. **Status Done is enough to close it**: without a date, with a date in the future, or with no Sprint for the date, the story is closed where it is and not moved.
- **IQOQ.** Every IQOQ story of the release is moved to the latest of those Sprints, forward only. It is **never closed** by the app: verify it and close it yourself.
- **A done day between two Sprints** (for example the days in December without a Sprint): the story goes in the **last Sprint that finished before that day**, and the text says so.
- **Only open stories.** A story that is not New or Active is never changed or reopened. A story with an unfinished Task is moved but stays open until its Tasks are finished.
- **Nothing on a guess.** A release without a matched Feature, with two Features that match equally, without a story for the milestone, or with two PRD, SFV or DT stories is skipped, and the reason is shown.
- Only the Sprint (Iteration Path) and the State of these User Stories are written. The Feature, the Tasks and the Time Writing story are not touched. The milestone dates are only read from the Digital Platform server; the changes are made on dev.azure.com.

**See what is due.** **Release Details → Digital Platform** has the column **Milestone User Stories**, after **Milestones**. Per milestone it shows the story's number, State and Sprint and what applies, for example:

- "PRD #123 Closed · Sprint 24.3" — done.
- "SFV #124 to move to Sprint 24.4 and close" — due.
- "IQOQ #126 Active · Sprint 24.4 — verify and close" — yours to close.
- "DT #125 New · Sprint 24.2 — DT: Planned" or "no SFV User Story under Feature #300" — why nothing is done.

Point at the column's heading to see whether automatic updates are On or Off. The column is searched and exported with the table. The numbers are text, not links. It shows "—" on a computer without the Time Writing PAT, with the Time Writing connection on an on-premises server and with the synthetic sample, because the Sprints are read from Azure DevOps.

**Once a day.** Each person's app checks the milestones once a day: the first time the data is loaded that day it matches each Digital Platform release to its Feature (this can take a few seconds on a large board) and keeps the result in the browser, and the job runs then — not again that day. A milestone set to Done during the day is handled the next day.

**Who it runs for.** Once switched On, it runs by itself, without a button, when a person opens the app whose roles allow **Change the state**, **Move to another Sprint or PI** and **Digital Platform milestone Sprints: move and close the milestone User Stories of Digital Platform releases automatically** (by default Tool Owner and Admin; Admin → People & access → Role rights) — after the fetch at start and after every later fetch of Time Writing or Digital Platform. It changes the stories of every assignee with that person's PAT, so Azure DevOps names that person as the one who changed them. It does not run in View as, with the sample, for a read-only role, without a PAT or without Git storage connected. The result is in **Background jobs** ("Digital Platform milestone Sprints") and each changed story gets an entry in the audit trail.

**When did it run, when does it run next?** The panel **Admin → Streams → Bulk creation → Digital Platform milestone Sprints** shows two rows for **this computer**:

- **Last run on this computer** — when the job last checked or ran in this browser or desktop app, who was signed in (display name) and its result as the job reported it, for example "3 moved and closed, 1 IQOQ moved, 1 failed" or "Nothing due". **Show in Background jobs →** opens the job's entry while it is still in the list. "Not recorded on this computer" means it has not run here yet (or this browser keeps no data).
- **Next run on this computer** — for example "Already checked today on this computer — next at the first fetch tomorrow", "At the next fetch of the Digital Platform and Time Writing data (today not checked yet)" or "Not on this computer: Automatic updates are Off" (or the missing right, View as, the sample, no PAT, an on-premises Time Writing connection).

Both are of this computer only: other people's runs are not shown, and nothing is saved to Git or a backup.

To switch it on or off, see [Streams and custom streams](#streams-and-custom-streams).

*DMS-01…DMS-23*

**Release Classification from the release number** (Digital Platform and Interoperability). The Releases table of Digital Platform and Interoperability starts with **Release name**, **Version** and **Release Classification (detected)** — the value of the bulk Epic's Release Classification list that its rules give for the version (— without a bulk Epic or a value). The Create Features pop-up shows the same three columns first and pre-fills each row's Release Classification, with *"detected from 5.2.1"* under it; change any row before creating. To set the rules (roles allowed *Edit the Epic setup*): **Admin → Feature setup → Setup per Epic**, choose the bulk Epic, and under its **Release Classification** field tick, for each value, the part of the release number that changes for it — **x.0** (first number only: 5.0, 5.0.0), **x.y** (second number: 5.2), **x.y.z** (third: 5.2.1), **x.y.z.w** (fourth: 5.2.1.3); the deepest non-zero part decides. For example Release ← x.0 and x.y, MLD ← x.y.z, PU ← x.y.z.w. A part can belong to one value only (the screen names a part ticked twice and does not save). **Fill with the usual rules** proposes Major, Minor, MLD and Platform Update (or PU) where your values are named so. Save to Git. Until rules are saved, the value named like the release type (Major, Minor, MLD, Platform Update) is pre-filled, as before. The fields of an Epic are listed Release name, Version, Release Classification first.

### Formula columns in a view's table and in the Releases table

Add a column that the app **computes for each row** to the **Source data** table of an Azure DevOps view (QMS-0025, a stream's query output, another view) or to the **Releases** table of a stream's Release page (QFC-01…QFC-18). It is the same **Formula column** as in an On-Demand table (see *Formula columns* below), with the same language — `[Column name]`, `+ − * /`, `IF`, `TODAY()`, `EDATE`, `DATEDIF` and the other date functions — so a formula works in both.

1. Open the table's **Columns** panel and choose **Formula columns…**. You need the right to set up table defaults (the right of *Save view for everyone*); without it you can read the formulas but not change them, and the button says why.
2. **Add**: give the column a **Name**, optionally a **Description**, and type the formula in the **Formula** field. Click a column of the table to insert `[Name]`; the **preview** shows the result for the first 3 rows. Every column of the view can be used, also one you have hidden, and the other formula columns of the same table (not the column itself, and not two that use each other). Up to **10** formula columns per table and 500 characters per formula. A name, description or formula that is an e-mail address or looks like a PAT or token is refused with the reason (never put one there; QFC-18).
3. **Save to Git**. Everyone sees the column — after the next start or **Load from Git** — after the table's own columns, with the mark **ƒx** and, behind ⓘ, its description and formula. It is **never** written to Azure DevOps and never changes the query.

What a formula can use:

| Table | Numbers | Dates | Text |
| --- | --- | --- | --- |
| Source data | a column whose filled values are all numbers | a column whose filled values are all dates (the date as the table shows it) | everything else: State, Title, a person (by name), Tags, an empty column |
| Releases | Documents, Planned (h), Booked (h) | Approved | Release name, Release, Type of Release, Time Writing Feature, QMS-0025 match |

Examples: `=[Closed Date] - [Created Date]` (days from creation to closing), `=IF([State] = "Closed", "Done", "Open")`, `=[Booked (h)] - [Planned (h)]` on Releases, `=EDATE([Approved], 12)`.

A row that cannot be computed shows **—** with the reason when you point at it (an empty date, division by zero, text where a number is needed). A formula that is not valid is refused when you type it. A name that is already a column of the table, or another formula column, is refused. If someone later removes a column from the query that a formula uses, the formula column shows a warning and **—** until it is corrected.

The column can be **sorted** (as a number, a date or a text), found with **Search all columns** and **exported** (Excel or CSV; a text that starts with `=`, `+`, `-` or `@` is made safe — in the CSV with a leading `'`, in Excel as a plain text cell). It is not a field in Insights or the dashboards, and these tables have no Group by or Filter by column yet (LIM-588). An older app version does not show the column (LIM-587). Windchill tables, Tool Validations and My views have no formula columns in this version.

### Windchill exports

A Windchill search exported to CSV becomes a Release page.

1. Choose **Import Windchill export** (or **＋ Service Platform** / **＋ ECP** for a stream without its export yet; ＋ Service Platform names the export "S&S IT", its key).
2. Choose the CSV file. The page lists the unique releases read from the **Location** folders (or else the document names), each with its documents.
3. Use **All months** (next to ↻) to see every release, not only those of the header month.
4. To update the page with a newer export, choose **⋯ → Upload latest export…** (or ↻) and pick the new CSV: the same page keeps its name and setup.

![An imported Windchill export (made-up file)](user-guide/images/windchill.png)

The import is saved to Git so the team sees it; **Load from Git** reads the team's latest one. Pulse Check counts the releases per stream.

### Tool Validations: master list and expiry

The **Tool Validations** page has these tabs:

- **Expiry list** — opens first: the table of the tools that are overdue, due soon or without a due date, with **Expiring in the next … days**, the Status filter — **Overdue (n)**, **Due soon (n)**, **No due date (n)**, the counts — and the search on its line of controls; what each count means, the window's last day and the highlight colours are in its **ⓘ Info** (TVL-64).
- **Master list** — the master list of every tool in the team's **columns** (see *Choose the master list's columns* below), with its filters, **Filter by column**, **Group by**, **Columns** and **Export** on one line that wraps where it must; why the tools from Azure DevOps cannot be edited and the colours of the due date highlights are in its **ⓘ Info** (TVL-64) — no ＋ Add tool…: tools come from the sources only. Next to Tool and Version: **ID** (the tool's Azure DevOps work item ID), **Used by** (the query's Source column), **Validated** (its State column), **Type** (its Type column) and **Current Month Status** for the month in the header — **Completed** (the tool's completion date is in the month), **Supported** (one of its documents has a Quality signature in the month), both as two pills (**Completed, Supported**), or empty. Only the tools of the Tool Validations query have these values; sort and filter them like any column.
- **Tool List [TFS]** — two sub tabs: **Table** (opens first) shows the Tool Validations query's rows, with every column the query selects, in its order — before a fetch it says to fetch the query with **↻** —, and **Source** shows what the query reads and its mapping and merge state.
- **Validation Documents [TFS]** — only when Tool Validations reads two queries (see *Tool Validations from two queries* below): every signed document, with the same two sub tabs **Table** and **Source** (the Signed documents query it reads, its rows and when fetched).
- **One tab for each other source** — every source added under **Setup → Sources** (another Azure DevOps query, a Windchill export, a Table page) is a tab of its own, **named after the source** (for example Tool List [NPSS], Tool List [Windchill], ALM), in the order added, before your team's own tabs and Setup. A new source cannot take the name of another tab. Inside a source there are two sub tabs. **Table** (opens first) shows its rows as the app reads them with the source's field mapping; when its data is not in this browser it says how to load it. **Source** shows what it reads from, whether its mapping is **Guessed** or **Confirmed**, whether it is merged into the master list, and has **Edit mapping…**, **Merge into master list…** and **Remove…**. Removing the source removes its tab.
- **Your team's own tabs** — tabs the Tool Owner and the list's co-owners add under **Setup → Tabs**: a Table, a Table + Insights or an On-Demand Dashboard, in the order they set.
- **Setup** — last: **Columns** (**＋ Add column…**, and per column **←**, **→**, **Edit…** and **Remove**), **Sources** (**＋ Add source…**, and per source **Edit mapping…**, **Merge into master list…** and **Remove**), **Tabs** (**＋ Add tab…**, and per tab **←**, **→**, **Rename…** and **Remove…**), **Team settings** (**Edit…**) and **Due date highlights** (**Edit…**). Everyone sees it; those who may not change it see the buttons greyed out with the reason.

There is no Releases table: the month's tools are the master list's Current Month Status. The page remembers the last tab you chose in this browser tab (a tab kept from the former **Azure** tab opens **Tool List [TFS]**; one kept from a source's tab opens that source; one kept from the former **Tool List [Other Source]** tab opens the source you had open there).

The master list keeps every tool the team has validated in Git; a tool stays listed after it leaves its source and is marked **Not in source now**.

**See what is due**

1. Open **Release Details → Tool Validations**: the **Expiry list** tab opens first.
2. The tiles count the tools **Overdue**, **Due in the next N days** and with **No due date**. The table lists them in that order, with the days left.
3. Change **Expiring in the next … days** to look further or nearer. The window is yours and is kept for you; **Use the team default** goes back to the team's window (60 days unless changed). The Tool Owner and the list's co-owners can make the window shown the team's with **Set … days as team default** (saved to Git); for everyone else the button is greyed out with the reason.
4. **Export** writes the list to Excel or CSV.

The due date is the source's own due date (or one entered by hand) when there is one; otherwise the validation date plus the validity period in months. A tool with a validation date but no validity period is taken as valid for **24 months** (2 years): its period shows as **24 (default)** and its due date as "validation date + 24 months (default)". Enter a period or a due date (Edit, or in the source) to replace the default; only a tool without a validation date has **No due date**.

A tool from **Azure DevOps** (the Tool Validations query or another Azure DevOps query) is validated on its **completion date** — the field chosen in **Admin → Streams → Stream mapping → Tool Validations queries → Completion date**, **Changed Date** by default — unless its source's mapping names another **Validation date** field. A mapping saved earlier with **Author Approval Date** keeps it: to use the completion date, pick **Completion date** in **Setup → Edit mapping…** and save. Its validation date shows **(completion date)** and its due date "completion date + 24 months (default)", unless the query gives a validity period or a due date. With Changed Date, any later edit of the tool's work item moves both dates at the next fetch; choose a date field that is set once to avoid that.

**Keep the master list (Tool Owner and the list's co-owners)**

1. Fetch the Tool Validations query (**↻**): its tools are added to the master list by themselves. So are the new and changed tools of the **other sources** — another query, a Windchill export, a manual list: they are added and updated as soon as their data changes (a row added, changed or hidden, an export imported, the query fetched, **Edit mapping…** saved), by whoever may change the list; if someone else changed it, the next Tool Owner or co-owner who opens Tool Validations merges it (from the data that browser holds: a manual list is shared; a query or an export imported only on another computer is merged from that computer). A tool gone from a source is never marked or removed automatically — use **Merge into master list…** for that. The result is saved to Git as a background job (**Retry** after a failure). A source whose mapping is still **Guessed** waits until you save the mapping.
2. Tools come **from the sources only** — nothing is added by hand: for a tool validated elsewhere, add a row to a manual list (a table page under Setup → Sources) and merge it. A tool added by hand by an earlier version (no source) shows **Added by hand**, with a warning above the table: it is removed at the next fetch or merge unless you put it in a source. On **Master list**, **Edit** corrects a tool's dates or notes — a date changed by hand is kept when the sources are read again; **Remove** takes it off the list. A tool that comes from **Azure DevOps** is changed there: its **Edit** and **Remove** are greyed out (hover them for the reason), and **Edit notes…** changes only its notes. Once Azure DevOps no longer returns it (**Not in source now**) you can **Remove** it; Edit stays greyed out. Dates you entered by hand on such a tool are replaced by Azure DevOps' at the next fetch. Renaming a tool (Edit) to the name and version of one from Azure DevOps is refused with the reason.
3. On **Setup**, under **Sources**, **＋ Add source…** adds another Azure DevOps query, a Windchill export or a Table page you keep by hand (add one with **＋ Add page…**, with columns such as Tool, Version, Validation date, Validity period and Due date). Answer **Category**: **Tool List** (one row per tool — its tools go into the master list) or **Validation Documents** (documents of the validations — listed on its own tab with every column, never added to the master list); nothing is chosen until you pick. The source's tab, named after it, appears at once before your team's own tabs and Setup (a name another tab already has is refused), and Setup → Sources shows its category. **Remove** of a source asks first and names the tools only that source holds: they are removed from the master list in the same save; a tool another source holds stays.
4. For a Tool List, check **Edit mapping…** (on Setup or on the source's **Source** sub tab): which column gives the tool name, version and dates. The app's guesses are marked **Guessed** until you save the mapping. A Validation Documents source needs no mapping. **Edit mapping…** is also where you change the category: changed to Validation Documents, the source stops feeding the master list and the tools it brought stay, marked **Not in source now** (nothing is deleted); changed back to Tool List, merge it again to link them.
5. Open the source's tab: **Table** shows its rows as read, **Source** whether it is merged (**Merged {when} by {who}**, or **Not merged yet: confirm the mapping**). A Tool List adds and updates by itself; **Merge into master list…** (on the Source sub tab or under **Setup → Sources**) is still there for on-demand use: it shows what changes, then saves it to Git. A Validation Documents source lists its rows with every column on its Table and has no Merge. A table page that is also one of your team's own tabs keeps its page to enter rows under the rows of its Table sub tab.
6. **Setup → Team settings → Edit…** sets the team's window (also possible on the Expiry list, see above) and names the list's co-owners (a Tool Owner names them).

**Choose the master list's columns (Tool Owner and the list's co-owners)**

1. The master list starts with **Tool ID, Tool Name, Intended Use, Is Tool Validated, Validation Status, AI Tool?, Last Validation Date, Frequency of Validation, Upcoming PRR** and **Source**. **Version** (with the name it is the tool's key) is hidden to start with: the Tool Name cell then shows the version after the name and **Export** writes it. **Used by**, **Type** and **Notes** are still there, hidden until you show them. **Status**, **Current Month Status** and **Added in** are calculated and hidden. **No column is a list of values to start with** (the product owner's choice of 17 Dec 2026): **Is Tool Validated** and **AI Tool?** are text columns — any text, never marked Not in list — while **Validation Status**, **Upcoming PRR** and **Source** are **calculated** (worked out by the app). A list whose columns were saved before keeps them as saved; **Setup → Columns → Remove the value lists…** turns all its list columns into text at once (below), and Edit… changes one column (known issue LIM-660).
2. Open **Setup → Columns**. **＋ Add column…** asks the name and the type — **text**, **list of values**, **date**, **number** or **calculated** (Upcoming PRR, Validation Status, Source, Status, Current Month Status or Added in) — and, for a list, its values. **Edit…** renames a column, shows or hides it, changes a list's values and **changes its type** (not for the columns that show a tool's own field, such as Tool Name or Last Validation Date): the values the new type can hold are kept; if some would be cleared, the app asks first and names how many tools lose a value; **←** and **→** reorder; **Remove** asks first and deletes the column's values from the tools. Tool Name, Version, Last Validation Date, Frequency of Validation and Upcoming PRR can be renamed, hidden and moved but not removed (Upcoming PRR because an older app version needs it). Up to 30 columns; a name has up to 40 characters; a list up to 50 values. Everyone sees the same columns; the buttons are greyed out with the reason for everyone else.
3. **Remove the value lists…** (Setup → Columns, shown while a column is a list of values) asks first, naming each list column, then makes every list column a text column for everyone: every tool keeps its text, no dropdown and no **Not in list** mark any more, and the aliases go (a source value an alias showed as a list value is shown as the source gave it, LIM-681); calculated columns stay as they are. A **list column** you add yourself offers its own values (edit them in the column's pop-up; a list saved before 17 Dec 2026 has Is Tool Validated with **Validated**, **Not Validated**, **Validation In-Progress** and AI Tool? with **Yes**, **No**). A value that a source brings and that is not in the list is shown as it is with a **Not in list** mark. Under **Aliases** of the column's pop-up you can say that a source value stands for a value of the list (for example an Azure DevOps State "Closed" is **Validated**); the file keeps what the source gave. Renaming a value of the list renames it on the tools that have it, and removing one clears it from them, in the same save (the pop-up says how many tools change). **AI Tool?** is typed by the owners in **Edit** only; a **Tool ID** such as "T-1042" can be typed for a tool that has no Azure DevOps ID.
4. While they are **calculated** (the starting set; Edit… → Type Calculated for a list saved without), **Upcoming PRR** is Last Validation Date + Frequency of Validation (months); **Validation Status** is **Overdue** (the Upcoming PRR has passed), **Due soon** (within the largest due date highlight band, or the team's window of days when there are no bands) or **Later**; a tool with no Last Validation Date (and no due date from a source or typed) has an empty Upcoming PRR and the status **Validation In-Progress** when it comes from the Tool List [TFS] (also when it is no longer in the query, and when it is in another source too), else **Need Info** (the product owner's rule of 17 Dec 2026, TVL-60). In **Edit** you can choose Overdue, Due soon, Later, Validation In-Progress or Need Info; a status "New validation" saved before stays as it is (shown as "earlier status"), but is no longer offered. On the **Expiry list** such a tool stays under **No due date**, with its status beside it. A status you type in **Edit** replaces the calculated one (its ⓘ says "entered by hand" or "calculated"); clear it to calculate again. A source never fills a calculated column (TVL-63): a value a source wrote there before is ignored and leaves the file at the next save. The **Expiry list**, its counts, the dashboards' due date and status and the PI Review Tools slide are always worked out this way from the tools' dates, whatever the columns' types.
5. In **Edit mapping…** of each source, choose which of its columns fills each of your text, list, date and number columns (a calculated column is never offered: the app works it out; a mapping saved for one before is dropped at the next save); the guesses are marked **Guessed** until you save. **Export** writes the columns shown, and a dashboard block over **Tool Validations master list** can use every column.
6. The columns are kept in `tool-validations.json` as schema 2: **an app version from before this feature cannot read the list any more** (it shows the list it read last and cannot save it, so it never overwrites the columns). Update every installed app; one that read the list before the first save of the new version can still write the old format over it (known issue LIM-583). Because the Version column is now hidden, a view you or the Tool Owner saved for the master list starts again from the new columns.

**Highlight tools by due date**

The **Master list** and the **Expiry list** tint each tool's row by how soon it is due, and name the band in the **Due date** cell (for example **≤ 30 days** or **Overdue / today**); the legend above the table lists the bands. An overdue tool is in the first band; a tool with no due date is not highlighted. Until the team saves its own bands the defaults apply: overdue or due today red, within 30 days amber, within 90 days yellow.

1. Open **Setup**: **Due date highlights** shows the bands and how many tools fall in each now.
2. Choose **Edit…** (Tool Owner and the list's co-owners). Each band has **Due within (days)** (0 = overdue or due today) and a **Colour**; **Remove** takes a band away and **＋ Add band** adds one (up to 10). When a tool fits several bands, the one with the fewest days wins.
3. Choose **Save to Git**. Everyone sees the same bands. Removing every band turns the highlighting off.

**Add a tab of your own (Tool Owner and the list's co-owners)**

1. Open **Setup** and, under **Tabs**, choose **＋ Add tab…**.
2. Tick the **Page type** — **Table (Build your own)** (a table you set up yourself), **Table (Query)** (the rows of an Azure DevOps query), either of them with **Insights** (an Insights tab of charts), or **Dashboard** alone (tiles and charts over table pages, the master list and the expiry list) — give it a name and choose **Add tab**. The tab appears before Setup.
3. Open the tab: set up the table (**Set up columns…**, **＋ Add row**) or the dashboard (**＋ Add block…**) as on any other On-Demand page. For a chart of the tools, choose the data source **Tool Validations master list** or **Tool Validations expiry list** — for example a bar chart of the tools by **Status** (Overdue, Due soon, No due date, OK; due soon is within the team default window).
4. Under **Setup → Tabs**, **←** and **→** move a tab, **Rename…** renames it, and **Remove…** asks first: the page is **kept in Git, hidden** — or, for a Tool Owner, **deleted with its data**.
5. To bring back a page that is hidden — one kept when its tab was removed, or one left behind when an older app version dropped the tabs — choose **＋ Add existing page as tab…** under **Setup → Tabs**, pick the page, keep or change its name and choose **Add tab**. Its rows or blocks are there again.

**Who may edit the tab pages.** The list's co-owners (Setup → Team settings) are written as **co-owners of each tab's page**, so they can set up and edit the page also when it is opened from Admin → Pages & reports → Menu groups & pages. Co-owners someone added to a page by hand stay; the ones that came from the list are taken off again when they leave the list or when the tab is removed. The **Tabs** panel shows per tab how many co-owners came from the list and how many were added by hand; if a page is not in line with the list, it says so with **Write the co-owners to the tab pages**.

**Status on a dashboard.** Status (Overdue, Due soon, No due date, OK) and Days left on a dashboard use the **team default window**, the same for everyone. To leave them out of a block, untick **Show expiry status** in the block's pop-up (under the data source); the block then counts the same tools without them.

These tabs are pages of their own in Git, but they are not in the menu, on Home or in search: they live on the Tool Validations page only (Admin → Pages & reports → Menu groups & pages lists them as hidden, **Tab of Tool Validations**). Everyone else reads them.

Everyone else sees every tab read only; the buttons say why they are greyed out. The month's counts in the page's header row, Pulse Check (its Tool Validations quadrant lists the tools with ID and status), the Monthly pack and the cumulative chart count the master list's tools by their Current Month Status. **ID**, **Used by**, **Validated** and **Type** are read with the source's field mapping: check them in **Setup → Edit mapping…** of the Tool Validations query (the app guesses System.Id and the columns named Source, State and Type; choose None to leave one out).

**Count tool validations from two queries (Tool Owner)**

Tool Validations can read two Azure DevOps queries: the **Tool List** query (the Tools query: one row per tool — the only one that feeds the master list) and the **Validation Documents** query (the Signed documents query: (one row per document, with a **Parent** column holding the tool's work item ID and the approver slots, as Clinical Platform's documents have).

1. Open **Admin → Streams → Stream mapping**. The **Tool Validations** row is the Tool List query; on the row **Tool Validations · Validation Documents** choose **Add query**, enter the server, project and the documents query. **Add query** asks the **Category** — Tool List or Validation Documents —, pre-selected from the query's name or columns: check it (a category another connection already has is greyed out), then **Save and refresh data**. Your choice is kept in Tool Validations queries.
2. Under **Tool Validations queries** check that one connection shows **Tool List** and the other **Validation Documents**. If the app took the wrong one, choose the **Validation Documents query** yourself; **None — one query** counts as before.
3. Choose the **Completion date (Completed)**: **Changed Date** (the last updated date) is the default, but it moves whenever someone edits the tool, so pick a date column of the Tools query that is set once, if there is one. Save the change to Git with the bar above.
4. Open **Release Details → Tool Validations** for the month's counts — compact tiles **Validations in {Month}**, **Completed**, **Supported** in the header row beside ↻ and Publish, on every tab; hover or focus ⓘ **What was counted** for what each counts (TVL-64) — and the **Master list** tab for the **Current Month Status** of each tool: **Completed** counts the tools whose completion date is in the header month, **Supported** the tools with a document signed by a Quality role (QA, QE, QAQE for Software, …) in the month; a tool with both shows **Completed, Supported** and counts in both. The tab **Tool List [TFS]** shows the Tools query and **Validation Documents [TFS]** every document of the Signed documents query — each with every column the query selects, in the query's order (use **Columns** to hide some). Validation Documents starts with **Tool**, the name of the document's Parent, **Parent ID** and **Tool List (Azure)**: a document whose Parent is not in the Tools query (for example a retired tool) is marked **Not in Tool List (Azure)** — it is listed, not counted, and not added to the master list. **↻** fetches both queries and then reads the names of those Parents from Azure DevOps by their ID (read only, with the same connection and PAT); they are kept with the data. A name that cannot be read shows as **#ID**: point at it, or open ⓘ on the table, for the reason.

Pulse Check, the Monthly pack and the cumulative chart show the same numbers, counted from the master list; Pulse Check's Tool Validations quadrant lists the tools with their ID and status. With only one Tool Validations connection there is no Validation Documents [TFS] tab, and a tool is Supported when it has a document in the month.

**If the master list says nothing was merged.** The master list remembers which connection its Tool List is. When the Tool Validations query is read from another connection — the Tool List connection was renamed or removed, or another connection took its role — the app merges nothing and writes nothing to Git, so no tool is marked *Not in source now* or removed, and a notice on the **Master list** and under **Setup → Sources** names both connections.

1. If the Tool List connection was renamed: open **Admin → Streams → Stream mapping**, **Edit** it and give it a name that starts with **Tool Validations** again; then check under **Tool Validations queries** that it shows **Tool List**.
2. If the connection named in the notice really is the new Tool List: a Tool Owner or co-owner chooses **Use this connection as the Tool List…**, checks the preview (tools added, updated, marked *Not in source now*, removed) and confirms. **Cancel** changes nothing.

A list saved before this version has no remembered connection yet: it is merged by itself as long as the fetched data still holds every tool of the list; otherwise the same notice asks a Tool Owner or co-owner to check it.

## On-Demand pages

On-Demand pages are tables the team sets up itself, without a new release of the app. **CoNQ** (Cost of Non-Quality) is there from the start; the Tool Owner and the pages' co-owners add more (see [Pages & reports](#pages--reports)). Each page has a **Data** tab (the table) and, for *Table + Insights* pages, an **Insights** tab (charts).

![CoNQ with made-up rows](user-guide/images/conq-table.png)

- Search, sort by a heading, choose **Columns**, and **Export** to Excel or CSV.
- **Group by** and **Filter by column** (see below) narrow and organise the rows.
- Every row gets a **key** when it is added (for example `CONQ-261124-K7Q2`) and a readable **ID** (`CONQ-0001`) when it is saved.
- **Every save goes straight to Git**, as its own commit. There is no separate save step; progress and results are in Background jobs.

### Group by and Filter by column

The row under the search box groups and filters the table.

![CoNQ grouped by State, then by Assignee, with one group closed](user-guide/images/table-group-by.png)

1. Choose a column in **Group by**. Each group row shows ▸ / ▾, the column, the value and how many rows it has; "(blank)" comes last.
2. Choose another column in **then by** for a second level (up to four). The rows inside a group keep the table's sort.
3. Click a group row to close or open it. **Collapse all** leaves only the outermost groups; **Expand all** opens every level. A button is greyed out when there is nothing to do.
4. Press **Filter by column**. A field appears under each heading: type part of a value (any case), or pick a value for a Dropdown or Multi-select column. The filters work together with the search, and the count shows how many rows are left.

![The filter row under the headings](user-guide/images/table-filter-row.png)

- A **Multi-select** row appears under **each** of its options, so the counts of one level can add up to more than the rows. It is still one row: the count, the selection and Export hold it once.
- Dates and amounts are grouped as shown, so "1,200.00 EUR" and "1,200.00 USD" are two groups. The ID and Key are not offered in Group by (one group per row) but can be filtered.
- While a filter is set, a line says how many rows match and on which columns, also a column you have hidden. **Clear column filters** removes them; **Hide filters** too.
- **Export** writes the rows you see, in the order of the groups: rows in a **closed group are left out**, and Export says so ("Exports the 4 rows shown (3 rows in closed groups left out)"). Open the group to include them. A grouped-by column is in the file even when it is hidden.
- The drawer's **‹ ›** (Previous / Next) — also after **Edit** — and **Select every row shown** work on the rows you see as well; the row count above the table still counts every matching row.
- Your grouping and filters are part of **your own view** and kept in your browser. Which groups are open is for this visit only.
- The Tool Owner can save the grouping and filters **for everyone** (see [Save view for everyone](#save-view-for-everyone)), with **Start collapsed** if the page should open with only the outermost groups.

### Set up columns

People who may set up the page use **Set up columns…** to add, rename, reorder and remove columns.

![Set up columns](user-guide/images/set-up-columns.png)

1. **＋ Add column**, then give it a name and a **type**: Text, Long text, Number, Currency, Date, Dropdown (one value), Multi-select, Dropdown (built-in list) or Multi-select (built-in list) (see *Built-in lists* below).
2. For a Dropdown or Multi-select, add its **options**. For a Currency, choose its default currency.
3. Tick **Required** where a value must be given, and add a **Description** — how or what to fill. It shows under the field and behind ⓘ on the column heading.
4. Press **Save**. If the change touches values already in the rows, the pop-up first lists what happens and asks.

Nothing is lost silently: values that no longer fit are kept and marked (for example *not in the list*) until someone changes them.

### Formula columns

A column of the type **Formula** (in **Set up columns…**, OND-145) is computed for each row from the other columns of the row; nobody types it. Write the formula as in Excel, with `[Column name]` for a column (click a column under the field to insert it); the preview shows the first 3 rows, and a formula that is not valid is refused with the reason.

| You want | Formula | Result |
| --- | --- | --- |
| Days between two dates | `=[Closed on] - [Opened on]` | a number |
| A date n days later | `=[Due] + 14` | a date (also `[Due] + [Days]`: days, not months) |
| **The next validation date** | `=EDATE([Validation date], [Frequency (months)])` | a date |
| A date 6 months earlier | `=EDATE([Due], -6)` | a date |
| A date n years later | `=EDATE([Due], 12 * [Years])` | a date |
| The last day of the month 3 months on | `=EOMONTH([Due], 3)` | a date |
| Year, month, day of a date | `=YEAR([Due])`, `=MONTH([Due])`, `=DAY([Due])` | numbers |
| A date from three numbers | `=DATE([Year], [Month], 1)` | a date |
| Whole months, years or days between | `=DATEDIF([Start], [End], "M")` (also `"Y"`, `"D"`) | a number |
| Overdue? | `=IF(EDATE([Validation date], [Frequency (months)]) < TODAY(), "Overdue", "OK")` | text |

Like Excel, `EDATE` keeps a month-end inside the month (31 Jan + 1 month is 28 Feb, or 29 in a leap year) and cuts a decimal number of months to whole months (1.9 becomes 1). `DATE` refuses an impossible date such as 31 April; `DATEDIF` gives no value when the end is before the start. A row whose date or number is empty shows **"—"** with the reason on hover. The months and numbers are Number or Currency columns (or calculations); a Text column there is refused with the reason (OND-152).

### Start a table from a file

A new Table (Build your own) page can take its columns and rows from an Excel or CSV file.

1. In **＋ Add page…**, tick **Table (Build your own)** and choose the file under **Start from a file (optional)**. On an empty page, choose **Start from a file…** next to Set up columns… instead.
2. The **Start from a file** pop-up lists each column of the file's header with its **Column name**, a suggested type, **Required** and a **Sample value**. Change what you need.
3. Check the preview of the rows and choose **Save to Git**. The columns are added and the valid rows are saved in one change.

You need the right to set up the page's columns; otherwise Save to Git is greyed out with the reason.

### Built-in lists: the QE list from Azure DevOps

A column can pick from a list the team shares instead of options of its own — for example the **QE list**, the members of your Azure DevOps team.

![Set up columns with a built-in list](user-guide/images/builtin-list-column-editor.png)

1. In **Admin → Feature setup → Lists**, under the Value lists, the panel **Team lists from Azure DevOps** lists the team lists. **＋ New list…**: give the list a name (e.g. *QE team*), check the server and project (your Time Writing connection's to start with), type the team and press **↻ Read the team**. The members are listed (with their emails as a hint); **Save to Git** saves the list for everyone — names and Azure DevOps ids only, no emails.
2. In **Set up columns…** choose the type **Dropdown (built-in list)** (one person) or **Multi-select (built-in list)** (several), then the list in **Built-in list**. The Epic setup's Value lists can be chosen here too.
3. The row form offers the list's names. The row keeps the name and, for a person, their Azure DevOps id. Two people with the same name are offered as, for example, *Sam Lee (#3f2a)* and *Sam Lee (#9c1b)* — the name and the start of their id.
4. When people join or leave the team, open the list and press **↻ Refresh…**. You see who is **added**, **removed** and **renamed** (the same person in Azure DevOps, a new name), and how many rows use a removed person, before you **Save to Git**. **Log** shows every change of the list.

![Refresh a list](user-guide/images/builtin-list-refresh-diff.png)

A person who left the team stays in the rows that name them, marked *not in the list*; a renamed person keeps their rows under the new name. Replace… takes only a name of the list, and the Excel template's drop-down is the list as it is now.

Who may change the lists: the Tool Owner, the Admin and the Scrum Master (*Manage built-in lists*), and the co-owners of an On-Demand page (they cannot remove a list). Everyone else sees the lists read only, with the reason next to the buttons. Nothing is written to Azure DevOps: the team is only read, with your own PAT.

### Open, edit and save a row

1. Click a row (or Tab to it and press Enter). It opens in a **drawer** on the right with its ID, key, who added it and when, every value, and its **History**.
2. Press **Edit**. The values become fields.
3. Change what you need and press **Save to Git**. A new row gets its ID.
4. **‹ ›** go to the previous or next row; Escape or × closes the drawer. Leaving with unsaved changes asks first.

![A row in the drawer](user-guide/images/row-drawer.png)

![The same row in Edit](user-guide/images/row-drawer-edit.png)

<video controls muted preload="none" src="user-guide/media/clip-conq-row.webm" poster="user-guide/media/clip-conq-row.png" title="Edit a CoNQ row in the drawer and save it to Git"></video>

*Clip: a CoNQ row opened in the drawer, set to Closed with a note, saved to Git, and the result in Background jobs.*

- **＋ Add row** opens an empty drawer.
- Every saved change is logged in the row's **History**: who, when and what changed. The last 100 changes are kept.
- If two people change the same row at the same time, the later save wins for the values and both changes stay in its History.

### Row locks and timeouts

Large pages can be converted to **row files** (see below). On such a page **Edit** takes the row's **lock**:

- Others see ✎ and your email on the row, and "Being edited by … since …" in its drawer. They cannot edit or hide it until you save or cancel. Viewing, other rows, adding rows and charts never wait.
- After **15 minutes** without activity (an Admin can change this) a warning comes two minutes before: press **Keep editing**. Otherwise the edit closes and the row is free again.
- What you typed is kept **as a draft in this browser for one day**. Your next **Edit** of that row offers **Restore your draft from …** and says what changed in Git meanwhile.
- The Tool Owner or a co-owner can **Release lock** on a row whose editor left without saving.

### Hide and delete rows

- **Hide row** (in the drawer, or **Hide** in the table) takes a row out of the table, the charts, the exports and the dashboards for everyone. It stays in Git with its ID and a History entry.
- Tick **Show hidden rows (n)** to see them greyed; **Show row** brings one back.
- Only the **Tool Owner** deletes a hidden row for good, with **Delete row…**. Its ID is never given again.

### The page menu (⋯)

The **⋯** next to the page's main action holds **Rename page…**, **Hide page**, **Delete page…** (Tool Owner), **Download Excel template…**, **Upload Excel…**, **Replace…**, **Convert to row files…** (Tool Owner), **Publish interactive HTML…** and **↻ Reload from Git**.

![The page menu of CoNQ](user-guide/images/page-menu.png)

It also holds **＋ Add insights…** and **＋ Add tab…** (and **Tabs…** once the page has tabs), for the people who may change the page.

### Add a tab to a page

**⋯ → ＋ Add tab…**: type a **Tab name** (e.g. "Actions"), tick the **Page type** as in ＋ Add page… — **Table (Build your own)**, **Table (Query)**, **Insights** or **Dashboard** — then **Add tab**. The page now shows a row of tabs: the page itself first, then your tab. The tab is a page of its own, hidden from the menu and owned by the page's co-owners. **⋯ → Tabs…** renames, reorders (↑ ↓) and removes tabs; **Save to Git** keeps the change for everyone. Removing a tab does not delete its rows: its page stays in Git, hidden, and the Tool Owner can show it again in Admin → Pages & reports.

If the page warns that some tabs are "no longer on" it, an older version of the app saved the page without its tabs: press **Put the tabs back**.

### Add insights to a page

**⋯ → ＋ Add insights…** asks first **which page the insights go to** (Add to page: the pages you may change, this one chosen). Press **Add insights…**, then build the block as on a dashboard — the chosen page's rows are the data source at first. A dashboard gets the block; a table page gets an **Insights** tab with it. The page opens on the new insights.

### Table (Query) pages

A **Table (Query)** page shows the rows and columns of an Azure DevOps query. Only the query is saved in Git, never a PAT or rows. Each viewer reads the rows with their own PAT when the page opens; **↻ Refresh** reads them again. The rows are read only; search, sort, **Columns**, **Export** and Group by / Filter by column work as on any table.

1. In **＋ Add page…** (or **＋ Add tab…**), tick **Table (Query)**, and **Insights** too if you want charts over the same rows.
2. Under **Query**, choose **Saved query** and pick a query of a connection, or **Custom query (WIQL)**: choose the connection, give a **Query name** and paste the WIQL from Azure DevOps.
3. For a custom query, press **Test query** to run it read only with your PAT.
4. Add the page.

To change the query later, the page's owners choose **⋯ → Change query…**, change it and choose **Save to Git**. The table's source stays a query. Without a PAT for the server, the page says why.

### Replace a value in a column

When one person hands their work over to another — a QE leaves and their releases go to a colleague — **Replace…** changes the name in every row at once. It is in the page's **⋯** menu on a Table or Table + Insights page.

1. Choose the **Column**.
2. Choose the value in **Find** — each value shows how many rows hold it — or **Another value (type it)…**. A cell matches only as a whole; upper and lower case and spaces around it do not matter.
3. Type the new value in **Replace with** (the column's values are suggested). In a Dropdown or Multi-select column it must be one of the column's options.
4. Check the preview — **"N rows will change"** and the first rows with the old and new value — and choose **Replace**.

The change is saved to Git at once. On an On-Demand page each changed row gets an entry in its **History** ("Replaced “Alex Example” with “Sam Example” in QE") and the result is in **Background jobs**; hidden rows are not changed, and rows someone else is editing are skipped (the preview says how many). Without the right to edit the page, without Git storage that can save, with sample data, or while viewing as someone else, **Replace…** is greyed out with the reason.

### Add and update many rows from Excel (bulk upload)

To add or change many rows at once, fill the page's Excel template and upload it. Both are in the page's **⋯** menu on a Table or Table + Insights page (and CoNQ).

1. Choose **⋯ → Download Excel template…**. Pick **With the N rows shown** (the rows the table shows now, each with its Row ID — to change them) or **Empty template** (only the header row — to add rows), then **Download template**.
2. Open "{page} - upload template.xlsx" in Excel. The sheet has the page's columns in order; **Row ID** is the first column (grey) — **do not change it**: it finds the row to update. Required columns are highlighted. Click a header or cell to see what to fill.
3. Fill the rows:
   - **Change a value** in a row with a Row ID to update that row. An emptied cell clears the value.
   - **Add a row** below without a Row ID to add a new row.
   - **Dropdown** columns: pick a value from the list. **Multi-select** columns: pick one value, or type several separated by **;** (for example `Customer; Audit`). **Dates** as dates (2026-11-25), **numbers** as numbers, **Currency** as an amount with its code (`1200.50 EUR`).
   - Delete rows you do not change, or leave them: unchanged rows are only counted.
4. Save the file as .xlsx (or CSV) and choose **⋯ → Upload Excel…**, then the file.
5. Check the preview: **"N added · N updated · N unchanged · N with errors"**, the columns that were ignored or are missing, and the first rows with what happens to each (rows with errors first, with the reason). **Download error report (CSV)** lists every row with an error.
6. Choose **Save to Git**. Only the valid rows are saved; rows with errors are left out — fix them in the file and upload it again (rows already saved then count as unchanged).

**New columns from the file.** A column of the file that the page does not have is listed with a suggested type and the tick box **Add “<column>” as a new column** (not ticked). Tick it to add the column with its values in the same save. This needs the right of Set up columns; otherwise the tick boxes are greyed out with the reason.

The result is in **Background jobs**, and each added or changed row's **History** says "Bulk upload from {file}". Rows someone else is editing are skipped and counted; a hidden row can be updated by its Row ID; a Row ID that is not on the page gives **Row not found**. An upload reads at most 10 MB and 5,000 rows and adds or updates up to 2,000 rows. Text starting with = + - or @ is saved with an apostrophe first, so it never runs as a formula. Without the right to edit the page's rows, without Git storage that can save, with sample data or while viewing as someone else, **Upload Excel…** is greyed out with the reason; in Sample the template is too.

### Convert to row files

When many people add rows at the same time, the Tool Owner converts the page to **one file per row** with **Convert to row files…** (it asks first). Afterwards several people can add rows at once and Edit uses row locks. A page past 500 rows (or 600 KB) shows a line suggesting it.

Update every app first: versions before 10.0 cannot open a converted page.

### Page files in Git

A page you add is kept in the data repository under its name: `on-demand/Supplier issues--supplier-issues.json` (a page of row files: the folder `on-demand/Supplier issues--supplier-issues/`). The part after the two hyphens is the page's id and never changes. When you rename such a page, its file moves with it in one commit. The name is visible in the repository, its history and GitHub links, also after a rename or delete: keep confidential words out of page names.

CoNQ and the pages that existed before keep their file (`on-demand/conq.json`) for good: renaming them changes only the title inside. Older app versions do not list the pages added under a name: make sure everyone (web and desktop) updates. A Dashboard page you add keeps its blocks in `dashboards/<name>--<id>.json` and moves them with the page when you rename it; existing dashboards keep `dashboards/<id>.json`.

If a page (or a dashboard's blocks) has two copies in Git — for example after someone used an older app version — the page and Admin → Pages & reports → Menu groups & pages say so and show the newer one. The Tool Owner chooses **Delete older copy…**: the pop-up lists exactly what is deleted and what stays (the newer copy), and **Delete older copy** removes it in one commit; its history stays in GitHub.

### Live and Sample

**Data: Live | Sample** at the top of every table page switches your own view:

- **Live** (the default) shows the page's rows from Git.
- **Sample** shows **50 made-up rows** generated from the page's own columns, only for you, under the banner "Sample data — nothing is saved." Every change is disabled and exports are named "Sample-…".

Use Sample to try charts and filters before the real rows are there.

![CoNQ in Sample](user-guide/images/sample-mode.png)

### Save view for everyone

Every table has a **Columns** panel: tick columns on or off, move them with ↑ ↓, drag a heading's edge to resize, choose **Wrap text** and **Compact / Comfortable**, and click a heading to sort. What you change is **your own view**, kept in your browser.

The Tool Owner (and anyone with the right *Table, chart and page defaults*, such as the Admin) can make a table look the same **the first time** for everyone:

1. Set the table up as it should look: the columns, their order and widths, Wrap text, the density and the sort.
2. Open **Columns** and press **Save view for everyone**. The view is saved to Git; Background jobs shows the result, and the panel says who saved it and when.
3. On an On-Demand Table page a pop-up first lists what is saved — also **Group by** and the **column filters** — and offers **Start collapsed**: tick it to open the page with only the outermost groups (off: the groups open expanded). Press **Save view for everyone**.
4. To remove it again, press **Clear the view for everyone** and confirm.

![Save view for everyone with Start collapsed](user-guide/images/save-view-collapsed.png)

![The Columns panel with the view line and Save view for everyone](user-guide/images/save-view.png)

Which view you see:

- Your own view when you changed the table, else the **view for everyone**, else the table's built-in view.
- With your own view the panel reads "Your own view · **Use the view for everyone**". When a newer view for everyone has been saved since, it reads "A new view for everyone is available — **Use it**". **Reset layout** also goes back to the view for everyone.
- Columns that no longer exist are ignored; columns added later come at the end and are shown.
- Grouping and column filters: your own choice wins, also "no grouping". **Start collapsed** always comes from the view for everyone; you open and close groups as you like during your visit. A view saved before grouping existed keeps working.

Without the right, with a read-only Git token, with the synthetic sample or in View as, the Save and Clear actions are not shown.

**Page filters** work the same way: the Team overview (period, filters and tab), an On-Demand Dashboard (period, filters and tab), an Insights filter row and the People list's filters (Region, Role, Access role, Status) have **Save view for everyone** / **Clear the view for everyone** beside the filters. The QMS-0025 board's **⚙ Column Options** use the same wording.

## Insights: charts, KPI cards and narratives

The **Insights** tab of a table page holds charts, KPI cards, summary tables and narratives built from the page's rows — the same for everyone.

![The Insights tab of CoNQ: KPI cards, a bar chart and a donut](user-guide/images/insights.png)

### Filter the charts

When the page's owners have given the tab a **filter row**, everyone can narrow every chart and table on it:

1. Choose the **period** (Year → Quarter → Month on one Date column; nothing ticked is the current year).
2. Tick values in the filters (up to six: Dropdown or Multi-select values, a date range, "contains" text, a number range, or a currency and amount range).
3. The line under the row names what applies and how many rows are counted. **Reset filters** goes back.

![The Insights filter row](user-guide/images/filter-row.png)

Your filter choice is yours: it is remembered for you and never changes what others see. A chart narrowed by its own filters or the filter row shows a small **Filtered** tag.

The owners set up the filter row with **Filters…** next to ＋ Add chart / table.

### See the rows behind a chart

Click a bar, a slice or a point — or move to it with the arrow keys and press **Enter** — to list the rows counted there, with Export.

![The rows behind the Supplier defect bar](user-guide/images/drill-down.png)

<video controls muted preload="none" src="user-guide/media/clip-filter-drill.webm" poster="user-guide/media/clip-filter-drill.png" title="Narrow the Insights with the filter row, then list the rows behind a bar"></video>

*Clip: the Department filter narrows every chart; a click on a bar lists its rows; Reset filters goes back.*

Each chart also has **Data labels** (your own choice) and **Table** (the numbers behind it).

### Add a chart or table

People who may set up the page add charts with **＋ Add chart / table**. The pop-up holds its fields in **tabs**, with a live **Preview** beside them (under them in a narrow window). **Cancel** and the main button always stay in view.

1. On **Data**: type a **Title**, choose the **Type** — Bar / column, Line over time, Pie / donut, Pareto, KPI (one number), Pivot table, Narrative (text) or Simple table — then **Categories by** (the column to group by; for a bar chart an optional **Stacked by**), the **Measure** — Count of rows, Sum, Average, Minimum, Maximum (of a Number or Currency column) or Distinct count — and **Group dates by**, **Show** and the sort.
2. On **Filters**: **＋ Add filter** narrows this chart only (values of a Dropdown or Multi-select, or a range of months).
3. On **Format**: the look of the chart — see [Chart options](#chart-options).
4. On **Elements**: the chart elements and the axis names — see [Chart elements](#chart-elements).
5. Press **Add chart** (**Save** when you edit one). It is saved to Git at once, for everyone.

**A Pivot table with nested rows and columns**

1. Choose the type **Pivot table**. Under **Rows**, pick the outer field in **Rows by** (for example Epic), then **＋ then by** for the next one (Feature, then State) — up to three.
2. Under **Columns (optional)**, pick **Columns by** (for example Stream) and **＋ then by** (Month) — up to two.
3. **↑ ↓** change the order of the fields, **✕** removes one. Date fields follow **Group dates by**.
4. Every group shows its **subtotal** on its own line, every outer column a **Subtotal** column, and the table its **Total** row and column. An average or a distinct count of a group is worked out from its rows, not by adding up the cells.
5. On the table, **▸ / ▾** closes or opens a group; **Collapse all** and **Expand all** do it for all. This is only for you and only until you leave the page.
6. Click any number to see the **rows behind** it. **Export** gives a flat table (a column per row field, the Line column marking Subtotal and Total).

The first 10 outer rows are shown, with **Show all**. A very large table draws at most 2,000 numbers at once and says so; Export always has everything.

**A Simple table: the rows with the columns you choose**

1. Choose the type **Simple table**. Under **Columns**, tick the columns to list — they appear in the order you tick them; with two or more, **Column order** moves one with **↑ ↓**. Nothing is ticked at first: Save asks you to **choose at least one column**. Formula columns are not offered.
2. On **Filters**, **＋ Add filter** keeps only the rows you want (for example State = Active), as for any chart. On a dashboard the period and the filter row apply too.
3. Optionally choose **Sort by** and **Order** (rows without a value stay last) and a **Row limit** (empty: every row; up to 10,000).
4. The table lists the rows themselves — nothing is added up. Use its **search box**, **Filter by column**, a click on a heading to sort it for you, **Columns** and **Export**. The count says how many rows match ("3 of 3 rows") and when the row limit cuts the list.

A column that was removed from the data source is left out of the table. Over the Time Writing hours a Simple table cannot be saved: they are shown as totals only. As a slide of the PI Review Meeting it shows its first 50 rows. An older app version does not know the type: it leaves the table out and removes it when it saves the page or dashboard — add Simple tables once everyone has updated.

**Name the value**: by default the chart calls its value after the measure ("Count of rows"). Type a **Value name** on Data (for example "Services") — or give the value axis a title on Elements — and the legend, the Table view, tooltips, data labels, table headings, Rows behind and Export all use it.

![The chart pop-up on Data, with a Pareto in the preview](user-guide/images/chart-dialog.png)

- A tab shows how many of its settings you changed, for example **Elements (2)**. Data shows no count.
- Only the tabs that fit the type are shown: a KPI has Data, Filters and Format; a **Narrative** has **Narrative** instead of Format and Elements.
- If a field is not right when you press Add chart or Save, its tab gets a **red marker** with the reason (point at it, or a screen reader reads it), and the pop-up opens that tab and says what to fix above the buttons.
- The arrow keys move between the tabs when one has the focus.

<video controls muted preload="none" src="user-guide/media/clip-add-chart.webm" poster="user-guide/media/clip-add-chart.png" title="Add a bar chart with data labels and gridlines"></video>

*Clip: a bar chart of cost by department built on Data, with data labels and gridlines turned on on the Elements tab, added to the Insights tab.*

A chart's **⋯** has **Move up**, **Move down**, **Edit…**, **Size…** and **Remove…** (it asks first).

The block pop-up of an On-Demand Dashboard and of My dashboard has the same tabs, with the **Data source**, **Period filter on** and the dashboard tab on Data.

### Chart options

The **Format** tab, showing only the options that fit the type:

- **Orientation** — horizontal bars or vertical columns. **Series** — stacked or grouped side by side.
- **Running total** and **Percent of total**.
- **Target line** — a dashed line at a number, with an optional label.
- **Show as** (KPI) — a compact **Card** in the row above the charts, or a **Panel** among them.
- **Width** and **Height**.
- **Colours** — pin a palette colour or your own colour to a value; every chart of the page uses it.

**Group dates by** (Day, Week, Month, Quarter or Year) and **Show** (the top 5, 10, 15 or 20 and "Other", or all) are on **Data**; the **X axis name** and **Y axis name** on **Elements**.

![The Format tab](user-guide/images/chart-format.png)

A currency column is never converted or added up across currencies: a chart shows one currency at a time and says which currencies it found.

### Chart elements

**Chart elements** work like Excel's and are on the **Elements** tab: the page's owners set them for everyone.

![The Elements tab of the chart pop-up](user-guide/images/chart-elements.png)

- **Chart heading** on or off; **Axes** and **Axis names**, horizontal and vertical.
- **Data labels**: On, Off, or each viewer's choice; **Label position**, **Label contains** (series, category, value, percentage) and **Number format**.
- **Data table** under the chart; **Gridlines**, major and minor; **Legend**: None, Top, Bottom, Left or Right; **Trendline**: Linear.

### KPI cards

A **KPI (one number)** shows one figure: a count, sum or average, optionally filtered (for example *Open issues*). As cards they sit in a row above the charts, four to a row, until the owners move them among the charts.

### Narratives

A **Narrative (text)** writes a few plain sentences about a measure, from the same rows as the charts. It is worked out in the app — no AI, nothing sent anywhere.

![A narrative with an automatic total, the highest category and a warning rule](user-guide/images/narrative.png)

1. In ＋ Add chart / table, on **Data**, choose **Narrative (text)**.
2. Choose the **Measure** and, optionally, **Group by**.
3. Open the **Narrative** tab and tick the **automatic sentences**: Total, Highest category, Lowest category, Above / below a threshold, Change vs the previous period, Biggest mover.
4. Add **rules** of your own (up to 20) with **＋ Add rule**: *If* a figure *is* above, below or equal to a number, *then show* your sentence with a **tone** — Info, Good, Warning or Bad. Placeholders such as `{value}`, `{total}` and `{top}` are filled in.
5. Watch the **Preview** and press **Add chart**.

<video controls muted preload="none" src="user-guide/media/clip-narrative.webm" poster="user-guide/media/clip-narrative.png" title="Add a narrative with a warning rule"></video>

*Clip: a narrative of the total cost by category with the rule "If Total > 15000, Warning: CoNQ cost above budget".*

### Sizes, the grid and Arrange charts

Charts sit on a grid of 12 columns. Their sizes read like "6 × 8" (columns × rows).

**Your own size** (everyone, also read-only roles): drag a chart's **bottom-right corner**, or focus it with Tab and use the arrow keys, **Enter** to keep and **Escape** to cancel. Only you see it; **Reset to default** goes back to the owners' size.

**For everyone** (the page's owners):

1. Press **Arrange charts**. The grid lines and each chart's size show.
2. Drag a chart by **⠿** in its header to move it; drag its corner to size it. The others make room.
3. In a chart's **⋯**, **Match heights in this row** makes the charts of its row equally tall.
4. Each change is saved to Git with the page.

![Arrange charts: the grid and each chart's size](user-guide/images/arrange-charts.png)

<video controls muted preload="none" src="user-guide/media/clip-arrange.webm" poster="user-guide/media/clip-arrange.png" title="Arrange charts: resize a chart and match the heights of its row"></video>

*Clip: in Arrange charts the donut is made larger by its corner, then Match heights in this row lines up its neighbours.*

## On-Demand Dashboards

An **On-Demand Dashboard** is a read-only page of KPI tiles, charts and summary tables built from the rows of one or more table pages, or from the Time Writing hours.

![An On-Demand Dashboard over two made-up pages](user-guide/images/dashboard.png)

**Reading it.** Use the filter row (Year / Quarter / Month and the owners' filters) and the tabs. **Open <tab> →** on a tile opens its tab. Click a bar to see its rows; **Table** shows the numbers. Your tab, period and filters are remembered for you.

**Building it** (Tool Owner and the dashboard's co-owners):

- **＋ Add block…** — type, title, data source, *Categories by*, the measure, the Date column the period applies to, the tab and filters, with a live preview.
- **Arrange blocks…** — Edit, Copy to…, ↑ ↓, Remove. **⋯ → Arrange on the page** sizes and moves blocks on the grid, as Arrange charts does.
- **Tabs and filters…** — the dashboard's tabs and its filter row.
- **Copy to…** in a block's ⋯ copies it to this or another dashboard.

Each change is saved to Git at once. Blocks over the Time Writing hours show only to people who may see Team overview; a published HTML file holds them only as totals without names (see Publish interactive HTML).

**Azure DevOps queries as data sources.** In **＋ Add block…** the Data source list also offers:

- each Release Details stream's query (for example *Digital Platform (Release Details stream query)*), **Tool Validations · Tool List** and **· Validation Documents**, and your own **My views** — as the app last fetched them;
- any saved query the dashboard's owners added: **⋯ → ＋ Add Azure query…** → pick a connection and **List the saved queries** (choose one under *Shared Queries*), or paste the query's address from Azure DevOps → give it a name → **Add data source**. Only the reference is saved in Git, never a PAT or rows. **Remove Azure query…** removes one that no block uses.

Every column of the query is a field: people by display name (never an email), **Tags** as Multi-select, dates for the period. Each viewer reads a saved query with **their own PAT** when the dashboard opens; **⋯ → ↻ Refresh Azure queries** reads it again. Without a PAT for the server (My settings → Servers and PATs), without access to the query, or without Release Details for a stream's query, the block says why. A query of more than 5,000 rows or 30 columns is **Capped** — the block, its ⓘ and its exports say so.

## Sharing: PDF and interactive HTML

### Export PDF

1. Open **⋯** of the Insights heading (or the page ⋯ of a dashboard) and choose **Export PDF…**.
2. Choose the charts (all or some, KPI cards too), whether your filters apply, A4 or Letter, portrait or landscape, and whether the footer shows the date and time.
3. Press **Export PDF**. The desktop app saves the file where you choose; a browser opens its print dialog — choose **Save as PDF**.

![Export PDF](user-guide/images/export-pdf.png)

### Publish interactive HTML

**Publish interactive HTML…** (page ⋯ of a table page or a dashboard; the Tool Owner and the page's co-owners) writes **one self-contained `.html` file** that works like a small dashboard for colleagues without the app — from a folder, a share or an email attachment, in any current browser, offline.

1. Set the Insights filter row (or the dashboard's period and filters). **Only the rows that pass your filters are published**; hidden rows never are.
2. Open the page **⋯** and choose **Publish interactive HTML…**.
3. Read the warning — "This file contains the n rows of <page> that pass your filters. Anyone who receives it can read them." — and press **Publish now**.
4. Choose where the file goes (the first time). Each later publish overwrites it.

![The Publish interactive HTML pop-up](user-guide/images/publish-html.png)

<video controls muted preload="none" src="user-guide/media/clip-publish.webm" poster="user-guide/media/clip-publish.png" title="Publish CoNQ as interactive HTML and open the file"></video>

*Clip: the Category filter narrowed to Scrap and Rework, Publish now, and the published file opened on its own — its header names the filters and the rows, a bar lists its rows, the Rows tab shows the table.*

- The file shows who published it and when, the filters and "n of m rows", the KPI cards and charts as in the app (tooltips, Table view, the rows behind a bar), its own filter row, a **Rows** tab and a Light / Dark switch.
- **Schedule**: Off, Daily or Weekly at a time, saved for this page on your computer only, with your filters at that moment. It runs while the app is open; a missed run runs at the next start.
- The file needs **JavaScript** turned on. It makes no request to the network and holds no token or Git address.
- In a browser, Chrome and Edge remember the file; Firefox and Safari download it instead. Never from Sample.
- **Time Writing hours** on a dashboard are published **only as totals by stream, Feature and month, without names**: a block by Stream, Feature or Month (Sum of Planned or Booked hours) is published with its totals; a block by **Team member, Region or Role** (or filtered by them, or an Average), or whose title names a person, is left out — and so is every hours block when you ticked a team member, region or role in the filter row. The pop-up and the file's header say what was left out and that the hours are totals without names.
  - **Small groups are hidden**: a figure whose hours come from **fewer than 3 people** shows **"fewer than 3 people"** instead of the hours — the hours are not in the file — and so does every total that includes it (a row, column or grand total, a sub-total, a KPI tile, a share), so nobody can work it out by subtraction. Charts leave such a figure out (no bar or point, not 0); a pie names the slices it leaves out. Two spellings of one person (a name and the work e-mail) count once. Files published with the same fields hide the same figures; two files with different groupings (e.g. by Stream, and by Stream and Feature) can still be compared, so publish the finer one only when that is fine.
  - **No sample hours**: while the synthetic sample is loaded, no block over the hours is published; the pop-up and the file say "Sample data is shown for the Time Writing hours: load your Azure DevOps data to publish them."
  - **You decide** (OND-144): the rules above are the **defaults**. The pop-up's **Time Writing hours** box offers:
    - **Totals only, without names** (default) or **By team member, with names**. The second is never pre-selected; the pop-up warns that anyone who receives the file can read each person's hours — also people who may not see Team overview — and the file shows the banner **Named team members' hours.** Every block over the hours is then published, names included. Choose it only when everyone who will get the file may see those hours.
    - **Hide figures from fewer than 3 people** (ticked by default; not available with names). Unticked, small groups keep their hours and the file's header says so.
    - **Publish the sample hours, marked as sample data** (only while the sample is loaded; unticked by default): the file shows the banner **Sample data.**
    - Your choices are remembered **for this dashboard on this computer**. **Save schedule** keeps them with the schedule; a schedule saved without them uses the safe defaults. The file's header states the choices used in one line, e.g. "Time Writing hours: totals only, without names; figures from fewer than 3 people hidden; sample hours refused."

#### Publish a report page

**Team Capacity**, **Team overview**, the **KPI tracker**, each stream's **Release page**, **Snapshots** and **Backlog Health** have **Publish interactive HTML…** in their page actions. You need the right *Publish report pages as interactive HTML* (Tool Owner, Admin, Product Owner and Scrum Master to start with) and the page itself.

1. Set the page's filters. The file holds the KPI tiles and the tables as you see them, with their Total rows; charts are not redrawn.
2. Choose **Publish interactive HTML…**.
3. On Team overview, every tab is published into one file: under **Tabs**, untick a tab to leave it out. The tab you have open is published as you see it.
4. On a page with figures per team member, choose under **People’s figures**: **Totals only** (the default: only a table's Total row) or **By team member, with names**. **Hide figures from fewer than 3 people** is ticked by default.
5. Press **Publish now** and choose where the file goes.

A report page is published now only: it has no schedule. The pop-up shows the essentials; the full notes are in the file's header.

## Admin

The **Admin** group holds the shared setup in nine pages, in this order: **Overview**, **Streams**, **Feature setup**, **PO & Team mapping**, **PI Review setup**, **People & access**, **Capacity & time**, **Pages & reports** and **Data & history**. You see a page when your roles hold a right for at least one of its sections, and only those sections; each section has a chip saying whom a change affects: *Only you · This computer*, *Everyone · Shared in Git*, *Everyone · Tool Owner only* and so on. Admin opens on the Overview.

**Where the former pages went.** Stream options is part of **Streams** (Epics to match is a column of the Stream mapping; your own bulk creation Epics are in **My settings → My bulk creation Epics**); Epic & Feature setup is **Feature setup**; PI Review Setup — formerly Feature & PI setup → PI Review form — and the Groups of PO & Team mapping are **PI Review setup**, one tab each: **Dates and reminders** (formerly Review start), **Review form**, **Meeting presentation**, **Teams** (named Groups until 16 Dec 2026) and **PowerPoint template**; People & roles is **People & access** (its Capacity roles are under **Capacity & time → Capacity**); Reports and Pages & menu are **Pages & reports** (with **Table & chart defaults**, formerly in Look & feel); Data & sharing and History are **Data & history**. Search settings finds a setting by its former name too, and a page or section you had open before opens in its new place. *SET-26…SET-29*

**Closing a pop-up with changes.** When you have typed, ticked or chosen something in a pop-up or a drawer, × and Escape (and a click beside a drawer) ask **Discard your changes?** first: **Keep editing** takes you back with everything as you left it, **Discard changes** closes it without saving. Nothing changed, or **Cancel**: it closes at once. A search box or a table's filters inside a pop-up are not changes.

**When the app has moved.** If the app has a new address, a yellow line at the top says **This app has moved to …** — open the link and use the new address from now on. In the desktop app you may be asked once **"Take this app's updates from github.com/…?"**: accept only if your team told you the app has moved. (Tool Owner: set the new address in Admin → Pages & reports → **App address**; the form starts with today's values.)
**Who changes a page.** If you add an On-Demand page you are its owner; name co-owners and choose **who contributes** — everyone who sees the page (the default), only the people you name, or only the owners. Contributors add rows and change the rows they added; a row someone else added shows its Edit button greyed with who added it. Owners change every row, the columns, the insights and the tabs, and set these rights in the page's ⋯ → **Page rights…**. Set your work e-mail in My settings, so that the rows you add are known as yours.

**Settings on the page.** Where a number on a page depends on a shared setting, a small orange **⚙** sits right after its name — *Change <setting>* — when your role may change that setting. It opens **only that one setting** in a pop-up: on Time Writing the **Capacity** tile opens the Standard deductions (Travel, Breaks, Meetings) and the **last day** tile the Month locks and the **Leave and holidays** block the Holidays and common activities; on Team Capacity the tiles Full capacity, PTO, Holidays and Standard deductions open Funded hours per day, Hour classification, Holidays and common activities and Standard deductions, and the Actual work tile the Utilization bands; each Team overview insight opens its own thresholds; a stream's panel on Pulse Check and the counts of a Release Details page open that stream's Release counts for the month shown. It is the same editor as in Admin, saved the same way (Save, then Save to Git; the same rights) — a value that cannot be saved, such as an empty field, is refused with the reason and nothing is changed —, and the pop-up says where else the setting is used and has **Open in Admin →**. Escape, × or Close (Cancel in a form) closes it.

The pages with settings also have a **⚙** at the top right, named *Settings for <page>*. It **lists the settings used on that page** with their current values; choose one to change it in the same pop-up, and **← All settings for <page>** to go back to the list.

| Page | Settings in its ⚙ |
|---|---|
| Time Writing | Standard deductions, Funded hours per day, Team Holidays and Training Epic, Calculation profiles, Hour classification, Holidays and common activities, Month locks, Setup per Epic, User Story templates (the shared ones; My templates stay in Admin) |
| My Tasks [Board] | Team Holidays and Training Epic, Setup per Epic, User Story templates |
| My dashboard | Standard deductions, Funded hours per day, Utilization bands, Calculation profiles, Hour classification, Holidays and common activities, Team Holidays and Training Epic |
| Team overview | Utilization bands, Standard deductions, Funded hours per day, Calculation profiles, Capacity roles, Hour classification, Holidays and common activities, the thresholds of each of the eight insights, Release counts |
| Team Capacity | Standard deductions, Funded hours per day, Holidays and common activities, Hour classification, Capacity roles, Team Holidays and Training Epic, Utilization bands |
| Pulse Check | Release counts, Monthly pack setup, Calculation profiles, NPRA maximum |
| A Release Details page (Digital Platform, Clinical Platform, Interoperability, Content / Model Releases, …) | That stream's row of Stream mapping, its Release counts (Clinical Platform, Digital Platform, Interoperability) and its Release Classification — Setup per Epic of the stream's bulk creation Epic (Digital Platform, Interoperability, Content), where the Release Classification field and its rules are under Fields & title |

You see only the settings you may change; a Team Member sees no ⚙. In View as the ⚙ follows the viewed person's or role's rights, the pop-up says that nothing is saved and every editor in it is read only. The ⚙ next to a tile or title is not printed and is not part of an export or the Monthly pack. Design defaults and your personal settings are not listed: they stay in Admin, Look & feel and My settings. *SET-46…SET-54*

### Overview and Search settings

**Admin → Overview** lists what is left to set up (with a link to each setting), the shared changes not yet saved to Git (with **Save to Git**) and, for those allowed *Shared setup in Git*, the latest changes. **Search settings** (**Ctrl K**) finds any setting by name.

![Admin → Overview](user-guide/images/admin-overview.png)

### Pages & reports

**Admin → Pages & reports → Menu groups & pages** (Tool Owner) lists every menu group and every added page.

![Admin → Pages & reports → Menu groups & pages](user-guide/images/pages-menu.png)

- **＋ Add page…** — tick the **Page type**: **Table (Build your own)**, **Table (Query)**, **Insights** or **Dashboard**. Only Dashboard alone, one table source alone, or one table source with Insights can be ticked; a tick box that does not fit is greyed out with the reason. With Table (Query), choose the query (see [Table (Query) pages](#table-query-pages)); with Table (Build your own), you can **Start from a file (optional)** (see [Start a table from a file](#start-a-table-from-a-file)). Then give a name, an optional description, an icon, the **menu group** (or **＋ New group…**) and optional **co-owners**. The page is created in Git at once and opens.
- **Menu groups** — the built-in groups keep their place; set whether a group **accepts added pages** and its **co-owners**. Your own groups can be renamed, reordered and removed once empty.
- **Pages** — **Edit**, **↑ ↓**, **Hide** / **Show** (a hidden page leaves everyone's menu; dashboards keep reading it) and **Delete** (Tool Owner; it asks first). The **Storage** column shows one file or row files, with **Convert…**.
- **Co-owners** are picked from a searchable list of the people the app knows. A group co-owner looks after the group's pages; a page co-owner sets up that page and edits its rows.
- Page names are unique across the whole menu.

![＋ Add page…](user-guide/images/add-page.png)

### Broadcasts

A broadcast is a notice for the whole team, or some roles, at the top of every page for a set number of days [BRD-01…BRD-21]. You need the right **Broadcasts: add, end and remove notices shown to the team** (Admin and Tool Owner by default).

**Add a broadcast**

1. Open **Admin → Pages & reports → Broadcasts** and choose **＋ Add broadcast…**.
2. Type the **Message** (plain text, up to 300 characters) and choose **Info** or **Warning**.
3. Set the **Start date** (today) and the **Number of days** (7; 1 to 30), and the **Audience** (empty: everyone).
4. To add a button, choose **＋ Add link** (up to 3): **A page of the app** and the page, or **A web link** (https://).
5. To make it a task for a few people, open **Assign to people** and tick them.
6. Choose **Add broadcast**. It is saved to Git.

**End or remove a broadcast**

In the list, **End now** stops it today and **Remove** deletes it; both ask first. The **Done** column shows who marked a task done.

### People & access

**Admin → People & access → People** lists the people from Azure DevOps: the Time Writing team and everyone assigned to work. To add someone, add them to the team in Azure DevOps and refresh.

![People](user-guide/images/people.png)

- Filter by **Region**, **Role**, **Access role** and **Status**, search, sort and export.
- **Click a person** to open their drawer: email and status, **Access**, **Profile** and **Employment**. **Edit** turns them into fields — app access roles, region, role, People manager, reports to, Time tracking started and Left on — and **Save** saves what changed. **‹ ›** go through the list.
- **Mark as left…**, **Not part of the team** and **Restore** are at the bottom of the drawer.
- **Every save goes to Git at once**: the profile, the app access roles and their change log entries in one commit; there is no separate **Save to Git** for People. The result is in **Background jobs**; if a save fails, the drawer keeps your edit with the reason and **Retry**. Without Git storage that can save, with the sample, in View as or before the roles are loaded, the buttons are greyed out with the reason. If the planning data in Git is still one file (from an older version), choose **Move to one file per part** above the list once.
- **History** (at the end of the drawer, for people with *Edit people* or *Edit roles and members*): every saved change of this person, newest first — *Changed · 13 Dec 2026, 10:15 · ben.example@example.com*, then one line per field, e.g. *Region: ~~India~~ → Netherlands* or *Added to Scrum Master*. Entries filled from the Git history carry the note *from Git history*.

![A person's drawer](user-guide/images/person-drawer.png)

To change several people at once (**bulk edit**):

1. Tick the people (or the heading box for everyone shown).
2. In the bar that appears, choose **Set region…**, **Set role…** or **Set access role…**.
3. Choose the value and press **Save**. It is saved to Git for everyone selected in one commit; **Clear selection** ends it.

![Two people selected for a bulk edit](user-guide/images/people-bulk.png)

<video controls muted preload="none" src="user-guide/media/clip-people.webm" poster="user-guide/media/clip-people.png" title="Open a person, then set the region of two people at once"></video>

*Clip: Diya Sharma's drawer, the next person with ›, then Chen Wei and Diya Sharma ticked and their region set to Netherlands with Set region….*

The reporting lines (the **Team tree**) are in **Admin → PO & Team mapping → Team members**. **Capacity roles** (Capacity & time → Capacity) sets which team roles count for capacity.

![The Team tree](user-guide/images/team-tree.png)

### Role rights

**People & access → Role rights** is a matrix: every menu area and action is a row, and each role's cell is **Allow**, **Deny** or **Not set**.

![Role rights](user-guide/images/role-rights.png)

- **Members** lists who has each role (choose people by name).
- A person with several roles gets the most any of them allows: **the highest access applies**. A **Deny** applies only when no other role of the person allows the right. *Not set* means not allowed unless another role allows it.
- **Check access** picks a person and a permission and says whether it is allowed and why.
- **Access for emails not in Azure DevOps** lists the app access of emails that nobody in Azure DevOps has. **Give access by email…** adds an email with its roles; **Remove…** on a row takes that access away after a confirmation. Both are saved to Git at once.
- The roles are kept in Git as `access.json`, so changing them needs a GitHub token that can write. You cannot remove *Manage access* from yourself.

### Change log

**People & access → Change log** (for people with *Edit people* or *Edit roles and members*) lists the changes that are not about one person's profile: role rights, the default role, who was added to or removed from an app access role, who became or stopped being Tool Owner or an access manager, **Default Time tracking started** and the **Capacity roles** — with **When**, **Who**, **What** and **Change** (old → new), newest first. Filter by **What**, **Role** and **Who**; **Reset filters** clears them; **Export** gives Excel or CSV (a value that would run as a formula is kept as text).

![The Change log](user-guide/images/change-log.png)

- The log is kept in the Git data repository, one file per year (`people-access-log/2026.json`, then `2026-2.json` when a file is full), and nothing is deleted.
- The **ⓘ** says what the log proves: the changes saved by this app; *who* is the work email set on the saver's computer (not checked); anyone who can write to the data repository can edit the files outside the app (its Git history shows that); and anyone who can read the repository can read them.
- **Fill the log from Git history…** (Tool Owner): fills the log once with the changes made before, read from the Git history of `access.json` and the people files. A pop-up says how many commits it reads and about how many GitHub requests on your token; **Fill the log** runs it in **Background jobs** (with **Stop**). A long history is read 1,500 versions per run — run it again later for the rest. Running it again adds nothing twice.

### Streams and custom streams

**Admin → Streams** (Tool Owner) maps each stream to its server, project and query: **Time Writing** (QMS-0025) and the release streams Digital Platform, Clinical Platform, Interoperability, Content / Model Releases (with its Windchill folder filter), Tool Validations, Service Platform (key S&S IT) and ECP. **Set up** adds a stream from the team's defaults. The mapping is shared through Git and applied for everyone at their next start; your PAT is never part of it.

![Admin → Streams (here read only, with server names replaced by made-up ones)](user-guide/images/streams.png)

**＋ Add stream…** adds a **custom stream** with its own Release page. **Stream mapping** shows each stream's **Epics to match** (Features are matched in them; **Choose…** on the row), **Bulk creation** the shared bulk creation Epics (the Epic each of Digital Platform, Interoperability and Content / Model Releases creates its Features under — none built in, so map each one the team uses; **Save to Git** commits it straight to Git, and Admin → Overview shows a stream without one under Attention; your own choice is in **My settings → My bulk creation Epics**) and **Release counts** the release counts.

Your own read-only views are in **My settings → My views**: they appear under **Other views** in your menu only, and never change a stream.

**Every connection of a stream, and its role.** A connection belongs to a stream because its **view name or name starts with the stream's name** ("CP [Completed Releases]", "Tool Validations Signed documents"). Stream mapping lists every connection of a stream, each with its role: for **CP** the **Release tree** (the query the stream reads), **Names** (the connection the release names come from) and **Other — not used by the stream**; for **Tool Validations** the **Tool List**, the **Validation Documents** and **Not used**; for the other streams the **Stream query** and **Other**. These connections are shared with everyone, so they are not listed under Other views.

**Renaming a connection (Tool Owner).** If a new name would take the connection out of its stream, move it to another stream or change a role, **Save and refresh data** first shows what will happen: the stream and role now and after the save, and what the stream reads afterwards. **Cancel** keeps what you typed and saves nothing. To keep a connection in its stream, let its name start with the stream's name.

**Removing a stream's connection (Tool Owner).** Use **Remove for everyone…** or **Delete for everyone…** on its row in Stream mapping. The confirmation names what the stream reads afterwards; **Removed connections** can restore it.

**Digital Platform milestone Sprints** (roles with *Stream options*). **Admin → Streams → Bulk creation** has the panel **Digital Platform milestone Sprints**, below Digital Platform bulk creation dates. It shows **Automatic updates** (On, or "Off — preview only, nothing is written"), **Only milestones done on or after** and what is due now ("7 User Stories to move and close, 3 IQOQ to move, 4 skipped"), and for this computer the **Last run** and the **Next run** (DMS-22, DMS-23).

1. Choose **Show the list** to see every release, milestone and User Story with what is due or why it is skipped. Tick **Wrap text** in the table's Columns panel to read long lines in full. The list needs the Digital Platform data and the Time Writing data loaded on this computer.
2. Choose **Edit automatic updates…**.
3. Set **Automatic updates** to **On — move and close by itself**. Optionally enter a day under **Only milestones done on or after**: a milestone done before that day is left alone ("done before 1 Dec 2026 — not handled").
4. Read the warning: it gives the totals of what will be written from now on, for every release, when an allowed person opens the app.
5. Choose **Switch on and save to Git**. The setting is saved to Git at once and applies to everyone from their next start; the change is in the audit trail.

To stop it, set **Automatic updates** to **Off** and choose **Save to Git**: nothing is written from the next run of every person's app. What was already moved or closed is not undone. Without a Git token that can write, the button is greyed out with the reason.

*DMS-13…DMS-16*

**Delete one of your own views from its page.** Open it under **Other views** in the menu, choose **⋯** → **Delete this view…** (the last item, in red) and read the pop-up: it names the view and says what is deleted — the view and the data fetched for it on this computer — and that the shared setup, other people's views, your PAT and Azure DevOps are not touched. **Delete view** deletes it (the same as **Delete…** in My settings → My views); the app opens **Home** with "Your view “…” was deleted …". It cannot be undone: add the view again in My views. While viewing as someone else the item is greyed out.

*SET-19*

**Delete a Windchill export from its page.** An export listed under **Other views** in the menu has **⋯** → **Delete this export…** (the last item, in red) if your role may import Windchill exports. The pop-up names the export and lists its files in Git; **Delete export** deletes them in one commit — GitHub keeps their history — and the export here, then **Home** opens with "The Windchill export “…” was deleted …". Greyed out, with the reason, while viewing as someone else, with the sample data, without Git storage or with a read-only Git token. Other browsers that already have the export keep their copy until it is deleted there. To get it back, import the export file again.

*CON-118*

### Capacity & time

**Admin → Capacity & time** holds how capacity is worked out:

- **Capacity** — Capacity and absence (who counts in the month's capacity, and why not), one row per shared setting, and the **Capacity roles** (which team roles count).
- **Calculation profiles** — what counts as utilized and what comes off the capacity, as a sentence you change by ticking terms.
- **Hour classification** — the **Bucket rules** (the words and tags that make an hour Absence, Training or Other NPRA) and the **Holidays and common activities**.
- **Thresholds** (the Insight thresholds) and **Month locks** (formerly Period control: the last day to update each month, and locking a month early).

**Change one capacity setting.** Each setting on **Capacity** has its own **Edit…**: **Standard deductions** (Travel, Breaks and Meetings per person per month), **Funded hours per day**, **Team Holidays and Training Epic**, **Utilization bands** and **NPRA maximum**.

1. Choose **Edit…** on the setting's row.
2. Change the values and save. A value that cannot be saved, such as an empty field, is refused with the reason.
3. Save to Git. The save writes only that setting, with one entry in Changes.

The same editor opens from the ⚙ next to a tile on the pages. **Utilization bands** holds **Overloaded above (%)**, **Has capacity below (%)**, **Planning not completed below (% of available)** and **Actuals not completed below (% of plan)**; the last two (50 by default) drive Team Capacity's Plan status and Actual status.

**Calculation profiles.** The built-in profiles are **v1 — Old Calculation**, **v2 — Current** and **v3 — Current with standard deductions**. v3 is the default: the standard deductions come off every capacity figure (Time Writing's Capacity tile, the dashboards, Team Capacity, the Monthly pack and the PI Review Meeting), pro-rated for a person employed part of the month. For example, 184 h − 40 h holidays − 10 h deductions = 134 h. An Admin makes another profile the default with **Make default**.

The **Historical hours** (hours from before Time Writing, from Excel) are in **Admin → Data & history**.

![Admin → Capacity & time](user-guide/images/capacity-time.png)

### Data & history

**Git storage** (connect, change or disconnect; **Load latest**; and **Load everything from Git** below it) is in **My settings → Servers and PATs**, under the Azure DevOps servers and PATs — both are set on this computer only. **Admin → Data & history** has **Other views** (each read-only view's work items *By type* in its row), **Connections in Git** (formerly Shared setup in Git), **Historical hours**, **Changes** (formerly History) and **Demo data** (Load synthetic sample dataset, and Reset synthetic MVP data for those allowed *Shared setup in Git*).

**Starter views for your role.** Your admin can set up views that everyone with your access role starts with. At your next start they are copied into **My settings → My views**, marked *Starter view for your role*, and listed under **Other views** in the menu; Background jobs names them once. They are yours: delete one with **Delete…** and it does not come back; add your own with **Add my view** as before. A change your admin makes later does not change your copy. You need your work email set (My settings → Your work email); the panel says so otherwise.

**Starter views per role (admins).** In **Admin → Data & history → Other views → Starter views per role** choose **＋ Add starter view**, enter a name, choose a server, enter the project and a WIQL query, tick the access roles and choose **Save to Git**. **Edit** changes it for people who get it for the first time; **Remove…** stops it reaching anyone new (copies already made stay). *SET-21…SET-25*

**Your Other views.** The views listed under **Other views** are **yours**: custom queries, backlog views and background sources you added. They are saved in Git in a file of your own (`other-views/<your work email>.json`) and **nobody else sees them**; the Stream mapping (Admin → Streams) is the part shared with everyone. Adding, editing, cloning or removing one here saves your file right away, and your other computers follow it at their next start. **Remove** on a row opens a pop-up: the view goes here, from your file in Git and from your other computers; its saved data in Git is kept.

**Unassigned Other views (admins).** The Other views of the older shared setup belong to nobody yet. The first start of this version with a Git token that can save moves them to **Unassigned Other views**, shown below the Other views panel to admins only (*Shared setup in Git*). To give one to the person who uses it:

1. Type their work email in **Assign to** (the people of the access roles are offered).
2. Choose **Assign…**, check the pop-up (it names the person's file) and confirm with **Assign**.

From their next start only that person sees the view under **Other views**.

**When the Stream mapping changed: Load latest Release Details.** When the shared Stream mapping in Git has changed since this computer last loaded it, a pop-up asks you to **Load latest Release Details**. It loads only the Stream mapping (the streams, their queries, the custom streams and your own Other views); the Release Details pages then fetch their data as usual. It cannot be closed with × or Escape: choose **Load latest Release Details**. It cannot be skipped. If something cannot be loaded, the pop-up names what failed (for example *Connection setup: GitHub could not read azure-views-reset.json (HTTP 500)*) and shows your **Git storage connection** right there — owner, repository, branch, data file and GitHub token, as in **Git storage** under My settings → Servers and PATs. Correct it if needed and choose **Update & load** (the token stays in this browser or desktop app), then **Retry**. If GitHub itself is not answering (a server error or no network), the pop-up says so and also offers **Continue without loading**: you work with what this computer loaded last, and the pop-up comes back at the next start. A wrong token or repository has no skip: correct it and Retry. It never shows while viewing as someone else, with the synthetic sample, without Git storage or after your own save.

**The load runs in the background.** When you press **Load latest Release Details** (or **Retry**) the pop-up closes at once and the load runs as a background job: the top bar shows **1 running**, and **Background jobs** lists **Load latest Release Details** with the part being loaded. You can go on working. When it ends the job says **Done** with what was loaded; if a part failed it says **Needs a look**, names the part, and the pop-up comes back with the Git storage setup and **Retry**. Only one load runs at a time: while it runs, **Load everything from Git** under **My settings → Servers and PATs → Git storage** shows *Loading in the background…*. That button loads everything shared in Git (planning data, connections, on-prem view data, Windchill exports, roles, Feature setup) as its own background job and shows the result in the panel. *GIT-33…GIT-38*

*CON-119…CON-124, GIT-29…GIT-32, SET-20*

**Remove a view for everyone (Tool Owner).** **Remove** on a row of **Other views** removes one of your own views (above). To take a view away from every computer that still has it, and delete its data:

1. Open **Admin → Data & history → Other views** and choose **⋯** on the view's row.
2. Choose **Remove for everyone…** to drop it from the shared setup, or **Delete for everyone…** to also delete its saved data in Git (the pop-up lists the files, e.g. `azure-data/<view>.json`).
3. Read the pop-up — it affects everyone who uses the shared setup in Git; the app cannot tell how many people that is — and confirm.

A backup of the view (never a PAT) is saved to Git first. At their next start every browser and desktop app removes the view with its saved data and shows once: "The Tool Owner removed 1 shared view: …". Each person's own views (**My views**) and PATs stay. To bring it back for everyone, use **Admin → Streams → Removed connections** → **Look in Git history** → **Restore** (removed views are listed first, with who removed them). Without the Tool Owner role, while viewing as someone else, without Git storage, with a read-only Git token or with the sample data, the two items are greyed out and the line above the table says why. An app version from before this change keeps the view until it is updated.

A shared view's own page (under **Other views** in the menu) has no delete item, also for the Tool Owner: remove it for everyone here.

*CON-116*

*CON-109…CON-112*

**Delete qe-mapping.json from Git (Tool Owner, once).** QE Mapping was removed from the app, but its file `qe-mapping.json` stays in the Git data repository until someone with **Shared setup in Git** deletes it. While it is there, **Admin → Data & history → Connections in Git** shows **Data no longer used**: "qe-mapping.json is no longer used by the app — Delete it from Git".

Before you delete it, set the **QE page** of each bulk Epic (see Create Features); the pop-up names any bulk Epic still on the old QE Mapping columns.

1. Choose **Download a copy** — the file as it is in Git is saved as `qe-mapping-copy-<date>.json`. Keep it with the team's records.
2. Choose **Delete it from Git…** (greyed out until you have a copy; also in View as, with the synthetic sample, with a read-only Git token and for anyone who is not the Tool Owner — the line next to it says why).
3. Read the pop-up and choose **Delete from Git**. One commit deletes only that file; its history stays in GitHub. If someone changed the file after your copy, nothing is deleted: download a copy again.

The notice is then gone. Someone still on an older app version that shows QE Mapping keeps its QE prefill until the file is deleted, then finds no file and is offered an empty mapping.

*GIT-28, NAV-54, EPS-09*

### Look & feel

**Look & feel** (profile menu) has a tab each for **Page layout** (margins and border), **Theme and zoom** and **Start view and menu** — all yours, on this computer. The shared table, chart and pop-up design is in **Admin → Pages & reports → Design defaults**: each section (**Tables**, **Charts**, **Pop-ups**) shows its current values; **Edit…** opens them in a pop-up, **Save** shares them with everyone (after Save to Git), and **Reset to the built-in defaults…** asks first. Pop-ups sets how wide pop-ups open on a wide screen — Pop-up (forms, 620 px built in), Wide pop-up (680 px) and Large editor (1180 px). What you change for yourself on a table still wins. **Alternating row colours** (Tables → Edit…) tints every second row of every table. **How it looks**, under the sections, shows a sample table, a sample chart and the pop-up widths to scale with the saved values; in each **Edit…** pop-up the same sample changes as you choose, so you see the result before **Save** (nothing changes for anyone until then).

![Look & feel](user-guide/images/look-and-feel.png)

### Changes

**Admin → Data & history → Changes** lists the changes to the shared setup; filter by area and text.

![Admin → Data & history → Changes](user-guide/images/history.png)

### Save view for everyone (tables)

Tool Owners and Admins set how tables and page filters look the first time for everyone with **Save view for everyone** in a table's **Columns** panel or beside a page's filters. See [Save view for everyone](#save-view-for-everyone).

## Troubleshooting and FAQ

**"Could not fetch from Azure DevOps" or a 401 / 403 error.** Your PAT is missing, wrong, expired or lacks a scope. Get started opens by itself with the reason: paste a new PAT for that server in **My settings → Servers and PATs** and press **Fetch now**. The Time Writing PAT needs Work Items (Read & Write) and Project and Team (Read).

**Every button is greyed out and a notice says the app is read only.** The roles have not been loaded. Connect Git storage (**My settings → Servers and PATs**) with your GitHub token. If the repository has no roles yet, **Set up roles**.

**A button is greyed out.** Read the line next to it: it names the missing right, the missing Git storage, a read-only token or the sample data. Ask an Admin to change your role if needed.

**I cannot save to Git.** Your GitHub token is read only or expired, or the sample is loaded. Use a fine-grained token with **Contents: Read and write** for the team's repository.

**My changes are not written to Azure DevOps.** The synthetic sample is loaded (the banner says so): refresh from Azure first. On-premises servers are always read only.

**A row says "Being edited by …".** Someone else has its lock. Wait until they save or cancel, or until the lock times out (15 minutes without activity by default). A Tool Owner or page co-owner can **Release lock**.

**My edit closed and my changes seem gone.** After a lock timeout your text is kept as a draft in this browser for one day: press **Edit** on the same row and **Restore your draft**.

**"Newer data in Git".** A colleague saved data this page uses. Press **Load the newer data**.

**A published HTML file shows a blank page.** The file needs JavaScript: open it in a current browser with JavaScript turned on (some email previews and locked-down viewers block it). Save it to a folder and open it from there.

**The PDF has no page numbers.** Firefox and Safari cannot number pages when printing; use Chrome, Edge or the desktop app.

**Windows warns about the installer.** The installer is not code-signed: choose **More info → Run anyway**. On macOS, right-click the app and choose **Open** the first time.

#### Updates of the desktop app

The desktop app checks for a newer build when it starts and every four hours. When one is published, **Update available** appears at the bottom right: **Update now** opens the update dialog, **Later** hides it until the next build. **↻ Check for updates** in the footer checks at once. **Download and install** fetches only the installer for your computer from the team's fixed release and checks its size and SHA-256 checksum before installing; a mismatch deletes the file and installs nothing. Your data and PATs are kept.

**Force Update** (footer) reloads the newest version of the app's page. It never clears your data, tokens or settings; unfinished work is checked first.

**Where is my data kept?** In this browser or desktop app (the footer's **Force Update** window says where), plus what the team shares in the Git repository. Your tokens and work email are never shared.

## About this guide

This guide is `docs/USER-GUIDE.md`, bundled with every build and shown first on **Data & governance → Documentation** (also **User guide** in the profile menu). The **Version history** tab on the same page, right before Release notes, lists every version of the app with its date, kind of change and changes, newest first; filter it by **Kind**, search it or export it. Its pictures are in `docs/user-guide/images/` and its clips in `docs/user-guide/media/`.

### Download a private Tool Validation Package document

Open **Data & governance → Documentation → Tool Validation Package** on the web or Windows desktop. In **Connection settings**, select the private Git storage repository and branch and configure a PAT with **Contents: Read** for that repository. Choose **Load documents**, search by name, category or format, and select **Download** on the matching row. **Refresh documents** reads the current list again. Documents retain their native formats. The package distinguishes blank templates and draft records; approval and execution are separate controlled activities.

![This guide on the Documentation page](user-guide/images/documentation.png)

The screenshots and clips are made by a script from the built app, with synthetic data only:

1. `pnpm build:web`
2. `pnpm docs:shots` — the screenshots (1440 × 900, light theme; a few dark and phone ones).
3. `pnpm docs:videos` — the clips (1280 × 720 WebM). With ffmpeg installed they are trimmed and compressed, and the screenshots reduced to 256 colours.

`node scripts/user-guide-shots.mjs --only home,people` remakes some of them. The script stops if anything other than made-up data — a real server, organisation or repository name, a token or an email outside `example.com` — would be captured.
