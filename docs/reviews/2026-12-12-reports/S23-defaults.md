# S23 — Design Defaults review (review-defaults)

Slice: Electron desktop proxy, build/release scripts, CI workflows. Read-only review; nothing under /home/user/Test was changed.
All findings come from reading the code (plus `git grep` to trace callers). No browser check and no test run was needed.

## 1. Files read

- electron/main.cjs: read in full (295 lines)
- electron/preload.cjs: read in full (34)
- electron/azure-devops.cjs: read in full (269)
- electron/desktop-update.cjs: read in full (74)
- electron/html-publish.cjs: read in full (53)
- electron/pdf-export.cjs: read in full (47)
- electron/sharepoint-file.cjs: read in full (51)
- electron/windchill.cjs: read in full (85)
- scripts/desktop-check.mjs: read in full (43)
- scripts/desktop-manifest.cjs: read in full (37)
- scripts/release-changes.mjs: read in full (110)
- scripts/release-entry.mjs: read in full (23)
- scripts/swbom.mjs: read in full (142)
- scripts/traceability.mjs: read in full (202)
- scripts/user-guide-shots.mjs: read in full (989, in three parts)
- scripts/verify-version.mjs: read in full (5)
- .github/dependabot.yml: read in full (11)
- .github/workflows/build-and-deploy.yml: read in full (541)

