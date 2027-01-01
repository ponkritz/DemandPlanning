# I&D Quality Demand Planning — Validation Package

| | |
|---|---|
| Document | VP-DPH-001 |
| Product | I&D Quality Demand Planning, the version in `package.json` and the newest entry of [RELEASE-NOTES.md](RELEASE-NOTES.md) (build number and revision in the app footer and in `build-info.json`) |
| Purpose | The validation file of the software: the documents that show what it must do, how it was built, how it was verified and validated, what its risks are and how they are controlled |
| Standards | ISO 13485:2016 §4.1.6 (validation of software used in the quality management system), arranged by the V-model and the ISO 13485 design-control elements, with a separate risk and security track (§1.1); IEC 62304 terms where they help (for example SOUP), with no claim of IEC 62304 compliance and no software safety class; FDA guidance on Computer Software Assurance (CSA) — see [DEVELOPMENT-PROCESS.md](DEVELOPMENT-PROCESS.md) §1 |
| Regulatory position | The tool is software used in the quality management system, not part of a medical device. **QA should confirm this position.** |
| Status | For approval (§5) |

Every document of the package lives in `docs/`, is versioned with the code, is bundled into each build and is shown on the Tool Documentation page of the running app, so the package always describes the build that shows it. The traceability matrix is generated from the other documents and checked by the test suite, so the chain from user need to test result cannot silently break.

## 1. Documents of the package

