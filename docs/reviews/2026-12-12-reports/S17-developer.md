# S17 — Streams, releases, Windchill bridge and exports — review-developer

Proof scripts: /tmp/claude-0/s/308997833259/scratchpad/s17/exp1.mjs, /tmp/claude-0/s/308997833259/scratchpad/s17/exp2.mjs. They run the real modules from /home/user/Test/src with Node 22. Nothing under /home/user/Test was changed.

## 1. Coverage

- src/streams.ts: read in full
- src/streamsUpdate.ts: read in full
- src/components/StreamsUpdatePrompt.tsx: read in full
- src/customStreams.ts: read in full
- src/useCustomStreams.ts: read in full
- src/components/CustomStreamsPanel.tsx: read in full
- src/releaseSource.ts: read in full
- src/releasePath.ts: read in full
- src/releaseOverview.ts: read in full
- src/components/ReleasePage.tsx: read in full
- src/components/ReleaseView.tsx: read in full
- src/components/ReleaseCounts.tsx: read in full
- src/components/ReleaseQuadrants.tsx: read in full
- src/components/ReleaseFeatureEditor.tsx: read in full
- src/windchill.ts: read in full
- src/windchillBridge.ts: read in full
- src/windchillBrowser.ts: read in full
- src/windchillExport.ts: read in full
- src/windchillReleases.ts: read in full
- src/windchillRemoval.ts: read in full
- src/windchillSnapshots.ts: read in full
- src/windchillViews.ts: read in full
- src/useWindchill.ts: read in full
- src/useWindchillReading.ts: read in full
- src/components/WindchillReleasesPanel.tsx: read in full
- src/components/WindchillViews.tsx: read in full
- src/components/DeleteWindchillExport.tsx: read in full

