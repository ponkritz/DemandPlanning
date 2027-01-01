# Handover to a new owner (HO-DPH-001)

For the person or team who takes over the app: what it is, what changed, what is pending, what to set up again. No
secrets and no internal addresses here (CI-17). The steps of a move are in [MOVE-GUIDE.md](MOVE-GUIDE.md).

## 1. The app in short

- **Team:** Software Quality Engineering and System Quality Engineering, one shared function.
- **Purpose:** one place for the team's demand, capacity, hours and releases. It replaces the monthly spreadsheets.
- **Runs as:** a web app and a desktop app. There is no server of its own.
- **Reads from:** Azure DevOps, Windchill exports and manual uploads ([DATA-FLOW.md](DATA-FLOW.md)).
- **Writes to:** Azure DevOps in the cloud, and the team's Git data repository. On-premises servers are read-only.
- **Rights:** Tool Owner, Admin and the other roles are set in Admin → People & access. The app enforces them, not Git.

| To learn | Read |
|---|---|
| Use the app | [QUICK-START.md](QUICK-START.md), then [USER-GUIDE.md](USER-GUIDE.md) |
| What is connected to what | [APP-MAP.md](APP-MAP.md), then [DATA-FLOW.md](DATA-FLOW.md) |
| How it works | [TECHNICAL-DESIGN.md](TECHNICAL-DESIGN.md) |
| What it must do, and the proof | [REQUIREMENTS-SPECIFICATION.md](REQUIREMENTS-SPECIFICATION.md), [TEST-PLAN.md](TEST-PLAN.md) |
| How to change it | [DEVELOPMENT-PROCESS.md](DEVELOPMENT-PROCESS.md) |

## 2. What changed, by version

Every change with its pull request is in [RELEASE-NOTES.md](RELEASE-NOTES.md). The main steps:

| Version | Main changes |
|---|---|
| v1 | Planning, Time Writing, capacity, release details, Git storage and the Validation Package |
| v2 | My Activities, bulk actions |
| v3 | One rule for Time Writing Tasks, Feature setup |
| v4 | New utilization formula: utilized hours ÷ (contractual hours − absence hours) |
| v5 | Calculation profiles, locked figures |
| v6 | People & access, capacity roles |
| v7 | People come from Azure DevOps |
| v8 | Two people can save the same shared file; times in UTC |
| v9 | The app is read-only until the roles are loaded |
| v10 | Pages with rows: row files, row locks, drafts |
| v11 | The QE comes from an On-Demand page |
| v12 | Other views are each person's own |
| v13 | Admin in seven pages, each with its rights |
| v14 | A PI review counts only with its heading |
| v15 | Shared planning data in one file per part |
| v16 – v18 | Risks, improvements and AI initiatives: own fields, lists, Data and Insights tabs, examples |
| v19 | New Feature on one page, mandatory fields marked, original estimates |
| v20 | Tool Validations with configurable columns |
| v21 | New PI Review Meeting with team dividers and action items |
| v22 | Menu in three layers, Design defaults, own pages in My Playground, table lookups, GIT History, App address |
| v23 | No QE or Possible QE in Release Details; Create Features asks who the Features are assigned to |

**Removed on purpose:** Baselines, SharePoint, Snapshots, the Release counts page, the Pedestal register and the
QE of a release. Their
requirements and tests are in [RETIRED-REQUIREMENTS.md](RETIRED-REQUIREMENTS.md). Do not rebuild them without a decision.

## 3. What is pending

The full text of each ID is in [KNOWN-ISSUES.md](KNOWN-ISSUES.md) §1. Remove an item here when it is closed there.

**To confirm with live data or on a real computer**

| ID | Check |
|---|---|
| OI-13 | The app against a real on-premises Azure DevOps Server |
| KB-54 | The Start date field exists on a QMS-0025 Feature |
| KB-59 | The desktop app opens every page |
| KB-60 | ↻ Refresh brings new Time Writing data |
| KB-167 | A Task shown under the wrong Feature: check its User Story ID |

**Parked for later:** one box for Search and Ask the app (OI-57), matching DP releases to Features (OI-14), Undo in History (OI-15), a tile view without the side menu
(OI-16), custom stream gaps (OI-17), a Release view as a page type (OI-18), PI Review Discussions in Git (OI-19), deleted
Windchill exports (OI-20, OI-21), the old planning file in Git (OI-23), old PowerPoint reviews (OI-24, needs a sample file).

**To watch:** two browser tests that each failed once in CI without a known cause (KB-393).

**Steps only the repository owner can do**

- Protect `main` with a branch rule that still lets the workflow push its release commit.
- Turn on GitHub's setting that keeps email addresses private, for everyone who merges.
- Point the 26 old version tags to the rewritten history (KB-26).
- Rehearse the move once with [MOVE-GUIDE.md](MOVE-GUIDE.md).

## 4. What moves with the repository

