# S22 — Stylesheets and assets — review-code

## 1. Coverage

- /home/user/Test/src/fresh.css — read in full (1415 lines)
- /home/user/Test/src/App.css — read in full (350 lines)
- /home/user/Test/src/index.css — read in full (53 lines)
- /home/user/Test/src/exports.css — read in full (43 lines)
- /home/user/Test/src/narratives.css — read in full (23 lines)
- /home/user/Test/src/assets/react.svg — inspected in full (checked for script, on*, href, foreignObject and external URLs)
- /home/user/Test/src/assets/vite.svg — inspected in full (same checks)
- /home/user/Test/src/assets/hero.png — inspected (PNG 343x361, 13,057 B; checked for references only)

Also consulted to trace usage: vite.config.ts (standalone viewer build and CSP), src/standalone/viewer.tsx:1-15,
src/standaloneHtml.ts:31 (publishCsp), src/piMeeting.ts:747, src/components/BacklogTable.tsx:117,
src/pages/SprintCheckPage.tsx:183, tests/ui-field-contrast.test.mjs, the built /home/user/Test/dist.

How the findings were checked: the cascade findings (CR-S22-01…03, 04) were checked in Chromium (Playwright) by
loading the **built** stylesheet dist/assets/index-BpDi2O9Q.css into a blank page with test elements and reading
getComputedStyle in the light and dark themes (script: /tmp/claude-0/s/308997833259/scratchpad/s22/probe.cjs). The
other findings come from reading the code and from git grep.

Build: I did not run `pnpm build:web`. I inspected the existing dist/ instead. The shipped CSS is:
- dist/assets/index-BpDi2O9Q.css: **191,130 B** (36,496 B gzip)
- dist/assets/DashboardBlocks-BMfSVq3o.css: **1,520 B** (narratives.css goes into this lazy chunk)
- dist/standalone-viewer.css: **190,943 B** (36,358 B gzip). This one is inlined into every published HTML file.

Nothing is tree-shaken. Plain CSS keeps every rule (see CR-S22-06).

Lint: `pnpm lint` runs `oxlint` (package.json:22). It exited 0 with warnings in App.tsx only. oxlint lints only
JS and TS. **No linter covers CSS**: the repository has no stylelint and no CSS rule set. The only CSS check is
tests/ui-field-contrast.test.mjs, which matches text with a regex.

## 2. Findings

