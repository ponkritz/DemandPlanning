# S23 — Tester review: Electron desktop proxy, build/release scripts, CI workflows

Role: review-tester. Slice S23. Read-only on /home/user/Test (git status clean after the run). Mutation testing ran on a copy at
/tmp/claude-0/s/308997833259/scratchpad/mut-s23 (harness: /tmp/claude-0/s/308997833259/scratchpad/mutbin/run.mjs, mutants.json, extra.json).
One demonstration (`node -e`, PAT-host and missing build-info) used os.tmpdir() for an empty temp folder, outside the scratchpad and outside the repository. Nothing was written to the repository.

## 1. Coverage list

- electron/main.cjs — read in full
- electron/preload.cjs — read in full
- electron/azure-devops.cjs — read in full
- electron/desktop-update.cjs — read in full
- electron/html-publish.cjs — read in full
- electron/pdf-export.cjs — read in full
- electron/sharepoint-file.cjs — read in full
- electron/windchill.cjs — read in full
- scripts/desktop-check.mjs — read in full
- scripts/desktop-manifest.cjs — read in full
- scripts/release-changes.mjs — read in full
- scripts/release-entry.mjs — read in full
- scripts/swbom.mjs — read in full
- scripts/traceability.mjs — read in full
- scripts/user-guide-shots.mjs — read in full (989 lines, in three parts)
- scripts/verify-version.mjs — read in full
- .github/dependabot.yml — read in full
- .github/workflows/build-and-deploy.yml — read in full
- tests/desktop-update.test.mjs — read in full
- tests/swbom.test.mjs — read in full
- tests/traceability.test.mjs — read in full
- tests/release-notes.test.mjs — read in full
- tests/release-changes.test.mjs — read in full
- tests/user-guide.test.mjs — read in full
- tests/validation-package.test.mjs — read in full
- Also read for context (not in the slice): tests/azure-devops.test.mjs:685-709, tests/work-item-edit.test.mjs:95-118, tests/leave-guard.test.mjs:250-280, src/azureClient.ts:225-270, docs/TEST-PLAN.md:1823-1850, docs/REQUIREMENTS-SPECIFICATION.md DSK-02…DSK-11 rows.

### Which electron/*.cjs file each test imports

| File | Imported (executed) by | Text-only reads |
|---|---|---|
| electron/main.cjs | **no test** | leave-guard.test.mjs (regex on will-prevent-unload), traceability.test.mjs (path listed) |
| electron/preload.cjs | **no test** (cannot load without Electron) | release-notes.test.mjs:83 (bridge names), leave-guard.test.mjs |
| electron/azure-devops.cjs | azure-devops, connections, work-item-edit, pi-review-edit, my-work, feature-months, azure-query-sources, closed-history, resources | — |
| electron/desktop-update.cjs | desktop-update.test.mjs | — |
| electron/html-publish.cjs | standalone-html.test.mjs | — |
| electron/pdf-export.cjs | pdf-export.test.mjs | — |
| electron/sharepoint-file.cjs | kpi-tracker.test.mjs | — |
| electron/windchill.cjs | windchill.test.mjs, windchill-views.test.mjs | — |

The whole IPC surface (14 `ipcMain.handle` channels, window hardening, navigation guards, sign-in windows) is untested; only the pure helpers are. No E2E and no unit test drives `window.azureDevOps`, `window.desktopUpdate` or `window.desktopFiles` (only tests/connection-speed-measure.test.mjs:119 stubs `azureDevOps.request`).

### Answers to the lead's priority questions

- **On-prem write refused by the main process?** Partly proven. `requestAzureDevOps` is tested refusing on-prem `update-work-item`, `create-feature` (azure-devops.test.mjs:706-708) and `add-comment` / `update-comment` (pi-review-edit tests). For `edit-work-item` and `update-time-writing-effort` only the helper `assertWritableBase` is tested; mutants A08 and A28 (the operation dropped from the `writing` list in requestAzureDevOps) **survive**. The IPC handler itself (main.cjs:54-61) is untested.
- **PAT never sent to another host?** No test. The main process sends the PAT the renderer passes to whatever https host the renderer names (shown by running it, TST-S23-10). Redirects are refused (A10 killed), but PAT redaction from error messages is untested (A11/A12 survive).
- **Updater: hash mismatch / wrong host / downgrade?** Hash mismatch proven (U01 killed). Wrong host **not proven**: the test compares URLs with the module's own `releaseBase`, so moving the address survives (U05). Downgrade **not proven** (U03, U04 survive). Size checks not proven (U02, U08).
- **Release scripts' failure paths?** A malformed `bump:` is proven (R01 killed). A missing change note (R02), a changed package.json version (R03), invalid notes in `--pr-check` (R04), date and base-SHA validation (R05, R06) and release-entry's missing-entry exit (R07) are **not proven**: only the pure helpers are tested, never the CLI modes.

