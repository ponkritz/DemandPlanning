---
name: ui-forms
description: How to build forms in the Demand Planning app — shared settings as a summary plus Edit… pop-up, one-column fields, required fields (red * and "* Required" legend), Cancel then the main action, button verbs, errors, disabled buttons that say why, and missing Azure DevOps permissions with useWriteBlock / WriteBlocked (UI-STANDARDS §3). Use for any input field, settings editor or write button.
---

# Forms (UI-STANDARDS §3)

## Building blocks

- `SettingsSummary` — `src/components/ui.tsx` (`rows: [label, value][]`; empty values show "—"; a row may add its own action as a third element — the **Edit…** of one setting, named "Edit <setting>…")
- `Modal` — `src/components/ui.tsx` (the editor of shared settings; see `ui-popups`)
- `Notice` — `src/components/ui.tsx` (`tone="error"` above the buttons)
- `WriteBlocked` — `src/components/ui.tsx` (the visible reason line; renders nothing when the reason is empty)
- `useWriteBlock` — `src/useCan.ts` (`why(action)`: one button's reason; `note(...actions)`: one line for a toolbar or table; `noteFor(where, ...actions)`: a Git save)
- `SaveQueueStatus` — `src/components/ui.tsx` (waiting / failed saves of a shared Git file, with Retry)
- `MultiSelect` — `src/components/MultiSelect.tsx`, `PersonPicker` — `src/components/PersonPicker.tsx` (multi-value and person fields)
- `RequiredMark` — `src/components/ui.tsx` (the red * at the end of a required field's label: put it with the label's text in a `field-label` span)
- `RequiredLegend` — `src/components/ui.tsx` ("* Required", once at the top of a form with a required field)
- `--required-soft` — `src/index.css` (the tint of a required control until it has a value)
- `FileButton` — `src/components/ui.tsx` (a file chosen from this computer — Upload template…, Replace template…: a real button that opens the file picker of a hidden input, so it is reached and used with the keyboard; `label`, `accept`, `onFile`, `inputLabel`, `disabled`, `title`)

## Rules

- **Shared settings**: the page shows a `SettingsSummary` of the saved values and an **Edit…** (`ghost`) button that opens the form in a `Modal`. Nothing shared saves on a keystroke or a single tick — every shared change has a Save. Where the summary holds several settings that are also opened from a page's ⚙ (Capacity and absence), each row has its own **Edit…** opening that one setting's editor — the same component the ⚙ pop-up shows (SET-47).
- **Layout**: one column. Per field: label above the input, help (`<small>`) under it. `form-row` only for two short fields that belong together (From / To).
- **Record forms** (risks, improvements, AI initiatives — the Record pop-up and Change…): no help line under a field; a text with a limit shows only its count (`field-count`, "35 / 2,000"), a picked dropdown value its Examples (`field-examples`), all tied with `aria-describedby`; the rules in one ⓘ of the pop-up (UI-STANDARDS §3, RCF-21). Dropdown values with examples: the shared searchable select with the option's `detail`.
- **Required fields** (UI-STANDARDS §3, approved 2026-12-12, UI-41): every required field's label ends with `<RequiredMark />`, inside the label's `<span className="field-label">` with the label's text (labels are grid boxes: a mark of its own would be a line of its own); the control carries `required` — or `aria-required="true"` when the check is in code and the form's submit must still reach it (a form whose main button is not disabled while the field is empty), and for `SearchSelect` / `PersonPicker` / `MultiSelect` their `required` prop. A form (pop-up, drawer edit, inline form, settings editor) with at least one required field has `<RequiredLegend />` once, as its first child (conditional when the required fields are). The tint until filled (`--required-soft`), the red border and "Required: fill this in." once left empty come from the CSS on `[required]` — nothing to write per field. **No "(optional)"**: a field without * is optional. A required field without a visible label (a table cell, a list row) gets the * in its column heading or its fieldset legend.
- **Buttons**: bottom right — **Cancel** (`ghost`) first, the **main action** (`primary`) last. One primary per form. In a pop-up they sit in `.modal-actions`.
- **Main action label**: a verb with its object — **Save**, **Save to Git** (when the result is a commit), **Add …**, **Create N Features**, **Close N items**, **Remove …**. Never Apply, OK, Done, Confirm.
- **Errors**: one `<Notice tone="error">` above the buttons saying what is wrong and what to do. It stays until fixed and is also kept as a Background jobs entry once the form closes.
- **Disabled main button always says why** in visible text next to it — not only a tooltip.
- **File upload** (§3): the shared `FileButton` — a real button, reached with Tab, Enter opens the file picker; never a `<label>` around a hidden file input. As a panel's main action it goes in the panel's `action` slot with `WriteBlocked` under the heading.
- **Missing permission (CON-102)**: a button that changes Azure DevOps is **disabled, not hidden**; reason from `useWriteBlock()`, shown with `WriteBlocked` next to it. A table of row buttons: one `WriteBlocked` line above the table; each row button carries the same reason as `title`.
- **Epic picker** (one way everywhere): **several Epics** → `MultiSelect` with `search`, options ``[String(epic.id), `#${epic.id} ${epic.title}`]``; **one Epic** → a searchable select with the same "#id title" options. There is no shared searchable select yet: the first change that needs one adds it to `src/components` and lists it under Building blocks here. Never a typed Epic ID, comma-separated IDs, a checkbox list or chips + "Add Epic…" select of its own, a plain `<select>` without search, or "title (#id)".
- **Exception**: a per-object ⋯ menu (chart, block, row) is **hidden** for people who cannot set that object up, when the page-level ⋯ keeps the same actions disabled with their reason.

## Pattern — field set inside an editor pop-up

```tsx
const { why } = useWriteBlock()
const blocked = why('capacity.settings')
<Modal eyebrow="SETTINGS · CAPACITY" title="Edit capacity" onClose={close}>
  <form onSubmit={(event) => { event.preventDefault(); void save() }}>
    <RequiredLegend />
    <label><span className="field-label">Hours per day<RequiredMark /></span><input type="number" required value={hours} onChange={(e) => setHours(e.target.value)} /></label>
    <small>Used for every person without their own hours.</small>
    <label>Note<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
    {error && <Notice tone="error">{error} Check the value and save again.</Notice>}
    <div className="modal-actions">
      <WriteBlocked reason={blocked} />
      <button type="button" className="ghost" onClick={close}>Cancel</button>
      <button className="primary" disabled={Boolean(blocked) || saving}>{saving ? 'Saving…' : 'Save to Git'}</button>
    </div>
  </form>
</Modal>
```

Copy the label / input / help markup from an existing editor in the same area so field spacing matches; never add inline `style` for spacing.

## Pattern — upload a file (a panel's action)

```tsx
const why = block || (busy ? 'Saving the template to Git — see Background jobs.' : '')
<Panel eyebrow="PI REVIEW" title="Meeting template (PowerPoint)" info={…}
  action={<FileButton label={present ? 'Replace template…' : 'Upload template…'} inputLabel="Upload a PI Review Meeting template (.pptx)" accept=".pptx" disabled={Boolean(why)} title={why || undefined} onFile={(file) => void upload(file)} />}>
  <WriteBlocked reason={why} />
  {/* summary, then the other actions (Remove …, Download …) */}
</Panel>
```

## Do not

- Inline editing of shared settings, or saving on change. The one named exception (2026-12-16, PIR-280): the "Show the counts on team dividers" tick in the Conduct PI Meeting confirmation, a pending choice saved by Continue.
- Primary first, two primaries, or the verbs Apply / OK / Done / Confirm.
- A hand-built error box (`div.error`, red text).
- A disabled button with only a `title` tooltip, or a write button hidden because of a permission.
- "(optional)", "— required" or "(required)" in a label, a * typed into the label text, a hand-built red star, or `<RequiredMark />` straight after the label text without the `field-label` span.
- A required field without its * (or a * on a field the code does not require), or a form with required fields and no `RequiredLegend`.
- A `<label>` around a hidden `<input type="file">` as an upload button (Tab never reaches it) — use `FileButton`.
- An Epic chosen any other way than the Epic picker (typed IDs, own checkbox list, chips + select, plain select).

## Checklist

- [ ] Shared settings: summary + Edit… + Save.
- [ ] One column, labels above, help below (a Record form: only the count and a picked value's Examples).
- [ ] Every required field: `RequiredMark` in the label's `field-label` span and `required` / `aria-required` on the control; one `RequiredLegend` at the top of the form; no "(optional)" anywhere (`tests/required-fields.test.mjs` scans for it).
- [ ] Cancel (ghost) then one primary with a verb + object.
- [ ] Error Notice above the buttons; every disabled button says why; `WriteBlocked` for permissions.
- [ ] A file upload is a `FileButton` (Tab reaches it, Enter opens the file picker).
- [ ] Epics chosen with the Epic picker: several → `MultiSelect` with `search`; one → a searchable select; options "#id title".
