# S08 — Query tables, tool queries, shared lists, formulas, file formats — Tester (TST)

Role: independent review team, Tester. Read-only. Nothing under `/home/user/Test` was modified.
Unit tests of the slice were executed read-only (`node --test --experimental-strip-types`, 83/83 pass);
behaviour claims below were verified with probe scripts in
`/tmp/claude-0/s/308997833259/scratchpad/s08/` (probe.mjs, xlsx-probe.mjs, misc.mjs) that import the real
modules without changing them. The E2E suite was not run (instructed).

## 1. Coverage list

Source (26 files):

| File | Read |
|---|---|
| `src/queryView.ts` (207) | read in full |
| `src/components/QueryView.tsx` (70) | read in full |
| `src/pages/QueryTablePage.tsx` (205) | read in full |
| `src/toolQueries.ts` (242) | read in full |
| `src/components/ToolQueriesPanel.tsx` (55) | read in full |
| `src/components/ToolQueriesView.tsx` (46) | read in full |
| `src/sharedLists.ts` (273) | read in full |
| `src/useSharedLists.ts` (55) | read in full |
| `src/components/SharedListsPanel.tsx` (169) | read in full |
| `src/formula.ts` (126) | read in full |
| `src/components/FormulaBar.tsx` (37) | read in full |
| `src/replaceValues.ts` (108) | read in full |
| `src/components/ReplaceDialog.tsx` (89) | read in full |
| `src/format.ts` (47) | read in full |
| `src/csv.ts` (6) | read in full |
| `src/download.ts` (52) | read in full |
| `src/fileNames.ts` (7) | read in full |
| `src/exportNote.ts` (7) | read in full |
| `src/xlsx.ts` (312) | read in full |
| `src/markdown.ts` (130) | read in full |
| `src/components/Markdown.tsx` (37) | read in full |
| `src/monthMath.ts` (6) | read in full |
| `src/businessTime.ts` (39) | read in full |
| `src/regionalHolidays.ts` (66) | read in full |
| `src/components/StartFromFileDialog.tsx` (96) | read in full |
| `src/startFromFile.ts` (171) | read in full |

Tests (13 files):

`tests/query-view.test.mjs` (132) — read in full · `tests/tool-queries.test.mjs` (312) — read in full ·
`tests/shared-lists.test.mjs` (270) — read in full · `tests/formula.test.mjs` (31) — read in full ·
`tests/replace-values.test.mjs` (90) — read in full · `tests/format.test.mjs` (49) — read in full ·
`tests/markdown.test.mjs` (83) — read in full · `tests/business-time.test.mjs` (90) — read in full ·
`tests/regional-holidays.test.mjs` (67) — read in full · `tests/start-from-file.test.mjs` (197) — read in full ·
`e2e/query-table-pages.e2e.mjs` (302) — read in full · `e2e/builtin-lists.e2e.mjs` (249) — read in full ·
`e2e/replace-values.e2e.mjs` (96) — read in full.

Also read (needed to judge coverage of slice modules, not part of the slice): the relevant lines of
`tests/bulk-upload.test.mjs`, `tests/table-defaults.test.mjs`, `tests/pulse-check.test.mjs`,
`tests/theme.test.mjs`, `tests/on-demand.test.mjs`, `docs/KNOWN-ISSUES.md`, `docs/CODE-REVIEW-BACKLOG.md`,
`docs/TEST-PLAN.md`, `docs/SECURITY-ASSESSMENT.md`, `docs/SOFTWARE-COMPONENTS.md`.

## 2. Function-to-test map

"none" = no test anywhere in `tests/` or `e2e/` reaches it (checked with `git grep` over both folders).

### `src/formula.ts`
| Export / branch | Proven by |
|---|---|
| `tokenize` — figure, number, word, 2-char op, 1-char op | indirectly, `formula.test.mjs` both tests |
| `tokenize` — `maxFormulaLength` | `formula.test.mjs:28` |
| `tokenize` — illegal char | `formula.test.mjs:26` |
| `tokenize` — `A [ has no closing ]` | **none** (probe: `'=[Absence'` → that error) |
| `evaluateFormula` `+ - * /` | `formula.test.mjs:8,11,13,14` |
| precedence (`a + b * c`, brackets) | **none** (only one fixed v4 formula; no `1+2*3` case) |
| left-associativity of `-` and `/` | **none** |
| unary `-` | `formula.test.mjs:13` · unary `+` | **none** |
| comparison `>` | `formula.test.mjs:12` · `<`, `>=`, `<=`, `=`, `<>` | **none** |
| `MAX`/`MIN` 2 args | `formula.test.mjs:11` · 3+ args, "needs at least 2 parts", null-arg → blank | **none** |
| `ROUND` 2 args | `formula.test.mjs:11` · "needs 2 parts", blank digits | **none** (blank digits silently = 0) |
| `IF` 3 args, true branch | `formula.test.mjs:12` · else branch, blank condition | **none** (see TST-S08-03) |
| division by 0 | `formula.test.mjs:14` · division by `-0` | **none** |
| missing figure → blank | `formula.test.mjs:15` |
| `finite()` (non-finite → blank) | **none** |
| `The formula ends too early.` / `Expected “(”` / `A ) has no opening (` (trailing) | **none** / **none** / `:22` |
| `checkFormula` ok + error | `formula.test.mjs:29,20-28` |
| `formulaFromParts` with standardHours=true | `formula.test.mjs:30` · empty `top` → `(0)`, standardHours=false | **none** |
| deep nesting | **none** (probe: 300 levels fine) |
| `FormulaBar.tsx` (insert at caret, caret restore, Clear, maxLength) | **none** — no unit test, no E2E |

### `src/monthMath.ts`
| Export | Proven by |
|---|---|
| `previousMonth` month 2-12 / January | `tests/pulse-check.test.mjs:9-10` (two cases, via `pulseCheck.ts` re-export) — no test file of its own |
| invalid input (`''`, `'2026'`, `'2026-13'`, `'abc'`) | **none** (probe: `''` → `"0-NaN"`, `'2026-13'` → `"2026-12"`) |

