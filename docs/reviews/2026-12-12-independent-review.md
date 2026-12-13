# Independent review of the whole code base — 2026-12-12

Repository state reviewed: commit `92d34d4` (2026-12-07). The reviewers read that commit for the whole review. **`main` moved on while the review ran:** about 40 pull requests merged between `92d34d4` (v15.43.0) and `5f8802f` (v18.12.1), so line numbers have shifted and some findings may since have been fixed or changed — for example #151 added the fail-closed test that M08-013 asked for. Only the file-size findings have been re-checked on later `main` (§14); every other finding describes `92d34d4`.

**Files.** This report, and [2026-12-12-independent-review-findings.md](2026-12-12-independent-review-findings.md) — the complete table of all 2,361 findings, sorted by severity, with every reviewer ID that reported each one, every severity change and its reason, and each merge stage's dropped rows, disagreements and known-issue re-checks. The 141 reviewers' full reports, with the complete evidence for every finding, are in [2026-12-12-reports/](2026-12-12-reports/README.md); each reviewer id in the findings table links to its report.

## 1. Summary

**Scope.** The review covered every source, script, CI and test file: 23 module slices, 488 files and 67,194 lines.
- There were 141 reviewer runs:
  - Developer, Tester, Peer, Code and Design Defaults reviewed all 23 slices.
  - UI/UX reviewed 22 slices (S23 has no UI).
  - On S01, S14, S19 and S20 the Tester ran twice: once for `tests/` and once for `e2e/`.
- The runs reported 2,947 findings. Eight stage merges turned these into 2,359 rows.
- The final merge re-rated 10 rows and added 2 new findings.

**Final counts after re-rating.** The **Was** column of [the findings file](2026-12-12-independent-review-findings.md) records the 10 changes (6 up, 4 down), each with its reason. §13 has the two new findings.

| Category | Critical | High | Medium | Low | Total |
|---|---|---|---|---|---|
| Bug | 50 | 124 | 314 | 179 | 667 |
| Open Item | 0 | 57 | 188 | 101 | 346 |
| Future Item | 0 | 0 | 0 | 12 | 12 |
| Improvement | 0 | 0 | 138 | 548 | 686 |
| Weak Design | 3 | 41 | 333 | 273 | 650 |
| **Total** | **53** | **222** | **973** | **1,113** | **2,361** |

- The eight stages gave 52 / 220 / 974 / 1,113 (Critical / High / Medium / Low).
- After the re-ratings the counts are 52 / 222 / 972 / 1,113.
- The two new findings (M09-001 Critical, M09-002 Medium) bring them to the totals above.
- The 53 Critical rows come from about 40 distinct root causes; §3 shows how they group.

**The findings that matter most, and why**

1. **Git writes have no central guard.**
   - Every Azure DevOps write passes one guard (`requestAzure` → `assertWritableBase`, plus the View-as check at the transport).
   - Git writes have only a View-as refusal at the transport and **no rights check** there. Each of about 26 writers picks its own checks, so a writer that forgets one is open to everyone the UI shows it to.
   - Two examples are Critical:
     - The Admin role can empty the shared connection setup (M02-005).
     - Anyone can replace the shared Windchill export (M06-009).
   - The theme has 59 rows in 22 slices.
   - `meetingWrites.ts` already does this the right way, but it covers only 4 writers and its fail-closed property is untested (M08-013).
2. **Month locks are not enforced where hours are written.**
   - `updateAzureTimeWritingEffort` and the Task-creation writers take no lock rules.
   - Six Critical rows share this one cause: M01-002, M05-001, M05-003, M05-004, M06-006 and M06-007.
   - Several were executed, for example 40 h and 8 h written into a month locked for both plan and actuals.
   - The sibling `editWorkItem` already does it right.
3. **Shared Git files lose data silently.**
   - The save queue drops a save that failed twice, while telling the user "your change is kept" (M02-003, reproduced).
   - Bulk upload maps columns back by name (M04-002, browser-verified), and treats every row as new when a column is named "ID" (M04-001).
   - Row caps are checked only in the preview (M04-003), and merges cut pages at the caps (M04-007).
   - When the file in Git cannot be merged, the save writes the local copy over another person's whole file (M02-002).
4. **The Close pop-up closes Features over open work** (M04-005, M04-006; four roles reproduced it).
   - The test cited as ACT-18's evidence tests dead code, so the traceability matrix shows the shipped defect as covered (M04-015).
5. **A role can change State and Sprint without the rights for them.**
   - `edit-work-item` is mapped to the `work.edit` right only. The bypass was executed.
   - `tests/access.test.mjs:204` asserts the wrong mapping (M01-005 / M02-001; backlog entries CR-P1-03 / CR-PB-02).
6. **Changes made in View as are committed after you exit it** (M09-001, new).
   - View as refuses every Git and Azure write while it is on.
   - But changes made to the local planning data are kept, and the next ordinary Save to Git commits them under the real user's name.
7. **Security.**
   - Every published file carries other people's work e-mail addresses (M08-001).
   - KB-198 is recorded "Fixed", but its integrity check can still be bypassed. A meeting file planted in Git navigates the tab away (M06-014 / M07-001, executed in Chromium).
   - The desktop app offers Windows single sign-on to any host that shared Git data names (M08-009).
   - The update channel checks integrity only: its hash comes from the same release as the unsigned installer (M08-006 / M08-007, High).
8. **The validation evidence is weaker than the documents say.**
   - Cited tests exercise dead code (ACT-18, KB-01, CON-32).
   - Some evidence is regexes over source text.
   - Some test names contradict what the tests assert.
   - The traceability check never confirms that a cited test file exists: 14 of 959 citations point to missing files (M08-045). Its own gap detection has no test (M08-021).
   - Controls named in R-06 and the "daily vulnerability check" do not exist (M08-006, M08-022).

**What was found sound**
- **The three CLAUDE.md constraints hold in the code** (§4).
  - On-premises Azure DevOps is read-only, enforced in the desktop main process independent of the page.
  - The updater's SHA-256 check fails closed.
  - No PAT is sent to Git, backups or SharePoint.
- **Azure DevOps writes have one central guard** (`src/azureClient.ts:241-250`). It refuses View as, sample data, missing role rights and on-prem writes.
- **View as is refused at the Git transport.** The main session executed this: 0 PUT requests were sent.
- **The Windchill trust boundary was traced clean.**
  - The host comes only from local settings.
  - The main process re-checks host, path, query and next-page links, and sends only GET requests.
  - The bridge accepts results only from the opened tab, with a one-time code.
- **Exports neutralise formulas** on every live export path. `__proto__` headers stay ordinary keys (executed).
- **Template parsing was traced clean.**
  - It has a 100 MB unpacked cap.
  - It refuses unsafe part names, macros, ActiveX, DOCTYPE and ENTITY, and uses no DOM parser.
  - Generated XML is escaped, and illegal characters are removed (executed).
- **`meetingWrites.ts` fails closed in the code**, and the template writers use it.
- **Publishing has safe defaults.**
  - Schedules default to Off.
  - Hidden rows, update logs and sample data are never published.
  - Rights are re-checked on every scheduled run.
  - Tests protect the On-Demand published file's escaping (its mutants are killed).
- **Some areas are well tested.**
  - The capacity maths: tests killed 76 % of mutants in S14.
  - The PI meeting's per-group and per-Feature status counts are checked against hand-computed values.
  - The S19 E2E files have no time-based waits and no swallowed errors.
- **These entries were confirmed genuinely fixed:** KB-71, KB-65, KB-13, KB-220 and KB-252 (the reported case).
- **CR-P1-06 does not apply** to the Git implementation.

## 2. Scope, method and limits

**Slices.**

| Slice | Area |
|---|---|
| S01 | App shell |
| S02 | Azure DevOps access layer |
| S03 | Connections, workspace, work-item edit, sample |
| S04 | Git storage |
| S05 | Access control and Admin |
| S06 | Views, tables, UI primitives |
| S07 | Page framework and row locks |
| S08 | Query tables, formulas, file formats |
| S09 | Charts |
| S10 | Dashboards |
| S11 | Insights, Backlog Health, KPI tracker, Pulse Check |
| S12 | On-Demand, bulk upload, closing items |
| S13 | Tool validations, bucket rules, baselines, history |
| S14 | Capacity, Time Writing, month tasks, calculation profiles |
| S15 | My Work, activities, templates, board |
| S16 | Delivery plan, milestones, Epic and Feature setup |
| S17 | Streams, releases, Windchill |
| S18 | PI meeting |
| S19 | PI meeting output (.pptx, OOXML, Monthly pack) |
| S20 | PI Review |
| S21 | Publish, standalone viewer, print and PDF |
| S22 | Stylesheets and assets |
| S23 | Electron proxy, scripts, CI |

**How the reviewers worked.**
- Each slice had 1,937–3,612 source lines, plus its tests.
- Each role read every line of its slices and reported "read in full" for each file.
- Every reviewer was given the confirmed cross-cutting themes, so it checked for instances in its own slice instead of rediscovering them.

**Mutation testing.** Testers ran mutation tests in scratchpad copies of the repository. The results:

| Slice | Mutants | Survived | Note |
|---|---|---|---|
| S09 | 14 | 7 | No test asserts a computed chart coordinate |
| S10 | 88 | 62 | All 9 mutants of `dashboardHours.ts` survived; none of the 7 defects other roles confirmed in the slice is caught by a test |
| S12 | 21 | 9 | The mutant at `closeList.ts:27`, where the CR-P1-07 fix goes, survived |
| S13 | 158 | 43 | About 4 survivors are equivalent; `toolValidations.ts` 27 of 76 survived |
| S14 (unit pass) | 80 | 19 | 76 % killed: the capacity arithmetic is well tested; 2 survivors equivalent |
| S15 | 66 | 57 | 50 still survived with 12 more test files; all 20 page, hook and panel mutants survived |
| S16 | 71 | 35 | Forcing `actualsLockedNow` to "open" survives all 1,513 unit tests |
| S17 | 87 | 59 | |
| S18 | 58 | 31 | 31 survived every unit test; Summary-slide figures never asserted |
| S19 (unit pass) | 90 | 66 | 1 survivor equivalent; KPI labels in place of numbers survive all 20 test files |
| S20 (unit pass) | 131 | 78 | 78 survived the slice tests; of 40 re-run against 45 files, 38 still survived; the other 38 were not re-run (time) |
| S21 | 94 | 64 | All 10 mutants of the "fewer than 3 people" privacy rule survived |
| S22 | 5 | 5 | Deliberate CSS breakages; all 1,513 unit tests still passed |
| S23 | 101 | 61 | All 8 mutants of `electron/main.cjs` survived |
| **Total** | **1,064** | **596** | **About 56 % of mutants survived the tests they were run against.** Mutation testing on a scratchpad copy started with S09: the S01–S08 testers mapped tests to branches and ran probes but ran no mutants (one recorded that it believed mutating code would mean editing the repository). Their test-strength findings rest on reading and on probes. |

Two single mutations stand out:
- With its starting value switched to "everybody may", `meetingWrites.ts` still passes 42/42 of its tests.
- A `useAccess` that grants every meeting right passes all 1,513 unit tests.

**Probes.** Reviewers ran the real functions on crafted inputs. Each such row says "executed", "reproduced" or "probe".

**Browser checks.**
- UI/UX reviewers and some Defaults reviewers checked the built app in Chromium (`pnpm build:web` builds it into `dist/`, which git ignores).
- S17's UX reviewer reached only 2 of the 7 Release pages (S&S IT and ECP), because the sample has no DP, CP, IOCC, Content or Tool Validations data. The other five were judged from the code.

**Limits.**
- **E2E suites were mostly read, not run.** The brief forbade a full E2E run. Some page mutants that survived the unit tests may therefore be caught by E2E. Rows that rest on "all unit tests pass" say so.
- **Runtime E2E coverage was not measured**, for example for `useGitStorage.ts`.
- **Some things were not run, and the rows say "not verified":**
  - PowerPoint was not opened; one .pptx table finding rests on a LibreOffice render.
  - The NTLM exchange with an outside host was not run.
  - No live Azure DevOps server was used.
  - The organisation copy's settings were not checked.
- **Interruptions.**
  - The account's 5-hour rate limit stopped the review three times: 2026-12-07 22:05, 2026-12-11 13:00 and 2026-12-11 18:50 UTC.
  - The user also stopped the review once, on 2026-12-08.
  - Each time the runs were resumed (with SendMessage where the agent was still alive) or relaunched.
  - Every report was checked to be complete afterwards; no report was lost.
- **Read-only throughout.**
  - No reviewer changed anything under the repository: `git status` stayed clean, and HEAD was `92d34d4` at every check, including this merge.
  - One tester created an empty temporary folder in the system temp directory and reported it.

**Coverage checks.**
- Before the merge, every report's coverage section was searched for "not read", "skipped", "partially", "budget" and "ran out of".
  - Every hit was a file of another slice, the planned split between the two tester passes, or a document that is not slice source.
  - The one real gap inside a slice (S19 TST-B had not read `src/ooxmlNormalize.ts`) was closed and verified.
  - The check was re-run on the last four reports.
- Stage leads spot-checked every Critical and High location.
  - Locations that pointed past the end of a file were corrected, not dropped (stages 05–08).
  - One finding was dropped because another role refuted it: DEV-S02-04 (the WIQL re-read), kept as the Low row M01-320.

**A blind spot of the method, caught and corrected.**
- Several reviewers traced write guards in the component and in the writer, but not at the transport, where the request is sent.
- They therefore missed the central View-as refusal. It sits in:
  - `writeTextFile` (`src/gitStorage.ts:289`);
  - `writeBinaryFile`, `deleteFile` and `deleteFileAt` (`:300`, `:317`, `:341`);
  - `commitFiles` (`src/gitTrees.ts:84`, `:113`);
  - `writePlanning` (`src/planningSplit.ts:120`).
- How it was caught:
  - Stages 02, 06 and 07 caught it for their own rows, where another role had traced the transport (CR-S06-01, TST-S17-09, CR-S19-03 / DEV-S19-10).
  - For S10's Critical "Dashboard pages are not read-only in View as", the main session executed `writeTextFile` with `setViewAsGuard('a person')`. It threw and sent 0 PUT requests (1 with the guard off).
- How it was corrected:
  - The final merge traced every View-as row of all eight stages to the transport (recorded in the **Was** column of [the findings file](2026-12-12-independent-review-findings.md)). M04-008 fell from Critical to Medium.
  - The same tracing showed what the transport guard does not cover: local data changed during View as and saved after it ends (M09-001).
- The lesson for later reviews: trace a write all the way to the network call before rating it.

## 3. Severity and counting

**The scale.** Stage leads applied the README scale literally:
- **Critical:** data loss, wrong writes to Azure DevOps or shared storage, or a security defect.
- **High:** wrong results that users rely on.
- **Medium:** visible, and the user can work around it.
- **Low:** cosmetic or internal.

**Changes to reviewers' ratings.**
- Every change is recorded in the "Was" column with a reason.
- Across the eight stages, 47 rows went up and 29 went down (per the stage headers).
- 31 of the 52 stage Criticals were raised there from a lower reviewer rating, 11 of them in stage 06. Most were write paths that reviewers had rated High as "wrong results", but that change Azure DevOps or shared Git.
- The final merge's 10 changes are in the **Was** column of [the findings file](2026-12-12-independent-review-findings.md), each with its reason.

**The counting rule.** Each row is rated on its own evidence (Appendix A item 10). The table therefore counts rows, and one root cause can give several Critical rows. The report groups such rows by theme. The 53 Critical rows group into about 40 root causes:
- Month locks: 6 rows → 1 cause.
- View-as changes committed later: M02-004, M04-010, M05-110 and M09-001 → 1.
- Writes from an old read with no revision check: M01-001, M01-004 and M05-006 → 1.
- No rights check in the Git writers: M02-005 and M06-009 → 1.
- KB-198: M06-014 and M07-001 → 1.
- The `work.state` bypass: M01-005 and M02-001 → 1.

Rows that share a cause but need different fixes are counted apart. For example, the sample flag lapsing (M01-006) and sample records merged into shared data (M01-007) count as two causes.

**Cross-stage duplicates.** Some defects appear as a row in two stages:
- M01-005 / M02-001
- M06-014 / M07-001
- M05-143 / M06-023
- M06-119 / M07-012
- M06-076 / M07-024
- M05-119 / M02-036

The last four pairs had different severities, and the final merge gave both rows the higher one (README merge rule). Only rows citing the same file and line in different stages were searched systematically, so a few more duplicates may remain in the appended table.

**The security rule** (Appendix A item 11). It was applied to every security row of the eight stages; each decision is in the **Was** column of [the findings file](2026-12-12-independent-review-findings.md).
- **What counts as a security row.** The harm is one of these:
  - a credential or personal data disclosed outside the app's access model;
  - code execution, script or navigation in the app's origin or on the desktop;
  - an authorisation control the app promises failing against someone who does not already have the underlying Git or Azure write access.
- **Critical** when the path to the harm is demonstrated, and the trigger is within reach of an ordinary user or of anyone with Git write access to the planning data.
  - "Demonstrated" means executed, or traced end to end in this repository's code.
  - A documented platform API used as documented counts as part of the path.
- **High** when one step is unproven, and the row names that step. Unproven steps are:
  - an external program's undocumented behaviour;
  - an attacker capability beyond the app's own users;
  - a precondition not shown to occur.
