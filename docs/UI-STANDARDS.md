# I&D Quality Demand Planning — UI Standards

| | |
|---|---|
| Document | UIS-DPH-001 |
| Status | **Approved by the product owner on 2026-11-23.** The app does not follow it everywhere yet; each area is brought in line in its own change. |
| Applies to | Every page and component in `src/pages` and `src/components`, and every new UI change |
| Checked by | The independent UI/UX reviewer (`review-uiux`, [reviews/README.md](reviews/README.md)) and the change team before each pull request |

One way for each kind of component, so every page looks and behaves the same. Each section says **what to use**
(the shared building block in `src/components`), **how it looks** and **what not to do**. Where today's app differs, the
section ends with **Today** — the main differences found in the inventory of 2026-11-23, to be fixed area by area.

## 1. Page layout

- Every page is wrapped in `Page` (`components/ui.tsx`). The page title is shown once, in the top bar; a page never
  repeats it as its own heading.
- The page **fills the width** beside the menu (no maximum width; it widens when the menu is folded) inside a thin
  border, with the margins of **Look & feel → Page layout** (NAV-50): each person's own choice, else the team default
  of **Admin → Design defaults → Page layout** (built in 10 / 20 / 10 / 20 px with the border, UI-58). Look & feel shows
  **Team default** until the person changes a value; **Use the team default** forgets their own. A layout saved in a
  browser before 2026-12-18 counts as the person's own.
- Optional, in this order under the top bar: one **intro sentence** (`Page intro`), then the **page actions**
  (`Page actions`, right-aligned) for actions on the whole page (Export, Refresh, ＋ New …).
- A page's own controls row (source, period or filter bar) shares the row of the page actions (`Page` `bar`), ⚙ last.
- Then **KPI tiles** (§9) when the page has them, then **panels** (§2) top to bottom by importance.
- No free-standing `h2` / `h3` between panels: a heading always belongs to a panel.

- **Pages added with the page builder** (PGB-01) — the page types **Table** and **Table + Insights** — follow the
  Board-and-work-page layout of this section: `Page` with the intro and the page actions (＋ Add page…, Rename page…,
  Remove page…), then one `TablePanel` holding the work table (§5); Table + Insights puts the table and the Insights
  under the shared `ResultTabs` (§7). Their eyebrow is the page's menu group in capitals.

**Today:** about nine pages build their own intro (`act-header` with an `h2` repeating the title, `me-bar`, `p.muted`,
a Notice as intro); the Windchill pages (S&S IT, ECP) have no `Page` wrapper.

## 2. Panels

- All content sits in a `Panel`, or a `TablePanel` when the panel is a table (§5).
- Panel heading: **title** (h2, sentence case), optional **eyebrow** (ALL CAPS, area or scope, e.g. `SETTINGS ·
  STORAGE`) and optional **detail** (one short line). Inside a panel, sub-headings are `h3`; never `h4`.
- **Help** goes behind ⓘ (the panel's `info`), not in a Notice and not in a paragraph above the content.
- **Panel actions** go in the panel's `action` slot, top right. The panel's main action is the one primary button there.
- No hand-built cards (`section.act-card`, `div.control-card`, custom `Section` wrappers).
- **Chart header** (approved 2026-11-23): a chart or table panel's heading shows the **title** and **ⓘ** — no type
  eyebrow; what the chart measures, its type, its filters and the rows counted go in ⓘ; a neutral **"Filtered"** pill
  when its own filters or a filter row narrow it; warnings that affect the numbers stay visible on the chart.
- **Alternating section highlight** (approved 2026-12-14, UI-42): on every page of the menu group **Admin** and on each
  of its tabs and sub-section tabs that shows **two or more panels** (`Panel`, `TablePanel`) one under the other,
  **every second panel** (2nd, 4th, …) has the background `--section-alt` (§11). It is set once: the Admin page's `Page`
  has `alternatePanels`, which marks every second panel (in document order, a panel inside another not counted)
  with `data-section-alt`, and the one rule `.panel[data-section-alt]` in `src/fresh.css` paints it — never a
  background per page or per panel. Not on a page or tab with one panel, not in pop-ups or drawers, not on My settings
  or Look & feel; the panels' content, order and actions do not change.

**Today:** hand-built cards (Time Writing, Dashboard sections);
~35 headings outside panels; 13 loose ⓘ and one fake ⓘ (a tooltip on `<small>`).

## 3. Forms

- **Saved settings are a list** (`SettingsSummary`, UI-90): one line per setting — name, value, its own **Edit…** at the
  right end. Never blocks side by side.
- **Shared settings**: the page shows a `SettingsSummary` of the saved values and an **Edit…** button that opens the
  form in a pop-up (§4). Nothing shared is saved on a keystroke or a single tick: every shared change has a Save.
- **Layout**: one column; per field its label above the input and its help (`<small>`) under it. Group fields with
  `form-row` only when two short fields belong together (From / To).
- **Record forms — just the field and its count** (approved 2026-12-08): the Record pop-up and Change… of risks,
  improvements and AI initiatives have **no help line** under a field: a text with a limit shows only its character
  count, muted and right-aligned ("35 / 2,000", the error tone at the limit, tied with `aria-describedby`); other
  fields nothing, except a picked dropdown value's **Examples** ("Examples: …"); errors stay visible as everywhere;
  the rules the help lines gave are in **one** ⓘ of the pop-up. A dropdown whose values have examples shows them as a
  second muted line of each option of the shared searchable select (`SearchSelect`, a Fixed dropdown included).
- **Required fields** (approved by the product owner on 2026-12-12: "In general highlight all mandatory Fields.. it is
  not clear today"; "I want the input boxes to have different colour so that are cleanly indicative"): every
  **required** field's label ends with a **red \*** — the shared `RequiredMark` (`components/ui.tsx`, class
  `required-mark`, colour `--danger-text`, hidden from screen readers), kept on the line of the label's text in the
  label's `field-label` span; the control itself carries `required` (or `aria-required="true"` where the check is in
  code and the browser must not stop the submit), so a screen reader announces it. A form — pop-up, drawer edit, inline
  form or settings editor — with at least one required field shows the legend **"\* Required"** once, at its top
  (`RequiredLegend`: muted, the \* in the same red). A required control is **tinted until it has a value**
  (`--required-soft`; not when disabled or read-only) and, left empty after the person used it (`:user-invalid`), has a
  **red border** (`--danger`) and its short reason under it ("Required: fill this in."). There is **no "(optional)"**
  tag: a field without \* is optional. Not: "— required" or "(required)" in a label, a \* typed into the label text, a
  hand-built red star.
- **Buttons**: bottom right, **Cancel** (ghost) first, the **main action** (primary) last — in pop-ups and inline forms
  alike. One primary button per form.
- **Labels** of the main action: a verb with its object — **Save**, **Save to Git** (when the result is a commit),
  **Add …**, **Create N Features**, **Close N items**, **Remove …**. Not: Apply, OK, Done, Confirm.
- **Errors**: one `Notice tone="error"` above the buttons, saying what is wrong and what to do. A disabled main button
  always says why — a line of text next to it (not only a tooltip).
- **File upload** (approved 2026-11-30): a file chosen from this computer (**Upload …**, **Replace …**) is the shared
  `FileButton` (`components/ui.tsx`): a real button, reached with Tab and opened with Enter or Space, that opens the file
  picker of a hidden input — never a `<label>` around a hidden file input. Where it is a panel's main action it sits in the
  panel's `action` slot with the reason line (§3, `WriteBlocked`) under the heading when it is disabled.
- **Missing permission** (CON-102): a button that would change Azure DevOps is disabled, not hidden, when the viewer
  lacks its action; the reason comes from `useWriteBlock()` (`src/useCan.ts`) and is shown with `WriteBlocked`
  (`src/components/ui.tsx`) next to the button — for a table of row buttons once above the table, each row button
  carrying the same reason as its tooltip.

