# Project Plan

## Objective

Give Software Quality Engineering and System Quality Engineering, one shared function of 20–25 users, one tool for demand planning in place of the monthly spreadsheets.

## State of the plan

The first plan had six phases. Its working-day estimates are no longer of use; this is where each phase stands.

| Phase | Outcome planned | State |
|---|---|---|
| Release 1 build and test | Activities, effort, locks, dashboards, admin | In use. Baselines were built and later removed (NAV-65). |
| Production connection | Company sign-in and access groups | Not built. Each user enters a personal access token per server; roles are kept in the app (Role rights). |
| Reporting | Monthly pack | In use: PowerPoint pack (PCK area). |
| Release integrations | Azure DevOps and Windchill releases | In use for all streams (QV, STR areas); Windchill through CSV export. |
| AI insights | Summaries with sources | Not built as planned. The insights are fixed calculations. |

## Dependencies

- A company code-signing certificate and an approved way to distribute the desktop app. The installers are not signed; the updater checks SHA-256 only (R-06, LIM-05).
- Sample exports from the source systems where an open issue asks for one ([KNOWN-ISSUES.md](KNOWN-ISSUES.md) §1.2).

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| The tool is maintained by one person | [Handover](HANDOVER.md) and [Move guide](MOVE-GUIDE.md), pull request checks, tagged releases, restore rehearsal |
| Users do not update regularly | Time Writing on one page, the unsaved and not-updated signs, month locks |
| Plan or actuals changed after the deadline | Separate plan and actual locks for each month |
| The unsigned desktop app is blocked | Use the web app; company certificate |

## Who does what

| Role | Responsibility |
|---|---|
| Product owner | Approves requirements, UI rules and accepted risks |
| Tool Owner | Stream mapping, shared connections, menu groups, co-owners |
| Admin | People, roles, capacity settings, month locks |
| Scrum Master, Product Owner, Team Member | Their own work and the rights set in Admin → People & access → Role rights |

## Backlog

Open bugs, open issues and limitations are in [KNOWN-ISSUES.md](KNOWN-ISSUES.md). The [Code Review Backlog](CODE-REVIEW-BACKLOG.md) is an imported review; each finding has its outcome.

One item is kept only here: **dates typed as text in imports** (DEF-20, DEF-51) — the history import reads "05/10/2026" as day/month, the Windchill import as month/day; the owner checks the real files before one rule is chosen.
