# S08 — Code review (Query tables, tool queries, shared lists, formulas, file formats)

Reviewer: review-code. Checks run: `npx tsc -b` (clean, exit 0), `pnpm lint` (oxlint — **no** warning in any
file of this slice), plus targeted Node checks of JS prototype semantics (see CR-S08-01).

## 1. Files read

| File | Coverage |
| --- | --- |
| /home/user/Test/src/queryView.ts | read in full (207 lines) |
| /home/user/Test/src/components/QueryView.tsx | read in full (70) |
| /home/user/Test/src/pages/QueryTablePage.tsx | read in full (205) |
| /home/user/Test/src/toolQueries.ts | read in full (242) |
| /home/user/Test/src/components/ToolQueriesPanel.tsx | read in full (55) |
| /home/user/Test/src/components/ToolQueriesView.tsx | read in full (46) |
| /home/user/Test/src/sharedLists.ts | read in full (273) |
| /home/user/Test/src/useSharedLists.ts | read in full (55) |
| /home/user/Test/src/components/SharedListsPanel.tsx | read in full (169) |
| /home/user/Test/src/formula.ts | read in full (126) |
| /home/user/Test/src/components/FormulaBar.tsx | read in full (37) |
| /home/user/Test/src/replaceValues.ts | read in full (108) |
| /home/user/Test/src/components/ReplaceDialog.tsx | read in full (89) |
| /home/user/Test/src/format.ts | read in full (47) |
| /home/user/Test/src/csv.ts | read in full (6) |
| /home/user/Test/src/download.ts | read in full (52) |
| /home/user/Test/src/fileNames.ts | read in full (7) |
| /home/user/Test/src/exportNote.ts | read in full (7) |
| /home/user/Test/src/xlsx.ts | read in full (312) |
| /home/user/Test/src/markdown.ts | read in full (130) |
| /home/user/Test/src/components/Markdown.tsx | read in full (37) |
| /home/user/Test/src/monthMath.ts | read in full (6) |
| /home/user/Test/src/businessTime.ts | read in full (39) |
| /home/user/Test/src/regionalHolidays.ts | read in full (66) |
| /home/user/Test/src/components/StartFromFileDialog.tsx | read in full (96) |
| /home/user/Test/src/startFromFile.ts | read in full (171) |

## 2. Answers to the four questions the brief singles out

**(a) Code execution in `src/formula.ts` — clean, no finding.** Expressions are evaluated by a hand-written
recursive-descent parser over a token list: `tokenize` (formula.ts:22-45) accepts only `[figure]` names, digits,
`+ - * / ( ) < > = , <> >= <=` and `[A-Za-z]+` words, and **throws** on any other character
(`throw new Error(\`“${c}” is not allowed in a formula.\`)`, line 42). Words are only accepted as function names
after a whitelist check against `formulaFunctions = ['MAX','MIN','ROUND','IF']` (line 68); `[name]` terms are
resolved through the closed `known` map of the 10 `formulaFigures` and otherwise rejected (lines 47, 61-62). There
is no `eval`, no `new Function`, no string `setTimeout`, no template-built code, no property access derived from
the formula text, and no import of a library that could do it — a repo-wide grep for
`dangerouslySetInnerHTML|new Function|eval\(|srcdoc` matches only a regex literal in `src/piMeeting.ts:737`.
The evaluator returns `number | null` only, cannot reach `window`, `document`, `localStorage` or `fetch`, and the
length cap (`maxFormulaLength = 1000`, line 24) bounds the work. A stored formula from a shared Git view therefore
cannot execute code in a teammate's browser. The only escape hatches I looked for and did not find: no
`Function.prototype.call` on a resolved name, no dynamic `values[...]` lookup with a prototype key (`known.get`
is a `Map`). Two *behavioural* defects remain (CR-S08-05), not security ones.