- **Per-object ⋯ menus** (approved 2026-11-23, an exception to CON-102's "disabled, not hidden"): the ⋯ menu of a
  chart, block or row is hidden — not disabled — for people who cannot set that object up, when the page-level ⋯ keeps
  the same actions disabled with their reason.
- **Epic picker** (approved 2026-11-30): **one Epic picker everywhere** an Epic is chosen — a setting, a form field or
  a filter (§7). **Several Epics**: the shared `MultiSelect` with its search, each option shown as **"#id title"**.
  **One Epic**: a **searchable select**, each option shown as **"#id title"**. Not: a typed Epic ID or a list of IDs
  separated by commas, a checkbox list of its own, chips with an "Add Epic…" select, a plain `<select>` without search,
  or another wording of the option ("title (#id)", the title alone).

**Today:** the required fields of the forms carry the \* and each form its legend (UI-41); a title typed in the
form's header box without a label (New Feature, New User Story, Edit) is tinted but has no \*. Most settings edit inline; three save on every change; five places put the primary first; more than eight
verbs for the main action; ~9 hand-built error boxes; 154 of 174 disabled buttons do not say why. Every Epic is chosen with the one picker (UI-85): `EpicSelect` or `EpicsSelect`
(`src/components/EpicPicker.tsx`).

## 4. Pop-ups

- Built with `Modal`: **eyebrow** `AREA · CONTEXT` in ALL CAPS (e.g. `AZURE DEVOPS WRITE`, `SETTINGS · CAPACITY`),
  **title** in sentence case, `wide` only for tables and multi-column editors.
- Footer: `.modal-actions`, Cancel then the main action (§3).
- A pop-up with input stays open on a click beside it; Escape and × close it; the keyboard stays inside (UI-18, UI-19).
- **Sizes** (approved 2026-11-25): the default for a form; `wide` for a table or a multi-column editor; **`full`** for
  a **long list or a bulk action** (the DP and IOCC bulk Create Features) — the window less a 20 px margin in which the
  dimmed page shows, rounded corners, the header (eyebrow, title, ×) fixed at the top and the actions fixed at the
  bottom, only the list between them scrolling (its part marked `modal-scroll`); the whole screen at phone width.
  Keyboard and closing rules as every pop-up. Never hand-build a dialog for this.
  A pop-up may offer **Full screen** / **Smaller window** (`ghost`) left of ✕: `action` of `Modal` (CAP-157).
- **Widths** (approved 2026-12-18): the widths of the default, `wide` and the large editors (the New Feature form,
  the insight editor, the PI Review → Setup, columns and meeting editors) come from **Admin → Design defaults → Pop-ups**
  as a **share of the window with an "at least" and an "at most"** (CSS variables `--popup-width`, `--popup-wide-width`,
  `--popup-large-width`, each `clamp(min px, share vw, max px)`; built in 50 % 480–620 px, 50 % 560–680 px, 90 %
  720–1180 px — 620, 680 and 1180 px on a 1440 px screen; UI-47, UI-53). Fonts and control heights stay fixed. Never
  give a pop-up a fixed width of its own; a narrower screen uses its whole width.
- **Unsaved changes** (approved 2026-11-30 for full-size pop-ups; for **every** pop-up and drawer since 2026-12-18,
  UI-48): once a field of a pop-up or drawer is typed in, ticked or chosen (not a search or a table's filters), **×**,
  **Escape** and (a drawer) a click beside it ask first — "Discard your changes?" naming the pop-up, **Keep editing**
  (`ghost`, first) and **Discard changes** (`danger-button`, last); without changes they close at once. **Cancel** and
  the main action are the person's own choice and close without asking. Built into `Modal` and `Drawer`: never build
  the question by hand (a pop-up that must name what would be lost may ask in its own words, with `guard={false}`).
- **Confirmations** use a pop-up that names what will change (like the Close pop-up), **never** `window.confirm`
  (approved 2026-12-21, UI-84): a yes / no question is the shared `askConfirm` pop-up — eyebrow, the question as
  title, what will happen, **Cancel** first and the action last, a verb with its object (`danger-button` for a
  removal); Cancel, × and Escape do nothing, a click beside it keeps it open. With two possible actions (`askChoice`),
  the one that removes data stands between Cancel and the main action.

**Today:** no `window.confirm` calls (UI-84, `pnpm test` fails on a new one); footers use three different classes; two titles in Title Case.

## 4a. Drawers

**§4a Drawers.** One record of a table, viewed beside the page it belongs to, uses `Drawer` (`components/ui.tsx`), opened by a click on the table row or Enter / Space on it (`DataTable` `onRowOpen`) — not a pop-up. It slides in from the right (the width of **Admin → Design defaults → Drawers**, `--drawer-width`: built in 40 % of the window, 400–520 px — 520 px on a 1440 px screen, UI-54; the full width on a phone), over a dimmed overlay. Header: eyebrow `AREA · CONTEXT` in ALL CAPS, the record's own ID as the title (sentence case for a new record, e.g. "New row"), optional ‹ › for the previous / next record in the table's current order with "n of m", and ×. Body: read-only by default — the record's facts first, then label / value pairs (with each field's help under its label), then its History. Footer, always visible, right-aligned: in view mode a destructive text button (**Remove …**) on the left and **Edit** (primary); in edit mode the form fields replace the values in place and the footer is **Cancel** then the main action (§3, e.g. **Save to Git**), with the error and Retry above the buttons. Escape, × and a click on the overlay close it; with unsaved edits closing or moving to another record asks first in a pop-up (**Keep editing** / **Discard changes**). Keyboard as in §4 (focus moves in, Tab stays inside, focus returns to the row). No sliding when the system asks for reduced motion. A missing permission disables Edit and Remove with the reason as a `WriteBlocked` line in the footer (§3). Use a drawer for viewing and editing one record of a list; keep `Modal` for confirmations, multi-record editors and settings.

Approved by the product owner on 2026-11-23.

## 4b. Slide viewer

**§4b Slide viewer** (approved 2026-11-30). A deck of slides shown in the app (the PI Review Meeting's Open PI Meeting) is a `full` pop-up (§4) showing **one slide at a time** at its own 16:9 size, scaled. Under the slide: **Previous** / **Next** (`ghost`), the counter "n / N", and a segmented control (`Segmented`, §7) **Fit to window** (the default: the whole slide in the pop-up) / **Actual size** (the slide at its own size in a scrolling area, so browser zoom enlarges its text). With the focus on the slides **← → Home End** (and Page Up / Page Down) move between slides; the keys are named in a help line. A change of slide announces **"Slide n of N: {title}"** in a polite live region. Closing returns the focus to the button that opened the viewer (`Modal` `restoreFocus` when that button was disabled while the deck was prepared). A viewer that also edits (arranging slides) follows the unsaved-changes rule of §4.

## 4c. Guided tour

**§4c Guided tour** (approved 2026-12-06). A tour of the app on its real pages (TOUR-01…TOUR-09) uses `GuidedTour` (`components/GuidedTour.tsx`) — never a `Modal` and never hand-built. Each step opens its page the way a click in the menu does, **highlights** one element (the rest of the screen dimmed with `--overlay`, the element outlined with `--accent`) and shows a small **pop-up next to it** — below it, else above it, kept inside the window, at most 360 px wide and the screen width less 16 px on a phone; when the element is not shown, the pop-up is **centred** over the dimmed screen. The pop-up: eyebrow **"Step n of m"**, the step's title (sentence case), one or two sentences that name the highlighted element, then **Skip tour** (`text-button`) on the left and **Back** (`ghost`, not on step 1) and **Next** — **Finish** on the last step — (`primary`) on the right. A layer under the pop-up takes every click, so the page behind cannot be used during a tour. **Finish, Skip tour and Escape end the tour at once — nothing asks first** (a tour changes nothing, so there is nothing to lose). Keyboard and screen reader as §4: `role="dialog"`, `aria-modal`, the name "Guided tour, step n of m: {title}" and the text as its description; focus on Next / Finish on every step, Tab stays inside, and the focus returns to what had it before. The highlight's and the pop-up's **position** are the one inline `style` allowed (they follow the element, §11); no movement when the system asks for reduced motion. A tour writes nothing; it stores only that it has been shown. **A step points at the exact button or field it names** (TOUR-10, product owner 2026-12-06) — never a whole page or the whole top bar — found by `findTourTarget` (its selector, plus the start of the element's name where several match), and its text says what clicking it does; the tour itself clicks nothing.

## 4d. Split screens

**§4d Split screens.** A page with a list on the left and its item on the right has a **divider** between them that the person drags. It is a focusable vertical `role="separator"` with a name ("Width of the …"), `aria-valuenow` and its limits; ← → move it, Shift moves it further, Home / End go to the limits, a double-click restores the default. The width is kept in this browser, not shared. Below 900 px the parts stand under each other without a divider. Use it for one list and its editor (Setup per Epic, CON-163); one record of a table is a drawer (§4a), the sections of a page are the section index (§7).

## 5. Tables

- A list of records uses **`DataTable`** inside a **`TablePanel`**: sortable headers, Export (Excel / CSV), Column
  options, the row count, the "Showing the first N of M" line and the empty message come with it.
- A hand-built `<table>` is only for a **small fixed grid** (a matrix, a settings list of up to about 10 rows); it still
  follows the rules below.
- **Numbers** are right-aligned (`align: 'right'`, or class `num`); the unit goes in the header — **Planned (h)**,
  **Share (%)** — not in the cells.
- **Empty**: the `TablePanel` empty message, a sentence ending with a full stop: "No releases in November 2026."
- **Row actions**: the last column, headed **Actions**: **Edit** (ghost), **Open →** (text button), **Remove**
  (text button, danger colour).
- **The table's own actions are not filters** (2026-12-21, UI-83): a button that acts on the whole table — **＋ Add row**,
  **＋ New template**, an import or upload, the bulk edit of the ticked rows (**Edit selected rows (n)…**, **Clear
  selection**, **Create Features (n)**), **↻ read again** — goes in `DataTable`'s `actions`: on the right, first before
  Columns, Wrap text, density and Export, and always shown. The filter line (`toolbar`, which folds with ▸ Filters)
  holds only what narrows the rows: search, filters, segmented filters, Reset filters, a "Show hidden rows" toggle. A
  disabled action says why in visible text next to it unless a line above the table says it already (§3). `pnpm test`
  fails on a button starting with ＋ or Add in a table's `toolbar` (`tests/table-actions.test.mjs`).
- **Count**: "{shown} of {total} {items}" (e.g. "12 of 40 releases"); a cut list always says so.
- Headers stay visible when the table scrolls (sticky) when it can be longer than the screen.
- **Wrap text uses the table's full width** (2026-12-21, UI-78): with Wrap text on, a `DataTable` is as wide as its box
  (panel, pop-up, drawer) and long text wraps at its column's share of it; a text block in a cell never sets its own
  `max-width` for that case (a cap such as the 3-line Long text's 42rem applies with Wrap text off only, one shared rule
  in `src/fresh.css`). A dragged column keeps its width and the others share the rest. Off: one line per cell, the
  table as wide as its columns (QV-38).
- **Sticky horizontal scroll bar** (approved 2026-11-25): a table wider than its box keeps a horizontal scroll bar at
  the bottom of the screen, right above the sticky footer, while the table's own bottom is out of view; it goes when the
  bottom shows (never two bars). It comes with `DataTable` (UI-24) — no page builds its own; a hand-built wide table
  moves onto `DataTable` to get it.
- **Group by and Filter by column** (approved 2026-11-25): a table that groups or filters by column gets both from
  `DataTable` (`groupFilter`, UI-25…UI-28) — no page builds its own. They sit in one row under the toolbar: **Filter by
  column** (ghost; **Hide filters** clears and hides) then **Group by** and **then by** (`inline-select`, up to four
  levels) and, once grouped, **Expand all** / **Collapse all** (ghost, each disabled when there is nothing to do). The
  filter row sits under the headings: a text field per column ("Filter…", contains, any case), a pick list ("All" and
  the values) for a column with a list. A group row is ▸ / ▾ (`text-button`, `aria-expanded`), "Column: value" with
  "(blank)" last and "n rows", indented 18 px per level. While a filter is set a line names the filtered columns with
  **Clear column filters**. Grouping and filters are part of the table's view (Save view for everyone, with **Start
  collapsed** in its pop-up); which groups are open is per visit.
