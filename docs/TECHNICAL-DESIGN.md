# I&D Quality Demand Planning — Technical Design

| | |
|---|---|
| Document | TDS-DPH-001 |
| Part of | [VALIDATION-PACKAGE.md](VALIDATION-PACKAGE.md), phase 4 Design outputs |
| Design inputs | [REQUIREMENTS-SPECIFICATION.md](REQUIREMENTS-SPECIFICATION.md) |
| Status | Skeleton. The detail of each area moves here when the area is rewritten in Simple English ([DEVELOPMENT-PROCESS.md](DEVELOPMENT-PROCESS.md) §12). |

## 1. Purpose

The requirements say **what** the app shall do. This document says **how** the app does it.

- It holds the detail that does not belong in a requirement row: labels, exact wording, layout, error texts, file formats, algorithms and code names.
- Each detail sits under the ID of the requirement it belongs to, in the section of that requirement's area.
- The area sections use the same prefixes as the requirements.
- Until an area is rewritten, its detail is still in the requirement rows.

## 2. Architecture overview

| Part | How it works |
|---|---|
| Web app | A single-page app written in TypeScript against the React API and rendered with Preact (`preact/compat`, NFR-10). Vite builds it. GitHub Pages hosts it. There is no server of its own (NFR-01). |
| Desktop app | An Electron shell (`electron/main.cjs`) loads the same built web app from disk. It runs on Windows and macOS (DSK area). The installer and update feed keep the name Demand-Planning-Hub. |
| Desktop proxy | In the desktop app, Azure DevOps, Windchill and SharePoint requests go through the main process (`electron/azure-devops.cjs`, `windchill.cjs`, `sharepoint-file.cjs`). It uses the system certificate store and proxy, so on-premises servers work. It times out after 45 s and removes the PAT from error texts (NFR-03, NFR-05). |
| Azure DevOps | The app reads work items, iterations, areas and fields over REST (IF-01). It writes only a fixed set of fields (IF-02), and only to dev.azure.com. On-premises Azure DevOps Server is read-only, in the web app and in the desktop proxy. Every write is read back (NFR-04). |
| Credentials | PATs stay in browser or desktop local storage. They never go to Git, backups or SharePoint. There is one PAT per server. |
| Local storage | App data is kept in IndexedDB; settings and remembered choices in localStorage (STO area, NFR-02). |
| Git storage | Shared planning data, page files, snapshots and setup are JSON files in a private GitHub repository, read and written through the GitHub contents and Git Data APIs (GIT area, IF-03). Saves are queued and merged (GIT-17). |
| Lazy modules | The first download holds the shell and the Home page. Every other page, the documents and most pop-ups are separate chunks, loaded when first used (`src/appModules.ts`, NFR-08). |
| Documents | The Documentation page bundles `docs/*.md` at build time (`src/docs/index.ts`), so the app shows the documents of its own build (DOC-02). |
| Updates | The web app checks its build manifest (UPD area). The desktop updater downloads only from the fixed `desktop-latest` release and verifies SHA-256 (DSK area). |

## 3. Detail by requirement area

Each section takes the detail of its area when the area is rewritten. Write it under the requirement ID, for example `#### OND-28`.

### Navigation and layout (NAV)

Detail for NAV-xx requirements goes here.

### Overview and Team overview (OV)

Detail for OV-xx requirements goes here.

### Azure DevOps connections and views (CON)

Detail for CON-xx requirements goes here.

### Fetching and saving Azure DevOps data (FET)

Detail for FET-xx requirements goes here.

### Time Writing naming rules (TWN)

Detail for TWN-xx requirements goes here.

### Monthly Time Writing (MON)

Detail for MON-xx requirements goes here.

### My Tasks [Board] (ATM)

Detail for ATM-xx requirements goes here.

### Time Writing backlog view (BKL)

Detail for BKL-xx requirements goes here.

### Read-only query views and Releases (QV)

Detail for QV-xx requirements goes here.

### Dashboard (OVR)

Detail for OVR-xx requirements goes here.

### Capacity model (CAP)

Detail for CAP-xx requirements goes here.

### Baselines (BAS)

Detail for BAS-xx requirements goes here.

### Git storage (GIT)

Detail for GIT-xx requirements goes here.

### Snapshots (SNP)

Detail for SNP-xx requirements goes here.

### Settings (SET)

Detail for SET-xx requirements goes here.

### Local storage, backup and recovery (STO)

Detail for STO-xx requirements goes here.

### Web update (UPD)

Detail for UPD-xx requirements goes here.

### Desktop app and updater (DSK)

Detail for DSK-xx requirements goes here.

### Sample data (SMP)

Detail for SMP-xx requirements goes here.

### Documentation (DOC)

Detail for DOC-xx requirements goes here. The first entries:

#### DOC-01, DOC-18

