# Configuration management plan

Document ID: CM-DPH-001 · Applies to: I&D Quality Demand Planning (web app and desktop app) · Related: [DEVELOPMENT-PROCESS.md](DEVELOPMENT-PROCESS.md) §8, [RELEASE-NOTES.md](RELEASE-NOTES.md), [SWBOM.md](SWBOM.md), [VERIFICATION-PLAN.md](VERIFICATION-PLAN.md).

This plan says what is under configuration control, how each item is identified and changed, how a version is built and released, and how its state is recorded and checked (IEC 62304 §8; ISO 13485 §4.2.4, §4.2.5, §7.3.9).

## 1. Configuration items

| Item | Where | Identified by | Changed by |
|---|---|---|---|
| Application source (web, desktop shell, scripts) | This repository: `src/`, `electron/`, `scripts/`, `index.html`, `vite.config.ts`, `tsconfig*.json` | Git revision; version `x.y.z` in `package.json` | Pull request to `main` (§4) |
| Tests and test data | `tests/`, `e2e/` (with `e2e/fixtures`) | Git revision | Pull request, with the requirement and test case it covers |
| Documents (Validation Package, release notes, this plan) | `docs/`, `README.md`, `CLAUDE.md`, `AGENTS.md` | Git revision; document ID in each document; bundled into each build (Tool Documentation page) | Pull request, in the same pull request as the code they describe |
| Third-party components (SOUP) | `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` (overrides) | Exact versions and integrity hashes in the lockfile; [SWBOM.md](SWBOM.md) / `swbom.cdx.json` | Pull request; daily dependency check (§7) |
| Build and release definition | `.github/workflows/build-and-deploy.yml`, `electron-builder` settings in `package.json` | Git revision | Pull request |
| Build outputs | GitHub Pages (web app), GitHub release `desktop-latest` (installers, `SHA256SUMS`, `latest.json`), tagged releases `vX.Y.Z` | Version, CI build number and Git revision in `build-info.json` and `latest.json`; SHA-256 per installer | Only by CI (§5); never by hand |
| Shared team configuration | The private data repository (default `example-org/InD_DemandPlanningStorage`): `azure-views.json` (connections and stream mapping), `access.json` (roles), `feature-setup.json`, the Monthly pack setup and template, the planning data (one file per part in `setup/` next to the data file, GIT-41; `planning-data.json` kept unchanged as the copy apps older than v15 read until a later release removes it, LIM-380, OI-23), snapshots and analysis files, the On-Demand pages in `on-demand/` (one file or folder per page, named `<page name>--<page id>`, OND-120; `on-demand/app-update-required.json` names the oldest app version that reads them, OND-121) | Git commit history of that repository | The app, by users whose role allows it (Manage shared settings for the setup files); every save is a commit |
| Per-user configuration | Browser or desktop local storage: PATs (one per server), connections, view preferences | Not identified; never shared | The user; PATs never leave the device (no Git or backups) |

Not configuration items: local `node_modules`, `dist/` and `release/` build folders, and data in Azure DevOps or Windchill (owned by those systems).

## 2. Identification

- **Version** `x.y.z` (semantic) in `package.json`, checked by `scripts/verify-version.mjs`:
  - **major**: a change that breaks existing data, the shared setup files in the data repository, or the way users work (they must be told before they update);
  - **minor**: a new or changed feature, report or rule;
  - **patch**: a fix, a dependency update, or documentation only.
- **Build number**: the CI build of a merge to `main`; with the Git **revision** it is in `build-info.json`, the app (Force Update dialog) and `latest.json` per platform.
- **Tag** `vX.Y.Z` on the release commit of each version (CI-11), created by CI (§5, CI-10); a tag pushed by hand must equal the version (CI-05).
- **Documents** carry a document ID (see [VALIDATION-PACKAGE.md](VALIDATION-PACKAGE.md)); their revision is the version they ship with.

## 3. Baselines

A **baseline** is a tagged version: the source, documents, lockfile and workflow at the tag, the build outputs of its CI run, and its Validation Package (the documents bundled into that build). The released baseline is the newest tag whose CI run passed; [RELEASE-NOTES.md](RELEASE-NOTES.md) lists every baseline with what changed.

## 4. Change control

Every change is a pull request to `main`:

1. Start from the request: requirement rows, test cases and document changes are identified first (CLAUDE.md; DEVELOPMENT-PROCESS.md §4).
2. In the same pull request: the code, the tests, the documents (requirements, test plan, UAT, README, known issues, DFMEA, security assessment, software components, and the SWBOM when the lockfile changed, as they apply) and **one change note** `docs/changes/<name>.md`. The note holds the bump type (§2) and the release-notes text ([changes/README.md](changes/README.md)). The pull request does not change the version, the top of RELEASE-NOTES.md, the traceability matrix or the row counts of DFMEA.md §7 and KNOWN-ISSUES.md: CI writes them after the merge (CI-09, CI-11), so open pull requests do not conflict on them.
3. Before pushing: `npx tsc -b`, `pnpm lint`, `pnpm test` (includes the traceability, SWBOM, change-note and release-notes checks), `pnpm build:web`, `pnpm test:e2e` when the UI changed.
4. CI runs on the pull request (Windows packaging, unit tests, E2E); the pull request is merged (squash) only when CI is green, with the expected head revision.
5. After the merge: the job *Write release commit* turns the change notes into the version, its release-notes entry and the regenerated SWBOM, traceability matrix and row counts, and pushes them as one release commit. CI then builds and publishes that commit, tags it `vX.Y.Z` and publishes its release (§5). Nobody tags or bumps by hand.