- **Group by on the filters' line** (2026-12-03, UI-37): a table with **Group by only** (`filterByColumn={false}`)
  whose filters are its `toolbar` (§7) has **Group by**, **then by** and **Expand all / Collapse all** on the line of
  the filters, right after **Reset filters** — not on a row of their own; they wrap onto the next line where they do not
  fit, and the fields there are at least 110 px wide (as the Insights filter row) so that the filters and Group by share
  the line at 1280 px. It comes with `DataTable` — no page places Group by itself. A table with Filter by column keeps
  the Group by row under the toolbar; a table with Group by only and without a filter bar has Group by in a filter row
  of its own (UI-61, below).
- **A table's controls on one line** (2026-12-08, UI-40): a table whose filters are its `toolbar` and that has Filter by
  column may set `oneLine` (first the records pages Risks, Improvements, AI Initiatives): filters → Search → Reset
  filters → Filter by column → Group by (then by, Expand all / Collapse all) → the table's own actions (`actions`, e.g. ↻
  "Read the created Features again"), Column options, Wrap text, density, Reset layout, Export on the right — one line where it fits, wrapping where it does not, never a sideways scroll. Every control is
  `--control-height` (36 px) tall; a filter's label stands inside its button ("Status: All", `MultiSelect`
  `inlineLabel`), Group by's beside its pick list; the fields of that line are 12 px, as the table's buttons and the
  density list beside them (an exception to the 13 px of form fields, §11, for this line only). The groups keep their
  names and the keyboard follows the line. It comes with `DataTable` — no page lays the line out itself. Tables without
  `oneLine` keep the Group by row (UI-25) or the filters' line (UI-37) as before.
- **Default grouping** (2026-12-03, UI-37): no grouping unless the product owner names one for a table (`defaultGroupBy`,
  e.g. Team Capacity: Role, then Region); it shows in the Group by pick lists, and any grouping the person or a view for
  everyone chose — **No grouping** included — wins over it.
- **Group by on every table** (2026-12-18, UI-61): every `DataTable` offers **Group by** by default — Group by only, no
  Filter by column — in the table's filter row (§7, `FilterBar`), so it folds with the filters: after Reset filters
  where the table has filters (as UI-37), else in a filter row of its own (`Group the table`) at the start of the
  table's controls line, with its ▾ fold. Offered are the columns whose values repeat in the rows given — never a
  figure (right-aligned), an ID, a key or a column without values; `groupable: true` offers a column anyway,
  `groupable: false` never. No column to offer: no Group by control. A table **opts out** with `groupFilter={false}`:
  a matrix or a table that draws its own group, tree or total rows, a key-value or one-row table, and every table in a
  pop-up (§4, no filter rows there). `groupFilter` (true) keeps Group by and Filter by column exactly as before.
- **Group by ignores case** (2026-12-18, UI-62): values that differ only in case or surrounding spaces are one group,
  shown in the spelling most of its rows use (the first on a tie); counts and subtotals take every row; the cells keep
  their spelling; a pick list (Filter by column) offers each value once. It comes with `DataTable` — never normalise
  the rows yourself.
- **Row-part highlight** (2026-12-03, CAP-83, UI-36): to mark **some cells of a row** (e.g. a member's actual hours by
  their status) a column gives the cell a class (`cellClassName` of `DataColumn`) — never a style, never cells picked
  by position. The class is one of the band tints (`band-tint band-tint-warning | over | balanced`, §9); it is drawn
  over the row stripes, only on body rows (not on group or Total rows), follows the column when it is moved or hidden
  and is never exported. A whole-row highlight stays the row's own class (e.g. the warning row of Planning not completed).
- **Cells, headings and row actions on one line** (approved 14 Dec 2026, UI-43): in every `DataTable` the cells of a row are
  **vertically centred**, the headings sit on the **bottom** line of the heading row, and a heading's ⓘ stands **beside its
  label** (`DataTable` wraps label and ⓘ in `data-table-head`; it never drops to a line of its own). The buttons of a row's
  Actions column (Edit, Hide …) are all **`--row-action-height` (28 px)**, centred on the row and side by side on one line
  (never wrapped); one rule in `src/fresh.css`, no page sets a height on a cell or a row button.