| ID | Category | Severity | Location | Finding | Evidence | Recommendation | Confidence |
|---|---|---|---|---|---|---|---|
| CR-S22-01 | Bug | Medium | src/App.css:17 | In the dark theme the backlog-style tables are white with near-white text. The scroll box hard-codes `background:white`, so the light text of the dark theme sits on white (about 1.2:1). Affected: Sprint Check's State checks (`SprintCheckPage.tsx:183`) and the Azure work-item tree on the Board page (`BacklogTable.tsx:117` via `AzureWorkItemTree`). Child rows of the state tree are readable because they get `--surface-2`. Parent rows are not. | `.backlog-table-scroll{overflow:auto;max-height:65vh;background:white;…}`. Computed in the dark theme: container `rgb(255,255,255)`, `td` colour `rgb(232,234,238)`. Trigger: dark theme (or system dark), open Sprint Check or the Board tree. The sibling rule `.backlog-table th{background:var(--surface)}` on App.css:19 already does it right. | Use `background:var(--surface)` (the token the header row already uses). Add a dark-theme E2E contrast check for the table. | High (computed style). What the user sees on those two pages was not checked by screenshot. |
| CR-S22-02 | Bug | Medium | src/fresh.css:453 (overrides fresh.css:102) | UI-32 does not hold for the segmented control. The `--field-border` border is set at line 102 and then overwritten by a later rule with the same specificity, which puts the faint `--line` back. In light mode that is `#e3e6eb` on the `--surface-2` background, about 1.1:1, against the required 3:1. The UI-32 unit test still passes because it checks only that the text exists, not which rule wins. | 102: `.segmented{border-color:var(--field-border)}`. 453: `.segmented{display:inline-flex;justify-self:start;border:1px solid var(--line);…}`. Computed `border-top-color`: light `rgb(227,230,235)` (= `--line`, not `--field-border` `#7c8494`), dark `rgb(43,48,59)`. tests/ui-field-contrast.test.mjs:38 `assert.match(fresh, /\.segmented\{border-color:var\(--field-border\)\}/)` cannot catch this. | Remove `border` from the line-453 rule, or set `border-color:var(--field-border)` last. Change the test to check the computed style (E2E) or the last `.segmented` declaration in the file. | High |
| CR-S22-03 | Bug | Low | src/fresh.css:105 | A selector list is missing its dark-theme scope, so in the **light** theme every pressed segmented button (Team/Individual, Live/Sample, Tool Validations status) gets the grey `--line` background instead of the white `--surface` that line 104 sets. The dark rule for `aria-checked` also has no `prefers-color-scheme` twin, so "System" dark behaves differently from the explicit Dark choice. | `.segmented button[aria-pressed="true"],:root[data-theme="dark"] .segmented button[aria-checked="true"]{background:var(--line)}`. Computed in light: pressed button `rgb(227,230,235)`. | Scope both parts to the dark theme and add the `@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) …}` twin, as the other dark rules in the file do. | Medium (the intent is read from line 104 and the dark selector) |
| CR-S22-04 | Bug | Medium | src/fresh.css:321-322, 548, 550, 552, 568, 570, 574 | The New Feature form hard-codes the purple `#773b93`, bypassing the theme tokens. In the dark theme the text keeps that colour on `--surface #171a21`. My calculation gives about 2.3:1, below 4.5:1. The text affected includes `.nf-missing`, the line that tells the user what is still missing before Continue. | `.nf-type{…color:#773b93}`, `.nf-missing{margin:0;font-size:13px;color:#773b93;font-weight:600}`. Computed colour of `.nf-missing` in the dark theme: `rgb(119,59,147)`, unchanged. | Add a work-item colour token with light and dark values (index.css already has `--feature` for this purpose) and use it here. | High (computed colour). The contrast value is my own calculation. |
| CR-S22-05 | Weak Design | Medium | src/App.css, src/fresh.css (whole files) | The styling works by stacking overrides. The same selectors are redefined many times across App.css and fresh.css with conflicting values, the last one wins silently, and no CSS linter exists to catch it. CR-S22-02 and -03 are direct results. Examples: `.nav-badge` is red (App.css:152), then teal (fresh.css:24), then warning amber (fresh.css:703, the computed result). `.topbar` is defined 9 times, `.primary` 6, `.segmented` 3, `.act-grid` and `.act-top` 2 each, and `.modal-wide` is 1040px at App.css:329 then 680px at App.css:331. | Counts are rule starts in App.css and fresh.css (grep `(^|[},])\.X\{`). Computed `.nav-badge` is `rgb(255,247,232)` / `rgb(146,64,14)` (fresh.css:703). The earlier red and teal rules are dead. `"lint": "oxlint"` (package.json:22) does not lint CSS. | Add stylelint with `no-duplicate-selectors` and `declaration-block-no-shorthand-property-overrides` to `pnpm lint`. Fold each component's rules into one block. | High |
| CR-S22-06 | Improvement | Low | src/fresh.css:497, 501, 676-680; src/App.css:171, 302, 317, 294; others | There are dead rules, and they ship because plain CSS is not tree-shaken. Classes with no use anywhere in src: `my-settings-button/avatar/name`, `act-header`, `act-person`, `act-legend`, `act-recent`, `act-count`, `act-side`, `act-fold`, `util-under`, `util-at` (Util.tsx:10 only produces over/balanced/spare), `heat-under`, `field-label`. Also `tbody tr{transition:background .12s}` (App.css:171) transitions the `tr` background on every row of every table, while hover changes the `td` background, so it never has an effect. | 1,100 class names in the slice; 113 have no literal match in src/**/*.ts(x). Most of those are built dynamically (`tvl-hl-${…}`, `home-tone-…`). The ones listed above have no dynamic producer either (git grep). Shipped: 191,130 B app CSS and 190,943 B viewer CSS. | Remove the dead families. Consider a CSS-usage check in tests, similar to the skill building-block check. | Medium (a class built from a string I did not find could still use one) |
| CR-S22-07 | Improvement | Low | src/standalone/viewer.tsx:3-6 (consumes src/index.css, App.css, fresh.css) | Every published standalone HTML file inlines the whole app stylesheet, about 191 KB, though the viewer uses a small part of it. It is CSP-safe: no `url()`, `@import` or `@font-face`; the CSS is authorised by its `sha256` hash (`publishCsp`, standaloneHtml.ts:31); `img-src data:` is never needed because there are only gradients. The cost is file size in Git and SharePoint snapshots. | dist/standalone-viewer.css is 190,943 B against 191,130 B for the app itself. `.tour-spot`, `.act-ring` and the Time Writing rules are all present in the viewer CSS. | Give the viewer its own small stylesheet, or purge unused selectors in the viewer build. | High |
| CR-S22-08 | Improvement | Low | src/assets/hero.png, src/assets/react.svg, src/assets/vite.svg | These are unused Vite template assets tracked in Git. Nothing in src/, index.html, public/, vite.config.ts, electron/ or scripts/ refers to them. Vite emits only imported assets, so they do not ship (dist/assets has none of them). The SVGs are harmless: no `<script>`, no `on*=` handler, no `href`/`xlink:href`, no `foreignObject`. vite.svg has an inline `<style>` and only local `url(#a)` mask and filter references. docs/SOFTWARE-COMPONENTS.md:9 names them as "not code" but does not say they are unused. | `git grep -nE "hero\.png|react\.svg|vite\.svg"` returns only docs/SOFTWARE-COMPONENTS.md:9. `ls dist/assets` contains no hero, react or vite file. | Delete the three files and the sentence in SOFTWARE-COMPONENTS.md. | High |
| CR-S22-09 | Weak Design | Low | src/fresh.css:1-6, 384-386, 119, 246-248, 317-318, 697, 889 | Some comments disagree with the code. Lines 1-5 say "a white sidebar" and "The brand colour is the white sidebar", but line 11 paints a navy gradient. Line 6 sets `--on-brand:var(--text)` (dark text in light mode), which makes App.css:85 `.sidebar … {color:var(--on-brand)}` dark on navy. Only later, more specific `#fff` rules (fresh.css:11, 13, 14, 18, 19) save it. KB-93's comment (384-385) says the indent is "24px", while the code uses 32px. Several section comments have no rules under them (orphans). | `/* Fresh look — light & airy. The final style layer: a white sidebar …` against `.sidebar{background:linear-gradient(180deg,var(--brand),var(--brand-2));…color:#fff}`. `(24px, as .table-panel .panel-heading)` against `.table-panel .data-table>.data-table-toolbar{padding:0 32px}`. | Correct the comments. Make `--on-brand` `#fff` in both themes, or remove the App.css:85 rule. | High |
| CR-S22-10 | Improvement | Low | src/App.css:212; src/fresh.css:405, 970, 1306 | `:has()` is used with descendant arguments on broad subjects: `body:has(.modal-backdrop)`, `body:has(.drawer-backdrop)`, `.panel:has(.multi-list,.person-options,.view-actions-menu)`, `div:has(>.metric-grid)+.table-panel`. The browser must re-check them when a large table's subtree changes. | The quoted selectors. | Toggle a class on `body` and `.panel` from the components that open these layers, which some already do for print (`body.printing`). | Low (not measured; a performance trace of a 5k-row table re-render would confirm it) |

