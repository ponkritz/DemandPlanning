---
bump: minor
---
**Added**
- **DP milestone Sprints preview** — the app can move milestone User Stories to the appropriate Sprint and close eligible PRD, SFV and DT stories. IQOQ stays open for verification. Automatic updates are off by default, require the appropriate permissions, and skip ambiguous matches (DMS-01–DMS-19, EPS-10).
- **Connection speed** — measurements now include Git copies, Git storage at startup and page rendering. My settings lists every configured connection and shows when a measurement is unavailable. The measurements stay on the current device (SPD-29–SPD-36).
- **Desktop leave confirmation** — closing, reloading or updating the desktop app asks for confirmation while Time Writing has unsaved hours or a save or background job is running (ACT-49, ACT-52).

**Fixed**
- **Time Writing fetch performance** — the DP milestone plan is calculated only when automatic updates are enabled or a page needs it. Close-date history lookups are cached by work-item version so a later fetch can reuse the result (DMS-20, KB-253, FET-24, KB-252).