- **Column options** (2026-12-21, UI-76): the one column settings of every table — every `DataTable` and the QMS-0025
  board — is **`ColumnOptions`** (`src/components/ColumnOptions.tsx`): a ghost button **Column options** ("Column
  options (n of m)" while columns are hidden; no ⚙ — that glyph is for shared settings, §6) in the table's controls,
  opening a pop-up (§4) titled **Column options** with the table's name as eyebrow. In it, in this order: one intro
  line; the view-for-everyone line (Save / Clear / Use the view for everyone, UI-20); **Show all** (text button) and the
  table's own settings of its columns (e.g. **Formula columns…**, whose pop-up opens on top of this one); the list
  — a row per column with its drag grip, tick box (at least one stays shown; a column that must stay is ticked, greyed,
  "(always shown)") and ↑ ↓ ("Move {column} up / down"); then **Reset defaults** (**Reset to the view for everyone** /
  **Reset to the team default** when one is saved, ghost), **Cancel** (ghost) and **Apply** (primary). Nothing changes
  before Apply; a changed draft asks before × or Escape drop it (UI-48). Widths (a heading's edge), Wrap text, density
  and Reset layout stay on the table's controls line. No page builds a column list of its own, and there is no inline
  Columns panel. The setup of a list's **defined** columns (On-Demand "Set up columns…", the Tool Validations Setup →
  Columns panel, a chart's Data tab) is not a column setting of a table and keeps its own editor.
- Inside a `TablePanel` the table's toolbar (filters, search, Column options, Export), its first column and the read-only
  reason line up with the panel's title; the table's lines run the full width (one shared rule, KB-93).

**Today:** ~82 hand-built tables in 39 files against 16 `DataTable`s; class `num` has no CSS rule, so numbers are
left-aligned; six wordings for the row count and seven schemes for cut lists.

## 6. Buttons

| Kind | Class | Use |
|---|---|---|
| Main action | `primary` | One per form, panel or pop-up |
| Secondary | `ghost` | Other actions, Cancel, Export, Edit |
| Link-like | `text-button` | Open →, Show all, inline actions in text |
| Destructive | `text-button danger-text` in a row; `danger-button` for a page-level irreversible action | Remove, Delete, Reset |

- Symbols, only these: **＋** add, **↻** refresh / read again, **✕** remove a chip or line, **→** go to, **⋯** more
  actions, **▸ / ▾** expand, **⚙** open the setup of this page or change a setting, **↑ / ↓** move a row or item up / down in its
  list (a `text-button` whose accessible name is "Move {item} up" / "Move {item} down"), **←** back to the list inside the
  same pop-up ("← All settings for <page>"). No other emoji or symbols in labels.
- An icon-only button has an `aria-label` naming the action and its object.
- **Buttons in a row of controls** (approved 14 Dec 2026, UI-43): a button in a filter bar, controls row or toolbar (§7) is 36 px high (`--control-height`) whatever its kind (`ghost`, `text-button`, `primary`), its label on one line (never wrapped), and stands on the same line as the fields beside it.
- **Setup of a page** (approved 2026-11-25): a page whose setup lives on an Admin page offers it as an icon-only **⚙**
  button (`ghost`) in the **page actions** (§1), last; its `aria-label` and title are the setup page's name (e.g. "PI
  Review Setup"). It is shown exactly when that Admin page is in the viewer's menu (its permission; in View as the
  viewed role's) and hidden otherwise — it only opens the page, which says itself why it is read only.
- **Settings of a page** (approved 2026-11-26; a list instead of tabs since 2026-12-03): a page that uses shared
  settings offers them as the same icon-only **⚙** (`ghost`, last in the page actions) named **"Settings for <page>"**
  (`PageSettingsButton`), opening a pop-up of that name (§4, `SettingsDialog`) that **lists the individual settings
  used on the page** — a table with one row per setting: its name (a `text-button`), its current value in short and
  where on the page it counts. Choosing a row shows **that setting's editor in the same pop-up** — the editor Admin
  uses, never a second one — under **← All settings for <page>** (back to the list), with the scope chip, the "Also
  used by …" line and **Open in Admin →**. No tabs. It is shown only to people who may change at least one of the
  listed settings, and lists only those (SET-52, SET-53).
- **Setting of an item** (approved 2026-12-03): a tile, panel or figure whose value depends on a shared setting offers
  an icon-only **⚙** (`ghost`, small — `SettingGear`) **right after its label or title** (`Metric`, `Panel` and
  `TablePanel` take it as `setting`; never in a panel's `action`), named **"Change <setting>"**, opening a pop-up (§4)
  titled with the setting, eyebrow `SETTINGS · <PAGE>`, with **only that setting** — the same editor as Admin — its
  scope chip, the "Also used by …" line and **Open in Admin →**. A setting edited in a form has **Cancel** and
  **Save <setting>** as the pop-up's actions; any other editor is followed by **Close**. It is shown only to people who
  may change the setting; once per setting in a row of tiles (on the first); in a table whose rows each have one, the
  name says the row ("Change Stream mapping of DP"). The glyph is drawn by CSS, so the text of the label or title it
  follows does not change, and it is not printed (SET-46…SET-53).
- **Colour of the settings icons** (approved 2026-12-03, changed to orange the same day): every ⚙ that opens settings — the item ⚙, the page ⚙ and the
  ⚙ of the Setup of a page — carries the class **`settings-gear`**: the glyph (and the border of a ⚙ in the page
  actions) in **orange** — `--settings-icon`, on hover and keyboard focus `--settings-icon-hover` on
  `--settings-icon-soft`; a disabled one keeps the muted colour of every disabled button (§11; SET-54). No other button
  uses this class, and the orange is used for nothing else (it is not the accent colour and not the amber of warnings).
  The **page ⚙** ("Settings for <page>", `PageSettingsButton`) is **solid orange** on every page (approved 2026-12-21,
  SET-57): filled with `--settings-icon` and the glyph in `--surface` (4.30:1 light, 7.69:1 dark), on hover and keyboard
  focus filled with `--settings-icon-hover`; the item ⚙ and the ⚙ of the Setup of a page stay an orange glyph.

**Today:** private button classes (`act-primary`, `act-ghost`, `backlog-action`); destructive actions in five styles;
both ⟳ and ↻, both ✕ and ×, both ＋ and +.

## 7. Tabs and filters

- **Sections of a page**: `SectionTabs`; **views of one result** (Releases / Source data): `ResultTabs`. One look for
  both, with the chosen tab clearly highlighted; the choice is remembered per page, always through
  `pageMemory` (`src/pageMemory.ts`), so that the person's **Remember my tabs and filters** (UI-87) counts everywhere.
- **Three navigation layers, no more** (approved 21 Dec 2026, UI-63): the app is reached in at most three steps — **menu
  group → page → tab**. Each step leads to *different* content (another area, another page, another list). A fourth
  step is never a row of tabs: a page's setup is its **last tab, Setup**, not a page of its own elsewhere.
  Three is the **most**, not a target: a page with one view has **no tabs** (group → page). A page shows **7 tabs at
  most** as a tab row. **Above 7**, the page has a **section index on the left** instead of a tab row: its items are
  grouped into **sections** under headings, with a **filter box** at the top (typing shows only the matching items), and
  the item opens on the right. With **8–20 items** every section is **open**; the person may collapse any section and
  the app remembers it for them. With **more than 20 items** the sections start **collapsed**, except the one of the
  item shown. It is the shared `SectionIndex` (`src/components/SectionIndex.tsx`),
  used by Documentation and Design defaults. The index is the page's third layer, not
  a fourth. Every tab is
  **findable**: its name is listed in the menu search (Ctrl K), in Ask the app and in Home's jump links, and opens the
  page on that tab.
- **Views of one thing are a switch, not a layer** (UI-63): showing the *same* content another way — **Data · Insights**,
  **Table · Source**, **Table · Chart**, **Releases · Source data** — is a view switch on the panel (`Segmented` in the
  panel's action slot, or the page's own `ResultTabs` row when the whole page is the one thing), never a second tab row
  under a tab. *(Retired — see UI-63: the "nested result row" of 15 Dec 2026, TVL-51…TVL-53. Tool Validations' source tabs
  were converted on 21 Dec 2026, TVL-76: their Table · Source is a `Segmented` switch above the tab's content; no nested
  row is left.)*
- **Tabs look like tabs** (approved 14 Dec 2026, UI-44): every tab row (`SectionTabs`, `ResultTabs` and every other
  `overview-tabs` row — the dashboard, Pulse Check, Backlog Health and Documents tabs) is drawn by **one shared rule** in
  `src/fresh.css`, never per page: a **visible rule under the row** (`--field-border`, 3:1), each tab a **box with rounded top
  corners and its own border**, the inactive tabs tinted (`--surface-2`, label `--text-2`), the **chosen tab** on the page
  surface (`--surface`) with an **accent bar on top** (`--accent`), bold, open towards the content (marked by `aria-selected`,
  whatever class a page adds), a **hover** tint (`--accent-soft`) and a **focus ring** inside the tab (2 px `--accent`).
  Tokens only, the same in light and dark; the labels keep 4.5:1 and the borders 3:1. A segmented control (Show: Selected
  month / All months, Data / Live / Sample) is a choice of a setting, not a tab row, and keeps its own look (§7 Filters).
- **Filters**: one filter bar under the panel heading: `MultiSelect` for a filter with several values, a segmented
  control for two to four exclusive options, a search box last, and **Reset filters** (ghost) at the end. Every control of the bar is **36 px high** (`--control-height`), with its label (PI, Person, Review …) **above** it, on one row with the bottoms aligned (product owner, 14 Dec 2026: "all the filters of the same height, aligned in the same row, neat" — "an issue in every page").
- **One filter row you can fold** (approved 2026-12-18, UI-49): every filter row is the shared **`FilterBar`** — a
  table's `toolbar` is wrapped in it by `DataTable`; a page's own filter row is `<FilterBar id label>`. Its filters stand
  on **one line**; what does not fit is hidden whole behind **▾ More filters (n)** (**Fewer filters** puts it away);
  **Reset filters** always stays in view; **▾** (*Fold the filters*) first folds the row to **▸ Filters · n in use**, remembered per
  row. In a table the row has its own line above the table's controls. Never clip a row or give it a scroll bar.
  **Group by** is part of every table's filter row (UI-61, §5): after Reset filters, or — a table without filters —
  as a row of its own that shares the line with the table's controls; it folds with the row.
  An **Epic** filter is the Epic picker of §3: `MultiSelect`, options "#id title".
- **One control height in every row of controls** (approved 14 Dec 2026, UI-43): in every filter bar, controls row and toolbar —
  a table's toolbar and its Group by line, the filter rows of People, PI Review, My PI Review, Tool Validations, Insights and
  the Release pages, the period and source bars, the page actions and a panel heading's actions — **every** text, number,
  search and date field, select, `MultiSelect` button, segmented control and button (ghost, text, primary) is
  **`--control-height` (36 px)** tall, `box-sizing: border-box`, without padding above or below so that its text is never cut (UI-88), and on one line the **bottoms** line up: a label above a field
  (PI, Person …) and a label beside it ("Expiring in the next [10] days", "Group by [ ]") both give the same row, a checkbox
  such as Wrap text stands on it at the same height. A button's label **never wraps** (`white-space: nowrap`); the row wraps
  onto a further line only when it must. It is **one shared rule** in `src/fresh.css` (the list of rows beside the rule; a new row
  joins that list, never a height of its own); the pages do not set a height. Not in pop-ups, drawers and table cells (one-column
  forms, §3).
- **A table's filters** (approved 2026-12-03): the filter bar of a `DataTable` is passed as its **`toolbar`** — one
  `button-row` with `role="group"` and an `aria-label` ("{Table} filters"), on the table's toolbar line left of
  Column options / Wrap text / density / Export, wrapping onto a further line when it does not fit — never a separate bar
  between the panel heading and the table. Its fields filter the rows given to the table, so the table's count, the
  page's tiles and a Total row follow them. Filter by column (§5) is extra, for a table without such a bar.
- **Start of the filter rows** (2026-12-18, UI-56): **Admin → Design defaults → Tabs & filters** sets whether every
  filter row (`FilterBar`) starts folded (built in: open) and whether the Filter by column row starts shown (built in:
  hidden). A row the person folded or opened keeps their choice.
- **Period**: a page with one month only has it in the top bar. A page that offers another period has one drop-down,
  **Period**, first in its **filter row**, then only the fields of the choice (`useReleasePeriod`, `MonthField`; Team
  Capacity CAP-131, Pulse Check and the Release pages QV-134) and no month in the top bar. A page never shows two fields
  for its date.

**Today:** six tab implementations, and the chosen Settings tab is not highlighted; four chip styles; the Region filter
in three forms; "Reset filters" and "Clear filters"; seven period controls.

## 8. Messages

**Owner decision (2026-11-23):** the results of actions go to the top-bar **Background jobs** panel (it keeps its name),
next to the running and finished jobs — not into the page. Warnings about the data shown stay on the page.

| Situation | Use | Wording |
|---|---|---|
| Result of an action (success, error, partly done) | One entry in the top-bar **Background jobs** panel, next to the running and finished jobs; the top-bar button shows how many need a look | "Saved to Git." / "3 of 4 closed. #123: …" — the entry names the item and links to it |
| Long work | A running job in the same panel, turning into its result when it ends | Job label names the item: "Close 2 Features · #123" |
| Warning about the data shown | `Notice` warning on the page (it describes what is on screen, so it stays with it) | What is affected and what to do |
| Help or explanation | ⓘ (`info`) | What it is or what to do, in short sentences: at most 60 words per paragraph or list item (UI-89). No file names, requirement IDs or formulas that a definition already gives |
| No data | `EmptyState` | Title ends with a full stop; the detail says what to do next |
| Loading | `<p className="muted" role="status">` | "Loading {what}…" |

- An error that blocks a form (§3) stays in the form, above its buttons, until it is fixed; it is also kept as a
  Background jobs entry once the form is closed.
- No hand-built `div.notice`; no stacks of old messages on a page.

**Today:** results are shown in the page — 19 hand-built notices and a private `act-message`, ~6 styles each for
loading, success and empty; the "Who are you in Azure DevOps?" empty state has four different details. The top-bar
"Background jobs" panel holds the jobs (New Feature, Bulk actions, Time Writing) and the results of the Release pages'
actions (QV-63) and the results of fetching Azure DevOps from the top bar (⟳ Time Writing, ↻ Refresh, Fetch all, Save
preview, Discard; FET-25); the other pages still show their results in the page.

## 9. KPI tiles and charts

- **Tiles**: `Metrics` / `Metric` only — label, number (one size), optional hint. A tile whose number depends on a
  shared setting carries the item ⚙ after its label (`Metric`'s `setting`, §6).
- **A change on a tile** (2026-12-21, UI-82): one shared delta format, drawn only by `Metric`'s **`delta`** prop
  (`{ value, against, good }`; `unit`, `format`, `percent` optional; `src/metricDelta.ts`): the sign **+** / **−** /
  **±0**, the difference with its unit and an optional percentage (`+40h (+12.5%)`), **green** when the change goes the
  good way (`good: 'up'` or `'down'`), **red** when it goes the bad way, muted ±0, the plain text colour when neither way
  is good; then **against <label>** under the value — or, on a tile whose number is the change (a *Change* tile, no
  `value`), under that number. Team Capacity's cards take the same `delta`; inline in a sentence use `DeltaValue`.
  Never ▲ / ▼, a sign added by hand or "against …" written in a tile's value or hint: a static test fails on it.
- **Tiles per row** (approved 2026-12-03): the shared grid of `Metrics` decides, never the page: up to **four** tiles
  in one row of four columns; **five** in one row; **six** in two rows of three; **seven or eight** in **two even rows of four** (not
  5 + 3); **nine or more** in rows of five. Every tile in a row is as wide as the others. Under 1000 px two columns,
  on a phone one. **Admin → Design defaults → KPI cards** (2026-12-18, UI-55) may set **4, 5 or 6 per row** on a wide
  screen instead of this count rule (Auto, built in) and the room inside a tile (Compact, built in, or Roomy); the
  narrow-screen rule stays.
- **Utilization** (approved 2026-12-03): every utilization in % — a tile's value or hint, a table cell, a Total or
  group row — is drawn with the shared **`Util`** (`components/Util.tsx`) in the **Utilization bands** of the capacity
  settings (Admin → Capacity & time: *Overloaded above*, *Has capacity below*): **↑ over** in `--danger`, **balanced**
  in `--success`, **↓ spare** in `--viz-series-1`, one decimal, "—" without capacity; the % in the column header, not
  the cell (`unit={false}`). A status beside it (e.g. Overloaded) uses the same bands, so status and colour never
  disagree. Never a plain or grey percentage, never another colour rule.
- **Band tint** (2026-12-03, CAP-83, UI-36): a tile that stands for a state gets it from `Metric`'s **`band`** —
  `warning` (amber), `over` (red), `balanced` (green), `spare` (blue) — which tints its background and border from the
  highlight tokens (`--hl-amber-*`, `--hl-red-*`, `--hl-green-*`, `--hl-blue-*`) and sets the label and hint in
  `--text-2` and a `Util` on it in its text token (`--danger-text`, `--success-text`, `--link`), at least 4.5:1 in both
  themes; the hint names a warning state in words ("Actuals not completed · …"), never by colour alone. No page tints a
  tile with its own class or style.
- **Two counts in one tile** (2026-12-03, CAP-83, UI-36): two counts of one subject (e.g. *Not completed (people)*:
  Planning and Actuals) are **one** tile, `MetricPair` — one label, two halves of value and short label split by a
  1 px `--line` divider — in the space of one tile (same width and height as its row; the labels cut with … rather
  than grow it), each half a group named "{label}: {half}, {value} ({note})" with the note as its tooltip. Not more
  than two halves; a third count is its own tile.
- **Charts**: inside `ChartFrame` (`components/WorkloadCharts.tsx`) — legend, Data labels toggle and **Table / Chart**
  toggle, axis names (UI-17).
- More than five values: the palette repeats in a lighter, then a darker shade (`shadeOf`), so two values never share a colour.
- **Colours** of measures are the same everywhere: planned, actual and capacity use the `--viz-series-*` tokens.
- **Size** (approved 2026-11-23): a chart or table panel takes **Width ⅓ / ½ / ⅔ / Full** of the 6-column chart grid
  and **Height Small / Medium / Large**; the owner's size is set in the chart's pop-up (Display), **Size…** or an
  **Arrange** mode; every viewer may resize a chart for themselves with the resize handle; **"Size: yours · Reset to
  default"** shows on a chart with an own size; below 720 px charts are full width and there is no handle.
- **Resize handle** (approved 2026-11-23): the only drag control — a 20 px button on the panel's bottom-right corner;
  a pointer drag snaps to the presets with a dashed outline naming the target size; the arrow keys step, **Enter**
  keeps, **Escape** cancels; `aria-label` "Resize {object}: {size}" plus a polite live region; never shown on phones.

**Today:** about eight tile styles (number sizes 22–32px); six charts without `ChartFrame` (no table view); three
palettes for planned / actual / capacity.

## 10. Release pages

Every stream's Release page (DP, CP, IOCC, Content, Tool Validations, S&S IT, ECP) has the same parts in the same
order; a stream leaves out a part it cannot have, and adds its own columns only after the common ones.

1. **Source bar** — only the controls, right-aligned: **Period** and its fields (§7), ↻ and ⋯; no view name, source,
   when fetched or ⓘ (the page title names the view). The first line of ⋯ (not an action) is the source · when
   fetched or imported; **About this source…** at the end of ⋯ opens a pop-up with that line and the details of the
   data (month filter, items fetched, milestone names, Git copy). Warnings about the data shown stay below the bar.
2. **Counts** — `Metrics`: Releases in the month, Completed, Supported (as the stream counts them), with ⓘ "What was
   counted" for the counting rules. **At most three tiles**: a stream's extra count (CP "QA/QE-signed documents") goes in
   the Releases table's count line, not in a fourth tile. A list behind a count stays a folded table under the tiles
   (DP "Supported releases counted"). A tile the stream has no rule for is left out, and ⓘ says why.
   Tool Validations (TVL-23) shows its counts on its **Master list** tab only, named **Validations in the month**,
   **Completed validations** and **Supported validations**.
3. **Tabs** — **Releases** | **Source data (n)** (the raw query or export rows).
4. **Releases table** (`DataTable`), columns in this order:

| # | Column | Notes |
|---|---|---|
| 1 | Select | Only where bulk Create Features exists; toolbar "n selected · Select all shown · Clear · Create Features (n)" |
| 2 | Release name | Opens the release's documents (▸) |
| 3 | Release | Version or number |
| 4 | Approved | The approval or latest document date; where "Approved" would be wrong the column keeps the stream's own name (Windchill "Latest {date column}", CP "Release Notes signed") |
| 5 | Documents | Count, right-aligned |
| 6… | Stream columns | e.g. Type of Release (IOCC), Container (CP), Locations (Windchill), Milestones (DP) |
| then | Time Writing Feature | With the match % |
| then | Planned (h), Booked (h) | Right-aligned |
| last | QMS-0025 match | Link to the Feature, or ＋ Create Feature |

- **Columns from the QMS-0025 board** (QV-74): Time Writing Feature, Planned (h), Booked (h) and QMS-0025 match are one
  group — heading and body cells carry the one soft tint `--qms-soft` with a `--qms-line` line under the heading (§11),
  set with `className` and `cellClassName` of the column (§5, UI-36), and each heading has the hint "From QMS-0025
  (the Time Writing board)" (`hint`, ⓘ) so the colour is never the only cue. A row's status or due-date tint and the work-item
  colours stay on the other cells (the QMS tint stays on a tinted row); a hovered row mixes its hover colour into the tint;
  Total and group rows, the Source data tabs, Export, published tables and the Monthly pack carry no tint, and the tint is not printed.
- The results of the page's actions (Refresh, Import, Load from Git, Save to Git) go to **Background jobs** (§8); the
  source bar keeps only the warnings about the data shown.

The product owner accepted on 2026-11-23, as built: DP's counting rules behind ⓘ with its counted list folded under the
tiles; the stream's own name for the date column where "Approved" would be wrong; at most three tiles, an extra count
in the table's count line.

**Today:** DP's Releases table shows its query's columns between Select and the common end (Time Writing Feature …
QMS-0025 match) instead of Release name / Release / Approved / Documents. (Tiles left out because the stream's data has
no rule for them — Content: Completed and Supported; Tool Validations, S&S IT, ECP: Completed — follow the rule above.)

## 11. Colours, type and spacing

- **Colours**: only the tokens of `src/index.css` (light and dark). No hard-coded colour in CSS or TSX; a fallback in
  `var(--x, #…)` must equal the token.
- **Utilization colours** (approved 2026-12-03, §9): over `--danger` with ↑, balanced `--success`, spare
  `--viz-series-1` with ↓ — only through `Util` (classes `util-over`, `util-balanced`, `util-spare`), in both themes.
- **Settings icons** (approved 2026-12-03, SET-54): the ⚙ buttons that open settings (class `settings-gear`, §6) use
  their own orange tokens: `--settings-icon` for the glyph, `--settings-icon-hover` for the glyph and
  `--settings-icon-soft` for the background on hover and keyboard focus (light #d9480f / #9a3412 / #fff1e6; dark
  #fb923c / #fdba74 / #3a2414) — at least 3:1 against the background in both themes (measured 4.30:1 light, 7.69:1 dark
  on `--surface`; 4.01:1 / 8.35:1 on `--bg`; 6.60:1 / 8.63:1 on hover). The orange differs from `--accent` and from the
  amber `--warning` in each theme and is used by `settings-gear` only. Disabled: the muted colour of every disabled button.
- **Required fields** (approved 2026-12-12, §3): `--required-soft` (light #fff7e0, dark #2b2410) is the tint of a
  required control until it has a value; the \* and the reason use `--danger-text`, the border of one left empty `--danger`.
- **Alternating section highlight** (approved 2026-12-14, §2, UI-42): `--section-alt` (light #f4f6fa, dark #1e222b) is the
  tint of every second panel on the Admin pages. Measured on it: `--text` 16.40:1 light / 13.22:1 dark, `--text-2`
  6.98:1 / 6.82:1 (at least 4.5:1), `--field-border` 3.48:1 / 4.07:1 (at least 3:1, UI-32); against `--surface`
  1.08:1 / 1.09:1 — a light tint, visibly different from a plain panel, not a colour of its own.
- **Alternating row colours** (2026-12-18, §5, UI-51, KB-351): `--row-stripe` (light #eceff3, dark #1f232c) is the tint
  of every second row of a striped table (`.data-table-striped`, Team Capacity's `.team-capacity-striped`). Measured on
  it: `--text` 15.38:1 light / 13.06:1 dark, `--text-2` 6.55:1 / 6.74:1, `--field-border` 3.26:1 / 4.02:1; against
  `--surface` 1.15:1 / 1.11:1. The light tint is darker than `--surface-2` (1.10:1 on white), which looked white on many
  light screens.
- **QMS-0025 columns** (2026-12-15, QV-74, §10): `--qms-soft` is the tint of the heading and cells of the columns that
  come from the QMS-0025 board and `--qms-line` the line under their heading (light #e1e5fb / #4f46e5, dark #252a5a /
  #818cf8). Measured on the tint, light / dark: `--text` 14.19:1 / 11.19:1, `--text-2` 6.05:1 / 5.78:1 (at least 4.5:1),
  `--qms-line` 5.03:1 / 4.52:1 (at least 3:1); against `--surface` 1.25:1 / 1.29:1; colour distance (CIE76 ΔE) from the
  status bands `--hl-blue-bg` / `--hl-purple-bg` / `--hl-grey-bg` 6.3 / 5.1 / 10.5 light and 16.3 / 11.0 / 27.4 dark,
  from `--section-alt` 10.9 / 27.1. Used by the table columns of §10 only; the product owner may change the hue.
- **Control height** (2026-12-08, UI-40): `--control-height` (36 px, `src/index.css`) is the height of a toolbar's
  fields and buttons — Column options, the density list and Export (KB-241), the whole line of a `oneLine` table and (UI-43) every control of every filter bar, controls row and toolbar. A size,
  not a colour: it is the same in both themes and set once in `:root`.
- **Type scale**, nothing else:

| Use | Size |
|---|---|
| Table headers, eyebrows, small labels | 11px |
| Table cells, help text | 12px |
| Body text, notices, form fields | 13px |
| Panel titles (h2) | 16px |
| Sub-headings (h3) | 14px |
| Top-bar page title | 20px |
| KPI numbers | 24px |

- **Spacing**: the panel, form and table gaps of the shared blocks; no inline `style` for layout (widths and indents
  go in CSS classes).

**Today:** ~200 hard-coded colours (e.g. #773b93 for Features, not the `--feature` token); 33 font sizes; 25 inline
styles; `.metric-grid article` defined six times.

## 12. UI defaults

What a person gets without choosing (the UI/UX reviewer lists every one in its **UI defaults register**):

- **Pre-ticked** only for what is the person's own and safe; never for something that writes for or shares with
  others (other people's items start unticked).
- **Pre-filled** text is a real default the person would keep, never a placeholder that gets saved (e.g. not a
  "Reason for change" that reads as an approval).
- **Pre-selected** choices: when there is exactly one sensible value; with several (overlapping PI / Sprint), nothing
  is chosen and the person must pick.
- **First tab / section**: the overview or the most used one; the last choice is remembered per page.
- **Sort**: newest first for dated lists, by number for work items (Feature number), by name otherwise; the default
  sort shows in the header.
- **Grouping** of a table: none, unless the product owner names one for that table (Team Capacity's Team workload: Role,
  then Region, CAP-80); it shows in the Group by pick lists and a chosen grouping or No grouping wins (§5). A grouping
  only changes how the person's own view is laid out, so it is no "pre-ticked" choice that writes for others.
- **Period**: the top-bar month.
- A default that matters is **visible** on the page (not only in a tooltip), and the same on every page that shows the
  same thing.
- **Which default wins** (approved 2026-12-18, UI-46): the person's own choice → the page's or view's setting for
  everyone → the Admin's **Design default** (Admin → Design defaults) → the built-in value.
- **Admin tunes, rules stay**: an Admin design default may set sizes, formats and counts (pop-up and drawer widths as
  a share of the window with limits, table features and export formats, row density, chart data labels, KPI tiles per
  row, the Filter by column row's start, the date and number format on screen, the team page layout); the safety rules
  of this standard — Cancel first, asking before unsaved changes are lost, nothing pre-ticked that writes for or shares
  with others, confirmations instead of `window.confirm` — and fonts, control heights and colours are fixed and never a
  setting. **Admin → Design defaults** (UI-52, UI-59) has a tab for every kind of component of this standard: the
  settable values with Edit… and a live preview, and the fixed rules read only with a link to their section here.
- **Dates and numbers** (2026-12-18, UI-57; 2026-12-21, UI-80, UI-81): on screen, dates and numbers are written only
  with the shared helpers of `src/format.ts` — `formatDate`, `formatShortDate`, `formatDateTime`, `formatTime` for dates
  and times; `formatNumber`, `formatInteger`, `formatHours`, `formatPercent`, `formatCurrency` for numbers — which follow
  the team's format of **Admin → Design defaults → Dates & numbers**: the date (2026-12-18, 18 Dec 2026 or 18/12/2026,
  or as built in), the hour decimals, the thousands separator and the **number style** 1,234.5, 1.234,5 or 1 234,5. The
  Tool Owner sets it for everyone (shared through Git); there is no person's own date or number format, so the order of
  "Which default wins" ends at the Design default. Never format a date or number on screen by hand (`toLocaleString`,
  `toLocaleDateString`, `toLocaleTimeString`, `Intl.NumberFormat`, a date cut from its ISO text): a static test fails
  on a new call outside `src/format.ts`. Exports, Git files and Azure DevOps writes keep their machine formats (real
  dates and plain numbers in Excel and CSV, an amount as 1,200.00 EUR — `machineNumbers` — file names YYYY-MM-DD),
  whatever the team's format.

## Changes to this standard

The product owner approves this document and every change to it; a change is made in its own pull request with a
change note. The UI/UX reviewer reports a case the standard does not cover under "Not covered", and a rule that is
wrong for a real case as an Improvement to the standard.

| Date | Change | Approved by |
|---|---|---|
| 2026-12-27 | §7 Period, §10 (1): **Period** is one drop-down with its fields in the filter row of Pulse Check and every Release page, with no month in the top bar (QV-134; replaces the toggle Show of 24 Nov 2026); no Product Owner filter on the Release pages. | Product owner, 2026-12-27 |
| 2026-12-26 | §1, §4, §6, §7, §11: a tab row scrolls by itself at every width (UI-91); page actions wrap (UI-92); a pop-up's buttons stay in view (UI-96); tap targets on a phone at least 24 px (UI-97); text contrast at least 4.5 : 1 (UI-98). |
| 2026-12-24 | §7 and §9: nothing left to convert — the filters of **Version history** and **Git history** stand on their table's line, and **six tiles** stand in two rows of three (LIM-395). |
| 2026-12-24 | §4d **Split screens** added, as built for Setup per Epic (CON-163); §3 the one **Epic picker** in use everywhere (UI-85); §5 one shared **Rows drawn at most** and row count (UI-86). | Product owner ("Finish all pending work"), 2026-12-24 |
| 2026-12-24 | §4d **Split screens** added, as built for Setup per Epic (CON-163); §3 the one **Epic picker** in use everywhere (UI-85); §5 one shared **Rows drawn at most** and row count (UI-86); §7 tabs and filters remembered in one way, with one switch (UI-87). | Product owner ("Finish all pending work"), 2026-12-24 |
| 2026-12-21 | §5 Tables: **Column options** — one column settings design on every table (`ColumnOptions`): the board's Column Options pop-up becomes the default and replaces the inline Columns panel of `DataTable`; one label "Column options", Apply / Cancel, Show all, ↑ ↓ and drag, the view for everyone inside it ("There are 2 Different Column Settings across the App - 1 is Column Options and other one is Columns .. I want to make the Design of Column Options as the Default.", "All tables at once", UI-76). | Product owner, 2026-12-19 / 2026-12-21 |
| 2026-12-21 | §12 UI defaults: **one on-screen date and number format** — every date and number on screen through the helpers of `src/format.ts` (also time of day, numbers, percentages and amounts), the **number style** 1,234.5 / 1.234,5 / 1 234,5 in Admin → Design defaults → Dates & numbers, set by the Tool Owner for everyone (no person's own), exports in their machine form, and a static test against formatting by hand (UI-80, UI-81). ("One on-screen date and number format, chosen by the Tool Owner") | Product owner, 2026-12-21 |
| 2026-12-21 | §5 Tables: **Wrap text uses the table's full width** — with Wrap text on the table fills its box and no text block in a cell keeps its own width cap ("it has to take the width of the element's size", UI-78, KB-369). | Product owner, 2026-12-21 |
| 2026-12-21 | §4 Pop-ups: **no browser confirmation pop-ups** — `window.confirm` is no longer acceptable even for a local change; every confirmation is the app's own pop-up (`askConfirm`, shown by `ConfirmHost`): eyebrow, the question as title, what will happen, Cancel then the action (verb + object, `danger-button` for a removal); `pnpm test` fails on a new `window.confirm` (UI-84). | Product owner, 2026-12-21 |
| 2026-12-21 | §9 KPI tiles: **one KPI tile with the change built in** — `Metric`'s `delta` prop draws the sign (+ / − / ±0), the difference with its unit and percentage, green or red by the good direction (plain without one) and "against <label>"; a Change tile is a `Metric` with `delta` and no `value`; ▲ / ▼ and hand-built deltas on tiles are gone, a static test fails on a new one (UI-82). ("One KPI tile with a change (delta) built in") | Product owner, 2026-12-21 |
| 2026-12-21 | §6 Buttons: **the page ⚙ is solid orange** — filled with `--settings-icon`, the glyph in `--surface`, hover / focus `--settings-icon-hover` (SET-57). §7: Tool Validations' **Table · Source** is a `Segmented` view switch, no longer a nested tab row (TVL-76). §1 / §11 (named exception): the **divider of Setup per Epic** sets the Epic list's width the person dragged as a CSS custom property inline, as the column widths of a table do (CON-163). ("settings icon solid orange on every page"; "the Table · Source switch … not a nested tab row"; "divider … can be dragged".) | Product owner, 2026-12-21 |
| 2026-12-21 | §7 Tabs and filters: **three navigation layers as the most** — a page with one view has no tabs; 7 tabs at most as a tab row, above 7 a section index on the left with a filter box — sections open up to 20 items, collapsed above 20 except the current one, the person's choice remembered; every tab findable in the menu search, Ask the app and Home's jump links; (menu group → page → tab), a page's setup is its last tab, and views of one thing (Data · Insights, Table · Source, Table · Chart) are a switch on the panel, not a nested tab row; the nested result row of 15 Dec 2026 is retired (UI-63) | Product owner |
| 2026-12-18 | §12, §1, §4, §4a, §7, §9: **Design defaults is an Admin page with a tab per kind of component** (UI-52, UI-59) — the settable values (Edit… with a live preview) and the fixed rules read only with their section; §4 / §4a **pop-up and drawer widths as a share of the window with an "at least" and an "at most"** (`clamp`, built in the same widths on a 1440 px screen; fonts and control heights fixed; UI-53, UI-54); §1 **the team page layout** with each person's own choice winning and "Team default" shown until they change it (UI-58); §9 **KPI tiles per row** 4, 5 or 6 instead of Auto, and Compact / Roomy (UI-55); §7 **the Filter by column row's start** (UI-56); §12 **dates and numbers only through the shared helpers**, in the team's format (UI-57). ("Make design defaults as a separate page in Admin and move sections as tabs"; "Also bring in the page layout into this"; "Do a clean up"; "Maybe we should set defaults in terms of percentages.. and not fixed numbers"; "Every UI / UX design is there — put it in Design Defaults.") | Product owner, 2026-12-18 |
| 2026-12-18 | §4a Drawers: **the Record forms of Home in a drawer** — Record Risk, Record Improvement and Record AI Initiative open their form (one or more new records) in a `Drawer`, as a page's ＋ button on Home does, instead of a full-size pop-up; their own "Discard the … you typed?" question stays. ("All the home button should be a drawer like the new Buttons.." — REC-18.) | Product owner, 2026-12-18 |
| 2026-12-18 | §12 UI defaults: **which default wins** — own choice → for everyone → Admin Design default → built-in, and **Admin tunes, rules stay** (sizes, formats and counts are settings; the safety rules are not); §4 Pop-ups: **widths** of the default, wide and large pop-ups from Admin → Design defaults → Pop-ups (built-in 620 / 680 / 1180 px); §3 applied to the Design defaults page itself (summaries with Edit…, Reset asks first). ("Lets talk more about defaults, like design defaults"; "Yes, agree with all three.. start the top 10" — UI-45…UI-47.) | Product owner, 2026-12-18 |
| 2026-12-18 | §4 Pop-ups and §4a Drawers: **the unsaved-changes question for every pop-up and drawer**, built into `Modal` and `Drawer` — a changed field makes ×, Escape and (a drawer) a click beside it ask "Discard your changes?" (Keep editing / Discard changes); Cancel and the main action close at once; searches and a table's filters are not changes (UI-48; top-10 design default D4). | Product owner, 2026-12-18 |
| 2026-12-18 | §5 Tables: **Group by ignores case** — "Alex Example" and "ALEX EXAMPLE" are one group, shown in the spelling most rows use; counts and subtotals take every row; the cells unchanged; pick lists once per value. ("Yes, ignore case in Group by." — UI-62.) | Product owner, 2026-12-18 |
| 2026-12-18 | §5 Tables and §7 Tabs and filters: **Group by on every table** — every `DataTable` offers Group by (no Filter by column) in its foldable filter row, by the columns whose values repeat; a table without filters gets a filter row of Group by alone; opt out with `groupFilter={false}` (matrices, own group or total rows, key-value tables, tables in pop-ups); tables with `groupFilter` unchanged. ("I need Group by also as a default Feature like the filter today" — UI-61.) | Product owner, 2026-12-18 |
| 2026-12-18 | §7 Tabs and filters: **one filter row you can fold** — the shared `FilterBar` for every table's filters and the dashboard and insights filter rows: one line, ▾ More filters (n) for what does not fit, Reset filters always in view, ▾ (Fold the filters) folds the row to ▸ Filters · n in use, remembered per row; the fold and More buttons are `--control-height` like the rest of the row. ("I need to be able to Minimize, Filters row.. By default set it in 1 row.. Ensure all icons, buttons are of the same height" — UI-49.) | Product owner, 2026-12-18 |
| 2026-12-17 | §7 Tabs and filters: **Tool Validations' sources are top tabs** — the tab Tool List [Other Source] and its row of source sub tabs give way to one top tab per other source, named after it, each still with the nested row Table and Source; no other change to the nested row rule. ("I want to remove the other sources.. the Windchill, Alm, Npss are sources on its own" — TVL-58.) |
| 2026-12-16 | §3 Forms (shared settings: a summary plus an Edit… pop-up, "nothing shared is saved on a single tick") — **an exception**: in the PI Review Meeting's Conduct PI Meeting confirmation (PIR-280) the tick **"Show the counts on team dividers"** (named "… on group dividers" until PIR-292) is shown inline, with its help line and the note "Saved for everyone when you continue". It is a pending choice (the saved value until touched), **saved by Continue** with the editor's own saver before the build; Cancel discards it; a failed save stays in the pop-up as a "Not saved: …" error Notice. | Product owner, 2026-12-16 |
| 2026-12-15 | §10 Release pages and §11 Colours: **the columns from the QMS-0025 board share one soft tint** — Time Writing Feature, Planned (h), Booked (h) and QMS-0025 match, heading and cells, tokens `--qms-soft` / `--qms-line` (light and dark), with the hint "From QMS-0025 (the Time Writing board)" on each heading; QV-74. (Product owner: "In Release details - give a different colour to the column which is pointing to QMS-0025 ID.. it is confusing.") | Product owner, 2026-12-15 |
| 2026-12-15 | §7 Tabs and filters: **a nested result row** — a tab may hold a second `ResultTabs` row (Tool Validations: Tool List [Other Source] with a sub tab per source, each with Table \| Source; Tool List [TFS] and Validation Documents [TFS] with Table \| Source). ("In tool validation, tool list - where it is both table + source.. can u add it as a sub tab - it is quite confusing." — TVL-51…TVL-54.) | Product owner, 2026-12-15 |
| 2026-12-15 | §10 Release pages and §11 Colours: **the columns from the QMS-0025 board share one soft tint** — Time Writing Feature, Planned (h), Booked (h) and QMS-0025 match, heading and cells, tokens `--qms-soft` / `--qms-line` (light and dark), with the hint "From QMS-0025 (the Time Writing board)" on each heading; QV-74. (Product owner: "In Release details - give a different colour to the column which is pointing to QMS-0025 ID.. it is confusing.") | Pending — product owner |
| 2026-12-14 | §7 Tabs and filters: **tabs look like tabs** — one shared look for `SectionTabs`, `ResultTabs` and every `overview-tabs` row: a visible rule under the row, boxed tabs with rounded tops, tinted inactive tabs, the chosen tab on the surface with an accent bar, hover tint and focus ring, tokens only (UI-44). ("sub pages / tabs … must be clearly identifiable as tabs — today they look like plain text".) | Product owner, 2026-12-14 |
| 2026-12-14 | §7 Tabs and filters and §6 Buttons: **one control height in every row of controls** — every field, select, `MultiSelect`, segmented control and button of a filter bar, controls row or toolbar (a table's toolbar and Group by line, the filter rows of every page, source and period bars, page actions) is `--control-height` (36 px), border-box, bottoms on one line, a button label never wraps, one shared rule in `src/fresh.css`; not in pop-ups, drawers and table cells; §5: **table cells centred, headings on the bottom line with the ⓘ beside the label, row-action buttons one height** (`--row-action-height`, 28 px). ("Ensure all the filters are of the same height, aligned in the same row, neat, clean … It is an issue in every page. Fix it in all places." — UI-43, PIR-250, KB-298.) | Product owner, 2026-12-14 |
| 2026-12-14 | §2 Panels: **Alternating section highlight** — on every Admin menu page, tab and sub-section tab with two or more panels, every second panel tinted (`Page` `alternatePanels`, `.panel[data-section-alt]`), not on one-panel tabs, pop-ups, drawers, My settings or Look & feel; §11: the token `--section-alt` with its measured contrasts. (Product owner: "an alternating light background on every second panel of every Admin page"; UI-42.) | Product owner, 2026-12-14 |
| 2026-12-12 | §3 Forms: **Required fields** replaces "Required and optional" — a red \* (`RequiredMark`) at the end of every required field's label, the legend "\* Required" (`RequiredLegend`) once at the top of each form with a required field, no "(optional)" tag any more; a required control tinted (`--required-soft`) until it has a value and, left empty after use (`:user-invalid`), a red border and its reason; §11: the token `--required-soft`. ("In general highlight all mandatory Fields.. it is not clear today.. add this to ui standards" — chose "Red \* + legend" and "Standard + all forms now"; "I want the input boxes to have different colour so that are cleanly indicative" — chose "Required tinted until filled"; UI-41.) | Product owner, 2026-12-12 |
| 2026-12-09 | §5 Tables: on the one line of a table's controls (UI-40) **the table's own actions** (`DataTable` `actions`) stand first among its actions on the right — first ↻ "Read the created Features again" of Improvements and AI Initiatives, before on a line of its own above the table (RFE-06). | Product owner, 2026-12-09 |
| 2026-12-08 | §5 Tables: **a table's controls on one line** (`DataTable` `oneLine`, first the records pages) — filters, Search, Reset filters, Filter by column, Group by, then the table's actions on the right, one wrapping line, a filter's label inside its button (`MultiSelect` `inlineLabel`), 12 px fields on that line; §11: **control height** `--control-height` (36 px). ("Fix the sizing, arrange it in 1 row." — UI-40, REC-10.) | Product owner, 2026-12-08 (asked for the one row on Risks; the rule written with it) |
| 2026-12-08 | §3 Forms: **Record forms — just the field and its count** ("I don't need additional details or wordings here — just the field and the char count"): no help line under the fields of the Record pop-up and Change…, a character count under a text with a limit, a picked value's Examples, one ⓘ for the rules; dropdown values with Examples shown as a second line in the searchable select (RCF-19, RCF-21). | Product owner, 2026-12-08 |
| 2026-12-06 | §4c **Guided tour** added — `GuidedTour`: highlight with the rest dimmed, a pop-up next to the element (centred when the element is not shown), Step n of m, Skip tour / Back / Next / Finish, the page behind not operable, Finish / Skip tour / Escape end it without asking, focus as §4, the position the only inline style. First used by the guided tour (TOUR-01…TOUR-09). | Product owner, 2026-12-06 ("Approve new rule §4c") |
| 2026-12-06 | §4c: a step points at the **exact button or field** it names (`findTourTarget`, TOUR-10), not a whole page; the tour only points. |
| 2026-12-05 | §12 Pre-ticked — **an exception**: in Team overview's publish pop-up the **Tabs** (PUB-16) are **all ticked by default**, so the whole page is published unless the publisher unticks a tab; the publisher has already chosen to publish the page, and People's figures stay on the safe choices (Totals only, Hide figures from fewer than 3 people). | Product owner, 2026-12-05 ("When I publish them the complete dashboard had to be published.. all pages") |
| 2026-12-03 | §5 Tables: **Group by on the filters' line** — a table with Group by only and its filters as its `toolbar` has Group by, then by and Expand all / Collapse all on the filters' line after Reset filters, wrapping (fields at least 110 px there); **Default grouping** — none unless named for a table, a chosen grouping or No grouping wins; §7: Team Capacity's Team workload converted to the `toolbar` filter bar (its Product owner filter removed); §12: **Grouping** among the defaults. ("group by in team capacity can be moved to the same row as Filters", "By default - Group it by Role and then by Region on Team Capacity.", "remove Product Owner filter in team capacity" — UI-37, CAP-80, CAP-66.) | Product owner, 2026-12-03 |
| 2026-12-03 | §1 Page layout: **a page's own controls row** (source, period or filter bar) shares the row of the page actions (`Page` `bar`), ⚙ last — the rule the Release pages, Pulse Check, Team overview and My Tasks [Board] already follow (UI-33, QV-73), now written in the standard. §8 (no change to the rule): the result of ⟳ Time Writing, ↻ Refresh and the other fetches of Azure DevOps is a Background jobs entry, no longer a notice above every page (FET-25). | Product owner, 2026-12-03 |
| 2026-12-03 | §5 Tables: **row-part highlight** (`cellClassName` with a band-tint class; body rows only, over the stripes, never exported); §9 KPI tiles: **band tint** of a tile (`Metric` `band`: warning, over, balanced, spare from the `--hl-*` tokens, text at 4.5:1) and **two counts in one tile** (`MetricPair`, the size of one tile). ("Maybe highlight the whole block for actual hours based on the status.. in team Capacity", "-- KPI Card", "Split the last card … into 2", "Fit both in that same space.." — CAP-83, UI-36.) | Product owner, 2026-12-03 (asked for the highlight and the split tile; the rules written with them) |
| 2026-12-03 | §7 Tabs and filters: **a table's filters** are its `DataTable` `toolbar` — one `button-row` group on the toolbar line, wrapping — with the pages to convert named (Team Capacity's Team workload, Version history; the own wrappers of People, PI Review, My PI Review, Tool Validations); §9 KPI tiles: **tiles per row** (up to four in one row, five or six in rows of five, seven or eight in two even rows of four, nine or more in rows of five; six as 5 + 1 still to convert) and **utilization** always with `Util` in the Utilization bands, a status beside it on the same bands (CAP-81); §11: the utilization colours `--danger` / `--success` / `--viz-series-1`. ("Yes, standardize it - any which way it is fine" — KB-241, CAP-66, CAP-81.) | Product owner, 2026-12-03 |
| 2026-12-03 | §6 Buttons: **Colour of the settings icons** changed from the accent colour to **orange** — the tokens `--settings-icon`, `--settings-icon-hover` and `--settings-icon-soft` (light and dark), used by `settings-gear` only and different from the accent colour and the amber of warnings; §11: the tokens and their contrast figures (4.30:1 light, 7.69:1 dark on a tile or panel). ("Make the settings icon orange, more visible." — SET-54.) | Product owner, 2026-12-03 |
| 2026-12-03 | §6 Buttons: **Setting of an item** added — the item ⚙ "Change <setting>" right after the label of a tile or the title of a panel, opening only that setting; **Settings of a page** changed from the Admin sections as tabs to a **list of the individual settings** of the page, each opening its editor in the same pop-up under "← All settings for <page>" (the symbol **←** added for it); **Colour of the settings icons** — every ⚙ that opens settings in the accent colour (`settings-gear`); §9: a `Metric` may carry the item ⚙; §11: the tokens of the settings icons. ("I want to make the setting button in all pages in a very targetted way.. Like If it has a setting the add just that when they press it."; "give those Settings Icon a different color" — SET-46…SET-54.) | Product owner, 2026-12-03 |
| 2026-11-30 | §6 Buttons: **↑ / ↓** added to the symbols — move a row or item in its list, each a `text-button` named "Move {item} up" / "Move {item} down". §3 Forms: **file upload** is the shared `FileButton` (a real button, keyboard reachable — never a label around a hidden input). §4 Pop-ups: **unsaved changes in a full-size pop-up** — Close / × / Escape ask Keep editing / Discard changes. §4b **Slide viewer** added: Fit to window / Actual size, ← → Home End, "Slide n of N: title" announced, focus back to the opener. First used by the PI Review Meeting (independent review `PM-48`, `PM-11`, `PM-13`, `PM-64`, `PM-83`). | Product owner, 2026-11-30 |
| 2026-11-30 | §12 Pre-ticked — **an exception**: in the PI Review Meeting's Conduct footer **"Also save a copy to Git"** (CON-151) is **ticked by default**, although the copy is shared with everyone who reads the data repository; unticked and disabled with the reason where the copy cannot be saved. | Product owner, 2026-11-30 (decision D5) |
| 2026-11-30 | §3 Forms (and §7 Filters): **one Epic picker** — several Epics: the shared `MultiSelect` showing "#id title"; one Epic: a searchable select showing "#id title"; the pickers that differ today are listed in KNOWN-ISSUES OI-22, to be brought in line by the stream-setup changes (review findings `SE-51`, `SE-57`). | Product owner, 2026-11-30 |
| 2026-11-25 | §4 Pop-ups: **full-size pop-up** — `Modal` `full` for long lists and bulk actions: the window less a 20 px margin with the page dimmed behind, rounded corners, header and actions fixed and only the list scrolling, the whole screen on a phone; first used by the DP and IOCC bulk Create Features ("make the Bulk create Pop Up screen as full screen size… but still like a Pop Up", UI-30). | Product owner, 2026-11-25 |
| 2026-11-25 | §5 Tables: **Group by and Filter by column** — built once into `DataTable` and switched on per table (the On-Demand Table pages first): one row under the toolbar with Filter by column, Group by / then by (up to four levels), Expand all / Collapse all; the filter row under the headings (text, or a pick list for a column with a list); group rows ▸ / ▾ with column, value, "(blank)" last and the count; part of the table's view with **Start collapsed** in the Save view for everyone pop-up ("Add Group by, Filter by Column options to the Table page defaults … Along with Group by we will need collapse and Expand as well", UI-25…UI-28, OND-132). | Product owner, 2026-11-25 |
| 2026-11-25 | §5 Tables: **sticky horizontal scroll bar** — a table wider than its box keeps its horizontal scroll bar at the bottom of the screen right above the sticky footer while its own bottom is out of view, and it goes when the bottom shows; built once into `DataTable` for every table ("The horizontal scrolling should be sticky to above the footer", UI-24). | Product owner, 2026-11-25 |
| 2026-11-26 | §6 Buttons: **Settings of a page** — ⚙ "Settings for <page>" opening the page's Admin sections in a pop-up as tabs, each with Open in Admin →, shown only to those who may change one of them; first used by Time Writing, My Tasks [Board], the Release Details pages, Team overview, My dashboard and Pulse Check ("Add Settings in the respective views. Make it visible for appropriate people.", SET-32…SET-35). | Product owner, 2026-11-26 |
| 2026-11-25 | §6 Buttons: **⚙** added to the symbols as "open the setup of this page" — an icon-only `ghost` button in the page actions, `aria-label` and title the setup page's name, shown exactly when that Admin page is in the viewer's menu; first used by My PI Review and PI Review for Admin → Feature & PI setup → PI Review form (PIR-29, PIR-30). | Product owner, 2026-11-25 |
| 2026-11-25 | §12 Pre-selected — **an exception**: in the PI review form (Write review…, PIR-13) and the Close pop-up's PI review (PIR-18) **Move to next PI = No is pre-selected**, although the answer is posted to the Feature's Discussion for others to read ("Default Move to next PI = No"). The Review meeting advice keeps no default and must be chosen; the pre-selected No shows in the form and in the Preview before posting. | Product owner, 2026-11-25 |
| 2026-11-24 | §7 Period: **Show: Selected month / All months** is a segmented toggle, no longer a drop-down repeating the month ("Month is repeating … make it as a Toggle", QV-71). | Product owner, 2026-11-24 |
| 2026-11-24 | §3 Missing permission — **row buttons with a reason per row** (an exception): on the Tool Validations Master list a tool from Azure DevOps has Edit and Remove disabled with its own reason as each button's tooltip (Edit: change it in Azure DevOps; Remove: until Azure DevOps no longer returns it), and one line above the table covers both, with Edit notes… for the notes (TVL-30). | Product owner, 2026-11-24 |
| 2026-11-24 | §10 (2) Counts: Tool Validations shows them on its Master list tab only, as Validations ("Keep the Supported Validations and Completed Validation Card only in Master List", TVL-23). | Product owner, 2026-11-24 |
| 2026-11-24 | §10 (1) Source bar: the name · source · fetched text and ⓘ Info removed from the bar ("It's duplicating info"), on every Release page; Show, ↻ and ⋯ stay, right-aligned; source · fetched is the first line of ⋯ and the details are behind ⋯ → About this source… (QV-62, QV-70). | Product owner, 2026-11-24 |
| 2026-11-23 | §4a Drawers added: one record of a table viewed and edited in a drawer from the right (the On-Demand row drawer, OND-27…OND-29). | Product owner, 2026-11-23 |
| 2026-11-23 | v10.1 chart resizing: §9 chart **Size** and the **Resize handle** control; §2 the **chart header**; §3 the per-object ⋯ menu exception to CON-102 (CHT-15…CHT-25, OND-61, DSH-13). | Product owner, 2026-11-23 |
| 2026-11-23 | §2 chart header **without the type eyebrow** ("I don't want the chart type at the top"): title, ⓘ (the type is its first line) and "Filtered" only, for the Insights and On-Demand Dashboard chart panels, KPI cards and the pop-up preview; the app's own panels keep their eyebrows (CHT-39). | Product owner, 2026-11-23 |