**(b) CSV formula neutralising — covers `=`, `@`, `+`, `-`, tab and CR; applied on every export path.**
`src/csv.ts:4-6`: `const formulaLike = /^[\t\r=@]|^[+-](?![\d.,\s]*$)/`; `csvSafe` prefixes a matching value with
`'`, `csvCell` then quotes when the text holds `"`, `,`, `\r` or `\n` and doubles inner quotes. Every CSV-producing
path I traced goes through it: `tableDefaults.tableCsv` (headings **and** cells, line 66 — so KB-01/PT-01 is really
fixed), `DataTable.tsx:303`, `NestedPivot.tsx:97`, `onDemand.tableCsv:635`, `queryView.viewCsv:176`,
`windchillViews.windchillCsv:101`, `backlogHealth.ts:59,138`, `bulkUpload.errorReportCsv:292`,
`CpReportView.tsx:40-41`, `dashboardPages.ts:399`, and `download.exportEffortCsv` (via `quote`, download.ts:14).
A grep for hand-built rows (`join(',')` without `csvCell`/`quote`) found no other export. `src/xlsx.ts` needs no
neutralising: `writeXlsx` writes text as `t="inlineStr"` (`xlsx.ts:291`), which Excel never evaluates, and numbers
as `<v>`; `escapeXml` escapes `& < > "` and drops control characters. Two residual gaps, both minor and reported:
leading whitespace before the trigger character (CR-S08-07) and an un-quoted embedded tab against the reader's own
tab auto-detection (CR-S08-16).

**(c) XSS in `src/markdown.ts` / `Markdown.tsx` — clean, no finding.** No `dangerouslySetInnerHTML` anywhere; the
parser returns plain data and the component renders React elements only. Raw HTML in Markdown is **not** allowed:
the one exception is a line holding exactly `<video …>` with attributes matched by
`/^\s*<video((?:\s+[a-z]+(?:="[^"<>]*")?)*)\s*>\s*<\/video>\s*$/` (markdown.ts:94) read as data, and `src`/`poster`
are rendered only when `media(path)` resolves them to a file of this build (`Markdown.tsx:32-33`), else the title is
shown as text. Link hrefs pass `linkTarget` (markdown.ts:123-130), which allows only `#anchor`, a bundled document
file name, or `/^https:\/\//i` — `javascript:`, `data:` and `vbscript:` all fall to `{kind:'none'}` and are
rendered as plain text inside a `Fragment` (`Markdown.tsx:16`). Images render only through `media()`. Input: the
only caller is `src/pages/DocsPage.tsx:21,34` over `src/docs/index.ts`, i.e. `docs/*.md` bundled at build time — no
Azure work-item text and no Git-stored user content reaches this renderer. Azure rich text is handled elsewhere by
`queryView.htmlToText` (queryView.ts:112-137), which strips tags to text and is rendered as a React text child.

**(d) Untrusted file parsing — bounded, with the residual items below.** `unzip`/`inflateRaw` cap the inflated
bytes per entry **and** across all entries at 100 MB and cancel the stream (`xlsx.ts:15-56`); `readSheet` refuses
cells beyond Excel's limits and counts padded empty cells against `maxSheetCells = 5_000_000`
(`xlsx.ts:133-164`) — so KB-04 is genuinely fixed, re-verified line by line. `readCsv` is a single O(n) pass.
Parse failures are contained: `StartFromFileDialog.choose` and the `planned` memo both catch and show the message
(`StartFromFileDialog.tsx:33,45`). **Prototype pollution from parsed keys: not reachable.** The two places that key
a plain object by file-derived names are `xlsx.attributes` (`found[match[1]]`, line 101) and
`markdown.videoLine` (`values[attribute[1]]`, line 97); `found['__proto__'] = <string>` is a no-op under the
`__proto__` setter, `markdown` restricts keys to `[a-z]+`, and column cells are keyed by generated ids
(`startFromFile.ts:104` → `newId('c')`), not by header text. The one real prototype-key defect in this slice is a
*read* side one, in `queryView.ts` — CR-S08-01. Zip-bomb exposure: bounded as above; Zip64 and >65535 entries are
not handled (CR-S08-09).