### Mutation results (101 mutants applied, 61 survived, 40 killed)

Test set: the 23 test files that import the slice (desktop-update, azure-devops, connections, work-item-edit, pi-review-edit, my-work, feature-months, kpi-tracker, windchill, windchill-views, pdf-export, standalone-html, release-changes, release-notes, swbom, traceability, user-guide, validation-package, leave-guard, azure-query-sources, closed-history, resources, app-update). Baseline 254/254 pass.

| ID | Mutation | Result |
|---|---|---|
| A01 | assertWritableBase never throws | killed |
| A02 | requestAzureDevOps skips assertWritableBase | killed |
| A03–A07 | one op removed from writeOperations (edit / TW effort / create-child / add-comment / update-comment) | killed |
| **A08** | edit-work-item not counted as writing in requestAzureDevOps (azure-devops.cjs:226) | **survived** |
| **A09** | host check by substring (`includes('dev.azure.com')`) | **survived** |
| A10 | redirects followed | killed |
| **A11 / A12** | PAT not redacted (write 400/422; read 400) | **survived** |
| A13 | http base URL accepted | killed |
| **A14** | user:password in base URL accepted | **survived** |
| A15 | WIQL ASOF accepted | killed |
| **A16** | WIQL 100,000-char cap removed | **survived** |
| A17–A21 | edit allow-list, review-HTML allow-list, unknown op, saved-query GUID, 200-id cap | killed |
| **A22–A27** | 4096 cap on connection fields; 409/412 conflict message; write network failure message; non-JSON sign-in page; state charset; effort upper bound | **survived** |
| **A28** | update-time-writing-effort not counted as writing in requestAzureDevOps | **survived** |
| A29–A31 | update-comment / add-comment not writing; 429 message | killed |
| **A32** | detected api-version never remembered (DSK-05) | **survived** |
| U01 | SHA-256 comparison removed | killed |
| **U02** | streaming size cap removed | **survived** |
| **U03** | downgrade allowed (`<=` → `===`) | **survived** |
| **U04** | check offers an older build (`>` → `!==`) | **survived** |
| **U05** | releaseBase moved to `https://evil.example/...` | **survived** |
| **U06 / U07 / U08 / U11** | formatVersion / revision / size / per-file revision checks removed | **survived** |
| U09 | failed file kept on disk | killed |
| **U10** | installer download non-OK accepted | **survived** |
| **U12** | missing build-info → huge build number | **survived** |
| **M01–M08** | trustedSender always true; azure-devops:request sender check removed; navigation guard off; sandbox false; install guard removed; zoom unclamped; Windchill sign-in allows http; openExternal for any scheme | **all survived** |
| **P01** | preload exposes a generic `ipcRenderer.invoke` | **survived** |
| H01, H03, H05 | page id; doctype; .html suffix | killed |
| **H02 / H04** | stored-target filter removed; 50 MB cap removed | **survived** |
| E01, E02 | PDF name with path; footer not escaped | killed |
| S01–S06 | SharePoint https, dot segments, foreign host, zip magic, length cap, quote doubling | killed |
| W01, W03, W06, W08 | nextLink origin+path; https host; final host; html type | killed |
| **W02 / W04 / W05 / W07** | nextLink path prefix only; servicePath `..`; query path `..`; 20,000-row cap | **survived** |
| R01 | bump not checked | killed |
| **R02–R07** | --pr-check: no note / version changed / notes not validated / base not validated; --apply date; release-entry exit | **survived** |
| R08 | verify-version tag mismatch | killed |
| **R09** | verify-version format check removed | **survived** |
| **T01–T06** | traceability: no untested gap; no unknown-req gap; --check never fails; UAT-not-on-day; duplicates; build() always returns no gaps | **all survived** |
| **B01** | swbom --check never fails | **survived** |
| B02 | runtime closure not followed | killed |
| **G01 / G02** | user-guide-shots check never throws; forbidden pattern emptied of tokens | **survived** |
| **D01 / D02** | desktop-check ignores Node reachability / missing CSP (`&& false`) | **survived** |
| D03 | manifest top level = newest | killed |
| **D04** | desktop-manifest CLI name check removed | **survived** |
| **Y01** | publish-tagged-release: `(needs.end-to-end.result == 'success' \|\| true)` | **survived** |
| **Y02** | change-note check skipped for every PR author | **survived** |
| Y03 | release-commit persist-credentials true | killed |
| **Y04** | validate job's `pnpm test` replaced by `echo skipped` | **survived** |

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| TST-S23-01 | Bug | High | .github/workflows/build-and-deploy.yml:392-395, 435-438, 478-481, 525-528 | The rolling desktop installers and the web site are published without waiting for the end-to-end jobs. The in-app updater offers `desktop-latest` to every desktop user, so a build whose E2E failed reaches every user. No test asserts the gating. Re-checked CODE-REVIEW-BACKLOG CR-P1-08 / CR-PB-06: **still open**. The release gate also ignores `end-to-end-slow` (CI-12). | `publish-windows: … needs: validate-and-package`; `publish-macos: needs: package-macos`; `build-web-site: needs: release-commit`; `deploy-web-site: needs: build-web-site`. Only publish-tagged-release (l.191-192) checks `needs.end-to-end.result`. Sequence: merge to main → E2E fails → publish-windows still uploads Setup.exe + latest.json → the updater (desktop-update.cjs:40) reports `available`. | Add `end-to-end` and `end-to-end-slow` to `needs` and the `if` of publish-windows, publish-macos and build/deploy-web-site. Add a release-notes test that parses each publishing job's `needs` and requires both E2E jobs. | High |
| TST-S23-02 | Open Item | High | electron/main.cjs:14-61, 73-246, 249-289; docs/TEST-PLAN.md:1829-1831 | The Electron IPC surface and window hardening have no behavioural test. No test loads main.cjs. All 8 mutants survive: trustedSender always true (M01), the azure-devops:request sender check removed (M02), the navigation guard off (M03), sandbox off (M04), the install guard removed (M05), zoom unclamped (M06), http allowed in the Windchill sign-in window (M07), openExternal for any scheme (M08). DSK-03 says Ver. **T**, but its test case TC-INS-02 is inspection only. | `ipcMain.handle('azure-devops:request', …) { … if (!trusted \|\| event.senderFrame !== event.sender.mainFrame) throw …` and nothing in tests/ or e2e/ requires main.cjs. `git grep -l main.cjs tests e2e` finds only leave-guard (regex) and traceability (path). | Move the handlers into a module `registerHandlers(ipcMain, deps)` and unit-test it with fake events. Each channel must refuse a sub-frame, a `https://evil` sender and a dev origin when VITE_DEV_SERVER_URL is unset, and the main window must refuse navigation to `https://evil/`. Assert `webPreferences` (sandbox, contextIsolation, nodeIntegration). Extend scripts/desktop-check.mjs to call one channel from an iframe and expect a rejection. | High |
| TST-S23-03 | Open Item | High | electron/azure-devops.cjs:14, 225-229; tests/work-item-edit.test.mjs:97-118; tests/azure-devops.test.mjs:693-709 | The main process's refusal of on-prem writes is unproven for `edit-work-item` and `update-time-writing-effort`, the Time Writing write. The guard rests on a second, hand-kept list at l.226; the builders azureTimeWritingEffortRequest / azureWorkItemUpdateRequest / azureEditRequest / azureCommentsRequest never call assertWritableBase themselves (only azureFeatureRequest does). Dropping either operation from l.226 (A08, A28) keeps all tests green. The test "both transports: … writes go to dev.azure.com only (TC-BKL-11)" checks only the helper for the desktop transport. | `const updating = input?.operation === 'update-time-writing-effort' \|\| … 'edit-work-item' \|\| …` (l.226) duplicates `writeOperations` (l.14). work-item-edit.test.mjs:110 `assert.throws(() => assertWritableBase({ … operation: 'edit-work-item', baseUrl: 'https://tfs.corp.example/…' }))`: the helper only, never `requestAzureDevOps`. | For each of the 7 write operations: `requestAzureDevOps({ …onPrem, operation })` with a fetch stub rejects /read-only/ and the stub is called 0 times. Derive `writing` from `writeOperations` (one list), or call assertWritableBase inside every builder. | High |
| TST-S23-04 | Weak Design | High | tests/desktop-update.test.mjs:8, 14, 40, 46; electron/desktop-update.cjs:9, 20, 22, 40, 50, 52, 60 | The updater tests cannot detect a moved download address, a downgrade or a size mismatch. The "fixed release address" assertion compares URLs with the module's own `releaseBase`, so pointing it at another host passes (U05). Downgrade: only "equal build" is tested, so `<=`→`===` (U03) and `>`→`!==` (U04) survive. A larger or smaller body with a matching hash, the manifest size/format/revision checks, and a failed (non-OK) installer download are also untested (U02, U06-U08, U10, U11). Only the hash comparison is proven (U01). | `assert.ok(calls.every((url) => url.startsWith(releaseBase)))` where `releaseBase` comes from `require('../electron/desktop-update.cjs')`; `downloadUpdate(…, dist(60), …)` with manifest 60 is the only "not newer" case. | Assert the literal `https://github.com/ponkritz/Test/releases/download/desktop-latest/` in the test (DSK-07). Add cases: installed 70 / published 60 → `available:false` and download rejects; a body 1 byte longer → rejects and the file is deleted; formatVersion 2, revision 'XYZ' and size 0 → rejected; installer 404 → rejects; darwin path downloads the .dmg name. | High |
| TST-S23-05 | Open Item | High | electron/azure-devops.cjs:257, 262; docs/TEST-PLAN.md:1833-1839 | No test proves that the PAT is removed from Azure DevOps error messages. TC-DSK-02 lists "The PAT is replaced by '[redacted]'" as covered by its L1 files, but removing both `replaceAll(input.pat.trim(), '[redacted]')` calls (A11, A12) keeps every test green. These messages reach the renderer and the UI. | `String(detail.message ?? …).replaceAll(input.pat.trim(), '[redacted]').slice(0, 1200)`; no test sends a 400/422 body that contains the PAT. | Add a test: the fetch stub answers 400 `{message: 'bad token <PAT>'}` for a write and for a read; the rejection message contains `[redacted]` and not the PAT. Also cover a PAT with surrounding spaces. | High |
| TST-S23-06 | Weak Design | High | scripts/traceability.mjs:117-141, 184, 196; tests/traceability.test.mjs:54-71; CLAUDE.md "traceability.mjs --check does this and more (… components …)" | The traceability gap detection (DOC-10, "pnpm test fails on a gap") has no fixture test. The only assertion is that the live documents have no gaps, which a `build()` that always returns `gaps: []` also passes (T06). Every gap rule (T01, T02, T04, T05) and the `--check` exit (T03) survive. The test "every source file is a listed software component" checks 5 hard-coded paths, not every file, and `build()` never compares tracked files with SOFTWARE-COMPONENTS.md, contrary to CLAUDE.md. All 780 tracked source files are listed today (checked), but nothing keeps it so. | `for (const file of ['src/App.tsx', 'src/windchillReleases.ts', 'electron/main.cjs', 'scripts/traceability.mjs', 'tests/traceability.test.mjs']) assert.ok(paths.includes(file))`. | Make `build()` take the documents as parameters, then test fixtures: a requirement with no test case, a test case citing an unknown requirement, a UAT case on no day and a duplicate ID each give the named gap. Add a test comparing `git ls-files src electron scripts tests e2e` with readComponents(). | High |
| TST-S23-07 | Open Item | Medium | scripts/release-changes.mjs:67-109; tests/release-changes.test.mjs | The CI-09 pull-request gate is unproven. `--pr-check` (missing note, changed package.json version, invalid notes, base SHA) and `--apply` (date) are never run by a test; only the pure helpers are. R02-R06 survive. Re-checked KB-209: the `versionToKeep` fix is present and unit-tested (l.62-67). | `if (!added.length) problems.push(…)` (l.98) and `if (before !== undefined && before !== now)` (l.99): mutated to `if (false)`, all tests pass. | Test the CLI in a temporary git repository (git init, a base commit, a branch): no note → exit 1 with "Add a change note"; a version bump → exit 1 "Leave the version"; a note with `bump: huge` → exit 1; `--apply` writes package.json, the RELEASE-NOTES entry and removes the notes. | High |
| TST-S23-08 | Weak Design | Medium | tests/release-notes.test.mjs:44-85; tests/release-changes.test.mjs:42-60 | The workflow tests are text-shape regexes that pass on a disabled gate: the E2E condition turned into `(… == 'success' \|\| true)` (Y01), the change-note check skipped for every PR author (Y02), and `pnpm test` replaced by `echo skipped` in the validation job (Y04) all survive. | `assert.match(job, new RegExp(\`needs\\.${name}\\.result == 'success'\`))`; `assert.match(validate, new RegExp(\`- name: ${step}\n        (run\|env):\`))`, which matches the env line whatever the run line is. | Parse the YAML (e.g. a small YAML reader, or exact equality on whole `if:` / `run:` lines) and assert exact values: each step's `run` equals `pnpm test`; the release `if` contains no `\|\| true`; the dependabot bypass compares exactly `'dependabot[bot]'`. | High |
| TST-S23-09 | Weak Design | Medium | tests/release-notes.test.mjs:81-82; tests/user-guide.test.mjs:82-83; scripts/desktop-check.mjs:33-34; scripts/user-guide-shots.mjs:119, 140-141 | Two safety checks are "tested" only by looking for a substring in the script. In the CI-15 desktop smoke test (the page must not reach Node.js, a CSP must be present), D01 and D02 (`&& false`) survive. In DOC-14 (only synthetic data in published screenshots), G01 (`if (false) throw`) and G02 (token patterns `ghp_`, `github_pat_` removed) survive. | `for (const part of [… 'seen.node', '!seen.policy' …]) assert.ok(check.includes(part))`; `assert.match(script, /const forbidden = \//)`. | Export `check()` and `forbidden` from user-guide-shots.mjs and test them on fake page text with `ghp_x`, `the company` and `a@corp.com`. Move desktop-check's verdict into a pure function `problemsOf(seen, errors)` and test each branch. | High |
| TST-S23-10 | Weak Design | Medium | electron/azure-devops.cjs:3-11, 32, 53; electron/main.cjs:60, 66-71, 141-145 | The main process does not tie a PAT to its server ("one PAT per server" is enforced only in the renderer), and nothing tests it. Windows single sign-on (NTLM) is allowed for whatever Windchill or SharePoint host the renderer names. A compromised renderer can send a PAT, or the user's Windows credentials, to any https host. | Ran `requestAzureDevOps({ …, pat:'PAT-OF-CLOUD', baseUrl:'https://other-host.example/tfs/C', operation:'fields' }, stub)`: the stub received host `other-host.example` with `Authorization: Basic …`. `ses.allowNTLMCredentialsForDomains(windchillUrl(request).hostname)` is set from the request on every call. | Keep the PAT-per-server binding (or at least an allow-list of configured hosts) in the main process and test that a PAT saved for host A is refused for host B. Set the NTLM domains from saved settings, not from each request. | Medium |
| TST-S23-11 | Open Item | Medium | electron/windchill.cjs:10, 55, 61, 79 | Several Windchill limits are unproven: the next-page link must stay under the service path (W02: an origin-only check survives), the `..` checks on servicePath and the view path (W04, W05), and the 20,000-row cap (W07). | `if (url.origin !== root.origin \|\| !url.pathname.toLowerCase().startsWith(root.pathname…))`: dropping the path half keeps tests green. | Tests: a nextLink to `https://same-host/other/x` throws "outside the service"; servicePath `/Windchill/../admin` and path `v7/A/../B` are refused; 101 pages of 200 rows throws the 20,000 message. | High |
| TST-S23-12 | Open Item | Medium | electron/azure-devops.cjs:8, 17, 24, 41, 115, 134, 236-251, 265 | Several proxy answers and checks are unproven. (a) A create whose network call fails must say "Creation could not be confirmed" (A24). The wrong message ("could not be reached") invites a retry that creates a duplicate (theme 14). (b) The edit-conflict message on 409/412 (A23). (c) A sign-in page answering 200 with HTML (A25). (d) DSK-05 "remember the working version per collection" (A32). (e) A user:password in the base URL (A14), a lookalike host check (A09), and the length/charset caps (A16, A22, A26, A27). | `throw new Error(writing && !input.validateOnly ? \`${creating ? 'Creation' : 'Update'} could not be confirmed…\` : …)`: replaced by `false ?`, all tests pass. | Add one test per branch: a fetch stub throwing on create-feature (validateOnly false) → /could not be confirmed/; 412 on edit → /changed in Azure DevOps/; 200 text/html → /sign-in page/; two calls to an old server → the second sends 6.0 first; `https://u:p@dev.azure.com/o` refused. | High |
| TST-S23-13 | Open Item | Medium | electron/preload.cjs:3-34; src/components/BuildStatus.tsx; e2e/ | The web app's desktop paths are never exercised end to end. No E2E stubs `window.azureDevOps`, `window.desktopUpdate` or `window.desktopFiles`, so the update notice (DSK-10: check 5 s after start, Later), install progress and the desktop publish/PDF paths have no scenario. The preload's API surface is not pinned: exposing a generic `ipcRenderer.invoke` (P01) passes every test. | `git grep "desktopUpdate\|desktopFiles" e2e tests` finds nothing. release-notes.test.mjs:84 only checks that bridge names exist. | Add an E2E with an init script that stubs `desktopUpdate.check` → available and asserts "Update available", "Later" and progress (wait for elements, not time). Add a unit test that parses preload.cjs and asserts the exact set of exposed functions and channel names. | High |
| TST-S23-14 | Bug | Low | .github/workflows/build-and-deploy.yml:405-433, 448-476; scripts/desktop-manifest.cjs:32 | latest.json records `revision` = GITHUB_SHA (the merged commit), but the installer was built from the release commit (`needs.release-commit.outputs.sha`). The revision the updater shows is a different commit from the one built. The publish jobs also check out github.sha, not the release commit. Untested. | `revision: process.env.GITHUB_SHA` with the publish job's checkout having no `ref:`; validate-and-package checks out `needs.release-commit.outputs.sha \|\| github.sha`. | Pass the release SHA to publish-windows/macos (needs release-commit) and use it for `revision`. Add a test on the workflow and on the CLI. | Medium |
| TST-S23-15 | Open Item | Low | scripts/release-entry.mjs:21; scripts/swbom.mjs:132-135; scripts/verify-version.mjs:3; scripts/desktop-manifest.cjs:26-35 | Several CLI failure exits are untested. release-entry's missing-entry exit (R07): without it the release would be published with the notes "undefined". The `swbom --check` exit (B01; no script or workflow calls `--check`, so this is dead code). verify-version's x.y.z format check (R09). The desktop-manifest CLI (D04): with GITHUB_RUN_NUMBER unset it writes `buildNumber: null`, which every client's validateManifest rejects. | `if (!entry) { console.error(…); process.exit(1) }` removed → tests pass. `buildNumber: Number(process.env.GITHUB_RUN_NUMBER)` is never validated. | spawnSync tests for each CLI: missing version → exit 1; package version "1.2" → throws; desktop-manifest without GITHUB_RUN_NUMBER → refuses to write. Remove or wire up `swbom --check`. | High |
| TST-S23-16 | Weak Design | Low | electron/desktop-update.cjs:28-31, 40, 50 | When dist/build-info.json is missing or unreadable, the installed build counts as 0, so every published build is "newer" and the downgrade protection is off (theme 7, an unloaded default looks real). Untested (U12). | Ran checkForUpdate with an empty dist folder: `current.buildNumber: 0, available: true`. | Treat an unreadable build-info as "unknown": report it and offer no update. Test it. | High |
| TST-S23-17 | Improvement | Low | electron/html-publish.cjs:20, 42 | The filter on the remembered-targets file (absolute path, .html) and the 50 MB cap are unproven (H02, H04). | `.filter(([id, file]) => pageIdPattern.test(id) && typeof file === 'string' && path.isAbsolute(file) && /\.html?$/i.test(file))`: filter removed, tests pass. | Tests: a store holding `{ "conq": "relative.html", "x": "/a/b.exe" }` → target() null; HTML of 50 MB + 1 → "Invalid HTML file." | High |
| TST-S23-18 | Open Item | Low | docs/REQUIREMENTS-SPECIFICATION.md:1010; docs/TEST-PLAN.md:1830, 1893; scripts/swbom.mjs:92; docs/KNOWN-ISSUES.md KB-16, KB-59; electron/main.cjs:19-23, 54-61 | Documents disagree with the code. (1) DSK-04 lists the allowed operations but leaves out edit-work-item, add-comment, update-comment, saved-query and saved-queries, which the proxy accepts. (2) TC-INS-02 expects "`trustedSender` on every IPC handler", but app-update:reload and azure-devops:request use inline copies of the check (theme 5). (3) TC-DOC-03 cites a test "the committed traceability matrix is complete and current", which does not exist (the real name is "…complete, and current on main (TC-CI-07)", and "current" is checked only with CHECK_GENERATED=1). (4) swbom.mjs and KB-16 refer to a "daily package update/check", but no such workflow exists (only build-and-deploy.yml and dependabot for github-actions). (5) KB-59 says the desktop app was never opened under the CSP, but CI-15 now starts the packaged app and desktop-check fails on a missing CSP meta or page errors, so KB-59 may be stale. | Quoted rows; `git ls-files .github` → 2 files. | Update the rows; use trustedSender in all handlers; re-check KB-59 against a CI run. | Medium |
| TST-S23-19 | Improvement | Low | scripts/user-guide-shots.mjs:5-6, 140, 952-958 | The synthetic-data guard is weaker than its header says. It accepts `@company.com` addresses although the header says only example.com. A clip is checked only at the poster frame and at the end, never during the run. On a `file:` page (the published HTML in clip-publish) a failed end check is swallowed. | `!/@(example\|company)\.com$/i.test(email)`; `await check(page, name).catch((error) => { if (!page.url().startsWith('file:')) throw error })`. | Allow example.com only (or document company.com). Run check() after each clip step and on the published file. | High |
| TST-S23-20 | Weak Design | Low | electron/main.cjs:15-16, 20-21, 57, 283-287 | The packaged app honours VITE_DEV_SERVER_URL from the environment: it then loads that origin in the main window with every bridge and trusts it for IPC, including SharePoint and Windchill reads with the user's single sign-on. There is no `app.isPackaged` check, and no test. | `if (devUrl) window.loadURL(devUrl)`; `trustedSender` accepts `new URL(devUrl).origin`. | Ignore the variable when `app.isPackaged`. Test it with the handler module of TST-S23-02. | High |
| TST-S23-21 | Improvement | Low | scripts/traceability.mjs:68-85 | readUat computes `cases` twice. The first pass (l.74, idsIn filtered on 'TC-') always yields [] and is overwritten. The range pattern (l.79) accepts only "…", while idsIn accepts "…", "..." and "–", so "TC-X-01...03" on a UAT day keeps only TC-X-01. | `cases: idsIn(row[2]).filter((id) => id.startsWith('TC-'))` → always empty; `/TC-([A-Z]+)-(\d+)(?:…(\d+))?/g`. | Delete the dead pass, share the range syntax with idsIn, and add a fixture test. | High |