### `src/businessTime.ts`
| Export | Proven by |
|---|---|
| `businessTimeZone` | `business-time.test.mjs:16` |
| `utcToday` month boundary | `:17-18` · invalid date | **none** (probe: throws `RangeError`) |
| `utcDateOf` plain date / timestamp / '' / undefined / non-date | `:26-27` · impossible day `2026-02-31` | **none** (returns it unchanged) |
| `utcMonthKey` timestamp, offset, epoch ms, plain date, month, non-date, default now | `:19-25` · `'2026-13'` | **none** (returns `"2026-13"`) |
| `utcMonthLabel` Dec/Jan boundary | `:28-29` · invalid date | **none** (probe: throws `TypeError`) |
| `endOfUtcDay` | `:30` · malformed date | **none** (probe: throws `RangeError`) |
| non-UTC host zones (Auckland / LA / Kolkata) | `:79-90` — strong |
| leap years / DST | not applicable: all arithmetic is UTC-instant based; no local-calendar arithmetic in this file |

### `src/regionalHolidays.ts`
(Note: this file is **not** a holiday calendar — it reads holiday month Tasks from Azure DevOps, so
"holiday on a weekend" / "unknown region" are not concepts of this module. Region scope is.)

| Export / branch | Proven by |
|---|---|
| `holidayName` leading month / trailing month | `regional-holidays.test.mjs:30-31` · blank title → `''` | **none** |
| `holidaysFor` region match / everyone / other region / no region / Removed state | `:21-29` |
| `holidaysFor` CAP-60 hours order (completed → estimate → hoursPerDay) | `:64` (completed, estimate); `hoursPerDay` fallback | **none** |
| `holidaysFor` parent-chain guard (8 levels, cycle) | **none** |
| `holidayEditBlock` all 5 branches | `:36-43` — complete |
| `holidayEffort` 4 combinations | `:47-50` — complete |
| `holidayHoursOf` blank / <0 / >1000 / NaN / rounding | `:51-56` · exactly `1000`, `'1e3'` | **none** (both accepted) |

### `src/csv.ts`, `src/xlsx.ts`, `src/download.ts`, `src/fileNames.ts`, `src/exportNote.ts`
| Export / branch | Proven by |
|---|---|
| `csvSafe` / `csvCell` — `=`, `@`, `+text`, `-text`, `-3`, `+1.5`, comma, null | `query-view.test.mjs:116-118` (one place only) |
| `csvSafe` — leading tab / CR, leading space then `=`, value that is only `-`, number/boolean input | **none** |
| neutralising on the `tableCsv` path | `tests/table-defaults.test.mjs:33`, `tests/on-demand.test.mjs:64` |
| neutralising on the `viewCsv` path | `query-view.test.mjs:121` |
| neutralising on `download.ts`'s own `quote` (`download.ts:14`) | **none** — nothing imports `download.ts` in tests/e2e |
| neutralising on the `.xlsx` path (`writeXlsx` inlineStr) | **none** asserted (safe by cell type, but unproven) |
| `unzip` / `zip` / `zipBytes` / `crc32` | `bulk-upload.test.mjs`, `pptx-template.test.mjs`, `builtin-lists.e2e.mjs:209` |
| `maxInflatedBytes`, all-entry cap, `maxSheetRows/Columns/Cells`, `tooLarge()` | **none** (see TST-S08-02) |
| `readXlsx` shared/inline/str/bool/number/date cells, rels, sheet names | `bulk-upload.test.mjs:72,124`, `table-defaults.test.mjs:44` |
| `excelDate` | **none** directly; serial 60, `date1904`, pre-1900 | **none** |
| `numberText` precision | **none** (probe: 17-digit integer corrupted, 1e21 → `"1e+21"`) |
| `readCsv` `,`/`;`/`\t`, quotes, CRLF, BOM | `start-from-file.test.mjs:139`, `bulk-upload.test.mjs:283` |
| `readCsv` delimiter detection with quoted first cell / newline in quoted header | **none** (bug, TST-S08-05) |
| `columnLetter` | A–C only (`start-from-file.test.mjs:66`); ≥ 'AA' | **none** |
| `sheetName` (invalid chars, 31-char cut, case-insensitive dedupe) | **none** |
| `inlineList` (comma, 255 limit, empty, quote doubling) | `bulk-upload.test.mjs:105-112` |
| `sheetRef`, `excelSerial` | `bulk-upload.test.mjs:110`, `table-defaults.test.mjs:4` |
| `writeXlsx` validations / hidden / freeze / widths / headerMarks | `bulk-upload.test.mjs:38-66` |
| `escapeXml` dropping control chars | **none** |
| `exportEffortCsv`, `exportStateJson`, `downloadCsv`, `downloadMarkdown`, `downloadXlsx`, `downloadPptx`, `downloadJson` | **none** (7 of 7) |
| `packTemplateFile`, `piFormFile` | asserted indirectly in other suites · `windchillAnalysisFolder`, `dashboardFolder`, `dashboardPath` | **none** |
| `ExportNoteContext`, `sampleExportNote` | **none** |

### `src/markdown.ts` / `src/components/Markdown.tsx`
| Export / branch | Proven by |
|---|---|
| `slug`, duplicate heading ids | `markdown.test.mjs:7-9` |
| `tableCells` escaped bar, short rows | `:12-17` |
| `parseMarkdown` headings, rule, table, list, paragraph, video | `:7,14,21,31,77-82` |
| nested + mixed lists, continuation lines | `:20-28` |
| `parseInline` code/strong/em/link/image, non-matches | `:36-43,73-76` |
| `videoLine` attribute allowlist, refusals | `:81-82` |
| `linkTarget` doc/anchor/external/none (`javascript:`, `http:`) | `:45-53` |
| every bundled doc parses, anchors exist | `:55-71` (strong) |
| `plainText` | indirectly via `slug` |
| `Markdown.tsx` (rendering, `media()` refusal of an unknown image/video, external `rel=noreferrer`, heading level cap, table fallback) | **none** |

