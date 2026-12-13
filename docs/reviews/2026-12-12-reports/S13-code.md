# Slice S13 — Tool validations, bucket rules, baselines, history — review-code

Checks run: `npx tsc -b` → exit 0, no diagnostics. `pnpm lint` (`oxlint`, the project's linter; there is no
eslint config, so `npx eslint` cannot run) → 15 warnings repository-wide, **none in any file of this slice**.

## 1. Files read

- /home/user/Test/src/toolValidations.ts — read in full (809 lines, in two parts)
- /home/user/Test/src/toolValidationsBasics.ts — read in full
- /home/user/Test/src/useToolValidations.ts — read in full
- /home/user/Test/src/components/ToolValidations.tsx — read in full (952 lines, in two parts)
- /home/user/Test/src/bucketRules.ts — read in full
- /home/user/Test/src/components/BucketRulesPanel.tsx — read in full
- /home/user/Test/src/baseline.ts — read in full
- /home/user/Test/src/components/BaselineRulesEditor.tsx — read in full
- /home/user/Test/src/pages/BaselinesPage.tsx — read in full
- /home/user/Test/src/history.ts — read in full
- /home/user/Test/src/useHistory.ts — read in full
- /home/user/Test/src/components/HistoryPanel.tsx — read in full

Read for evidence outside the slice: `src/pages/AdminPage.tsx:236-255` (bucket-rules writer), `src/store.ts:40-72`
(`store.update`), `src/azureRead.ts:235` (work-item `url`), `src/App.tsx:976` (BaselinesPage props).

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CR-S13-01 | Bug | High | src/pages/BaselinesPage.tsx:40, src/pages/BaselinesPage.tsx:51 (same pattern via src/components/BucketRulesPanel.tsx:40 → src/pages/AdminPage.tsx:244) | Audit entries for baseline-rule and release-scope changes hard-code the actor, so the audit log of a regulated tool always names `u-owner` whoever made the change. | `draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'BaselineRules', … })` and `actor: 'u-owner', action: existing ? 'Re-baseline' : 'Baseline'`. Sequence: any user with `baselines.edit` saves rules or a scope → the entry in Admin → History says `u-owner`. | Pass the signed-in viewer (as the Tool Validations writers do with `env.who`) into the writer and record it as `actor`; never default it. | High |
| CR-S13-02 | Weak Design | High | src/pages/BaselinesPage.tsx:18-19, src/components/BaselineRulesEditor.tsx:10, src/useToolValidations.ts:58-74 and :93-94, src/useHistory.ts:27-32, src/components/BucketRulesPanel.tsx:18 | Permission is enforced only by the component tree; every writer in the slice accepts any caller, and two of them default to *allowed*, i.e. fail **open** against the project's fail-closed rule (CON-101). | `BaselinesPage({ …, canEdit = true })` and `BaselineRulesEditor({ …, readOnly = false })`: a caller that omits the prop gets full edit. `useToolValidations`' `save` writes `git.writeToolValidations(text, message)` with no reference to the `reason` it computes two blocks later (only the automatic merge effect checks `allowed`). `useHistory`'s `save`/`remove` call `git.writeHistory` / `git.removeHistory` with no rights check (`editable` only hides the buttons in HistoryPanel.tsx:115-122). `store.update` (src/store.ts:49-51) applies any mutator. | Check the right inside each writer (`listReason` / the access role) and make the props fail closed (`canEdit` and `readOnly` required, or defaulting to no rights). | High |
| CR-S13-03 | Bug | Medium | src/components/ToolValidations.tsx:645-647 | In `MergeDialog` the `useMemo` around `mergeSource` never holds: `mapping` is a fresh object on every render whenever the mapping is unconfirmed or pre-TVL-34 (`mappingFor` returns `guessMapping(...)` or `{ ...source.mapping, …guessAzureFields(options) }`, src/toolValidations.ts:509-513), so the whole master list is re-merged on every render, and `stampNow()` inside the memo means the `addedAt` finally saved comes from whichever render was last. | `const mapping = mappingFor(source, read.options)` … `const result = useMemo(() => mergeSource(env.store.file, source.id, read.read(mapping), stampNow(), env.who \|\| undefined), [env.store.file, source.id, read, mapping, env.who])`. Trigger: open Merge into master list… on a source whose mapping is still a guess; each keystroke/re-render re-runs `mergeSource` over all tools with a new timestamp. | Memoize `mapping` (`useMemo` on `[source, read.options]`) and compute the `at` stamp once (`useState(stampNow)`) so the previewed and the saved timestamps are the same. | High |
| CR-S13-04 | Bug | Medium | src/components/BaselineRulesEditor.tsx:20 and :35, src/baseline.ts:33 | Save silently discards a rule the user filled in: `normalizeRules` drops any rule with an empty stream name and any second rule for the same stream, and the editor stores the normalized result without telling the user. | `onClick={() => { const next = normalizeRules(draft); onSave(next); setDraft(next); setSaved('Estimation rules saved.') }}` with `if (!stream \|\| seen.has(stream.toLowerCase())) return []`. Trigger: “＋ Custom stream”, fill hours/driver, leave the stream name empty (or type a stream that already has a rule), press Save rules → “Estimation rules saved.” and the row is gone. | Validate the draft before saving (empty / duplicate stream → a `Notice`), and only then normalize. | High |
| CR-S13-05 | Improvement | Medium | src/components/ToolValidations.tsx:95-113, :209-232, :241, :293-296; src/useToolValidations.ts:97 | Work repeated on every render over the whole master list (up to `maxTools = 5000`): the expiry rows and all counters are computed unmemoized on each keystroke of the search box, `bandFor` re-sorts the bands once per row (`sortBands` copies the array, src/toolValidations.ts:213-216), `azureLock`/`sourceNames` run per row, `readSource` is called per source inside `SourcesPanel`'s render (rebuilding `azureFieldOptions` over every fetched work item), and the auto-merge effect serializes the entire file on every render while a merge is pending. | `const all = expiryRows(file.tools, today, days)`, `const count = (key) => all.filter(…).length` (called 7×), `rowClassName={(entry) => bandClass(bandFor(bands, dueOf(entry).due, today))}`, `const read = readSource(source, env.sources)` inside `file.sources.map`, `` const signature = `${fetchedAt}|${tv.serializeToolValidations(state.file).length}|…` ``. | `useMemo` the row lists and counters on `[file.tools, today, days, filter, search]`, sort the bands once per render, memoize `readSource` per source, and derive the signature from the already serialized text instead of re-serializing. | High |
| CR-S13-06 | Improvement | Medium | src/bucketRules.ts:41-48 with src/components/BucketRulesPanel.tsx:22-25 and :29 | Unbounded cache fed by typing: every draft of the bucket-rule words creates a new key in the module-level `titleRegex` map that is never evicted, and each keystroke also re-runs `capacityModel` over every work item of the month twice (saved vs draft). | `const titleRegex = new Map<string, RegExp>()` … `titleRegex.set(key, regex)` (no size limit, no eviction); in the panel `draftRules` is recomputed from the input on every change and `const now = draftRules ? totals(saved) : null, next = draftRules ? totals(draftRules) : null` runs the model each render. | Bound the regex cache (e.g. keep the last N keys) and debounce/memoize the draft preview. | High |
| CR-S13-07 | Weak Design | Medium | src/toolValidations.ts:296-301, :407, :431, :567, :575, :631; src/bucketRules.ts:32-35; src/components/ToolValidations.tsx:550, :590 | Type laundering: values are pushed through `as unknown as` casts so the compiler no longer checks them, including on the serialization path. `azureValuesOf` is fed `ToolEntry` (where `id` is a `number`) and `ToolInput`/raw rows (where it is a `string`) through the same `Loose` cast; it only works because `workItemId` happens to accept both. | `...azureValuesOf(tool as unknown as Loose)` in `toolJson`, `azureValuesOf(known as unknown as Loose)` in `aggregate`, `Object.fromEntries(…) as unknown as BucketRules` in `normalizeBucketRules`, `event.target.value as HighlightColour`. | Give `azureValuesOf` an explicit input type (`{ id?: unknown; usedBy?: unknown; … }`) and drop the double casts; validate the select value against `highlightColours` instead of casting. | High |
| CR-S13-08 | Bug | Low | src/toolValidations.ts:115-121 and :143-148 | Years below 100 are silently mapped into the 20th century by `Date.UTC`, so a validation date like `0050-03-01` passes `isDay` and `addMonths` returns a due date in the 1950s. | `const at = new Date(Date.UTC(Number(match[1]), …))` with only day and month checked back, and `addMonths` → `new Date(Date.UTC(year, month - 1 + months, 1))`. Trigger: `validationDate: "0050-03-01"` in tool-validations.json (or typed in the date field) → `dueOf` → `1952-03-01`. | Require a 4-digit year ≥ 1000 in `isDay` (or use `setUTCFullYear`), and reject the rest with a reason as the other parse errors are. | High |
| CR-S13-09 | Improvement | Low | src/pages/BaselinesPage.tsx:40 and :51 | The audit list of the shared planning data grows without a cap and, unlike `AdminPage`, the baseline writer does not limit the `detail` text, so a long rule list goes in whole. | `draft.audits.unshift({ …, detail: next.map(describeRuleLine).join(' \| ') \|\| 'All rules removed' })` versus `detail: detail.slice(0, 2000)` in src/pages/AdminPage.tsx:244; no `audits.slice` anywhere in `src/`. | Cap the detail text as AdminPage does and trim the audit list to a maximum length when it is written. | High |
| CR-S13-10 | Improvement | Low | src/useToolValidations.ts:26-29 | The whole master list — including the co-owners' e-mail addresses and free-text notes — is cached unencrypted in `localStorage` under a fixed key and is never cleared when Git storage or the scope changes. | `const cacheKey = 'demand-planning-tool-validations-v1'` … `localStorage.setItem(cacheKey, text)`; `remember(null)` is only reachable from the same function. No PAT is involved (checked: nothing in the slice reads or stores a token). | Key the cache by Git scope and clear it when the scope changes or Git storage is disconnected, so one browser profile does not keep another team's list. | High |
| CR-S13-11 | Improvement | Low | src/pages/BaselinesPage.tsx:67 vs :76 | Two different guards on the same action: the Re-baseline button uses `readOnly` (`git.readOnly \|\| !canEdit`) while the expanded scope form is rendered on `!git.readOnly` alone, so the role check is missing on that path. | `{editing === key && !git.readOnly ? <div className="baseline-edit"><ScopeForm … /></div> : null}` versus `render: (row) => … !readOnly && <button …>`. Not reachable today because only the button sets `editing`. | Use `readOnly` in both places. | High |
| CR-S13-12 | Improvement | Low | src/components/HistoryPanel.tsx:75 | A destructive shared-data write (removing the historical hours for everyone) is confirmed with `window.confirm` instead of the project's `Modal` pattern used everywhere else in the slice. | `if (!window.confirm('Remove the historical hours for everyone? …')) return`. | Use the `Modal` + `Actions` pattern as `RemoveDialog` in ToolValidations.tsx does (UI-STANDARDS: one way per component type). | High |
| CR-S13-13 | Improvement | Low | src/components/BaselineRulesEditor.tsx:24 | Rows are keyed by array index, so removing a row re-binds the inputs of every row after it; with controlled inputs the values follow, but focus and the native validation state of the removed row's neighbours do not. | `{draft.map((rule, index) => <tr key={index}>` with a Remove button filtering by position. | Give each draft rule a stable id (as `BandDraft` does in ToolValidations.tsx:519-521). | Medium |

