# I&D Quality Demand Planning — Quick start

Your first ten minutes with the app: connect it, find your way around and do the daily work. Each step links to the chapter of the [User guide](USER-GUIDE.md) that tells more.

Every picture and the clip below were made from **synthetic data**: the app's built-in sample and made-up people (all `@example.com`). Your own screen shows your team's data.

<video controls muted preload="none" src="user-guide/media/clip-first-steps.webm" poster="user-guide/media/clip-first-steps.png" title="First steps in the app"></video>

*Clip: Home and the menu, then each button below outlined in turn — ↻ Refresh, Setup · n/3, your initial, Take the tour, My settings, the month, ＋ Add a new activity, the hours, Save, the type filter, Edit, Close Feature and ＋ Add block…. The clip has no sound; every step is written out below.*

**Prefer to be shown around?** The first time you open the app, a short **guided tour** shows these steps on the real screens, outlining each button named below; it only points and changes nothing. **Take the tour** in your profile (your initial at the top right) shows it again.

## 1. Connect and set up

The first time you open the app, **Get started** lists what to set up, in order. **Setup · n/3** in the top bar opens it again until every step is done.

![The Get started pop-up](user-guide/images/get-started.png)

1. **Connect Git storage.** Paste your GitHub token and press **Connect**. The team's connections, roles and setup are loaded.
2. **Enter your Azure DevOps token (PAT)** and press **Save PAT**. You enter one PAT per server. You can do this before step 1: type your organization as well.
3. **Your work email** is read from that token by itself. The app uses it to find your work.
4. **Fetch data** with **Fetch now**.

You can enter the Azure DevOps PAT before connecting Git. Enter the Azure DevOps project URL when asked; the PAT stays on this computer for that organization.

Each step has **ⓘ Info** with more help, and the optional steps below them (such as your region and role) can wait.

You can do the same later in **My settings** (click your initial at the top right): **Your work email** and **Connections**.

![My settings](user-guide/images/my-settings.png)

- **Your tokens stay with you.** The PAT and the GitHub token are kept only in this browser or desktop app: never in Git or a backup.
- **Writes go to the cloud only.** The app writes work items to dev.azure.com; an on-premises server is read only.
- **Just looking?** Press **Load synthetic sample** to try the app before you connect anything. Nothing is written while the sample is loaded; **↻ Refresh** in the top bar fetches your real data.

More: [Getting started](USER-GUIDE.md#getting-started).

## 2. Find your way around

![Home with the synthetic sample](user-guide/images/home.png)

- **Home** starts with the pages that matter most for your role. Every other page is in the groups under them. The search box at the top filters pages as you type.
- **The menu** on the left groups the pages: Data Insights, My Work, Release Details, On-Demand, Documentation and Admin. You see only what your roles may open.

The top bar, from left to right:

![The top bar with Setup, ↻ Refresh, the month and your initial outlined](user-guide/images/qs-top-bar.png)

- **Setup · n/3** — shown until everything is set up; click it to open Get started again.
- **↻ Refresh** — click it to fetch your data from Azure DevOps again. The data status next to it says how fresh the data is (or **Sample data**).
- **The month** — on pages that show one month (not Home), the month the page shows; type or pick another.
- **Person** — on pages about one person, whose data you see.
- **☀ Light / Dark / Auto** — the theme.
- **Search the app…** — finds a page, a setting, a work item or an answer (**Ctrl K**).
- **Your initial** (the round button at the far right) — click it for **My settings**, **Take the tour**, **User guide** and **Troubleshooting**.
- **⟳ n running** — appears once a save has started; click it for the details of each job (**Background jobs**).

**A greyed-out button says why**, in a line next to it: your role, Git storage not connected, the sample loaded, or someone else editing the row.

![A greyed-out button with its reason](user-guide/images/disabled-reason.png)

More: [Finding your way around](USER-GUIDE.md#finding-your-way-around) and [Roles and rights](USER-GUIDE.md#roles-and-rights).

## 3. Daily work

### Write your time — My Work → Time Writing

![Time Writing with ＋ Add a new activity and Save outlined](user-guide/images/qs-time-writing.png)

1. **Check the month** in the top bar (the heading reads *Your activities for <month>*).
2. **Type your hours** in the **Planned (h)** and **Actual (h)** columns of each row. After the plan's last day the Planned box is greyed out and only Actual can be changed.
3. **Add a row:** click **＋ Add a new activity** (next to the heading), choose the Epic and the activity. A suggested Feature has its own **Add** button in the table.
4. **Click Save n activities** (top right; it reads **Nothing to save** until you change something). The result shows in **⟳ Background jobs** in the top bar.

The **Actuals: last day** tile says until when the month can be changed: plan by the 5th of the month; enter the actuals by the 4th of the next month. After that the month is locked.

![Time Writing](user-guide/images/time-writing.png)

### See your open work — My Work → My Tasks [Board]

![A Feature row with Close Feature and Edit outlined](user-guide/images/qs-my-tasks.png)

- **Filter by type:** the buttons **All · Feature · User Story · Bug · Task** above the table show one type at a time, with how many you have open.
- **Edit** (at the end of a row) changes the item in place: title, state, dates and the other fields.
- **Close Feature / Close User Story / Close Task** (at the end of a row) sets the item to Closed when the work is done. A New item offers **Set … to Active** first.
- **＋ New Feature** (top right of the list) creates a Feature; **＋ User Story** on a Feature row adds one under it.

![My Tasks](user-guide/images/my-tasks.png)

### Check your month — My work → My dashboard

![＋ Add block… and Customize outlined](user-guide/images/qs-my-dashboard.png)

My dashboard shows **My hours** against your capacity, **My open work** and **My streams and releases**. Each block has a link (**Time Writing →**, **My Tasks [Board] →**) to the page where you act on it. **＋ Add block…** adds a block of your own; **Customize** moves and resizes the blocks.

![My dashboard](user-guide/images/my-dashboard.png)

More: [Daily work](USER-GUIDE.md#daily-work).

## Next

- The full [User guide](USER-GUIDE.md): reports, Release Details, On-Demand pages, charts, sharing and Admin.
- Something not working? See [Troubleshooting and FAQ](USER-GUIDE.md#troubleshooting-and-faq).