### `src/queryView.ts`
| Export / branch | Proven by |
|---|---|
| `queryLayout` SELECT/ORDER BY, brackets, case, display names, suffix match, unresolved, ID-only default | `query-view.test.mjs:9-55,82-90` (strong) |
| `queryLayout` `WorkItemLinks` + `MODE (…)` | **none** |
| ORDER BY entry that resolves to nothing (silently dropped, never reported) | **none** |
| `pickFields` identities, case, suffix, ambiguity | `:17,58,88-89` · object without displayName/uniqueName → `JSON.stringify` | **none** |
| `cellValue` fields / standard / lower-case / unknown | `:19,59` |
| `withReleaseColumns` insert / no release | `:67,69` · no `System.Id` column | **none** |
| `columnName` 3 forms | `:20` |
| `formatCell` date / bool / blank / HTML / plain `<` | `:21,94-97` · number, `0` | **none** |
| `htmlToText` script/style, unclosed, entities, linearity | `:92-98,125-131` (strong) |
| `sortItems` one key asc/desc, blanks last, empty order | `:26-28` · two or more keys | **none** |
| `viewSummary` counts, overdue, changedThisWeek | `:37-39` · closed-state list, week boundary | partial |
| `viewCsv` incl. extra column | `:40,111,121` |
| `visibleColumns`, `hiddenColumnsKey` | `:73-80` |
| `orderColumns`, `moveColumnTo`, `moveColumnBy` | `:100-109` · `moveColumnBy` with an unknown ref | **none** |
| `columnOrderKey`, `extraColumnRef` | `:101` (used) |
| `QueryView.tsx` (filters, chips, search over computed columns, legacy layout carry-over, empty state) | **none** (no component test; `query-table-pages.e2e.mjs` covers `QueryTablePage`, not `QueryView`) |

### `src/toolQueries.ts`
| Export / branch | Proven by |
|---|---|
| `completionDateOf` ChangedDate, custom field, case | `tool-queries.test.mjs:48,56` · CreatedDate, ClosedDate, `read` callback, invalid day | **none** |
| `toolLabel` from naming pattern / Title | indirectly `:45` · `#id` for a blank title | **none** |
| `toolQueryIndex` tools, months, signatures, unlinked, parent column, 20k scale | `:41-92` (strong) · duplicate tool id (LIM-81) | **none** (probe: second row dropped) |
| `toolMonthReport` completed/supported/listed/unlinkedSigned/signedDocuments | `:45-80,175-185` |
| `completionFieldOptions` with columns + items | `:58` · `undefined` columns, "first value is a date" branch | **none** / **none** |
| `documentToolOf` / `parentToolOf` all 5 outcomes | `:157-173` |
| `parentIdsToRead` | `:160` |
| `fetchParentTitles` batching, per-id retry, stop-all, no PAT, empty, 450 ids | `:187-214` (strong) · ids ≤ 0 filtered, `Not found` mapping | partial |
| `selectColumns` with wiql / `''` | `:216-225` · `undefined` wiql | **none** |
| `toolMonthStatus` report + supportedKeys paths, blank rows, no entries | `:264-312` |
| `statusText`, `statusLabelOf` | `:275` |
| `ToolQueriesPanel.tsx`, `ToolQueriesView.tsx` | **none** (no unit test, no E2E) |

### `src/sharedLists.ts` / `src/useSharedLists.ts` / `src/components/SharedListsPanel.tsx`
| Export / branch | Proven by |
|---|---|
| `parseSharedLists` happy, bad JSON, wrong kind, bad id, bad source, duplicate | `shared-lists.test.mjs:30-40` · `maxLists` exceeded | **none** |
| `cleanItems` GUID/case/dupes/email/blank | `:35` · >1000 cut | **none** |
| `parseLog` (bad entries, duplicate ids, 50-entry cut, 20-name cut, `who()` email → "someone" in a log) | **none** directly |
| `cleanSource` https-only, credentials refused | `:39,42` |
| `serializeSharedLists` round trip + self-check | `:30-32` |
| `mergeSharedListsText` normal merge, both-refreshed | `:71-84` · unparsable mine/theirs → `mineText`, re-serialise failure fallback | **none** |
| `diffItems`, `diffEmpty` | `:51-59` |
| `refreshList`, `createList`, `editList` (incl. unchanged) | `:60-68` |
| `newListId` dedupe | `:48` · symbols-only name → `'list'` | **none** |
| `listNameProblem` blank / taken | `:47` · `maxLists` branch | **none** |
| `upsertSharedList`, `sourceLabel`, `sourceConfig` cloud + on-prem | `:43-45,73` |
| `serverPatKey` | **none** |
| `labelledItems` twin disambiguation incl. growing prefix | `:260` |
| `listCatalog`, `attachLists`, `resolveLists`, `listUsage`, `notInList` | `:86-130` (strong) |
| `ownsAPage` page / group / not / group closed | `:228-231` |
| `listsBlock` all 8 branches | `:216-226` |
| `removeListBlock` readOnly / right / in use / ok | `:219-221` · `viewingAs` branch | **none** |
| `useSharedLists.ts` (cache read/write, scope change, error keep, save → job) | **none** (no test; `builtin-lists.e2e.mjs` exercises it through the UI but asserts Git contents, not the localStorage cache or the stale-scope rule) |
| `SharedListsPanel.tsx` | `builtin-lists.e2e.mjs` (create, refresh diff, log, read-only, co-owner) — strong; Remove dialog and Edit… | **none** |

### `src/replaceValues.ts` / `src/components/ReplaceDialog.tsx`
| Export / branch | Proven by |
|---|---|
| `sameValue` / `normalValue` incl. empty find, inner spaces | `replace-values.test.mjs:14-21` |
| `distinctValues` merge + order | `:24-26` · tie-break spelling, numeric sort | partial |
| `replaceableTypes` / `replaceableColumns` | `:71` |
| `replacedValue` text + multi (dedupe, no-change) | `:56,69` |
| `replaceError` number column, blank find, blank to, dropdown option, built-in list | `:73-77`, `shared-lists.test.mjs:155-156` · `maxReplaceValue`, `undefined` column | **none** |
| `onDemandReplacePlan` locked, hidden, labels | `:49-52` · default label (row without a key) | **none** |
| `applyOnDemandReplace` log entry, refs, row files | `:53-64,80-90` · no `by` → `'unknown'` | **none** |
| `onDemandReplaceCommit` plural | `:64` (2 rows only; 1-row form untested) |
| `ReplaceDialog.tsx` | `replace-values.e2e.mjs`, `builtin-lists.e2e.mjs:186-202` (preview, refusal, save) — good; "Another value (type it)…" path | **none** |

