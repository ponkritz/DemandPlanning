---
name: ui-buttons
description: How to build buttons in the Demand Planning app — the four kinds (primary, ghost, text-button, danger), the only allowed symbols, icon-only buttons with aria-label, the ⚙ setup button, the item ⚙ "Change <setting>", the page ⚙ "Settings for <page>" and the orange colour of the settings icons (UI-STANDARDS §6). Use for every button.
---

# Buttons (UI-STANDARDS §6)

## Building blocks

- `PageSettingsButton` — `src/components/PageSettings.tsx` (the page ⚙ "Settings for <page>")
- `SettingGear` — `src/components/PageSettings.tsx` (the item ⚙ "Change <setting>")
- `SettingsDialog` — `src/components/PageSettings.tsx` (the pop-up of both: the list of a page's settings, or one setting)
- `useSettingGear` — `src/usePageSettingsGear.ts` (a page asks for the item ⚙ of one of its items: `gear('capacity')` → the button, or null without the right)
- `usePageSettingsGear` — `src/usePageSettingsGear.ts` (the page ⚙ of the page in use, or null)
- `itemSettings` — `src/pageSettings.ts` (per page: item key → setting; add the item here first)
- `pageSettingRows` — `src/pageSettings.ts` (per page: the settings its ⚙ lists, in order, each with where it counts)
- `settingsCatalogue` — `src/pageSettings.ts` (every setting once: name, shared fields, Admin section, rights)
- `.settings-gear` — `src/fresh.css` (the orange of every ⚙ that opens settings)

## The four kinds — nothing else

| Kind | Class | Use |
|---|---|---|
| Main action | `primary` | One per form, panel or pop-up |
| Secondary | `ghost` | Other actions, Cancel, Export, Edit |
| Link-like | `text-button` | Open →, Show all, inline actions in text |
| Destructive | `text-button danger-text` in a row; `danger-button` for a page-level irreversible action | Remove, Delete, Reset |

Always `type="button"` unless the button submits its form.

## Symbols — only these

**＋** add · **↻** refresh / read again · **✕** remove a chip or line · **→** go to · **⋯** more actions · **▸ / ▾** expand · **⚙** open the setup of this page or change a setting · **↑ / ↓** move a row or item up / down in its list · **←** back to the list inside the same pop-up ("← All settings for <page>").

Use exactly these characters: full-width ＋ (not +), ↻ (not ⟳), ✕ (not × — × is only the close button `Modal` and `Drawer` draw themselves). No other emoji or symbols in labels.

## Rules

- An **icon-only** button has an `aria-label` naming the action **and its object** ("Read the releases again", not "Refresh").
- **Move up / down** in a list: `text-button`s **↑** and **↓**, named `Move {item} up` / `Move {item} down`; the first row's ↑ and the last row's ↓ are disabled; after a move the focus stays on the moved row's button.
- **Setup of a page** (one Admin page): icon-only ⚙, `ghost`, **last** in the page actions; `aria-label` and `title` = the setup page's name (e.g. "PI Review Setup"). Shown **exactly when** that Admin page is in the viewer's menu; hidden otherwise.
- **Settings of a page**: `PageSettingsButton` (⚙ "Settings for <page>") last in the page actions (`usePageSettingsGear()`), opening `SettingsDialog` with the **list of the individual settings used on the page** (name, current value, where it counts); a row opens that setting's editor in the same pop-up under **← All settings for <page>**, with **Open in Admin →**. No tabs. Shown only to people who may change at least one listed setting; the list holds only those. The list comes from `pageSettingRows` — never write it in the page.
- **Setting of an item**: a tile, panel or figure whose value depends on a shared setting gets the item ⚙ **right after its label or title** — `<Metric setting={gear('key')} …>`, `<Panel setting={…}>`, `<TablePanel setting={…}>`, or `{gear('key')}` at the end of a hand-built label — with `const gear = useSettingGear()`. It is named "Change <setting>" and opens only that setting, the same editor as Admin. Add the item to `itemSettings` (page → key → setting) and the setting to the page's `pageSettingRows`; a new setting goes into `settingsCatalogue` with its rights and gets its editor in `AdminPage` (`only`). Once per setting in a row of tiles (the first); a row of a table passes its stream (`gear('releases', { stream, month })`) so each ⚙ has its own name. Never in a panel's `action`; never a second editor; never write the ⚙ glyph into the label (CSS draws it, so the label's text stays the same).
- **Colour of the settings icons**: every ⚙ that opens settings has the class `settings-gear` (the three components above have it; a Setup-of-a-page ⚙ adds it by hand): orange — `--settings-icon`, on hover / focus `--settings-icon-hover` on `--settings-icon-soft`; disabled keeps the muted colour. No other button uses the class, and no ⚙ sets a colour of its own. The **page ⚙** (`PageSettingsButton`, class `page-settings-gear`) is **solid orange**: filled with `--settings-icon`, the glyph in `--surface`, on hover / focus filled with `--settings-icon-hover` (SET-57) — the rule is in `src/fresh.css`; never set it again on a page.
- Disabled buttons say why (see `ui-forms`).

## Pattern

```tsx
<button type="button" className="primary" onClick={save}>Save to Git</button>
<button type="button" className="ghost" onClick={close}>Cancel</button>
<button type="button" className="text-button" onClick={openRelease}>Open →</button>
<button type="button" className="text-button danger-text" onClick={askRemove}>Remove</button>
<button type="button" className="ghost" onClick={refresh} aria-label="Read the releases again">↻</button>
<button type="button" className="text-button" aria-label={`Move ${row.name} up`} disabled={at === 0} onClick={() => move(at, -1)}>↑</button>
<button type="button" className="ghost settings-gear" aria-label="PI Review Setup" title="PI Review Setup" onClick={openSetup}>⚙</button>
// The page ⚙ and an item ⚙: both come from the app (null without the right) — a page only places them.
const settingsGear = usePageSettingsGear(), gear = useSettingGear()
<Page actions={settingsGear ?? undefined}>
  <Metrics><Metric label="Capacity" setting={gear('capacity')} value={`${hours}h`} /></Metrics>
  <TablePanel title="My open work" setting={gear('openWork')}>…</TablePanel>
</Page>
```

## Do not

- Private button classes (`act-primary`, `act-ghost`, `backlog-action`) or inline-styled buttons.
- ⟳, +, × in labels; emoji; icon-only buttons without `aria-label`.
- ⚙ shown to people who cannot open its page or change its setting.
- An item ⚙ in a panel's `action`, a second ⚙ for the same setting in one row of tiles, or a ⚙ that opens a whole Admin section instead of the one setting.
- A settings ⚙ without `settings-gear`, or with a colour of its own.

## Checklist

- [ ] One of the four kinds; one primary per form / panel / pop-up.
- [ ] A button in a filter bar, controls row or toolbar is 36 px (`--control-height`, the shared rule of UI-43), its label on one line; never a height or `white-space` of its own.
- [ ] Only the allowed symbols, the exact characters.
- [ ] Icon-only → `aria-label` with action + object.
- [ ] ↑ / ↓ move buttons are named "Move {item} up" / "Move {item} down".
- [ ] Page ⚙ last in page actions and only for people who may use it; its list comes from `pageSettingRows`.
- [ ] Item ⚙ right after the label / title (`setting`), from `useSettingGear()`, its item in `itemSettings`; one per setting in a row of tiles.
- [ ] Every settings ⚙ has `settings-gear` (orange); none sets its own colour; the page ⚙ is `PageSettingsButton` (solid orange).
