---
bump: major
---
**Added**
- **Risks, Improvements and AI Initiatives** — records support shared Insights, table layouts and row ordering, adaptive titles, and dropdown examples entered directly or pasted. Managers can create an Azure DevOps Feature with optional action items from an improvement or AI initiative (REC-10–REC-17, RCF-15–RCF-22, RFE-01–RFE-08, UI-40).
- **PI Review reminders and filtering** — people with assigned Features still awaiting review see a reminder when their PI is nearing closure. My PI Review adds a review status filter (PIR-212–PIR-217).
- **DP milestone Sprints** — the Admin panel shows when the job last ran and when it can run again on the current device (DMS-22, DMS-23).

**Changed**
- **Breaking record file changes** — some new record settings and values use file formats that older clients cannot open. Update web and desktop clients before saving adaptive titles, dropdown examples, shared order or charts, or linked Feature settings (REC-17, RCF-09, RCF-20, RFE-08).
- **Access for people with several roles** — a permission allowed by any of their roles takes effect. To withhold a permission, remove or deny it across all roles the person holds (CON-94, CON-104, CON-130, LIM-510).
- **Windchill model releases** — use the same date and source rules as S&S IT, with configurable release-folder depth and diagnostics when no model releases are counted (CMR-13–CMR-21).

**Fixed**
- **Build and test dependencies** — updated compatible dependencies and made the GitHub mock and fetch timestamp checks deterministic (TC-GIT-28, TC-SPD-16).