Shared-storage writes and WIQL are answered in CR-S08-03 and in §4.

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CR-S08-01 | Bug | High | `src/queryView.ts:36`, `src/queryView.ts:95`, `src/queryView.ts:101`, `src/queryView.ts:68` | A SELECT entry whose name is an `Object.prototype` member (`constructor`, `__proto__`, `toString`) is looked up in three **plain-object** maps keyed by the query text, so a stored shared query raises an uncaught `TypeError` (or hands React an object as a column label) instead of being reported as unresolved. The file's own contract is "Entries that resolve to nothing are reported" (line 17). | `fieldResolver`: `const common = (key) => commonNames[key] ? byRef.get(commonNames[key].toLowerCase()) ?? commonNames[key] : undefined` — with `key = 'constructor'`/`'__proto__'`, `commonNames[key]` is the inherited `Object`/`Object.prototype`, and `.toLowerCase()` does not exist. Reproduced in Node with the exact expression: `constructor THROWS TypeError commonNames[key].toLowerCase is not a function`, `__proto__ THROWS TypeError …`. `refShape = /^[A-Za-z_]\w*(?:\.\w+)*$/` (line 19) accepts both names, so nothing filters them earlier. Same family: `cellValue` (line 95) `(standard[ref] ?? standardByLower.get(...))?.(item)` → for `ref='__proto__'` and an item without `fields` (team backlog / cached item) `standard['__proto__']` is `Object.prototype`, not nullish, so `?.()` throws `is not a function` (reproduced); for `ref='constructor'` it silently *calls* `Object(item)` and returns the item as a cell value. `columnName` (line 101) `names[ref] ?? builtInNames[ref] ?? …` returns `Object.prototype` (an object) as the column's label, which React rejects as a child. `pickFields` (line 68) `fields[ref]` likewise returns inherited members. Trigger: a page owner saves a Table (Query) page or stream query with `SELECT [System.Id], [constructor] FROM WorkItems …` — `queryLayout` is then called during render with no `try`/`catch` at `src/dpQueryColumns.ts:14`, `src/pages/BoardPage.tsx:166`, `src/toolQueries.ts:193`, `src/useAzureWorkspace.ts:30`, `src/azureQuerySources.ts:179`, so every viewer of that Git-stored page gets a blank page, not a notice. | Key all three maps with `Map` (or `Object.create(null)`) and use `Object.hasOwn` before any lookup by a query-derived name; reject refs that are not own keys early so they land in `unresolved`. Add a unit case for `SELECT [constructor]`, `[__proto__]`, `[toString]`. | High (TypeErrors reproduced with the file's own expressions; Medium only on "no caller catches it" — I read the call sites' lines, not every enclosing boundary) |
| CR-S08-02 | Bug | Medium | `src/download.ts:16-26` | `exportEffortCsv` does a linear `find` over `activities` and over `people` for **every** effort row, so the export is O(efforts × activities) and blocks the UI thread with no progress indication. | `.map((effort) => { const activity = state.activities.find((item) => item.id === effort.activityId); const resource = state.people.find((person) => person.id === activity?.resourceId) … })` — reachable from `src/pages/SnapshotsPage.tsx:4,70`. With 20,000 efforts and 5,000 activities that is 10^8 comparisons in one synchronous call. | Build `Map`s of activities by id and people by id once before the `map`. | Medium (complexity is certain; the data volume that makes it visible is an assumption — not verified against a real planning file) |
| CR-S08-03 | Weak Design | Medium | `src/useSharedLists.ts:33-46`, `src/components/SharedListsPanel.tsx:159-163`, `src/useGitStorage.ts:615-619` | The `lists.manage` / page-co-owner rule for the shared `shared-lists.json` is enforced **only** by disabled buttons. The store's `save` and the Git write check connection, token and sample state but never a permission, and `RemoveDialog.remove()` — unlike `ListDialog.save()`, which does `if (env.block) return` (SharedListsPanel.tsx:93) — never re-checks `env.removeBlock(...)` before writing. | `useSharedLists.save`: `const result = await git.writeSharedLists(serializeSharedLists(next), message)` — no `can('lists.manage')`. `writeSharedLists`: `if (!config \|\| !token) throw …; if (isSample) throw …; return queueText(...)`. `RemoveDialog`: `const why = env.removeBlock(env.usage(teamRef(list.id)))` is used only for `disabled`/`title`; `remove()` goes straight to `env.store.save({...file, lists: file.lists.filter(...)}, …)`. | Re-check the block string inside `save`/`remove` (fail closed) as `ListDialog.save` does. Note: `docs/SECURITY-ASSESSMENT.md` R-16 accepts that the Git token is the real limit, so this is defence in depth and consistency, not a new boundary — which is why it is Medium and not Critical. | High |
| CR-S08-04 | Bug | Medium | `src/xlsx.ts:194-198` | `readCsv` guesses the delimiter by counting `,`, `;` and `\t` in the **whole first line, quotes included**, and a tie keeps `,` (the array order). A semicolon-separated export whose header holds a quoted comma is split on the wrong character and the file is imported with wrong columns, silently. | `const first = body.split(/\r?\n/, 1)[0] ?? ''; const count = (char) => first.split(char).length - 1; const delimiter = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0]`. Input `"Area, region";"Owner"\n"EU, west";"Sam"` → `count(',') = 2`, `count(';') = 2` → tie → `,` chosen → the first row becomes 3 fields instead of 2, and `Start from a file` offers three columns named from fragments. | Count only outside quoted regions (one scan of the first line tracking the quote state) and prefer the delimiter whose count is consistent across the first few lines; surface the guess in the dialog. | High (logic traced; the exact file shape stated is the trigger) |
| CR-S08-05 | Bug | Medium | `src/formula.ts:73-74` | A blank figure propagates as `null` everywhere **except** inside `IF` and the second argument of `ROUND`, contradicting the module header ("a division by 0 or a missing figure gives blank (null), not an error", line 3) and `MAX`/`MIN`, which do return blank. A missing figure in an `IF` test therefore yields a confident *number*. | `if (name === 'IF') { … return args[0] ? args[1] : args[2] }` — `args[0]` is `number \| null`, and `null` is falsy, so `=IF([Absence] > 0, 0, [Project work] / [Funded Hours] * 100)` with `Absence` not read takes the **else** branch and reports a utilization figure rather than blank; contrast line 76 `if (args.some((arg) => arg == null)) return null` for MAX/MIN. `if (name === 'ROUND') { … const factor = 10 ** (args[1] ?? 0) …}` silently treats a blank digits argument as 0 decimals. | `if (args[0] == null) return null` in `IF`; return `null` when `ROUND`'s digits argument is `null`. Add unit cases for both. | High (behaviour traced from the code; "wrong" judged against the module's own stated rule) |
| CR-S08-06 | Improvement | Medium | `src/components/QueryView.tsx:34-41`, `src/components/ToolQueriesView.tsx:29-33` | The `shown` memo lists `lead` and `more` among its dependencies, but `ValidationDocumentsTable` builds `lead` as a fresh array literal on every render, so the memo is invalidated every time and the whole document set is re-filtered and re-sorted on each render of the page. The default `noMore` constant (QueryView.tsx:22) shows the pattern was understood for the empty case. | `const shown = useMemo(() => { … }, [items, state, type, search, sort, all, extra, lead, more])` with `const lead: DataColumn<AzureWorkItem>[] = [ { id: '@tvl-tool', … }, … ]` inside the component body. Each of those columns also calls `toolOf(item)` (→ `documentToolOf`) separately in `value`, `title` and `render`, so a sort runs it several times per comparison. LIM-267 allows up to 20,000 rows per query. | Wrap `lead` in `useMemo` in `ValidationDocumentsTable` (and compute `toolOf(item)` once per row), or drop `lead`/`more` from the dependency list and key the memo on a stable id. | High (identity instability is certain from the code; the user-visible lag depends on row count — not measured) |
| CR-S08-07 | Improvement | Medium | `src/csv.ts:4` | `formulaLike` is anchored at position 0, so a cell whose formula character is preceded by whitespace — `" =HYPERLINK(…)"`, `" =cmd"`, `"\n=cmd"` — is not prefixed, and `csvCell` leaves `" =…"` un-quoted because it holds none of `" , \r \n`. Spreadsheet importers that trim leading whitespace of an unquoted field would evaluate it. | `const formulaLike = /^[\t\r=@]|^[+-](?![\d.,\s]*$)/` — `formulaLike.test(' =1+1')` is false. The values come from Azure DevOps fields and from Git-stored page rows, so an attacker controls the leading character. | Test the value with leading whitespace stripped (`/^[\s ]*[\t\r=@+-]/`-style) before deciding to prefix, and keep the original text after the apostrophe. | Low (I did **not** verify that Excel or LibreOffice evaluates `" =cmd"` from an unquoted CSV field; stated as unverified) |
| CR-S08-08 | Improvement | Medium | `src/toolQueries.ts:170-184` | When a 200-id batch read fails for any reason that is not in `stopsAll`, every id of the batch is retried **one request at a time**, sequentially, with no cap and no delay — a throttling response (HTTP 429) or one odd work item turns into hundreds of serial requests per batch and a long unresponsive ↻ Refresh. | `try { await read(batch); continue } catch (failure) { … if (batch.length === 1) {…} } for (const [at, id] of batch.entries()) { try { await read([id]) } catch … }` — `stopsAll = /PAT was rejected\|Access denied\|could not (be )?reach\|sign-in\|Synthetic\|CORS/i` does not match a rate-limit or 5xx message, so those fall into the per-id loop. | Split the failing batch in halves instead of per id, cap the number of single reads, and treat throttling / 5xx as "stops all" (or back off). | Medium (code path traced; depends on the error text Azure returns, which I did not capture) |
| CR-S08-09 | Open Item | Low | `src/xlsx.ts:32-56` | The zip reader ignores Zip64 and takes the entry count from a 16-bit field, so a workbook with more than 65,535 parts is read partially and a Zip64 entry (sizes `0xFFFFFFFF`) is reported to the user as "The Excel file is damaged". No bounds check is made on the local-header offset either. | `const count = u16(bytes, end + 10)`; `const size = u32(bytes, at + 20)`; `if (u32(bytes, local) !== 0x04034b50) throw new Error('The Excel file is damaged (zip entry).')`. `u32` past the end reads `undefined` and coerces to 0, so a truncated file yields the "damaged" message rather than a crash — contained, but misleading. | Detect the Zip64 end-of-central-directory locator and say "this workbook uses a format the reader does not support (Zip64)"; cap `count` against the remaining bytes. | High |
| CR-S08-10 | Bug | Low | `src/sharedLists.ts:34` | `who()` replaces the **whole** name with "someone" when it contains `@`, so a legitimate display name written with an at-sign (e.g. `Sam Lee @ QE`) loses the author of a list change in the shared log, which is audit data. | `const who = (value, none = 'unknown') => { const text = clean(value, 200); return !text ? none : text.includes('@') ? 'someone' : text }` | Strip an address-looking token (`\S+@\S+\.\S+`) instead of discarding the name, or keep the name and drop only the matched address. | High |
| CR-S08-11 | Weak Design | Low | `src/xlsx.ts:296`, `src/xlsx.ts:302` | `writeXlsx` accepts `WorkbookSheet \| XlsxSheet` and then casts with `const extra = sheet as XlsxSheet`, a cast that is false for the `WorkbookSheet` half of the union (its `rows` are `string[][]`, and `freeze`/`widths`/`validations` do not exist). It works only because the reads happen to be optional-chained. | `const { rows } = sheet, extra = sheet as XlsxSheet` then `extra.freeze`, `extra.widths?.length`, `extra.validations ?? []`, `(sheet as XlsxSheet).hidden` (line 307). | Narrow with `'validations' in sheet` or normalise the union into one internal shape at the top of the function; no cast needed. | High |
| CR-S08-12 | Improvement | Low | `src/components/SharedListsPanel.tsx:90` | An inline lint suppression for a rule the project does not run (`pnpm lint` is `oxlint`; there is no eslint config in the repo) hides a mount-only effect whose closure captures `list` and `env.patFor`, so a Refresh dialog reopened for another list after a prop change would read the stale source. | `useEffect(() => { if (refresh && list) void Promise.resolve().then(() => readTeam(list.source)) }, []) // eslint-disable-line react-hooks/exhaustive-deps` — `pnpm lint` reports **no** diagnostic for any file of this slice, so the comment suppresses nothing. | Drop the dead comment and key the dialog by `list.id` (React `key`) so the mount effect is honest, or list the real dependencies. | High |
| CR-S08-13 | Improvement | Low | `src/download.ts:5-12` | `saveBlob` revokes the object URL in the same synchronous turn as `anchor.click()` and never attaches the anchor to the document — a pattern that silently drops the download on engines that start the fetch asynchronously. The app ships as a web app as well as Electron/Chromium. | `anchor.click(); URL.revokeObjectURL(url)` with no `document.body.appendChild(anchor)` and no `setTimeout`. | Append the anchor, click, remove it, and revoke in a `setTimeout(…, 0)` / `requestAnimationFrame`. | Low (works in Chromium; I did not test another engine) |
| CR-S08-14 | Improvement | Low | `src/components/QueryView.tsx:27` | A one-time migration writes to `localStorage` **during render**, inside a `useState` initializer, which React may invoke twice (StrictMode, the React Compiler) and which makes rendering impure. | `useState(() => { const id = \`query:${name}\`, current = readLayout(id); … if (hidden.length \|\| order.length) saveLayout(id, {…}) })` | Move the migration into a `useEffect` (or a module-level once-per-view guard) so render stays pure. | High |
| CR-S08-15 | Improvement | Low | `src/xlsx.ts:99-103` | Attribute names taken from an untrusted workbook are used as keys of a plain object (`[\w:.-]+` allows `__proto__`, `constructor`). Nothing is exploitable today — the `__proto__` setter ignores a string assignment and every read is a known literal key — but the pattern is one refactor away from a real prototype hazard. | `const found: Record<string, string> = {}; for (const match of tag.matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"\|'([^']*)')/g)) found[match[1]] = unescapeXml(…)` | Use `Object.create(null)` or a `Map`, and read with `Object.hasOwn`. | High |
| CR-S08-16 | Improvement | Low | `src/csv.ts:6` vs `src/xlsx.ts:196-198` | `csvCell` quotes a cell only for `"`, `,`, `\r`, `\n`, so an embedded **tab** is written bare, while the app's own `readCsv` auto-detects a tab delimiter from the first line: a header cell containing tabs makes an exported CSV re-import with the wrong columns. | Writer: `/[",\r\n]/.test(text) ? '"'+…+'"' : text`. Reader: `const delimiter = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0]`. | Add `\t` (and `;`) to the quoting test in `csvCell`, or fix the detection as in CR-S08-04. | High |

