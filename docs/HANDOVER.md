# Handover to a new owner (HO-DPH-001)

This document is for the person or team who takes over this repository. It says what moves with the repository, what
must be set up again, and how to keep working with a coding agent (Claude Code or Codex) so the app stays the same.
It holds no secret and no internal address (CI-17).

The steps of the move itself are in [MOVE-GUIDE.md](MOVE-GUIDE.md).

## 1. What moves with the repository

- **The code and the rules.** `CLAUDE.md` holds the working rules; `AGENTS.md` points every other coding agent to them.
- **The documents.** The Validation Package ([VALIDATION-PACKAGE.md](VALIDATION-PACKAGE.md)) lists every document and its
  V-model phase. The app shows the documents of its own build on the Documentation page.
- **The UI rules.** [UI-STANDARDS.md](UI-STANDARDS.md) is the rule book. The UI design skills
  (`.claude/skills/ui-*/SKILL.md`) say how to apply it, with building blocks, patterns and checklists (CI-13).
- **The checks.** `pnpm test` runs the unit tests, the traceability check, the skill check (CI-13) and the UI lint
  (CI-16). CI runs them on every pull request.
- **The agent roles.** `.claude/agents/*.md` describe the change team and the independent review team
  ([DEVELOPMENT-PROCESS.md](DEVELOPMENT-PROCESS.md) §4).

## 2. What to set up again

| Item | Where | What to do |
|---|---|---|
| Built-in repository name | `src/appLocation.ts` (`builtInRepo`), `electron/update-source.cjs` (`builtInRepo`), `electron/main.cjs` (`updateSource`), `e2e/app-location.e2e.mjs` | Change the name to the new repository in one pull request, so the desktop updater and the release links point to it. Until then, a build with `ALLOW_UPDATE_SOURCE_CHANGE=true` lets each desktop app follow Admin → App address (MOV-05, MOV-06). |
| Old storage repository | `src/gitStorage.ts` (`movedGitRepositories`) | Keep it: it lists the storage repository the team moved away from, so the app never reads it again. |
| Actions variables | Repository settings → Secrets and variables → Actions → Variables | Set `BUILD_WINDOWS_INSTALLER`, `BUILD_MACOS_INSTALLER` and `ALLOW_UPDATE_SOURCE_CHANGE` to `true` where wanted (CI-14, MOV-05). The workflow uses no repository secret; it publishes with the run's own token. |
| GitHub Pages | Repository settings → Pages | Source: GitHub Actions. The web app is deployed there after each release (CI-10). |
| Release tags and `desktop-latest` | Releases | CI writes them; never by hand ([CONFIGURATION-MANAGEMENT.md](CONFIGURATION-MANAGEMENT.md)). The desktop apps already installed keep reading the old repository's `desktop-latest` until they update to a build with the new name. |
| Git storage of the team data | Admin → Git storage, in the app | A separate repository. Each user connects with their own token; it never goes into this repository. |
| Product owner | [UI-STANDARDS.md](UI-STANDARDS.md), [DEVELOPMENT-PROCESS.md](DEVELOPMENT-PROCESS.md) | Name who approves new UI rules and requirement changes. A new UI rule goes into UI-STANDARDS.md first, with that person's approval. |

Check GitHub's own documentation for what a repository transfer keeps (settings, variables, Pages, branch rules); this
document does not repeat it, because it can change.

## 3. Working with a coding agent

**Claude Code** reads `CLAUDE.md`, finds the skills in `.claude/skills/` and can run the agents in `.claude/agents/`.

**Codex and other agents** read `AGENTS.md`. It points to `CLAUDE.md` and to the skill files by path; the agent roles
are read as checklists.

A first instruction that works for either:

> Read CLAUDE.md (or AGENTS.md) and docs/UI-STANDARDS.md. For any UI change, read .claude/skills/ui-design-system/SKILL.md
> and the skill of each component type you touch, build with the building blocks they name, and run their checklist.
> Update the documents in the same pull request. Run the checks in CLAUDE.md before you push.

## 4. How the UI stays the same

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

## 5. Open work that affects the look

The open UI items are in [KNOWN-ISSUES.md](KNOWN-ISSUES.md) and [PROJECT-PLAN.md](PROJECT-PLAN.md). The UI lint
baseline shows what is still to remove: run `node scripts/ui-lint.mjs` for the counts.