## 3. Counts

By severity: Critical 0 · High 6 · Medium 7 · Low 8 (total 21).
By category: Bug 2 · Open Item 9 · Weak Design 7 · Improvement 3 · Future Item 0.

Mutation: 101 applied, 61 survived, 40 killed.

### Known themes checked in this slice
- Theme 5 (copies that disagree): the writing list is kept twice (azure-devops.cjs:14 vs :226) and the sender check three times (main.cjs:14-17, 20-21, 55-58). TST-S23-03, TST-S23-18.
- Theme 7 (an unloaded default that looks real): currentBuild → 0. TST-S23-16.
- Theme 8 (fails open): the IPC sender checks fail closed in the code, but are unproven (TST-S23-02).
- Theme 14 (misleading partial-write reports): the create "could not be confirmed" message is unproven (TST-S23-12).
- Themes 1-4, 6, 9-13, 15-16: not present in this slice (no Git writers, audit entries, locks, charts or JSX here).
- Re-checked: CR-P1-08 / CR-PB-06 still open (TST-S23-01); KB-209 fixed and tested; KB-59 possibly stale (TST-S23-18); KB-16's "daily check" does not exist (TST-S23-18).

## 4. Not covered
- The Electron runtime behaviour itself (IPC, sign-in windows, printToPDF, the NSIS/DMG installers) could not be run here: no Electron display, and no desktop-check run (it needs a packaged app). Findings on main.cjs rest on reading the code and on mutants that no test can see.
- The workflow was judged by reading only. No GitHub Actions run was observed. Whether electron-builder's `nsis` target leaves `release/win-unpacked` for CI-15 was not verified.
- user-guide-shots.mjs was not run (it needs a browser session over minutes, and its output would go into docs/).
