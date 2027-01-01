---
name: ui-tokens
description: Colours, type scale and spacing of the Demand Planning app — only the CSS tokens of src/index.css (light and dark), the seven font sizes, no inline style for layout, work-item colours (UI-STANDARDS §11). Use whenever CSS, a colour, a font size or spacing is written.
---

# Colours, type and spacing (UI-STANDARDS §11)

## Building blocks

- `--text` — `src/index.css`, also `--text-2`, `--text-3` (body, secondary, tertiary text)
- `--surface` — `src/index.css`, also `--surface-2`, `--bg` (backgrounds)
- `--row-stripe` — `src/index.css` (the tint of every second row of a striped table, UI-51)
- `--line` — `src/index.css`, also `--line-soft`, `--card-border` (borders)
- `--field-border` — `src/index.css` (the border of form fields and the segmented control: 3:1 against every surface, UI-32)
- `--on-dark` — `src/index.css` (the text on `--brand`, light in both themes; the head of Home)
- `--accent` — `src/index.css`, also `--accent-hover`, `--accent-soft`, `--accent-text`, `--link`, `--focus`
- `--success` — `src/index.css`, also `--success-soft`, `--success-line`, `--success-text`
- `--warning` — `src/index.css`, also `--warning-soft`, `--warning-line`, `--warning-text`
- `--danger` — `src/index.css`, also `--danger-soft`, `--danger-line`, `--danger-text`
- `--epic` — `src/index.css`, `--feature` — `src/index.css`, `--story` — `src/index.css` (work-item types)
- `--hl-green-bg` — `src/index.css` (row highlights: `--hl-{green,red,amber,blue,grey,orange,purple,yellow}-{bg,line}`)
- `--qms-soft` — `src/index.css`, also `--qms-line` (the tint of the heading and cells of the columns from the QMS-0025 board and the line under their heading, light and dark; only through `qmsColumn`, UI-STANDARDS §10, §11, QV-74)
- `--viz-series-1` — `src/App.css` (chart colours: see `ui-kpi-charts`)
- `--required-soft` — `src/index.css` (the tint of a required control until it has a value, light and dark; UI-STANDARDS §3, UI-41)
- `.required-mark` — `src/fresh.css` (the red * of a required field: `--danger-text`, also `.required-legend-mark`; the border of one left empty `--danger`)
- `--section-alt` — `src/index.css` (the tint of every second panel on the Admin menu pages, light and dark; only through `.panel[data-section-alt]` in `src/fresh.css`, UI-42 — see `ui-panels`)
- `--control-height` — `src/index.css` (36 px: the height of every field, select, `MultiSelect`, segmented control and button of a filter bar, controls row or toolbar, UI-40, UI-43; a size, set once in `:root`; applied by the one shared rule at the end of `src/fresh.css` — a page never sets a height on such a control)
- `--row-action-height` — `src/index.css` (28 px: the height of the buttons in a table row's Actions column, UI-43; set once in `:root`, applied by the shared rule at the end of `src/fresh.css`)
- `--adhoc` — `src/index.css`, also `--adhoc-soft` (the ad-hoc figures and the Ad-hoc mark, CAP-86, MYD-32, ACT-53 — only through the classes `adhoc-figure` and `act-kind act-adhoc`)
- `--settings-icon` — `src/index.css`, also `--settings-icon-hover`, `--settings-icon-soft` (the orange of the settings icons, SET-54)
- `.util-over` — `src/fresh.css`, also `.util-balanced`, `.util-spare` (a utilization in the Utilization bands: `--danger`, `--success`, `--viz-series-1` — only through `Util`, see `ui-kpi-charts`)
- `.settings-gear` — `src/fresh.css` (the settings icons: `--settings-icon`, hover / focus `--settings-icon-hover` on `--settings-icon-soft`, SET-54)

## Rules

- **Utilization colours** (UI-STANDARDS §9, §11): over `--danger` with ↑, balanced `--success`, spare `--viz-series-1` with ↓ — only through the `Util` component; never colour a percentage yourself.
- **Colours: only tokens.** Every colour in CSS or TSX is `var(--token)`. No hex, `rgb()` or named colour. A fallback in `var(--x, #…)` must equal the token's light value. Tokens already switch for dark mode (`[data-theme="dark"]` and `prefers-color-scheme`) — never write a dark-mode colour yourself.
- **Field borders**: inputs, pick lists, text areas and the segmented control use `var(--field-border)` (already set globally — do not override a field's border with `--line` or `--line-soft`, which are too faint for a field outline).
- Work items: Epic `var(--epic)`, Feature `var(--feature)`, User Story `var(--story)` — never their hex.
- **Settings icons** (SET-54): a ⚙ that opens settings takes its colour from the class `settings-gear` only — orange: glyph `var(--settings-icon)`, hover and keyboard focus `var(--settings-icon-hover)` on `var(--settings-icon-soft)`, disabled the muted colour of every disabled button; at least 3:1 against its background in both themes (4.30:1 light, 7.69:1 dark on `--surface`). Do not give a ⚙ another colour, do not use the class on other buttons, and do not use the `--settings-icon*` tokens for anything else (they are not the accent and not the amber `--warning`).
- **Section highlight** (UI-42): `--section-alt` is used only by `.panel[data-section-alt]`; on it `--text` / `--text-2` keep 4.5:1 and `--field-border` 3:1 in both themes (`tests/ui-field-contrast.test.mjs`). Do not use it for anything else.
- A new token is added to `src/index.css` for light **and** both dark blocks, in the same change, and named in the PR.
- **Type scale — nothing else:**

| Use | Size |
|---|---|
| Table headers, eyebrows, small labels | 11px |
| Table cells, help text | 12px |
| Body text, notices, form fields | 13px |
| Sub-headings (h3) | 14px |
| Panel titles (h2) | 16px |
| Top-bar page title | 20px |
| KPI numbers | 24px |

  Most text gets its size from the shared blocks; set a size only for a new class, and only one of these.
- **Spacing**: use the gaps of the shared blocks (`Panel`, forms, `DataTable`). No inline `style` for layout — widths, gaps and indents go in a CSS class in `src/fresh.css` next to the related rules. (`style` is fine for computed geometry such as SVG coordinates or a measured popup position.)
- Do not define a selector a second time (e.g. `.metric-grid article`); extend the existing rule.

## Pattern

```css
/* src/fresh.css — next to the related rules */
.release-match{color:var(--text-2);font-size:12px;border-left:3px solid var(--feature);padding-left:8px}
.release-match.missing{color:var(--warning-text);background:var(--warning-soft)}
```

## Do not

- `#773b93` (use `var(--feature)`), `color: red`, `style={{ marginTop: 12 }}`, `font-size: 15px`.

## Checklist

- [ ] No hard-coded colour; fallbacks equal the token.
- [ ] Font sizes only from the scale.
- [ ] No inline layout style; no duplicated selector.
- [ ] A new background token keeps `--text`/`--text-2` at 4.5:1 and `--field-border` at 3:1 on it, light and dark.