Context I read to judge defaults (outside the slice, not reviewed line by line): package.json `build` block, vite.config.ts:10-25,
src/components/BuildStatus.tsx:30-34 and :80, src/pages/KpiTrackerPage.tsx:20-80, src/kpiTracker.ts:17-25, src/windchill.ts:36-37,
src/azureClient.ts:275-300, REQUIREMENTS-SPECIFICATION CI-01…CI-15, DSK-01…DSK-11, NFR-03, KNOWN-ISSUES KB-08, KB-59, R-08, LIM-05, LIM-439.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEF-S23-01 | Weak Design | High | .github/workflows/build-and-deploy.yml:478-541 | **The web app deploys to every user without passing the gates that block a release (theme 8).** `deploy-web-site` needs only `build-web-site`, and that job needs only `release-commit`. Neither job waits for `end-to-end`, `end-to-end-slow`, lint or the Windows validation with the desktop check. A push to main whose E2E suite fails still goes to GitHub Pages, the version that all browser users load. The workflow refuses to tag that same commit (`publish-tagged-release` requires `needs.end-to-end.result == 'success'`, :191), so the live web app can be a build that CI marked as failed. | `build-web-site: needs: release-commit` / `if: ${{ !cancelled() && needs.release-commit.result == 'success' }}` (:479-481); `deploy-web-site: needs: build-web-site` (:528); build-web-site runs only `verify-version` + `pnpm test` (:510-515). Trigger: merge a PR whose E2E fails only on the slow CPU or only on main (e.g. after the release commit). The web app is deployed and the tag is withheld. | Make `deploy-web-site` need `[build-web-site, validate-and-package, end-to-end, end-to-end-slow]` with an explicit `success` condition, the same gate as `publish-tagged-release`. Update CI-04, which describes only "run the tests, build, deploy". | High |
| DEF-S23-02 | Weak Design | High | electron/desktop-update.cjs:9; .github/workflows/build-and-deploy.yml:84-87, 392-476 | **The update trust anchor is a hard-coded personal repository, not configured per build.** Every desktop build checks and downloads from `https://github.com/ponkritz/Test/releases/download/desktop-latest/`. By CI-14 / LIM-439 the installers are built in *another* (organisation) copy, which publishes to its own `desktop-latest`. Unless someone edits this constant, apps installed from the organisation copy still trust this repository for code execution: whatever installer and `latest.json` appear there (the hash comes from the same release, see DEF-S23-08) is offered as "Update now" on organisation machines. The default trusts the wrong publisher, and nothing at build time detects the mismatch. | `const releaseBase = 'https://github.com/ponkritz/Test/releases/download/desktop-latest/'` (:9). The workflow publishes to `desktop-latest --repo "$REPO"` (:426-433), i.e. the repository that runs it. LIM-439 says the copy "must be pointed at its own desktop-latest release … a change … the copy's owner decides". | Derive the update address at build time from `GITHUB_REPOSITORY` (stamp it into build-info.json or a generated constant) and fail the packaging step when it differs from the publishing repository. At minimum, add a CI assertion in `publish-windows/macos` that `releaseBase` names `$REPO`. | High (code); organisation copy's actual setting not verified |
| DEF-S23-03 | Weak Design | High | electron/main.cjs:140-150, 155-195; electron/sharepoint-file.cjs:10-21; src/pages/KpiTrackerPage.tsx:29 | **Windows single sign-on is offered to any https host taken from shared Git data.** The KPI tracker link is pre-filled from the copy in Git (`setLink((current) => current \|\| tracker.fileUrl)`), which anyone with Git write access can change. Neither the page check (`checkTrackerUrl`) nor the desktop check (`sharePointFileUrl`) limits the host: any `https://<host>/sites/x/y.xlsx` passes. `sharePointFetch` then calls `ses.allowNTLMCredentialsForDomains(<that host>)`. One click on "Read" by a colleague sends Negotiate/NTLM to an attacker-chosen host (hash capture / relay), and "Sign in to SharePoint" opens that host's page in a window with no address bar. The safe default would be a SharePoint host allow-list. | `ses.allowNTLMCredentialsForDomains(sharePointFileUrl(request).host.split(':')[0])` (main.cjs:143); sharepoint-file.cjs:13-19 checks protocol, credentials, `/sites|teams/` and `.xlsx` only. Sequence: user with Git write saves kpi tracker JSON with `fileUrl: https://evil.example/sites/a/b.xlsx` → colleague opens KPI tracker in the desktop app (link pre-filled) → clicks Read. | Allow only `*.sharepoint.com` (plus an admin-configured on-prem host) in both `checkTrackerUrl` and `sharePointFileUrl`. Do not pre-fill the link from Git, or show its host and ask for confirmation before the first read of a new host. Apply the same rule to the Windchill host if it ever becomes shared (today it is local storage, src/windchill.ts:37). | Medium (code path certain; NTLM exchange with an internet host not executed here) |
| DEF-S23-04 | Weak Design | Medium | .github/workflows/build-and-deploy.yml:392-395, 435-438 | **The desktop update feed is published without the E2E gates (theme 8).** Where `BUILD_INSTALLERS` is `true`, `publish-windows` needs only `validate-and-package`, and `publish-macos` needs only `package-macos`. Neither waits for `end-to-end` or `end-to-end-slow`, so `desktop-latest/latest.json` (what installed apps auto-check every 4 h, DSK-10) can point to a build whose E2E failed. The versioned release of the same commit is withheld (:191). The macOS feed also has no Windows-validation, lint or unit-test gate: package-macos runs only install + `build:web` + electron-builder (:363-373). | `publish-windows: … needs: validate-and-package` (:394-395); `publish-macos: … needs: package-macos` (:437-438); `package-macos` steps :345-390 (no `pnpm test`, no lint). Inactive in this repository (variable not set, CI-14) but active in the copy that builds installers. | Add `end-to-end`, `end-to-end-slow` and (for macOS) `validate-and-package` to `needs` of both publishers. | High |
| DEF-S23-05 | Weak Design | Medium | electron/main.cjs:15-16, 20-21, 55-58, 283-288 | **The packaged app honours `VITE_DEV_SERVER_URL`.** No `app.isPackaged` check exists, so an environment variable set for the user makes the *installed* app load any origin (http allowed) as its main page. That origin also passes every IPC trust check: Windchill/SharePoint SSO sessions, HTML publish writes to remembered paths, the Azure proxy and the updater. DSK-03 documents "or the dev server origin" without limiting it to development builds. | `if (devUrl) window.loadURL(devUrl)` (:287); `trustedSender = … Boolean(devUrl && source && new URL(source).origin === new URL(devUrl).origin)` (:16). Trigger: `setx VITE_DEV_SERVER_URL http://host:5173` and start the installed app. | Read `VITE_DEV_SERVER_URL` only when `!app.isPackaged`, and accept only `http://127.0.0.1` / `localhost` origins. | High |
| DEF-S23-06 | Weak Design | Medium | electron/main.cjs:66, 92-99, 140, 160-167, 250-263 | **No session permission handler: Electron's default grants every permission request.** None of the three sessions (default, `persist:windchill`, `persist:sharepoint`) sets `setPermissionRequestHandler` / `setPermissionCheckHandler`. The sign-in windows may navigate to *any* https site (`will-navigate` only checks the `https://` prefix, :102, :170), and such a site gets camera, microphone, geolocation, notifications, clipboard and similar granted without a prompt. This is item 5 of Electron's security checklist and is left at the unsafe default. | `git grep setPermissionRequestHandler` → no hit; `window.webContents.on('will-navigate', (navigation, target) => { if (!target.startsWith('https://')) navigation.preventDefault() })` (:102). | Deny all permissions by default on all three sessions (allow none, or only `clipboard-sanitized-write` for the main window). | High |
| DEF-S23-07 | Bug | Medium | electron/main.cjs:30-52; electron/desktop-update.cjs:34, 45, 51-64; electron/windchill.cjs:19, 63; electron/sharepoint-file.cjs:33, 41-44 | **Only the Azure proxy has a timeout (45 s, NFR-03). The update check, the installer download, Windchill and SharePoint have none.** A stalled download keeps `installing = true` until the request settles, so each later "Update now" fails with "An update is already downloading." until the app restarts. A Windchill query can hang for each of its 100 pages. SharePoint reads the whole body into memory before enforcing 20 MB when `content-length` is absent (fail-open of the size cap until the body ends). | `installing = true` … `finally { installing = false }` (main.cjs:35-51) around `net.fetch` with no `signal`; desktop-update.cjs:51 `fetch(releaseBase + file.name, { cache: 'no-store' })`; sharepoint-file.cjs:41-44 `Number(... 'content-length' ?? 0)` then `await response.arrayBuffer()`. | Add `AbortSignal.timeout` (e.g. 30 s for manifests and connect, plus an idle timeout for the stream) and stream SharePoint with a running byte count, as `downloadUpdate` already does (desktop-update.cjs:58-60, theme 17). | High |
| DEF-S23-08 | Weak Design | Medium | electron/desktop-update.cjs:34-71; electron/main.cjs:42-49; .github/workflows/build-and-deploy.yml:369-373; package.json `build` | **Integrity without authenticity, and the OS checks are bypassed (Windows and macOS).** The SHA-256 is read from `latest.json` in the same release as the installer, so it only detects corruption: anyone who can write that release (any workflow token with `contents: write`, a maintainer) replaces both. The installers are unsigned (LIM-05; `CSC_IDENTITY_AUTO_DISCOVERY: 'false'`; no Windows signing config). The file is written by Node `fs` (no Mark-of-the-Web on Windows, no `com.apple.quarantine` on macOS), so SmartScreen and Gatekeeper do not check the file the updater starts. The constraint "verifies SHA-256" is met; the protection it suggests is not. | `const latest = validateManifest(await response.json())` and the installer both from `releaseBase` (:45-51); `spawn(result.path, [], { detached: true, … })` (main.cjs:44); `shell.openPath(result.path)` (:48). | Sign `latest.json` with a key held outside GitHub (e.g. minisign/Ed25519 public key compiled into the app) or sign the installers. Until then, state in SECURITY-ASSESSMENT that the hash is integrity only. | Medium (MOTW/quarantine behaviour of Node-written files not executed here) |
| DEF-S23-09 | Open Item | Medium | electron/azure-devops.cjs:14, 28-50, 225-229; docs/REQUIREMENTS-SPECIFICATION.md DSK-04 | **The documented allow-list of proxy operations differs from the code.** DSK-04 lists 4 writes (create-feature, create-child, update-time-writing-effort, update-work-item) and reads without `saved-query` / `saved-queries`. The code also allows the writes `edit-work-item`, `add-comment`, `update-comment` and both saved-query reads. This boundary decides what the desktop app may write, so the mismatch matters. | `const writeOperations = ['create-feature', 'create-child', 'update-time-writing-effort', 'update-work-item', 'edit-work-item', 'add-comment', 'update-comment']` (:14); `saved-query` / `saved-queries` (:36-39). | Update DSK-04 (and SECURITY-ASSESSMENT / DFMEA rows) to the actual list, or remove what is not intended. | High |
| DEF-S23-10 | Open Item | Medium | .github/dependabot.yml:1-11; scripts/swbom.mjs:92; REQUIREMENTS CI-08 | **Dependabot covers GitHub Actions only, while the documents claim a "daily package update".** `package-ecosystem: npm` is missing, so Dependabot opens no update PRs for npm dependencies (Electron, Vite, xlsx readers…). The repository's Dependabot security-update setting cannot be seen from here. The generated SWBOM text and CI-08 say "the daily package update regenerates it", and no such job exists in the slice's workflow. | dependabot.yml has a single `package-ecosystem: github-actions`, `interval: weekly`; swbom.mjs:92 `the daily package update regenerates it`; `ls .github/workflows` → only build-and-deploy.yml. | Add an `npm` entry (weekly, grouped, `versioning-strategy: lockfile-only` or increase) whose PRs run `pnpm swbom`, or remove the claim from swbom.mjs / CI-08. | High (repo setting "not verified") |
| DEF-S23-11 | Weak Design | Low | electron/azure-devops.cjs:14-18, 112-216, 225-229 | **The write guard is not inside each write builder, and the write list exists twice.** `assertWritableBase` uses `writeOperations` (:14); `requestAzureDevOps` classifies with its own `creating`/`updating` lists (:225-226). Only `azureFeatureRequest` calls the guard itself (:60). The exported `azureTimeWritingEffortRequest`, `azureWorkItemUpdateRequest`, `azureEditRequest` and `azureCommentsRequest` build PATCH/POST requests to on-prem hosts without it. Today the single caller is guarded (fails closed). A new write added to one list and not the other bypasses the dev.azure.com-only rule (theme 1, 5). | `if (writing) assertWritableBase(input)` (:228) with `writing` from :225-227, separate from :14. | Call `assertWritableBase` at the top of every write builder and derive `writing` from `writeOperations`. | High |
| DEF-S23-12 | Weak Design | Low | electron/main.cjs:14-17, 19-21, 54-58 | The IPC trust check is written three times (trustedSender, `app-update:reload`, `azure-devops:request`). The copies agree today. A fix to one (e.g. DEF-S23-05) must be repeated by hand (theme 5). | `const trusted = source === bundledUrl \|\| (devUrl && …)` (:57) duplicates :16 and :21. | Use `trustedSender` in all handlers. | High |
| DEF-S23-13 | Bug | Low | electron/desktop-update.cjs:28-31, 40, 50; vite.config.ts:13-14 | **A missing or corrupt `build-info.json` reads as build 0, so any published build is offered, including an older one (downgrade).** Local builds use the git commit count as build number (vite.config.ts:14), a different number space from `GITHUB_RUN_NUMBER`. Depending on the counts, a locally built app is told an older CI build is "available" or never sees a newer one. | `catch { return { buildNumber: 0, … } }` (:30); `available: Boolean(file) && file.buildNumber > current.buildNumber` (:40). | Treat an unreadable build-info as "unknown: no update offered" and keep local builds at a marker value that never compares as older. | High |
| DEF-S23-14 | Bug | Low | .github/workflows/build-and-deploy.yml:428, 471; scripts/desktop-manifest.cjs:15-23, 31 | When the download of the current `latest.json` fails (`\|\| true`), the merge starts from nothing and the new manifest drops the other platform's entry. Apps on that platform then report "No installer is published for this operating system" until its next publish. The protective "oldest top-level number" rule (comment :2-4) is also lost. | `gh release download … --pattern latest.json --dir current \|\| true` (:428); `if (existingPath … && fs.existsSync(existingPath))` else `existing = null` (manifest :31). | Fail the publish when the release exists but its latest.json cannot be read. Allow a missing file only when the release was just created. | Medium |
| DEF-S23-15 | Bug | Low | .github/workflows/build-and-deploy.yml:405-409, 432; scripts/desktop-manifest.cjs:32 | The `revision` recorded in `latest.json` is `GITHUB_SHA` (the pushed merge commit), but the installer is built from the release commit (`needs.release-commit.outputs.sha`, :99). The publishers also check out `github.sha`. The manifest names a commit that is not the one built. | `revision: process.env.GITHUB_SHA` (:32); `ref: ${{ needs.release-commit.outputs.sha \|\| github.sha }}` (:99) vs publishers without `ref`. | Pass the release-commit SHA to the publishers and use it as revision. | High |
| DEF-S23-16 | Improvement | Low | electron/azure-devops.cjs:239-240 | Certificate failures always say "Ask IT whether the company root certificate is installed in **Windows**", also on macOS and Linux, where the store is Keychain / NSS. The text gives the wrong instruction on those platforms. | ``certificate ? `The server's certificate was not accepted (…). Ask IT whether the company root certificate is installed in Windows.` `` | Name the platform's store from `process.platform`. | High |
| DEF-S23-17 | Improvement | Low | electron/main.cjs:92-103, 160-171 | The sign-in windows show no address and allow navigation to any https host. After a redirect chain the person cannot see which site asks for the password, and the window title stays "Sign in to SharePoint" / "Sign in to Windchill". | `title: 'Sign in to Windchill'`, `autoHideMenuBar: true`; will-navigate checks only `https://`. | Show the current host in the title (`page-title-updated` / `did-navigate`), or limit navigation to the configured host plus the company IdP (login.microsoftonline.com). | High |
| DEF-S23-18 | Weak Design | Low | scripts/user-guide-shots.mjs:952-958, 167-169 | The "only synthetic data may be captured" check fails open in two ways. For clips it runs only on the first frame (poster) and the last frame, not on the frames in between. Its failure is swallowed when the page is on `file:` (`.catch((error) => { if (!page.url().startsWith('file:')) throw error })`). Network is default-allow except dev.azure.com and api.github.com, so a run on a company network could load preset on-prem hosts. | :958 quoted; routes only `https://dev.azure.com/**` and `https://api.github.com/**` (:167-169). | Check after each `point()`/navigation in clips, do not swallow the error on file: pages, and route `**/*` to refuse except the app's server. | High |
| DEF-S23-19 | Improvement | Low | scripts/desktop-check.mjs:27 | The desktop check lists 6 bridges and leaves out `desktopFiles` (PDF export, HTML publish), which preload.cjs:29 exposes. A missing desktopFiles bridge passes CI-15. | `bridges: ['azureDevOps', 'windchill', 'sharePointFile', 'desktopZoom', 'appUpdates', 'desktopUpdate']` | Add `desktopFiles`, or derive the list from preload. | High |
| DEF-S23-20 | Open Item | Low | .github/dependabot.yml:1-2 | The comment says each pin moves "to the newest release of its major version", but there is no `ignore: update-types: [version-update:semver-major]`. Dependabot proposes major updates (the pins are already at checkout v7 and setup-node v7). The comment disagrees with the config. | No `ignore` / `allow` block. | Fix the comment, or add the ignore rule if majors should be reviewed separately. | Medium |
| DEF-S23-21 | Weak Design | Low | electron/main.cjs:143 vs :69 | The NTLM domain is derived two ways: SharePoint uses `host.split(':')[0]`, Windchill uses `hostname`. For an IPv6 literal host (`[::1]:443`) the SharePoint value is `[`. The two copies differ (theme 5). | `sharePointFileUrl(request).host.split(':')[0]` vs `windchillUrl(request).hostname`. | Return and use `hostname` in sharepoint-file.cjs. | High |
| DEF-S23-22 | Bug | Low | electron/windchill.cjs:78 | `rows.push(...body.value)` spreads a server-controlled array. A single page above ~130k entries throws `RangeError` (theme 15) before the 20,000-row cap at :79 is checked. | `rows.push(...body.value); if (rows.length > 20000) throw …` | Check `body.value.length` first, then `for…of` or `concat`. | Medium |
| DEF-S23-23 | Open Item | Low | docs/KNOWN-ISSUES.md KB-59, R-08; scripts/desktop-check.mjs:29-34; electron/main.cjs (whole) | Re-check of KB-59 / R-08. KB-59 ("desktop app has not been opened under the policy") is still "Open", although CI-15's `desktop-check.mjs` starts the packaged app on every run and fails without a CSP meta tag or on a page error. R-08's "Electron header policy" does not exist: main.cjs sets no `onHeadersReceived` CSP. Only the meta tag protects the page. | desktop-check.mjs:29 `policy: document.querySelector('meta[http-equiv="Content-Security-Policy"]') !== null`; no `webRequest` in main.cjs. | Close KB-59 with the CI-15 evidence (after confirming a green run). Record in R-08 that the header policy is not done, or add it. | Medium (CI run results not verified) |
| DEF-S23-24 | Improvement | Low | package.json `build` (no `electronFuses`); electron/main.cjs:257-262 | Electron fuses are left at defaults (RunAsNode, NODE_OPTIONS, `--inspect` enabled; no ASAR integrity), and DevTools stay enabled in the packaged app (`devTools` default true). Together with the unsigned build (LIM-05), the installed app can be used as a Node runtime by other local programs. | No `electronFuses` key; `webPreferences` sets only preload, contextIsolation, nodeIntegration, sandbox. | Set `electronFuses: { runAsNode: false, enableNodeOptionsEnvironmentVariable: false, enableNodeCliInspectArguments: false, enableEmbeddedAsarIntegrityValidation: true, onlyLoadAppFromAsar: true }`. | Medium |
| DEF-S23-25 | Improvement | Low | scripts/release-changes.mjs:74 | The release date defaults to the UTC date. A merge between 00:00 and 05:30 IST (the zone the sidebar uses, README:127) is dated the previous day in RELEASE-NOTES. | `const date = process.argv[3] ?? new Date().toISOString().slice(0, 10)` | Decide on one zone (IST per README) and pass it from the workflow. | High |

