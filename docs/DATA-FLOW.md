# Data flow (DF-DPH-001)

Where the app's data comes from, where it is kept and where it goes. Each number in the chart is a row of the table in
section 2.

## 1. The chart

![Data flow: Azure DevOps, on-premises servers, Windchill and your files on the left; the app in the middle; Azure DevOps, Git storage, downloads and published pages on the right](diagrams/data-flow.svg)

## 2. Each flow

| No. | From | To | What | When |
|---|---|---|---|---|
| 1 | Azure DevOps cloud (dev.azure.com) | App | Features, User Stories, Tasks with their hours, sprints, teams, comments, change history | At start, and with **Refresh** |
| 2 | On-premises Azure DevOps servers | App | Releases and documents of the streams. Read only | At start when your network reaches the server, and with **Refresh** |
| 3 | Windchill | App | Release documents, in an export file that you save in Windchill. The app does not connect to Windchill | When you upload |
| 4 | Files you choose | App | Excel or CSV rows, historical hours, the PowerPoint template, a JSON backup | When you upload |
| 5 | App | Azure DevOps cloud | New and changed work items, hours, states, sprints, comments and PI reviews | When you save. The job DP milestone Sprints also writes by itself, once a day at most, when a Tool Owner switched it on |
| 6 | App | Git storage (GitHub) | Shared setup, roles, added pages with their rows, risks, improvements and AI initiatives, meetings, historical hours, and the last on-premises and Windchill data | When you save, after a fetch from the on-premises servers, and after a Windchill upload |
| 7 | Git storage (GitHub) | App | The same files, and who changed what | At start, and when someone else saved |
| 8 | App | Files you download | Tables as Excel or CSV, the Monthly pack and PI Review as PowerPoint, HTML, PDF, the JSON backup | When you download |
| 9 | App | A folder you choose | A page as one HTML file with its data | When you publish, or on the schedule you set |
| 10 | The app's own web address and GitHub Releases | App | New versions. The desktop app checks the installer's SHA-256 | At start, and when you update |

## 3. What is kept where

| Place | What | Who can read it |
|---|---|---|
| This computer (browser or desktop app) | The last data fetched, connections, tokens, work email, drafts, your own settings | Anyone who uses this browser profile or Windows account |
| Git storage | The files of flow 6. They hold names, work emails and, when imported, historical hours per person | Everyone with access to the repository |
| Azure DevOps | The work items and their hours | As set in Azure DevOps |
| Downloads and published pages | The data shown when the file was made | Everyone who gets the file |

## 4. What does not happen

- **On-premises servers and Windchill** are never written to.
- **Tokens** are not in Git, backups, downloads or published pages. Each goes only to the server it belongs to.
- **Hours fetched from Azure DevOps** are not saved in Git as a data set. A page you add, a meeting or a published page
  can hold figures made from them.
- **A published page** sends and fetches nothing: it only shows the data in the file.

The threats and controls of each connection are in the [Security assessment](SECURITY-ASSESSMENT.md); the files in
[Technical design](TECHNICAL-DESIGN.md).
