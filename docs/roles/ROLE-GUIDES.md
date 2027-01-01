# Role guides

What each role does in the app, when, and where. Dates such as "by the 5th" are the app's defaults; Admin → Capacity & time shows the ones your team uses.

## New joiner

Gets you ready to use the app in your first week. Then read the tab of your own role.

### Before you start

Ask your People Manager or an Admin for these:

- The address of the app.
- Access to Azure DevOps, and a place in the Time Writing team.
- Access to the team's data repository on GitHub.
- Your region, team role, manager, first day and app role set in the app. Your capacity counts from your first day.

### Connect the app

1. Open the app. For the desktop app, press **Desktop app** at the bottom left.
2. On GitHub, create a fine-grained token for the data repository. Choose **Contents: Read and write** if you save in the app, **Read-only** if you only read.
3. In **Get started**, paste that token under **Git storage** and press **Connect**.
4. Paste your Azure DevOps token under **Time Writing** and press **Save PAT**. It needs **Work Items (Read & Write)** and **Project and Team (Read)**.
5. Choose **Fetch now**.

Your tokens stay on your own computer. Never share them. To practise first, choose **Load synthetic sample**: nothing is written while it is loaded.

### Your first week

| When | Activity | Where in the app |
|---|---|---|
| Day 1 | Take the tour | Your initial at the top right → Take the tour |
| Day 1 | Check that your region and role are right | Ask an Admin if something is wrong |
| Day 2 | Find your work items | My Work → My Tasks [Board] |
| Day 2 | Enter planned hours for this month | My Work → Time Writing |
| Day 3 | Add your own leave days | My Work → Time Writing → Leave Calendar |
| By the end of the week | See which Features need your PI review | My Work → My PI Review |
| By the end of the week | Know who your Scrum Master, People Manager and Admin are | Your team |
| When you are stuck | Ask how to do something | Ask the app in the top bar |

## Team Member

Keeps their own hours, work items and PI reviews up to date.

| When | Activity | Where in the app |
|---|---|---|
| Every day | Update the state and details of your own work items | My Work → My Tasks [Board] |
| Every Sprint | Move open User Stories from past Sprints to the current one | My Work → Sprint check |
| By the 5th of the month | Enter planned hours | My Work → Time Writing |
| By the 5th of the month | Add your own leave days | My Work → Time Writing → Leave Calendar |
| By the 4th of the next month | Enter actual hours | My Work → Actuals |
| Every PI, before the PI Review meeting | Write the review of each Feature assigned to you | My Work → My PI Review |
| After the PI Review meeting | Move your unfinished Features to the next PI when the app offers it | Pop-up "Move Features to PI" |
| When needed | Record a risk, an improvement or an AI initiative | Home |

## Scrum Master

Keeps the backlog clean, follows up on missing hours and runs the PI Review meeting.

| When | Activity | Where in the app |
|---|---|---|
| Every Sprint | Find work left in ended Sprints, Features without a Definition of Done and unassigned work | Backlog Health |
| Every Sprint | Compare planned work with available hours | Data Insights → Team Capacity |
| By the 5th of the month | Check who has no planned hours yet | Data Insights → Team Capacity → Team members |
| By the 4th of the next month | Check who has no actual hours yet | Data Insights → Team Capacity → Team members |
| Start of the PI | Enter the PI Review meeting date | PI Review → Setup → Dates and reminders |
| Before the reviews start | Check the review form and the meeting presentation | PI Review → Setup |
| Last 3 working days before the meeting | See who has not reviewed yet | PI Review → Summary |
| Meeting day | Run the meeting and record the actions | PI Review → Conduct PI Meeting |
| After the meeting | Check that unfinished Features moved to the next PI | Data Insights → PI Review |
| When needed | Create work items, also for other people | My Work → My Tasks [Board] |
| When needed | Update the Feature setup per Epic and the built-in lists | Admin and the page settings (⚙) |
| When needed | Publish a report page as a file | Team Capacity, Release pages, Backlog Health |

## Product Owner

Follows releases and keeps risks, improvements and AI initiatives up to date.

| When | Activity | Where in the app |
|---|---|---|
| Every week | Check Features without a Definition of Done and unassigned work | Backlog Health |
| Every month | Review releases, open work and trends per stream | Data Insights → Pulse Check |
| Every month | Check or edit the text of the two monthly slides | Pulse Check → Monthly pack |
| When releases are planned | Create the Features for several releases at once and assign them | Release Details → the stream's page |
| Every PI | Read the reviews of the PI's Features | Data Insights → PI Review |
| When needed | Update, close or reopen anyone's risk or improvement | Data Insights → Risks, Improvements |
| When needed | Update anyone's AI initiative | Data Insights → AI Initiatives |
| When needed | Publish a report page as a file for people without the app | Team Capacity, Release pages, Backlog Health |

By default this role has no My Work pages. A Product Owner who writes hours also needs the Team Member role.

