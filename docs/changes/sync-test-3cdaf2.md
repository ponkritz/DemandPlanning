---
bump: minor
---
**Added**
- **Page tabs and Insights** — add, name and arrange tabs on existing pages, add Insights to a dashboard or table, and build KPI tiles and charts from Team Capacity’s filtered workload. Shared tab layouts and Team Capacity charts are saved in Git (PGB-33–PGB-39).
- **Team Capacity status** — separate Plan and Actual statuses use configurable thresholds and utilization bands. The view opens grouped by Role and Region, with subtotals and a shared status filter. The Stream filter remains available for narrowing work (CAP-66, CAP-72, CAP-80–CAP-84, UI-35–UI-37).
- **Publishing controls for Time Writing** — interactive HTML defaults to totals without names and suppresses figures covering fewer than three people. Publishers can explicitly choose named results or allow synthetic sample hours, with those choices stated in the export (OND-143, OND-144).

**Changed**
- **Time Writing** — the activities controls stay in the page header. Training remains with work, while the Leave and holidays block shows each regional holiday once and provides Edit hours for eligible users. Staff can add a User Story or Task under their own absence Feature (ACT-31–ACT-38, CAP-73, CAP-76, SET-48).
- **Person picker and fetch results** — person pickers omit people marked Not part of the team. Fetch outcomes and errors are recorded in Background jobs (NAV-57, FET-22, FET-25).

**Fixed**
- **Shared controls and Git saves** — release-page controls share one row, filter lists open fully above short panels, and Add page reports failed or timed-out GitHub requests without leaving the dialog stuck (QV-73, UI-33, UI-38, PGB-32, GIT-46).
- **Build dependencies** — updated compatible build-time package versions.

- Align the Team Capacity Reset filters button with its filter controls (CAP-80, TC-CAP-50).
