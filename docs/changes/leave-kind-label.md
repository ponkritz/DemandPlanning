---
bump: patch
---
**Fixed**
- **Time Writing: a leave or training row says what it is** — under the Team Holidays and Training Epic every row of a person shows the same Feature title, and the pill said only "Leave" or "Training", so a PTO row and a Sick Leave row looked the same. The pill now names the type — **PTO**, **Sick Leave**, **Unplanned Leave** or **Training** — read from the row's User Story title, else from the month Task's title, in Your activities and in the Leave and training suggestions; "Leave" only when neither title says which. A User Story with a title of its own (a named training, for example) shows that title in the small line under the row. Display only: no Azure DevOps item, hours figure or export changes (ACT-30).

TC-ACT-25.