- **Medium or Low** when no path to harm is shown, or when the precondition already gives the attacker the same harm (defence in depth).
- **Not security rows:**
  - A missing rights check that the person could bypass anyway with their own Git write access (R-16 / LIM-07). These rows are rated by their impact on data.
  - Test gaps on security controls. These keep their stage rating.

**What the rule changed, and what it kept.**
- **M08-009** (NTLM offered to any host named by shared data) rises to Critical. It now sits next to M08-001 (e-mails in published files), so a credential leak is no longer rated below a confidentiality leak.
- These stay High, each for the step named:
  - M08-006: needs a compromised release writer.
  - M08-007: the organisation copy's setting was not verified.
  - M07-021: PowerPoint's fetch on open was not verified.
  - M05-024: a person must paste a token.
  - M08-015: re-identification is an inference.
  - M08-017: the narrowed publish cut must be the sensitive one.

**Accessibility: what the scale cannot express** (Appendix A item 12).
- The README scale has no level for a failure that makes a page unusable for a group of users. Such rows land at Medium ("visible, no wrong figures").
- Two High rows were brought in line with this: M02-012 and M02-016.
- **The scale understates these failures.** For a keyboard-only user, a screen-reader user, or anyone whose computer is in dark mode, several of them block the work entirely:

| Ref | Failure |
|---|---|
| M08-065 | The focus ring of every action button measures 1.36:1 in light and 1.79:1 in dark (3:1 needed). |
| M08-047 | Backlogs, Sprint check and the Board tree are white on white (1.20:1) in dark mode. The default theme follows the operating system, so every dark-mode user gets this. |
| M08-072 | Disabled main buttons have invisible labels in dark (1.16:1). |
| M08-046 | Keyboard focus in the side menu is 1.97:1. |
| M08-074 | Text fields show no focus at all in Windows high-contrast mode. |
| M08-077 | The muted text colour behind table headers and hints is 3.09:1 in light and 3.76:1 in dark. |
| M08-071, M08-067, M08-069, M08-051 | Buttons, labels and field borders are below 2.9:1. |
| M02-016 | `MultiSelect`, behind every filter bar, shows a screen reader zero options. |
| M02-012, M04-154 | Wide tables cannot be scrolled with the keyboard. |
| M03-064, M03-065, M04-128, M04-146, M06-066, M02-096 | Hand-built tab strips do not work with the keyboard. |
| M08-053 | The print view does not move focus into itself or keep it there. |
| M03-051 | Links are marked by colour alone. |
| M06-072 | The slide viewer's arrow keys do nothing when it opens. |

Treat these as one group with High priority, whatever their label says.

## 4. The three CLAUDE.md constraints

**(a) "PATs stay in browser / desktop local storage; never in Git, backups or SharePoint. One PAT per server."**
- **In the code: holds as written, with gaps around it.**
  - The desktop main process never stores, logs or persists a PAT, and never follows redirects.
  - It removes the PAT from Azure DevOps error text (`electron/azure-devops.cjs:257`, `:262`).
  - No desktop path sends a PAT to Git, SharePoint or Windchill.
  - "One PAT per server" is only a convention of the page. The main process sends whatever PAT the page gives it to whatever https host the page names (`electron/azure-devops.cjs:3-11`). This was executed: a cloud PAT was sent to another host (M08-028).
  - The old per-project PAT key still lets an on-prem collection and a cloud organisation share one PAT (M01-066).
  - PATs sit unencrypted in the page's localStorage (`safeStorage` is not used).
  - Personal story templates are scanned for a pasted token; shared templates, which are committed to Git, are not (M05-024).
- **In the tests: weak.**
  - Removing both redaction calls keeps every test green, although TC-DSK-02 lists redaction as covered (M08-005).
  - The web transport's redaction is untested too (M01-062), and with an empty PAT it garbles messages (M01-210).
  - The "PAT not in backup" check compares against a value built two lines earlier in the same test (M01-335).
  - The connection guards, including one PAT per server, have no test (M01-029).

**(b) "Writes go to dev.azure.com only; on-premises servers are read-only (web app and desktop proxy)."**
- **In the code: holds.**
  - Web app: `requestAzure` → `assertWritableBase` (`src/azureClient.ts:236-250`).
  - Desktop: enforced in the main process, independent of the page (`electron/azure-devops.cjs:14-18`). The page picks only an operation name; the method, path and patch are fixed per operation, and unknown operations are refused.
- **Fragile.** The guard runs only when the request counts as a write, and that comes from a second, hand-kept list (`electron/azure-devops.cjs:226-228`). Today the two lists agree. If they drift apart, the check **fails open**.
- **In the tests: incomplete.**
  - The refusal is proven for `update-work-item`, `create-feature` and the comment writes.
  - Removing `edit-work-item` or `update-time-writing-effort` from the hand-kept list keeps every test green (M08-004).
  - The test that compares the two lists covers 4 of the 7 write operations (M08-026).

**(c) "The desktop updater downloads only from the fixed desktop-latest release and verifies SHA-256."**
- **In the code: holds as written, but it checks integrity only.**
  - The address is a constant (`electron/desktop-update.cjs:9`).
  - The manifest is validated, and the size and SHA-256 are checked. On a mismatch the file is deleted (`:60-69`), so the check fails closed.
  - But the hash comes from `latest.json` in the same changeable release, written by the same CI job, and the installer is not code-signed. Whoever can write that release runs code on every desktop (M08-006).
  - The constant points at a personal repository, while the installers are built in the organisation's copy (M08-007).
  - The installers are published without waiting for the E2E tests (M08-002).
- **In the tests:**
  - A hash mismatch is rejected by a test.
  - The "fixed address" test compares the URL with the module's own `releaseBase`, so moving the address to another host still passes. The test cannot fail.
  - A downgrade, a size mismatch and a failed download are untested (M08-020).

## 5. Cross-cutting themes

Below are the cross-cutting themes the review confirmed. Two working lists were kept during the run — one in the review log and one handed to every reviewer — and they overlap; they are merged here. The P# and K# labels in each heading give the theme's number in those two lists, for tracing back to the reviewer reports, which cite them.

Row counts come from the stage tables' Theme column where the theme was tagged. Where it was not tagged, they come from a keyword search and are marked "about".

### T1. Write guards: one central guard for Azure, none for Git (P1, P6 in part, K1, K17)

- **Rows:** 59 tagged (7 Critical, 17 High), in 22 slices.
- **Key rows:**
  - Critical: M02-005, M06-009.
  - High: M02-009, M02-031, M02-033, M02-034, M02-036 / M05-119, M04-017, M04-043, M05-027, M06-018, M06-076 / M07-024, M07-023 / M08-018.
- **How the guards work today.**
  - **Azure DevOps has one central guard.** `requestAzure` refuses View as, sample data, missing role rights and on-prem writes before it sends anything (`src/azureClient.ts:241-250`; `assertWritableBase` is at `:236`).
  - **Git has only a View-as refusal at the transport** (`writeTextFile` and the functions beside it, §2). There is no central rights check and no central read-only-token check.
  - About 26 Git writers each pick their own checks from five different mechanisms:
    - `readOnly` is checked in one writer.
    - `assertCanManageStreams` is checked in three.
    - "Connect Git storage first." is repeated 78 times.
  - Components default to `canEdit = true` and `readOnly = false`, so they **fail open** (M05-027).
- **The right pattern already exists.** `src/meetingWrites.ts` checks the right inside the writer, in a fixed order (connected, sample, View as, read-only token, right, path), and **fails closed**: it starts from `let allowed = () => false` (`:23`). But:
  - It covers only about 4 of the 26 writers.
  - Its API is built for meetings. Kinds are a fixed list and rights are untyped strings. It cannot express "own file only", the first-`access.json` rule or the streams guard.
  - No UI uses its refusal function (M08-080).
  - **No test protects its fail-closed property** (M08-013). In practice the guard re-opens from the policy cached in localStorage until `access.json` is read (TST-S21-12; see T6).
- **The fix, in order.**
  - **Step 0.** Add a test that the module's starting guard refuses, in a fresh module, without calling `setMeetingWriteGuard`. Without it, generalising the guard could silently invert it.
  - **Short term, writer by writer.** Add a kind to `meetingWriteRefusal` and call it first in the writer.
    - For `writePiForm` (`src/useGitStorage.ts:604-608`) this is about three lines: a `piForm` kind with the right `pireview.setup`.
    - Do the same for `writeMonthlyPack`; `pushWindchill`, `pushWindchillAnalysis` and `deleteWindchillExport`; `writeDashboard`; `resetViews` and `writeViews`; `writeEpicSetup`; `writeRoleStarters`; `writeStoryHours`; `writeAccess`; and the lock writers.
  - **Structural.**
    - Keep one registry per kind, holding a permission *check* rather than a right string.
    - Have one function that sets the guard.
    - Give the low-level Git write helpers a **required `kind` argument**, so that skipping the guard is a type error.
    - Only this stops the KB-190 pattern (a guard added to some writers but not to their siblings, T20) from recurring. It is not a three-line change.

### T2. View as (P4, K2)

- **Rows:** 32 tagged, in 13 slices.
- **Mostly refuted at the commit** (Appendix A item 13). Every Git and Azure write is refused during View as (§2). The claims that work was "committed while impersonating" are wrong; M04-008 fell to Medium.
- **Two real defects remain:**
  - **The UI does not block editing during View as.** `buildReason` and `useWriteBlock` ignore `viewingAs`, so people get failed saves instead of a read-only page (M04-008, M05-292, M06-060).
  - **Local planning data changed during View as is committed after Exit** (M09-001; instances M02-004, M04-010, M05-110).
    - The viewed person's rights decide what may be edited, so with a custom role setup this can also give someone rights they do not have.
    - A related defect: personal views keep the viewed person's data after Exit (M02-038).
- **No test makes a change during View as.** None exercises the Azure path either, although a test's name says it does (M01-014, M02-032, M09-002).
- **One View-as write bypasses the transport guard:** the On-Demand scheduler writes a local published file during View as (M08-092, Medium).
- **Fix:** refuse `store.update` of the shared planning data while View as is on, or save a copy at the start and restore it at Exit. Add `viewingAs` to the one shared "blocked" reason.

### T3. Month locks not enforced where hours are written (K10; CR-PB-01 / CR-P1-02)

- **Rows:** 13 tagged (6 Critical), in 5 slices.
- **Key rows:** M01-002, M05-001, M05-003, M05-004, M06-006, M06-007 and M04-019; test gaps M05-031 and M06-037.
- **Root cause:**
  - The lock check lives only in `editWorkItem` (`src/azureDevOps.ts:738-743`).
  - `updateAzureTimeWritingEffort`, `ensureMonthTask` and `addMonthTasks` take no lock rules.
  - `planningLock.ts` only *tags* Tasks as ad-hoc.
  - The page checks that do exist are unprotected: deleting `MyActivitiesPage.tsx:270-277` breaks no test.
- **Fix:** require `EditLockRules` in those writers, as `editWorkItem` does.

### T4. Writes from old reads, no revision check, merges that overwrite (P2)

- **Rows:** about 46, in 20 slices.
- **Key rows:**
  - M01-001: effort and work-item updates send no `test /rev`.
  - M01-004, M05-006, M04-016: moves and closes based on a cached read.
  - M01-019: CR-PB-12.
  - M02-002: the merge fallback commits the local copy.
  - M02-006, M02-037: whole-file writes.
  - M03-002, M07-006: ids derived from a name or a sequence collide.
  - M03-001: a deleted page is recreated.
- **Fix:**
  - Send `{op:'test', path:'/rev'}` from the same read, as `editPatch` does.
  - Re-read before bulk writes, as `closeChain.ts:115-117` does.
  - Never fall back to the local copy when the file in Git cannot be merged.
  - Use ids that cannot collide.

### T5. Sample data leaking into shared data (P3)

- **Rows:** about 61, in 21 slices.
- **Key rows:**
  - M01-007 (Critical): synthetic people and scopes are saved to Git after one Refresh.
  - M01-006 (Critical): the "sample loaded" flag turns off while the sample is still loaded, which opens every guard.
  - M01-028: sample documents are served as if live.
- **Fix:**
  - Derive the flag from the stored data.
  - Keep the sample in a display-only layer.
  - Add a test that Load sample → Refresh → Save writes no synthetic name.

### T6. Protections that fail open; the access policy trusted from localStorage (P5, K8)

- **Rows:** 53 tagged, in 16 slices.
- **Key rows:**
  - M02-029: any role can be granted by editing localStorage, and the panel text claims the opposite.
  - M02-030: the cached policy is not kept per repository.
  - M02-008: e-mails not listed in `access.json` get six write actions by default.
  - M03-014: an unreadable lock reads as "no lock".
  - M06-036: month-lock settings kept as a module global read as "open".
  - M08-013: the meeting guard's fail-closed start is untested.
  - M06-032, M05-030: settings that have not loaded are used as defaults.
- **Fix:**
  - Fail closed until the policy has been read from Git in this session.
  - Key every cache by repository and access scope.
  - Treat unknown lock state as locked.

### T7. Write guards are the least tested code; test strength sits in pure logic (P6, P18)

- **Rows:** 399 tester rows (Open Item or Weak Design), 69 of them High.
- **Where the tests are strong:** pure logic modules. For capacity, tests kill 76 % of mutants.
- **Where they are weak:** the page, hook and panel layer, which is where the writes and guards live.
  - All 20 page mutants in S15 survived.
  - `useGitStorage.ts` (1,298 lines) runs in no unit test (M02-033).
  - `App.tsx` is covered only by about 47 regexes over its source text (M01-012).
  - No test loads `electron/main.cjs` (M08-008).
- **Tests that cannot fail:** M01-009, M01-011, M03-020, M05-188 (TC-QV-54 passes with the feature removed) and M07-100.
- **Tests that check a page against its own figures:** M03-020, M07-095.
- **E2E never presents a read-only token** (M02-007). A scenario can override the route, as `e2e/shell.e2e.mjs:1393` does; this has not been done, but it is possible.
- **Fix:**
  - Move the writer bodies into testable functions, as was done for `meetingWrites.ts`.
  - Add one table-driven test that every writer refuses sample data, no connection, a read-only token and a missing right before sending anything.
  - Give `fakeGitHub` a `canWrite: false` option.

### T8. Shared writes without the §4 confirmation; pre-ticked actions on other people's items (P7, K12, K13)

- **Rows:** 48 + 25 tagged; about 17 rows cite `window.confirm`.
- **Key rows:**
  - A single tick or keystroke changes a shared setting: M02-018, M02-024, M04-035, M05-018, M05-019.
  - Shared changes without confirmation: M02-011, M04-039.
  - Pre-filled or pre-ticked choices: M02-017; M02-022 (the reason "Approved operational extension" is pre-filled); M05-021; M05-033; M06-003 (Critical); M07-003 (Critical).
- **Fix:**
  - Use the summary + Edit… + Save pattern (`SettingsSummary`) and the §4 confirmation pop-up everywhere.
  - Start actions on other people's items unticked, unless UI-STANDARDS §12 records the exception.

### T9. Oversized modules (P8)

- **Rows:** about 27.
- **Key rows:**
  - `useGitStorage.ts`: 1,298 lines, about 19 responsibilities, handed whole to 46 components.
  - Also `App.tsx`, `useAzureWorkspace.ts`, `AdminPage.tsx`, `azureDevOps.ts` and `piReviewPost.ts` (M07-071).
- **Fix:** split them along the writer registry of T1.

### T10. Row locking protects nothing (P9, K9)

- **Rows:** 20 tagged, in S07, S12 and S14; one root cause.
- **Key rows:**
  - M03-016: no write path reads the lock. In a probe, a second person's `commitPageChange` overwrote a locked row.
  - M03-014: an unreadable lock reads as "no lock".
  - M03-015: lock expiry is judged on each client's own clock.
  - M03-017: a lock written with `by: ""` is invisible.
  - M05-007: the ACT-41 per-row lock only greys out the UI.
- **Fix:** either refuse row saves while someone else holds a live lock, or document locks as advisory (LIM-27, SM-107) and test that.

### T11. Shared accessibility building blocks (P10)

- **Key rows:**
  - M02-016: `MultiSelect`.
  - M02-012 / M04-154: tables cannot be scrolled with the keyboard.
  - There are three tab components, and only `EditorTabs` supports arrow keys (M03-036, M03-064, M03-065).
- **Fix:** fix each building block once and the whole app benefits. The full list is in §3.

### T12. Partial-write reporting misleads (P11, K14)

- **Rows:** 56 tagged (6 Critical), in 18 slices.
- **Key rows:** M02-003, M02-041, M04-006, M04-014, M04-018, M04-021, M06-016, M06-017 (CR-PB-11) and M07-002.
- **Fix:**
  - Use one result type, `BulkResult { committed, failed, skipped, retryable }`, and one formatter (M04-014).
  - Report created ids before the write that depends on them.

### T13. Audit entries name a fixed actor (P12, K3)

- **Rows:** 13 tagged (6 High). `actor: 'u-owner'` occurs 39 times in `src`.
- **Key rows:** M04-032, M04-034, M05-023, M05-029, M05-036, M05-040.
- **Fix:** one helper that records the signed-in person, as `setCommitSaver` already does (`App.tsx:300`).

### T14. The same concept implemented several times, and the copies disagree (P13, K5)

