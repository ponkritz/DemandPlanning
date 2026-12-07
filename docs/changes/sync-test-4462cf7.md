---
bump: minor
---
**Changed**
- **Time Writing drafts and saves** — edited or newly selected rows are marked Unsaved. A save locks only the rows it is writing, so other rows stay editable and their changes are kept for the next save. Save and conflicting actions are disabled while the current save runs (ACT-39–ACT-42, ACT-44).
- **Leaving Time Writing** — navigation, changes to Month or Person, View as, and the guided tour ask before discarding edits. The web app also uses the browser warning for closing or reloading the tab. A save already in progress continues in the background (ACT-45–ACT-47, ACT-49–ACT-51, LIM-420).

**Fixed**
- **Failed saves and context changes** — failed rows keep their draft values for retry. Changing the month or person starts with an empty draft, so selected rows and hours cannot carry over (ACT-43, ACT-48, KB-250, KB-251).
- **Build and test dependencies** — updated compatible packages and configured browser tests to run multiple preview servers on the updated Vite version.