## People Manager

Balances the team's work against its capacity and looks after joiners and leavers.

| When | Activity | Where in the app |
|---|---|---|
| Start of the month | Compare planned hours with capacity and move work between people | Data Insights → Team Capacity → Workload |
| Start of the month | See who is on leave, and when | Admin → Holiday and Leave Calendar → Leave Calendar |
| After the 5th of the month | Follow up on people with low or missing planned hours | Data Insights → Team Capacity → Team members |
| After the 4th of the next month | Check actual hours and utilization | Data Insights → Team Capacity → Utilization |
| From the 15th of the month | Check that last month's snapshot is saved | Pulse Check → Monthly snapshots |
| Every month | Prepare the two slides for the monthly call | Pulse Check → Monthly pack |
| Every PI | Post a review on any Feature, and run the PI Review meeting when needed | Data Insights → PI Review |
| When someone joins or leaves | Ask an Admin to set the region, role and the first or last day | Admin → People & access |

The first and last day matter: capacity counts only the days between them.

## Admin

Keeps people, rights, calendars and shared settings correct for everyone.

| When | Activity | Where in the app |
|---|---|---|
| When someone joins | Add their region, team role, manager, first day and app role | Admin → People & access |
| When someone leaves | Set their last day; remove their app role after that day | Admin → People & access |
| Once a year | Upload the public holidays and wellness days per region | Admin → Holiday and Leave Calendar → Holiday Calendar |
| Every month | Check the last days for planned and actual hours; open a month again when there is a reason | Admin → Capacity & time → Month locks |
| Every month | Check what is not set up or not yet shared | Admin → Overview |
| When there is a new export | Import the Windchill export | Release Details → Import Windchill export |
| When needed | Send a reminder to the team, to some roles or to some people | Admin → Pages & reports → Reminders |
| When needed | Change table, chart and page defaults | Admin → Pages & reports, Design defaults |
| When needed | See who changed what | Admin → Data & history |

## Tool Owner

Owns the app itself: its streams, menu, releases and documents. This role can also do everything an Admin does.

| When | Activity | Where in the app |
|---|---|---|
| When a stream changes | Update its server, project, query and release rule | Admin → Streams → Stream mapping |
| When the team needs a page | Add pages and menu groups, and name their owners | Admin → Pages & reports |
| When needed | Build or change On-Demand dashboards | The dashboard's own page |
| When needed | Set up the PI Review form and the meeting presentation | PI Review → Setup |
| When needed | Read the requirements, known issues and release notes | Documentation → Tool Documentation |
| When the app moves | Set the new address | Admin → Pages & reports → App address |

### Checklist for a new Tool Owner

- The new person has the Tool Owner role in the app.
- The new owner has admin rights on the app's GitHub repository and on the team's data repository.
- Who approves requirements and UI rules is named.
- Repository settings are checked: Actions variables, GitHub Pages and the rule that protects the main branch.
- Scheduled jobs that run under the current owner's account are moved or stopped.
- The new owner has read Handover to a new owner, Known issues and Moving the app in Tool Documentation.
- One release is done together, from change to installed desktop app.

## Who may do what

These are the app's starting rights. Admin → People & access → Role rights shows the ones your team uses now.

| Right | Team Member | Scrum Master | Product Owner | People Manager | Admin | Tool Owner |
|---|---|---|---|---|---|---|
| Create and edit work items | Yes | Yes | Yes | Yes | Yes | Yes |
| Open My Work and Time Writing | Yes | Yes | – | Yes | Yes | Yes |
| Change the Holiday Calendar | Yes | Yes | Yes | Yes | Yes | Yes |
| See everyone's leave days | – | – | – | Yes | – | Yes |
| Open Team Capacity, Pulse Check and PI Review | – | Yes | Yes | Yes | Yes | Yes |
| Assign new work to other people | – | Yes | Yes | Yes | Yes | Yes |
| Open Backlog Health | – | Yes | Yes | – | Yes | Yes |
| Conduct the PI Review meeting | – | Yes | – | Yes | Yes | Yes |
| Publish report pages as a file | – | Yes | Yes | – | Yes | Yes |
| Create Features in bulk | – | – | Yes | Yes | Yes | Yes |
| Edit the Monthly pack text | – | – | Yes | Yes | Yes | Yes |
| Edit the shared Feature setup | – | Yes | – | – | Yes | Yes |
| Change anyone's risk, improvement or AI initiative | – | – | Yes | – | Yes | Yes |
| Post a PI review on any Feature | – | – | – | Yes | Yes | Yes |
| Save the monthly snapshot | – | – | – | Yes | Yes | Yes |
| Set up the PI Review form and dates | – | Yes | – | – | – | Yes |
| Change people, roles and month locks | – | – | – | – | Yes | Yes |
| Change streams, menu groups and dashboards | – | – | – | – | – | Yes |