Re-checked documents that touch this slice:
- `docs/KNOWN-ISSUES.md` **LIM-70, LIM-76, LIM-82** (older app versions drop `tabs`, `highlights`, and the four Azure
  fields of a tool): still accurate against the code — `serializeToolValidations` (src/toolValidations.ts:415) writes
  `tabs` only when non-empty and `highlights` only when present, and `parseToolValidations` tolerates their absence, so
  an older writer that ignores them does drop them. Still open limitations, not bugs introduced here.
- `docs/KNOWN-ISSUES.md` **KB-133** (history-hours.json above 1 MB): the fix lives in the Git storage layer, outside
  this slice; `useHistory`/`history.ts` do nothing size-dependent. **Not verified** here.
- `docs/CODE-REVIEW-BACKLOG.md`: no entry touches this slice (only CR-PB-08, Pulse Check / close date).

## 3. Traced clean

- **WIQL injection**: no file of this slice builds a WIQL query (`git grep -n "WIQL|wiql"` lists none of the twelve
  files). Rule values from a source's mapping are used only as **object keys** into `item.fields[field]`
  (src/toolValidations.ts:437-451) or as a Windchill / page column id (:452-461, src/components/ToolValidations.tsx:179,
  :184); the `@…` special values are compared against a fixed list. No user-entered rule value reaches a `WHERE` clause.