### Re-checked entries of KNOWN-ISSUES / CODE-REVIEW-BACKLOG

- KB-08 (actions pinned, Dependabot): confirmed. Every `uses:` is pinned to a 40-hex SHA, and Dependabot runs weekly for actions. The npm scope is missing (DEF-S23-10).
- KB-59: appears superseded by CI-15 (DEF-S23-23); not verified against a green CI run.
- R-08: the meta-tag half is present; the Electron header policy half is absent (DEF-S23-23).
- LIM-05 (unsigned installer): still true (DEF-S23-08).
- LIM-439 (feed frozen, apps say "Up to date"): still true. BuildStatus.tsx:80 says "Up to date: build N is the latest published desktop build". Accepted by the owner, so not re-reported. Its consequence for the copy is DEF-S23-02.
- CODE-REVIEW-BACKLOG.md: no entry touches electron/, scripts/ or the workflow (grep for electron/desktop/updater/workflow/dependabot: no hit).

### Theme 8 (fails open) — result per mechanism

- Update manifest: an unreadable, invalid or hash-less `latest.json` throws (`validateManifest`). The size cap and hash compare delete the file. **Fails closed.**
- Azure proxy, unknown operation: `azureReadRequest` throws "Only read operations are supported." **Fails closed.** On-prem host for a write: throws. **Fails closed** (structure weak: DEF-S23-11).
- Windchill / SharePoint final-host check: an unparsable `response.url` keeps the requested host (`catch { /* keep the requested host */ }`, windchill.cjs:22, 66; sharepoint-file.cjs:36). Formally fail-open, practically unreachable (Chromium always returns a valid URL). Noted, not raised.
- SharePoint 20 MB cap without content-length: fails open until the body is read (DEF-S23-07).
- CI: web deploy and desktop feed publish without the E2E gate. **Fail open** (DEF-S23-01, DEF-S23-04). Versioned release: gated on `end-to-end` but not on `end-to-end-slow` (CI-12). Included in DEF-S23-01/04.
- Synthetic-data guard of the user-guide recorder: fails open on `file:` pages (DEF-S23-18).
- Platform-only issues: OS reputation bypass on Windows/macOS (DEF-S23-08); Windows-only certificate text (DEF-S23-16); `--no-sandbox` only on Linux in desktop-check (test harness only; CI runs it on Windows).