| # | Document | ID | Content | Standard clause |
|---|---|---|---|---|
| 1 | [REQUIREMENTS-SPECIFICATION.md](REQUIREMENTS-SPECIFICATION.md) | SRS-DPH-001 | Intended use and system boundary; stakeholders and use cases; **user requirements** (UR), **system requirements** (SR) and **detailed requirements** (verifiable "shall" rows with verification method, priority and trace); non-functional and interface requirements | ISO 13485 §7.3.3; IEC 62304 §5.2 |
| 1a | [RETIRED-REQUIREMENTS.md](RETIRED-REQUIREMENTS.md) | RET-DPH-001 | Retired requirements with their test cases and design | ISO 13485 §7.3.10 |
| 2 | [TRACEABILITY-MATRIX.md](TRACEABILITY-MATRIX.md) | generated | End-to-end trace: use case → UR → SR → detailed requirement → test case → UAT day → automated test → software component, with a gap list (empty in a valid build) | ISO 13485 §7.3.10; IEC 62304 §5.1.1(c), §5.7.4 |
| 3 | [TEST-PLAN.md](TEST-PLAN.md) | TP-DPH-001 | Test levels, environments, test data, test cases with steps and expected results, coverage matrix, result record | ISO 13485 §7.3.6; IEC 62304 §5.5–5.7 |
| 4 | [VERIFICATION-PLAN.md](VERIFICATION-PLAN.md) | — | What CI runs on every change, the manual verification, and the evidence to keep per build | ISO 13485 §7.3.6 |
| 5 | [UAT-PLAN.md](UAT-PLAN.md) | — | Acceptance testing by the intended users: participants, the eleven-day sequence of UAT cases, entry and exit criteria, feedback record | ISO 13485 §7.3.7; CSA (unscripted and scripted testing) |
| 6 | [SOFTWARE-COMPONENTS.md](SOFTWARE-COMPONENTS.md) | SC-DPH-001 | Every software component: in-house items by layer, third-party components (SOUP) with version, licence and failure effect, platforms, and the known vulnerabilities of the components with their handling | IEC 62304 §5.3, §5.3.3, §8.1.2 |
| 6a | [SWBOM.md](SWBOM.md) and `swbom.cdx.json` | generated | Software Bill of Materials: every third-party component from the lockfile with version, licence, integrity hash and scope (shipped or build / test only), also as CycloneDX 1.5 JSON | IEC 62304 §5.3.3, §8.1.2 (SOUP identification); FDA cybersecurity SBOM |
| 6b | [RELEASE-NOTES.md](RELEASE-NOTES.md) | — | Version history: every version (newest first) with its date and changes, requirement IDs and every pull request named for the release | ISO 13485 §7.3.9 (design changes); IEC 62304 §5.8.3–5.8.4 (released versions, known residual anomalies via KNOWN-ISSUES.md) |
| 10a | [CONFIGURATION-MANAGEMENT.md](CONFIGURATION-MANAGEMENT.md) | CM-DPH-001 | Configuration items, identification (version, build, tag), baselines, change control, build and release, status accounting, audits, shared team configuration | IEC 62304 §8; ISO 13485 §4.2.4, §4.2.5, §7.3.9 |
| 7 | [KNOWN-ISSUES.md](KNOWN-ISSUES.md) | KI-DPH-001 | Known bugs (KB), open issues needing a decision (OI) and accepted limitations (LIM), with severity, status and affected requirements | ISO 13485 §8.3, §8.5.2; IEC 62304 §9 |
| 7a | [FIXED-ISSUES.md](FIXED-ISSUES.md) | FI-DPH-001 | Issues fixed, closed, retired or resolved, each with the change that closed it | ISO 13485 §8.5.2; IEC 62304 §9 |
| 8 | [SECURITY-ASSESSMENT.md](SECURITY-ASSESSMENT.md) | SA-DPH-001 | Code analysis and penetration test of the build (findings and confirmed controls); product security risk assessment (threats, likelihood, impact, residual risk); mitigations traced to requirements and tests | ISO 14971 vocabulary; IEC 62304 §7 |
| 9 | [DFMEA.md](DFMEA.md) | DFMEA-DPH-001 | Design failure mode and effects analysis per function, with S/O/D ratings, design controls traced to requirements, residual ratings and open actions | ISO 13485 §7.3.3(c), §7.1; IEC 62304 §7 |
| 10 | [DEVELOPMENT-PROCESS.md](DEVELOPMENT-PROCESS.md) | SDP-DPH-001 | The development life cycle mapped to ISO 13485 §7.3, IEC 62304 and FDA CSA; the change procedure; verification strategy; configuration management; problem resolution; gaps | ISO 13485 §7.3.2; IEC 62304 §5.1 |
| 11 | [PROJECT-PLAN.md](PROJECT-PLAN.md) | — | Objective, phases, dependencies, project risks, operating ownership, backlog (with the [Code Review Backlog](CODE-REVIEW-BACKLOG.md)) | ISO 13485 §7.3.2 |
| 11a | [UI-STANDARDS.md](UI-STANDARDS.md) | UIS-DPH-001 | One way for each component type (pages, panels, forms, pop-ups, tables, buttons, tabs, messages, KPI tiles and charts, Release pages, colours and type) and the UI defaults; checked by the UI/UX reviewer | Design control (usability, consistency) |
| 12 | [azure-devops-connection.md](azure-devops-connection.md) | — | Set-up guide for the Azure DevOps connections | User documentation |
| 12a | [USER-GUIDE.md](USER-GUIDE.md) | UG-DPH-001 | The user guide: tasks with steps for every area, with screenshots and short clips made from synthetic data by `scripts/user-guide-shots.mjs`; the first document on the Tool Documentation page | User documentation |
| 13 | [README.md](https://github.com/ponkritz/Test/blob/main/README.md) (repository root) | — | User-facing description of every feature, storage model and roles | User documentation |
| 14 | [TECHNICAL-DESIGN.md](TECHNICAL-DESIGN.md) | TDS-DPH-001 | How the app does what the requirements say: the architecture overview, then the detail of each requirement area (labels, texts, layout, formats, algorithms, code names) under the requirement's ID | Design outputs |
| 14a | [HANDOVER.md](HANDOVER.md) | HO-DPH-001 | The app in short, the changes by version, what is pending, what to set up again, and how a coding agent keeps the app and its UI the same (CI-17, DOC-32) | Design transfer |
| 14b | [MOVE-GUIDE.md](MOVE-GUIDE.md) | MG-DPH-001 | The steps to move the app to a new repository, owner or web address, with undo and checklist (MOV-08) | Design transfer |
| 14c | [DATA-FLOW.md](DATA-FLOW.md) | DF-DPH-001 | Where the data comes from, where it is kept and where it goes: the chart, each flow, who can read it (DOC-29) | Design outputs; IEC 62304 §5.3 |
| 14d | [APP-MAP.md](APP-MAP.md) | AM-DPH-001 | The mind map: which page feeds which; every page, setting, data source and stored file, its code and its requirement areas (DOC-33) | Design outputs; IEC 62304 §5.3 |
| 15 | [CP_Release_Reporting_Implementation.md](CP_Release_Reporting_Implementation.md) | — | Reference: how Clinical Platform releases are counted today | Reference |

### 1.1 V-model map

The documents are arranged in numbered phases. Each phase names the ISO 13485 design-control element it serves. Files keep their names and places. The Tool Documentation page shows the same phases in the same order (DOC-17).

| Phase | Document | What it proves | Design-control element |
|---|---|---|---|
| 1 Plan | VALIDATION-PACKAGE.md | The package is complete and approved | Design and development planning |
| 1 Plan | PROJECT-PLAN.md | Phases, risks and owners are planned | Design and development planning |
| 1 Plan | DEVELOPMENT-PROCESS.md | Every change follows one controlled process | Design and development planning |
| 1 Plan | CONFIGURATION-MANAGEMENT.md | Each build is identified and its changes are controlled | Design and development planning; design changes |
| 2 Design inputs | REQUIREMENTS-SPECIFICATION.md | What the app must do: user (UR), system (SR) and detailed requirements | Design inputs |
| 2 Design inputs | RETIRED-REQUIREMENTS.md | Retired requirements stay on record with their test cases and design; no ID is used again | Design inputs |
| 2 Design inputs | UI-STANDARDS.md | One way to build each kind of screen element | Design inputs |
| 3 Risk and security | DFMEA.md | Design failure modes are found and controlled | Risk management (security track) |
| 3 Risk and security | SECURITY-ASSESSMENT.md | Threats are found and controlled; findings are tracked | Risk management (security track) |
| 4 Design outputs | TECHNICAL-DESIGN.md | How each requirement is built | Design outputs |
| 4 Design outputs | APP-MAP.md | A new owner finds every part and what it is connected to | Design outputs |
| 4 Design outputs | DATA-FLOW.md | Every place the data comes from and goes to is known | Design outputs |
| 4 Design outputs | SOFTWARE-COMPONENTS.md | Every source file and third-party component is known | Design outputs |
| 4 Design outputs | SWBOM.md | Every third-party component (SOUP) with version, licence and hash | Design outputs |
| 4 Design outputs | azure-devops-connection.md | How the app connects to Azure DevOps | Design outputs |
| 5 Verification | VERIFICATION-PLAN.md | What is checked on every build, and the evidence kept | Design verification |
| 5 Verification | TEST-PLAN.md | Every requirement has a test case with expected results | Design verification |
| 5 Verification | TRACEABILITY-MATRIX.md | The chain from need to test has no gap | Design verification |
| 5 Verification | CODE-REVIEW-BACKLOG.md | Code review findings are recorded and tracked | Design review |
| 6 Validation | UAT-PLAN.md | The intended users accept the app for its intended use | Design validation |
| 7 Release and transfer | RELEASE-NOTES.md | What changed in each version | Design transfer; design changes |
| 7 Release and transfer | KNOWN-ISSUES.md | Open bugs, issues and accepted limits of the release | Design transfer |
| 7 Release and transfer | FIXED-ISSUES.md | Record of the issues solved and how | Design transfer |
| 7 Release and transfer | HANDOVER.md | A new owner can take over the repository and keep the app the same | Design transfer |
| 7 Release and transfer | MOVE-GUIDE.md | The app can move to a new address without losing its users | Design transfer |
| 7 Release and transfer | QUICK-START.md, USER-GUIDE.md, README.md | Users can learn and use the app | Design transfer |
| Reference | CP_Release_Reporting_Implementation.md | How one feature works today | — |

The Tool Documentation page shows the User guide and the Quick start first, under **Start here**, so that users find them (DOC-12, DOC-16). They still belong to phase 7.

**The V pairs.** Each design level on the left side of the V is checked by a test level on the right side:

| Left side (design) | Right side (test) | Where |
|---|---|---|
| User requirements (UR) | User acceptance tests | UAT-PLAN.md |
| System requirements (SR) | System tests (L3 manual cases) | TEST-PLAN.md §6 |
| Detailed requirements and technical design | Unit tests (L1) and end-to-end tests (E2E) | TEST-PLAN.md §6; `tests/`, `e2e/` |

## 2. How the package is kept valid

| Rule | Enforced by |
|---|---|
| Every change updates the requirements, test cases, coverage matrix, UAT plan, README and the affected package documents in the same pull request | CLAUDE.md working rules; pull-request review |
| Every requirement in force has at least one test case; every test case names existing requirements; every UAT day names live test cases; the requirement levels chain UR → SR → detailed without gaps | `tests/traceability.test.mjs` (part of `pnpm test`, run by CI on every pull request) |
| The traceability matrix equals the one generated from the documents of the build | `tests/traceability.test.mjs` (`node scripts/traceability.mjs --check`) |
| Each package document has its required sections; every requirement, test-case, mitigation, DFMEA and issue ID cited in the package exists | `tests/validation-package.test.mjs` |
| Every source file is listed as a software component | `tests/traceability.test.mjs` |
| The documents shown in the app are the ones of its build | `src/docs/index.ts` bundles `docs/*.md`; `tests/markdown.test.mjs` fails when a document is not bundled |
| The repeatable UAT scenarios pass against the built app | `pnpm test:e2e` (Playwright, Chromium) in CI |
| Third-party components have no known vulnerability | Daily scheduled `pnpm audit` and update; CI with a frozen lockfile |

## 3. Validation summary for this build

| Item | Result | Evidence |
|---|---|---|
| Requirements | Counts in the header of the matrix | TRACEABILITY-MATRIX.md header |
| Trace gaps | 0 | TRACEABILITY-MATRIX.md §8 |
| Automated tests | `pnpm test`: all unit, storage, document and traceability tests pass; `pnpm test:e2e`: the UAT scenarios of SOFTWARE-COMPONENTS.md §1.10 pass | CI log of the build (VERIFICATION-PLAN.md) |
| Static checks | `tsc -b`, `oxlint`, version check: clean | CI log |
| Dependency audit | The daily audit reports no open advisory, or KNOWN-ISSUES.md names it | SOFTWARE-COMPONENTS.md §4 |
| Security assessment | Every finding has a status; open ones have a planned action | SECURITY-ASSESSMENT.md §2–3 |
| DFMEA | Counts in the summary; every residual RPN of 15 or more names its decision | DFMEA.md §12 |
| Known bugs open | The known bugs still open or accepted, none blocking; fixed ones are kept in FIXED-ISSUES.md | KNOWN-ISSUES.md §1.1 |
| Manual system tests (L3) and UAT (L4) | To be run on the released build per TEST-PLAN.md §8 and UAT-PLAN.md; the result record and the UAT sign-off complete this package | TEST-PLAN.md §8; UAT feedback record |

## 4. Intended use statement

The software supports Quality Engineering demand planning: reading work items from Azure DevOps and release documents from Windchill exports; recording planned and actual hours on Azure DevOps Tasks; showing capacity, utilization, releases and baselines; sharing planning data through a private Git repository. It is used by the I&D Quality team in a browser (GitHub Pages) or as a desktop application. It is not part of a medical device, does not make or record product decisions by itself, and leaves Azure DevOps, Windchill and the governed repository as the systems of record. Validation covers this use and the risk classification in DEVELOPMENT-PROCESS.md §1.

## 5. Approval

The package for a build is approved when the CI run of that build is green, the result record and the UAT sign-off are filed, and the people below have signed.

| Role | Name | Date | Signature |
|---|---|---|---|
| Product / process owner | | | |
| Application owner | | | |
| Quality assurance | | | |
| Information security (for SECURITY-ASSESSMENT.md) | | | |
