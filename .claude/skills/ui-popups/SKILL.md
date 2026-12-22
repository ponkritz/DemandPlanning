---
name: ui-popups
description: How to build pop-ups in the Demand Planning app with Modal — eyebrow and title, default / wide / full sizes, footer order, keyboard and click-outside behaviour, unsaved changes, confirmations instead of window.confirm, the page ⚙ settings pop-up and the slide viewer (UI-STANDARDS §4, §4b). Use for any dialog, confirmation or bulk-action window.
---

# Pop-ups (UI-STANDARDS §4, §4b)

## Building blocks

- `Modal` — `src/components/ui.tsx` (props: `eyebrow` (required), `title`, `onClose`, `wide`, `full`, `form`, `blocking`)
- `askConfirm` — `src/confirm.ts` (a confirmation: `await askConfirm({ eyebrow, title, body, action, danger })` → true only from the action; UI-84)
- `ConfirmHost` — `src/components/ui.tsx` (shows the askConfirm questions as a `Modal`; mounted once in `App` — never mount another)
- `SettingsDialog` — `src/components/PageSettings.tsx` (the ⚙ pop-up: the list of a page's settings — "Settings for <page>" — or one setting of an item ⚙)
- `Segmented` — `src/components/ui.tsx` (Fit to window / Actual size of a slide viewer)
- `MeetingDeck` — `src/components/PiMeetingDeck.tsx` (the slide viewer as built for the PI Review Meeting: copy its parts)

## Rules

- **Eyebrow** `AREA · CONTEXT` in ALL CAPS (e.g. `AZURE DEVOPS WRITE`, `SETTINGS · CAPACITY`). **Title** in sentence case.
- **Size**:
  - default — a form;
  - `wide` — a table or a multi-column editor;
  - `full` — a long list or a bulk action: the window less a 20 px margin, header and actions fixed, only the part with class `modal-scroll` scrolls (whole screen on a phone).
- **Width**: never your own. The default, `wide` and the large editors take the team's width from Admin → Design defaults → Pop-ups — a share of the window with an at least and an at most (`--popup-width`, `--popup-wide-width`, `--popup-large-width`, each a CSS `clamp`; UI-53). A large editor uses `width:min(var(--popup-large-width,1180px),100%)` in `src/fresh.css`.
- **Footer**: `<div className="modal-actions">` — Cancel (`ghost`) first, the main action (`primary`) last (see `ui-forms`).
- `Modal` already handles: focus moves in, Tab stays inside, Escape and × close, focus returns to the opener. Do not re-implement any of it. When the opener was disabled or is gone by the time the pop-up opens or closes (a button disabled while a background job prepares the pop-up; a Remove button removed by the removal), pass `restoreFocus={() => element}` — as `Drawer` does.
- **Click beside**: a pop-up with input stays open (default `form={true}`); a pop-up without input passes `form={false}` to close on that click.
- `blocking` only for a pop-up that must be answered (no ×, Escape does nothing) — rare; name it in the PR.
- **Unsaved changes — built in** (UI-48): every `Modal` with input notices a field typed in, ticked or chosen (not a search or a table's filters) and then asks on × and Escape: "Discard your changes?" — **Keep editing** then **Discard changes**. Do not build your own question; Cancel and the main action close at once. Pass `dirty` when the pop-up knows better (e.g. changes kept outside its fields); mark a field that is not a change (a filter inside the pop-up) with `data-guard="off"`; `guard={false}` only for a pop-up that asks in its own words (name it in the PR).
- **Slide viewer** (§4b): a `full` `Modal`, one 16:9 slide at a time; under it **Previous** / **Next** (`ghost`), "n / N", `Segmented` **Fit to window** (default) / **Actual size**; ← → Home End with the focus on the slides; a polite live region says "Slide n of N: {title}"; `restoreFocus` returns the focus to the opener when it was disabled while the deck was prepared.
- **Confirmations** (UI-84): **never** `window.confirm` (nor a bare `confirm()`) — `pnpm test` fails on it (`tests/no-window-confirm.test.mjs`). A yes / no question is `askConfirm` (it returns a promise: `if (!(await askConfirm({…}))) return`, or make the click handler `async`): eyebrow `AREA · CONTEXT`, the question as a sentence-case title, a body that says what will happen (a blank line starts a paragraph), the action a verb with its object ("Remove server", "Discard changes") and `danger: true` for a removal or a reset. Cancel, × and Escape answer no; a click beside it does nothing (UI-19); the focus lands on the pop-up, Enter there is the action, Enter on Cancel is Cancel. A confirmation that must show a list, a choice or a field is its own `Modal` that **names what will change** (like the Close pop-up).

## Pattern — a yes / no confirmation

```tsx
onClick={async () => { if (await askConfirm({ eyebrow: 'SETTINGS · SERVERS AND PATS', title: 'Remove this server?', body: `Remove ${server.label} and its PAT from this browser?`, action: 'Remove server', danger: true })) remove(server) }}
```

## Pattern — a confirmation that shows more (its own Modal)

```tsx
{confirming && <Modal eyebrow="SETTINGS · STREAMS" title={`Remove ${stream.name}?`} onClose={() => setConfirming(false)} form={false}>
  <p>This removes the stream and its mapping for everyone. Its releases stay in Git.</p>
  <div className="modal-actions">
    <button type="button" className="ghost" onClick={() => setConfirming(false)}>Cancel</button>
    <button type="button" className="danger-button" onClick={remove}>Remove {stream.name}</button>
  </div>
</Modal>}
```

## Pattern — full-size bulk pop-up

```tsx
<Modal eyebrow="AZURE DEVOPS WRITE" title={`Create ${rows.length} Features`} full onClose={close}>
  <div className="modal-scroll">{/* DataTable of the rows — see ui-tables */}</div>
  <div className="modal-actions">
    <button type="button" className="ghost" onClick={close}>Cancel</button>
    <button type="button" className="primary" onClick={create}>Create {rows.length} Features</button>
  </div>
</Modal>
```

## Do not

- A hand-built dialog, overlay or backdrop, or a third-party modal.
- Title Case titles; a footer with another class (`dialog-buttons`, `button-row` at the bottom).
- `window.confirm` / `confirm()` for anything (use `askConfirm`); `window.alert`.
- A second `ConfirmHost`, or a yes / no confirmation built by hand where `askConfirm` fits.

## Checklist

- [ ] `Modal` with ALL-CAPS eyebrow and a sentence-case title.
- [ ] Right size (default / `wide` / `full` with `modal-scroll`).
- [ ] `.modal-actions`: Cancel first, one primary (or `danger-button`) last.
- [ ] Confirmations name what changes; a yes / no question is `askConfirm` with a verb + object action (`danger` for a removal); no `window.confirm` or `confirm()` anywhere.
- [ ] No own unsaved-changes question: `Modal` asks (UI-48); a filter field in it has `data-guard="off"`; `guard={false}` only with its own question.
- [ ] A slide viewer has Fit to window / Actual size, ← → Home End, the slide's name announced and the focus back on its opener.