Clean in this slice (checked):

- **CSP / network:** none of the five files contains `url(`, `@import`, `@font-face`, `image-set` or `expression(`, and neither do the shipped dist/assets/index-*.css or dist/standalone-viewer.css (0 matches). The fonts are local family names only (`Inter, -apple-system, … Segoe UI, Aptos, Roboto` in index.css:1; `'Segoe UI',Arial` in App.css:18; `ui-monospace,…` in the monospace stacks), so a published file makes no font request.
- **PI meeting deck:** it does not inline any of these stylesheets (src/piMeeting.ts builds its own).
- **Standalone file:** it inlines index.css, App.css and fresh.css plus viewer.css (viewer.tsx:3-6) under `style-src 'sha256-…'`. Nothing in them needs any other source.
- **Animations:** only two one-shot keyframes (drawer-in, drawer-fade), both turned off under `prefers-reduced-motion`. Nothing runs while idle and nothing is `infinite`.
- **Shadows on rows:** row-level `box-shadow` is limited to the first or last cell of highlighted rows (tvl-hl-*, act-absence, work-tw-*). No `filter` on rows. The `backdrop-filter` on `.topbar` (App.css:153) computes to `none` in the shipped CSS.
- **Custom properties:** every `var(--x)` used in the slice is defined, in CSS or set from script (`--topbar-h`, `--act-bar-h`, `--kpi-rows`, `--pct`).
- **Inline styles:** React sets style props through CSSOM, which the hash-only style CSP does not block.

Known issues re-checked: KB-76 (the jobs panel was white in dark mode). Fixed as described: `.jobs-panel` uses
`var(--surface)` (fresh.css:340). CR-S22-01 is the same class of defect on a different element and is not covered
by KB-76. KB-225 (`.segmented button:disabled` style): present at fresh.css:108. KB-84, KB-85, KB-88 and KB-93:
the CSS they cite is present as described. docs/CODE-REVIEW-BACKLOG.md has no entry that touches CSS or assets.

Known themes: themes 1-17 are about logic, not stylesheets. Theme 5 (several copies that disagree) does appear in
CSS form as CR-S22-05. Theme 17 (a correct sibling nearby) applies to CR-S22-01 (App.css:19 uses `var(--surface)`).

## 3. Counts

By severity: Critical 0, High 0, Medium 4 (CR-S22-01, 02, 04, 05), Low 6 (CR-S22-03, 06, 07, 08, 09, 10).
By category: Bug 4, Weak Design 2, Improvement 4, Open Item 0, Future Item 0.

## Not covered

- Visual or browser checks of whole pages: the cascade was checked on isolated elements against the built CSS, not by screenshot of each page.
- The `:has()` performance cost was not measured.
- viewer.css (src/standalone/viewer.css) is outside the slice and was not read.