### `src/startFromFile.ts` / `src/components/StartFromFileDialog.tsx`
| Export / branch | Proven by |
|---|---|
| `suggestType` number/date/currency/longtext/dropdown/text, mixed, leading zeros, thresholds | `start-from-file.test.mjs:21-50` (strong) |
| `optionsFrom` incl. multi split | `:49` · `maxOptions` cut | **none** |
| `fileColumns` header find, unnamed, duplicates, Row ID, 60-column refusal, empty | `:60-73` |
| `startDrafts`, `retype`, `typeDetail` | `:75-95` |
| `startError` Row ID, duplicates, blank, no options | `:91-94` |
| `withNewColumns` incl. taken-meanwhile throw | `:122,134` |
| `renamedSheet` | indirectly via `planWithColumns` · `header < 0` | **none** |
| `planWithColumns` plan, errors, neutralising, limit | `:98-113` |
| `unknownColumns` incl. ID handling | `:160-164` · `start < 0` | **none** |
| `headerRow`, `startCommit` | `:71,128` |
| `fullSizeFrom` | `:72` — `assert.equal(fullSizeFrom, 12)` only (tautology, see TST-S08-09) |
| `StartFromFileDialog.tsx` | **none** (no unit test, no E2E) |

## 3. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| TST-S08-01 | Bug | High | `src/xlsx.ts:128`, `src/xlsx.ts:289` | An export→re-upload round trip of a number silently changes it: `numberText` rounds every numeric cell to 15 significant digits and lets JavaScript's exponent form through. A 17-digit value (an Azure DevOps-style id, an order number) comes back changed; a very large value comes back as `"1e+21"`, which the Number-column check then rejects. No test asserts numeric round-trip fidelity. | `const numberText = (raw) => { const value = Number(raw); return Number.isFinite(value) ? String(Number(value.toPrecision(15))) : raw }`. Probe `readXlsx(writeXlsx([{name:'S',rows:[[1e21, 12345678901234567]]}]))` → `["1e+21","12345678901234600"]`. `"1e+21"` fails `numberPattern` (`src/startFromFile.ts:23`) and `moneyPattern`, so a re-upload reports "is not a number". | Add `tests/xlsx.test.mjs` "a written workbook reads back byte-equal for text and numbers": write `['plain','=1+1','a,b','say "hi"','line1\nline2','0123','日本語 çé', 12345678901234567, 1e21, -0.5]`, read it back, `assert.deepEqual` to the source values as strings. Keep integers exact (write them as inline strings, or compare with `String(raw)` when `Number.isSafeInteger`) and never emit exponent form. | High |
| TST-S08-02 | Open Item | High | `src/xlsx.ts:15-16,24,49-53,133-134,142,149,158,161` | The whole KB-04 denial-of-service guard of the Excel reader — `maxInflatedBytes`, the cumulative all-entries cap, `maxSheetRows`/`maxSheetColumns`/`maxSheetCells` and `tooLarge()` — has **no test anywhere**. `docs/KNOWN-ISSUES.md` KB-04 and `docs/SECURITY-ASSESSMENT.md` SM-26 both claim "unit test in TC-QEM-01", but `docs/TEST-PLAN.md:2077` marks TC-QEM-01 *(Retired)* and its test file `tests/qe-mapping.test.mjs` does not exist. A security control is asserted as verified while nothing exercises it. | `git grep -n "maxSheetCells\|maxSheetRows\|maxSheetColumns\|maxInflatedBytes" -- tests e2e` → no match; `git grep -n "too large to read in the browser\|too large or damaged" -- tests e2e` → no match; `ls tests/qe-mapping.test.mjs` → No such file. | Add `tests/xlsx-limits.test.mjs`: (a) a hand-built sheet XML with `<row r="2000000">` and with `<c r="XFE1">` → `readXlsx` rejects with the "beyond Excel's limits" message; (b) a sheet whose cells pad past `maxSheetCells` → rejected; (c) two deflate entries each just under `maxInflatedBytes` → rejected by the cumulative cap. Then correct KB-04 and SM-26 to cite the new case, or mark the control unverified. | High |
| TST-S08-03 | Bug | High | `src/formula.ts:73` (rule stated at `src/formula.ts:2-3`) | `IF` breaks blank propagation: when the test contains a figure with no value, `compare()` returns `null`, `null` is falsy, and `IF` silently returns the **else** branch instead of blank. The module's own rule is "a division by 0 or a missing figure gives blank (null), not an error". A profile formula such as `=IF([Standard Hours] > 0, [Standard Hours], [Funded Hours])` therefore reports a confident wrong utilization for a person whose figure is missing, instead of a blank cell. `formula.test.mjs` tests `IF` only with a figure that has a value (`:12`), so the bug is invisible. | `if (name === 'IF') { … return args[0] ? args[1] : args[2] }` — no null check, unlike `MAX`/`MIN` at `:76` and `ROUND` at `:74`. Probe: values without `Standard Hours`; `evaluateFormula('=IF([Standard Hours] > 0, 1, 2)', v).value` → `2` (expected `null`); `'=IF([Standard Hours], 1, 2)'` → `2`. | Return `null` when `args[0] == null` (and decide explicitly whether a blank branch value is blank). Add to `formula.test.mjs`: `assert.equal(evaluateFormula('=IF([Standard Hours] > 0, 1, 2)', values).value, null, 'a blank figure in the test gives blank')` and the same for `IF([Standard Hours], …)`. | High |
| TST-S08-04 | Open Item | High | `src/download.ts:1-52` (esp. `:14`, `:16-26`) | `src/download.ts` has **zero** tests: no file in `tests/` or `e2e/` imports it, so all 7 exports are unproven — including its **own second copy** of the CSV quoting rule (`quote` = `csvSafe` + quote doubling, `:14`) used by `exportEffortCsv`. The slice's formula-injection guard is therefore asserted on three of four write paths and not on the one that builds a CSV by hand. | `git grep -ln "exportEffortCsv\|exportStateJson\|downloadCsv\|downloadMarkdown\|downloadXlsx\|downloadPptx\|downloadJson" -- tests e2e` → no match. `const quote = (value) => `"${csvSafe(value).replaceAll('"','""')}"`` at `download.ts:14`, used only by `exportEffortCsv`. | Split the text building out of the DOM call (e.g. `effortCsvText(state, month)`) and add `tests/download.test.mjs` asserting: a value `=cmd` is exported as `"'=cmd"`, a value with a comma and a quote survives a `readCsv` round trip, `exportStateJson` output has no `myViews`, and the file names are the documented ones. | High |
| TST-S08-05 | Bug | Medium | `src/xlsx.ts:195-198` | `readCsv` guesses the delimiter by counting `,`, `;` and tab in the **first physical line, inside quotes included**, and comma wins every tie (stable sort). A semicolon- or tab-separated file whose first cell is a quoted value containing commas is parsed as a single column; a quoted header containing a newline breaks the guess the same way. The upload then reports "no columns" or treats everything as one column. `start-from-file.test.mjs:139` and `bulk-upload.test.mjs:283` use only unquoted headers. | `const first = body.split(/\r?\n/, 1)[0] ?? ''; const count = (char) => first.split(char).length - 1; const delimiter = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0]`. Probe: `readCsv('"a,b,c";"d"\n1;2')` → `[["a,b,c;\"d\""],["1;2"]]` (one column; the `;` delimiter missed). | Count delimiters outside quoted fields (or over the first few logical rows, preferring the delimiter that gives a consistent, >1 column count). Test: `assert.deepEqual(readCsv('"a,b,c";"d"\n1;2'), [['a,b,c','d'],['1','2']])` and the same with a newline inside the quoted header. | High |
| TST-S08-06 | Bug | Medium | `src/download.ts:25` vs `src/download.ts:35` | `downloadCsv` prefixes a UTF-8 BOM (`﻿`), `exportEffortCsv` writes its CSV without one. The same app therefore produces two kinds of CSV: Snapshots → "CSV" mangles non-ASCII names and notes in Excel, every other export does not. Untested on both sides (no test imports the module, TST-S08-04). | `saveBlob([header, ...rows].map(...).join('\r\n'), 'text/csv;charset=utf-8', …)` (no BOM) vs `saveBlob(`﻿${contents}`, 'text/csv;charset=utf-8', filename)`. | Route `exportEffortCsv` through `downloadCsv`. Test: the effort CSV text starts with `﻿` and a row holding `Müller · 日本語` survives a round trip. | High |
| TST-S08-07 | Open Item | Medium | `src/formula.ts:83-108` | The parser's operator table is barely tested although the module is a pure function: `tests/formula.test.mjs` is 31 lines and exercises **one** comparison operator (`>`), no precedence pair, no associativity, no unary `+`, no `MAX`/`MIN` with a blank argument or with one argument, no `ROUND` with a blank digits argument (which silently becomes 0 digits), and none of the parser's "ends too early" / "Expected “(”" / "A [ has no closing ]" messages. Every one of these is reachable from the fx bar, where a user types freely. | `formula.test.mjs` lines 5-31 in full. Probe results for the untested paths: `'=[Project work] < 5'`→0, `'>= '`→1, `'<='`→0, `'='`→1, `'<>'`→0, `'=+[Project work]'`→10, `'=MAX([Project work])'`→"MAX needs at least 2 parts.", `'=ROUND([Project work])'`→"ROUND needs 2 parts…", `'=ROUND([Project work], [Standard Hours])'`→10 (blank digits = 0), `'=[Absence'`→"A [ has no closing ].", `'=MAX[1,2]'`→"Expected “(”.", `'=[Project work] +'`→"The formula ends too early." | Extend `formula.test.mjs` with a table-driven case per operator and per error message: `for (const [text, expected] of cases) assert.equal(evaluateFormula(text, values).value, expected)`, plus `assert.match(error(t), /…/)` for each of the six untested messages, plus `assert.equal(evaluateFormula('=[Project work] + 2 * 3', v).value, 16)` and `'=([Project work] + 2) * 3'` → 36 for precedence. | High |
| TST-S08-08 | Open Item | Medium | `src/format.ts:24-27,44-47`, `tests/format.test.mjs:25`, `tests/business-time.test.mjs:25` | Half of `format.ts` is untested and two of its assertions cannot fail. `pad2`, `plural`, `formatInteger`, `pluralGrouped`, `localTimeZone` and `timeZoneLabel` are reached by no test (`git grep` over `tests` + `e2e`); `monthName` has one case. `assert.match(todayIso(), /^\d{4}-\d{2}-\d{2}$/)` passes for any ISO-shaped string — a `todayIso` returning a hard-coded `'1999-01-01'` would still pass; the same holds for `assert.match(utcMonthKey(), /^\d{4}-\d{2}$/)`. | `git grep -ln "pad2\|pluralGrouped\|formatInteger\|localTimeZone\|timeZoneLabel" -- tests e2e` → no match. `format.test.mjs:25`: `assert.equal(monthName('2026-10'), 'October 2026'); assert.match(todayIso(), /^\d{4}-\d{2}-\d{2}$/)`. | Replace the shape assertions with injected clocks: `assert.equal(todayIso(new Date('2026-12-31T23:30:00Z'), 'Pacific/Auckland'), '2027-01-01')` and `assert.equal(utcMonthKey(new Date('2026-12-31T23:30:00Z')), '2026-12')`. Add cases for `plural(0/1/2, 'row')`, `pluralGrouped(1234,'row')` → `'1,234 rows'`, `pad2(7)`, `formatInteger(1234567)`, `monthName('2026-01')`, and a `localTimeZone()` fallback with `Intl` throwing. | High |
| TST-S08-09 | Weak Test | Medium | `tests/start-from-file.test.mjs:72,44`, `tests/format.test.mjs:8`, `tests/query-view.test.mjs:28` | Assertions that restate the source instead of checking behaviour: `assert.equal(fullSizeFrom, 12)` and `assert.equal(dropdownMaxValues, 10)` only re-read the constant (a wrong constant with the test updated to match still passes, and nothing checks that the pop-up actually goes full size above 12 — `StartFromFileDialog.tsx:70` is untested); `assert.equal(formatHours(1234.5), (1234.5).toLocaleString())` compares the function with a re-implementation of its own tail; `assert.equal(sortItems(rows, []), rows)` asserts identity only. | `assert.equal(fullSizeFrom, 12)` (line 72) with no test of any component that uses it; `assert.equal(dropdownMaxValues, 10)` (line 44). | Keep the constant assertions only as documentation of a contract, and add a behavioural one each: `assert.equal(suggestType(values(10, 2)).type, 'dropdown')` already exists — add `assert.equal(formatHours(1234.5), '1,234.5')` with an explicit expectation, and a component/E2E check that a 13-column file opens the pop-up full size. | High |
| TST-S08-10 | Open Item | Medium | `src/components/Markdown.tsx:1-37` (claim at `src/markdown.ts:4`) | `Markdown.tsx` has no test of any kind. The security claim "no HTML from the documents is ever injected" is proven only at the parser level; nothing asserts that the renderer keeps a refused `<video src>`/image as text (`media()` returning `undefined`), that an external link gets `target="_blank" rel="noreferrer"`, that a `linkTarget` of `none` renders as plain text rather than a link, or that heading levels are capped at `h6`. `markdown.test.mjs:82` checks only `block.kind === 'paragraph'` for `<video src="a.webm"><script>x()</script></video>` — it does not check what is rendered for that paragraph. | `git grep -ln "components/Markdown" -- tests e2e` → no match. `markdown.test.mjs:82`: `assert.equal(parseMarkdown(line)[0].kind, 'paragraph', line)`. | Add a render test (jsdom or a small element-tree walk) asserting: a `javascript:` link renders as text with no `<a>`; an https link has `rel="noreferrer"`; an image whose path `media()` does not resolve renders `[alt text]`; `# … ######` map to `h2…h6`; a paragraph containing `<script>` renders its text, never an element. | High |
| TST-S08-11 | Open Item | Medium | `src/businessTime.ts:16,28,33,39` | The invalid-input paths of the business-time helpers are untested and three of them throw rather than return undefined: `utcToday(new Date('nope'))` throws `RangeError`, `utcMonthLabel(new Date('nope'))` throws `TypeError` (`utcMonthKey(...)!` is `undefined` and `.slice` is called on it), `endOfUtcDay('x')` throws `RangeError` when its `.toISOString()` is used. `utcMonthKey('2026-13')` returns `"2026-13"` and `utcDateOf('2026-02-31')` returns `"2026-02-31"` — the regex checks shape, never validity, so a malformed date from Git or a hand-edited file becomes a month that no page can match. | `export function utcMonthLabel(now = new Date()) { const key = utcMonthKey(now)!; return `${monthNames[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}` }`. Probe outputs: `utcMonthLabel(invalid)` → THROWS TypeError; `utcToday(invalid)` → THROWS RangeError; `endOfUtcDay('x')` → THROWS RangeError; `utcMonthKey('2026-13')` → `"2026-13"`; `utcDateOf('2026-02-31')` → `"2026-02-31"`. | Decide the contract (undefined vs throw) and test it: `assert.equal(utcMonthKey('2026-13'), undefined)`, `assert.equal(utcDateOf('2026-02-31'), undefined)`, `assert.equal(utcMonthLabel(new Date('nope')), '—')` (or `assert.throws` if throwing is intended, so callers are forced to guard). | High |
| TST-S08-12 | Open Item | Medium | `src/monthMath.ts:3-6` | `previousMonth` — used by `App.tsx:510` for the Monthly pack month and by Pulse Check — has no test file of its own and only two happy cases elsewhere (`tests/pulse-check.test.mjs:9-10`). Garbage in produces a plausible-looking month key out: `previousMonth('')` → `"0-NaN"`, `previousMonth('abc')` → `"NaN-NaN"`, `previousMonth('2026')` → `"2026-NaN"`, and `previousMonth('2026-13')` → `"2026-12"` (an invalid month silently becomes a valid one). | `const [year, number] = month.split('-').map(Number); return number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, '0')}`` — no validation. Probe output as above. | Add `tests/month-math.test.mjs`: `'2026-03'`→`'2026-02'`, `'2026-01'`→`'2025-12'`, `'2000-01'`→`'1999-12'`, and the invalid inputs returning a defined, documented result (e.g. the input unchanged or `''`) rather than `NaN` text. | High |
| TST-S08-13 | Open Item | Medium | `src/sharedLists.ts:52-63,81,107-114,267-273,185` | Several refusal and merge paths of the shared-lists file reader are untested, although the file is shared through Git and read strictly for that reason: `parseLog` is never called with bad input (an entry without an id/at/action, a duplicate id, more than `maxLog` entries, more than `maxLogNames` names, an email in `by`), `maxLists` (>50) never throws in a test, `cleanItems` is never given more than `maxItems`, and `mergeSharedListsText`'s three fallbacks (unparsable mine, unparsable theirs, a merge that fails to re-serialise) are never taken. `removeListBlock`'s `viewingAs` branch and `serverPatKey` are untested. | `shared-lists.test.mjs:36-40` covers only the file-level throws; `:71-84` covers only the successful merge. `git grep -n "serverPatKey" -- tests e2e` → no match. | Add to `shared-lists.test.mjs`: a file with 51 lists throws `/more than 50 lists/`; a list whose log holds 60 entries, one with a duplicate id, one with `action: 'deleted'`, one with `by: 'a@b.com'` → 50 entries kept, the bad ones dropped, `by` = `'someone'`; 1,200 items → 1,000 kept; `mergeSharedListsText(base, 'not json', theirs, true)` returns `'not json'` unchanged; `removeListBlock(viewer with viewingAs, …)` matches `/Read only while viewing as/`. | High |
| TST-S08-14 | Open Item | Medium | `src/queryView.ts:54,70,152-155,88-92` | Untested branches of `queryView.ts` that change what a user sees: an `ORDER BY` entry that resolves to nothing is dropped silently and never added to `unresolved` (so the view says the columns are fine while the sort is not the query's), `pickFields` falls back to `JSON.stringify(value)` for an identity-shaped object without `displayName`/`uniqueName` (a raw JSON blob in a cell), `sortItems` is never tested with more than one order key although `queryLayout` produces several, `withReleaseColumns` is never tested without a `System.Id` column (it then inserts at position 0), and `queryLayout` is never given a `WorkItemLinks … MODE (…)` query although `:47` and `:53` are written for one. | `const orderBy = splitList(order).flatMap((part) => { const ref = resolve(part); return ref ? [{ ref, desc: … }] : [] })` — the dropped entry is not reported. Probe: `pickFields({ a: { x: 1 } }, ['a'])` → `{"a":"{\"x\":1}"}`; `sortItems` with two keys works but is unproven. | Add: `queryLayout('SELECT [System.Id], [System.Title] FROM WorkItems ORDER BY [Nope], [System.Id]').unresolved` should contain `'Nope'` (requires a code change) and `orderBy` only the resolved entry; a two-key `sortItems` case; `pickFields` with `{ id: 1 }` asserting the cell is blank, not JSON; a `WorkItemLinks` query with `MODE (Recursive)` returning its SELECT columns. | High |
| TST-S08-15 | Open Item | Medium | `src/components/FormulaBar.tsx`, `src/components/StartFromFileDialog.tsx`, `src/components/ToolQueriesPanel.tsx`, `src/components/ToolQueriesView.tsx`, `src/components/QueryView.tsx`, `src/useSharedLists.ts` | Six user-facing modules of the slice have no test at all — no unit test and no E2E scenario. The fx bar (insert a figure/operator at the caret, the caret restore in `useLayoutEffect`, Clear, the 1,000-character cap), Start from a file (file choice, the refusal notices, the full-size rule, Save to Git), the Tool Validations queries panel (the "no such connection" option, the Changed-Date warning, the read-only reason) and the shared-lists store (the localStorage cache that keeps the lists when Git is unreachable, the stale-`scope` rule at `useSharedLists.ts:30`) are all shipped unproven. | `git grep -ln "FormulaBar\|StartFromFileDialog\|ToolQueriesPanel\|ToolQueriesView\|useSharedLists" -- tests e2e` → no match. `docs/TEST-PLAN.md` cites no case naming them. | Add at least: an E2E for Start from a file (choose a CSV, change one type, save, assert the columns and rows in the fake GitHub), an E2E or unit test for the fx bar (click `[Project work]`, then `÷`, assert the field text and that the status line names the figures), and a unit test for `useSharedLists`' cache (a read failure after a good read keeps the cached file and reports the error). | High |
| TST-S08-16 | Improvement | Medium | `tests/query-view.test.mjs:129-131`, `tests/tool-queries.test.mjs:86-91` | Two unit tests assert wall-clock durations on the machine that runs them (`< 2000 ms` for three ~1 MB rich-text fields, `< 5000 ms` for a 20,000-document index). They are the only proof of the KB-03 and KB-27 linearity fixes, but they fail on a loaded or throttled runner for reasons unrelated to the code, and they pass on a quadratic implementation on a fast machine with smaller input. | `const started = Date.now(); plainText(...); assert.ok(Date.now() - started < 2000, …)`; `assert.ok(performance.now() - started < 5000, 'well under a few seconds')`. | Keep the timing as a smoke guard with a generous bound, and add a scale-ratio assertion that actually proves linearity: measure at n and 4n and assert the ratio is below ~8, or count the work (e.g. instrument the number of characters read) instead of the time. | Medium |
| TST-S08-17 | Open Item | Medium | `e2e/query-table-pages.e2e.mjs:169,277` | Two waits in the query-table E2E are unbounded `for (;;)` loops around `page.waitForResponse(...)`. If the expected `PUT` never happens (the save path broken — exactly the failure the test exists to catch) the test does not fail with a message; it hangs until the suite-level timeout, which at `E2E_CPU_SLOWDOWN=4` makes the whole run look like an infrastructure timeout rather than a product defect. The other two E2E files of the slice use a bounded `until(...)` helper (`replace-values.e2e.mjs:54`, `builtin-lists.e2e.mjs:73`). | `const withChart = await (async () => { for (;;) { const last = owner.writes...at(-1).data; if (last.insights?.length) return last; await page.waitForResponse(...) } })()`. | Use the same bounded `until(..., 'the chart saved to Git')` helper as the other two files (or add a `timeout` to `waitForResponse` and a loop cap), so a missing save fails with a named reason. | High |
| TST-S08-18 | Open Item | Low | `src/xlsx.ts:120-127,217-224,98` | Untested boundaries of the xlsx writer/reader helpers: `excelDate` is never called by any test — serial 60 maps to `1900-02-28`, the same day as serial 59, instead of Excel's fictitious 29 Feb 1900 (any pre-March-1900 serial is therefore ambiguous), `date1904` is never exercised; `columnLetter` is only proven to 'C' (`'Column C'`), never past 'Z'; `sheetName`'s invalid-character replacement, 31-character cut and case-insensitive de-duplication are untested; `escapeXml` silently drops every character below code 32 (a cell holding `\u0001` loses it on export) with no test. | Probe: `excelDate(59)`/`excelDate(60)` → both before `1900-03-01` with 60 → `"1900-02-28"`; `excelDate(45000, true)` → `"2027-03-16"`; `[0,25,26,51,52,701,702].map(columnLetter)` → `A,Z,AA,AZ,BA,ZZ,AAA`; `sheetName('Data[1]:x', used)` → `"Data 1  x"`; control char round trip → `"ab"`. | Add a small table test for `excelDate` (1, 59, 60, 61, 45000, 45000.5, `date1904`), `columnLetter` (0, 25, 26, 701, 702) and `sheetName` (invalid chars, 35-character name, three same names). Decide and document what happens to control characters. | High |
| TST-S08-19 | Open Item | Low | `src/toolQueries.ts:42,50,107-116,190-194,154` | Untested branches of `toolQueries.ts`: the duplicate-tool rule of LIM-81 (`if (byId.has(item.id)) continue` — the second row's data is dropped, which the documents' "same tool counted once" claim depends on), `toolLabel`'s `#<id>` fallback for a blank title, `completionDateOf` via `System.CreatedDate` / `Microsoft.VSTS.Common.ClosedDate` / the `read` callback, `completionFieldOptions(undefined)` and its "first value is a date" branch, `selectColumns(undefined, saved)`, and `fetchParentTitles`' filtering of ids ≤ 0. | Probe: two rows with id 1 → `index.tools.size === 1` and only the first row's month (`2026-10`) is kept; `toolLabel({id:9,title:'   '})` → `"#9"`; `completionFieldOptions(undefined)` → only the Changed Date default. | Add to `tool-queries.test.mjs`: two Tools-query rows with the same id → one tool, counted once, with the first row's completion date (naming LIM-81); a tool with a blank title listed as `#<id>`; `completionDateOf` for Created and Closed Date and for a column read through `fieldReader`; `completionFieldOptions(undefined)` → the default only; `selectColumns(undefined, saved) === saved`. | High |
| TST-S08-20 | Open Item | Low | `src/replaceValues.ts:60,55,68,92` | Untested refusal and default paths of Replace: the `maxReplaceValue` message (a new value over 2,000 characters), `replaceError(undefined, …)` → "Choose a column.", `onDemandReplacePlan`'s default `label` for a row without a key (`row.key ?? row.id`), and `applyOnDemandReplace` without `by` → the log entry says `'unknown'`. The dialog's "Another value (type it)…" branch (`ReplaceDialog.tsx:65`) is covered by no E2E either. | Probe: `replaceError({name:'C',type:'text',options:[]}, 'a', 'x'.repeat(2001))` → "The new value is longer than 2,000 characters."; `replaceError(undefined,'a','b')` → "Choose a column." | Add four one-line assertions to `replace-values.test.mjs` and one E2E step that types a value in "Another value (type it)…" and replaces by it. | High |
| TST-S08-21 | Open Item | Low | `src/regionalHolidays.ts:14,21,31`, `src/startFromFile.ts:36,136,149` | Smaller untested branches: `holidayName('  ')` returns `''` (an empty holiday name — the `|| title.trim()` fallback is also empty) and `holidayName('May 2026 | May 2026')` returns `'May 2026'`; `holidaysFor`'s parent-chain guard (8 levels, a cyclic `parentId`) and its `settings.hoursPerDay` fallback are never reached; `holidayHoursOf('1e3')` is accepted as 1,000 although the message promises "a number from 0 to 1,000"; `optionsFrom`'s `maxOptions` cut, `renamedSheet(…, header < 0, …)` and `unknownColumns` with an empty sheet are untested. | Probe: `holidayName('  ')` → `""`; `holidayName('May 2026 | May 2026')` → `"May 2026"`; `holidayHoursOf('1e3')` → `{hours:1000}`. | Add the three `holidayName` cases, a `holidaysFor` case where a Task's hours come from `hoursPerDay` only, a cyclic-parent case, and `optionsFrom` with `maxOptions + 5` distinct values. | High |
| TST-S08-22 | Improvement | Low | `src/csv.ts:4-6`, `tests/query-view.test.mjs:114-121` | `src/csv.ts` — the one module whose purpose is the formula-injection guard (`docs/SOFTWARE-COMPONENTS.md:278`) — has no test file of its own; its only direct assertions live inside a query-view test. Untested inputs of the guard: a leading tab or CR (the regex covers them, nothing proves it), a leading space before `=` (not neutralised — Excel treats it as text, but the decision is untested), a value that is exactly `-` or `+`, a non-leading tab/CR, and a number or boolean passed in instead of a string. | `const formulaLike = /^[\t\r=@]|^[+-](?![\d.,\s]*$)/`; `query-view.test.mjs:116-118` asserts `=`, `@`, `+cmd`, `-cmd`, `-3`, `+1.5`, a comma and `null` and nothing else. | Move the guard's cases into `tests/csv.test.mjs` with one row per character class (`\t`, `\r`, `=`, `@`, `+`, `-`, `' ='`, `'-'`, `0`, `true`) and keep the query-view test to the `viewCsv` wiring. | High |

### Re-check of `docs/KNOWN-ISSUES.md` and `docs/CODE-REVIEW-BACKLOG.md` entries touching this slice

| Entry | Re-checked result |
|---|---|
| KB-04 (xlsx reader caps) | Code present and correct-looking (`src/xlsx.ts:15,49-53,133-142,158-161`), but the cited test **does not exist** — see TST-S08-02. The row's "unit test in TC-QEM-01" is untrue today. |
| KB-01 (Windchill CSV header through `csvCell`) | `csvCell` exists and is used by the table/CSV writers of this slice; the Windchill path itself is outside the slice. Within the slice the guard holds on `viewCsv`/`tableCsv` but not on `download.ts` — see TST-S08-04. |
| KB-03 (rich text in one linear pass) | Code matches (`src/queryView.ts:112-137`), test exists (`query-view.test.mjs:125-132`) but its proof is a wall-clock bound — see TST-S08-16. |
| KB-72 (one time zone for every month boundary) | Holds in the code (`src/businessTime.ts` all UTC) and is well tested, including three non-UTC host zones. Only the invalid-input paths are untested — TST-S08-11. |
| CR-PB-08, CR-PB-10, CR-PB-11, CR-PB-13 | Do not touch this slice (closure definition, Azure write retries, requirement linkage). CR-P1-06 (SharePoint) does not apply. No backlog item of the 13 maps onto the S08 modules. |

## 4. Counts

By severity: **High 4**, **Medium 13**, **Low 5** — 22 findings. No Critical.

By category: **Bug 4** (TST-S08-01, -03, -05, -06), **Open Item 15**, **Weak Test 1** (TST-S08-09, reported in
the Weak Design/Improvement sense of a test that cannot fail), **Improvement 2** (TST-S08-16, -22).

## 5. Not covered / not verified

- The E2E suite was not executed (instructed): the three E2E files were judged by reading only. Whether
  `e2e/query-table-pages.e2e.mjs` passes at `E2E_CPU_SLOWDOWN=4` is **not verified**; TST-S08-17 is a reading
  of the wait structure, not an observed hang.
- `docs/TEST-PLAN.md` §6/§7 rows were consulted only for the entries named above (TC-QEM-01, TC-NAV-54). I did
  not audit every S08 test-case row against its named test, so other traceability untruths may remain.
- `src/pages/QueryTablePage.tsx` is covered by `e2e/query-table-pages.e2e.mjs` for the saved-query and custom-WIQL
  flows. Its Insights-tab save path, the pending/discard notice, the hide/delete paths and `ChangeQueryDialog`'s
  error branch are partly covered at best; I did not attempt to measure that coverage precisely without running
  the browser.
- Coverage statements are based on `git grep` over `tests/` and `e2e/` plus reading each test in full. A function
  reached only through a long indirect chain in a suite outside the slice could have been missed; where I relied
  on indirect coverage the map says so.