- **The code and the rules.** `CLAUDE.md` holds the working rules; `AGENTS.md` points every other coding agent to them.
- **The documents.** The Validation Package ([VALIDATION-PACKAGE.md](VALIDATION-PACKAGE.md)) lists every document and its
  V-model phase. The app shows the documents of its own build on the Tool Documentation page.
- **The UI rules.** [UI-STANDARDS.md](UI-STANDARDS.md) is the rule book. The UI design skills
  (`.claude/skills/ui-*/SKILL.md`) say how to apply it, with building blocks, patterns and checklists (CI-13).
- **The checks.** `pnpm test` runs the unit tests, the traceability check, the skill check (CI-13) and the UI lint
  (CI-16). CI runs them on every pull request.
- **The agent roles.** `.claude/agents/*.md` describe the change team and the independent review team
  ([DEVELOPMENT-PROCESS.md](DEVELOPMENT-PROCESS.md) §4).

## 5. What to set up again

| Item | Where | What to do |
|---|---|---|
| Built-in repository name | `src/appLocation.ts` (`builtInRepo`), `electron/update-source.cjs` (`builtInRepo`), `electron/main.cjs` (`updateSource`), `e2e/app-location.e2e.mjs` | Change the name to the new repository in one pull request, so the desktop updater and the release links point to it. Until then, a build with `ALLOW_UPDATE_SOURCE_CHANGE=true` lets each desktop app follow Admin → App address (MOV-05, MOV-06). |
| Old storage repository | `src/gitStorage.ts` (`movedGitRepositories`) | Keep it: it lists the storage repository the team moved away from, so the app never reads it again. |
| Actions variables | Repository settings → Secrets and variables → Actions → Variables | Set `BUILD_WINDOWS_INSTALLER`, `BUILD_MACOS_INSTALLER` and `ALLOW_UPDATE_SOURCE_CHANGE` to `true` where wanted (CI-14, MOV-05). The workflow uses no repository secret; it publishes with the run's own token. |
| GitHub Pages | Repository settings → Pages | Source: GitHub Actions. The web app is deployed there after each release (CI-10). |
| Release tags and `desktop-latest` | Releases | CI writes them; never by hand ([CONFIGURATION-MANAGEMENT.md](CONFIGURATION-MANAGEMENT.md)). The desktop apps already installed keep reading the old repository's `desktop-latest` until they update to a build with the new name. |
| Git storage of the team data | My settings → Connections, in the app | A separate repository. Each user connects with their own token; it never goes into this repository. |
| Product owner | [UI-STANDARDS.md](UI-STANDARDS.md), [DEVELOPMENT-PROCESS.md](DEVELOPMENT-PROCESS.md) | Name who approves new UI rules and requirement changes. A new UI rule goes into UI-STANDARDS.md first, with that person's approval. |

Check GitHub's own documentation for what a repository transfer keeps (settings, variables, Pages, branch rules); this
document does not repeat it, because it can change.

## 6. Working with a coding agent

**Claude Code** reads `CLAUDE.md`, finds the skills in `.claude/skills/` and can run the agents in `.claude/agents/`.

**Codex and other agents** read `AGENTS.md`. It points to `CLAUDE.md` and to the skill files by path; the agent roles
are read as checklists.

A first instruction that works for either:

> Read CLAUDE.md (or AGENTS.md) and docs/UI-STANDARDS.md. For any UI change, read .claude/skills/ui-design-system/SKILL.md
> and the skill of each component type you touch, build with the building blocks they name, and run their checklist.
> Update the documents in the same pull request. Run the checks in CLAUDE.md before you push.

## 7. How the UI stays the same

1. **Shared building blocks.** Pages, panels, tables, pop-ups, drawers and tiles come from a few components
   (`src/components/ui.tsx`, `DataTable`, `SectionTabs`, `ResultTabs`). Code built with them looks right by itself.
2. **The skills.** Each skill gives the one pattern for its component type; the skill check fails when a skill names a
   building block that no longer exists (CI-13).
3. **The UI lint (CI-16).** `pnpm test` fails when a file gains a `window.confirm`, an `h4`, a hex colour, an inline
   `style` or a font size off the type scale. The hits that existed when the lint came in are recorded in
   `tests/fixtures/ui-lint-baseline.json`; a file may only go down, never up, and a new file starts at zero.
4. **Review.** The `review-uiux` agent checks pages against UI-STANDARDS.md; the `ui-uniformity` agent brings one area in
   line at a time.

What the checks do not cover: the order of parts on a page, the wording of labels and the choice of the right block.
These rest on the skills and on review.

## 8. Open work that affects the look

The open UI items are in [KNOWN-ISSUES.md](KNOWN-ISSUES.md) and [PROJECT-PLAN.md](PROJECT-PLAN.md). The UI lint
baseline shows what is still to remove: run `node scripts/ui-lint.mjs` for the counts.
