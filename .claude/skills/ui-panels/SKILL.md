---
name: ui-panels
description: How to build a box of content in the Demand Planning app — Panel and TablePanel, title, eyebrow, detail, ⓘ help, the action slot, sub-headings and the chart header (UI-STANDARDS §2). Use whenever content is added to a page.
---

# Panels (UI-STANDARDS §2)

## Building blocks

- `Panel` — `src/components/ui.tsx` (props: `title`, `eyebrow`, `detail`, `info`, `action`, `titleHidden`, `className`)
- `TablePanel` — `src/components/ui.tsx` (adds `count`, `empty`; use it when the panel is a table)
- `Info` — `src/components/ui.tsx` (the ⓘ; `Panel` renders it from `info` — use `Info` directly only next to a table heading, with `iconOnly` and a `label`)
- `Pill` — `src/components/ui.tsx` (the neutral "Filtered" pill on a chart)
- `Page` — `src/components/ui.tsx` (its `alternatePanels` tints every second panel of an Admin menu page, UI-42)
- `--section-alt` — `src/index.css` (the tint of every second panel on the Admin pages)

## Rules

- All content sits in a `Panel`, or a `TablePanel` when the panel is a table.
- Heading parts:
  - **title** — `h2`, sentence case ("Booked hours", not "Booked Hours").
  - **eyebrow** (optional) — ALL CAPS area or scope, e.g. `SETTINGS · STORAGE`. Use ` · ` (space, middle dot, space) between parts.
  - **detail** (optional) — one short line.
- Sub-headings inside a panel are `h3`. Never `h4`.
- **Help** goes behind ⓘ (`info`), never in a Notice or a paragraph above the content.
- **Panel actions** go in `action` (top right). The panel's main action is its one `primary` button; the rest are `ghost`.
- **Alternating section highlight** (UI-42, Admin menu pages only): every second panel of an Admin page or tab with 2+ panels is tinted with `--section-alt`. It comes from `Page` `alternatePanels` (AdminPage sets it; not for My settings or Look & feel) and the one rule `.panel[data-section-alt]` in `src/fresh.css` — never set a panel background yourself, never add a per-page tint, and do not wrap an Admin panel in another panel (a panel inside a panel is not counted).
- **Chart or table panel header**: title + ⓘ only, **no type eyebrow**. ⓘ says what it measures, its type, its filters and the rows counted. A neutral `<Pill>Filtered</Pill>` when its own filters narrow it. Warnings that change the numbers stay visible on the chart.

## Pattern

```tsx
<Panel
  eyebrow="SETTINGS · CAPACITY"
  title="Capacity and absence"
  detail="Used by the Dashboard for available hours."
  info="Available = working days × hours per day − leave − holidays. Leave uses actual hours when recorded, else planned."
  action={<button type="button" className="ghost" onClick={openEditor}>Edit…</button>}>
  <SettingsSummary rows={[['Hours per day', '8'], ['Leave source', 'Actual, else planned']]} />
  <h3>Holidays</h3>
  {/* … */}
</Panel>
```

## Do not

- Hand-built cards: `section.act-card`, `div.control-card`, private `Section` wrappers.
- A heading outside a panel, an `h4`, Title Case titles.
- A loose ⓘ or a "fake" ⓘ (a tooltip on `<small>`); help text as a paragraph.
- More than one `primary` button in a panel.

## Checklist

- [ ] `Panel` / `TablePanel` only; title sentence case; eyebrow ALL CAPS.
- [ ] Help in `info`; actions in `action`; one primary at most.
- [ ] Chart / table panels: no type eyebrow, "Filtered" pill when narrowed.
- [ ] Admin panel: no own background; the 2nd, 4th, … panel of the tab shows the `--section-alt` tint (from `alternatePanels`), the 1st does not, in light and dark.