- **HTML / XSS**: no `dangerouslySetInnerHTML`, no `innerHTML`, no `style` prop anywhere in the slice. Every rule,
  note, tool name, history reason and skipped-row reason is rendered as JSX text. The only user value that reaches a
  class name is the highlight colour, and it is constrained to the eight-key palette on read (`cleanBand`,
  src/toolValidations.ts:228-236), on save (`highlightsProblem`, :239-250, and `setHighlights`, :251) and in the
  select's options — so no stored rule or baseline can deliver a style or colour string (`tvl-band-${band.colour}`).
  The only `href` built from Azure DevOps data (src/pages/BaselinesPage.tsx:70, :91) uses `item.url`, which is
  constructed locally from the connection base and the numeric id (src/azureRead.ts:235), so no `javascript:` URL.
- **Secrets**: nothing in the slice reads, stores, logs or renders a PAT or token; `history-hours.json`,
  `tool-validations.json` and the audit details carry names, hours and tool data only. The `importedBy` / `addedBy` /
  `changedBy` values are display names.
- **Writes**: every write path in the slice goes to Git storage or app state — `git.writeToolValidations`
  (src/useToolValidations.ts:63), `git.writeHistory` / `git.removeHistory` (src/useHistory.ts:28, :32),
  `pages.menu.save` / `pages.onDemand.save` / `pages.git.removeDashboard` (src/components/ToolValidations.tsx:814,
  :843, :902-910) and `store.update` (src/pages/BaselinesPage.tsx:38, :47). **No Azure DevOps write anywhere**:
  `azureValue`, `azureInputs`, `inputsFromRows` and `readSource` only read already-fetched `AzureWorkItem`s, so the
  "writes to dev.azure.com only / on-premises read-only" constraint holds for this slice (an on-premises connection can
  be a *source*, and it is read only).