Also read, to trace calls out of the slice:
- src/pages/BoardPage.tsx lines 180–359 (the Release page count tiles, KB-160)
- src/useGitStorage.ts lines 1215–1297 (pushWindchill, deleteWindchillExport, pullWindchill)
- src/components/OtherViewActions.tsx
- src/namingPatterns.ts lines 60–107
- src/myNamingPatterns.ts lines 25–36
- src/cloudSnapshots.ts lines 1–40

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| DEV-S17-01 | Bug | High | src/windchillExport.ts:38-43 | The header row is chosen as "the first row as wide as most rows". When most data rows have a different width than the header, a data row becomes the header. The real header row and every row above it are dropped without a warning, and all later cells go to the wrong columns. The Location, Name and date columns are then not found, so the export's releases and counts are wrong. | `const width = [...widths.entries()].sort((a,b)=>b[1]-a[1]\|\|b[0]-a[0])[0]` and `start = table.findIndex((row) => row.length === width …)`. Executed with a header `Number,Name,Location,Last Modified` and 2 of 3 rows having an unquoted comma in Name (`D1,Plan, final,/P/A 1.0,2026-10-01`). Result: columns `["D1","Plan","final","/P/A 1.0","2026-10-01"]`, the real header is lost, and the row D3 has its date under "/P/A 1.0" (exp1 case 1). | Prefer the first row whose cells match known Windchill header names (Number, Name, Location…), or the first row with more than one non-empty cell after any title lines. Report rows whose width differs from the header ("n rows had more cells than the header") and do not drop them silently. | High |
| DEV-S17-02 | Bug | High | src/windchillReleases.ts:153-154 | Slashed dates are read per cell: a first part above 12 is the day, otherwise month/day/year is assumed. In one export written day/month/year (Europe or India locale), the dates with day ≤ 12 get the wrong month and the others get the right one. These dates drive `months` (CON-73), Releases in {month}, Supported on Pulse Check and the Monthly pack. | `const [month, day] = a > 12 ? [b, a] : [a, b]`. Executed: `13/04/2026` → 2026-04, `12/04/2026` → **2026-12**, `03/04/2026` → **2026-03** (exp1 case 7). In a DD/MM export, every date on days 1–12 of a month is counted in another month. | Decide the order once per export column: if any value has a first part above 12, the column is D/M/Y; if any has a second part above 12, it is M/D/Y; if neither, make the person choose. Do not decide per cell. | High |
| DEV-S17-03 | Bug | High | src/pages/BoardPage.tsx:187,304,309,323 (count tiles of the Release pages built from ReleaseCounts, src/components/ReleasePage.tsx:49-63) | KB-160 re-checked and still open for Content. The Content "Releases in {month}" tile counts with `namingPatterns = myStreamPatterns(...)`, the person's own patterns, but its text says "the same count as Pulse Check". Pulse Check counts Content with the shared patterns (`streamOf(..., streamPatterns(state.releaseSourceSettings, stream.name))`, src/releaseOverview.ts:200). IOCC's "Releases in" tile (`ioccMonth`, line 304) also uses the person's own patterns. The note at line 293 says only Completed and Supported use the shared patterns, but the IOCC "counted" text at line 351 also claims "The same counts as Pulse Check". | BoardPage.tsx:309 `monthReleaseCount(listSource.items, month, listRule, namingPatterns)`; :323 "…the same count as Pulse Check"; :187 `const namingPatterns = myStreamPatterns(savedSettings, streamName)`. Sequence: a person sets their own Content naming pattern (My settings), and Content's page tile then differs from Pulse Check's Content line for the same month. The page already computes `sharedPatterns` (line 188) and does not use it here. | Count the tile with `sharedPatterns` (the sibling already exists at line 188). Keep the person's own patterns for the table rows only, or show both figures with a label. | High |
| DEV-S17-04 | Bug | Medium | src/windchillExport.ts:10-24 | Unterminated quote: a single stray `"` at the start of a cell makes the rest of the file one cell. No error is raised, and the import reports success with 1 row. | Executed with `D1,"Plan 1.0,2026-10-01\nD2,…\nD3,…` and got 1 row whose Name holds the whole rest of the file (exp1 case 3). `parseDelimited` ends with `if (cell !== '' \|\| row.length)` and never checks `quoted`. | Throw "unbalanced quote at line N" when `quoted` is still true at the end of the input, or when a quoted cell holds more than a set number of line breaks. | High |
| DEV-S17-05 | Bug | Medium | src/windchillExport.ts:16 | A quote starts a quoted cell only when the cell is still empty, so `a, "b,c"` (a space after the delimiter, which some exporters write) splits the quoted value and its delimiter. | `else if (char === '"' && cell === '') quoted = true`. Executed: `parseDelimited('a, "b,c",d', ',')` → `["a"," \"b","c\"","d"]` (exp1 case 2). | Allow leading whitespace before an opening quote (`cell.trim() === ''`). | High |
| DEV-S17-06 | Bug | Medium | src/components/WindchillViews.tsx:83,127; src/windchillExport.ts:34 | Encoding. The export file is always decoded as UTF-8 (`file.text()`). A UTF-16LE "Unicode text" export (Excel and Windchill tab-separated text, which the form accepts: "CSV or tab-separated text") imports without error, but every column name holds NUL characters, no Location or date column is found and 0 releases are read. A Windows-1252 export turns every accented character into U+FFFD, which changes release names and their keys. Only the UTF-8 BOM is removed. | Executed: UTF-16LE bytes decoded as UTF-8 → columns `"\u0000N\u0000a\u0000m\u0000e…"`, releases 0 (exp1 case 5). cp1252 `Café` → `Caf�` (exp1 case 6). | Read the file as an ArrayBuffer. Detect a UTF-16 BOM (FF FE / FE FF) and decode with TextDecoder('utf-16le'/'utf-16be'). Fall back to windows-1252 when UTF-8 decoding produces U+FFFD. Refuse a header that contains `\u0000`. | High |
| DEV-S17-07 | Bug | Medium | src/streams.ts:176-180; src/useWindchill.ts:93-99; src/components/WindchillViews.tsx:162 | The stream's export is found by its NAME (theme 4). Importing the S&S IT export again through "Import Windchill export" with the name "S&S IT" (rather than ↻) creates a second view with a new id. `exportForStream` keeps returning the OLD one, so Pulse Check, the Monthly pack and the S&S IT page keep showing the stale data, while the new import sits elsewhere. The new view is appended at the end (`[...views.filter(…), view]`), so the older view always wins. | Executed: views `[{id:'old',name:'S&S IT'},{id:'new',name:'S&S IT'}]` → `exportForStream(...)` returns `old` (exp2). `importExport(text, file, name, undefined, setup)` always makes `crypto.randomUUID()` when no id is given. | When a new import's name names a non-project stream that already has an export, update that export (keep its id) or ask the person. Or let the stream pick the export with the newest `fetchedAt`. | High |
| DEV-S17-08 | Bug | Medium | src/customStreams.ts:160-168 (with clean() at :100) | Renaming a custom stream that already has 5 earlier names silently drops the last one. The connection or Windchill export named after that earlier name then no longer belongs to the stream. The panel tells the user "Renaming keeps the old name as an earlier name, so its connection and data stay with it." | `aliases = renamed ? [old.name, ...(entry.aliases ?? [])]`, then `clean` → `.slice(0, maxAliases)`. Executed: rename "Labels" (aliases A1…A5) → "Labeling" → aliases `["Labels","A1","A2","A3","A4"]`, A5 lost (exp2). | Refuse the rename with "at most 5 earlier names: remove one first", or raise the limit for names added by a rename. | High |
| DEV-S17-09 | Bug | Medium | src/customStreams.ts:160-168; src/namingPatterns.ts:106; src/releaseSource.ts:42-48 | OI-17(c) instance. Renaming a custom stream keeps the connection or export through aliases, but the shared naming patterns (`releaseSourceSettings.namingPatterns[stream]`) are looked up with the exact new name (`Object.hasOwn(saved, stream)`). The stream's patterns are therefore lost after a rename, and its release names and counts change for everyone. A rename that only changes case ("Labels" → "labels") is not even treated as a rename (`sameStream`), yet the exact-key lookup still misses. | `patternsFor = (saved, stream) => (saved && Object.hasOwn(saved, stream) ? saved[stream] : undefined) ?? …`; `changeCustomStream` updates only custom-streams.json. | Key per-stream settings with a case-folded key and fall back to aliases, or move the patterns in the same save as the rename. Also, normalizeNamingPatterns keeps only 30 stream entries (`.slice(0, 30)`), while 7 built-in plus 30 custom streams are possible. | High |
| DEV-S17-10 | Bug | Medium | src/windchillReleases.ts:185 (with :92-98) | ECP projects are identified by name + number, not by the project number (theme 4). A project folder renamed between exports, or written differently in two folders ("123456 Patient Monitor" vs "123456 Patient Monitor Upgrade"), counts as two projects, so Supported is doubled for that month. The project number is the stable identifier. | `key = \`${release.name…}\u0000${release.key}\``. Executed: two rows under `123456 Patient Monitor` and `123456 Patient Monitor Upgrade` → 2 projects with release 123456 (exp1 case 9). | For `project`, key on the number when there is one (and show the latest name), and fall back to the name only when there is no number. | High |
| DEV-S17-11 | Weak Design | Medium | src/useGitStorage.ts:1226-1241 (called from src/useWindchill.ts:39,89,116) | pushWindchill reads the file's sha just before writing (`fileSha` then `writeTextFile(…, sha)`), so the write never conflicts. A second person's import of the same export silently replaces a newer one in Git (last writer wins). It also checks no right, no read-only token and no View as (themes 1 and 2): only `isSample`. The import's job says "imported" before the unawaited push ends. A failure shows only in the snapshot note (theme 14, mild). | `const sha = await fileSha(target, token); await writeTextFile(target, token, …, sha, …)`; `if (git.connected) void git.pushWindchill(view, source)`. | Write with the sha last read for this view, and on conflict compare `fetchedAt` and keep the newer. Check rights, read-only and View as in the writer. Report the Git result in the import's job. | Medium |
| DEV-S17-12 | Bug | Medium | src/components/WindchillViews.tsx:85; src/useWindchill.ts:30-34 | "Remove this export…" uses `window.confirm` (theme 12) and removes the export only from this browser. Its Git snapshot stays, so the next "Load all exports from Git" (src/components/WindchillViews.tsx:146-156 → pullWindchill adds views not set up here, src/useGitStorage.ts:1283-1285) brings it back. Before that, any later setSetup or ↻ on another computer re-pushes it. The confirmation does not say this. | `onClick: () => { if (window.confirm(\`Remove the Windchill export …\`)) windchill.removeView(view.id) }`; pullWindchill `added = files.filter((file) => !known.has(file.view.id))`. | Use the §4 Modal. State that the Git copy stays and will be loaded again, or keep a local "removed" list that pullWindchill honours. | High |
| DEV-S17-13 | Weak Design | Low | src/components/DeleteWindchillExport.tsx:24-34; src/useGitStorage.ts:1247-1253 | The Delete flow itself is sound. It deletes only `windchill-data/<id>.json` and `windchill-analysis/<id>-locations.json`, the id is checked against `/^[A-Za-z0-9_-]{1,120}$/` (src/windchillRemoval.ts:10-14), it uses one commit, and the local removal runs only after Git succeeds, so it cannot delete more than chosen. Problems: (a) the writer checks no right, read-only token or View as (theme 1); the guard is only in `exportPageActions`. (b) Without Git storage the export cannot be deleted at all: listing throws and the button stays disabled (`files === null`). (c) Other computers keep the export and re-push it on their next import, setSetup or fetch (see DEV-S17-11), so the delete is not lasting. | `if (!config \|\| !token) throw new Error('Connect Git storage first.')` in both functions; `disabled={busy \|\| files === null}`. | Put the rights and View as check in deleteWindchillExport. Allow a local-only delete when Git is not connected. Record a removal marker in Git that pullWindchill and pushWindchill honour. | High |
| DEV-S17-14 | Bug | Low | src/windchillExport.ts:44-50 | Duplicate-column renaming can collide with a real column: header `Name,Name (2),Name` gives columns `["Name","Name (2)","Name (2)"]`. One column's data is overwritten in each row, and the columns list holds a duplicate. | Executed: row `{"Name":"a","Name (2)":"c"}`, value b lost (exp1 case 4). | Loop the suffix until it does not clash with any header name. | High |
| DEV-S17-15 | Bug | Low | src/windchillReleases.ts:100 vs :72 | ECP project reading splits the Location only on `/`, while the Standard reading splits on `/` and `\`. An export that writes backslash Locations reads no project at all, and every row lands in "unmatched". | Executed: `projectFromLocation('Root\\123456 PM\\Phase', 2)` → undefined; `releasesFromLocation('Root\\A 1.0\\DHF')` works (exp1 case 10). | Use `split(/[\\/]+/)` in projectFromLocation too. | High |
| DEV-S17-16 | Bug | Low | src/components/ReleaseCounts.tsx:29; src/releaseSource.ts:462 | Audit entries hard-code `actor: 'u-owner'` (theme 3) for entered release counts and for Tool Validations settings. The `save` in ReleaseCountsAdmin checks no right (theme 1): the Save button only appears when `canManage`. "Remove for {month}" has no confirmation. | `state.audits.unshift({ … actor: 'u-owner', … entityId: \`counts:${stream}:${at}\` …})`. | Pass the acting person's id, check the right inside save, and confirm the removal. | High |
| DEV-S17-17 | Weak Design | Low | src/releaseSource.ts:239-241,262-264 vs :394,266-269 | Two notions of "a release's month" in one module (theme 5). Counts (`viewMonthOf`: approval date, else Changed Date) count an undated document in the month it was last edited. `releaseRegister`'s `approvalMonth` and `completedReleases` use only the approval date. So the same release can be "in the month" for one figure and absent for another. | `viewMonthOf = approvalMonthOf(item.approvalDate ?? approvalDateFrom(...) ?? item.changedDate)` vs `entry.approvalMonth = approvalMonthOf(item.approvalDate)`. | Name one helper and say in the UI when Changed Date is used. | Medium |
| DEV-S17-18 | Improvement | Low | src/components/WindchillViews.tsx:92-98; src/useWindchillReading.ts:10-13 | The Windchill page counts follow the page's own "Read from" and column choices, which are local `useState`, not saved. The hints still say "as Pulse Check counts it". Pulse Check always reads with Automatic, so after a change the tile and Pulse Check differ. The choice is also lost on reload. | `const [source, setSource] = useState<ReleaseSource \| 'auto'>('auto')`; hint `\`Each ${noun} with a document dated in the month, as Pulse Check counts it\``. | Save the reading with the export setup (cleanSetup), use it in Pulse Check, or mark the tile "not as Pulse Check" when it is not on Automatic. | High |
| DEV-S17-19 | Weak Design | Low | src/windchillViews.ts:28-43; src/useWindchill.ts:24-29,175 | `validateWindchillView` returns only `{id,name,entitySet,filters,columns,showInMenu}`, which drops `exportFile`, `logic` and `projectLevel`. `saveView` is exported but has no caller in src today (git grep). Any future use on an export would remove it from Release Details, because `exportForStream` needs `exportFile`. | `return { id: view.id, name, entitySet, filters, columns, showInMenu: view.showInMenu }`. | Keep the export fields in validateWindchillView, or remove saveView. | High |
| DEV-S17-20 | Improvement | Low | src/components/ReleaseFeatureEditor.tsx:26 | When no Epic is named like the stream, the Create Feature form starts under `epics[0]`, the lowest-id Epic, which is an arbitrary place. The form lets the person change it (FeatureEditor.tsx:23 "the Epic can still be changed"), so this is not a silent wrong write, but the default is arbitrary (theme 7). | `?? epics[0]`. | Start with no Epic chosen and require one, or use the stream's bulk Epic. | High |
| DEV-S17-21 | Weak Design | Low | src/windchillExport.ts:28-31 | Delimiter detection removes `"…"` spans before counting (unlike the xlsx.ts issue found in an earlier slice). With a quoted multi-line cell cut at the 20-line sample, the quote pairing flips and counts the wrong text. When counts tie (for example a one-column file), comma wins. Not reproduced as a wrong result in practice. A semicolon file with decimal commas was detected correctly (exp1 case 8). | `.slice(0, 20).join('\n').replace(/"[^"]*"/g, '')`. | Count delimiters per header line with the same quote-aware tokenizer as parseDelimited. | Medium |
| DEV-S17-22 | Improvement | Low | src/windchillReleases.ts:187-189 | The `seen` set per key cannot hit, because each row is processed once. A document listed twice in an export (several iterations or versions of one Number) counts twice in Documents. No dedup by the Number column. | `if (counted.has(row)) continue` (row objects are unique). | Deduplicate by the Number column (plus Version when present), or drop the dead check. | Medium |

### Re-checks

- KB-160 (Release counts claim to match Pulse Check): still open for the Content tile, and the IOCC "Releases in" tile also uses the person's own patterns. See DEV-S17-03.
- OI-17(c) (naming patterns keyed by stream name): confirmed for custom-stream rename. See DEV-S17-09.

### Themes

- Theme 4 (mutable name identity): DEV-S17-07, -09, -10.
- Theme 1 (permission checked in the component only): DEV-S17-11, -13, -16.
- Theme 2 (View as not read-only): pushWindchill and deleteWindchillExport do not check `viewingAs`. See DEV-S17-11 and -13.
- Theme 3 (fixed audit actor): DEV-S17-16.
- Theme 5 (copies of one concept): DEV-S17-17.
- Theme 7 (default that looks real): DEV-S17-20.
- Theme 12 (window.confirm): DEV-S17-12.
- Theme 14 (partial-write reporting): mild, DEV-S17-11. The Delete export report is truthful: it lists the paths actually deleted (`deleted = await present(commit)`).
- Theme 15 (`Math.max(...array)`): src/releaseSource.ts:196 is on one WIQL page (at most 20,000 ids) and :361,365 are on a title's parts. Clean.
- Theme 6: not applicable. useCustomStreams keys its state by `git.accessScope` (`fresh = state.scope === scope`). Clean.

### Streams update (streamsUpdate, StreamsUpdatePrompt)

- The logic is sound: it is keyed per repository by blob sha and suppressed in View as, sample mode, while saving and before the sync is ready.
- A renamed stream is not handled here. The prompt only reloads the mapping, so the effect of a rename is as described in DEV-S17-08 and -09.
- Minor: if the caller passes `failed=[]`, the prompt shows "Not everything was loaded" with an empty list (`Boolean([])` is true, at StreamsUpdatePrompt.tsx:17-23). Not verified that any caller passes `[]`.

## 3. Counts

By severity:

| Severity | Count |
|---|---|
| Critical | 0 |
| High | 3 |
| Medium | 9 |
| Low | 10 |
| Total | 22 |

By category:

| Category | Count |
|---|---|
| Bug | 15 |
| Weak Design | 5 |
| Improvement | 2 |
| Open Item | 0 |
| Future Item | 0 |

## Not covered

- Whether `windchillSources` is also kept in the shared planning data file in Git, which would make a deleted export survive there: not verified.
- The UI layout of these components: not checked in a browser.
- The bookmarklet's code (src/windchillBridge.ts): reviewed by reading only, not run against a Windchill page.