Emergency fixes follow the same steps; there is no path to `main` that skips CI.

## 5. Build and release

- **Desktop installers only where asked for (CI-14):** each installer is built and published only in a repository whose Actions variable for it is `true` (Settings → Secrets and variables → Actions → Variables): `BUILD_WINDOWS_INSTALLER` (Windows installer) and `BUILD_MACOS_INSTALLER` (macOS disk image). Without the Windows one a repository still validates on Windows and checks the desktop app without an installer (CI-15: packaged as a folder, then started); without the macOS one the macOS job is skipped. Each version's release carries the installers that were built, the web app is deployed either way, and `desktop-latest` keeps the last build of an installer that is switched off; clearing a variable is how that installer is stopped. The variables replace the one `BUILD_INSTALLERS` (11 Dec 2026). A copy of the repository that sets them builds its own installers; its desktop app must then be pointed at that copy's `desktop-latest` release (`electron/desktop-update.cjs`, a fixed address — DSK-07, SM-13).
- **The desktop updater may follow a moved repository only where allowed (MOV-06):** the Actions variable `ALLOW_UPDATE_SOURCE_CHANGE` (Settings → Secrets and variables → Actions → Variables) is baked into each build; `true` allows it. Without it (the default) the desktop app always updates from the built-in repository's `desktop-latest` release, whatever Admin → App address says. Turn it on only for a move, in the repository the installed apps update from.
- **Every merge to `main`** builds and tests the app, deploys the web app to GitHub Pages, and — where the installers are built — publishes the installers with `SHA256SUMS` and `latest.json` to the `desktop-latest` release. The desktop updater downloads only from there and verifies the SHA-256 (DSK-07…09).
- **The tagged release:** when the validation, macOS (where built) and end-to-end jobs of that merge pass, the job *Tag and publish versioned release* tags the release commit `vX.Y.Z` (the version in `package.json`). It publishes the GitHub release with the version's entry from RELEASE-NOTES.md (`scripts/release-entry.mjs`) and, where built, both installers and their SHA256SUMS files (CI-10). It runs no dependency code (CI-07). When that release already exists (no change note was merged) it changes nothing. Runs on `main` are not cancelled by a later merge, so every version is tagged; a merge while a run builds waits, and its notes go into the next release commit (CI-11). A tag pushed by hand runs the same job.
- **Rollback:** revert the change by a new pull request (with its own change note, patch); a published version is never replaced in place. The web app follows `main`; desktop users update to the newest `desktop-latest` build.

## 6. Status accounting

| Question | Answer kept in |
|---|---|
| What changed in each version, and when? | [RELEASE-NOTES.md](RELEASE-NOTES.md); the merged pull requests; the tags |
| Which version and build is running? | The app (Force Update dialog: version, build number, build ID); `build-info.json`; `latest.json` |
| Which requirements, tests and components does a version have? | [TRACEABILITY-MATRIX.md](TRACEABILITY-MATRIX.md) and [SOFTWARE-COMPONENTS.md](SOFTWARE-COMPONENTS.md) of that version |
| Which third-party components and licences? | [SWBOM.md](SWBOM.md) / `swbom.cdx.json` of that version |
| Which bugs and limitations are open? | [KNOWN-ISSUES.md](KNOWN-ISSUES.md) of that version |
| Who changed the shared setup, and when? | The commit history of the data repository |

## 7. Configuration audits and checks

Automatic, on every pull request and merge (`pnpm test`, CI):

- `scripts/verify-version.mjs`: the version is `x.y.z`; a tag equals the version.
- `tests/release-notes.test.mjs` (TC-CI-06): the release job runs on main after the Windows, macOS and end-to-end jobs, takes its notes from the version's entry and leaves an existing release alone.
- `tests/release-notes.test.mjs`: the newest version in RELEASE-NOTES.md is the version in `package.json`, versions are unique and in descending order, and every version has an entry.
- `scripts/traceability.mjs --check`: the traceability matrix is current and complete.
- `tests/validation-package.test.mjs`: IDs are unique; on main the counts of DFMEA.md and KNOWN-ISSUES.md are current (`scripts/release-changes.mjs --counts` writes them).
- `scripts/swbom.mjs --check` (in `tests/swbom.test.mjs`): the SWBOM lists exactly the lockfile's components.
- `pnpm install --frozen-lockfile`: the build uses exactly the locked components.

Daily: the scheduled dependency check runs `pnpm audit`, updates within the allowed ranges, regenerates the SWBOM, scans for secrets and opens a pull request (with a patch version) when anything changed.

Per release, by hand: the UAT and manual checks of the verification plan, recorded with the version and build number (VERIFICATION-PLAN.md; TEST-PLAN.md §8).

## 8. Shared team configuration

The shared setup files in the data repository are configuration of the running app, not of the software: they change without a new version. Control:

- Only roles with **Manage shared settings** change the stream mapping and the other shared setup files in the app; every change is a commit, so it can be inspected and reverted in the data repository.
- The admin's **stream mapping** is enforced on every user at their next start (CON-79); a user's own connections outside it stay local.
- PATs are never written to the data repository or backups; one PAT per server stays in each user's browser or desktop app.
- Writes to Azure DevOps go to dev.azure.com only; on-premises servers are read-only.