## 3. Defaults register

| Default | Value | Location | Documented as | Verdict |
|---|---|---|---|---|
| Main window `contextIsolation` | true (explicit) | electron/main.cjs:259 | DSK-02 on | OK |
| Main window `nodeIntegration` | false (explicit) | main.cjs:260 | DSK-02 off | OK |
| Main window `sandbox` | true (explicit) | main.cjs:261 | DSK-02 on | OK |
| Main window `webSecurity` | Electron default true (not set) | main.cjs:257-262 | not documented | OK, implicit |
| `allowRunningInsecureContent` | Electron default false (not set) | main.cjs:257-262 | — | OK, implicit |
| `webviewTag` | Electron default false (not set) | main.cjs:257-262 | — | OK, implicit |
| `nodeIntegrationInSubFrames` | default false (not set) | main.cjs:257-262 | — | OK, implicit |
| `navigateOnDragDrop` | default false (not set) | main.cjs:257-262 | comment :281 assumes no navigation | OK, implicit |
| `devTools` | default true (not set) | main.cjs:257-262 | — | Weak (DEF-S23-24) |
| `spellcheck` | default true (not set; Linux downloads Hunspell dictionaries from Google CDN) | main.cjs:257-262 | — | Acceptable, undocumented |
| Electron fuses | all default (RunAsNode on, etc.) | package.json build | — | Weak (DEF-S23-24) |
| Session permission handler | none → Electron grants all | main.cjs (absent) | — | Unsafe (DEF-S23-06) |
| Main window size / min size | 1440×920 / 1024×700 | main.cjs:251-254 | — | OK |
| Background colour | #f2f5f8 | main.cjs:255 | — | OK |
| Menu bar | auto-hidden (Alt shows it) | main.cjs:256 | — | OK |
| New windows | deny; https opened in system browser; other schemes dropped | main.cjs:277-280 | DSK-02 | OK |
| Main-window navigation | only bundled index.html (+#/?) or dev origin; https opened externally | main.cjs:284-286 | DSK-03 | OK, dev origin unsafe in packaged build (DEF-S23-05) |
| Dev server URL | `VITE_DEV_SERVER_URL` honoured in every build | main.cjs:15, 283 | DSK-03 "or the dev server origin" | Unsafe (DEF-S23-05) |
| Leave-page question | Stay is default and cancel | main.cjs:274 | ACT-52 | OK (safe) |
| Zoom range / invalid value | 0.5–2.0, invalid → 1 | main.cjs:237 | UI-14 | OK |
| Zoom keys | Ctrl/Cmd + = + - _ 0 sent to app | main.cjs:247, 266 | UI-14 | OK |
| macOS close behaviour | app stays running when all windows close | main.cjs:295 | — | OK (platform norm) |
| Single-instance lock | none | main.cjs (absent) | — | Not judged (two instances share the profile; not verified) |
| Sign-in windows webPreferences | contextIsolation, no node, sandbox, own persistent session | main.cjs:98, 166 | SECURITY-ASSESSMENT | OK |
| Sign-in window size | 960×760 | main.cjs:94-95, 162-163 | — | OK |
| Sign-in navigation | any https | main.cjs:102-103, 170-171 | "https only" | Weak (DEF-S23-17) |
| Sign-in timeout | 10 min | main.cjs:113, 181 | — | OK |
| Sign-in session persistence | `persist:windchill`, `persist:sharepoint` (cookies kept until Sign out) | main.cjs:66, 140 | KPT-02 | OK, documented |
| NTLM/Negotiate allow-list | the request's host only (Windchill hostname; SharePoint host) | main.cjs:69, 143 | "offered only to the configured host" | Unsafe for SharePoint when the host comes from Git (DEF-S23-03) |
| Azure proxy timeout | 45 s | azure-devops.cjs:236 | NFR-03 45 s | OK (matches web azureClient.ts) |
| Azure redirects | `manual` (never followed; 3xx = sign-in error) | azure-devops.cjs:236, 249 | DSK-06 | OK |
| Azure base when no URL | `https://dev.azure.com/<org>` | azure-devops.cjs:4 | — | OK |
| Base URL rules | https, no credentials/query/fragment, ≤2048 chars | azure-devops.cjs:5-8 | — | OK |
| Write hosts | dev.azure.com only | azure-devops.cjs:15-18 | LIM-02, constraint | OK (structure DEF-S23-11) |
| Allowed operations | 11 reads + 7 writes | azure-devops.cjs:14, 28-50 | DSK-04 (4 writes, fewer reads) | Mismatch (DEF-S23-09) |
| api-version | explicit if valid, else 7.1 → 6.0 → 5.0, remembered per collection (in memory) | azure-devops.cjs:19, 232 | DSK-05 | OK |
| Comments api-version | fixed 7.1-preview.4 | azure-devops.cjs:192 | DSK-11 | OK |
| Retries | only api-version fallback; none on 429/5xx | azure-devops.cjs:234-253 | PIR-06 | OK (safe for writes) |
| WIQL `$top` | 1000 (flat) / 20000 (links) | azure-devops.cjs:51 | — | Same as web (azureClient.ts:279); silent cap handling not verified in callers |
| Work-item batch size | ≤ 200 ids | azure-devops.cjs:44 | — | OK |
| Saved query `$top` | 5001 | azure-devops.cjs:51 | src savedQueryTop 5001 | OK |
| Updates / comments `$top` | 200 / 200 | azure-devops.cjs:51, 213 | — | OK |
| Team members `$top` | 1000 | azure-devops.cjs:32 | — | OK |
| Iteration tree depth / query folders | 10 / 2 | azure-devops.cjs:51 | — | OK |
| Azure field limits | title 255, text 100,000, email 320, Story Points 0–1000, hours 0–1,000,000, Priority 1–4 | azure-devops.cjs:66-86, 158-169 | src/workItemEdit.ts (not compared line by line) | OK |
| Azure error text | PAT redacted, 600 / 1200 chars | azure-devops.cjs:257, 262 | — | OK |
| Response size cap (Azure) | none | azure-devops.cjs:266 | — | Acceptable (trusted server), undocumented |
| TLS | Chromium store via `net.fetch`; no `rejectUnauthorized: false` anywhere | main.cjs:60 | azure-devops-connection.md | OK |
| Update check | automatic: 5 s after start, then every 4 h, errors silent; install manual with acknowledgement | src/components/BuildStatus.tsx:33-34 | DSK-10 | OK |
| Update source | fixed `ponkritz/Test` desktop-latest | desktop-update.cjs:9 | DSK-07 | Wrong for the installer-building copy (DEF-S23-02) |
| Update platforms | win32, darwin; Linux "not supported" | desktop-update.cjs:10; main.cjs:33 | DSK-09 | OK |
| Update integrity | size + SHA-256 from the same release | desktop-update.cjs:60-66 | DSK-08 | Integrity only (DEF-S23-08) |
| Update timeout | none | desktop-update.cjs:34, 45, 51 | — | Weak (DEF-S23-07) |
| Installed build when build-info unreadable | 0 | desktop-update.cjs:30 | — | Fails toward "update available" (DEF-S23-13) |
| Update download folder | `<temp>/demand-planning-hub-update/<fixed name>` | main.cjs:38 | — | OK (same-user TOCTOU only) |
| Windows quit after installer start | 800 ms | main.cjs:45 | DSK-09 | OK |
| PDF default folder | Documents | main.cjs:212; pdf-export.cjs:40 | OND-69 | OK |
| PDF paper / orientation | required from page (A4 or Letter; boolean); no default | pdf-export.cjs:19-20 | OND-69 | OK |
| PDF options | printBackground, preferCSSPageSize, footer ≤300 chars | pdf-export.cjs:8, 31-32 | OND-72 | OK (`preferCSSPageSize` may override paper; not verified) |
| HTML publish default path | remembered file, else Documents/<safe name>.html | html-publish.cjs:32 | OND-76 | OK |
| HTML publish overwrite | each publish overwrites the chosen file, no prompt | html-publish.cjs:39-48 | OND-76 | OK (by design, file chosen by the person) |
| HTML publish size cap | 50 MB | html-publish.cjs:8 | SECURITY-ASSESSMENT | OK |
| Publish store | userData/publish-targets.json; corrupt → {} | html-publish.cjs:17-22; main.cjs:219 | — | OK |
| Page id / file name rules | `[a-z0-9-]{1,40}`; name ≤80, control chars removed, "Page" fallback | html-publish.cjs:7, 11 | SM-122 | OK |
| SharePoint size cap | 20 MB | sharepoint-file.cjs:6 | KPT-02 | Cap enforced late without content-length (DEF-S23-07) |
| SharePoint redirects | followed; other final host = sign-in needed | sharepoint-file.cjs:33-37 | KPT-02 | OK |
| SharePoint host allow-list | none (any https) | sharepoint-file.cjs:10-21 | "file's SharePoint host" | Unsafe (DEF-S23-03) |
| Windchill service path | must start /Windchill/ | windchill.cjs:10 | CON-21… | OK |
| Windchill paging | ≤100 pages, ≤20,000 rows, same origin and root | windchill.cjs:59-79 | REQ :370 20,000 | OK (DEF-S23-22) |
| Windchill timeout | none | windchill.cjs:19, 63 | — | Weak (DEF-S23-07) |
| Windchill services listed | ≤100 | windchill.cjs:33, 45 | — | OK |
| Workflow token default | `permissions: contents: read` (explicit, top level) | build-and-deploy.yml:11-12 | CI-07 | OK |
| Jobs with write | release-commit, publish-tagged-release, publish-windows, publish-macos (`contents: write`); deploy (`pages`, `id-token`) | :32-33, 195-196, 398-399, 441-442, 531-533 | CI-07 | OK |
| `persist-credentials` | false on every checkout | :46, 101, 206, 264, 308, 349, 409, 452, 490 | CI-07 | OK |
| Jobs on PRs | validate-and-package (Windows), end-to-end, end-to-end-slow | :88-91, 249-252, 293-296 | CI-01, CI-06, CI-12 | OK |
| Jobs not on PRs | release-commit, package-macos, publishers, web build/deploy | :29, 340, 394, 437, 481, 527 | CI-02… | OK |
| Concurrency | PR runs cancel older; main never cancels running (pending replaced) | :17-19 | CI-11 | OK |
| Web deploy gate | build-web-site only (pnpm test) | :478-541 | CI-04 | Fails open (DEF-S23-01) |
| Versioned release gate | validate + macOS (if built) + end-to-end; not end-to-end-slow | :191 | CI-10 | Partly open (DEF-S23-01/04) |
| desktop-latest gate | validate (Win) / package-macos (mac) only | :392-395, 435-438 | CI-03 | Fails open (DEF-S23-04) |
| `BUILD_INSTALLERS` | unset → no installers, no macOS job, no publishers; release without files | :146-176, 209-220, 240, 340, 394, 437 | CI-14, LIM-439 | OK as documented; consequence DEF-S23-02 |
| Release-commit retries | 3 attempts | :63-81 | CI-11 | OK |
| Timeouts per job | 10 / 30 / 10 / 20 / 30 / 40 / 10 / 10 / 15 / 10 min | :31, 93, 194, 255, 299, 342, 397, 440, 483, 530 | — | OK |
| Artifact retention | 30 days | :177, 390 | — | OK |
| Runner pins | ubuntu-24.04 for E2E, else -latest | :254, 298 | — | OK |
| Node / pnpm | 24 / 11.19.0 | :51, 106 | — | OK |
| `CHECK_GENERATED` | '1' on push, '' on PR | :138, 512 | CI-11 | OK |
| Dependabot | github-actions only, weekly, one group | dependabot.yml:5-11 | KB-08 "weekly"; CI-08 "daily package update" | Mismatch / gap (DEF-S23-10, -20) |
| Dependabot PRs | exempt from change note by login | :133 | CI-09 | OK |
| macOS signing | `CSC_IDENTITY_AUTO_DISCOVERY=false` (unsigned, not notarised) | :372 | LIM-05 | Accepted; see DEF-S23-08 |
| Manifest build number | `GITHUB_RUN_NUMBER`; NaN if missing → manifest rejected by app | desktop-manifest.cjs:32 | DSK-07 | OK (fails closed) |
| Manifest top-level number | oldest of the platforms | desktop-manifest.cjs:22-23 | comment :2-4 | OK, lost on download failure (DEF-S23-14) |
| Local build number | git commit count | vite.config.ts:14 | README:127 | Different number space (DEF-S23-13) |
| Release date | UTC today | release-changes.mjs:74 | — | DEF-S23-25 |
| Version bump with no notes | unchanged; `--apply` exits 0 | release-changes.mjs:41, 77 | CI-11 | OK |
| SWBOM licence fallback | previous record, else "not recorded (package not installed …)" | swbom.mjs:86 | — | OK (visible text) |
| Traceability `--check` | gaps fail; stale matrix fails only with `--strict` | traceability.mjs:190-197 | CLAUDE.md | OK as documented |
| desktop-check timeouts / sandbox | 120 s; `--no-sandbox` on Linux only | desktop-check.mjs:13-24 | CI-15 | OK (bridge list DEF-S23-19) |
| User-guide recorder network | only dev.azure.com (401) and api.github.com (fake/404) intercepted | user-guide-shots.mjs:167-169 | header "Azure DevOps is refused" | Weak (DEF-S23-18) |
| User-guide viewport / clips | 1440×900 shots, 1280×720 clips | user-guide-shots.mjs:148, 949 | DOC-14 | OK |

## 4. Counts

By severity: Critical 0 · High 3 · Medium 7 · Low 15 (total 25).
By category: Bug 5 · Open Item 4 · Future Item 0 · Improvement 5 · Weak Design 11.
Defaults inventoried: 99 register rows.

## 5. Not covered

- Whether the organisation copy that sets `BUILD_INSTALLERS` has already changed `releaseBase` (DEF-S23-02): not visible from this repository.
- Repository settings: branch protection on main (the release commit pushes with GITHUB_TOKEN), required checks, Dependabot security updates, environment protection on `github-pages`. Not readable with the allowed commands.
- Real behaviour of Chromium NTLM with an internet host, of MOTW/quarantine on Node-written files, and of `preferCSSPageSize` against the app's print CSS. Inferred from the code and platform documentation, not executed.
- The CSP itself (vite.config.ts, `default-src 'self' file:` allows scripts from any local file in the desktop app) is outside this slice. It is worth a look by the slice that owns vite.config.ts.
- Whether callers in src/ show a notice when the WIQL `$top=1000` or team-members `$top=1000` caps are hit (src slice).
- Memory: no stored notes applied to this slice. Nothing new to save.