### Re-checked entries of `docs/KNOWN-ISSUES.md` / `docs/CODE-REVIEW-BACKLOG.md`

- **KB-01 / PT-01** (Windchill CSV header written without neutralising) — **confirmed fixed**: `windchillViews.ts:101`
  passes the header through `csvCell`, and `tableDefaults.tableCsv:66` does the same for every shared table export.
- **KB-04** (xlsx reader padding / zip inflation) — **confirmed fixed** for the stated attack: per-entry and total
  inflate caps (`xlsx.ts:15-24,49-53`), `maxSheetRows/Columns/Cells` with padded cells counted (`xlsx.ts:133-164`).
  Residual gap: Zip64 and the 16-bit entry count (CR-S08-09), which the entry does not claim to cover.
- **SM-12** (`docs/SECURITY-ASSESSMENT.md`: "every CSV export neutralises formula-like cells and the header row")
  — **matches the code** for every export path I traced; the two residual gaps are CR-S08-07 and CR-S08-16.
- **LIM-267** (a custom query is read in full up to 20,000 items) — relevant to CR-S08-06, which is what makes the
  repeated sort matter.
- `docs/CODE-REVIEW-BACKLOG.md` — the only row mentioning anything in this slice's vocabulary is CR-PB-13
  (MON-14's retired behavioural test), which belongs to another slice; **no backlog row touches S08**.
- The code comments of this slice agree with the code everywhere I checked, except `src/formula.ts:3`
  ("a missing figure gives blank") which CR-S08-05 contradicts.

## 4. Other questions from the brief, answered

- **WIQL escaping.** Nothing in this slice *builds* WIQL. `queryView.queryLayout` only **parses** a stored query's
  `SELECT` / `ORDER BY` for column layout (and CR-S08-01 is its one defect); `toolQueries.selectColumns:190-194`
  calls it. The query text itself is validated outside the slice (`src/wiqlQuery.ts` via
  `src/pageType.ts:98-101`, with `maxWiqlText` and a key whitelist at `pageType.ts:83`), and
  `src/azureQuerySources.ts:264` records that the desktop proxy accepts only
  `SELECT [System.Id] FROM WorkItems | WorkItemLinks`. The one WIQL string built from user values that I saw,
  `src/azureRead.ts:122`, uses a `literal()` escaper — out of slice, not reviewed in depth.
- **Writes to on-prem / PAT leakage.** No write path in this slice. `toolQueries.fetchParentTitles:153-167` reads
  through the shared `items` (workitemsbatch) operation only, trims the PAT into the request and never logs it;
  failures are reduced to text through `readableError` and truncated to 300 characters. `sharedLists`/`useSharedLists`
  write only `shared-lists.json` (names, identity GUIDs, timestamps, log) — `listOut` (sharedLists.ts:96) is a strict
  whitelist, and the Azure **emails** read during a refresh stay in dialog state (`SharedListsPanel.tsx:73,85,129`)
  and are never part of the serialized file; `who()` additionally blanks an at-sign value (CR-S08-10). No PAT or
  token reaches `localStorage` under the `demand-planning-shared-lists-v1` cache (`useSharedLists.ts:11-13`).
- **Dependencies / build.** `package.json` runtime dependencies are `react` and `react-dom` only — **no**
  third-party xlsx, zip or markdown library, so none of the known `xlsx`/`marked` CVE classes applies; the readers
  and writers in this slice are in-house. No version pin or workflow concern arises from this slice.
- **Types.** `npx tsc -b` is clean. Non-null assertions in this slice are all guarded by a preceding check that I
  verified: `toolQueries.ts:95` (`index.tools.get(id)!` — `signaturesByMonth` is only filled for ids present in
  `byId`), `formula.ts:77` (`args as number[]` after the `some(arg => arg == null)` guard),
  `replaceValues.ts:23,97`, `sharedLists.ts:112,198`, `businessTime.ts:34`, `queryView.ts:66,101`. The only
  misleading cast is CR-S08-11; `download.ts:43,47` (`contents as BlobPart`) is a TS-lib workaround, harmless.

## 5. Not covered

- Runtime proof of CR-S08-01 inside the app (I reproduced the failing expressions in isolated Node, not through the
  React tree) and whether an error boundary higher up turns the blank page into a notice — I read the call sites'
  lines, not every enclosing component.
- Whether Excel / LibreOffice actually evaluate `" =cmd"` from an unquoted CSV field (CR-S08-07): no spreadsheet
  available here; stated as unverified.
- The behaviour of `src/download.ts`'s anchor pattern on non-Chromium engines (CR-S08-13).
- Bundle size and real timings: I did not run `pnpm build:web` or profile `pnpm test:e2e`, so the performance
  findings are complexity arguments, not measurements.
- Modules this slice depends on but that belong to other slices, judged only where they answer a question above:
  `src/wiqlQuery.ts`, `src/bulkUpload.ts`, `src/onDemand.ts`, `src/useGitStorage.ts`, `src/gitSaveQueue.ts`,
  `src/azureRead.ts`, `src/components/DataTable.tsx`, `src/tableDefaults.ts`.