- **Rows:** 177 tagged, in all 23 slices.
- **Key rows:**
  - "The month an item closed in": 4 or more copies (M04-040, M06-026, M07-050, M07-012).
  - Capacity: 2 copies (M05-038, M05-037).
  - Walks up the parent chain: 8 copies (M05-015).
  - Bulk-write cores: 4 (M04-013).
  - Charts: 3 implementations (M03-045).
  - The close-transition rule: 3 copies (Appendix A item 3).
  - Parsing the PI number: about 9 copies (M07-014).
  - Time zones: two disciplines. M06-019 cuts dates at the UTC day, while `dayOf` reads them as local time.
- **Fix:** one exported function per concept, with a test that compares the pages.

### T15. Identity keyed by a display name that can change (P14, K4)

- **Rows:** 37 tagged (4 Critical).
- **Key rows:**
  - M04-002 / M04-001: bulk upload matches columns by name.
  - M05-010 / M05-011: baselines are keyed by Feature title.
  - M05-016 / M04-037: capacity is keyed by the Assigned To spelling (176 h → 352 h).
  - M03-017, M06-011, M06-035, M06-041, M06-047, M03-008.
- **Fix:** key by stable id. `personKey` already exists for people.

### T16. Caches not keyed by access scope (P15, K6)

- **Rows:** 22 tagged.
- **Key rows:** M01-018, M02-030, M05-022, and instances of KB-92.
- **Fix:** include the repository and access scope in every cache key (CR-PB-09).

### T17. Defaults that make missing data look real (K7; not in the progress list, kept as its own theme)

- **Rows:** 128 tagged (8 Critical, 29 High), in 22 slices.
- **Key rows:**
  - Zeros shown for streams that were never fetched: M06-038, M06-039, M06-048, M07-007, M07-009. Requirement QV-58 asks for "—".
  - A month still running shown as final: M04-033, M05-035.
  - Placeholder baselines committed to Git: M05-002.
  - A missing driver count read as 0: M05-008.
  - Publishing before the data has loaded: M08-011, M08-019.
- **Fix:** carry a "not loaded" state with every figure and show it as "—" with the reason.

### T18. A preview computed differently from the save (P16, K11)

- **Rows:** 11 tagged.
- **Key rows:** M04-003 (caps), M06-020, bulk upload (M04-002), and Bucket rules "This draft" (DEV-S13-03).
- **Fix:** compute the preview and the save from one function.

### T19. The correct implementation already exists nearby (P17, K17)

- **Rows:** 229 tagged (23 Critical, 49 High).
- **This is the report's main practical message: many fixes are a re-use, not new code.** Examples:

| Missing on the failing path | Correct version that already exists |
|---|---|
| Month-lock checks | `editWorkItem` |
| Merging two spellings of a name | `personKey` |
| Scope check on the parent walk | `featureAbove` |
| Correct walk through child items | `closeChain.ts:47-49` |
| PI/Sprint default | FeatureEditor's rule |
| Retry and 429 handling | `piReviewBulk.ts:197-229` |
| Filling a whole paragraph | `fillParagraph` |
| Removing external links | `stripExternalLinks` |
| A tested "not loaded" guard | `useMonthTaskStates` |
| A guarded writer | `meetingWrites.ts` |

### T20. Known-issue fixes applied to one copy only (P19)

Eight entries are recorded as fixed although only one copy of the logic was fixed:

| Entry | Fixed copy | Copy still broken |
|---|---|---|
| KB-190 | Meeting writers | `writePiForm`, `writeMonthlyPack` |
| KB-232 | PI deck | Monthly pack template |
| KB-196 | PI deck | Monthly pack |
| KB-191 | PI deck | Monthly pack (M07-021) |
| KB-160 | Shared consumers | Release-page tiles |
| KB-33 | Read path | Save path |
| KB-83 | On-Demand charts | `WorkloadCharts.tsx:132` |
| KB-01 | Dead `windchillCsv` | The live export path |

This is the direct cost of T14. **Fix:** when fixing a KB entry, search for every copy of the logic, and re-open these entries (§9).

### T21. Silent truncation in every output channel (P20)

- **Rows:** about 36, in 16 slices.
- **Key rows:**
  - PI deck text is cut with only a tooltip, and "(2 of 3)" appears with no slide 3.
  - .pptx tables run off the slide (M07-013).
  - Monthly pack text spills over the next box.
  - Export PDF drops rows and columns (M08-012).
  - Ctrl+P prints 20 of 120 rows.
  - The Windchill query stops at 100 pages (M08-010).
  - Line charts drop the real data when the range spans more than 600 months (M04-031).
  - Merges cut pages at the row caps (M04-007).
- **Fix:** every place that drops content must say "n of m" in the output.

### T22. One contrast colour and stacked style overrides (P21)

- **Rows:** about 27.
- **Key rows:**
  - The muted text colour `--text-3` measures 3.09:1 in light and 3.76:1 in dark (M08-077, M05-057).
  - `App.css:17` hard-codes `background:white` (M08-047).
  - `.segmented` overrides `--field-border` (M08-069).
- **Root cause:** styles are stacked on top of each other (`.topbar` is defined 9 times and `.primary` 6 times, M08-070), and there is no CSS linter.
- **Fix:** fix the colour once, add a CSS linter, and test contrast on the built CSS.

**Smaller themes, folded in:**
- `Math.max(...array)` throws above about 130,000 elements (K15, 5 rows).
- Raw template code such as `{T(bands)}` is shown to users (K16, 2 rows).

## 6. Critical findings

All 53 rows after re-rating, ranked by impact. Impact here means how far the harm reaches (shared data, many users), how certain it is (executed or reproduced first) and how bad it is (silent loss first). Rows that share a root cause are listed together.