- **CSV / formula injection**: the slice declares export columns only; the escaping lives in `DataTable` (outside the
  slice) — **not verified** here.
- **Dependencies**: the slice adds no dependency; the only external import chain is `readXlsx` (src/xlsx.ts) used for
  the Excel import, with a 30 MB guard applied twice (src/components/HistoryPanel.tsx:42, :50) and a 20 000-row cap
  (src/history.ts:13, :127).
- **Listeners / timers**: none created in the slice; the only effects (`useToolValidations.ts:42, :53, :95`,
  `useHistory.ts:19-24`) are state-only and the history read guards against a late resolve with `active`.

## 4. Not covered

- `DataTable`'s export escaping, `useGitStorage`'s queue/merge and conflict handling, `menuLayout`/`onDemand` writers,
  `capacityModel` and `azureInsights` — called from this slice but part of other slices.
- Whether the automatic stream merge (src/useToolValidations.ts:95-102) can save repeatedly when another writer's app
  drops fields it re-adds (LIM-82): the `tried.current` signature changes whenever the file length changes, so a
  save-per-fetch ping-pong between an old and a new app version looks possible. **Not verified** — it needs two app
  versions writing the same file.
- No browser run: all findings rest on reading the code plus `npx tsc -b` and `oxlint`.

## 5. Counts

By severity: High 2, Medium 5, Low 6 (total 13).
By category: Bug 4, Weak Design 2, Improvement 7. Open Item 0, Future Item 0.
