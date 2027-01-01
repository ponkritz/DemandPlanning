// UI-52, UI-59 (product owner, 18 Dec 2026: "Make design defaults as a separate page in Admin and move sections as tabs";
// "Every UI / UX design is there — put it in Design Defaults"): the tabs of Admin → Design defaults, one per kind of
// component of docs/UI-STANDARDS.md, in its order. `heading` is the standard's own section heading (its Documentation
// link); `settable` tabs have a summary with Edit… (sizes, formats and counts only, UI-46); every tab lists the fixed
// rules of its kind — read only, never a setting (UI-STANDARDS §12 "Admin tunes, rules stay").
export type DesignTabKey = 'layout' | 'panels' | 'forms' | 'popups' | 'drawers' | 'tables' | 'buttons' | 'filters' | 'messages' | 'kpi' | 'charts' | 'colours' | 'formats' | 'defaults'
export interface DesignTab { key: DesignTabKey; label: string; heading: string; settable: boolean; rules: string[] }

export const designTabs: DesignTab[] = [
  { key: 'layout', label: 'Page layout', heading: '1. Page layout', settable: true, rules: [
    'Every page is built with Page: an intro sentence, then the page actions, KPI tiles and panels in that order.',
    'A page fills the width beside the menu inside a thin border; no page sets its own outer margins or maximum width.',
    'Each person may set their own margins and border in Look & feel → Page layout; their own choice wins over the team default.',
  ] },
  { key: 'panels', label: 'Panels', heading: '2. Panels', settable: false, rules: [
    'Every box of content is a Panel or a TablePanel: eyebrow in ALL CAPS, title in sentence case, ⓘ for help.',
    'On the Admin pages every second panel is tinted (--section-alt); not in pop-ups, drawers, My settings or Look & feel.',
    'A panel\'s actions stand in its heading on the right.',
  ] },
  { key: 'forms', label: 'Forms', heading: '3. Forms', settable: false, rules: [
    'Shared settings are a summary with Edit…: nothing shared is saved on a single tick.',
    'Fields in one column; a required field has a red * and the form the legend "* Required".',
    'Cancel first, then the main action; a disabled button says why (WriteBlocked).',
  ] },
  { key: 'popups', label: 'Pop-ups', heading: '4. Pop-ups', settable: true, rules: [
    'Every dialog is a Modal: eyebrow AREA · CONTEXT, title in sentence case, Cancel then the main action.',
    'A pop-up asks "Discard your changes?" before unsaved changes are lost; Escape and × close it, the keyboard stays inside.',
    'Confirmations are pop-ups that name what will change, never window.confirm.',
  ] },
  { key: 'drawers', label: 'Drawers', heading: '4a. Drawers', settable: true, rules: [
    'One record of a table opens in a Drawer from the right, from its row; the full width on a phone.',
    'Read only first, with Remove and Edit in the footer; in edit mode Cancel then Save.',
    'Unsaved edits ask first; focus returns to the row on close.',
  ] },
  { key: 'tables', label: 'Tables', heading: '5. Tables', settable: true, rules: [
    'Every list of records is a DataTable inside a TablePanel, with sortable headings, counts and an empty message.',
    'Numbers right-aligned with the unit in the heading; the Actions column last; sticky headings and scroll bar.',
    'Each person\'s own widths, column order, hidden columns, wrap and density per table win over these defaults.',
  ] },
  { key: 'buttons', label: 'Buttons', heading: '6. Buttons', settable: false, rules: [
    'Four kinds only: primary, ghost, text-button and danger-button.',
    'Only the listed symbols (＋ ↻ ✕ ⚙ ← ↑ ↓ …); an icon-only button has an aria-label.',
    'Every ⚙ that opens settings is orange (--settings-icon).',
  ] },
  { key: 'filters', label: 'Tabs & filters', heading: '7. Tabs and filters', settable: true, rules: [
    'Sections of a page are SectionTabs, views of one result ResultTabs; the last tab is remembered per page.',
    'One filter bar: MultiSelect, segmented controls, search last and Reset filters; every control 36 px high.',
    'Period: the top-bar month, or one Period drop-down with its fields in the filter row.',
  ] },
  { key: 'messages', label: 'Messages', heading: '8. Messages', settable: false, rules: [
    'The result of an action is a Background jobs entry; a warning about the data shown is a Notice.',
    'Help is an ⓘ; an empty list says why with EmptyState; loading shows one line.',
  ] },
  { key: 'kpi', label: 'KPI cards', heading: '9. KPI tiles and charts', settable: true, rules: [
    'Tiles are Metrics / Metric only: label, one number size, optional hint; a tile that stands for a state gets its band tint.',
    'Utilization always with Util in the Utilization bands; two counts of one subject are one MetricPair tile.',
    'Under 1000 px two tiles per row, on a phone one.',
  ] },
  { key: 'charts', label: 'Charts', heading: '9. KPI tiles and charts', settable: true, rules: [
    'Every chart is inside ChartFrame: legend, Data labels and Table / Chart.',
    'Planned, actual and capacity keep their colours everywhere (--viz-series-*, --viz-capacity).',
    'Sizes ⅓ / ½ / ⅔ / Full and Small / Medium / Large; every viewer may resize a chart for themselves.',
  ] },
  { key: 'colours', label: 'Colours & type', heading: '11. Colours, type and spacing', settable: false, rules: [
    'Only the colour tokens of index.css, light and dark, with text at 4.5:1 and borders at 3:1.',
    'Seven font sizes; font sizes and control heights are fixed.',
    'No inline style for layout: widths, gaps and indents are CSS classes.',
  ] },
  { key: 'formats', label: 'Dates & numbers', heading: '12. UI defaults', settable: true, rules: [
    'Exports keep their own formats: real dates in Excel and CSV (with the Excel date format of Tables), file names YYYY-MM-DD.',
    'Every date and number on screen comes from the shared formatter (src/format.ts), never formatted by hand; set for everyone, no person\'s own format.',
    'Months and the business "today" are UTC (NAV-51); dates are shown in the viewer\'s time zone.',
  ] },
  { key: 'defaults', label: 'UI defaults', heading: '12. UI defaults', settable: false, rules: [
    'Which default wins: the person\'s own choice → the page\'s or view\'s setting for everyone → these Design defaults → the built-in value.',
    'Pre-ticked only for what is the person\'s own and safe; never something that writes for or shares with others.',
    'Pre-selected only with one sensible value; the first tab is the overview or the most used one; the period is the top-bar month.',
    'Admin tunes sizes, formats and counts; the safety rules (Cancel first, asking before unsaved changes are lost, confirmations) are fixed.',
  ] },
]

// UI-63: the 14 kinds in two sections of the page's index — how a page is laid out, and what stands in it.
export const designGroups: { label: string; keys: DesignTabKey[] }[] = [
  { label: 'Layout', keys: ['layout', 'panels', 'popups', 'drawers', 'tables', 'filters', 'colours'] },
  { label: 'Content', keys: ['forms', 'buttons', 'messages', 'kpi', 'charts', 'formats', 'defaults'] },
]