| # | Ref | Found by | Location | Finding | Recommendation | Confidence |
|---|---|---|---|---|---|---|
| 1 | M04-002 | CR-S12-01, PEER-S12-01, TST-S12-01, UX-S12-01, DEV-S12-20 | src/bulkUpload.ts:263-271 | With two columns of the same name, the preview shows one change, but the save clears the other column's value in shared Git. Reachable through `mergeById`; browser-verified end to end. | Carry the column id through the plan; keep column names unique or refuse an ambiguous upload. | High |
| 2 | M04-005 | DEV-S12-01, CR-S12-02, DEF-S12-01, TST-S12-04 | src/closeList.ts:27 | The Close pop-up closes a Feature over open work that sits below a closed intermediate item, and neither lists nor counts that work. Reproduced by four roles. | Walk every descendant that is not Removed, and block the parent while such work is open. | High |
| 3 | M04-006 | DEV-S12-02, DEF-S12-02, UX-S12-02 | src/closeList.ts:79; src/components/CloseItemsDialog.tsx:83,100,113 | A ticked row whose state has no supported close transition is silently dropped while its parent is closed (probe: #21 left Committed under a Closed Feature). | Mark such rows "cannot be closed from here" and treat them as blockers. | High |
| 4 | M02-003 | CR-S04-01, DEV-S04-02, TST-S04-01 | src/gitSaveQueue.ts:176 | A queued save that fails twice with a network, 5xx, 401 or 403 error is dropped, while the UI says "your change is kept — press Retry" (reproduced: queue empty, Retry returns nothing). | Keep every failed entry in the failed list. | High |
| 5 | M01-005 | DEV-S03-01, PEER-S03-02, TST-S03-01, UX-S03-01 | src/components/WorkItemEditor.tsx:205-206; src/azureClient.ts:225 | With only `work.edit`, the Edit form can write State and Iteration. `tests/access.test.mjs:204` asserts this wrong mapping (CR-P1-03 / CR-PB-02). | Derive the rights of `edit-work-item` from the fields being edited, and block both selects without them. | High |
| 6 | M02-001 | CR-S05-03, PEER-S05-01, TST-S05-01 | src/azureClient.ts:225 | Same defect as #5, found in S05. Executed: one PATCH with State=Closed, IterationPath and CompletedWork=40 was sent under `work.edit` alone. | As #5. | High |
| 7 | M05-001 | CR-S14-01, DEF-S14-01, DEV-S14-01, DEV-S15-01 | src/azureDevOps.ts:80-94, :486-491 | "＋ Time Writing Task" writes into months locked for plan and actuals (executed: 40 h and 8 h written). | Check `EditLockRules` inside `updateAzureTimeWritingEffort` / `ensureMonthTask`, as `editWorkItem` does. | High |
| 8 | M06-007 | CR-S16-01, DEV-S16-01, TST-S16-02, UX-S16-14 | src/components/FeatureEditor.tsx:89-91,102,216,221; src/featureMonths.ts:46-49 | New Feature / Complete children writes Completed Work into a past month whose actuals are locked (executed: October while the current month is December). | Refuse when `actualsLockedNow(month)` is true, and move the check into the writers. | High |
| 9 | M05-004 | DEV-S15-02 | src/pages/MyActivitiesPage.tsx:273-274,331 | Emptying an hours field bypasses the lock and writes 0 h into a locked month (executed). | Refuse any change to a locked field; check in the writer too. | High |
| 10 | M01-002 | DEV-S02-02, PEER-S02-02 | src/azureDevOps.ts:80-93 | The root of rows 7–12: the effort writer takes no lock rules, so each of its 13 callers must remember the check. | Require `EditLockRules` in the function. | Medium |
| 11 | M05-003 | CR-S15-01 | src/pages/MyActivitiesPage.tsx:118,273,311,467-469 | Locks are judged from a clock up to 60 s old, once per background save, so hours saved around the lock moment are written after it. | Check the lock in the writer, for each write. | Medium |
| 12 | M06-006 | DEV-S16-05, UX-S16-14 | src/components/FeatureEditor.tsx:104,398-400; src/azureDevOps.ts:310 | Tasks created after planning has locked are tagged ad-hoc but still get an Original Estimate (CR-P1-02 open). | Drop planned hours for a planning-locked month inside `ensureMonthTask` / `addMonthTasks`. | High |
| 13 | M08-001 | CR-S21-01, DEF-S21-02 | src/publishData.ts:86-88 | Every published table or dashboard file holds the work e-mails of whoever added or changed a row. The file leaves the app's access model, and the test named "…no address…" publishes an e-mail. | Publish a display name or no author (opt-in); fix the comment and the test name. | High |
| 14 | M06-014 | CR-S18-01 | src/piMeeting.ts:745-753; src/usePiMeeting.ts:209-212 | `isMeetingHtml` is bypassed by `&#114;efresh` or by a `>` inside quotes. A meeting file edited in Git opens in the app's origin and navigates the tab away (executed in Chromium). KB-198 is not fixed. | Parse with `DOMParser` and compare the decoded head; reopen KB-198. | High |
| 15 | M07-001 | TST-S19B-01 | src/piMeeting.ts:752 | Same defect as #14, confirmed on a real meeting file. | As #14; add `&#114;` and `&#x72;` test cases and an E2E. | High |
| 16 | M08-009 | CR-S23-04, DEF-S23-03, TST-S23-10 | electron/main.cjs:143 (also :69); src/pages/KpiTrackerPage.tsx:29; electron/sharepoint-file.cjs:10-20 | The desktop app enables Windows single sign-on for any host that the link from shared Git names. One click on Read offers the user's NTLM credentials to a planted host. The exchange itself was not run. Raised under the security rule. | Allow only SharePoint and Windchill hosts in the main process; show the host before reading a link that came from Git. | Medium |
| 17 | M01-007 | CR-S03-01, DEF-S03-01, DEV-S03-02, PEER-S03-01 | src/useAzureWorkspace.ts:104-113; src/gitStorage.ts:66-70 | Synthetic sample people and scopes are merged into the real data; after one Refresh, the next Save to Git writes them for everyone. | Keep sample data in a separate layer and strip it from `planningData`. | High |
| 18 | M01-006 | CR-S03-02, DEF-S03-02 | src/useAzureWorkspace.ts:90-92 | "Sample loaded" turns false while sample data is still loaded, which opens every Azure and Git write gate. | Derive the flag from the stored data. | Medium |
| 19 | M02-005 | DEV-S04-01 | src/useGitStorage.ts:503 | `resetViews` and `writeViews` do not call `assertCanManageStreams`, so the Admin role (which lacks `streams.manage`) can empty `azure-views.json` and delete every `azure-data/*.json`. | Check the right inside the writers (T1) and disable the button without it. | High |
| 20 | M06-009 | CR-S17-01, UX-S17-01, DEF-S17-07, PEER-S17-08, DEV-S17-11 | src/components/WindchillViews.tsx:74,79-85,104; src/useWindchill.ts:39,89,93-117 | Anyone without `windchill.import` can replace the shared Windchill export that Pulse Check and the Monthly pack read. The View-as half of the original claim is refuted. | Check the right inside `pushWindchill` and the writers beside it (T1). | High |
| 21 | M09-001 | review-lead (final merge; open question of CR-S15-04, Appendix A item 13) | src/App.tsx:945; src/useGitStorage.ts:256-261; src/components/NamingPatternsPanel.tsx:34 | Changes made to the local planning data during View as survive Exit and are committed under the real user at the next Save to Git (§13). | Refuse shared `store.update` during View as, or restore the data at Exit; add a test. | High |
| 22 | M02-004 | DEV-S05-01 | src/useAccess.ts:54 | An instance of #21: Admin saves through `store.update` during View as. With a custom role setup, someone without `capacity.settings` can lock months this way. | As #21; disable the Admin editors during View as. | High |
| 23 | M04-010 | DEV-S10-13 | src/pages/DashboardPage.tsx:102-130 | An instance of #21: Team overview's lock figures, Standard Hours and shared groups. | As #21. | High |
| 24 | M05-110 | CR-S15-04 | src/components/NamingPatternsPanel.tsx:16,32-41 | An instance of #21: shared naming patterns. Raised because the commit after Exit is now traced. | As #21. | Medium |
| 25 | M04-001 | DEV-S12-04, TST-S12-03 | src/bulkUpload.ts:132-147 | A page column named "ID" or "Row ID" hides the id column, so re-uploading the page's own CSV doubles the page (reproduced). | Match the id column first, or refuse the name clash. | High |
| 26 | M04-003 | PEER-S12-02, TST-S12-02, UX-S12-04 | src/bulkUpload.ts:284,301-321; src/onDemand.ts:690,769-777 | Row and change caps are checked only in the preview; rows written past 5,000 disappear on the next read (probe: 5,080 → 5,000). | Re-check the caps in `applyUpload`, and refuse more than `maxRows` when writing the file. | High |
| 27 | M04-007 | DEV-S12-05, DEF-S12-08 | src/onDemand.ts:862, :690 | A merge passes both saves through the reader's caps and silently drops rows already in Git (probe: 4,000 + 4,000 → 5,000). | Fail the save loudly; never drop rows that were in Git. | High |
| 28 | M02-002 | DEF-S04-01, DEV-S04-05 | src/gitSaveQueue.ts:68 | When the file in Git has an unexpected shape, all four merges return the local copy, which replaces another person's whole file with the message "Saved to Git." | Refuse with a `GitQueueError` and keep the change. | Medium |
| 29 | M02-006 | DEV-S05-02 | src/usePersonalViews.ts:97 | "Use as default for everyone" writes empty filters, and the merge then deletes every shared view-for-everyone entry. | Keep the filters; reuse `saveDefaults`. | High |
| 30 | M01-001 | DEV-S02-01 | src/azureClient.ts:274; src/azureDevOps.ts:80-93 | Effort and work-item updates send no revision check (`test /rev`), so they overwrite another person's saved hours, and the read-back still passes. | Add the revision check first, as `editPatch` does. | High |
| 31 | M01-004 | DEV-S03-12 | src/components/WorkItemEditor.tsx:100,153-155 | "Also move its open User Stories" moves stories based on a cached read, including ones closed or moved to another parent since. | Read each story fresh before moving it. | High |
| 32 | M05-006 | DEV-S15-07 | src/pages/SprintCheckPage.tsx:130-162 | Sprint moves and state changes are written from the cached backlog, overwriting newer changes. | Re-read first, as `closeChain.ts:115-117` does, or send the revision. | High |
| 33 | M06-001 | DEV-S16-02 | src/components/DpBulkCreate.tsx:43-47,65-87; src/dpBoardMatch.ts:36-42 | Retrying a bulk create duplicates Features when the bulk Epic is not among the Epics searched for matches (executed). | Include the bulk Epic in the match, and re-check for a same-titled child just before creating. | High |
| 34 | M06-005 | DEV-S16-09 | src/components/DpBulkCreate.tsx:68 | Overlapping bulk jobs run side by side and duplicate Features. | Key jobs per release. | High |
| 35 | M04-004 | DEV-S12-03 | src/bulkUpload.ts:315-318 | A bulk upload is not safe to repeat: after a reported failure, pressing Save again adds every row a second time (traced). | Give each planned new row a stable id. | High |
| 36 | M07-002 | DEV-S20-04 | src/piReviewBulk.ts:72-75,213-218 | When a lead reviews other people's Features, Retry failed posts a second review that cannot be deleted (executed: 2 comments). | Block on the viewer's own newest review. | High |
| 37 | M07-004 | DEV-S20-01 | src/piReviewOldFormat.ts:100-111 | Convert… keeps only the first "moves to the next PI" sentence, drops the rest, then PATCHes the comment in Azure DevOps (executed). | Put every unused sentence into Additional Remarks. | High |
| 38 | M07-005 | DEV-S20-17 | src/piReviewOldFormat.ts:131-140 | When the form has neither Additional Remarks nor Learnings, Convert… drops the remarks. | Fall back to any long-text field, or refuse. | High |
| 39 | M07-003 | DEF-S20-01, UX-S20-06 | src/piReviewBulk.ts:94-97,163 | Bulk Update review pre-fills another person's review, and an untouched row posts a copy of it under my name. Requirements PIR-83 / PIR-132 conflict with UI-STANDARDS §12 (see §10). | Treat untouched copied rows as unchanged; the product owner should settle the conflict. | High |
| 40 | M07-006 | DEV-S20-02 | src/piReviewSetup.ts:89-90,207-213 | Field ids are sequential, so two admins adding a field at once get the same id and one field disappears on merge (executed). | Use ids that cannot collide. | High |
| 41 | M03-002 | DEV-S08-02 | src/sharedLists.ts:146-151 | List ids are derived from the name, so two similar lists created at the same time collide and one is lost. | Use ids that do not depend on the name. | Medium |
| 42 | M03-001 | DEV-S07-04 | src/pageFilesGit.ts:77-81 | A queued save of a page that someone deleted in the meantime recreates it, without its placement or type. | Detect the deletion and fail with "deleted by someone else". | High |
| 43 | M06-012 | DEV-S16-18, PEER-S16-02 | src/epicSetup.ts:84-94 | Setup per Epic silently drops fields with a blank, repeated or reserved label and reports "Saved to Git." (executed). | Run the `duplicateLabels` check before writing. | High |
| 44 | M06-013 | DEF-S16-08 | src/featureSetup.ts:133,141 | A Release Classification set loses every story after the 20th when saved (run: 25 → 20). | Use the Epic's limit, or refuse to save past it. | High |
| 45 | M05-002 | DEF-S13-01, UX-S13-01, PEER-S13-22 | src/baseline.ts:26; src/gitStorage.ts:70 | Placeholder baseline rules are shown as the team's and committed to Git with every planning save. | Default to an empty list. | High |
| 46 | M06-003 | DEF-S16-01, UX-S16-01, DEV-S16-07 | src/components/DpBulkCreate.tsx:49,57-58; src/components/IoccBulkCreate.tsx:46,53-54 | Bulk create pre-selects the first of several current PI / Sprint pairs, and every item is written there (browser-checked). | Reuse FeatureEditor's rule: pre-select only when exactly one pair fits. | High |
| 47 | M06-002 | CR-S16-06, DEF-S16-04, DEV-S16-10, PEER-S16-04 | src/components/DpBulkCreate.tsx:47; src/components/IoccBulkCreate.tsx:44 | Bulk create accepts a Removed Epic as parent. | Reuse the Removed check at `dpCreatePlan.ts:77`. | Medium |
| 48 | M06-008 | PEER-S17-07 | src/components/ReleaseView.tsx:75-78,84 | Custom streams set up "like IOCC" or "like Content" create their Features under the built-in stream's bulk Epic (OI-17(b)). | Key the bulk Epic by stream. | High |
| 49 | M06-010 | DEV-S16-11 | src/dpBulk.ts:32-35,44-47 | The QE of a release is matched by loose text containment, so work is assigned to the wrong person (executed). | Prefer the longest match and report ties. | High |
| 50 | M06-011 | DEF-S16-07, DEV-S16-11 | src/dpBulk.ts:95-102 | When two people share a display name, every item goes to the first one (executed). | Leave the assignee empty with "several people named …". | High |
| 51 | M06-004 | CR-S16-12, DEF-S16-06, DEV-S16-07 | src/components/DpBulkCreate.tsx:51-76 | A bulk pop-up left open over a Sprint boundary writes into a finished Sprint. | Re-read the PI / Sprint pairs when Create is pressed. | High |
| 52 | M05-005 | DEV-S15-05 | src/pages/MyActivitiesPage.tsx:134,267,457-469 | "Add a new activity" overwrites the hours of a Closed month Task. | Refuse a Task that is no longer pending, in the writer. | High |
| 53 | M01-003 | PEER-S03-07 | src/components/WorkItemEditor.tsx:26,100 | A Cut User Story counts as open and is moved with its Feature. | Keep one "gone" list next to `finishedStates`. | High |

## 7. High findings by theme

All 222 High rows after re-rating, one line each: the first sentence of the merged finding. The full text and evidence of each row are in the appended table. A row is listed under the first matching theme of its tags.

**Month locks not enforced where hours are written** (3)

- M04-019 — The month Plan/Actual locks and the `work.hours` right are UI-only on the close path: `HoursFields` only sets `disabled`, hours typed before a lock/right change stay in `changes`, and `closeChosen` writes `setHours` and the removal `zero()` (other …
- M05-031 — Removing the plan-lock or the actuals-lock check on Time Writing passes every test.
- M06-037 — No test notices a Completed Work write into an actuals-locked month: forcing `actualsLockedNow` to "open" survives all 1,513 unit tests.

**View as** (6)

- M01-014 — No test proves that an Azure DevOps write is refused while View as is active (`assertNotViewingAs`).
- M02-032 — The View-as write boundary is proven only in isolation: `tests/view-as.test.mjs:29-40` sets the guard itself.
- M02-038 — On an email change (start/stop View as, `App.tsx:351`) the effect resets `mine` and `sha` but not `latest.current`, so the next change edits the previous person's views and writes them to the new email's cache and Git file — after Exit View as the …
- M04-009 — No test proves a Dashboard page is read-only in View as, with a read-only Git token or in Sample: `save` has no unit test and both E2E mocks always return `push: true`, so the defect of the row above passes the whole suite.
- M07-018 — No E2E proves that a PI review post, edit, convert or bulk update is refused in View as, with the sample, on an on-premises connection or with a read-only roles file.
- M08-018 — The guarded meeting-writer model covers 4 of about 26 Git writers.

**Row locks** (5)

- M03-014 — An unreadable lock file (bad JSON, missing field, a shape from a newer version) parses as "no lock", so `lockDecision` returns `create` and the next Edit overwrites a live lock: two people edit the same row at once.
- M03-015 — Lock expiry compares `expires` (written by the holder's clock) with the taker's `Date.now()`, with no server time and no skew margin: a machine whose clock is ahead by more than the timeout takes over every live lock (version-checked, not time-checked) …
- M03-016 — Row locking protects nothing below the UI: `createRowFile`, `commitPageChange` and `saveRowHead` never read `locks/<page>/<key>.json`, and the owner is the self-asserted `me` string.
- M03-017 — The lock owner `me` falls back from the work email to the display name and then to `''`: with no email two people with the same display name share each other's locks (each takes the other's over) and the drawer shows a name as "email".
- M05-007 — The ACT-41 per-row lock is proven only as UI disabling.

**Rights checked in components, not in the writers** (15)

- M02-009 — Nothing in the write path of `access.json` requires `access.manage`: `accessChangeProblem` (`access.ts:338-343`) checks only the Tool Owner rule and that the saver keeps "Manage access" afterwards, and `writeAccess` adds nothing.
- M02-031 — A permission is enforced through five unrelated mechanisms (`access.can`/`sees`, `useCan`/`useWriteBlock`, `adminSections[].needs`, three module-global guards, ad-hoc component checks).
- M02-033 — The 1,298-line hook that applies the sample, not-connected, read-only and rights refusals before every shared write is reached by no executed test.
- M02-034 — Each of ~40 writers assembles its own guards from five mechanisms.
- M02-036 — `writeEpicSetup` (`setup.epic`) and `writeRoleStarters` (`:1077`, `storage.shared`) check only connection and sample — no right — so the only barrier is the component's `blocked`/`admin` flag (`ownerMapping.ts:18-25`, `RoleStarterViews.tsx:30-33`), and …
- M04-012 — The three refusal branches of `builtinInsightsReason` (Git not connected, read-only token, access roles not loaded — fail closed, CON-101) have no test.
- M04-017 — Every Azure DevOps write of this slice (close, later-month removal, hours, state plans, bulk Feature creation) checks no capability and no sample flag inside the writer.
- M04-043 — No writer of this slice checks a right: `save`, `changeOtherDashboard` (any page id) and `writeDashboard` check only Git/sample, and the four capacity writers call `store.update` directly.
- M05-027 — Rights are enforced only in components: `canEdit = true` and `readOnly = false` default to editable (fail open), and the Tool Validations, history and store writers accept any caller.
- M05-034 — The state-change and move writes on Sprint check and My Tasks and their refusal gates are untested: mutants dropping `blocked`, `work.state`/`work.move` or the untick filter all survive.
- M05-119 — Only the component checks `canEdit`; `setup.save` → `writeEpicSetup` checks connection and sample only, so another caller could write the shared Epic setup without the right.
- M06-018 — `deleteWindchillExport` and `pushWindchillAnalysis` check no right inside the writer.
- M06-076 — Meeting presentation and Groups settings are written to shared `pi-review-form.json` by `writePiForm`, which checks only connection and sample, not `pireview.setup` or a read-only token.
- M07-023 — `writeMonthlyPack` (monthly-pack-setup.json and monthly-pack/<month>.json) checks only "connected" and the sample — not `pack.setup` / `pack.text` nor a read-only token — and the setup panel unlocks on `git.connected && !git.readOnly && !git.isSample` …
- M07-024 — `writePiForm` (pi-review-form.json: the form every reviewer posts with, "PI Review starts from", meeting settings) checks only connection and sample — not `pireview.setup` nor a read-only token.

**Audit entries name a fixed actor** (6)

- M04-032 — Every change of the Insight thresholds (the team's RAG verdicts) is audited with `actor: 'u-owner'`, not the person who changed it, while the panel says "every change is in the audit log".
- M04-034 — Every audit row of Lock/Unlock figures, Standard Hours and shared groups records `actor: 'u-owner'`, and the only name (`lockedBy`, detail text) is the self-reported `my.me.name`, so the audit trail does not identify who acted.
- M05-023 — The audit entry for a shared naming-pattern change hard-codes `actor: 'u-owner'`, so the shared audit trail never names who changed the patterns that count releases.
- M05-029 — Baseline-rule and release-scope audit entries hard-code `actor: 'u-owner'`, so the audit log of re-baselines never names who acted.
- M05-036 — The "Same person as…" audit entry hard-codes `actor: 'u-owner'`, so every profile link is recorded against the tool owner.
- M05-040 — The audit entries of every Azure write applied through the workspace (state changes, effort saves) record `actor: 'u-owner'`.

**Identity keyed by a display string** (11)

- M02-023 — People reads each profile by the exact Azure DevOps name (`profiles[name] ?? {}`) instead of `profileOf`, so a profile stored under another spelling shows blank Region/Role, Status Active although stored as Left, and a false "Mapping incomplete".
- M03-008 — The Validation Documents query is stored by the connection's display name (`viewNameOf(profile)`), so renaming the connection silently unbinds it: the panel shows "(no such connection)" and the stream falls back to Automatic, changing the …
- M04-036 — My hours (capacity, planned, utilization) has no assertion anywhere, so the doubling of the row above (176 h → 352 h) passes.
- M04-037 — When one person's Tasks carry two Assigned To spellings under one work e-mail, My dashboard sums one person-month per spelling: capacity and contractual hours double and utilization halves (reproduced: 184 h → 368 h, 32.6 % → 16.3 %).
- M05-010 — A release's scope history is keyed by Feature title.
- M05-011 — Two Features with the same title under one stream (or two Epics of one stream) share one scope entry: both show the same figures and Re-baseline on one appends to the other's history in the shared planning data (probes C, F).
- M05-016 — One person is counted twice when Azure DevOps gives two spellings of their Assigned To under one e-mail: executed `'Doe, John'` / `'Doe , John'` → `totals.funded = 352` for a 176 h month and two Team Capacity rows.
- M06-035 — Team membership and hours are keyed by the display-name string: two people with the same name merge into one member with summed hours, and a case difference splits one person in two, listing the owner again (executed: "Rita Gomez" 15 h + "rita gomez" 7 h).
- M06-041 — A stream's export is found by name: re-importing "S&S IT" through the Import form (not ↻) creates a second view with a new id, and `exportForStream` keeps returning the old one, so Pulse Check, the Monthly pack and the page show stale data (executed).
- M06-047 — ECP projects are keyed by name + number, so a project folder renamed between exports or spelled differently counts twice and doubles Supported for that month (executed).
- M07-016 — Removing or renaming a custom field moves existing reviews' text into the wrong columns, because headings are matched as text: after "Open risks" is removed, its line matches the built-in inline "Risks:" heading, so the text lands in Struggles and "Open" …

**Partial writes and failure reporting** (13)

- M01-020 — `addMonthTasks` pushes a created Task into the partial result only after the hours write.
- M02-014 — A failed connect closes the form and wipes the typed token: `connect()` never rejects, so `.then(() => { setToken(''); onDone() })` always runs.
- M02-021 — Assign writes the owner's file first and the unassigned list second inside `withConflictRetry`.
- M02-037 — Deleting one row of a row-file page deletes the row file at whatever version is in Git now, so a colleague's edit of that row made meanwhile is lost — against the rule "a change always wins over a removal" (`gitSaveQueue.ts:36-37`).
- M02-041 — Remove/Delete for everyone writes backup, marker, setup and data files in sequence with retry only on the marker.
- M04-014 — Six incompatible result shapes and wordings for "partly done".
- M04-018 — Removing a later-month Task is two writes (Original Estimate 0, then State Removed) under one catch.
- M04-020 — The Content bulk component has no unit or E2E test (TC-CNB-01/02 cover only `contentBulk.ts`).
- M04-021 — CR-PB-11 is open: when a Feature's hierarchy fails half-way, the job says "Not created" and names no created ids.
- M06-015 — Bulk create and the milestone job send writes back-to-back with no 429 / Retry-After handling.
- M06-016 — A Feature created whose children then failed (`HierarchyCreationError`) is listed under "Not created" and left out of "N of M Features created" (browser-checked: "2 of 3 … Not created: … Feature #1004 exists").
- M06-017 — New Feature reports "Nothing was created." after the Feature and its children were created when the first Task's Completed Work update fails (plain `Error`, not `HierarchyCreationError`).
- M07-009 — A CP / DP / IOCC / Windchill stream that is not set up or not fetched (no entered counts) becomes `{releases: [], supported: 0}` because `packStreamsOf` drops `noData`.

**Preview differs from the save** (1)

- M06-020 — No cap on month Tasks per Feature; `manyMonthTasks = 12` is only a preview warning, so a typo in a DDT Date year creates thousands of Task writes per row (executed: target 2207 → 2164 months).

**Shared writes without confirmation** (7)

- M02-011 — A table without `groupFilter` saves its view for everyone (a shared Git write that changes the table for every colleague) on one click with no pop-up.
- M02-018 — The shared table defaults save on every tick with no Save, and "Reset to the built-in defaults" (`:41`) replaces the whole shared object for everyone with no pop-up.
- M02-024 — Month locks change shared planning data on every keystroke and click: the default lock-day inputs and the date input call `setLocks`/`setMonthLock` from `onChange`, and Lock now locks the month for everyone at once — typing `1` on the way to `15` writes …
- M04-035 — Each of the four pre-ticked shared-time group boxes writes `capacitySettings.oldCalcExcludedScopes` plus an audit entry for everyone on a single tick, with no Save and no confirmation (§3).
- M04-039 — "Use as default for everyone" writes the shared default layout on one click with no confirmation naming who is affected.
- M05-018 — "Make default" changes the profile behind every utilization figure for everyone on one click with no confirmation (browser-checked), while the less consequential Reset/Delete do ask.
- M05-019 — A tick in Capacity roles saves the shared capacity settings at once — no Save, no confirmation, no feedback (browser-checked).

**Pre-ticked actions on other people's items** (5)

- M02-013 — "Remember token in this browser" starts ticked, and unticking it never removes a token already stored: `connect` only calls `saveGitToken` when ticked (`useGitStorage.ts:251`) and nothing calls `removeItem`, so the next start silently connects with the …
- M02-017 — In Mark as left… / Not part of the team, "Also remove their app access" starts ticked, so confirming removes another person's roles from shared `access.json` without a choice.
- M02-022 — Month locks' "Reason for change" is pre-filled "Approved operational extension" and written into the shared History entry and `monthLocks[month].reason` of every lock change (`:206, :213`) although nobody approved anything — the exact case UI-STANDARDS §12 forbids.
- M05-021 — The bulk rename pre-ticks proven rows that rename other people's Time Writing stories and Tasks.
- M05-033 — With another person chosen in the Person picker, Sprint check lists that person's stories all ticked (`skipMove` empty) and one confirm that does not name the owner moves them with the viewer's PAT.

**Caches not keyed by scope** (3)

- M01-018 — The 10-minute Sprint cache for new Time Writing items is keyed by organization/project/day only (no team, no server, no PAT) on the one shared `requestAzure` transport, so a month Task can be created in another team's or another server's Sprint.
- M02-030 — The cached policy has one key for every data repository while the policy's scope is `owner/repo@branch:path`.
- M05-022 — The dialog reads `useStoryHoursStore()?.file` and ignores `loaded`/`error`.

**Unloaded or partial data shown as real** (27)

- M01-027 — On first render the workspace takes the first saved connection of any role for id, PAT, role and server while `projectUrl` stays the hard-coded `ALMP-ORG-MSTP01 / Patient Safety and Quality / InD Quality`, so with no Git storage a foreign PAT is paired …
- M01-028 — The sample's 15 invented DHFI documents stay in `releaseSource` after sample mode ends (only a release-source fetch deletes it), and `viewSource` serves them as the data of an unfetched release-source connection, so Release Details and release counts …
- M01-030 — CR-PB-09 still open for local data: a view's saved rows are matched by `connectionId` alone, so after a connection's project, team or query is edited and the fetch fails, the old rows keep being shown and counted as that view's data with the old fetch time.
- M04-028 — The `releases` and `completed` sources return one row per stream with 0 when no Azure DevOps data was fetched, so a fresh My dashboard KPI shows "0 releases" with no hint.
- M04-029 — The divide-by-zero guards that keep Infinity/NaN off the page (`pct`, the month-end projection, `utilization`) have no test.
- M04-033 — The dashboard scope line (and the PDF line) prints "Period: 2026 (whole year)." while the year is running, with no "as at".
- M04-038 — For a person not matched in the data My dashboard shows a full set of zero tiles (Planned 0h, Capacity 0h, Features 0…) with the "No Time Writing hours" line below them and none for My open work.
- M05-008 — A missing driver count is replaced by 0 and the resulting baseline is shown in bold and summed into the tiles and variance (e.g. after the rule's driver is renamed, CP falls to 28 h).
- M05-020 — The Releases panel's count and empty message use the unfiltered `report.rows` while the table shows the Product-Owner-filtered rows, so a filter that hides everything shows a headers-only table with a count like "12 releases".
- M05-030 — Without loaded capacity settings Time Writing uses built-in defaults (absence Epic 37778, no month locks): leave Features become work suggestions saved under a new "- Time Writing" story, planned hours are accepted for an Admin-locked month and new Tasks …
- M05-035 — For a running month, Actual utilization and status are shown as final (e.g. "Capacity", ↓ 0.0 %) and the only "not finished" signal is switched off outside the last seven days (browser-checked December mid-month).
- M06-029 — A ticked stream whose Release Details were not read is dropped, so each Epic shows "Releases in the PI: 0 · none tracked by its Features" as fact.
- M06-030 — Releases per Epic presents partial Epic hours and the Average per Epic as complete: when some PI months before the Historical-hours cut-off have no data, only `missingWhy` is set and the slide divides the partial total with no note.
- M06-032 — Hours slides are presented as final when the Historical hours are still loading or failed: PiReviewPage passes only `history.file` (null in both cases), so Hours per Epic, Utilization, Trends and Team hours count from Azure DevOps or say "No Time Writing …
- M06-033 — Features moved to a later PI whose history was not read are left out of the deck, and neither the deck nor the viewer says so: `readNote` goes only to the job result (stored on the deck but never rendered), so Features in the PI, Carried forward and …
- M06-036 — The month-lock settings are a module global (`let current = {}`) set during App render from this browser's capacity settings, so an early lock or moved lock date not loaded here reads as open: new Tasks are not tagged ad-hoc and `planningLockedNow` / …
- M06-038 — Content, Tool Validations and every custom Azure stream get no `noData` flag when not fetched, so an unfetched stream counts 0 releases / 0 documents everywhere and `StreamCounts` cannot tell "not fetched" from 0.
- M06-039 — A CP / DP / IOCC month with no data and no entered count reads 0, not QV-58's "—": the 0 goes into the Releases summary, quadrants, All-streams total and, via `completedCount`, the Monthly pack, Dashboard and Year chart (run …
- M06-042 — Bulk write paths do not check that the shared settings came from Git: DP date columns, bulk Epic, Feature setup and Epic setup fall back to this browser's copy or built-in defaults (e.g. Target from DDT Date), so many Features can get wrong dates, parent or DoD.
- M06-048 — A Windchill stream whose export is not imported or has no date column counts 0 supported (and 0 completed in the Monthly pack and Year chart) with no marker, while its own page shows "— No date column in the export" (run: `windchillSupported(… no date …)` → []).
- M07-007 — Epic KPI rows `open`, `closed-month` and `closed-ytd` print "0" when the Azure DevOps items are not loaded or the Epic is not among them (probe with `items: []` → "Open items 0", "Closed in month 0"), in the tab and the .pptx.
- M07-025 — Until pi-review-form.json is read (or when the read failed) the setup in use is the built-in form, and nothing blocks posting: a Review… or Update review for N… opened in that window keeps the built-in form for its life, so the posted comment lacks the …
- M08-010 — A Windchill view query silently truncates at 100 pages: when `page < 100` stops the loop while `next` is still set, it returns the rows so far with no flag (`return { rows }`).
- M08-011 — A report page's scheduled run publishes on the first DOM mutation that shows any tile or table (`if (!collected.tiles.length && !collected.tables.length) return false` is the only readiness test; `MutationObserver(() => check(false))`), so tiles still at …
- M08-012 — Export PDF silently drops rows and columns of table / pivot insights: the print sheet keeps the screen scroll boxes (`.azure-table{overflow:auto}` + `table{min-width:850px}`, src/App.css:4; `.od-pivot{max-height:60vh}`, src/fresh.css:923) and the …
- M08-014 — A Narrative block in a published dashboard states the wrong thing about the previous period: the publish cut keeps only `narrowRows(...).page.rows` (in-period) and drops `base`, so the viewer says "Q4: 1,200; nothing in Q3 to compare with." where the app …
- M08-019 — A scheduled dashboard publish waits only for `onDemand.loaded` and `ready: Boolean(dash)` (src/App.tsx:456).

**Protections that fail open** (6)

- M02-008 — The starting policy's `defaultRole: 'Team Member'` gives every email not listed in `access.json` the six Azure DevOps write actions plus export.
- M02-029 — The access policy is trusted from `localStorage['demand-planning-access-v1']` before a Git read and whenever the read or parse fails (`:41, :47`), with no integrity check.
- M08-002 — With `BUILD_INSTALLERS == 'true'` (the organisation copy), `publish-windows` needs only `validate-and-package` and `publish-macos` only `package-macos` (:435-438), so `desktop-latest` installers and `latest.json` — which every installed app is offered …
- M08-003 — The GitHub Pages web app (all browser users) deploys without the gates that block a release: `build-web-site` needs only `release-commit` and runs only `pnpm test`, `deploy-web-site` needs only `build-web-site` (:525-528).
- M08-013 — The "fail closed until a policy is loaded" property is not proven: the test sets `setMeetingWriteGuard(() => false)` itself right before asserting (tests/meeting-writes.test.mjs:53, cited by the report as :121-124, which does not exist; corrected), so …
- M08-017 — Schedules are read from localStorage once per tab into `snapshot` and never re-read (no `storage` listener).

**The same rule implemented several times** (17)

- M02-020 — Every merge rebuilds the shared file from a hard-coded field list (`:75, :85, :97, :107`; 13 merges across 10 modules), so a field the merge does not know — added later, or written by another app version — is silently dropped whenever someone else saved meanwhile.
- M03-010 — `src/download.ts` has no test at all: none of its 7 exports is imported by a test, including its second copy of the CSV quoting rule used by `exportEffortCsv`, so the formula-injection guard is unproven on that write path.
- M04-011 — CR-PB-08 is marked Fixed, but the divergence it names (Pulse Check falls back to Changed Date, the dashboard requires a Closed Date) is unchanged.
- M04-013 — Four independent bulk-write cores (On-Demand upload, three near-identical `*BulkCreate.tsx` components — 54 of ContentBulkCreate's 88 lines are identical to IoccBulkCreate — and four staged-state write loops) with no shared validate/write/report layer.
- M04-026 — In a month with locked figures (CAP-43) the hours source takes locked stream totals but rebuilds the Feature split from live Tasks, so Feature lines show live hours and the "(no Feature)" line goes negative (reproduced: locked 10 h, edited to 40 h → …
- M04-040 — "The month an item closed in" is defined four times and the copies disagree: Pulse Check and the Monthly pack fall back to Changed Date, the dashboard requires a Closed Date (UTC), so the same Feature is counted on one page and not the other and moves …
- M05-014 — The ancestry walk keys `byId` by bare id, so a parent id from another fetched project attaches a Task to the wrong hierarchy.
- M05-015 — Eight hand-written parent-chain walks with different guards and depth limits.
- M05-037 — Team Capacity drops figure locks (`figureLocks: undefined`), so a locked month's capacity changes when deductions or the default profile change (executed: 176 → 152 h), while both panels say locked months keep their figures.
- M06-019 — DP milestone dates are cut to their UTC day, so a date picked in India (stored 18:30Z the day before) lands one day early: wrong Start/Target dates on bulk Features, wrong "Sprint from", and the milestone job moves and closes the story in the Sprint …
- M06-023 — KB-160 is partly open (Appendix A item 1): the Content / one-query Tool Validations "Releases in {month}" tile and the IOCC `ioccMonth` tile count with the viewer's own `namingPatterns`, while their text says "the same count as Pulse Check", which uses the shared patterns.
- M06-026 — The meeting's "closed in the PI" counts only Closed / Done (not Resolved / Completed of `finishedStates`, workStates.ts:4) and takes the UTC day of Closed Date with no Changed Date fallback, while Pulse Check and the Monthly pack use …
- M06-040 — With one Tool Validations query, Pulse Check counts every tool + version in the month's documents (master list or not) while the Release page counts master-list tools once, and says "as Pulse Check counts it" (e.g. Minitab 21 + 22 → 2 vs 1).
- M06-119 — A Feature in state Done gets an empty Expected status at PI closure on its own slide while its person's divider counts it Closed.
- M07-012 — {ExpectedStatusAtPIClosure} is "Done" only for state `closed`.
- M07-014 — "The PI number" is parsed in about 9 places with different rules.
- M07-015 — The latest review is chosen by creation date and ignores `updated`, so after assignee posts 1 Oct, a lead posts 5 Oct and the assignee edits 10 Oct, PI Review, its filters and the meeting still show the lead's review while the date column shows the edit …

**Other defects where a correct sibling exists** (14)

- M01-010 — Fixed-time waits for asynchronously opened pop-ups (`waitFor({ timeout: 3000 }).catch(…)`), a `.catch(() => {})` that continues before an import ends, and a person chosen by two ArrowDowns.
- M02-015 — After a failed Save to Git the bar replaces the save form with an error whose only button is "Load latest from Git", which replaces the unsaved changes.
- M03-005 — Beyond five coloured buckets the palette wraps (`list[at % list.length]`): the 6th series or slice gets exactly the colour of the 1st and the legend shows two identical keys, with nothing to tell them apart.
- M04-016 — `closeChosen` writes the staged states computed from the stale copy the pop-up opened with: an item that moved to Resolved meanwhile is written back to Active (reopened) and then Closed.
- M04-041 — "Work closed and opened" counts Time Writing stories as User Stories, inflating "Stories opened" month after month, while Backlog Health and Sprint check mark them "Time Writing · not counted" (executed: 2 stories instead of 1).
- M04-042 — Ongoing activities counts Time Writing stories as "User Stories in progress" with their booked hours: browser-checked 13 of the 26 stories in the tile are Time Writing stories.
- M05-024 — The PAT/token secret check runs only on personal templates (kept in the browser).
- M05-143 — KB-160 is only partly fixed (Appendix A #1): the IOCC and Content "Releases in {month}" tiles count with the viewer's personal patterns while saying "the same count as Pulse Check" (executed 2 vs 3).
- M06-027 — The PI's dates, previous PI and repeat carry-overs are looked up with the normalised PI text ("PI 26.4") against the raw iteration name, so "PI26.4", "PI_26.4" or "PI 2026.4" match nothing and every executive figure shows "—" / "The PI's dates are not known" (executed).
- M06-034 — The Epic whose Release Classification classifies a stream's releases on "Releases in the PI" comes from `bulkEpicFor(…, loadMyBulkEpics())`, which prefers the builder's own bulk Epic, so two conductors get different counts in the same PI's deck and the …
- M07-019 — A failed Review… post throws the typed review away: `postNew` clears the form before the write and never gives it back (browser check: 500 → pop-up gone, Review… opens empty), while the edit path reopens it.
- M07-021 — The Monthly pack fill copies every part of the uploaded template, so linked pictures, OLE objects and media (`TargetMode="External"` http(s) or `\\host\share` targets) on masters, layouts or slides go into every `pulse-check-<month>.pptx`, and neither …
- M07-022 — The Monthly pack template fill (`setRunText`) replaces only the first `<a:t>` of a shape, so a KPI label, value or status word that PowerPoint split over runs shows mixed, wrong text with no warning (executed: "TEDs Compliance (YTD)", "42%", "Off TrackTrack").
- M08-015 — The "fewer than 3 people" rule for published Time Writing hours counts "Unassigned" as a person (`if (person && value !== 0) entry.people[at].add(person)`), so a Stream × Month with 2 real people plus unassigned planned hours is published un-hidden.

**Tests and verification evidence** (49)

- M01-009 — TC-FET-09's timing assertion cannot fail: `waitFor({ timeout: 16000 })` throws first, so `assert.ok(Date.now() - started < 16000)` is reached only when true.
- M01-011 — The stale-build scenario's "fresh address" check cannot fail: `before` is `null` on the first load so any `_dp_refresh` value passes, and the view is never reopened, so a constant nonce or a still-broken page would pass.
- M01-012 — No test executes any line of App.tsx: the rights routing (`areaOf` / `allowed` / fallback), Home tiles, sidebar and `loadNewer` dispatch are covered only by ~47 regexes over its source text in 7-8 test files, so a wrong "who sees what" branch passes …
- M01-013 — The routing fallback (the open page becomes disallowed after a quiet `access.json` reload) is reached by no scenario, so nothing proves the app does not keep showing a page the roles no longer allow or go blank (see M01-053 for the defect in the same fallback).
- M01-015 — The ad-hoc tag branch of the effort write (`markAdhoc = true`) and its read-back check are never exercised.
- M01-016 — The safety stops before child creation (child query not a list, ≥1,000 children, short batch read) are untested.
- M01-017 — Every refusal of `ensureChild` (multiple matching children, different area/iteration, title > 255, unconfirmed create, failed verification) is untested.
- M01-025 — The whole save path of the Edit form (fields sent, ATM-28 refusal, Feature DoD, hours range, month locks, partial failure of the multi-step save) is untested.
- M01-026 — `useAppStore` has no test: debounced write and its failure message, `restoreBackup`, `reset`, `addAudit`, `retryLoad` / `retrySave`, `hasPendingSave` and the beforeunload guard — the data-loss paths above the tested repository.
- M01-029 — The connection write guards of `saveConnection` (Time Writing on an on-prem server refused, duplicate refusal, one-PAT-per-server, API-version form, query check) have no test.
- M02-007 — The shared fake can never present a read-only token: it answers `permissions.push: true` and 422 to the write probe (`:101`), which `canWrite` reads as "may write".
- M02-010 — The app's one table component (384 lines, UI-07…37) has no unit test and its export branches are unreached: a grouped-but-hidden column in the file, `export: 'always'`, `exportValues` of the Total row, `exportOrder`, the `limit` note and the "No row …
- M02-026 — The withheld-figure (OND-143) arithmetic of the pivot is untested: percent-of-total with a withheld total, the `grand === 0` share and `pivotExport`'s `hiddenFigure` cell (`:194`).
- M02-027 — `compareCells`, the comparator every table sorts with, has one assertion of three string comparisons.
- M02-028 — The hooks that decide access at runtime (`useAccess`, `useCan`/`useWriteBlock`, `usePersonalViews`) have no behavioural test: cached policy, bootstrap, losing `access.viewAs` while impersonating, the four guard effects, the fail-closed context defaults.
- M02-035 — `resetViews` (marker, empty `azure-views.json`, delete every `azure-data/*.json`) and `backupViews` have no test of any kind, including a failure half way (M02 rows DEV-S04-01, DEV-S04-15).
- M02-039 — The hook that writes the shared views defaults has no unit test.
- M02-040 — Remove / Delete for everyone is tested on the happy path only: the conflict retry of `saveRemovals`, a missing setup file, a view absent from Git and a failure between the marker and the setup write (M02 row DEV-S06-01) are untested.
- M02-042 — The suite locks in the hole of M02 row CR-S05-03: `assert.deepEqual(writePermissions({ operation: 'edit-work-item' }), ['work.edit'])`, so fixing the code breaks the test, and no test refuses an edit carrying state, Sprint or hours.
- M02-043 — No test asserts the queue state after a non-conflict failure (M02 row CR-S04-01): the GIT-27 test checks only the rejection text and then calls `writeQueuedText` directly, never `queue.retry`.
- M03-004 — The colour allocation of CHT-09 (unpinned values take the free palette colours in order; "(none)"/Other neutral) lives only in an unexported function, and the cases cited for CHT-09 (TC-CHT-01/02/10) check pin parsing and one pinned fill only.
- M03-006 — No test asserts a single computed chart coordinate: the value→pixel maths lives in components no unit test imports, and E2E checks only that elements exist (the one geometric check compares two bars side by side).
- M03-009 — Four branches of `cumulativeYear` survive mutation with all 46 tests passing: summing several same-name entries in a month, the `trim().toLowerCase()` name merge, names collected only up to the current month, and `?? 0` for empty months.
- M03-018 — The whole KB-04 denial-of-service guard of the Excel reader (`maxInflatedBytes`, cumulative cap, `maxSheetRows/Columns/Cells`, `tooLarge()`) has no test, while KB-04 and SM-26 claim "unit test in TC-QEM-01" — a case marked Retired whose file …
- M03-020 — The All-streams monthly line is asserted against a sum recomputed from the same output with the same formula as `src/cumulativeReleases.ts:66`, so the summation can never fail here.
- M04-015 — TC-ACT-14's evidence (three `close-feature.test.mjs` tests) exercises `featureClosePlan`/`closeFeatureItems`, which have no production caller.
- M04-022 — `KpiTile` has no test, so the value/caption mismatch of the next row passes.
- M04-025 — `persistentOverload` is tested only on contiguous months.
- M04-027 — The DSH-16 tests only check that lines add up to `personMonths`, which still holds in a locked month.
- M04-030 — Almost no RAG threshold has a test exactly on the boundary: nine `<=`/`<` mutations stay green, so a slip that moves people or streams between bands passes.
- M05-009 — `releaseBaselines` keeps six untested branches: mutants removing the Removed filter, the de-duplication by key, `Math.max(0, …)`, the cycle guard and the Time-Writing-story rule all survive the suite.
- M05-012 — "The latest lock of a month wins" is unproven: `?.at(-1)` → `?.[0]` survives because the multi-lock test uses empty `people`.
- M05-017 — `person.absence` accumulated in `capacityModel` is overwritten by `applyProfile`'s recomputed figure, so the accumulation is write-only: `+=` → `-=` survives every test.
- M05-025 — The QA/QE allowlist is an exact match but nothing proves it: a substring mutant passes all tests, and the test named "no substring match" checks the opposite direction.
- M05-028 — The Baselines page (scope form, re-baseline, totals, variance, the >25 % flag computed inline at :33, audits) has no unit test and no E2E.
- M05-039 — CAP-82's "own actual work of every counted stream, whatever the Stream filter" is untested: computing the flag from filtered figures survives.
- M05-041 — Both Git stores are imported by no test: the TVL-04 automatic save signature, the fail-closed reason chain, the cache and the history save/merge are unproven.
- M06-024 — The Summary and Summary-by-Epic slides management reads are never asserted (mutants M02–M05 survive).
- M06-025 — The previous PI's "Closed" figure is never checked against its date window (mutant M20 counting every Closed/Done Feature survives).
- M06-028 — "Carried forward" is proven only with Move = Yes or No.
- M07-017 — The bulk writer's refusal-stop path is unproven: a refused PAT on a write must stop the run and report it, and a 429 or refused PAT on the pre-write `ownNow` read must be passed on.
- M07-020 — The whole write orchestration of PI Review has no behavioural unit test (`postAndAudit`, `editAndAudit`, `startForm`, `useReviewWriter`, `useBulkReview` incl. Retry failed, `usePiFormSetup`, `readPiFormSetup`, `usePiChoice`, the ReviewDialog confirm branch).
- M07-026 — No test checks the figures on the .pptx executive and analytics slides or the person-divider numbers with PI dates: the test meeting has no `exec`, so those slides show only "Not worked out".
- M08-004 — The main-process refusal of on-prem writes is unproven for `edit-work-item` and `update-time-writing-effort`: the guard rests on the hand-kept `updating` list at :226, and dropping either operation keeps every test green (A08, A28; Appendix A 9b).
- M08-005 — No test proves the PAT is removed from Azure DevOps error messages that reach the renderer and UI: removing both `replaceAll(input.pat.trim(), '[redacted]')` calls (:257, :262) keeps every test green, although TC-DSK-02 lists redaction as covered (Appendix A 9a).
- M08-008 — The Electron IPC surface and window hardening have no behavioural test: no test loads main.cjs, and all 8 mutants survive (trustedSender always true, azure-devops:request sender check removed, navigation guard off, sandbox off, install guard removed …
- M08-016 — The PUB-10 "fewer than 3 people" suppression of report pages is only partly proven: mutants on a hand-built table's Total of 1–2 people (`const total = table.total`, :85), the parts of a per-person MetricPair tile (:93) and a group row of exactly 2 …
- M08-020 — The updater tests cannot detect a moved download address, a downgrade or a size mismatch: the "fixed release address" assertion compares URLs with the module's own `releaseBase` (tautological, Appendix A 9c).
- M08-021 — The traceability gap detection (DOC-10) has no fixture test: the only assertion is that the live documents have no gaps, which a `build()` returning `gaps: []` also passes.

**CI, release and desktop** (3)

- M01-008 — The rolling `desktop-latest` installers that every desktop app offers itself are published without an end-to-end gate (`publish-windows` needs only `validate-and-package`), the macOS image runs no test job at all (`package-macos` needs only …
- M08-006 — The updater's SHA-256 is integrity only: the expected hash is read from `latest.json` in the same mutable release (`gh release upload … --clobber`, build-and-deploy.yml:433, :476) as the unsigned installer, which is then executed (`spawn` …
- M08-007 — The update trust anchor is a hard-coded personal repository (`https://github.com/ponkritz/Test/releases/download/desktop-latest/`).

**Other defects** (31)

- M01-019 — CR-PB-12 still open: the "story is unassigned" decision comes from an earlier read, and `assignStory` → `editAtCurrentRevision` re-reads only `rev`, never `System.AssignedTo`, so a concurrent claim by another person is overwritten.
- M01-021 — With iterations one level deep (`Project\Sprint 1`, no PI node) no current pair is found, so every New User Story / ＋ Task is refused with "no longer current" and new Time Writing items land at the project root.
- M01-022 — A corrupt or unparsable stored state (unguarded `JSON.parse` of the legacy key, or `validateBackup` rejecting the IndexedDB record) blocks the app for good: Retry re-reads the same bytes and the message tells the user not to clear browser data.
- M01-023 — The only error boundary wraps the whole App, so a render error in any page removes menu, top bar and footer and loses all unsaved React state (typed Time Writing rows, open dialogs).
- M01-024 — Enter is intercepted only while options exist: typing a name that matches nobody and pressing Enter submits the editor form, which starts the Azure DevOps save of every change made so far and closes the pop-up.
- M02-019 — The save stamp and the `[by …]` saver tag are parsed from the commit message, which carries user-typed text (`GitStorage.tsx:56`, `HistoryPanel.tsx:69`).
- M02-025 — The restore confirmation never says the restored data becomes shared: `restoreBackup` replaces the whole state, the Git-backed parts become dirty and the next Save to Git pushes the restored baselines, scopes, mapping and capacity to everyone, while the …
- M03-003 — `niceTicks` picks a step below 1 for a maximum of 1 or 2: ticks `0, 0.25, 0.5, 0.75, 1`, printed by `compactNumber` as `0, 0, 1, 1, 1`, so a bar read against the gridline labelled "1" is 0.75.
- M03-007 — Replace… changes every non-hidden row of the page (as OND-100/101 require) but never says so: the table's search and column filters do not apply, the pop-up shows only "{n} rows will change", and there is no undo but a second Replace (LIM-88).
- M03-011 — `IF` with a blank test takes the else branch instead of giving blank (`return args[0] ? args[1] : args[2]`, `null` is falsy), contradicting the module's rule (line 3) and MAX/MIN.
- M03-012 — A SELECT entry named `constructor`, `__proto__` or `toString` is looked up in plain-object maps, so a stored shared query throws `TypeError` during render (reproduced with the file's own expressions) or hands React an object as a column label, instead of …
- M03-013 — `(completedWork ?? 0) \.
- M03-019 — `numberText` rounds every numeric cell to 15 significant digits and lets exponent form through: `12345678901234567` reads back as `12345678901234600` and `1e21` as `"1e+21"`, which the Number-column check then rejects.
- M04-023 — A KPI tile's number applies the block's own filters while its hint counts rows before them, and the tile has no ⓘ or Filtered pill: browser-checked "Issues 2 · 4 of 5 rows".
- M04-024 — "Persistent overload" pre-filters months with no rows, so a streak continues across an empty month although the comment and the ⓘ say a month without data breaks it.
- M04-031 — A line chart draws periods from the first to the last but stops after 600 months / 4,000 days with no note, so one far-earlier date (a typo such as 1900) makes the chart 600 empty months and drops all real data (reproduced: 2026 data gone, ⓘ still says 3 rows counted).
- M05-013 — `normalizeLockedPerson` copies only `numberKeys`, which lacks `standardDeductions` (and drops `formulaFigures`), so a locked month's Deductions figure disappears after a Git round trip (executed).
- M05-026 — Training and leave kind on My Tasks / Time Writing use hard-coded words (`isTrainingWork`, no "holiday") instead of the Admin Bucket rules that capacity uses.
- M05-032 — A leave row with an existing leave story gets the Epic setup's default Original Estimate when no hours are typed (the absence Epic inherits "All Epics", CON-97), so ticking "PTO" books planned leave and lowers capacity.
- M05-038 — Available hours are computed twice and the copies disagree: Team Capacity deducts only PTO, public holidays and standard deductions, so Sick / Unplanned / Other absence do not reduce capacity (executed: a month of sick leave shows 176 h available and …
- M06-021 — Fit to window does not fill a 1280×720 projector: the slide is sized from `100vh - 320px`, giving 711×400 px with ~470 px empty and slide text at 6.7–8.9 px (browser-measured).
- M06-022 — Any IOCC document title containing "note" or "notes" counts as Release Notes and makes the release Completed (executed: "Technical Note for IOCC Foo 2.1" → release-notes).
- M06-031 — A Feature counts as moved out of (and carried forward from) a PI when any update ever had that PI in its Iteration Path, with no check of when or for how long (executed: an update dated 2025-01-01 → "Moved to PI 27.1" for PI 26.4).
- M06-043 — An unterminated quote makes the rest of the file one cell.
- M06-044 — The header is "the first row as wide as most rows", so when most data rows have another width (unquoted commas in Name) a data row becomes the header, the real header is dropped silently and cells shift (executed).
- M06-045 — The month of every Windchill release comes from the first column in file order whose name contains "modified", "released" or "date", so a "Created Date" left of "Last Modified" wins (run: months 2025-05 instead of 2026-10), with no warning and no way to choose.
- M06-046 — Slashed dates are decided per cell: first part above 12 is the day, else month/day/year, so in a D/M/Y export every date on days 1–12 lands in the wrong month (executed: 12/04/2026 → 2026-12) while dotted dates are day-first.
- M07-008 — A character reference to a character XML 1.0 forbids (`&#1;`, `&#xFFFF;`) in the template's own text passes the upload check and is copied into every .pptx, which PowerPoint reports as damaged (probe: `problems = []`, both references in the built deck).
- M07-010 — The `full` bulk pop-up breaks the approved §4 rule on unsaved changes: Close, × and Escape discard every typed row at once (browser-checked).
- M07-011 — One Escape (e.g. to dismiss spell-check or the ⓘ), × or Cancel closes the review form and discards a long half-written review without asking (browser-checked).
- M07-013 — Native .pptx tables carry a cell's full text while the slide split is measured on the HTML deck that clamps it (`lines: 3`) and row height is fixed per font, so PowerPoint grows rows and long tables run over the footer and off the slide (rendered in …

## 8. Validation package and documentation

**Tests of dead code cited as evidence.** The traceability matrix shows these requirements as covered, but the code that actually ships is untested.
- **ACT-18:**
  - `tests/close-feature.test.mjs` tests `featureClosePlan` and `closeFeatureItems`, which production never calls.
  - TEST-PLAN.md:2222 and SOFTWARE-COMPONENTS.md:295 cite these tests.
  - The code that ships, `closeList.ts`, is defective (M04-005, M04-006) and untested (M04-015, M04-060).
- **KB-01 / CON-69 / TC-CON-37:** these test `windchillCsv`, which nothing in production calls (M06-144).
- **CON-32:** the Windchill search path cannot be reached, because nothing writes its settings (M06-138).
- **`setupsMissingDoD` (S16):** reported by the main session; it has no separate row.

**Tests that only search the source text.** They pass whatever the code does, and break when it is reformatted:
- App routing: about 47 regexes (M01-012).
- `useGitStorage.ts`: 11 regexes (M02-033).
- CON-133 and CON-135 (M02-186); GIT-47 (M02-187); page-level evidence (M05-189); CR-P1-01 (M05-190).
- TC-CON-111, TC-PIR-213, TC-PIR-214 and TC-PIR-225 (M06-147).
- The scheduler's "runs once" check (M08-103).
- The CI-15 desktop smoke verdict (M08-041).
- The CSP test (M01-182).
- Nine stylesheet tests, of which only two do contrast arithmetic (M08-078).
- The skills check, which cannot catch a skill that says a building block does not exist (M08-107, M02-195).

**Tests whose name or claim contradicts what they check:**
- A test named "…no address…" publishes an e-mail address (M08-001).
- A test named "no substring match" checks the opposite direction (M05-025).
- A test named "writes to Git storage and Azure DevOps are refused" checks only Git (M09-002).
- TC-PIR-200 claims the meeting guard fails closed before the roles load. It is not tested (M08-013).
- TC-PIR-42 claims to check "the counts of the Summary", but never looks at the slide (M06-024).
- TC-PIR-192's test does not exercise the check it is named after (M06-049).
- TC-QV-54 passes with the feature removed (M05-188).
- DSK-03 says "verified by test", but its test case is inspection only (M08-008).
- TC-DSK-02 lists PAT redaction as covered, but it has no test (M08-005).
- The "fixed release address" test cannot fail (M08-020).
- KB-04 and SM-26 claim a "unit test in TC-QEM-01". That case is retired and its file does not exist (M03-018).

**The traceability check reads only the documents.**
- `scripts/traceability.mjs --check` confirms that a test case cites a requirement. It never checks that the cited test file exists, or that the quoted test name appears in it. Of 959 citations, 14 point to missing files (M08-045).
- Its own gap detection has no fixture test: a version that always reports no gaps still passes (M08-021).
- The "every source file is listed" test checks only 5 hard-coded paths.
- CR-PB-13 (MON-14 traced only to a retired test case) is still open, and the check does not catch it (M01-033, M02-044).
- **Cheap fix:**
  - In `--check`, open each cited unit and E2E test file. Fail when the file is missing, and fail when the quoted test name is not in it.
  - Give the gap detection a fixture test for each rule.
  - This catches ACT-18-type drift only in part, because a test of dead code still names a test that exists. A further cheap check: each cited test must import at least one module that production also imports.

**Documents that claim controls which do not exist:**
- **R-06** rates the update channel Medium and names "the read-only CI token" as its control. The publish jobs hold write tokens (M08-006).
- **The SWBOM text, CI-08, DEVELOPMENT-PROCESS.md:22 and KB-16** claim a daily package update and vulnerability check. No such job exists; Dependabot covers GitHub Actions only (M08-022).
- **LIM-27 and SM-107** say that "others cannot edit that row" while it is locked. Nothing below the UI enforces this (M03-016).
- **LIM-07, KB-49 and the Access panel text** say only people with repository write access can change roles. Editing the cached policy in localStorage grants any role (M02-029).
- **R-08** says the app has no CSP. A meta-tag CSP exists, but the "Electron header policy" it mentions does not. The entry is out of date.

**Documents that disagree with the code:**
- UI-STANDARDS §3 and the `ui-forms` skill say no shared searchable select exists, but `SearchSelect` does (M02-195).
- UI-STANDARDS §9 describes a 6-column chart grid, while `src/chartSize.ts:18` uses 12. Recorded by the main session; it has no separate row.
- `docs/azure-devops-connection.md` promises an "Include all accessible project Epics" option that does not exist (M01-031), and a Time Writing default iteration that the code does not use (M01-032).
- README §NPRA and two comments in `capacity.ts` contradict the code and requirements CAP-13 / CAP-38 (M05-043).
- KB-70 and LIM-415 describe closed-date behaviour that the code does not have (M04-040).
- README:206 and PIR-58 say only changed meeting settings are stored (M06-156).
- The comment at `capacity.ts:160` about locked deductions is wrong (M05-013).
- The retry comment in `timeWritingTitleScan` is wrong (M05-318).
- `publishData.ts:12` says "no address" (M08-001).
- `SectionTabs` sets an `active` class that no CSS rule styles (M08-060).
- The Look & feel text describes OI-16 as if it were built.
- LIM-60 says "with names" is never pre-ticked; it is pre-selected after one use (M08-055).

## 9. Known issues and backlog re-checked

Every entry the stages re-checked. **Bold** marks entries recorded as Fixed that are not fixed, or only partly.

| Entry | Verdict | Refs / IDs |
|---|---|---|
| **KB-83** | **Not fixed.** `WorkloadCharts.tsx:132` still cuts labels at 17 characters; only the On-Demand charts were fixed. | M03-076, M03-032 (Appendix A item 8) |
| **KB-198** | **Not fixed.** Bypassed by a character reference and by a `>` inside quotes. Executed in Chromium and on a real meeting file. | M06-014, M07-001 (Appendix A item 5, 7) |
| **CR-PB-08** | **Marked Fixed, still open.** The two definitions of the closed month still differ. | M04-011, M04-040 |
| **KB-70** | **Out of date.** Described as fixed; the code still differs. | M04-040 |
| **KB-01** | **Out of date.** The fix and its test sit on the dead `windchillCsv`. The header at `CpReportView.tsx:40` is written without `csvCell`. | M06-144, M03-081 |
| **KB-190** | **Partly fixed.** Holds for 4 meeting and template writers, not for `writePiForm` or `writeMonthlyPack`. The fail-closed default is untested, TC-PIR-200 is untrue, and a cached policy keeps old rights in force. | M07-023, M07-024, M08-013, M08-018 |
| **KB-160** | **Partly open.** The shared consumers are fixed. The IOCC and Content tiles on BoardPage still count with the viewer's own patterns. | M05-143, M06-023 (Appendix A item 1) |
| **KB-191** | **Partly fixed.** Fixed for the PI deck, not for the Monthly pack. | M07-021 |
| **KB-196** | **Partly fixed.** Fixed for the PI deck. The Monthly pack still keeps comments, authors and notes. | M07-088 |
| **KB-232** | **Partly fixed.** Fixed for the PI deck. The Monthly pack's template reader is not normalised. | M07-089 |
| **KB-33** | **Partly fixed.** Fixed on the read path; saving still drops rows. | DEV-S13-05 |
| **KB-04 / SM-26** | **Partly fixed.** The .xlsx limits exist, but CSV has no cap, and the "verified" claim cites a retired case and a missing file. | M03-018, CR-S12-10 |
| KB-07 | Out of date. It describes redaction wrongly (the header sends the untrimmed PAT). No test. | M01-210, M01-062 |
| KB-53 | Still open, in at least four places: `AzureConnections.tsx:394`, `AssigneeConfirm.tsx:22`, `AccessPanel.tsx:60`, and `useGitStorage.ts:401` (cited in the entry as `:160`); also the My dashboard empty state. | M02-161 and rows in stages 01, 02 and 04 |
| KB-225, KB-245 | Partly fixed. | UX-S01-16, UX-S02-02, UX-S02-06 |
| KB-90 | Not re-checked; the same kind of defect appears in `WorkEmailPanel`. | DEV-S03-15 |
| KB-120 / KB-166 (CON-133) | Partly fixed. The check is missing in `resetViews`, `writeViews`, `writeViewsDefaults`, `writeEpicSetup` and `writeRoleStarters`. | M02-005, M02-036 |
| KB-82 | Partly fixed; the 20-version cap can bring the symptom back. | DEF-S04-10, DEV-S04-18 |
| KB-63 | Partly fixed. The 5-minute background check loads newer data without asking. | DEV-S04-10 |
| KB-235 / KB-237 / KB-238 | Partly fixed or still open. Two spellings of one person are still counted twice; Admin → People and Get started look profiles up by exact name. | M05-016, M02-023 |
| KB-09 | The same kind of defect recurs (MonthOverview, SharedTimePanel, Admin). | PEER-S14-04, CR-S05-07 |
| KB-27 | Partly fixed; some views are still recomputed on every render. | CR-S11-07, CR-S14-04 |
| KB-03 | Fixed, but proven only by tests that measure wall-clock time. | M03-141 |
| KB-92 | Still open, in more caches (Tool Validations, custom streams). | DEV-S13-06, DEF-S17-09 |
| KB-94 | Fixed; no test. | TST-S13-17 |
| KB-42 | Still open. | M05-026 |
| KB-48 | Not applicable (retired); a stale comment and a dead field remain. | DEF-S14-11 |
| KB-52 / KB-56 | Partly fixed. The pop-up text still promises built-in sets. | DEF-S16-14 |
| KB-28 | Partly fixed. The empty-table text still says "latest". | M06-202 |
| KB-230 | Still open, with more instances. | M06-085 |
| KB-253 | Still open. | TST-S16-10 |
| KB-194, KB-13, KB-220, KB-71, KB-65, KB-209 | Fixed. KB-209's `--pr-check` command itself is untested. | Stages 03, 07, 08 |
| KB-195, KB-233 | Fixed for the reported case; a sibling path is not. | DEV-S19-16, DEV-S19-18 |
| KB-140, KB-155 | Fixed; their failure paths are untested. | TST-S20A-10, TST-S20B-04 |
| KB-234 | Fixed, but its E2E check stops working from December 2026. | M03-144 |
| KB-252 | Fixed for the reported case; a remaining case exists. | PEER-S12-16 |
| KB-59 | Out of date, in the good direction: CI-15 now starts the packaged app. | M08-111 |
| KB-16 | Out of date: no daily check exists. | M08-022 |
| KB-76 | Fixed, with no regression test; the same kind of defect is at `App.css:17`. | M08-047, M08-068 |
| KB-88 | Fixed there; the same defect exists in the top-bar pop-ups. | DEV-S22-02 |
| KB-93 | Its comment is out of date (24px vs 32px). | CR-S22-09 |
| KB-250, KB-05, KB-140 (as a pattern) | Not applicable; the same kind of defect appears elsewhere. | M07-019, M06-143 |
| CR-P1-03 / CR-PB-02 | Still open, and a test locks the defect in. | M01-005, M02-001, M02-042 |
| CR-PB-01 / CR-P1-02 | Still open, on 5 paths. | T3 rows |
| CR-P1-05 / CR-PB-04 | Still open (the Git path). | M01-007 |
| CR-P1-04 / CR-PB-03 | **The stages disagree.** Stage 01: fixed, resting on one check. Stage 02: partly fixed — other views still upload, cloud views are guarded only where they are called, and there is no test. Stage 02's evidence is fuller. | CR-S03-10; DEV-S04-14, CR-S04-14 |
| CR-P1-07 / CR-PB-05 | Still open. | M04-005, M04-006 |
| CR-P1-08 / CR-PB-06 | Still open, and wider than recorded: macOS runs no tests, and the web app deploys without E2E. | M01-008, M08-002, M08-003 |
| CR-PB-07 | Partly fixed; the client's own clock is still the time source. | DEF-S05-15 |
| CR-PB-09 | Partly fixed; still open for local data and several caches. | M01-030, M03-135 |
| CR-PB-10 | Partly fixed; a failed sync is not retried in the same session. | M05-172, M05-318 |
| CR-PB-11 | Still open, on 5 paths. | M01-020, M04-021, M06-016, M06-017 |
| CR-PB-12 | Still open. | M01-019 |
| CR-PB-13 | Still open; `--check` does not catch it. | M01-033, M02-044 |
| CR-P1-01 | Fixed on Time Writing (evidence is regex only); still open on the DP "Select". | TST-S14A-20 |
| CR-P1-06 | Does not apply to the Git implementation. | Review log (S04) |
| CR-S09-04 | Still open. | M08-151 |
| R-06 | Still open; the control it names is wrong. | M08-006 |
| R-08 | Out of date. | CR-S23-14 |
| R-16 / LIM-07 | Still accepted. LIM-07 does not name localStorage as the place where roles can be tampered with. | M02-029, M03-134 |
| OI-05 | Still open. | DEF-S14-09 |
| OI-09, OI-11 | Partly fixed: they ask first, but through `window.confirm`, which §4 does not allow here. | M01-100 |
| OI-10 | Partly fixed; the sample flag lapses. | M01-006 |
| OI-16 | Still open (deferred); the UI text describes it as built. | DEF-S01-02 |
| OI-17(b), OI-17(c) | Still open. | M06-008, M06-091 |
| OI-21 | Still open. | UX-S17-05 |
| OI-22 | Partly out of date. `SearchSelect` exists. Items (a), (c), (j) and (l) are open; (g) and (h) cite code that cannot be reached; more pickers are not listed. | M02-195, M06-149 |
| LIM-27, LIM-415, LIM-140, LIM-08, LIM-60 | Out of date. | M03-016, M04-040, M06-019, stage 07, M08-055 |
| LIM-24, LIM-425, LIM-88, LIM-81, LIM-141, LIM-235, LIM-291, LIM-330, LIM-340, LIM-342, LIM-394, LIM-435, LIM-439, LIM-05, LIM-94 | Still open or accepted, and accurate. LIM-342 has no §12 exception recorded. LIM-330 waits for decision D6. | Stage sections |
| LIM-437, LIM-351 | Cover the issue only in part. | CR-S16-09, CR-S18-07 |
| LIM-14 | **The stages disagree.** Stage 01: not applicable to the heading and filter row. Stage 04: still open. | UX-S02-25, UX-S11-17 |
| LIM-36 / LIM-41, LIM-43 | The tests that cite them do not verify them. LIM-43 does not cover the rows and columns cut from PDF tables. | M03-140, M08-012 |
| KB-91, LIM-62, LIM-102/103/104, KB-80, KB-180 | Still match the code (early slices). | Review log (S01–S09) |
| SE-82; UX-13 / SE-43; UX-27; SE-75 | Still open. | M03-113, stage 04 |

**The partial-fix pattern (T20).**
- Eight entries were fixed in one copy of duplicated logic while another copy keeps the defect.
- Two more (KB-83, KB-198) are simply not fixed.
- One (CR-PB-08) is marked Fixed although the difference it names is unchanged.

The README rule to re-check every entry rather than assume it fixed proved its worth here. Re-open these entries in `KNOWN-ISSUES.md` and `CODE-REVIEW-BACKLOG.md`.

## 10. Decisions needed from the product owner

1. **The "Done" rule.** Under PIR-197, a Feature in state Done shows an empty Expected status. Under PIR-51, and in the dividers, it counts as Closed. The Monthly pack uses a third set of states. A test pins the current behaviour (M07-012, M06-119).
2. **Decision D6: template hyperlinks and external links.** Should the Monthly pack strip external links and refuse `file:`, `javascript:` and `ppaction://program` links, as the PI deck does (M07-021, M07-060, LIM-330)?
3. **Pre-filling another person's review in bulk Update.** PIR-83 / PIR-132 ask for it; UI-STANDARDS §12 forbids a pre-fill that gets saved as is (M07-003).
4. **"Fix Time Writing titles" pre-ticked on other people's items.** CON-144 asks for it; §12 records no exception (M05-021).
5. **The 4 h default on a month whose planning is locked, in Content bulk.** BKL-22 / BKL-56 allow it; the retired MON-09 forbade it (M04-082).
6. **The bulk Epic without a Feature setup** (CON-97 vs DPF-09, M06-100), and the default of the Time Writing tick box (BKL-48 vs DPF-16 / §12, M06-068).
7. **Row locks.**
   - Should they be advisory or enforced (M03-016)?
   - Should an unreadable lock block the row (M03-014)?
8. **Removing a later-month Task:** should it need the `work.hours` right (BKL-43, M04-019)?
9. **Defaults for access and tokens.**
   - Should e-mails not listed in `access.json` default to Team Member, with six write actions (M02-008)?
   - Should "Remember token" start ticked (M02-013)?
10. **Formulas and CSV.**
    - Should `IF` with a blank test give blank, as the module's own rule says, or "false" (M03-011)?
    - Should export → re-upload keep text that looks like a formula exactly as typed (M03-080)?
11. **The KPI tracker.**
    - Should an over-long link be cut or refused (M04-261)?
    - The page has been hidden since v7.11.0 but is still maintained. Keep it or retire it (M04-312)?
12. **When the old-format PI review search ends** (LIM-235, M07-069).
13. **Windchill dates.** Do the team's exports use D/M/Y or M/D/Y (M06-046)? Which column holds the release date (M06-045)?
14. **The update address the organisation's copy must use** (M08-007, LIM-439).

## 11. Recommendations

**Fix today (cheap, high value)**

1. Add the fail-closed test for `meetingWrites.ts` (step 0 of T1, M08-013), and correct TC-PIR-200's claim.
2. Keep every failed save in the queue (M02-003). This is one condition at `src/gitSaveQueue.ts:235`.
3. Put `EditLockRules` into `updateAzureTimeWritingEffort`, `ensureMonthTask` and `addMonthTasks`, re-using `editWorkItem`'s check (T3). Refuse a blank in a locked field (M05-004).
4. Derive the rights of `edit-work-item` from the fields it changes, and correct `tests/access.test.mjs:204` (M01-005).
5. Route these writers through `meetingWriteRefusal`, adding a kind for each: `writePiForm`, `writeMonthlyPack`, `pushWindchill`, `resetViews` / `writeViews`, `writeEpicSetup` and `writeRoleStarters` (T1, short term).
6. Fix `closeTree` and the dropped ticked rows (M04-005, M04-006). Re-trace TC-ACT-14 to tests of `closeList`, and delete the dead functions (M04-015).
7. In bulk upload, match the id column first and carry column ids through the plan (M04-001, M04-002). Re-check the caps when saving (M04-003).
8. Security:
   - Stop publishing other people's e-mail addresses (M08-001).
   - Allow NTLM only for listed hosts, in the main process (M08-009).
   - Decode character references in `isMeetingHtml`, and reopen KB-198 (M06-014).
9. Make `traceability --check` verify that each cited test file exists and that each quoted test name appears in it (§8).
10. Documents:
    - Correct R-06, KB-16 and the SWBOM "daily check", LIM-27 / SM-107, KB-04 / SM-26, and LIM-07.
    - Reopen KB-83, KB-198, CR-PB-08 and the partly fixed entries of §9.
11. Fix the focus-ring colour and the hard-coded `background:white` at `App.css:17` (M08-065, M08-047). Each is a one-line CSS fix with app-wide effect.

**Short term**

- **View as:** refuse shared `store.update` during View as, or restore the data at Exit (M09-001), and block the editors while View as is on.
- **Azure writes:** add a revision check or a fresh read to every write based on a cached read (T4).
- **Git merges:**
  - Never fall back to the local copy when the file in Git cannot be merged (M02-002).
  - Use ids that cannot collide (M03-002, M07-006).
- **Sample data:** derive "sample loaded" from the data, and keep sample records out of shared data (T5).
- **Access policy:** fail closed until `access.json` has been read in this session, and key the cache by scope (T6).
- **CI:** make the web deploy and the `desktop-latest` publishers wait for the E2E tests (M08-002, M08-003).
- **Desktop tests:**
  - Test the on-prem refusal for all 7 write operations, and test PAT redaction (M08-004, M08-005).
  - Assert the literal update address (M08-020).
- **E2E:** give `fakeGitHub` a read-only mode, and add read-only and View-as E2E tests for every shared writer (T7).
- **Output:**
  - Carry a "not loaded" state with every figure (T17).
  - Say "n of m" wherever output is cut (T21).

**Structural**

- **Git write guard:** a registry of guards, with a required `kind` on the low-level Git write helpers, so that an unguarded write is a type error (T1). Then split `useGitStorage.ts` along it (T9).
- **Shared concepts:** one function per shared concept — closed month, capacity, parent walk, PI number, closed states, time zone. Each gets a test that compares the pages (T14), and uses stable ids instead of display names (T15).
- **Bulk writes:** one bulk-write core, with one `BulkResult` and one formatter (T12).
- **Updates and PATs:**
  - Sign the update manifest with an offline key, or verify the installer's code signature before running it.
  - Set the update address at build time (M08-006, M08-007).
  - Move PATs into the main process, encrypted with `safeStorage` and keyed by server (M08-028).
- **Tests and styles:**
  - Write behavioural tests for the page and hook layer instead of regexes over source.
  - Add a CSS linter and contrast tests on the built CSS (T7, T22).
- **Known issues:** when fixing a KB entry, search for every copy of the logic, and record each copy in the entry (T20).

## 12. Corrections made during the review

The review corrected several of its own earlier statements. Each one is listed here, with what changed and why.

1. **"View as is not read-only on Dashboard pages"** (S10, DEV-S10-01; reported to the user as Critical #12) **was wrong about the commit.**
   - The main session executed `writeTextFile` with the View-as guard on: it threw and sent 0 PUT requests. The dashboard save goes through it.
   - The final merge traced every View-as row (see the **Was** column). M04-008 went from Critical to Medium, and M04-009 from Critical to High.
   - The same tracing found that local changes made during View as are committed after Exit (M09-001). So part of the original concern was real, in a different form.
2. **"The HTML deck and the .pptx disagree on Done"** (PEER-S18-01, relayed to the user) **was wrong.**
   - DEV-S19-01 ran both: they agree with each other.
   - The inconsistency is inside each deck. It follows PIR-197 and a test pins it, so it is a product decision (Appendix A item 2; M07-012, M06-119).
3. **"The close-transition rule is defined once, in `myWork.closeStates`"** (PEER-S12) **was wrong.** `nextStateFor` and `monthTaskStates.ts:125` keep their own copies, which disagree (Appendix A item 3, DEV-S15-08).
4. **The `work.state` / `work.move` bypass stands**, despite S15's "not in this slice".
   - It lies in the central guard's mapping, not in a missing guard (Appendix A item 4).
   - The main session's S16 prompt wrongly said CR-P1-03 names `writeEpicSetup`. The reviewer caught this and checked that writer anyway.
5. **"The published file's CSP leaves nothing a planted redirect could load"** (from CR-S21) **gave the wrong reason.**
   - A meta refresh is a navigation, and `default-src` does not cover it.
   - The On-Demand file is safe because of its escaping, which is tested (Appendix A item 5).
6. **"`meetingWrites.ts` fails closed" is true in the code, but no test protects it**, and TC-PIR-200's claim is untrue. This is why the recommendation for the model guard starts with step 0 (Appendix A item 6).
7. **"`fakeGitHub` cannot present a read-only token" was corrected to "not done, but possible".** Two scenarios already override the route.
8. **DEF-S17 reported KB-160 as "fixed".** It is partly open (Appendix A item 1).
9. **The Critical count during the run was provisional.** It was given per writer. The final count is per row, grouped by root cause in §3 (about 40 root causes).
10. **A report count of "96" was a miscount of 95.**
11. **Severity changes.**
    - The stage merges changed 76 reviewer severities, all recorded in "Was".
    - The final merge changed 10 more (see the **Was** column):
      - two View-as rows down;
      - one View-as row up, because its unverified step is now traced;
      - M08-009 up under the security rule;
      - two accessibility rows down to the scale's level (Appendix A item 12);
      - four cross-stage duplicates raised to match their twin.
12. **Coverage.** One coverage gap (S19 TST-B, `src/ooxmlNormalize.ts`) was found and closed before the merge. Locations pointing past the end of a file were corrected in stages 05–08, not dropped.

## 13. New findings from the final merge

| Ref | Found by | Category | Severity | Was | Location | Finding | Recommendation | Confidence | Theme |
|---|---|---|---|---|---|---|---|---|---|
| M09-001 | review-lead (final merge), open question of CR-S15-04 / Appendix A item 13; instances M02-004, M04-010, M05-110, M06-060, M06-191 | Bug | Critical | — | src/App.tsx:945 (Exit View as only calls `setViewAs(null)`); src/useGitStorage.ts:149, 256-261 (`dirty`; `save` writes `planningData(store.state)`); src/components/NamingPatternsPanel.tsx:34; src/pages/AdminPage.tsx:210-215; src/pages/DashboardPage.tsx:102-130; src/components/DpBulkDatesPanel.tsx:30; tests/view-as.test.mjs:39 | **Changes made in View as are committed after Exit, under the real user's name.** View as refuses every Git and Azure write while it is on (`assertNotViewingAs`, src/gitStorage.ts:289; src/planningSplit.ts:120), but the local store is not guarded. While impersonating, several editors call `store.update`: the Admin panels (month locks, people profiles, bucket rules, thresholds), Team overview (lock figures, Standard Hours, shared groups), naming patterns, release counts and the bulk-setting panels. The *viewed* person's rights enable them. The change is kept in memory and in IndexedDB. Exit only clears `viewAs`; nothing reverts or warns. `dirty` stays true. The next Save to Git — or any panel that calls `git.save` on change, e.g. DpBulkDatesPanel.tsx:30 — commits `planningData(store.state)`, View-as changes included, signed by the real user (`setCommitSaver`, App.tsx:300). Sequence (traced, not executed): Admin → View as the role Tool Owner → Month locks → Lock now, while the banner says "read only: nothing is saved" → Exit → Save to Git → the lock is committed for everyone. With a custom role setup where the viewer lacks a right that the viewed role holds (e.g. `capacity.settings`), the viewer could not have made the change under their own rights (M02-004's sequence). The only test asserts that writes work again after Exit (tests/view-as.test.mjs:39), and TC-ACC-04 (e2e/shell.e2e.mjs:821-840) makes no change, so nothing checks what gets written. Rated like M01-007: a wrong write to shared storage that needs only an ordinary later save. | Refuse `store.update` of the shared planning data (the `planningData` keys and audits) while View as is on, as the transport does; or save a copy at the start of View as and restore it at Exit. Add `viewingAs` to the one shared "blocked" reason so the editors become read-only. Add a test: start View as, change a month lock, Exit, then assert `git.dirty` is false and the planning files are unchanged. | High | 2, 1 |
| M09-002 | review-lead (final merge) | Weak Design | Medium | — | tests/view-as.test.mjs:29-40; docs/TEST-PLAN.md:437 (TC-ACC-05) | The test named "View as is read only: writes to Git storage **and Azure DevOps** are refused while it is on (CON-92)" runs only `writeTextFile` and `assertNotViewingAs`; it makes no Azure request. So it does not prove `requestAzure`'s View-as refusal (src/azureClient.ts:242). TC-ACC-05 cites this test as CON-92's evidence, so the traceability matrix shows the Azure half as covered. This is the gap of M01-014, plus a misleading test name and citation. | Add the Azure case (one write operation of each kind with `setViewAsGuard` set, asserting `fetch` is never called), or rename the test and re-trace TC-ACC-05. | High | 2 |

## 14. Re-check of the file-size findings on later `main`

Re-checked on 2026-12-12 against `main` at `5f8802f` (v18.12.1), after about 40 pull requests merged during the review. Two of them target this theme directly: #146 split `useGitStorage.ts` into modules by concern, and #145 split `App.tsx`; #140 (Preact) shrank the main script. File and line counts were measured with `wc -l`, chunk sizes from `pnpm build:web` on `5f8802f`, and test reach by reading how each test file loads the module.

**Result for the 28 findings:** 2 partly fixed, 2 moved by the split but not re-traced, 24 still open. 11 of the files or chunks are larger than at the review — 7 of them noticeably (the rows marked "grew" or "worse"). The two splits fixed the size of the two largest files (no module from them is over 267 lines), but not the design points that came with the size: `useGitStorage` still hands one merged object to every consumer, `App()` is still one ~455-line function, and the tests still read the code as text instead of running it. Meanwhile `ToolValidations.tsx` became the largest source file (1,003 lines), `piMeeting.ts` grew by 134 lines, and the Documentation chunk grows with every pull request.

| Ref | At review (`92d34d4`) | Now (`5f8802f`) | Status |
|---|---|---|---|
| M02-153 | `useGitStorage.ts` 1,298 lines, ~19 responsibilities, one ~150-member object to every consumer | 93-line composer over 11 modules from #146 (largest `useGitViews.ts`, 267 lines); still returns one merged object in a single 2,601-character return statement (`src/useGitStorage.ts:91`) | Partly fixed — the size is fixed; the one-object-for-everyone part is open |
| M02-033 | The 1,298-line hook with the write refusals is reached by no executed test | 11 of the 12 test files that touch the new `useGit*` modules read them as text; only `tests/meeting-writes.test.mjs` imports and runs code | Still open — the gap moved into 12 files |
| M01-045 | `App()` is one ~857-line function, 36 `useState`, 27 `useEffect` | `App()` is ~455 lines (`src/App.tsx:106-561`), 20 `useState`, 14 `useEffect`; the rest moved to 14 modules from #145 (largest `usePageGitChanges.ts`, 114 lines) | Partly fixed — about half the size, still one long function |
| M01-046 | Eight module globals and refs in the shell | Moved with the #145 split; not re-traced | Not re-verified |
| M01-047 | The shell performs shared Git writes and business rules | Moved into shell hooks (`useStartupSync`, `usePageGitChanges`, `useLoadJobs`, `useRoleStarters`) by #145; whether the shell layer still owns them was not re-traced | Not re-verified |
| M01-044 | `PageSettings` imported statically and lazily, keeping it in the 899 kB shell chunk | Still both: static through `src/appPageSettings.tsx:6`, lazy at `src/appModules.ts:26`. The main chunk is now 727,007 bytes (Preact, #140) and the build still warns that a chunk is over 500 kB | Still open — the chunk is smaller |
| M01-038 | The NFR-08 size scenario measures only `index-*.js` | `e2e/main-script-size.e2e.mjs` unchanged since the review | Still open |
| M01-145 | The Documentation chunk is 5.16 MB (1.59 MB gzip) | 6,006,966 bytes (1,818,184 gzip). The 21 bundled documents grew from 5,112,329 to 5,960,582 bytes in five days; `CLAUDE.md` requires document updates with every pull request, so it grows with every merge | Still open — worse |
| M08-203 | Every published standalone file inlines the whole app stylesheet (~191 KB) | `src/standalone/viewer.tsx:4-7` still imports `index.css`, `App.css`, `fresh.css`; the built stylesheet is now 195,200 bytes | Still open |
| M07-186 | Orphan template parts stay in every PI deck | `src/piMeetingPptx.ts` changed by +4/−1 lines; no part pruning added (not re-checked in a generated deck) | Still open |
| M01-068 | `src/azureDevOps.ts` 814 lines, seven responsibilities | 813 lines, unchanged | Still open |
| M01-092 | `AzureConnections.tsx` 421 lines | 438 lines | Still open — grew |
| M01-164 | `useAzureWorkspace.ts` 546-line hook | 546 lines, unchanged | Still open |
| M02-127 | `AdminPage.tsx` one component over lines 81-501 (518-line file) | 536-line file | Still open — grew |
| M02-182 | `viewDefinitions.ts` 443 lines, seven responsibilities | 443 lines, unchanged | Still open |
| M03-105 | `PagesMenuPage.tsx` one 185-line component | File unchanged (243 lines) | Still open |
| M03-109 | `QueryTablePage.tsx` one 127-line component | File unchanged (205 lines) | Still open |
| M04-116 | `onDemand.ts` 881 lines, about eleven responsibilities | 887 lines | Still open |
| M04-142 | `DashboardPage.tsx` 756 lines, 87 lines over 300 characters | 757 lines, 87 lines over 300 characters | Still open |
| M04-168 | `OnDemandPage.tsx` 788 lines, a ~320-line component | 788 lines, unchanged | Still open |
| M05-089 | `ToolValidations.tsx` 951 lines, ~25 components | 1,003 lines after the Tool Validations merges (#143, #144, #148) — now the largest source file | Still open — grew |
| M05-142 | `BoardPage.tsx` `ReadOnlyView` 246-line function (394-line file) | 425-line file | Still open — grew |
| M05-145 | `MyActivitiesPage.tsx` 614-line component (681-line file) | 681 lines, unchanged | Still open |
| M06-175 | `FeatureEditor.tsx` 419 lines | 419 lines, unchanged | Still open |
| M06-236 | `piMeeting.ts` 768 lines, 34 lines over 250 characters | 902 lines, 36 lines over 250 characters, after the PI meeting merges | Still open — grew |
| M07-071 | `piReviewPost.ts` among the oversized modules (563 lines) | 578 lines | Still open — grew |
| M08-023 | One 541-line workflow | 547 lines | Still open |
| M01-189 | `e2e/shell.e2e.mjs` 2,118 lines | 2,130 lines | Still open |

**New since the review (M10-001, Open Item, Medium):** four modules added after `92d34d4` are over 400 lines and were never reviewed — `src/piReviewStore.ts` (724), `src/records.ts` (630), `src/pages/PiReviewTestingPage.tsx` (531) and `src/recordFields.ts` (419). Only their size was checked. Include them in the next review and split them by concern, as #145 and #146 did, before they grow. **Reviewed since:** see [2026-12-12-m10-modules-review.md](2026-12-12-m10-modules-review.md) (all six roles at `37f4e798`; 89 findings M10-002…M10-090, 2 Critical; module splits in its §5).

**Not re-measured:** the long-line findings M03-293 and M07-209.

**Recommendations, updated:** (1) Add a size gate to `pnpm test` — for example fail a source file over 600 lines or a function over 300 — so the oversized-module theme cannot grow back after the splits. (2) Load the Documentation page's documents on demand per tab, or ship them as separate files, so the chunk stops growing with every merge (M01-145). (3) Give the `useGit*` modules behavioural tests that import them, now that they are small enough to test (M02-033). (4) Measure every eagerly loaded chunk in the NFR-08 scenario, not only `index-*.js` (M01-038).

## Appendix A — Verdicts settled during the review

These verdicts were settled by the main session during the run — several by executing the code — and were given to the stage merges and the final merge as binding. Items 10–13 were instructions to the merges; §3 and the **Was** column of [the findings file](2026-12-12-independent-review-findings.md) record how they were applied.

1. **KB-160 is PARTLY OPEN.** `src/pages/BoardPage.tsx:187` sets `namingPatterns = myStreamPatterns(...)` (the viewer's OWN patterns); `:188` computes `sharedPatterns` but the IOCC tile (`ioccMonth`) and the Content / Tool Validations tile (`listMonth`) are computed with `namingPatterns`, while the Content tile's text says "the same count as Pulse Check". The shared consumers (Pulse Check, Monthly pack…) ARE fixed. Any report saying "KB-160 fixed" is right only for the consumers.
2. **The HTML deck and the .pptx do NOT disagree with each other on "Done"** (DEV-S19-01 executed it). The inconsistency is INSIDE each deck: a Feature in state `Done` gets an empty Expected status on its own slide (`src/piMeetingPptx.ts:439`) while its person's divider counts it Closed. It is pinned by `tests/pi-meeting-feature-texts.test.mjs:135` and follows requirement PIR-197, which conflicts with PIR-51 → **Open Item for the product owner**, not a coding Bug.
3. **The close-transition rule is NOT single-sourced** in `myWork.closeStates` (DEV-S15-08 refutes PEER-S12): `nextStateFor` and `src/monthTaskStates.ts:125` keep their own disagreeing copies, and `closeStates` returns "Closed" for any state incl. Closed/Removed.
4. **The `work.state` / `work.move` bypass STANDS** (CR-P1-03 / CR-PB-02): it is in the central guard's MAPPING — `writePermissions` maps `edit-work-item` to `['work.edit']` only, though that edit carries state, iterationPath and hours; executed in S05 (TST-S05-01: one request sent); `tests/access.test.mjs:204` asserts the lenient mapping. Reports saying "not in this slice" (S15) are right only for their own paths.
5. **The published standalone file's CSP does NOT block a planted `<meta http-equiv="refresh">`** — it is a top-level navigation that `default-src` does not govern (consistent with KB-198, where Chromium navigated despite the meeting file's CSP). The On-Demand published file is safe because its ESCAPING prevents planting the tag (escaping mutants killed); any report saying the CSP leaves "nothing a planted redirect could load" is wrong on the reason.
6. **`meetingWrites.ts` fails closed in the code** (CR-S21, DEF-S21) **but no test protects that property**: switching its start value to "everybody may" survives, and `useAccess` granting every meeting right passes all 1,513 unit tests; TC-PIR-200's claim is untrue (TST-S21).
7. **KB-198 is NOT fixed** (CR-S18 ran it in Chromium; TST-S19B ran it on a real meeting file).
8. **KB-83 is NOT fixed** — `src/components/WorkloadCharts.tsx:132` still cuts bar labels at 17 characters; the fix reached only the On-Demand charts.
9. **The three CLAUDE.md constraints** (CR-S23 with DEF/DEV/PEER/TST-S23): (a) PATs never in Git/backups/SharePoint — holds; "one PAT per server" is only a page convention; PATs unencrypted in renderer localStorage; PAT redaction has no test. (b) On-prem read-only — holds, enforced in the desktop MAIN process; but `edit-work-item` and `update-time-writing-effort` can be dropped from the hand-kept write list with every test green. (c) Updater — holds as written, integrity only: hash comes from the same release as the unsigned installer; the "fixed address" test is tautological.
10. **Critical counting**: under the README, a Critical is any data loss, wrong write to Azure DevOps or shared storage, or security defect. Rate each row on its own evidence; the final report groups rows that share one root cause and one fix under a theme.

11. **Security severity must be consistent across stages (for the FINAL merge).** Stage 08 raised
    M08-001 (other people's e-mails in published files) to Critical as a confidentiality defect, but
    kept at High: M08-009 (Windows single sign-on enabled via `allowNTLMCredentialsForDomains` for
    whatever host a request names — `electron/main.cjs:69,143` — where the KPI tracker's SharePoint
    link comes from shared Git data with no host restriction, so anyone with Git write access can
    direct users' Windows sign-in to their host; the OS exchange itself was not run), M08-006 (update
    channel: hash from the same mutable release as the unsigned installer; whoever can write the
    release runs code on every desktop) and M08-007 (update trust anchor hard-coded to a personal
    repository). The README counts "security" as Critical. Decide all security rows by ONE stated
    rule — e.g. "a security defect with a demonstrated code path is Critical; one that depends on an
    unproven step is High and says which step" — apply it to every stage's security rows, and record
    each decision with its reason. Do not leave a confidentiality leak above a credential leak
    without saying why.
12. **Scale limitation to state, not to override:** the README scale has no level for accessibility
    impact, so failures that make a page unusable for a group of users — the focus ring at 1.36:1 on
    every action button, the dark-mode white-on-white tables (1.20:1) that every OS-dark user gets by
    default — land at Medium ("visible, no wrong figures"). Keep them at the scale's level, but list
    them together in the report's accessibility section and say plainly that the scale understates
    them.
13. **"View as is not read-only" is REFUTED at the persistence level wherever the write reaches the
    Git or Azure transport** — EXECUTED by the main session (2026-12-12): with `setViewAsGuard('a
    person')`, `writeTextFile` (`src/gitStorage.ts:288-289`) throws "Read only while viewing as …"
    and sends 0 PUT requests; with the guard off it sends 1. The guard is switched on whenever View
    as is active (`src/useAccess.ts:57`) and is tested in `tests/view-as.test.mjs`. Other transport
    writes call it too (`gitStorage.ts:300,317,341`, `gitTrees.ts:84,113`, `planningSplit.ts:120`),
    and Azure writes do (`azureClient.ts:242`). The dashboard save path is
    `writeDashboard` (`useGitStorage.ts:931`) -> `writeQueuedText` (`gitSaveQueue.ts:159`) ->
    `writeTextFile` -> refused. So DEV-S10-01 ("`dashboards/<page>.json` is committed") is WRONG on
    the commit; what remains TRUE is that the UI does not gate the action in View as (no
    `viewingAs` in `buildReason`/`useWriteBlock`), so the person can try, local state may change, and
    the save fails with an error. -> Re-rate every "View as writes" Critical/High (S10 DEV-S10-01,
    stage 04's raised DEV-S10-13, S17 pushWindchill's View-as half (already refuted by TST-S17-09),
    S15 naming patterns, S21 scheduler) by tracing ITS write to the transport: if it reaches one of
    the guarded functions, the commit claim is refuted — re-rate the residual UI-gating defect
    (normally Medium). Keep Critical ONLY for a write path shown to bypass these functions. Not
    verified: whether local state changed during View as is later saved under the real user when
    View as ends (CR-S15 raised it) — investigate that path and report it as its own finding if real.