- `src/docs/index.ts` lists the documents (`projectDocs`). Each entry has a file, a tab label and a phase.
- `docPhases` fixes the phases and their order: Start here, 1 Plan, 2 Design inputs, 3 Risk and security, 4 Design outputs, 5 Verification, 6 Validation, 7 Release and transfer, Reference.
- Start here holds the User guide and the Quick start (DOC-12, DOC-16). The other phases follow VALIDATION-PACKAGE.md §1.1.
- `src/pages/DocsPage.tsx` shows one tab row (`role="tablist"`, "Documents"). Each phase is a group with its name above its tabs. Each tab names its phase through `aria-describedby`.
- The Version history tab sits right before Release notes, in phase 7 (DOC-15).
- A phase with no document is not shown.

### User interface (UI)

Detail for UI-xx requirements goes here.

### Build and deployment (CI)

Detail for CI-xx requirements goes here.

### QE Mapping (QEM)

Detail for QEM-xx requirements goes here.

### Monthly pack (PCK)

Detail for PCK-xx requirements goes here.

### Insights workspace (WSP)

Detail for WSP-xx requirements goes here.

### My dashboard and team insights (MYD)

Detail for MYD-xx requirements goes here.

### Historical hours (HIS)

Detail for HIS-xx requirements goes here.

### Time Writing (ACT)

Detail for ACT-xx requirements goes here.

### Planning Overview (OVW) *(retired)*

Detail for OVW-xx requirements goes here.

### Capacity vs Actual (CVA) *(retired)*

Detail for CVA-xx requirements goes here.

### KPI tracker (KPT)

Detail for KPT-xx requirements goes here.

### DP releases: QE and bulk Features (DPF)

Detail for DPF-xx requirements goes here.

### Content releases: bulk Features (CNB)

Detail for CNB-xx requirements goes here.

### Epic setup (EPS)

Detail for EPS-xx requirements goes here.

### Admin overview, search and history (ADM)

Detail for ADM-xx requirements goes here.

### User Story templates (STT)

Detail for STT-xx requirements goes here.

### On-Demand pages (OND)

Detail for OND-xx requirements goes here.

### Custom streams (STR)

Detail for STR-xx requirements goes here.

### Page builder (PGB)

Detail for PGB-xx requirements goes here.

### On-Demand Dashboard pages (DSH)

Detail for DSH-xx requirements goes here.

### Chart options (CHT)

Detail for CHT-xx requirements goes here.

### Tool Validations master list (TVL)

Detail for TVL-xx requirements goes here.

### PI Review (PIR)

Detail for PIR-xx requirements goes here.

### Built-in lists (LST)

Detail for LST-xx requirements goes here.

### Publishing report pages (PUB)

Detail for PUB-xx requirements goes here.

### Guided tour (TOUR)

Detail for TOUR-xx requirements goes here.

### Connection speed (SPD)

Detail for SPD-xx requirements goes here.

### DP milestone Sprints (DMS)

Detail for DMS-xx requirements goes here.

### Project risks (RSK)

Detail for RSK-xx requirements goes here.

### Scope for Improvements (IMP)

Detail for IMP-xx requirements goes here.

### AI Initiatives (AII)

Detail for AII-xx requirements goes here.

### PI review store (DSC)

Detail for DSC-xx requirements goes here.

### Risks, improvements and AI initiatives: setup, pages and rights (REC)

Detail for REC-xx requirements goes here.

### Content / Model Releases (CMR)

Detail for CMR-xx requirements goes here.

### Records custom fields (RCF)

Detail for RCF-xx requirements goes here.

### Create Feature from records (RFE)

Detail for RFE-xx requirements goes here.

### PI Review Testing (PRT)

Detail for PRT-xx requirements goes here.

### People and access change log (PAL)

Detail for PAL-xx requirements goes here.

### Formula columns in query tables (QFC)

Detail for QFC-xx requirements goes here.

### Insights as slides of the PI Review Meeting (PIS)

Detail for PIS-xx requirements goes here.

### Broadcasts (BRD)

Detail for BRD-xx requirements goes here.

### Who adds Insights on Risks, Improvements and AI initiatives (RIN)

Detail for RIN-xx requirements goes here.

### Where the app lives — App address (MOV)

Detail for MOV-xx requirements goes here.

### Page rights on the page (PGR)

Detail for PGR-xx requirements goes here.

### Ask the app (HLP)

The search runs in the browser over the documents bundled in the build (`src/askTheApp.ts`): the User guide ranks first, then the README, then the requirements; passages under "What's new" weigh 0.3. Answers are plain text, never HTML from the documents. The drawer, README and search index load only when the drawer is first opened. Pictures come only from the build's own image files (`mediaUrl`). No network call, no key, no AI.

### Non-functional requirements (NFR)

Detail for NFR-xx requirements goes here.

### Interface requirements (IF)

Detail for IF-xx requirements goes here.
