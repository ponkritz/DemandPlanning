---
bump: minor
---
**Added**
- **Publish report pages as interactive HTML** — Team Capacity, Team overview, KPI tracker, Release pages, Snapshots and Backlog Health offer an offline interactive file with the displayed KPI tiles and filtered tables. A dedicated publishing permission controls access. Reports with member figures default to totals only, and suppress figures from fewer than three people by default (PUB-01–PUB-15, LIM-401–LIM-404).

**Changed**
- **Team Capacity completion status** — Planning not completed includes members with no planned work. Actuals not completed applies when actual work falls below the configured share of planned work during the actuals update window. The Not completed tile counts both statuses (CAP-85).

**Fixed**
- **Report file publishing** — Publish now uses a file target identifier accepted by the browser picker and Windows desktop. Older access files keep roles they omit without permissions (PUB-11, OND-73, KB-248, CON-103).

DF-800–DF-803, SM-473, TC-PUB-01–TC-PUB-07.
