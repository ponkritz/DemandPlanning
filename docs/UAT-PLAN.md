# UAT Plan

## Participants

- Application Owner
- One Admin or Process Owner
- Three to five QE Contributors across Junior/Senior bands
- One dashboard-only stakeholder

## UAT sequence (eleven days)

The scenarios are the test cases marked **UAT** in [TEST-PLAN.md](TEST-PLAN.md). The repeatable ones are also automated in the end-to-end suite (`pnpm test:e2e`, SOFTWARE-COMPONENTS.md §1.10), which runs in CI. The named users perform the UAT days below on the released build. The features with a high process risk (writes to Azure DevOps, credentials) are scripted; the rest is exploratory (DEVELOPMENT-PROCESS.md §6).

| Day | Focus | Test cases |
|---|---|---|
| 1 | Install and open the web and desktop app; menu and Home; fetch and auto-save; record a risk, an improvement and an AI initiative | TC-NAV-01, TC-NAV-06, TC-NAV-24, TC-CON-03, TC-FET-02, TC-FET-08, TC-DSK-03, TC-NAV-42, TC-NAV-72, TC-NAV-73, TC-NAV-75, TC-NAV-76, TC-NAV-53, TC-SPD-06, TC-SPD-16, TC-RSK-01, TC-IMP-01, TC-AII-01, TC-REC-01, TC-RCF-12, TC-RCF-16, TC-REC-11, TC-REC-13, TC-RFE-07, TC-NAV-60, TC-RIN-04 |
| 2 | Time Writing: the month, planned and actual hours, holidays, locks, save and unsaved changes | TC-ACT-02, TC-ACT-03, TC-ACT-20, TC-CAP-35, TC-CAP-46, TC-CAP-94, TC-CAP-104, TC-ACT-30, TC-ACT-32, TC-ACT-38, TC-SET-33, TC-MON-12 |
| 3 | My Tasks [Board]: create, move, close and check Features, User Stories and Tasks | TC-ATM-03, TC-ATM-04, TC-ATM-28, TC-ATM-29, TC-ATM-20, TC-ATM-11, TC-BKL-02, TC-BKL-21, TC-BKL-55, TC-BKL-23, TC-BKL-50, TC-NAV-59 |
| 4 | Dashboard, My dashboard, Team Capacity, Git storage, and PI Review from review to meeting | TC-OV-11, TC-OV-15, TC-CAP-84, TC-PSN-04, TC-PSN-05, TC-NAV-20, TC-NAV-21, TC-GIT-02, TC-GIT-64, TC-MYD-07, TC-MYD-22, TC-MYD-24, TC-MYD-40, TC-PIR-06, TC-PIR-09, TC-PIR-11, TC-PIR-16, TC-PIR-18, TC-PIR-23, TC-PIR-26, TC-PIR-27, TC-PIR-31, TC-PIR-34, TC-PIR-35, TC-PIR-38, TC-PIR-46, TC-PIR-51, TC-PIR-61, TC-PIR-68, TC-PIR-79, TC-PIR-84, TC-PIR-92, TC-PIR-98, TC-PIR-108, TC-PIR-114, TC-UI-18, TC-PIR-119, TC-PIR-145, TC-PIR-159, TC-PIR-167, TC-PIR-175, TC-PIR-187, TC-PIR-257, TC-PIR-269, TC-CAP-37, TC-CAP-82, TC-CAP-49, TC-CAP-53, TC-CAP-55, TC-GIT-42, TC-PIR-281, TC-DSC-15, TC-PIR-296, TC-PIR-298, TC-PIR-306, TC-PIR-307, TC-PIR-308, TC-PIR-315, TC-PIR-324, TC-PIR-332, TC-PIR-336, TC-PIR-340, TC-PIR-343, TC-PIR-370, TC-PIR-367, TC-CAP-57, TC-PIR-380, TC-PIR-384, TC-SET-43, TC-MYD-19, TC-PIR-397, TC-PIR-404, TC-PIR-357, TC-PIR-346, TC-PIR-409, TC-CAP-60, TC-CAP-81 |
| 5 | Force Update, backup and restore, the Tool Documentation page and Ask the app | TC-UPD-02, TC-STO-04, TC-DOC-01, TC-DOC-03, TC-DOC-20, TC-DOC-21, TC-HLP-07, TC-HLP-14, TC-HLP-15, TC-HLP-16, TC-HLP-17, TC-HLP-22, TC-NAV-77 |
| 6 | Connections and stream mapping, Release pages, the Tool Validations master list and Backlog Health | TC-CON-16, TC-CON-17, TC-CON-18, TC-CON-19, TC-CON-21, TC-CON-22, TC-SCR-01, TC-CON-61, TC-STR-06, TC-STR-18, TC-STR-22, TC-TVL-07, TC-TVL-11, TC-TVL-18, TC-TVL-25, TC-TVL-27, TC-TVL-31, TC-TVL-41, TC-TVL-42, TC-TVL-45, TC-TVL-46, TC-TVL-68, TC-CON-68, TC-SET-09, TC-PGB-26, TC-PGB-27, TC-PGB-33, TC-CMR-06, TC-CMR-14, TC-CMR-20, TC-QV-56, TC-QFC-15, TC-PIS-20, TC-STR-16, TC-TVL-64, TC-CON-124, TC-TVL-72, TC-PIS-25, TC-QV-90, TC-CON-128, TC-STR-25, TC-STR-38, TC-STR-46 |
| 7 | Roles and access, Admin and Settings pages, the change log, Reminders and Design defaults | TC-ACC-01, TC-CON-24, TC-CON-63, TC-CON-171, TC-CON-173, TC-UI-16, TC-UI-20, TC-CON-79, TC-GIT-28, TC-SET-11, TC-SET-13, TC-SET-47, TC-SET-38, TC-SET-21, TC-SET-27, TC-SET-42, TC-CAP-80, TC-UI-38, TC-REC-05, TC-REC-06, TC-PAL-14, TC-ACT-51, TC-NAV-81, TC-CON-186, TC-BRD-07, TC-BRD-13, TC-BRD-30, TC-BRD-32, TC-REC-30, TC-UI-55, TC-UI-60 |
| 8 | Menu order, Backlog Health, Feature setup per Epic, templates and DP bulk creation | TC-NAV-17, TC-SCR-02, TC-SCR-03, TC-ACC-02, TC-CON-23, TC-CON-26, TC-ATM-08, TC-BKL-06, TC-BKL-52, TC-DPF-06, TC-DPF-09, TC-STT-01, TC-STT-04, TC-DPF-16, TC-DPF-18, TC-DPF-19, TC-EPS-09, TC-CON-105, TC-DMS-01, TC-PGB-34, TC-PGB-48 |
| 9 | Holidays, capacity settings and profiles, people, and use on a phone or tablet | TC-CAP-02, TC-CAP-09, TC-CAP-11, TC-CAP-12, TC-CAP-13, TC-CAP-14, TC-CAP-16, TC-CAP-17, TC-CAP-18, TC-CAP-20, TC-CAP-21, TC-CAP-22, TC-CAP-31, TC-GIT-05, TC-NAV-31, TC-NAV-32, TC-NAV-22, TC-PGB-30 |
| 10 | First-time setup, Get started and the guided tour | TC-NAV-33, TC-NAV-38, TC-NAV-69, TC-NAV-39, TC-NAV-40, TC-NAV-41, TC-CON-166, TC-CON-167, TC-CON-168, TC-CON-28, TC-NAV-34, TC-BKL-04, TC-CON-31, TC-CON-32, TC-BKL-05, TC-QV-08, TC-TOUR-01, TC-TOUR-02, TC-TOUR-04, TC-TOUR-06 |
| 11 | Release counts, the Monthly pack, On-Demand pages, dashboards, charts and published reports | TC-GIT-23, TC-QV-10, TC-QV-118, TC-QV-14, TC-QV-16, TC-CAP-03, TC-CON-39, TC-CON-40, TC-CON-41, TC-QV-18, TC-QV-19, TC-PCK-04, TC-MYD-05, TC-QV-23, TC-QV-25, TC-OND-01, TC-OND-09, TC-OND-16, TC-PGB-01, TC-DSH-01, TC-CHT-01, TC-OND-40, TC-OND-46, TC-OND-21, TC-GIT-11, TC-OND-33, TC-CHT-13, TC-CHT-29, TC-CHT-37, TC-CHT-41, TC-CHT-42, TC-DSH-16, TC-OND-54, TC-OND-58, TC-OND-94, TC-CHT-56, TC-CHT-58, TC-QV-47, TC-OND-98, TC-OND-99, TC-OND-100, TC-CHT-70, TC-LST-09, TC-OND-129, TC-OND-133, TC-OND-136, TC-DSH-17, TC-DSH-18, TC-DSH-23, TC-PGB-18, TC-OND-142, TC-PGB-21, TC-PUB-06, TC-PUB-13, TC-OND-155, TC-OND-158, TC-QV-57, TC-QV-61, TC-QV-69, TC-QV-92, TC-QV-95, TC-QV-102, TC-NAV-65 |

## Entry criteria

- Verified Release 1 build and SHA-256 checksum
- Synthetic or approved masked test dataset
- Named UAT users
- Known limitations and issue log ([KNOWN-ISSUES.md](KNOWN-ISSUES.md))

## Exit criteria

- No open critical/high defects
- All core scenarios passed by at least one non-developer user
- Owner signs off lock behaviour, audit evidence and the open issues in KNOWN-ISSUES.md
- Support owner, rollback route and production prerequisites confirmed

## Feedback record

Each issue should capture scenario, expected/actual result, screenshot, severity, user role, month and build version. Enhancements that do not block Release 1 move to the phased backlog.

**TC-NAV-39, PAT before Git:** In a new browser and the Windows app, enter the Azure DevOps project URL and PAT before connecting Git. Connect Git, then select Detect from my token. Verify the displayed email and save it. Check that an unrelated organization does not receive that PAT.

**TC-DOC-05, release author and pull requests:** Open Tool Documentation → Version history. Check Author against the account when a release note names it; older notes without an author stay blank. Search for a PR that is not the last PR named in a release and confirm the single release row shows every distinct PR in notes order. Export the table and confirm all PRs are included.
