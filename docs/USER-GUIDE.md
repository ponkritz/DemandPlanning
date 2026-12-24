# I&D Quality Demand Planning — User guide

This guide shows how to use the app day to day: how to get started, find your way around, write your time, keep the backlog tidy, read the reports, build On-Demand pages and charts, and look after the shared setup. Each chapter is a set of short tasks with the steps to follow.

Every screenshot and clip in this guide was made from **synthetic data** — the app's built-in sample dataset and made-up pages, people and numbers (Ana Costa, Ben Okafor, Chen Wei and so on, all `@example.com`). None of it is real team data. The pictures are regenerated from the app itself, so they match the build you are reading this in; your own screen will show your team's data and may differ in details.

The clips have no sound. Every clip repeats steps that are written out in full next to it, so you never need to watch one to follow a task.

## Contents

1. [Before you start](#before-you-start)
2. [Getting started](#getting-started)
3. [Finding your way around](#finding-your-way-around)
4. [Roles and rights](#roles-and-rights)
5. [Concepts](#concepts)
6. [Daily work](#daily-work)
7. [Reports](#reports)
8. [Release Details](#release-details)
9. [My Playground](#my-playground)
10. [On-Demand pages](#on-demand-pages)
11. [Insights: charts, KPI cards and narratives](#insights-charts-kpi-cards-and-narratives)
12. [On-Demand Dashboards](#on-demand-dashboards)
13. [Sharing: PDF and interactive HTML](#sharing-pdf-and-interactive-html)
14. [Admin](#admin)
15. [Troubleshooting and FAQ](#troubleshooting-and-faq)
16. [About this guide](#about-this-guide)

## Before you start

### What the app is for

I&D Quality Demand Planning brings the team's demand, capacity and releases into one place. It reads the Time Writing backlog (QMS-0025) and the release streams from Azure DevOps, adds the team's own tables (On-Demand pages such as CoNQ), and keeps what the team shares — the setup, roles, pages and charts — in a private Git repository. It runs in a browser and as a desktop app for Windows and macOS.

### Three things to know

- **Your tokens stay with you.** Your Azure DevOps PAT and your GitHub token are kept only in your browser or desktop app. They are never saved to Git or to a backup, and nobody else gets them.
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

The first time the app opens, before anything is set up, a short **guided tour** starts by itself, before Get started. It has the fifteen steps of the [Quick start](QUICK-START.md). Each step points at the button or field it names.

1. Each step opens its page and outlines the button or field it explains, with a small pop-up next to it. The tour only points: nothing is clicked or saved.
2. Press **Next** (**Finish** on the last step) or **Back**. **Skip tour** or **Escape** ends it at once.
3. When it ends you are back on the page you started from, and Get started opens if setup steps are open.

- A step your role or data does not show is explained in the middle of the screen.
- The tour changes nothing: it only remembers, in this browser or desktop app, that it has been shown.
- **Take the tour** in your profile (your initial at the top right) shows it again at any time.

### The Get started pop-up

A new user sees **Get started**, a short list of what to set up, in order. Each step shows whether it is done, and you can fill in what it needs right there.

![The Get started pop-up with its steps](user-guide/images/get-started.png)

1. **Git storage.** Paste your GitHub token and press **Connect**. This brings in the team's connections, Feature setup, holidays and roles.
2. **Azure DevOps · Time Writing.** Paste your token and press **Save PAT**. The app reads your work email from it in the same step. If it finds no work item of yours, press **Try again** once one is assigned to you. Git storage not connected yet? Type your organization (the name after dev.azure.com/) as well; the token is used as soon as the connection arrives.
3. **The other servers** (*Optional*): one token each, for the pages that read them.
4. **Fetch data** with **Fetch now**.

Your team sets the names, the order and the help text of the connections. **Create a token** opens the page where the token is made; **ⓘ Info** explains each step.

The pop-up opens by itself while a required step is open, until you tick *Don't show again automatically*. The **Setup** button in the top bar opens it again at any time.

### Name the connections and explain how to get access

One table lists every place that needs a token: the Git storage (GIT) and each Azure DevOps server (ADO). Get started shows the same rows in the same order.

1. Open **My settings → Connections**.
2. Press **Edit…** on a row: give it the name your team uses, the token page and short instructions. They become the help text in Get started.
3. **＋ Add connection…** adds a server; **↑** and **↓** set the order.
4. Press **Save to Git**: everyone gets the list at their next start.

Never write a token in the list: each person enters their own.

### Connect Azure DevOps: one PAT per server

Your Azure DevOps personal access token (PAT) is entered once per **server** and used by every connection on that server.

1. Click your initial at the top right and choose **My settings**.
2. Open **Connections**.
3. Paste the token of each server you use in **Your token**, and save. **＋ Add connection…** adds another server.
4. When a server's address changes, the Tool Owner chooses **Edit…** in its row and enters the new address and its token. Every connection on it follows, for everyone.

![My settings: your work email, servers and PATs, your own views](user-guide/images/my-settings.png)

- The PAT stays on this computer, in this browser or desktop app. It is never saved to Git or to a backup. Each person uses their own.
- The Time Writing PAT needs **Work Items (Read & Write)** to save hours and create work, and **Project and Team (Read)** to read the team.
- The on-premises server is read only: its PAT only needs read access.
- **Edit…** on a server with a stream's connection is for those who may change streams; everyone else gets the new address from Git at the next start and enters their own PAT.
- **Mandatory or Optional** (in Edit…): a mandatory server is a required step of Get started.
- **Get started opens by itself** can be switched off for everyone below the table. A new computer still shows it until its Git storage is connected.
- **⋯** holds Fetch, Move up / down, Remove token and Remove.
- **Table (Query)** pages keep their own server address: change it on the page.
- With a PAT saved, the on-premises streams are fetched when the app opens, in the browser too. Without VPN you see the data saved to Git.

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

Everything in the three tables stays on this computer, in this browser or desktop app: IDs, times and numbers only (the ID of an On-Demand page is made from its name). It is never saved to Git, a backup or a snapshot, and never sent anywhere. The figures belong to this computer and its network: the same connection or page can be slow here and fast on another computer.

An admin changes the three thresholds in **Admin → Capacity & time → Thresholds → Connection speed**.

After you save a single item on My Tasks, Sprint check or Time Writing, the app now updates that item on the page and does not fetch everything again. It still fetches everything when a save creates items, changes other items too, or could not be confirmed.

### Connect Git storage

What the team shares lives in a private GitHub repository: the planning data, the connection setup, roles, On-Demand pages, dashboards and the menu.

1. Open **My settings → Connections**. **Git storage** is the GIT row (or use step 1 of Get started).
2. The form starts with the team's repository and branch. Add your **GitHub token** and connect.

![My settings → Connections (Git storage)](user-guide/images/git-storage.png)

- Use a **fine-grained GitHub token** for that one repository: **Contents: Read-only** if you only read, **Read and write** if you save (for example rows, charts or people).
- With a read-only token the app shows the shared data, but saving buttons are greyed out with the reason.
- **The planning data is one file per part.** Each part has its own file in the folder `setup/`. The first **Save to Git** after the update moves the data there in one commit. Update every computer, because an older app shows the data as it was at the move. After that, a save writes only the files you changed.
- The token stays in your browser, like the PAT.
- **"… was not found, or the token cannot access it."** means your token cannot read the repository, or the branch is wrong. The app keeps everything you had and changes nothing until the token works. Ask for access to the repository.

### Your work email

The app recognises you by **your work email**, as Azure DevOps shows it. It finds your work on My Tasks [Board], drives your Time Writing prompts and your roles, and is assigned to the Features you create.

1. Open **My settings → Your work email** (click your initial at the top right, or your name at the bottom of the menu).
2. The email read from your token is shown. It cannot be typed; **Read again from my token** reads it again.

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

**The Baselines page is gone.** The Baselines page, its release baselines, estimation rules and *Task plan check* were removed. A pin to it is left out. The rules and release scopes stay in Git for older app versions (NAV-65, CON-159).

The app opens on **Home**: one tile per area. Click a tile to open the area, or one of its small buttons to go straight to a page. **+n more** shows the rest; the search box at the top filters tiles and pages as you type. You only see what your roles may open; My Work shows how many open items you have.

![Home with the synthetic sample loaded](user-guide/images/home.png)

The menu on the left groups the pages: **Data Insights**, **My Work** (ending with the QMS-0025 backlog), **Release Details**, **Other views** (your own read-only views and the other Windchill exports, when you have any), **On-Demand**, **Data & governance** (with **Backlog Health** before Documentation) and **Admin**. QMS-0025 and Backlog Health were under **I&D Board** in earlier versions; that heading is gone, and who may open them has not changed.

![The menu](user-guide/images/menu.png)

- **Release Details** is one list: **BRITE**, then every stream — Azure DevOps and Windchill exports alike — from A to Z, then **＋ IEN (Capabilities) export** and **Import Windchill export**.
- **Remove this export…** (⋯ on a Windchill export's page) removes it from your app for good: the read from Git does not add it back. Import it again to bring it back. **Delete this export…** removes it from Git for everyone.
- Click a group heading to fold or unfold it; **Expand all** / **Collapse all** do every group at once. The app remembers your choice.
- **«** in the menu header folds the menu to icons; **»** shows the names again.
- **Customize menu** (profile menu) pins or hides pages in your own menu. The entries of **Release Details** (Digital Platform, Clinical Platform and the other streams, the Windchill exports) have the **Pinned** box only: tick it to see the entry under **Pinned**. A stream that is not set up yet is listed as "not set up" and shows nowhere until it is.
- **A page's button on Home** (NAV-62): tick **Show a button on Home** for a page, and Home shows "＋ {its label}". For a table page it opens the page's **New row** form on Home. For a Dashboard or query page it opens the page.
- **Classic view** (profile menu) opens the app on My dashboard instead of Home; **Tile view** switches back.

On a phone the menu is behind **☰** at the top left; it closes when you choose a page.

![The menu on a phone](user-guide/images/phone-menu.png)

### The top bar

![The top bar: Setup · n/3, ↻ Refresh, the month and your initial outlined](user-guide/images/qs-top-bar.png)

- The **page title** (hover it for what the page is for).
- **Setup · n/3** while Get started has open steps.
- **⟳ n running** while background jobs run (see below).
- The **data status** chip with **↻ Refresh**, which fetches every connection again.
- The **month** for pages that show one month.
- The **theme** button: **Auto → Light → Dark**.
- **Ask the app**: ask how to do something, where to find it or what the app can do (below).
- Your **profile** (your initial): My settings, Look & feel, Classic / Tile view, View as… (Admins), Search pages and settings (**Ctrl K**, **⌘ K** on a Mac), Customize menu, **Take the tour** and **User guide**.

### Ask the app

**Offline help** [HLP-11, HLP-12, HLP-13]

Choose **What can I do here?** for the current page. If you cannot save or see your data, choose the matching question. The panel uses the page and local status indicators. It cannot read your records or calculate totals. Never enter passwords or tokens.

Try “log time”, “my capacity” or a feature name such as “Edit selected rows”. Select a suggested spelling to retry. Enter a requirement ID such as OND-160 for its exact wording. Links appear only for destinations you can open.

**App actions** [HLP-16]

Choose **Ask the app → App actions** and type a page or action in the filter. Expand a page to see its shortcuts, tasks and permitted settings. **What can I do here?** shows the current page. Try “Monthly pack”, “Add block”, “Record a risk” or “Add a row to Resource mapping” if that table is available.

Buttons open the existing page or form. Actions that need a selection appear as text. Open the page and choose the record there. On a custom table, owners and contributors may have different rights. Query pages do not offer row creation. Saving and publishing still use the normal page checks.

**Admin shortcuts** [HLP-15]

Choose **Admin settings** in Ask the app. Expand an area and choose a section or editor. You can also type “Edit funded hours per day”, “New team list”, “Manage role rights” or “Edit fields of risks”. A shared editor opens directly. Other actions take you to the relevant controls on the Admin page. You may see a section without permission to change it.

Your page permissions decide which actions appear. Connection problems and read-only storage can prevent a save. Check the reason beside Save before leaving the editor.

**Broadcast actions** [HLP-14]

In **Ask the app**, choose **Admin settings** and expand **Pages & reports**, or type “broadcast”. If you manage broadcasts, **List broadcasts** opens the Admin table. **＋ Add broadcast…** opens a draft even if Git cannot save. Saving requires a successful list read and writable storage. Check the message, dates and audience before submitting. **Cancel** discards the draft. Help runs offline. Opening the table or form uses Admin’s normal Git connection.

**Concept answers** [HLP-17]

Ask “concept of Time Writing”, “what is Pulse Check”, “how does Tool Validations work” or “explain streams”. The answer is that area's concept from [Concepts](#concepts): a heading, one sentence, short bullets with a bold term each and a closing sentence. **Go to … →** opens a page it names, and **Open in the User guide →** opens the concept here. A page name alone, such as “Pulse Check”, still opens the page.

**Compare, other words and related concepts** [HLP-18…HLP-20]

- **Compare:** ask for the difference between two pages or terms, or type them with “vs” between them. Both answers show together.
- **Other words:** common abbreviations, synonyms and small typing errors work. **Read as: …** above an answer shows how a misspelled question was read.
- **Related concepts:** choose one under an answer to ask about it next.

**Search the documents**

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
- **Some jobs start by themselves** after a fetch: **Month Task states** and, when switched on, **Digital Platform milestone Sprints** (see [Digital Platform milestone Sprints](#digital-platform-milestone-sprints)). The result names every User Story moved or closed. A failed story shows Azure DevOps' reason and marks the job ⚠.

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
| Product Owner | My dashboard, the QMS-0025 backlog, Backlog Health, Release Details, Documentation, On-Demand | work items (also bulk create and for others), export, Monthly pack text, publish report pages as interactive HTML |
| People Manager | My dashboard, team insights, My Work, the QMS-0025 backlog, Release Details, Documentation, On-Demand | the same as Product Owner except publishing report pages, plus posting PI reviews and conducting the PI Review meeting |
| Scrum Master | My dashboard, team insights, My Work, the QMS-0025 backlog, Backlog Health, Release Details, Documentation, On-Demand | work items (also for others), export, the shared Feature setup, the PI Review setup, conducting the PI Review meeting, publish report pages as interactive HTML |
| Team Member | My dashboard, My Work, the QMS-0025 backlog, Release Details, Documentation, On-Demand | their own work items, export |

*Team insights* are Team overview, Team Capacity, Pulse Check and PI Review. The right *Publish report pages as interactive HTML* (Tool Owner, Admin, Product Owner and Scrum Master to start with) publishes Team Capacity, Team overview, the Release pages and Backlog Health as a file (see [Publish interactive HTML](#publish-interactive-html)).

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

## Concepts

Each main area and core term of the app in short: what it is, its main points and why it works that way. **Ask the app** gives one of these when you ask what an area or a term is [HLP-17].

### Time Writing concept

**Time Writing** is where you plan and book your hours each month, as Tasks in the Time Writing backlog (QMS-0025) in Azure DevOps.

- **Feature:** the piece of work you spend time on, under an Epic of the backlog.
- **Time Writing User Story:** created with every Feature; it holds the Feature's month Tasks.
- **Monthly Task:** one Task per month with hours, under that story.
- **Planned and Actual hours:** the Task's Original Estimate is your Plan and its Completed Work your Actual.
- **Suggested missing items:** Features without a Task this month; Add or Add all puts them in your list.
- **Close Features and Close Tasks:** close your own open work after one confirmation.

So the plan and the actual hours of everyone sit in one place, and capacity and the reports read them from there.

### Pulse Check concept

**Pulse Check** is the team's look back at a period: the releases each stream completed or supported, and how the month went.

- **Period:** Month, Quarter, Half-year, Year, PI or Date range.
- **Month tabs:** Releases of last month, Last month, Ongoing activities, Current month releases and Monthly pack.
- **Counts:** each stream counts its releases by its own rule, and a release counts once in a period.
- **YoY charts:** line charts set the period beside the one before it or the same period last year.
- **Download (Excel):** the releases behind the period and a Summary built from them with Excel formulas.
- **IEN from Epics:** IEN (Capabilities) can count the Features of chosen Epics instead of, or with, its Windchill exports.

So every number can be traced to the releases behind it, on the page and in Excel.

### Streams and Release details concept

Release Details has one Release page per stream, filled from the stream's sources and counted by its own release rule.

- **Stream:** a product line or kind of work whose releases the team follows, such as Digital Platform.
- **Stream mapping:** Admin → Streams → Stream mapping (Tool Owner) maps each stream to its server, project, query and Epics.
- **Sources:** an Azure DevOps query or a Windchill export; a stream can have more than one, each with a role.
- **Release page:** the source bar, the counts Releases, Completed and Supported, and the tabs Releases and Source data.
- **Added stream:** ＋ Add stream… gives a new stream its own Release page, Pulse Check line and Monthly pack line.

So each stream is set up once for the team, and every page counts its releases the same way as **Pulse Check**.

### Team Capacity concept

**Team Capacity** shows each member's capacity, planned work and actual work for a month, a PI or a date range.

- **Capacity:** working days × hours per day, less leave, the public holidays of the region and the standard deductions (Admin → Capacity & time → Capacity).
- **Planned and actual:** planned work is the Original Estimate of the month Tasks, actual work their Completed Work.
- **Plan status and Actual status:** Planning (or Actuals) not completed, Overloaded, Balanced, Capacity or No capacity.
- **Who is listed:** everyone in the team for the month, also members who have not written time yet.
- **Tabs:** Team members first, then Workload, Streams, Plan quality, Old Calculation and Definitions.

So the team sees who has room and who is overloaded, from the same hours everyone writes in **Time Writing**.

### PI Review concept

**PI Review** shows the Features of a PI and what was discussed on them in Azure DevOps, for the whole team.

- **Features:** the started Features of the chosen PI, with filters for Epic, State, Assigned to and Review.
- **Discussion:** click a Feature to read its comments; ↻ Read all Discussions reads every Feature's.
- **Review comment:** a comment headed "Feature Review for" the PI counts, split into Struggles, Learnings and Move to Next PI.
- **Summary:** the review completion of the PI per person.
- **Meeting:** Conduct PI Meeting builds the presentation from the reviews; a copy is kept in Git.
- **Move to next PI:** after the meeting, Features whose review says so can be moved with their open User Stories.

So every Feature gets one review in Azure DevOps, written on **My PI Review**, and the meeting is built from those reviews.

### Tool Validations concept

Tool Validations, a Release Details page, keeps the team's master list of validated tools and shows which validations are due.

- **Expiry list:** opens first: the tools overdue, due soon or without a due date.
- **Master list:** every tool the team has validated, kept in Git; a tool gone from its source stays, marked Not in source now.
- **Sources:** the Tool List [TFS] query and the sources added under Setup → Sources; tools are not typed into the list itself.
- **Due date:** the source's due date, or the validation date plus the validity period (24 months by default).
- **Queries:** Admin → Streams → Stream mapping holds the Tool List and Validation Documents queries.

So no validation runs out unseen, and the month's Completed and Supported tools are the same numbers as on **Pulse Check**.

### Backlog Health concept

**Backlog Health** lists what needs attention in the backlog, for everyone.

- **In older Sprints:** open work whose Sprint has ended.
- **Features without DoD:** Features whose Description does not mention a DoD.
- **Unassigned:** open work nobody is assigned to.
- **Export all lists:** writes the three lists into one file.
- **Fix Time Writing titles:** renames Time Writing stories and Tasks still named after an old Feature title.

So the backlog stays clean, and the capacity and the reports built on it stay right.

### Feature setup and bulk creation concept

Feature setup holds, per Epic, how a new Feature is built; bulk creation makes a Feature for many releases at once.

- **New Feature:** every page creates a Feature with the same form, starting with its Parent Epic.
- **Setup per Epic:** Admin → Feature setup → Setup per Epic has four sections: Fields & title, Definition of Done, User Stories and Estimate.
- **All Epics:** the defaults; an Epic without its own setup uses them.
- **Use my own version (only me):** your personal copy of an Epic's setup.
- **User Story templates:** the team's shared templates and My templates, which only you see.
- **Create Features:** on a Release page, creates a Feature for each ticked release.

So every Feature of an Epic gets the same title, DoD, stories and month Tasks, whoever creates it.

### Git storage and shared setup concept

What the team shares lives in a private GitHub repository: the planning data, the connections, roles, On-Demand pages, dashboards and the menu.

- **Git storage:** the GIT row of My settings → Connections, with the team's repository, its branch and your GitHub token.
- **One file per part:** the planning data is kept as one file per part in the folder setup/.
- **Load everything from Git:** loads all shared data at once and lists what was loaded (Admin → Data & history).
- **Newer data in Git:** a notice on a page whose shared data someone else has saved; Load the newer data reads it.
- **Read only until the roles are loaded:** until the roles file is read from Git, nobody can change anything.

So everyone works from the same setup, and no PAT or GitHub token is ever saved to Git.

### Access and roles concept

Your app roles decide which pages you see and which buttons work, and they are kept in Git for the whole team.

- **Tool Owner, Admin, Product Owner, People Manager, Scrum Master and Team Member:** the roles; everyone without one gets Everyone else.
- **Highest access applies:** a person with several roles gets the most any of them allows; a Deny counts only when no other role allows the right.
- **People & access:** Admin → People & access → People sets each person's roles, region and team role.
- **Role rights:** Admin → People & access → Role rights is a matrix of Allow, Deny or Not set; Check access says why.
- **Greyed-out buttons:** a button you may not use is greyed out, with the reason next to it.
- **View as:** an Admin can see the app as a person or a role, read only.

So each person sees what their role needs, and the team changes the rights in one place.

### People concept

**People** lists the people of the team: the same list and editor as Admin → People & access → People.

- **Region and role:** used in the capacity of each person.
- **Reports to:** the reporting line, shown in the Team tree.
- **Start and leave dates:** the months a person counts in.
- **Access role:** what the person may see and change.

So who holds *Edit people* keeps the team up to date without opening Admin.

### Home and menu concept

**Home** is the start page: one tile per area of the app, and each tile opens its pages.

- **Tiles:** you see only the areas and pages your roles may open.
- **Search:** the box at the top filters tiles, pages and their tabs as you type.
- **Menu:** the pages in groups on the left; click a heading to fold it.
- **Customize menu:** pins or hides pages in your own menu and can put a page's button on Home.
- **Classic view:** opens the app on My dashboard instead of Home.

So every page is one or two clicks away, and you see only what you can use.

### Team overview concept

**Team overview** shows the team at a glance for a period and a group of people.

- **Headline tiles:** Utilization, Overload and headroom, Plan accuracy, Plan health, Delivery and Forecast; a click opens the tab behind it.
- **Period:** Year, Quarter and Month; nothing ticked means the current year.
- **Filters:** Region, Role, Team member, Stream and Product Owner.
- **Definitions:** the tab with every formula and threshold.
- **Moving:** most of its tabs are also on Team Capacity; a later version removes this page.

So a lead sees where the team is over or under its capacity over a longer period, not only one month as on **Team Capacity**.

### Risks, Improvements and AI Initiatives concept

**Risks**, **Improvements** and **AI Initiatives** are three shared lists of what the team recorded, each a page of its own.

- **Risk:** something that may go wrong; it is open until someone closes it.
- **Improvement:** a scope for improvement someone saw.
- **AI Initiative:** a use of AI: its tool, how far it is and what it brings.
- **Record:** Record Risk, Record Improvement and Record AI Initiative on Home open the form.
- **Your own entries:** you change, close or remove your own; anyone's only with the right to, or as co-owner of the page.
- **Fields:** set per list in Admin → Pages & reports → Risks, improvements, AI initiatives.

So what people notice in their daily work is kept in one place, with who recorded it and its history.

### My dashboard concept

**My dashboard** is your own month: your hours against your capacity, your open work and your releases.

- **Default blocks:** My hours, My open work, and My streams and releases.
- **Your own blocks:** up to 20 charts, tiles, tables or narratives over the data the app has loaded.
- **Only your rows:** a block of your own shows the rows assigned to you; a source that names no person is marked Team-wide.
- **Tabs:** up to 8 of your own beside Overview.
- **Customize:** shows, hides, moves and sizes the blocks.

So you see your own work first, in a layout only you see and change.

### My Tasks [Board] concept

**My Tasks [Board]** lists your open Azure DevOps items: Features, User Stories, Bugs and Tasks.

- **Edit:** changes an item in place and saves it to Azure DevOps.
- **Close:** lists what would close and closes what you tick.
- **Person:** shows someone else's board when your role allows it.
- **Leave:** not listed here; plan it on Time Writing. Training is listed.

So all your open work is in one list, and nothing is closed by accident.

### Backlogs and QMS-0025 concept

**Backlogs** shows the Time Writing backlog (QMS-0025) as a tree: Epic → Feature → User Story → Task.

- **Filters:** Assigned to (you, by default), State and more; Reset filters clears them.
- **Row actions:** Edit, Close, ＋ Feature, ＋ User Story, ＋ Task and ＋ Time Writing Task, as your role allows.
- **Source details:** every fetched work item with its fields.
- **Not shown:** items in the state Removed.

So you see where a piece of work belongs, while **My Tasks [Board]** shows only what is yours to do.

### Sprint check concept

**Sprint check** tidies up your work between Sprints.

- **Find current Sprint:** works out today's PI and Sprint from the team's iteration dates.
- **Move to current PI + Sprint:** lists your User Stories still in a past Sprint and moves them after you confirm.
- **State checks:** Features and User Stories whose state does not match their children.
- **Time Writing items:** never counted as work here; open ones without a Sprint can be moved to the current one.

So work left behind in a past Sprint is not lost, and states stay true.

### My PI Review concept

**My PI Review** lists the Features assigned to you in a PI and whether you have reviewed each one.

- **Review…:** fills in the review form and posts it as a comment on the Feature in Azure DevOps.
- **Edit review…:** replaces your own review comment.
- **Update review for several:** tick two or more Features and write their reviews in one table.
- **My Epics:** a Product Owner also sees the Features of their Epics.
- **Reminder:** a pop-up says how many reviews are left before the PI closes.

So you write your reviews here, and **PI Review** shows everyone's for the meeting.

### Monthly pack concept

The Monthly pack, a tab of **Pulse Check**, prepares the two slides of the monthly call for the month before the header month.

- **Slides:** the 2x2 and the Performance Pulse.
- **Generated lines:** releases, utilisation, the year-on-year change and the KPI rows come from the app's data.
- **Your text:** the other bullets are typed; Save to Git shows them to the team.
- **Download .pptx:** both slides as PowerPoint; Copy takes one box or slide.
- **Setup:** Admin → Pages & reports → Monthly pack sets what feeds each line.

So the slides start from the same numbers as **Pulse Check**, and only the story is written by hand.

### Import Windchill export concept

**Import Windchill export** turns a Windchill search saved as a CSV file into a Release page.

- **Export file:** a CSV file saved from Windchill; the app never writes to Windchill.
- **Releases:** read from the Location folders, or else from the document names.
- **Upload latest export…:** replaces the data with a newer file; the page keeps its name and setup.
- **Shared:** the import is saved to Git, so the team sees it.
- **Remove or Delete:** Remove this export… takes it off your app; Delete this export… removes it from Git for everyone.

So releases that are not in Azure DevOps are counted on **Pulse Check** as well.

### Release streams concept

Every release stream has a full name in the app and a short key from earlier versions, which still works in connection names.

- **Digital Platform (DP):** from its release query, by the dates of its milestones.
- **Clinical Platform (CP):** from its release tree, by the signed documents under each release.
- **Interoperability (IOCC):** from the titles of its signed documents.
- **Content / Model Releases:** Azure DevOps releases, and model releases from the Service Platform export.
- **Service Platform (S&S IT) and IEN (Capabilities) (ECP):** from their Windchill exports; IEN also from Epics.
- **BRITE:** planned; it counts nothing yet.

So a stream is the same everywhere: one name, one source in Admin → Streams → Stream mapping, one rule.

### Completed and Supported concept

Completed means a release was finished in the period; Supported means the team worked on a step of it in the period.

- **Digital Platform:** Completed when its DT milestone is Done; Supported when DT, SFV, PRD or RPE is Done.
- **Clinical Platform:** Completed when its main Release Notes are signed by QA/QE; Supported when any of its documents is.
- **Interoperability:** Completed when its Release Notes or Verification Report is signed; Supported also when its Release Plan is.
- **Tool Validations:** Completed on the tool's completion date; Supported when one of its documents has a Quality signature.
- **Once each:** a release counts once, however many documents or milestones it has.

So **Pulse Check** shows both the results of a period and the work on releases that are not finished yet.

### Counted releases concept

Counted releases is the table on **Pulse Check** with every release behind the Completed and Supported numbers.

- **Counted as:** says Completed or Supported for each row.
- **Group by and Filter by column:** narrow the table to one stream or release to check a number.
- **Streams not counted:** the streams you tick stay on the page, greyed, and are left out of the counts.
- **Entered by an Admin:** a count typed earlier for a month without data; it has no release behind it.

So a number nobody expects can be checked release by release.

### Feature matching concept

Feature matching finds the Feature on the QMS-0025 board (our backlog) that belongs to a release, for example a Digital Platform release; the column QMS-0025 match shows which releases are matched and how sure the match is.

- **Match %:** the release name counts for 60 % and its version for 40 %.
- **Threshold:** a match counts from 80 % by default; below it the closest item is only shown.
- **Epics to match:** the Epics searched for a stream, set in Admin → Streams → Stream mapping.
- **Time Writing Feature:** the matched Feature with its planned and booked hours.
- **Create Feature:** offered on a release without a match.

So the hours written on a Feature can be shown next to its release, without linking them by hand.

### Epic for created Features concept

The bulk creation Epic of a stream is the Epic under which Create Features puts the new Features.

- **Shared Epic:** one per stream, set in Admin → Streams → Bulk creation.
- **My Epic:** your own choice, in the column Mine of the same table; it wins.
- **Setup used:** the Feature setup of that Epic gives the title, DoD, User Stories and estimate.
- **Create Features is off:** while no Epic is mapped, the button is disabled and says why.
- **Existing Features:** a release with an exact (100 %) match on the board cannot be ticked again.

So new Features of a stream always land in the right place, with the right setup.

### Digital Platform milestone Sprints concept

The app can keep the Sprint and State of the milestone User Stories of Digital Platform releases for you.

- **PRD, SFV and DT:** when the milestone is Done, its User Story moves to the Sprint of the done day and closes.
- **IQOQ:** its stories only move; you verify and close them yourself.
- **Off by default:** until a permitted role switches it on in Admin → Streams → Bulk creation, it is a preview and writes nothing.
- **Once a day:** it runs when a person with the needed rights opens the app.
- **No guessing:** a release without one clear Feature and story is skipped, with the reason.

So the backlog follows the milestones, without anyone closing stories by hand.

### Utilization concept

Utilization is how much of the available hours is used: the hours that count ÷ the available hours × 100.

- **Available hours:** the working hours of the month less leave, holidays and the standard deductions.
- **Hours that count:** project work, training, other NPRA and common activities.
- **Planned or actual:** worked out from the Original Estimate or from the Completed Work.
- **Overloaded:** above 100 % by default; Has capacity: below 80 %; between them Balanced.
- **Utilization bands:** these limits, set in Admin → Capacity & time → Capacity.

So people with different working days and leave can be compared fairly, on **Team Capacity** and every report.

### Calculation profiles concept

A calculation profile says which hours count as utilized and what comes off the capacity.

- **v1 — Old Calculation:** counts every hour, leave included.
- **v2 — Current:** takes leave and holidays off the capacity.
- **v3 — Current with standard deductions:** also takes travel, breaks and meetings off; the default.
- **Your own profile:** an Admin can add profiles and choose the default (Make default).
- **Formula:** shown as a sentence and changed by ticking terms, in Admin → Capacity & time → Calculation profiles.

So one formula, which everyone can read, stands behind every utilization figure.

### Hour classification and NPRA concept

Hour classification puts each month Task in a bucket: project work, absence, training, other NPRA or common activities.

- **NPRA:** non-project related activities, such as town halls and internal meetings.
- **Bucket rules:** the words and tags that decide the bucket, in Admin → Capacity & time → Hour classification.
- **Absence:** public holidays, PTO, Sick Leave, Unplanned Leave and other leave.
- **Holidays and common activities:** hours that count for a region or for everyone.
- **NPRA maximum:** the hours a person may book on NPRA before it is flagged.

So hours are grouped the same way for everyone, and only the right ones count as project work.

### Periods and month locks concept

Each month has a last day for the plan and a last day for the actuals; after it, the hours are locked.

- **Plan lock:** by default after the 5th of the month; then only Actual can change.
- **Actuals lock:** by default after the 4th of the next month; then the month is locked.
- **Month locks:** the days, and locking a month early, are set in Admin → Capacity & time → Month locks.
- **Everywhere:** the lock holds on every page that writes month hours.
- **Selected month:** the month in the top bar, for the pages that show one month.

So a report made after the lock keeps its numbers, and everyone knows until when **Time Writing** is open.

### Ad-hoc work concept

Ad-hoc work is a month Task added after the plan's last day, so it was not in the plan.

- **Ad-hoc mark:** the app marks the Task by itself on Time Writing.
- **Ad-hoc plan (h):** the planned hours of these Tasks, as a number and a share.
- **Ad-hoc actual (h):** the hours booked on them.
- **Plan lock:** its day is set in Admin → Capacity & time → Month locks.

So **Team Capacity** shows how much work came in after planning.

### Hours per User Story concept

A Feature can track hours per User Story instead of on one Time Writing story.

- **Default:** a Feature's month Tasks sit under its Time Writing User Story.
- **Per User Story:** each person's month Task goes under the User Story they work on.
- **New Feature:** tick Track hours per User Story in the form.
- **Existing Feature or whole Epic:** switched on in Admin → Feature setup → Hours per User Story.
- **Totals:** the Feature's hours, capacity and utilization stay the same.

So a team that wants to see the hours of each story can, and the others keep one Task a month.

### Definition of Done concept

The Definition of Done (DoD) says what must be true before a Feature is finished; it is the Feature's Acceptance Criteria.

- **Required:** a new Feature cannot be created without it.
- **Where it is kept:** at the top of the Feature's Description in Azure DevOps.
- **Default text:** per Epic, in Admin → Feature setup → Setup per Epic.
- **Check:** Features whose Description does not mention a DoD are listed.

So everyone knows when a Feature is done, and **Backlog Health** finds the ones where it is missing.

### PI and Sprint concept

A PI is a planning period made of several Sprints; both come from the team's iterations in Azure DevOps.

- **Current PI and Sprint:** found from today's date and the iteration dates.
- **Between Sprints:** the last Sprint that ended is used, at most 30 days back.
- **PI as a period:** counts the months whose 15th day is inside the PI.
- **New work:** a Feature gets a PI, its User Stories a Sprint.

So work, reviews and reports use the same dates; move late work with **Sprint check**.

### PO & Team mapping concept

PO & Team mapping is the Admin page that says who owns each Epic and who reports to whom.

- **PO:** the Product Owner of an Epic, one per Epic.
- **Product Owners:** the list of Epics with their Product Owner, in Admin → PO & Team mapping → Product Owners.
- **Team members:** the reporting lines, in Admin → PO & Team mapping → Team members.
- **Used for:** the Product Owner filter of Team overview and My Epics on My PI Review.

So a Product Owner finds the Features of their own Epics on **My PI Review**.

### PI Review setup concept

PI Review setup is the last tab of **PI Review**, Setup: everything the PI reviews and their meeting share.

- **Dates and reminders:** the meeting dates and when people are reminded (PI Review → Setup → Dates and reminders).
- **Review form:** the fields of the review and their headings in the comment.
- **Meeting presentation:** the flow and the slides of the meeting.
- **Teams:** the order in which the teams present, and their Epics.
- **PowerPoint template:** the team's own slide template.

So everyone fills in the same form, and the meeting of **PI Review** looks the same each time.

### Capacity & time concept

Capacity & time is the Admin page that sets how capacity is worked out and when hours are locked.

- **Capacity:** the standard deductions, funded hours per day, utilization bands and the roles that count.
- **Calculation profiles:** which hours count and what comes off the capacity.
- **Hour classification:** the bucket rules, holidays and common activities.
- **Thresholds:** the limits of the insights on Team overview.
- **Month locks:** the last days for plan and actuals (Admin → Capacity & time → Month locks).

So a change is made once and shows on every page that uses hours, such as **Team Capacity**.

### Pages & reports concept

Pages & reports is the Admin page for the menu, the added pages and what the team reads on every page.

- **Menu groups & pages:** adds, hides, orders and deletes pages and groups (Admin → Pages & reports → Menu groups & pages).
- **Monthly pack:** what feeds each line of the two slides.
- **Broadcasts:** the notices at the top of every page.
- **App address:** where the app lives, for when it moves.
- **Records:** the lists of risks, improvements and AI initiatives, and their fields.

So a Tool Owner can shape the app for the team without a new version of it.

### Broadcasts concept

A broadcast is a notice at the top of every page, for the whole team or for some roles.

- **Message:** plain text of up to 300 characters, as Info or Warning.
- **Days:** shown from its start date for 1 to 30 days (7 by default), then gone by itself.
- **Audience:** the roles that see it; empty means everyone.
- **Links:** up to three buttons to a page of the app or a web address.
- **Task:** assign it to people; the list shows who marked it done.

So news reaches the team where they work; it is added in Admin → Pages & reports → Broadcasts, by default by an Admin or the Tool Owner.

### On-Demand pages concept

**On-Demand** pages are tables the team sets up itself, without a new version of the app.

- **CoNQ:** Cost of Non-Quality, the page that is there from the start.
- **Page types:** Table (Build your own), Table (Query), Insights or Dashboard.
- **Columns:** text, numbers, currencies, dates, drop-downs and formulas, set by the page's owners.
- **Rows:** each has an ID and a History; every save goes to Git at once.
- **Row lock:** on a page kept as row files, only one person edits a row at a time.
- **Live and Sample:** Sample shows 50 made-up rows, only to you.

So a team that needs a list of its own has it the same day, shared and with its history.

### On-Demand Dashboards concept

An On-Demand Dashboard is a read-only page of tiles, charts and tables over one or more data sources.

- **Data sources:** On-Demand table pages, the Time Writing hours and Azure DevOps queries.
- **Blocks:** KPI tiles, charts, tables and narratives, added by the Tool Owner and the page's co-owners.
- **Filter row:** a period and filters; your choice is yours and changes nothing for others.
- **Rows behind a bar:** click it to list them.

So several **On-Demand** tables can be read on one page, the same for everyone; **My dashboard** is only yours.

### Insights concept

Insights is the tab of a table page with charts, KPI cards, tables and narratives built from that page's rows.

- **Chart:** bar, line, pie or Pareto; Table shows the numbers behind it.
- **KPI card:** one number: a count, a sum or an average.
- **Narrative:** a few sentences worked out from the rows by rules, without AI.
- **Filter row:** narrows every chart of the tab, only for you.
- **Who changes it:** the page's owners; everyone else reads it.

So the numbers and the rows they come from stay on one page; a dashboard joins several, such as on **On-Demand**.

### Formula columns concept

A formula column is computed for each row from its other columns, as in Excel; nobody types its values.

- **Formula:** a column is written as [Column name], for example a date plus a number of days.
- **Where:** On-Demand tables, and the Source data and Releases tables.
- **Look up:** XLOOKUP or VLOOKUP takes a value from an On-Demand page.
- **No value:** a row that cannot be computed shows — and says why.
- **Never written back:** it does not change Azure DevOps or the query.

So a due date or a difference is always right when its row changes, on **On-Demand** and on the Release pages.

### Co-owners and page rights concept

Every added page has an owner and co-owners, who look after it instead of the Tool Owner.

- **Owner:** the person who added the page.
- **Co-owner:** sets up the page with the owner: its columns, insights and tabs, and any row.
- **Group co-owner:** looks after all pages of a menu group.
- **Contributors:** add rows and change the rows they added; everyone who sees the page, unless the owners say otherwise.
- **Page rights…:** where the owners set this, in the page's ⋯ menu.

So a team runs its own **On-Demand** page, and the Tool Owner only sets up the groups in Admin → Pages & reports → Menu groups & pages.

### View for everyone concept

A view for everyone is how a table or a page's filters look the first time a person opens it.

- **Save view for everyone:** in Column options of a table, or beside a page's filters.
- **What it holds:** the columns, their order and widths, the density and the sort.
- **Your own view:** wins as soon as you change the table yourself.
- **Use the view for everyone:** goes back to the shared one.
- **Who may save it:** the Tool Owner, the Admin and anyone with the right for table, chart and page defaults.

So a new colleague starts with a useful table; sizes and formats for all tables are in Admin → Design defaults → Tables.

### Design defaults concept

Design defaults is the Admin page with the team's shared look of pages, tables, charts and pop-ups.

- **A tab per component:** from Page layout to UI defaults.
- **Edit…:** changes a tab's values with a preview; Save shares them with everyone.
- **Fixed rules:** what cannot be changed, listed on each tab.
- **Look & feel:** your own margins, theme and zoom, in your profile menu; your choice wins for you.

So every page looks alike; the page margins, for example, are in Admin → Design defaults → Page layout.

### PDF and interactive HTML concept

These are the two ways to share a page with someone who does not have the app.

- **PDF:** Export PDF… prints the chosen charts of an Insights tab or a dashboard.
- **Interactive HTML:** one file that opens in any browser, offline, with filters and tables.
- **What is in it:** only the rows that pass your filters; anyone who gets the file can read them.
- **Hours:** published as totals without names, unless you choose otherwise.
- **Report pages:** for example Team Capacity and the Release pages, as interactive HTML with the right for it.

So a colleague can read the figures of **Team Capacity** or a dashboard without an account.

### Backup and restore concept

Backup and restore saves the data of this browser to a file, and brings it back (Admin → Data & history → Backup and restore).

- **Export current JSON backup:** downloads the data; it never holds a PAT.
- **Restore:** replaces the data in this browser with a backup; Azure DevOps is not changed.
- **Retry browser save:** saves again when the browser could not.
- **Yours only:** a backup is only where you save it.

So a backup brings back this browser's data; to keep a page as it is today, publish it as interactive HTML.

### Git history concept

Git history lists every save to the team's Git storage (Admin → Data & history → Git history).

- **Change:** what was saved, newest first; **Commit** opens it on GitHub.
- **Owner and Email:** the person who saved it in the app; for a change made outside the app, the author of the commit.
- **Details:** each setting the save changed; — for older saves and saves of other files.
- **Owner filter:** starts at My changes; Everyone shows all.
- **File:** shows only one kind of data, for example the roles or the stream mapping.
- **Read 100 older changes:** goes further back; the page reads 100 at a time.

So you can see who changed what, and when; nothing is changed there. You need the right Shared setup in Git.

### Data & history concept

Data & history is the Admin page for shared data that is not part of a stream or a page.

- **Other views:** your own read-only views of Azure DevOps queries, and the starter views per role.
- **Connections in Git:** the shared connections and data in Git storage.
- **Historical hours:** hours from before Time Writing, imported from Excel; they count for the months before the cut-off.
- **Git history:** every save to Git storage, with what it changed and by whom (Admin → Data & history → Git history).
- **Backup and restore:** the data of this browser as a file, and back.
- **Demo data:** loads the synthetic sample.

So older data stays usable, and every change to the setup can be traced.

### Background jobs concept

Long actions, such as a save of **Time Writing** or to Git, run as background jobs while you keep working.

- **⟳ n running:** in the top bar while they run; click it for the progress.
- **Result:** ✓ done, or ⚠ with what failed and what was still saved.
- **Fetch results:** the results of a refresh are listed here too.
- **Not kept:** the list is empty again after you reload the page; closing while a job runs asks first.

So you never wait for a save, and a failure is not missed.

### Data refresh concept

A refresh reads your connections from Azure DevOps again, with your own PAT.

- **↻ Refresh:** in the top bar; it fetches every connection.
- **Data status:** the chip beside it shows how many items are loaded and how old they are.
- **When a fetch fails:** the data loaded before is kept, and the error is shown.
- **After a save:** a single changed item is updated on the page without a full refresh.
- **Only reading:** a refresh does not write to Azure DevOps.

So you decide when the figures are read again; the connections are listed in Admin → Streams → Stream mapping.

### Connections and presets concept

A connection tells the app where to read: a server, a project and a team or query, with a role.

- **Time Writing connection:** the only one the app writes to, and only on dev.azure.com.
- **Stream connections:** read only; one or more per release stream.
- **Connection preset:** a pre-filled connection of the team, read from Git, so Set up fills it in for you.
- **PAT:** never part of a connection in Git; each person adds their own per server.

So a new colleague only adds a PAT; the Tool Owner looks after the rest in Admin → Streams → Stream mapping.

### PAT and GitHub token concept

A PAT opens Azure DevOps for you; a GitHub token opens the team's shared data in Git. You need both.

- **PAT (personal access token):** one per Azure DevOps server; for Time Writing it needs Work Items (Read & Write).
- **GitHub token:** a fine-grained token for the one repository; read only to view, read and write to save.
- **Where they are:** in this browser or desktop app only, never in Git or a backup.
- **Where to enter them:** My settings → Connections.
- **Expired:** a 401 or 403 error means the token must be replaced.

So the app can never do more than you may; which servers need a PAT is listed in Admin → Streams → Stream mapping.

### Synthetic sample concept

The synthetic sample is a set of made-up data to look around with before anything is connected.

- **Load synthetic sample:** on a page without data, or in Admin → Data & history → Demo data.
- **Banner:** every page says that sample data is shown.
- **Nothing is written:** saves to Azure DevOps and Git are refused.
- **↻ Refresh:** fetches your real data and replaces the sample.

So you can try every page, also **Time Writing**, without touching real work.

### Desktop app concept

The desktop app is the same app as in the browser, installed on Windows or macOS.

- **⬇ Desktop app:** at the bottom left of a page in the browser; it offers the download for your computer.
- **Updates:** it checks for a newer version at start and every four hours; Update now installs it.
- **Your data:** kept in your user profile on this computer, as are your tokens.
- **On-premises servers:** it reads them itself on the company network, also where a server refuses requests from a browser.

So on-premises data works there even when the browser is blocked; what changed per version is under **Documentation**.

### Documentation concept

**Documentation** holds the project documents of the version you use, listed on the left in groups.

- **User guide:** how to do each task, with pictures.
- **Quick start:** the first steps on two pages.
- **Requirements and tests:** what the app must do and how it is checked.
- **Version history:** every version with its date, changes, author and all pull requests listed for that release.
- **Open in Documentation →:** the link of Ask the app to the section an answer comes from.

So what you read always matches the app you have open.

### Ask the app concept

Ask the app, in the top bar, answers questions from the documents of the version you use.

- **Offline:** nothing you type leaves your computer, and no AI model is used.
- **By words:** it finds passages by their words; it knows the team's abbreviations and small typing errors.
- **Concepts:** ask what something is to get its concept.
- **Comparisons:** ask for the difference between two things to see both.
- **App actions:** opens pages and forms your role may use.

So you find a step without reading the whole User guide; read the full text on **Documentation**.

### Admin and My settings concept

Admin holds the setup the team shares; My settings holds your own.

- **Overview:** what is left to set up and which shared changes are not in Git yet.
- **Settings on a page:** the ⚙ of a page lists the settings it uses.
- **Search pages and settings:** finds any page, tab, document or setting by name (Ctrl K).
- **Whom it affects:** a chip on each section says so: you, this computer or everyone.
- **My settings:** your work email, servers and PATs, Git storage and your own views, from your profile menu.

So a shared setting is changed once, by the people allowed to; the changes are listed in Admin → Data & history → Git history.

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
- **User Story ID** and **Task ID** follow the Activity column. Click one to open the item in Azure DevOps. **Column options** hides or shows them; Export writes them.
- **＋ Add a new activity** adds your month Task under a Feature (choose an Active Epic, then one of its Features), a **User Story**, a work **Task**, or opens **New Feature**.
- The cards at the top show your Capacity, Planned and Actual hours with their share of capacity, **Features Working on** (the Features you have a Task under this month), and the **last day** to update the month. When you are not counted for capacity, the Capacity card says why.
- **How your Capacity is worked out** (CAP-63, ACT-28): your working days × your hours per day, less your **leave** and the **public holidays** of your region. Leave counts its actual hours when recorded, else its planned hours. **Planned hours** and **Actual hours** do not include leave and holidays. To drop leave you no longer take, set its Original Estimate to 0.
- **Leave and training rows say what they are.** A pill names the type: **PTO**, **Sick Leave**, **Unplanned Leave** or **Training**. It says "Leave" when no title names the type; rename the User Story in Azure DevOps to name it.
- **Close Features** and **Close Tasks** (next to Save) let you tick items and close your own open work after one confirmation.
- Each month has a last day for the plan and one for the actuals (by default the 5th of the month and the 4th of the next month). After the plan's last day you can change only Actual. After the actuals' last day the month is locked. A Task you add after the plan's last day is marked **Ad-hoc**.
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
- **Training is listed, leave is not.** Your training stories and Tasks show like your other work. PTO, Sick Leave and Unplanned Leave are not on the board; plan them on **Time Writing → Leave and holidays**.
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

Your templates are kept in **this browser** under your work email (My settings): only you see them, they are not in Git or a backup, and another browser or computer does not have them. A PAT or token typed into a template is refused. While viewing as someone else no personal templates are shown.

### Create a Feature

Every page creates a Feature with the same **New Feature** form: QMS-0025, My Tasks [Board], Time Writing and Create Feature on a Release page.

1. Press **＋ New Feature**. The form opens with only the **Parent Epic**: choose it first (choosing another Epic later starts its fields again).
2. **Feature** — fill in the Epic's title fields; they build the **Feature title**. Then choose Assigned to, **Priority** (1–4, default 2), **PI → Sprint**, Start date and Target date. If the Sprints do not load, enter your PAT and press **Load Sprints**.
3. **Acceptance Criteria (Feature DoD)** — required (it is saved at the top of the Description as “Feature DoD: …”) and the Feature's only acceptance field; **Description** below it adds more text under the DoD.
4. **User Stories** — tick the stories to create, add your own; the ⓘ beside the heading says where they go.
5. **Time Writing** — one row per month from the Start date to the Target date. A month gets a Time Writing Task **only when it has hours**. Clear a month that needs no Task.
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

**My work → My dashboard** is your own month: your hours against your capacity, your open work, and your streams and releases.

![My dashboard](user-guide/images/my-dashboard.png)

![＋ Add block… and Customize outlined](user-guide/images/qs-my-dashboard.png)

- Each section links to the page where you act on it (Time Writing, My Tasks [Board]).
- **My hours** has the columns of **Team Capacity**, except Team member: one row per month, this month first, then the six months before it. The tiles **Overrun** and **Ad-hoc planned · recorded** sit above the table.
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

- **Azure DevOps work** — Features, User Stories and Tasks by title, description, type, state, assignee, area, Epic, Feature, PI, Sprint, dates, hours and tags. In a **Simple table**, tick **Description** under **Columns** to show the work item's description as plain text. A click on a bar lists the items with their #ID links. With only *My Tasks [Board]* you see your own items.
- **Releases per stream** — a row per release as Pulse Check counts it, except that a release **Completed** in the dashboard's period is not also **Supported** in it (in no month of the period), so a table of Completed, Supported and Total per stream counts it once, as Completed.
- **Completed releases per stream per month** — each stream's Completed releases in each month up to this one, as Pulse Check's Month tabs count them, with **Counted in Pulse Check** (Yes / No, from your own Streams not counted). A line chart by Month, split by Stream, with **Running total** is Pulse Check's Year chart.
- **Pulse Check · Counted releases** — the rows of Pulse Check's **Counted releases** table, month by month over the dashboard's period. Over a quarter or a year it is the sum of the months: use **Distinct count** of **Release key** to count a release once. Also offered in PI Review → Summary's Insights.
- **Capacity and utilization** — Team overview's figures per person and month.
- **The On-Demand table pages**, the **Time Writing hours**, the **historical hours** and each **Windchill export**.
- **Azure DevOps queries** — each Release Details stream's query, the Tool Validations Tool List and Validation Documents queries and your own My views, with all their columns, as last fetched.

QE Mapping is no longer a source: a block you made over it earlier stays, says "This block’s data source (QE Mapping) was removed." and offers **Remove block…**.

**Only your rows.** Every block on My dashboard shows only the rows **assigned to you**, matched by your work email or name. A source that names no person shows all its rows, with the line **Team-wide: this source has no Assigned To**.

A source your role may not see is offered as "(not available)", and a block over it says "Not available for your role." A source whose data is not loaded yet offers the action that loads it (for example **Load the historical hours**).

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

Team overview is moving to **Team Capacity**: its tabs Capacity and workload, Streams, Plan quality, Old Calculation and Definitions are tabs of Team Capacity now, and a notice at the top has **Open Team Capacity →**. A later version removes Team overview. The **Overview** and **Utilization** tabs stay here for now.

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

**Streams not counted.** Tick streams in **Streams not counted** (next to Period) to leave them out of the counts. They stay on the page, greyed and marked **Not counted**. **Reset filters** counts every stream again.

**IEN Pulse Check source.** Pulse Check can count IEN (Capabilities) from its Windchill exports (the default), from the **Features of chosen Epics** on the QMS-0025 board, or from **both**. The Tool Owner sets it (see *Streams and added streams*). With Epics, each Feature under a chosen Epic — also under its child Epics, at any depth — is one release, **Completed** in the month of its **Closed Date**; it is never a Supported release (Supported: —). The same Features count in every part of Pulse Check: the Month tabs (IEN's quadrant lists them), the period table, **Counted releases** (one Completed row per Feature with its ID, link, Closed Date and Epic), the charts and **Download (Excel)**. With Epics and Windchill, a Feature whose title starts with the project number of a Windchill release ("PJ-1234 …") is that release and counts once, as the Windchill release. ⓘ of the period table and of Counted releases says which source is used. My dashboard's release sources, the Monthly pack (a line on the stream ECP) and PI Review (the Meeting's Releases slides and PI Review → Summary) count IEN the same way, with the same number; IEN's own Release page keeps the Windchill exports.

**Year against last year, and every other period against another.** With **Period** set to **Year**, **Quarter**, **Half-year**, **PI** or **Date range**, the page shows two line charts right after the period table, at once — nothing to switch on. The chosen period is the blue line, the period compared with the second colour, and with **3** the one before that the third colour:

- **Completed releases per month · {period} vs {period compared with}** — each month's Completed releases of both periods. Each release counts once, in the latest month it is counted in (as the Month column of Download (Excel)), so the months of each line add up to that period's **Total** in the table above (the header reads “2026: 495 · 2025: 406”). **Table** lists Month, each period and the **Change**, with a **Total** row.
- **Completed releases · {period} and {period compared with}, cumulative** (right after it) — the running total of the chart above, month by month: each line ends at the same **Total** as the monthly chart and the table. **Table** lists each month's number and running total of each period.
- Outside a Year the months are compared **by position**: the first month of the quarter beside the first month of the quarter compared with, and so on. The axis shows the chosen period's months; the tooltip and the **Table** name each period's month (“October / July”), and ⓘ names each period with its dates.
- **Compare with** (not in a Year) → **Previous period** (the default) compares with the same period the table above uses: the quarter or half-year before, the PI before, or the same number of days just before a range. **Same period last year** compares with the same months a year earlier (Q4 2026 with Q4 2025), the same days a year earlier for a range (29 February counts as 28 February), or for a PI the PI that ran a year earlier by its dates. When no such PI is known, only this period is shown and ⓘ says why.
- **Years** / **Periods: 2 · 3** adds the period before the one compared with — the year before last, two quarters back, or the same quarter two years back — as a third line. Your choices of Compare with and 2 · 3 are kept for you.
- A **Date range** shorter than 28 days has no chart per month: the tiles and the table count it, and the panel says why.
- **Export ▾** on each chart saves the chart as an image (**Chart image (.png)**, with its title and legend, on white) or its **Table** as **Excel** or **CSV**; the period tables **Releases · …** and **Work closed and opened · …** have **Export ▾** too. You see it when you may export tables; the result is listed in **Background jobs**.

Point at a month to read each period. **Data labels** writes the numbers on the lines. Streams you left out with **Streams not counted** are in no line.

**A month against another.** In the **Month** view, the panel **Completed and Supported · {month} vs {month compared with}** on **Releases** sets each stream's **Completed** and **Supported** releases beside those of another month, as columns, with an **All streams** group. **Compare with** works as above; **Table** shows the numbers of both months with the change (**Δ** and **%**; “—” when the other month had none). Streams you left out stay greyed and are not in **All streams**.

**Which releases were counted.** The panel **Counted releases · {month or period}** lists every release behind the **Completed** and **Supported** numbers, for all streams. **Counted as** says Completed or Supported. Use **Group by** Stream or **Filter by column** to check a number.

- A number an Admin entered for a month without data shows as that many rows reading **(entered by an Admin)** — there are no releases behind it.
- Streams you left out with **Streams not counted** stay in the table, greyed, with **Counted** = Not counted; the panel's count leaves them out.
- **Export** saves the table (Excel or CSV) with the columns you show; **Column options** adds or removes columns.
- In a period view the Windchill streams' releases are listed as Completed, as the period table counts them under Releases; on the Month tabs they are Supported, as the Supported summary counts them.

**Download the figures in Excel.** With **Period** set to **Quarter**, **Half-year**, **Year**, **PI** or **Date range**, press **Download (Excel)** at the top right (next to ⚙). You get one file, for example `Pulse-Check-Q4-2026.xlsx`, that you can edit:

- **Summary** — the period with its first and last day, the period compared with, the streams not counted and when the file was made; the four tiles; the table **Releases · {period} vs {period compared with}** as on the page, with its Total; **Work closed and opened** per Epic; and **Completed releases per month** with a **line chart** of both periods.
- **Releases {period}** and **Releases {period compared with}** — one sheet per period with exactly the releases behind its counts, one row per release and kind (Completed or Supported), with **Counted on** (the date that put it in the period), **Month** (the latest month it was counted in), the months, **Data from** (when its data was fetched or imported), the ID, link, documents and details. Streams you left out with **Streams not counted** come last, under the line **Not counted**. Filter **Stream** and **Counted as** to get a number of the Summary.
- **Work items data** — every Feature and User Story behind the tiles, one row per change (**Opened** or **Closed**), with its Created, Closed Date, Changed and **Counted on** dates.

**The Summary is built from the data.** Every count on it is an Excel formula over the sheets of the file: delete or change a row and the Summary changes with it. **In the app** shows the number Pulse Check showed, and **Matches** says **Yes** when the rows give the same number (**No** shows a difference at once). A stream that counts documents shows the stream's own figure, not a count of rows.

Numbers are numbers and dates are Excel dates; text is written as text cells, never as formulas, so values open in Excel exactly as shown. **Download (Excel)** needs the right to export tables and Excel among the team's export formats (as a table's **Export**); it is not offered in **Month** (use **Export** of a table there).

**Counting by PI or by dates.** **Period** offers **PI** and **Date range** besides Month, Quarter, Half-year and Year:

- **Date range** — type **From** and **To** (both days count, at most 3 years). Each stream counts by its own date. A release counts once over the range. The range is compared with the same number of days just before it.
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

1. **Choose the PI.** The **PI** list holds the PIs of your Time Writing connection, newest first. The **current PI** is chosen for you and marked **Current PI**. If two PIs are current, pick one. The app remembers your choice in this browser.
2. **Look at the Features.** The table lists the started Features of the PI (not New, not Removed), by ID. Tick **Also Features with User Stories in this PI** to add more. Filter by **Epic**, **State** and **Assigned to**, search, **Reset filters**, and **Export**.

   **Feature ID and Epic ID** (PIR-296): the first column is the **Feature ID** and **Epic ID** follows Epic — each a link to the work item in Azure DevOps. The meeting shows the same IDs: "#110 Audits" on the team dividers and in a Feature slide's Epic, "#204 Title" for each Feature in Topics for discussion.
2. **Look at the Features.** The table lists the Features of the PI, by ID. Tick **Also Features with User Stories in this PI** to add more. Filter by **Epic**, **State**, **Assigned to** and **Review** (**Reviewed**, **Not reviewed**, **Not read**), search, **Reset filters**, and **Export**.
3. **Read a Discussion.** Click a Feature: a drawer opens with its details and its **Discussion** — every comment (up to the newest 1,000), newest first, as plain text. Formatting is not kept: a mention shows as **@Name** and an image as **[image]**. Use **↻ Read again** after new comments, ‹ › to go to the next Feature, and **Open in Azure DevOps →** to see the work item.

   **Your own Features are read for you.** When the page opens, the app reads the Discussions of the Features **assigned to you**, so **Edit review…** shows on the ones you reviewed. Other people's Features are read when you open them or click Read all.

4. **Read them all.** **↻ Read all Discussions** reads every Feature's Discussion in the background (the top bar shows "Reading Discussions · x of n"). If Azure DevOps asks the app to slow down it waits and tries again once; if it keeps asking, the job stops with "x of n read" — click again later to read the rest. The **Comments** column shows each Feature's count.
5. **See the latest review in columns.** Once a Discussion is read, the columns **Date and Time of Comment**, **Comment**, **Struggles**, **Learnings** and **Move to Next PI** show the latest review for the chosen PI. Only comments headed **"Feature Review for PI 26.4"** count. A Feature without one shows **Not reviewed**. Sort, search, filter with **Move to next PI** and **Review mode**, and **Export**.

**How to write the review comment by hand so it counts and is split.** The easiest way is **Review…** (below). In Azure DevOps, start with the line **Feature Review for PI 26.4**, then the three headings, each followed by a colon.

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
  The answer may follow after a colon, a dash or a "?". The PI may be written "PI 26.4", "PI26.4", "PI-26.4" or "PI.26.4". "Nil" or "N/A" alone means none.
- A heading counts at the **start of a line**, followed by a colon, a dash or nothing. Inside a line it counts when a colon follows it. "We had struggles with the rig" is not a heading.
- Start the Move text with **Yes**, **No** or **Partly** (or Y / N) to use the filter; anything else (e.g. "N/A", "to be decided") is shown as written under Other text.
- **No field heading? Suggested values.** When a review has the "Feature Review for PI …" line but no field headings, the app guesses the fields from keywords. The cell then shows **(suggested)** in italics. Write the headings to be sure.
- A review with neither field headings nor keywords shows only its date and the whole comment.
- **The "Feature Review for PI …" line** must be the comment's **first** line. Letter case and spaces do not matter. The whole comment is always shown next to the split, so check it when a section looks wrong.

The Discussions are read with your own PAT (Work Items, Read) and kept only until you reload the page. Tagging struggles and learnings in the app, saving them to Git and recording the Move to next PI decision come in later releases.

**PI Review starts from 21 September 2026.** PI Review and My PI Review offer only PIs that had not ended by that date, and ignore older comments. The Scrum Master or the Tool Owner can move the date on **PI Review → Setup → Review form** (see below).

**The PI review reminder.** When a PI is about to close (by default 10 days before its end) and you still have Features **Not reviewed**, a pop-up says how many are left. **Later** closes it until you open the app again; **Open My PI Review** opens your Features. A notice stays at the top of every page until your last review is written. The Scrum Master or the Tool Owner sets the number of days on **PI Review → Setup → Dates and reminders**.
**The Summary tab.** **Summary** shows the review completion of the PI per person. Filter it by **Person** and **Review**, or use **Reset filters**. The table, the tiles and the charts follow the filters. The app does not remember the filters.
**The PI review reminder.** When a PI is about to close (by default 10 days before its end) and you still have Features **Not reviewed**, a pop-up says how many are left. **Later** closes it until you open the app again; **Open My PI Review** opens your Features. A notice stays at the top of every page until your last review is written. The Scrum Master or the Tool Owner sets the number of days (1–60) on **PI Review → Setup → Review start → Review reminder**.

**The PI Review meeting and moving Features to the next PI.** The Scrum Master or the Tool Owner enters each PI's meeting date on **PI Review → Setup → Dates and reminders** → **Edit meeting dates…** → **Save to Git**. The reminder then runs until the day before the meeting. From the day after the meeting, a pop-up **Move N Features to PI X** offers your Features whose review says **Move to next PI: Yes**. **Move N Features** moves each Feature and its open User Stories to that PI. Nothing moves until you click it. You need the right "Move to another Sprint or PI" and a connection on dev.azure.com.

**The review completion pop-up (Scrum Masters, Admins and Tool Owners).** On the last 3 working days before a PI's PI Review meeting, the pop-up shows the review completion, for example **Review completion for PI 26.4: 68%**, and who has not reviewed yet. **Open PI Review** opens PI Review → **Summary**; **Close** closes it until the next day. It comes once a day. When every Feature is reviewed, it says so once.

#### Write the PI review in the app (from PI 26.4)

Instead of typing the headings yourself, fill in the review form; the app writes the comment in the standard format for you.

1. **Open the form.** Click **Review…** in the Feature's drawer or in its row, or open **My Work → My PI Review**. That page lists only your Features of the PI, with **My review** (Reviewed / Not reviewed). **Reviewed** means your review starts with **"Feature Review for"** the PI chosen in the filter. A review without that heading does not count. A lead with the right "PI Review: post the review of a Feature" can choose another person in **Person**.
2. **Who can post.** The Feature's **assignee** (your work email on the Time Writing connection is the Feature's Assigned To) and the **leads** (Tool Owner, Admin, People Manager — the right "PI Review: post the review of a Feature"). For anyone else the button is greyed out and says why; it is also greyed out with sample data, in View as, without the PAT, or on an on-premises connection (reviews go to dev.azure.com only).
3. **Fill in the paragraphs.** The form keeps its help behind **ⓘ How to fill in** (above the fields: what posting does, which answer is pre-selected and each field's help) and the **ⓘ** next to Preview; point at it or tab to it to read it. One point per line — each line becomes a bullet under its heading; a leading **-**, ***** or **•** is dropped, and numbered lines (**1.**, **2)**) become a numbered list.
   - **Learnings** and **Struggles** — required (write "None" if there are none). **No Learnings** (under Learnings) and **No Struggles** (under Struggles), not ticked, each write "None" in their own field and grey it out; untick to get back what you typed. A review that already says "None" there opens with the box ticked. A field the form setup does not have has no tick box.
   - **Move to next PI** — **Yes** or **No** (**No** is pre-selected). With **Yes**, **Moves to** and **Reason** (optional) appear. Moves to is filled in with the PI after today's PI, from the Azure DevOps dates. A line under it says where the PI came from, or shows a warning when the dates are missing. Change Moves to if needed.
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

   The first line, **"Feature Review for PI 26.4"**, names the reviewed PI. Only a comment with that first line counts as the review of that PI. The form does not post without a known PI. What you type is sent as plain text. If a line looks like a heading, the form asks you to reword it.
5. **Post.** **Post to Azure DevOps** asks you to confirm, then posts the comment as you (your PAT). The result is under **Background jobs** ("Post review · #id"); the Discussion is read again and the columns show the new values. A posted comment cannot be deleted from the app: to correct it, write the review again (or use Edit review…) — the newest comment headed for the PI counts.

**Edit your review (My PI Review, PI Review).** When you have a review for the chosen PI, its row has **Edit review…** in place of Review…. It opens the same form, filled in. Click **Save to Azure DevOps** and confirm: the app replaces that same comment. Only your own review can be edited. If the edit fails, the form opens again with **Post as a new review instead**.

**Convert a review written in the old format (temporary).** A review without the heading "Feature Review for PI …" does not count; the Feature shows **Old format — convert**. In **My Work → My PI Review**, press **Old format (n)**, then **Convert…** on the row. Check the form and press **Save to Azure DevOps**. Only the author of the comment can convert it.

**Write one review for several Features (My PI Review).** Tick the Features in **My Work → My PI Review**. With two or more ticked, the **Actions** heading shows **Update review for 3…**. It opens one pop-up with a row per Feature, filled from each Feature's review. Change any cell, or use the **All Features** row to set a column for every row. The **Result** column says what saving does: **Post**, **Replace**, **Unchanged** or **Blocked**. **Post to 3 Features** runs as one entry under **Background jobs**. **Retry failed (1)** writes only the failed Features again.

**Review the Features of your Epics (Product Owner).** When you are the Product Owner of an Epic (**Admin → PO & Team mapping → Product Owners**), **My Work → My PI Review** shows **Show: Features assigned to me | My Epics (as Product Owner)**. **My Epics** lists the PI's Features of your Epics. **Review…**, **Edit review…** and **Update review for N…** work there too.

**When you close a Feature** (Close in My Tasks [Board], Sprint check or Time Writing), the Close pop-up asks the review questions and **posts the review first, then closes**. If the review cannot be posted, nothing closes: choose **Close without the review** or **Cancel**.

#### Conduct the PI Review meeting (PI Review leads, Scrum Master, Tool Owner)

**Conduct PI Meeting** at the top right of **PI Review** builds the presentation for the PI Review meeting from the reviews of the chosen PI. You see it with the right **PI Review Meeting: conduct** (by default Tool Owner, Admin, Scrum Master and People Manager; since 30 Nov 2026 the Scrum Master also sees PI Review in the menu by default).

In the meeting on screen (**Open PI Meeting** → **Conduct**), **Download HTML** saves a copy in Git only when **Also save a copy to Git** next to it is ticked — it is ticked when the meeting opens; untick it to download the file only. Where no copy can be saved (View as, the synthetic sample, no Git storage, a read-only Git token) the box is unticked and greyed out, and the reason is shown next to it.

1. **Choose the PI** and press **Conduct PI Meeting**. A pop-up shows the Agenda and the teams the deck will use (the same for **Download .pptx** and, with the whole deck, **Open PI Meeting**); press **Continue**. The build runs under **Background jobs** ("PI Review Meeting · PI 26.4"): it reads the Discussions not read yet, builds the slides and downloads the file **PI-Review-Meeting-PI-26.4-<date>-<time>.html**.
2. **A copy is kept in Git** — in the data repository, `pi-review/meetings/PI-26.4/`. In View as, with the synthetic sample, without Git storage or with a read-only Git token the copy is not saved: the **PI Review Meetings** panel says why before you build, and the file is still downloaded. If saving fails, the panel says so; your download is not affected.
3. **Present it.** Open the downloaded file in any browser. → or Space for the next slide, ← back, Home / End for the first and last, **O** (or **Overview**) for all slides. **Print** (or Ctrl+P, "Save as PDF") gives one page per slide.

The slides, in this order: the **title**, the **Summary**, one slide per Feature marked **Discuss during Meeting**, the other reviewed Features by Epic, the Features **not reviewed**, then the **Themes** (all Learnings, then all Struggles).

**The default deck** (PIR-281…PIR-294) is for a team that never saved its Meeting presentation: **Title**, **Agenda**, then per team its **divider** and **Releases** slide, **Closure**, **Topics for discussion**, **Tools**, **Risks**, **Improvements**, **AI initiatives**, the **Per-Epic slides** and the **Action list**. The other slide kinds are hidden; tick **Show** in **Edit meeting presentation…** to add them. A team with a saved setup can choose **Use the default flow** and **Save to Git**.

**Add an action from any slide** (PIR-289): in **Conduct**, **＋ Add action…** under each slide adds an item to the **Action list** slide. **Save actions to Git** saves the list.

**The executive slides** follow the Summary: **Executive summary**, **Review completion per Epic**, **PI-over-PI trend**, **Repeat carry-overs**, **Topics for discussion**, **Releases in the PI**, **Hours per Epic** with **Utilization**, **Trends, peaks and spikes** and **Long-running Features**. A value the app cannot work out shows **—** with the reason. While presenting, click a column header to sort a table.

**Set up the presentation** (Scrum Master, Tool Owner): **PI Review → Setup → Meeting presentation → Edit meeting presentation…**. Set the title slide, the footer, the team name, the colour, the Epic order and the settings of the executive slides. Under **Releases per team** choose the streams of each team. Under **Per-Epic slides** add a slide for an Epic with **＋ Add Per-Epic slide…**. **Save to Git**: every meeting built afterwards uses it. The teams are set in **PI Review → Setup → Teams → Edit teams…**. IDs: PIR-284, PIR-285, PIR-290, PIR-291.

**The Feature slide of the team's PowerPoint template** (PIR-196, PIR-197). Slide 3 of the template is the Feature slide. It can use the placeholders of the **Template placeholders** table, such as **{FeatureDescription}**, **{DefinitionOfDone}**, **{ExpectedStatusAtPIClosure}** and **{ReasonForNotCompletingFeature}**. On the title slide, **{ScrumMaster}** names the people with the Scrum Master role. Upload the template, then use **PI Review → Download .pptx**.

The file is a **snapshot**: reviews written after you built it are not in it. Build it again just before the meeting. The **PI Review Meetings** panel lists the saved meetings: **Download** saves one; **Open** shows it in a new tab.

#### Present the meeting: Open PI Meeting, slides and the PowerPoint template

**Open PI Meeting** on PI Review (on My PI Review: **Preview My PI Presentation**) shows the meeting in the app. **Review** is for everyone and is look only: a Team Member or Product Owner sees only the sections of their own Features. **Conduct** needs the right **PI Review Meeting: conduct**.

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
2. Go to a question slide and type its **Action** in the box under it. On **Focus areas for the next PI**, type up to three focus areas. On the **Action list**, choose **＋ Add action…**. Under **Risks**, **Record risk…** records a risk. Under **Improvements and AI initiatives**, use **Create Feature…** or **Record improvement…**.
3. Press **Save actions to Git**. The actions are kept for the PI in `pi-review-testing/PI-<pi>.json` (display names only) and everyone sees them the next time the meeting is opened or built. If someone else saved actions meanwhile, both are kept.
4. To move or hide an action slide, use **Arrange slides** (each action slide is a row with the pill **Action**) and **Save arrangement to Git**.

- **Conduct PI Meeting**, **Download .pptx** and the downloads in Conduct hold the action slides; the HTML copy in Git holds them too.
- In **Review**, and for everyone without the right, the action slides are read only. A deck of your own slides only (My PI Review) has no action slides.
- With the synthetic sample or without Git storage, the action slides say that the actions were not read, and **Save actions to Git** says why it is disabled.
- **PI Review Testing**, the preview page where the actions were first tried, is retired. What was saved there shows in the meeting.

**The team's PowerPoint template** (Scrum Master, Tool Owner)

1. Open **PI Review → Setup → PowerPoint template**.
2. Choose **Upload template…** and pick the .pptx. Its first three slides are the Title, the person divider and the Feature slide; with more than three slides, its last slide is the closing slide. **Download built-in template** gives the built-in layout as a start.
3. Read the **Template check**. For each template slide it lists the text boxes, table cells, paragraphs with text, the **Placeholders recognised** and the **Unknown placeholders**. A slide without text is named in a warning.

The template is kept in the Git data repository, never in the app. **Replace template…** uploads a newer one; **Remove template** goes back to the built-in look (saved meetings keep theirs). Pictures, objects, video and audio linked to a web address or a file path are removed from every deck, so opening it fetches nothing.

#### Change the review form (Scrum Master, Tool Owner)

The fields of the review form are a shared setup: when the review changes, the Scrum Master or the Tool Owner changes the form in the app, and everyone's next review uses it.

1. **Open it.** **PI Review → Setup → Review form**, or the **⚙** button at the top right of **My PI Review** or **PI Review**. You need the right "PI Review: set up the review form" (Scrum Master and Tool Owner by default). You see each field of the form in use. Without a setup in Git it says *The built-in form*.
2. **Edit form…** opens the editor. For each field set the **Name**, **Type**, **Required**, the **Heading in the comment**, the **Default**, a **Help text** and the options. **＋ Add field** adds one (at most 15). **Use the built-in form** starts again. The **Comment preview** shows the result.
3. **Move to next PI** keeps its behaviour, so its name, type and options are locked. You can change its heading, default and help. **{REVIEWED PI}** in a heading is where the reviewed PI is written.
4. **Save to Git.** The form is checked first: a heading that is empty, used twice, or already read as another field (for example "Issues" or "What went wrong" is read as Struggles, so older reviews would land in the wrong column) is refused, and a review written with every field must read back exactly. The result is in **Background jobs** ("PI Review form · Save to Git").

**PI Review start date (locked).** The tab **Dates and reminders** shows the date PI Review starts from (21 September 2026 unless another date was saved before 14 Dec 2026), read-only and marked **Locked**: nobody can change it in the app. PIs that ended before the date are not offered, and comments written before it are ignored.

PI Review reads your headings and still the built-in ones and the earlier formats, so older reviews keep their columns; each field you add is a column of its own in PI Review. **Edit form…** is greyed out, with the reason next to it, in View as (an Admin viewing as a Scrum Master sees the ⚙ and the page, read only), with the synthetic sample and without Git storage.

### Team Capacity

**Data Insights → Team Capacity** shows each member's capacity, planned work and actual work for one month.

The page has tabs. **Team members** is the first: the table described in the steps below. After it come Team overview's tabs: **Workload** (Team overview's Capacity and workload), **Streams**, **Plan quality**, **Old Calculation** and **Definitions**. Each of these works as on Team overview, with its own **Year**, **Quarter** and **Month** and filters at the top of the tab.

1. Choose the month in the top bar. To see a longer period, choose **Show: PI** (pick the PI) or **Show: Date range** (From and To) on the page's row; **Selected month** goes back to the top-bar month. For a PI or a Date range every figure is the sum of the months of the period. Whole months only: a month only partly in a Date range is left out (Time Writing books hours per month), and the line under the period names the months counted and the days left out; a range without a whole month counts nothing. Utilization and the statuses are worked out again from the sums. Your choice is kept in this browser.
2. Narrow the team with **Region**, **Role** or **Team member**, the work with **Stream** (the capacity stays each member's own), and the rows with **Status**. **Reset filters** clears them.
3. Read **Team workload**. It opens grouped by **Role**, then by **Region**, each group with its subtotals. Change the grouping with **Group by** on the filters' line, after Reset filters; your choice (also no grouping) is kept, and **Reset layout** goes back to Role and Region.
4. Choose one member to see their Time Writing Tasks of the month.

The Product owner filter is gone (v15.22.0): use **Stream**.

**Plan status and Actual status.** Each member has two status columns:

- **Plan status** — **Planning not completed**, **Overloaded**, **Balanced**, **Capacity** or **No capacity**, from the planned work against the available hours.
- **Actual status** — **Actuals not completed**, **Overloaded**, **Balanced**, **Capacity** or **No capacity**, from the actual work against the available hours.

The **Status** filter offers both, for example **Plan: Planning not completed** or **Actual: Overloaded**; Group by and Export offer both too.

**Ad-hoc plan and actual.** The tiles **Ad-hoc plan (h)** and **Ad-hoc actual (h)** show the hours of Tasks added after the month's planning lock, with their share. Team workload has the same four columns per member, and Export includes them.

**Actual hours highlighted.** The **Actual work (h)**, **Actual utilization (%)** and **Actual free (h)** cells are tinted by their band (red or green), and amber when actuals are not completed. The **Actual work (h)** tile is tinted the same way for the team.

Example: 20 weekdays at 8 h is 160 h. Less 8 h regional holiday and 16 h standard deductions, 136 h are left. An 8 h PTO plan lowers it to 128 h. In **Admin → Capacity & time → Capacity**, **Edit…** on **Standard deductions** sets the monthly hours for travel, breaks and meetings.

**Counted from** shows the day each member's capacity starts. When a joiner's date is saved under another name, Team Capacity warns "Dates saved for names with no work in Azure DevOps: …". Choose **Same person as…**, pick the person's Azure DevOps name and **Link to {name}**. You need *Edit people*.

**Who is listed.** Team workload lists everyone in the team for the month, also members with no time written yet. It leaves out people marked **Not part of the team**, roles not counted, and people not employed in the month.

**Planning not completed and Actuals not completed.** A member whose planned work is below 50 % of their available hours shows **Planning not completed**. In the last week of the month, a member whose actual work is below 50 % of their plan shows **Actuals not completed**. Set both shares in the Utilization bands. Choose **Status → Plan: Planning not completed** to see only them.

**Months before the Historical hours cut-off.** A month before the cut-off shows the imported hours (Admin → Data & history → Historical hours) instead of Azure DevOps. Nothing is counted twice. From the cut-off month on, only Azure DevOps counts.

**Charts on Team Capacity.** Under the table, **Insights** shows charts over the table's rows, with its filters. The Tool Owner (or a role allowed to build dashboards) adds one with **＋ Add chart…** — e.g. a bar chart of *Planned work (h)* by *Team member* — and **Arrange on the page** moves (drag ⠿) and sizes (the corner) them for everyone; **Done arranging** ends it. Each chart's **⋯** edits, moves or removes it.

**Tabs on Team Capacity.** The Tool Owner and the co-owners of Team Capacity can add tabs: **⋯ → ＋ Add tab…**, give a name and choose the type (a table, Insights or a dashboard). The tab shows after Team Capacity's own content. **⋯ → Tabs…** renames, reorders or removes tabs. Only the Tool Owner names the co-owners, with **⋯ → Co-owners…**. Others see the tabs but cannot change them.

### Backlog Health

**Data & governance → Backlog Health** lists what needs attention in the backlog, for everyone:

- **In older Sprints** — open work whose Sprint has ended.
- **Features without DoD** — Features whose Description does not mention a DoD.
- **Unassigned** — open work nobody is assigned to.

![Backlog Health](user-guide/images/backlog-health.png)

Each tab has its own **Column options**, sorting by a column heading, filters for State, Iteration Path and person, and **Export**. **Export all lists** writes all three into one file.

**Fix Time Writing titles…** (top right; needs "Edit the fields of a work item") finds Time Writing stories and Tasks still named after an old Feature title, and lists them. **Rename n items** renames the ticked ones in the background (BKL-36, CON-144).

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

**Co-owners of a page** [REC-29…REC-31]. The Tool Owner names the co-owners of **Risks**, **Improvements** or **AI Initiatives**: on the page, open **⋯ → Page rights…**, tick the people under **Co-owners** and choose **Save to Git**. The pop-up is the one of an added page: the Owner is the Tool Owner, and everyone who sees the page contributes. A co-owner may open it too and name more co-owners [PGR-11]. A co-owner changes, closes, reopens, removes and moves **anyone's** entry on that page and sets up its Insights, as the people with the right in Role rights do. Everyone who sees the page still records their own entries.

**An entry and its History** [REC-32…REC-35]. Click a row (or press Enter on it) to open the entry on the right: who recorded it and when, every field, and its **History** — each saved change with who made it, when, and each field's old and new value, newest first, as on an On-Demand page. **Edit** opens Change…; **Remove …** removes it. The History is kept in Git beside the entries (for example `risks/risks-history.json`); changes made before this version have none (LIM-791).

## Release Details

### Release pages per stream

**Release Details** has one page per stream: **Digital Platform**, **Clinical Platform**, **Interoperability**, **Content / Model Releases** and **Tool Validations** from Azure DevOps Server (Content / Model Releases adds the model releases of the Service Platform Windchill export, below), and **Service Platform** and **IEN (Capabilities)** (key ECP) from Windchill exports. The menu lists them in one list from A to Z. A stream that is not set up yet shows **＋** in the menu and leads to its setup.

**Interoperability is counted by document titles** (QV-104, QV-36). Each document's Title gives its release. A release is **Completed** in the month its Release Notes or Verification Report is signed, and **Supported** in the month its Release Plan, Release Notes or Verification Report is signed (LIM-711).

**Stream names** (STR-11…STR-14). DP, CP and IOCC are shown as **Digital Platform**, **Clinical Platform** and **Interoperability**. Only the shown name changed: the short names are still the keys. Name a connection "DP …", not "Digital Platform …", to make it the stream's. The built-in source of Tool Validations is shown as **Tool List [TFS]** (TVL-57).

**Service Platform** (STR-15). The Windchill stream **S&S IT** is shown as **Service Platform**. "S&S IT" is still its key: name an export "S&S IT …" to make it the stream's.

Every Release page looks the same, top to bottom:

1. The **source bar** — on the right, **Show: Selected month / PI / Date range / All months** (see *Release pages by PI or by dates* below), **↻** to refresh or import, and **⋯**. The first line of **⋯** says where the data comes from and when it was fetched or imported; then Load from Git, Connection settings, Remove, and **About this source…** for the details of the data (month filter, items fetched, Digital Platform's milestone names).
2. The **counts** of the header month — **Releases in <month>**, **Completed**, **Supported** — with **What was counted** (with PI or Date range: of that period).
3. Two tabs: **Releases** and **Source data** (the raw rows, with search and Export).
4. The **Releases** table: Release name (▸ opens its documents), Release, the date, Documents, the stream's own columns, the Time Writing Feature with its planned and booked hours, and the **QMS-0025 match**. The columns from the **QMS-0025** board share one soft tint.

**Release pages by PI or by dates.** **Show** offers **PI** and **Date range** besides Selected month and All months (QV-84…QV-86), the same controls as Pulse Check:

- **Date range** — it starts as the header month; change **From** and **To** (both days count, at most 3 years). Each stream counts by its own date, as a UTC day.
- **PI** — pick a PI (its dates beside its name). It counts the PI's **months** (each month whose 15th day is inside the PI), as the PI deck and Pulse Check do; **Use the PI's dates** switches to a Date range over its exact days. The PIs come from the Time Writing iteration tree, read with your own PAT only while PI is chosen; without it the page says why and shows the selected month.
- The tiles read **Releases in {PI}** or **Releases in {From – To}**, and they, the **Releases** table and its **Counted as** column follow the period — the same numbers as Pulse Check for the same period. **What was counted** names the period and its rule. Counts an Admin entered for a month are not part of a period; **All months** still shows the header month's tiles.
- Your choice is remembered for each page in this browser; **Selected month** is the default. The **Tool Validations** page keeps the header month (its Current Month Status).

**Create Feature** on a release without a match opens the New Feature form, titled for that release. Load the QMS-0025 board first.

**Create Features** (Digital Platform, Interoperability and Content / Model Releases) creates a Feature for each ticked release under the stream's **bulk creation Epic**. Digital Platform also sets each Feature's Start and Target dates. Until an Epic is mapped, the button is disabled and says why; **Open Bulk creation Epics** takes you to the setting.

**Content / Model Releases.** The stream earlier called Content. Connections, Epics, naming patterns and Monthly pack lines set up for "Content" keep working: "Content" is still its stored name. Besides its Azure DevOps releases it counts the **model releases** filed in the **Service Platform Windchill export** (the export named "S&S IT"):

- The Tool Owner sets the **Folder level** and up to 20 **Folder names** in **Admin → Streams → Stream mapping**, on the row **Content / Model Releases · Model releases from Windchill** → **Edit…**. A name matches only as a whole name. Without a name the stream reads Azure DevOps only.
- Each **model folder** directly inside a group folder is a release; a sub folder of it (e.g. "1.0", "v2.0") is its release number ("v2.0" and "2.0" are the same). A release counts once, however many documents it holds, with its newest document's date. A document lying directly in a group folder is listed as "not a release".
- **Release folder** (same dialog): how many folders below the group folder the release folder is (1 by default). Choose **2 folders below the group folder** when a grouping folder sits between them. When no release is counted, the page says which setting would count more.
- The **Releases** table lists both kinds in one table with a **Source** column (Azure DevOps or Windchill) and a **Group** column; the tab **Windchill documents** lists the counted export rows. The count (and Pulse Check, the Dashboard and the Monthly pack) adds both, each release once. These documents no longer count for Service Platform.
- New Features are titled with the release name (and number) only, e.g. "Model X 1.0"; Features already titled "Content | …" still match at 100 %.
- When the Service Platform export is not imported, or none of its documents is in the group folders, the page says so above the table.

**Several sources under one stream.** A stream read from Azure DevOps can count releases from more than its own connection — for example Content / Model Releases from its Azure DevOps query **and** a Windchill export or a file uploaded by hand.

- The Tool Owner opens **Admin → Streams → Stream mapping**, the stream's **⋯** → **Further sources…**. **＋ Add source**, then for each source its **Kind** — **Azure DevOps** (a connection, with the **Release rule** its documents are named by), **Windchill** (an imported export) or **Manual upload** (a CSV file uploaded on **Release Details → Import Windchill export**; only a file counts) — and its name. **Save**. Each source is then a row under the stream: **Found**, or **Not found** with why (a source not found counts nothing).
- The stream's own connection or export stays its first source; a stream without further sources counts as before.
- **The counts are added up**: Completed (and Supported, where the stream counts Supported Releases) are the sum over the sources, on Pulse Check, in Download (Excel), the Monthly pack, My dashboard and PI Review.
- **A release counts once**: a release already found in an earlier source of the stream — the same name and release number, "v2.0.0" being "2.0" — is not counted again.
- **Where each release came from**: the Counted releases table and Download (Excel) name the **Source**; the workbook adds **Source type** (Azure DevOps, Windchill, Manual upload).
- The stream's menu entry and Release page open its first source; open a further source as before — a connection as its own view, an export or upload under Release Details.
- A source that another stream also reads is marked "also counted under …": both streams count it, and All streams counts it twice.

**The QE of each release: the QE page** (Digital Platform and Interoperability). The Digital Platform table's **QE** column and the QE pre-filled on each row of Create Features come from an **On-Demand Table page** — the team's **Resource Mapping** page, or any other. Set it once per bulk Epic (roles allowed to edit the shared Feature setup): **Admin → Feature setup → Setup per Epic → the Digital Platform or Interoperability bulk Epic**, under User Stories:

1. **QE from page** — the page named *Resource Mapping* is already chosen ("Default: …"); pick another page if needed.
2. **Column with the Platform / Product** — the column that names the product (Digital Platform: the release's PsName, else its Program; Interoperability: the release name).
3. **Column with the QE** — a Text or Dropdown column; with a built-in list, the person's name as the list shows it now.
4. **Column with the Possible QE** (Digital Platform, optional) — fills the table's **Possible QEs** column. Not set: that column stays empty.
5. **Save to Git**.

The columns are remembered by their id, so renaming a column on the page keeps the setup. A row whose product is not on the page says *"no QE on the QE page for this product"*; pick the person in its drop-down and it is created. If the setup still shows *"The old QE Mapping columns (…) need choosing again on the QE page."*, it was set up for the removed QE Mapping: choose the page and its columns again.

*DPF-02, DPF-03, EPS-09*

#### Digital Platform milestone Sprints

Each Digital Platform release has milestone User Stories under its Feature on the QMS-0025 board: "PRD : Review of Deliverables (…)", "SFV : …", "DT : …" and one or more "IQOQ : …". The app can keep their Sprint and State for you. It is a **preview and Off by default**: while it is Off nothing is written and you only see what would be done.

**What it does when it is On**

- **PRD, SFV, DT.** When the milestone is **Done** in the Digital Platform query, its User Story moves to the Sprint that holds the done day, and then closes. Without a usable date or Sprint, the story closes where it is.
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

**Who it runs for.** Once switched On, it runs by itself when a person opens the app whose roles allow the three needed rights (by default Tool Owner and Admin). It uses that person's PAT. The result is in **Background jobs** ("Digital Platform milestone Sprints").

**When did it run, when does it run next?** The panel **Admin → Streams → Bulk creation → Digital Platform milestone Sprints** shows two rows for **this computer**:

- **Last run on this computer** — when the job last ran in this browser, who was signed in and its result. **Show in Background jobs →** opens the job's entry.
- **Next run on this computer** — for example "Already checked today on this computer — next at the first fetch tomorrow", "At the next fetch of the Digital Platform and Time Writing data (today not checked yet)" or "Not on this computer: Automatic updates are Off" (or the missing right, View as, the sample, no PAT, an on-premises Time Writing connection).

Both are of this computer only: other people's runs are not shown, and nothing is saved to Git or a backup.

To switch it on or off, see [Streams and added streams](#streams-and-added-streams).

*DMS-01…DMS-23*

**Release Classification from the release number** (Digital Platform and Interoperability). The Releases table shows **Release name**, **Version** and **Release Classification (detected)**. The Create Features pop-up fills in the classification; change any row before creating. To set the rules, go to **Admin → Feature setup → Setup per Epic**, choose the bulk Epic, and tick for each value the part of the release number that changes for it. **Fill with the usual rules** proposes them. Save to Git.

### Formula columns in a view's table and in the Releases table

Add a column that the app **computes for each row** to the **Source data** table of an Azure DevOps view (QMS-0025, a stream's query output, another view) or to the **Releases** table of a stream's Release page (QFC-01…QFC-18). It is the same **Formula column** as in an On-Demand table (see *Formula columns* below), with the same language — `[Column name]`, `+ − * /`, `IF`, `TODAY()`, `EDATE`, `DATEDIF` and the other date functions — so a formula works in both.

1. Open the table's **Column options** and choose **Formula columns…** (it opens on top of Column options; close Column options afterwards with **Apply** or **Cancel**). You need the right to set up table defaults (the right of *Save view for everyone*); without it you can read the formulas but not change them, and the button says why.
2. **Add**: give the column a **Name**, an optional **Description**, and type the **Formula**. Click a column to insert `[Name]`; the **preview** shows the first 3 rows. Up to **10** formula columns per table and 500 characters per formula. A text that looks like an e-mail or a token is refused (QFC-18).
3. **Save to Git**. Everyone sees the column — after the next start or **Load from Git** — after the table's own columns, with the mark **ƒx** and, behind ⓘ, its description and formula. It is **never** written to Azure DevOps and never changes the query.

What a formula can use:

| Table | Numbers | Dates | Text |
| --- | --- | --- | --- |
| Source data | a column whose filled values are all numbers | a column whose filled values are all dates (the date as the table shows it) | everything else: State, Title, a person (by name), Tags, an empty column |
| Releases | Documents, Planned (h), Booked (h) | Approved | Release name, Release, Type of Release, Time Writing Feature, QMS-0025 match |

Examples: `=[Closed Date] - [Created Date]` (days from creation to closing), `=IF([State] = "Closed", "Done", "Open")`, `=[Booked (h)] - [Planned (h)]` on Releases, `=EDATE([Approved], 12)`.

**Look up a value in an On-Demand page** (QFC-19), such as the QE in *Resource Mapping*:

- `=XLOOKUP([PsName], "Resource Mapping", "Platform", "QE", "")` — finds PsName in the page's column *Platform* and gives *QE*; the last part is shown when it is not found (leave it out for **—**).
- `=VLOOKUP([PsName], "Resource Mapping", 2, FALSE)` — finds PsName in the page's **first** column and gives its column 2 (or `"QE"` instead of the number).

Write the page and its columns in double quotes, as they are named. The whole value must be the same; upper and lower case and extra spaces do not matter. With several rows, the first one counts. After a rename, correct the formula: a warning names what is missing. They work the same in the Formula columns of On-Demand pages.

A row that cannot be computed shows **—**; point at it to see why. An invalid formula or a duplicate name is refused. A formula whose column was removed shows a warning.

The column can be **sorted**, searched and **exported**. It is not a field in Insights or the dashboards (LIM-588). An older app version does not show it (LIM-587).

### Windchill exports

A Windchill search exported to CSV becomes a Release page.

1. Choose **Import Windchill export** (or **＋ Service Platform** / **＋ IEN (Capabilities)** for a stream without its export yet; they name the export by its key, "S&S IT" or "ECP").
2. Choose the CSV file. The page lists the unique releases read from the **Location** folders (or else the document names), each with its documents.
3. Use **All months** (next to ↻) to see every release, not only those of the header month.
4. To update the page with a newer export, choose **⋯ → Upload latest export…** (or ↻) and pick the new CSV: the same page keeps its name and setup.

![An imported Windchill export (made-up file)](user-guide/images/windchill.png)

The import is saved to Git so the team sees it; **Load from Git** reads the team's latest one. Pulse Check counts the releases per stream.

### Tool Validations: master list and expiry

The **Tool Validations** page has these tabs:

- **Expiry list** — opens first: the table of the tools that are overdue, due soon or without a due date, with **Expiring in the next … days**, the Status filter — **Overdue (n)**, **Due soon (n)**, **No due date (n)**, the counts — and the search on its line of controls; what each count means, the window's last day and the highlight colours are in its **ⓘ Info** (TVL-64). The Status filter starts on **Overdue**; choose **All** to see every tool, and **Reset filters** comes back to Overdue (TVL-65).
- **Master list** — every tool, with the team's **columns**, filters, **Filter by column**, **Group by**, **Column options** and **Export** (TVL-64). Tools come from the sources only. Next to Tool and Version: **ID**, **Used by**, **Validated**, **Type** and **Current Month Status** (**Completed**, **Supported**, both, or empty).
- **Tool List [TFS]** — two sub tabs: **Table** (opens first) shows the Tool Validations query's rows, with every column the query selects, in its order — before a fetch it says to fetch the query with **↻** —, and **Source** shows what the query reads and its mapping and merge state.
- **Validation Documents [TFS]** — only when Tool Validations reads two queries (see *Tool Validations from two queries* below): every signed document, with the same two sub tabs **Table** and **Source** (the Signed documents query it reads, its rows and when fetched).
- **One tab for each other source** — every source added under **Setup → Sources** has its own tab, named after it. Inside, a switch chooses the view. For a **Tool List** source (an Azure DevOps query, a Windchill export or a manual list) it reads **Preview before merge · Source Mapping**: **Preview before merge** shows its rows as the app reads them, each **Merged** or **Not merged yet**, with **Merge into master list…** to merge them now; **Source Mapping** shows its mapping, with **Edit mapping…**, **Merge into master list…** and **Remove…**. A **Validation Documents** source never merges: its switch reads **Table · Source** (TVL-88).
- **Working Page** — a manual list whose table page is one of your team's tabs has that page as the first view of its own tab: **Working Page · Preview before merge · Source Mapping**. Enter the rows on Working Page, then check them on Preview before merge (TVL-87).
- **Your team's own tabs** — tabs the Tool Owner and the list's co-owners add under **Setup → Tabs**: a Table, a Table + Insights or an On-Demand Dashboard, in the order they set.
- **Setup** — last: **Columns** (**＋ Add column…**, and per column **←**, **→**, **Edit…** and **Remove**), **Sources** (**＋ Add source…**, and per source **Edit mapping…**, **Merge into master list…** and **Remove**), **Tabs** (**＋ Add tab…**, and per tab **←**, **→**, **Rename…** and **Remove…**), **Team settings** (**Edit…**) and **Due date highlights** (**Edit…**). Everyone sees it; those who may not change it see the buttons greyed out with the reason.

There is no Releases table: the month's tools are the master list's Current Month Status. The page remembers the last tab you chose in this browser tab (a tab kept from the former **Azure** tab opens **Tool List [TFS]**; one kept from a source's tab opens that source; one kept from the former **Tool List [Other Source]** tab opens the source you had open there).

The master list keeps every tool the team has validated in Git; a tool stays listed after it leaves its source and is marked **Not in source now**.

**See what is due**

1. Open **Release Details → Tool Validations**: the **Expiry list** tab opens first.
2. The tiles count the tools **Overdue**, **Due in the next N days** and with **No due date**. The table lists them in that order, with the days left.
3. Change **Expiring in the next … days** to look further or nearer. The window is yours and is kept for you; **Use the team default** goes back to the team's window (60 days unless changed). The Tool Owner and the list's co-owners can make the window shown the team's with **Set … days as team default** (saved to Git); for everyone else the button is greyed out with the reason.
4. **Export** writes the list to Excel or CSV.

The due date is the source's due date, or the validation date plus the validity period. A tool with no validity period is valid for **24 months** by default. Only a tool without a validation date has **No due date**.

A tool from **Azure DevOps** is validated on its **completion date** (by default **Changed Date**; set it in **Admin → Streams → Stream mapping → Tool Validations queries → Completion date**). With Changed Date, a later edit of the work item moves both dates; choose a date field that is set once to avoid that.

**Keep the master list (Tool Owner and the list's co-owners)**

1. Fetch the Tool Validations query (**↻**): its tools join the master list by themselves. The tools of the other sources join when their data changes. A tool gone from a source is never removed by itself; use **Merge into master list…** for that. A source whose mapping is still **Guessed** waits until you save the mapping.
2. Tools come **from the sources only**. For a tool validated elsewhere, add a row to a manual list and merge it. On **Master list**, **Edit** corrects a tool's dates or notes and **Remove** takes it off the list. A tool from **Azure DevOps** is changed there; only **Edit notes…** works on it.
3. On **Setup**, under **Sources**, **＋ Add source…** adds an Azure DevOps query, a Windchill export or a table page. Choose the **Category**: **Tool List** (its tools go into the master list) or **Validation Documents** (listed on its own tab). **Remove** asks first and names the tools only that source holds.
4. For a Tool List, check **Edit mapping…**: which column gives the tool name, version and dates. Guesses are marked **Guessed** until you save. You also change the category there.
5. Open the source's tab: **Table** shows its rows, **Source** shows whether it is merged. **Merge into master list…** shows what changes, then saves it to Git.
6. **Setup → Team settings → Edit…** sets the team's window (also possible on the Expiry list, see above) and names the list's co-owners (a Tool Owner names them).

**Choose the master list's columns (Tool Owner and the list's co-owners)**

1. The master list starts with **Tool ID, Tool Name, Intended Use, Is Tool Validated, Validation Status, AI Tool?, Last Validation Date, Frequency of Validation, Upcoming PRR** and **Source**. **Version** is hidden at first. **Validation Status**, **Upcoming PRR** and **Source** are calculated. No column is a list of values at first (LIM-660).
2. Open **Setup → Columns**. **＋ Add column…** asks the name and the type: text, list of values, date, number or calculated. **Edit…** renames, shows, hides or changes a column; **←** and **→** reorder; **Remove** asks first. Up to 30 columns.
3. **Remove the value lists…** (Setup → Columns) makes every list column a text column for everyone (LIM-681). A list column you add offers its own values. A source value not in the list shows a **Not in list** mark. Under **Aliases** you can say which list value a source value stands for.
4. **Upcoming PRR** is Last Validation Date + Frequency of Validation (months). **Validation Status** is **Overdue**, **Due soon** or **Later**. A tool with no validation date shows **Validation In-Progress** (from Tool List [TFS]) or **Need Info** (TVL-60). A status you type in **Edit** replaces the calculated one; clear it to calculate again (TVL-63).
5. In **Edit mapping…** of each source, choose which of its columns fills each of your text, list, date and number columns (a calculated column is never offered: the app works it out; a mapping saved for one before is dropped at the next save); the guesses are marked **Guessed** until you save. **Export** writes the columns shown, and a dashboard block over **Tool Validations master list** can use every column.
6. The columns are kept in `tool-validations.json` as schema 2. **An older app version cannot read the list any more.** Update every installed app (LIM-583).

**Highlight tools by due date**

The **Master list** and the **Expiry list** tint each row by how soon the tool is due, and name the band in the **Due date** cell. By default: overdue or due today red, within 30 days amber, within 90 days yellow.

1. Open **Setup**: **Due date highlights** shows the bands and how many tools fall in each now.
2. Choose **Edit…** (Tool Owner and the list's co-owners). Each band has **Due within (days)** (0 = overdue or due today) and a **Colour**; **Remove** takes a band away and **＋ Add band** adds one (up to 10). When a tool fits several bands, the one with the fewest days wins.
3. Choose **Save to Git**. Everyone sees the same bands. Removing every band turns the highlighting off.

**Add a tab of your own (Tool Owner and the list's co-owners)**

1. Open **Setup** and, under **Tabs**, choose **＋ Add tab…**.
2. Tick the **Page type** — **Table (Build your own)** (a table you set up yourself), **Table (Query)** (the rows of an Azure DevOps query), either of them with **Insights** (an Insights tab of charts), or **Dashboard** alone (tiles and charts over table pages, the master list and the expiry list) — give it a name and choose **Add tab**. The tab appears before Setup.
3. Open the tab: set up the table (**Set up columns…**, **＋ Add row**) or the dashboard (**＋ Add block…**) as on any other On-Demand page. For a chart of the tools, choose the data source **Tool Validations master list** or **Tool Validations expiry list** — for example a bar chart of the tools by **Status** (Overdue, Due soon, No due date, OK; due soon is within the team default window).
4. Under **Setup → Tabs**, **←** and **→** move a tab, **Rename…** renames it, and **Remove…** asks first: the page is **kept in Git, hidden** — or, for a Tool Owner, **deleted with its data**.
5. To bring back a page that is hidden — one kept when its tab was removed, or one left behind when an older app version dropped the tabs — choose **＋ Add existing page as tab…** under **Setup → Tabs**, pick the page, keep or change its name and choose **Add tab**. Its rows or blocks are there again.

**Who may edit the tab pages.** The list's co-owners (Setup → Team settings) become co-owners of each tab's page. The **Tabs** panel says when a page is not in line, with **Write the co-owners to the tab pages**.

**Status on a dashboard.** Status (Overdue, Due soon, No due date, OK) and Days left on a dashboard use the **team default window**, the same for everyone. To leave them out of a block, untick **Show expiry status** in the block's pop-up (under the data source); the block then counts the same tools without them.

These tabs are pages of their own in Git, but they are not in the menu, on Home or in search: they live on the Tool Validations page only (Admin → Pages & reports → Menu groups & pages lists them as hidden, **Tab of Tool Validations**). Everyone else reads them.

Everyone else sees every tab read only; the buttons say why they are greyed out. The month's counts count the master list's tools by their Current Month Status. Check the columns **ID**, **Used by**, **Validated** and **Type** in **Setup → Edit mapping…** of the Tool Validations query.

**Count tool validations from two queries (Tool Owner)**

Tool Validations can read two Azure DevOps queries: the **Tool List** query (the Tools query: one row per tool — the only one that feeds the master list) and the **Validation Documents** query (the Signed documents query: (one row per document, with a **Parent** column holding the tool's work item ID and the approver slots, as Clinical Platform's documents have).

1. Open **Admin → Streams → Stream mapping**. The **Tool Validations** row is the Tool List query; on the row **Tool Validations · Validation Documents** choose **Add query**, enter the server, project and the documents query. **Add query** asks the **Category** — Tool List or Validation Documents —, pre-selected from the query's name or columns: check it (a category another connection already has is greyed out), then **Save and refresh data**. Your choice is kept in Tool Validations queries.
2. Under **Tool Validations queries** check that one connection shows **Tool List** and the other **Validation Documents**. If the app took the wrong one, choose the **Validation Documents query** yourself; **None — one query** counts as before.
3. Choose the **Completion date (Completed)**: **Changed Date** (the last updated date) is the default, but it moves whenever someone edits the tool, so pick a date column of the Tools query that is set once, if there is one. Save the change to Git with the bar above.
4. Open **Release Details → Tool Validations** for the month's counts: **Validations in {Month}**, **Completed** and **Supported** (TVL-64). **Completed** counts the tools completed in the month; **Supported** the tools with a document signed by a Quality role in the month. The tab **Tool List [TFS]** shows the Tools query, and **Validation Documents [TFS]** every document of the Signed documents query. A document whose Parent is not in the Tools query is marked **Not in Tool List (Azure)** and is not counted.

Pulse Check (with its year-over-year cumulative chart) and the Monthly pack show the same numbers, counted from the master list; Pulse Check's Tool Validations quadrant lists the tools with their ID and status. With only one Tool Validations connection there is no Validation Documents [TFS] tab, and a tool is Supported when it has a document in the month.

**If the master list says nothing was merged.** The master list remembers which connection its Tool List is. When the Tool Validations query is read from another connection — the Tool List connection was renamed or removed, or another connection took its role — the app merges nothing and writes nothing to Git, so no tool is marked *Not in source now* or removed, and a notice on the **Master list** and under **Setup → Sources** names both connections.

1. If the Tool List connection was renamed: open **Admin → Streams → Stream mapping**, **Edit** it and give it a name that starts with **Tool Validations** again; then check under **Tool Validations queries** that it shows **Tool List**.
2. If the connection named in the notice really is the new Tool List: a Tool Owner or co-owner chooses **Use this connection as the Tool List…**, checks the preview (tools added, updated, marked *Not in source now*, removed) and confirms. **Cancel** changes nothing.

A list saved before this version has no remembered connection yet: it is merged by itself as long as the fetched data still holds every tool of the list; otherwise the same notice asks a Tool Owner or co-owner to check it.

## My Playground

**My Playground** is a menu group of pages of your own: only you see them — not the Tool Owner, not someone viewing the app as you. Everyone has it.

1. In the menu, under **My Playground**, choose **＋ Add page** (or the group's **⋯**).
2. Tick the page type: **Table (Build your own)** (you can **Start from a file**) or **Table (Query)** (an Azure DevOps query read with your own PAT), with **Insights** if you want charts. A Dashboard is not offered here.
3. Enter a name and choose **Add page**. The page opens; set it up as any On-Demand page.

Your pages are saved to your own file in Git (`my-playground/<your work email>.json`), so they are there on every computer. You need Git storage that can be written (My settings → Connections) and your work email. Everyone with access to the Git repository can open that file in GitHub: keep confidential data out of it (LIM-800).

**Your My views moved here.** On your first start of this version, each of your own views (the old My settings → My views) became a Table (Query) page in My Playground with the same name and query. A view that cannot move yet (no Git storage, no work email) waits in My settings → My views, which says why; it moves at the next start. *PGB-90…PGB-97*

## On-Demand pages

On-Demand pages are tables the team sets up itself, without a new release of the app. **CoNQ** (Cost of Non-Quality) is there from the start; the Tool Owner and the pages' co-owners add more (see [Pages & reports](#pages--reports)). Each page has a **Data** tab (the table) and, for *Table + Insights* pages, an **Insights** tab (charts).

![CoNQ with made-up rows](user-guide/images/conq-table.png)

- Search, sort by a heading, choose **Column options**, and **Export** to Excel or CSV.
- **Group by** and **Filter by column** (see below) narrow and organise the rows.
- Every row gets a **key** when it is added (for example `CONQ-261124-K7Q2`) and a readable **ID** (`CONQ-0001`) when it is saved.
- **Every save goes straight to Git**, as its own commit. There is no separate save step; progress and results are in Background jobs.

### Group by and Filter by column

The row under the search box groups and filters the table.

**Every table can be grouped** (UI-61). Every list has **Group by** in its filter row. On a table without filters, Group by has a small row of its own, next to Column options and Export. Group by folds with the row (**▾**). Group by lists the columns whose values repeat. It does not list an ID, a key or a figure. A table with no such column shows no Group by. **Filter by column** stays on the tables that had it. Tables in pop-ups, matrices and tables with their own groups have no Group by.

![CoNQ grouped by State, then by Assignee, with one group closed](user-guide/images/table-group-by.png)

1. Choose a column in **Group by**. Each group row shows ▸ / ▾, the column, the value and how many rows it has; "(blank)" comes last.
2. Choose another column in **then by** for a second level (up to four). The rows inside a group keep the table's sort.
3. Click a group row to close or open it. **Collapse all** leaves only the outermost groups; **Expand all** opens every level. A button is greyed out when there is nothing to do.
4. Press **Filter by column**. A field appears under each heading: type part of a value (any case), or pick a value for a Dropdown or Multi-select column. The filters work together with the search, and the count shows how many rows are left.

![The filter row under the headings](user-guide/images/table-filter-row.png)

- A **Multi-select** row appears under **each** of its options, so the counts of one level can add up to more than the rows. It is still one row: the count, the selection and Export hold it once.
- Group by ignores case and the spaces around a value. "Alex Example" and "ALEX EXAMPLE" form one group. The group shows the spelling most of its rows use. The cells keep their own spelling. A pick list under a heading shows each value once (UI-62).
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
| A value from another page | `=XLOOKUP([Product], "Resource Mapping", "Platform", "QE", "")` | what that column holds (OND-201) |
| Overdue? | `=IF(EDATE([Validation date], [Frequency (months)]) < TODAY(), "Overdue", "OK")` | text |

Like Excel, `EDATE` keeps a month-end inside the month, and `DATE` refuses an impossible date. A row with an empty date or number shows **"—"**; point at it to see why. The months and numbers must be Number or Currency columns (OND-152).

### Start a table from a file

A new Table (Build your own) page can take its columns and rows from an Excel or CSV file.

1. In **＋ Add page…**, tick **Table (Build your own)** and choose the file under **Start from a file (optional)**. On an empty page, choose **Start from a file…** next to Set up columns… instead.
2. The **Start from a file** pop-up lists each column of the file's header with its **Column name**, a suggested type, **Required** and a **Sample value**. Change what you need.
3. Check the preview of the rows and choose **Save to Git**. The columns are added and the valid rows are saved in one change.

You need the right to set up the page's columns; otherwise Save to Git is greyed out with the reason.

### Built-in lists: the QE list from Azure DevOps

A column can pick from a list the team shares instead of options of its own — for example the **QE list**, the members of your Azure DevOps team.

![Set up columns with a built-in list](user-guide/images/builtin-list-column-editor.png)

1. In **Admin → Feature setup → Lists**, the panel **Team lists from Azure DevOps** lists the team lists. **＋ New list…**: name the list, check the server and project, type the team and press **↻ Read the team**. **Save to Git** saves the list for everyone, with names and Azure DevOps IDs only.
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

- **＋ Add row**, on the right of the table before **Columns** and **Export**, opens an empty drawer. When it is disabled, the reason is written next to it.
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

**⋯ → ＋ Add tab…**: type a **Tab name**, tick the **Page type** — **Table (Build your own)**, **Table (Query)**, **Insights** or **Dashboard** — then **Add tab**. The tab is a page of its own, hidden from the menu. **⋯ → Tabs…** renames, orders and removes tabs; **Save to Git** keeps the change. Removing a tab does not delete its rows.

If the page warns that some tabs are "no longer on" it, an older version of the app saved the page without its tabs: press **Put the tabs back**.

### Add insights to a page

**⋯ → ＋ Add insights…** asks first **which page the insights go to** (Add to page: the pages you may change, this one chosen). Press **Add insights…**, then build the block as on a dashboard — the chosen page's rows are the data source at first. A dashboard gets the block; a table page gets an **Insights** tab with it. The page opens on the new insights.

### Table (Query) pages

A **Table (Query)** page shows the rows and columns of an Azure DevOps query. Only the query is saved in Git, never a PAT or rows. Each viewer reads the rows with their own PAT when the page opens; **↻ Refresh** reads them again. The rows are read only; search, sort, **Column options**, **Export** and Group by / Filter by column work as on any table.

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

The change is saved to Git at once. Each changed row gets a **History** entry, and the result is in **Background jobs**. Hidden rows are not changed, and rows someone else is editing are skipped. Without the rights or Git storage, **Replace…** is greyed out with the reason.

### Edit selected rows

**Edit selected rows** changes several rows at once:

1. Tick the rows in the first column.
2. Choose **Edit selected rows (n)…**.
3. Tick the fields to change, for example QE Name.
4. Type the new value. Leave it empty to clear the field.
5. Choose **Save to Git**.

Owners can tick any row. Contributors can tick only the rows they added. To let every contributor change every row, an owner ticks **Contributors can change every row** in ⋯ → Page rights….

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

The result is in **Background jobs**. Each changed row's **History** says "Bulk upload from {file}". An upload reads at most 10 MB and 5,000 rows, and adds or updates up to 2,000 rows. Without the rights or Git storage, **Upload Excel…** is greyed out with the reason.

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

### Column options: show, hide and move columns

Every table has **Column options** (UI-76): the button opens one pop-up, the same on every table — tick columns on or off, move them with ↑ ↓ or by dragging a row, **Show all**, **Reset defaults** (or **Reset to the view for everyone**), then **Apply** (**Cancel** changes nothing). On the table itself, drag a heading's edge to resize, choose **Wrap text** (the table then takes the full width of its panel and long text wraps at its column's width; a column you dragged keeps its width) and **Compact / Comfortable**, and click a heading to sort. What you change is **your own view**, kept in your browser.

### Save view for everyone

The Tool Owner (and anyone with the right *Table, chart and page defaults*, such as the Admin) can make a table look the same **the first time** for everyone:

1. Set the table up as it should look: the columns, their order and widths, Wrap text, the density and the sort.
2. Open **Column options** and press **Save view for everyone** — it saves the columns as the pop-up shows them, with the table's widths, Wrap text, density and sort. The view is saved to Git; Background jobs shows the result, and Column options says who saved it and when.
3. On an On-Demand Table page a pop-up first lists what is saved — also **Group by** and the **column filters** — and offers **Start collapsed**: tick it to open the page with only the outermost groups (off: the groups open expanded). Press **Save view for everyone**.
4. To remove it again, press **Clear the view for everyone** and confirm.

![Save view for everyone with Start collapsed](user-guide/images/save-view-collapsed.png)

![Column options with the view line and Save view for everyone](user-guide/images/save-view.png)

Which view you see:

- Your own view when you changed the table, else the **view for everyone**, else the table's built-in view.
- With your own view Column options reads "Your own view · **Use the view for everyone**". When a newer view for everyone has been saved since, it reads "A new view for everyone is available — **Use it**". **Reset layout** also goes back to the view for everyone.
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
4. The table lists the rows themselves — nothing is added up. Use its **search box**, **Filter by column**, a click on a heading to sort it for you, **Column options** and **Export**. The count says how many rows match ("3 of 3 rows") and when the row limit cuts the list.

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

Every column of the query is a field. Each viewer reads a saved query with **their own PAT** when the dashboard opens; **⋯ → ↻ Refresh Azure queries** reads it again. When a block cannot read its query, it says why. A query of more than 5,000 rows or 30 columns is **Capped**.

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
- **Time Writing hours** on a dashboard are published **only as totals by stream, Feature and month, without names**. A block by **Team member, Region or Role** is left out. The pop-up and the file's header say what was left out.
  - **Small groups are hidden**: a figure from **fewer than 3 people** shows **"fewer than 3 people"** instead of the hours, and so does every total that includes it.
  - **No sample hours**: while the synthetic sample is loaded, no block over the hours is published; the pop-up and the file say "Sample data is shown for the Time Writing hours: load your Azure DevOps data to publish them."
  - **You decide** (OND-144): the rules above are the **defaults**. The pop-up's **Time Writing hours** box offers:
    - **Totals only, without names** (default) or **By team member, with names**. The second is never pre-selected; the pop-up warns that anyone who receives the file can read each person's hours — also people who may not see Team overview — and the file shows the banner **Named team members' hours.** Every block over the hours is then published, names included. Choose it only when everyone who will get the file may see those hours.
    - **Hide figures from fewer than 3 people** (ticked by default; not available with names). Unticked, small groups keep their hours and the file's header says so.
    - **Publish the sample hours, marked as sample data** (only while the sample is loaded; unticked by default): the file shows the banner **Sample data.**
    - Your choices are remembered **for this dashboard on this computer**. **Save schedule** keeps them with the schedule; a schedule saved without them uses the safe defaults. The file's header states the choices used in one line, e.g. "Time Writing hours: totals only, without names; figures from fewer than 3 people hidden; sample hours refused."

#### Publish a report page

**Team Capacity**, **Team overview**, each stream's **Release page** and **Backlog Health** have **Publish interactive HTML…** in their page actions. You need the right *Publish report pages as interactive HTML* (Tool Owner, Admin, Product Owner and Scrum Master to start with) and the page itself.

1. Set the page's filters. The file holds the KPI tiles and the tables as you see them, with their Total rows; charts are not redrawn.
2. Choose **Publish interactive HTML…**.
3. On Team overview, every tab is published into one file: under **Tabs**, untick a tab to leave it out. The tab you have open is published as you see it.
4. On a page with figures per team member, choose under **People’s figures**: **Totals only** (the default: only a table's Total row) or **By team member, with names**. **Hide figures from fewer than 3 people** is ticked by default.
5. Press **Publish now** and choose where the file goes.

A report page is published now only: it has no schedule. The pop-up shows the essentials; the full notes are in the file's header.

## Admin

The **Admin** group holds the shared setup in nine pages, in this order: **Overview**, **Streams**, **Feature setup**, **PO & Team mapping**, **People & access**, **Capacity & time**, **Pages & reports**, **Design defaults** and **Data & history**. You see a page when your roles hold a right for one of its sections. Each section has a chip that says whom a change affects. Admin opens on the Overview.

**Where the former pages went.** Search pages and settings finds a setting by its former name too, and a page you had open before opens in its new place. The list of old and new places is in the Technical design. *SET-26…SET-29*

**Confirmations.** Before the app removes, resets, discards or writes something on one click, it asks in its own pop-up, never in a browser box: the question, what will happen, then **Cancel** and the action named after what it does (for example **Remove server**, **Discard changes**). Cancel, × and Escape leave everything as it was; a click beside the pop-up does not close it; Enter takes the action. *UI-84*

**Closing a pop-up with changes.** When you have typed, ticked or chosen something in a pop-up or a drawer, × and Escape (and a click beside a drawer) ask **Discard your changes?** first: **Keep editing** takes you back with everything as you left it, **Discard changes** closes it without saving. Nothing changed, or **Cancel**: it closes at once. A search box or a table's filters inside a pop-up are not changes.
**Filter rows.** The filters of a table or dashboard stand on one line; a table's row also holds **Group by** (see [Group by and Filter by column](#group-by-and-filter-by-column)). When they do not all fit, **▾ More filters (n)** at the end shows the rest (**Fewer filters** puts them away again); **Reset filters** is always in view. **▾** (*Fold the filters*) at the start folds the whole row to one button — **▸ Filters · 2 in use** tells you how many filters are set — and the row stays folded the next time you open the page on this computer. A filter that is a plain drop-down (such as PI) is not counted in "in use".

**When the app has moved.** A yellow line at the top says **This app has moved to …**. Open the link and use the new address from now on. In the desktop app, accept **"Take this app's updates from github.com/…?"** only if your team told you the app has moved. (Tool Owner: set the new address in Admin → Pages & reports → **App address**; all steps of a move are in [Moving the app](MOVE-GUIDE.md).)
**Who changes a page.** If you add an On-Demand page, you are its **Owner** — or pick someone else as the Owner, and you stay a co-owner [PGR-10]. Name **Co-owners** (they have the same rights as the owner) and choose **who contributes**: everyone who sees the page (the default), only the people you name, or only the owners. Contributors add rows and change the rows they added. Owners set these rights in the page's ⋯ → **Page rights…**. Set your work e-mail in My settings, so the app knows which rows you added.

**Settings on the page.** When a number depends on a shared setting, a small orange **⚙** sits after its name — *Change <setting>* — if your role may change it. It opens **only that one setting** in a pop-up, with the same editor as in Admin. The pop-up says where else the setting is used and has **Open in Admin →**.

The pages with settings also have a **⚙** at the top right, named *Settings for <page>*. It **lists the settings used on that page** with their current values; choose one to change it in the same pop-up, and **← All settings for <page>** to go back to the list.

| Page | Settings in its ⚙ |
|---|---|
| Time Writing | Standard deductions, Funded hours per day, Team Holidays and Training Epic, Calculation profiles, Hour classification, Holidays and common activities, Month locks, Setup per Epic, User Story templates (the shared ones; My templates stay in Admin) |
| My Tasks [Board] | Team Holidays and Training Epic, Setup per Epic, User Story templates |
| My dashboard | Standard deductions, Funded hours per day, Utilization bands, Calculation profiles, Hour classification, Holidays and common activities, Team Holidays and Training Epic |
| Team overview | Utilization bands, Standard deductions, Funded hours per day, Calculation profiles, Capacity roles, Hour classification, Holidays and common activities, the thresholds of each of the eight insights |
| Team Capacity | Standard deductions, Funded hours per day, Holidays and common activities, Hour classification, Capacity roles, Team Holidays and Training Epic, Utilization bands, Calculation profiles, the thresholds of each of Team overview’s insights |
| Pulse Check | Monthly pack setup, Calculation profiles, NPRA maximum |
| A Release Details page (Digital Platform, Clinical Platform, Interoperability, Content / Model Releases, …) | That stream's row of Stream mapping and its Release Classification — Setup per Epic of the stream's bulk creation Epic (Digital Platform, Interoperability, Content), where the Release Classification field and its rules are under Fields & title |

You see only the settings you may change; a Team Member sees no ⚙. In View as, the pop-up is read only. The ⚙ is not printed or exported. *SET-46…SET-54*

### Overview and Search pages and settings

**Admin → Overview** lists what is left to set up (with a link to each setting), the shared changes not yet saved to Git (with **Save to Git**) and, for those allowed *Shared setup in Git*, the latest changes. **Search pages and settings** (**Ctrl K**) finds any setting by name.

![Admin → Overview](user-guide/images/admin-overview.png)

### Pages & reports

**Admin → Pages & reports → Menu groups & pages** (Tool Owner) lists every menu group and every added page. **My Playground** is listed as a built-in group: move it with ↑ ↓ and rename it with **Edit**; it cannot be removed, and its pages are private ("Private pages: only each person sees theirs").

![Admin → Pages & reports → Menu groups & pages](user-guide/images/pages-menu.png)

- **＋ Add page…** — tick the **Page type**: **Table (Build your own)**, **Table (Query)**, **Insights** or **Dashboard**. With Table (Query), choose the query (see [Table (Query) pages](#table-query-pages)). With Table (Build your own), you can **Start from a file (optional)** (see [Start a table from a file](#start-a-table-from-a-file)). Then give a name, a description, an icon, the **menu group** and optional **co-owners**. The page is created in Git and opens.
- **Menu groups** — set whether a group **accepts added pages** and its **co-owners**. Your own groups can be renamed and removed once empty.
- **Pages** — **Edit**, **↑ ↓**, **Hide** / **Show** (a hidden page leaves everyone's menu; dashboards keep reading it) and **Delete** (Tool Owner; it asks first). The **Storage** column shows one file or row files, with **Convert…**.
- **Co-owners** are picked from a searchable list of the people the app knows. A group co-owner looks after the group's pages; a page co-owner sets up that page and edits its rows.
- Page names are unique across the whole menu.

#### How to change the order of groups and pages

You need the Tool Owner role. The order is for everyone.

1. Open **Admin → Pages & reports → Menu groups & pages**.
2. **Groups**: in **Menu groups**, click **↑** or **↓** on a group. Built-in groups move too. The menu changes at once. **Admin** is always last.
3. **Pages**: in **Pages**, click **↑** or **↓** on a page. Pages of the tool (for example Team Capacity, Pulse Check) move among themselves and come first in their group. Added pages move among themselves.
4. To go back, click **Restore the default order** in **Menu groups**.

A tab page (of Tool Validations or of another page) is shown under its page, without ↑ ↓. Change its order on that page. A sorted table cannot move rows: sort it by **Order** first.

![＋ Add page…](user-guide/images/add-page.png)

### Broadcasts

A broadcast is a notice for the whole team, or some roles, at the top of every page for a set number of days [BRD-01…BRD-21, BRD-37]. You need the right **Broadcasts: add, end and remove notices shown to the team** (Admin and Tool Owner by default).

**Add a broadcast**

1. Open **Admin → Pages & reports → Broadcasts** and choose **＋ Add broadcast…**.
2. Type the **Message** (plain text, up to 300 characters) and choose **Info** or **Warning**.
3. Set the **Start date** (today) and the **Number of days** (7; 1 to 30), and the **Audience** (empty: everyone).
4. To add a button, choose **＋ Add link** (up to 3): **A page of the app** and the page, or **A web link** (https://). Type in **Page** to find any page of the menu by its name or its group (for example "Admin"); the group is shown next to each page.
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
- **Every save goes to Git at once**, with its change log entry. The result is in **Background jobs**. If a save fails, the drawer keeps your edit with **Retry**. If the planning data in Git is still one file, choose **Move to one file per part** once.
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

**People & access → Change log** (for *Edit people* or *Edit roles and members*) lists the changes to roles, rights and team settings, newest first: **When**, **Who**, **What** and **Change**. Filter by **What**, **Role** and **Who**; **Reset filters**; **Export**.

![The Change log](user-guide/images/change-log.png)

- The log is kept in the Git data repository, one file per year (`people-access-log/2026.json`, then `2026-2.json` when a file is full), and nothing is deleted.
- The **ⓘ** says what the log proves: the changes saved by this app; *who* is the work email set on the saver's computer (not checked); anyone who can write to the data repository can edit the files outside the app (its Git history shows that); and anyone who can read the repository can read them.
- **Fill the log from Git history…** (Tool Owner): fills the log once with the changes made before, read from the Git history of `access.json` and the people files. A pop-up says how many commits it reads and about how many GitHub requests on your token; **Fill the log** runs it in **Background jobs** (with **Stop**). A long history is read 1,500 versions per run — run it again later for the rest. Running it again adds nothing twice.

### Streams and added streams

**Admin → Streams** (Tool Owner) maps each stream to its server, project and query: **Time Writing** (QMS-0025) and the release streams Digital Platform, Clinical Platform, Interoperability, Content / Model Releases (with its Windchill folder filter), Tool Validations, Service Platform (key S&S IT) and IEN (Capabilities) (key ECP). **Set up** adds a stream from the team's defaults. The mapping is shared through Git and applied for everyone at their next start; your PAT is never part of it.

![Admin → Streams (here read only, with server names replaced by made-up ones)](user-guide/images/streams.png)

**The streams and their sources.** Stream mapping shows each stream as a row, with its sources under it. Each source has a role. Digital Platform: its **Stream query** (the Release query). Clinical Platform: **Release tree** and **Names**. Content / Model Releases: **Stream query** and **Model releases (Windchill)**. Tool Validations: **Tool List** and **Validation Documents**. Service Platform and IEN (Capabilities): their **Windchill export**. Click ▾ to hide the sources of a stream, ▸ to show them again.

**How to count IEN (Capabilities) from Epics on Pulse Check (Tool Owner).**
1. Open **Admin → Streams → Stream mapping**. Under **IEN (Capabilities)**, find the row **Pulse Check source**.
2. Click **Edit…**. Under **Count from**, choose **Epics** (or **Epics and Windchill**).
3. Open **Epics**, type to filter, and tick one or more Epics ("#id title"). **Save** stays off until an Epic is ticked.
4. Click **Save**. The row shows the source and the Epics; it is saved for everyone with the shared setup in Git. Choose **Windchill exports** to go back.

**How to add a stream (Tool Owner).**
1. Open **Admin → Streams → Stream mapping** and click **＋ Add stream…**.
2. Type the **Name**. Choose the **Source** (an Azure DevOps query, or a Windchill export) and the **Release rule**.
3. Under **Epics to match Features in**, tick the Epics. The list shows the Epics of the fetched Time Writing data and of the Epic setup. For an Epic that is not in the list, type its ID under **More options → Other Epic IDs**. Tick none to search the whole board.
4. Click **Add stream**. The stream is saved to Git at once.
5. On the new stream's row, click **Add query** (or import its Windchill export) to fill its Release page.

The new stream is marked **Added by the Tool Owner**. It gets a Release page, a Pulse Check line, the Dashboard counts and the Monthly pack, like the other streams. It reads one source; other connections named like it are listed as not used (LIM-735). Use **Edit** or **Remove** on its row to change it. Other people see **＋ Add stream…** turned off, with the reason.

**Connection presets (Tool Owner).** The pre-filled connections of the team (Set up on a stream's row) are read from `connection-presets.json` in your Git storage, next to `custom-streams.json`. Without that file a stream has no Set up; add its query with **Add query** instead. The file never holds a PAT.

**Save the connection presets from the app (Tool Owner).**
1. Set up Time Writing and the streams in **Admin → Streams → Stream mapping** on your computer.
2. In the **Connection presets** panel below it, choose **Save connections as presets…**.
3. Check the list: one row per connection, with its role and server · project.
4. Choose **Save to Git**. The app writes `connection-presets.json` to your Git storage, without any PAT. Everyone gets the presets at their next start.

The result is in **Background jobs**. The button is disabled, with the reason under it, for anyone who may not change the stream mapping, with a read-only Git token, with sample data and in View as. **Download presets** saves the presets as a file.

**How to duplicate a stream (Tool Owner).**
1. Open **Admin → Streams → Stream mapping**.
2. On the stream's row, click **⋯** → **Duplicate stream…**.
3. Type the name of the new stream. It starts as "<name> (copy)".
4. Read what is copied, and the warning. Click **Duplicate stream**.
5. On the copy's row, click **Choose…** under **Epics to match**. Choose the copy's own Epics. The copy's row looks like Digital Platform's: **Edit…** and **Remove…** are in its **⋯**. Its QMS-0025 match column searches only these Epics.
6. Open **Bulk creation** (the next tab). Choose the copy's own Epic on its row and click **Save to Git**. **Create Features** and **Create Feature** on the copy use this Epic, never Digital Platform's.
7. On the same tab the copy has its own **bulk creation dates** and its own **milestone Sprints**. Its milestone Sprints start **Off** (a preview only); a Tool Owner turns them on with **Edit automatic updates…**. Digital Platform's own settings do not change.

The copy gets the release rule, the Feature matching and the Epics of the stream. A copy of Digital Platform counts like Digital Platform: its Release query, by the milestone dates. For an Azure DevOps stream the copy also gets its own connection with the same server, project and query, and the Formula columns of its tables. **Both streams read the same data**, so Pulse Check counts these releases twice until you change the copy's query (Edit on its source row). Tick the copy in the Monthly pack or the PI Review Meeting only once its sources are its own. Clinical Platform cannot be duplicated. See LIM-736.

**Stream mapping** shows each stream's **Epics to match**. **Bulk creation** holds the Epic each stream creates its Features under; map each one the team uses and **Save to Git**, or set your own under **Mine**.

Your own read-only views are in **My settings → My views**: they appear under **Other views** in your menu only, and never change a stream.

**Every connection of a stream, and its role.** A connection belongs to a stream when its view name or name starts with the stream's name. Stream mapping lists every connection of a stream with its role. These connections are shared with everyone.

**Renaming a connection (Tool Owner).** If a new name would take the connection out of its stream, move it to another stream or change a role, **Save and refresh data** first shows what will happen: the stream and role now and after the save, and what the stream reads afterwards. **Cancel** keeps what you typed and saves nothing. To keep a connection in its stream, let its name start with the stream's name.

**Removing a stream's connection (Tool Owner).** Use **Remove for everyone…** or **Delete for everyone…** on its row in Stream mapping. The confirmation names what the stream reads afterwards; **Removed connections** can restore it.

**Digital Platform milestone Sprints** (roles with *Stream options*). **Admin → Streams → Bulk creation** has the panel **Digital Platform milestone Sprints**, below Digital Platform bulk creation dates. It shows **Automatic updates** (On, or "Off — preview only, nothing is written"), **Only milestones done on or after** and what is due now ("7 User Stories to move and close, 3 IQOQ to move, 4 skipped"), and for this computer the **Last run** and the **Next run** (DMS-22, DMS-23).

1. Choose **Show the list** to see every release, milestone and User Story with what is due or why it is skipped. Tick **Wrap text** beside the table's Column options to read long lines in full. The list needs the Digital Platform data and the Time Writing data loaded on this computer.
2. Choose **Edit automatic updates…**.
3. Set **Automatic updates** to **On — move and close by itself**. Optionally enter a day under **Only milestones done on or after**: a milestone done before that day is left alone ("done before 1 Dec 2026 — not handled").
4. Read the warning: it gives the totals of what will be written from now on, for every release, when an allowed person opens the app.
5. Choose **Switch on and save to Git**. The setting is saved to Git at once and applies to everyone from their next start; the change is in the audit trail.

To stop it, set **Automatic updates** to **Off** and choose **Save to Git**: nothing is written from the next run of every person's app. What was already moved or closed is not undone. Without a Git token that can write, the button is greyed out with the reason.

*DMS-13…DMS-16*

**Delete one of your own views from its page.** Open it under **Other views**, choose **⋯** → **Delete this view…** and read the pop-up. **Delete view** deletes the view and its data on this computer. It cannot be undone.

*SET-19*

**Delete a Windchill export from its page.** Under **Other views**, choose **⋯** → **Delete this export…**. **Delete export** deletes its files in Git in one commit. To get it back, import the export file again.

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

**Calculation profiles.** The built-in profiles are **v1 — Old Calculation**, **v2 — Current** and **v3 — Current with standard deductions**. v3 is the default: it takes the standard deductions off every capacity figure. For example, 184 h − 40 h holidays − 10 h deductions = 134 h. An Admin changes the default with **Make default**.

The **Historical hours** (hours from before Time Writing, from Excel) are in **Admin → Data & history**.

![Admin → Capacity & time](user-guide/images/capacity-time.png)

### Data & history

**Git storage** is in **My settings → Connections**. **Admin → Data & history** has **Other views**, **Connections in Git**, **Historical hours**, **Git history**, **Backup and restore** and **Demo data**.

**Starter views for your role.** Your admin can set up views that everyone with your role starts with. At your next start each becomes a page of your own in **My Playground** (a Table (Query) page). It is yours: delete or keep it. You need your work email set and Git storage connected.

**Starter views per role (admins).** In **Admin → Data & history → Other views → Starter views per role** choose **＋ Add starter view**, enter a name, choose a server, enter the project and a WIQL query, tick the access roles and choose **Save to Git**. **Edit** changes it for people who get it for the first time; **Remove…** stops it reaching anyone new (copies already made stay). *SET-21…SET-25*

**Your Other views.** The views under **Other views** are yours: nobody else sees them. The app saves them in Git in a file of your own (`other-views/<your work email>.json`). **Remove** takes a view away here and from your other computers.

**Unassigned Other views (admins).** The Other views of the older shared setup belong to nobody yet. The first start of this version with a Git token that can save moves them to **Unassigned Other views**, shown below the Other views panel to admins only (*Shared setup in Git*). To give one to the person who uses it:

1. Type their work email in **Assign to** (the people of the access roles are offered).
2. Choose **Assign…**, check the pop-up (it names the person's file) and confirm with **Assign**.

From their next start only that person sees the view under **Other views**.

**When the Stream mapping changed: Load latest Release Details.** When the shared Stream mapping in Git has changed, a pop-up asks you to **Load latest Release Details**. It cannot be skipped. If a part cannot be loaded, the pop-up names it and shows your **Git storage connection**; correct it, choose **Update & load**, then **Retry**. If GitHub does not answer, **Continue without loading** is offered.

**The load runs in the background.** The pop-up closes and **Background jobs** shows **Load latest Release Details**. You can go on working. If a part fails, the job says **Needs a look** and the pop-up comes back with **Retry**. *GIT-33…GIT-38*

*CON-119…CON-124, GIT-29…GIT-32, SET-20*

**Remove a view for everyone (Tool Owner).** **Remove** on a row of **Other views** removes one of your own views (above). To take a view away from every computer that still has it, and delete its data:

1. Open **Admin → Data & history → Other views** and choose **⋯** on the view's row.
2. Choose **Remove for everyone…** to drop it from the shared setup, or **Delete for everyone…** to also delete its saved data in Git (the pop-up lists the files, e.g. `azure-data/<view>.json`).
3. Read the pop-up — it affects everyone who uses the shared setup in Git; the app cannot tell how many people that is — and confirm.

A backup of the view (never a PAT) is saved to Git first. At their next start, every app removes the view and says so once. To bring it back, use **Admin → Streams → Removed connections** → **Look in Git history** → **Restore**.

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

**Look & feel** (profile menu) has the tabs **Page layout**, **Theme and zoom**, **Start view and menu** and **Tabs and filters**; they are yours, on this computer. **Remember my tabs and filters** (on at first) opens a page on the tab, period and filters you used last; switched off, every visit starts fresh. Until you change a margin or the border, Page layout shows **Team default**: the margins an Admin set in **Admin → Design defaults → Page layout**. Change a value and it becomes **Your own layout**; **Use the team default** goes back.

The team's shared design is the Admin page **Design defaults** (after Pages & reports). It has a tab for each kind of component, from Page layout to UI defaults. A tab with values shows them as a summary. **Edit…** opens them with a preview; **Save** shares them with everyone. **How it looks** shows the saved values on samples. Each tab also lists its **Fixed rules**, and **Read § n in Documentation →** opens the UI standards. **Alternating row colours** (Tables → Edit…) tints every second row. **Reset to the built-in defaults…** asks first. What you change for yourself still wins.

![Look & feel](user-guide/images/look-and-feel.png)

### Git history

**Admin → Data & history → Git history** lists every save to Git storage with its details, owner and email. It opens on your own changes; the ones not yet saved are on top.

1. For the changes of others, choose **Owner** → **Everyone** or a name.
2. Choose a **File**, or type in the search.
3. Choose the **Commit** to see the change on GitHub.

### Back up and restore your data

1. Open **Admin → Data & history → Backup and restore**.
2. Choose **Export current JSON backup** and keep the file.
3. To restore, choose the file, tick the box and choose **Restore this backup**.

### Save view for everyone (tables)

Tool Owners and Admins set how tables and page filters look the first time for everyone with **Save view for everyone** in a table's **Column options** or beside a page's filters. See [Save view for everyone](#save-view-for-everyone).

## Troubleshooting and FAQ

**"Could not fetch from Azure DevOps" or a 401 / 403 error.** Your PAT is missing, wrong, expired or lacks a scope. Get started opens by itself with the reason: paste a new PAT for that server in **My settings → Connections** and press **Fetch now**. The Time Writing PAT needs Work Items (Read & Write) and Project and Team (Read).

**Every button is greyed out and a notice says the app is read only.** The roles have not been loaded. Connect Git storage (**My settings → Connections**) with your GitHub token. If the repository has no roles yet, **Set up roles**.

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

The desktop app checks for a newer build at start and every four hours. **Update available** then appears at the bottom right: **Update now** opens the update dialog, **Later** hides it. **Download and install** checks the installer's SHA-256 before it installs. Your data and PATs are kept.

**Force Update** (footer) reloads the newest version of the app's page. It never clears your data, tokens or settings; unfinished work is checked first.

**Where is my data kept?** In this browser or desktop app (the footer's **Force Update** window says where), plus what the team shares in the Git repository. Your tokens and work email are never shared.

## About this guide

What changed in each version is in **Documentation → Version history** and in [RELEASE-NOTES.md](RELEASE-NOTES.md). IDs of the recent changes: PIS-13, PIS-14…PIS-18, PIS-19, PIR-234…PIR-238, PIR-275…PIR-278, PIR-297, BRD-01…BRD-12, BRD-13…BRD-20, CON-156…CON-158.

This guide is `docs/USER-GUIDE.md`, bundled with every build and shown first on **Data & governance → Documentation** (also **User guide** in the profile menu). The **Version history** tab on the same page, right before Release notes, lists every version of the app with its date, kind of change, changes, author and all pull requests listed for that release, newest first; filter it by **Kind**, search it or export it. Its pictures are in `docs/user-guide/images/` and its clips in `docs/user-guide/media/`.

![This guide on the Documentation page](user-guide/images/documentation.png)

The screenshots and clips are made by a script from the built app, with synthetic data only:

1. `pnpm build:web`
2. `pnpm docs:shots` — the screenshots (1440 × 900, light theme; a few dark and phone ones).
3. `pnpm docs:videos` — the clips (1280 × 720 WebM). With ffmpeg installed they are trimmed and compressed, and the screenshots reduced to 256 colours.

`node scripts/user-guide-shots.mjs --only home,people` remakes some of them. The script stops if anything other than made-up data — a real server, organisation or repository name, a token or an email outside `example.com` — would be captured.
