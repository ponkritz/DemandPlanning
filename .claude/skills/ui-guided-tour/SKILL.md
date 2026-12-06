---
name: ui-guided-tour
description: How to build or change the guided tour of the Demand Planning app with GuidedTour — steps that open a page and highlight one element, the pop-up next to it (Step n of m, Skip tour, Back, Next / Finish), the centred step, keyboard and focus, the only stored value (UI-STANDARDS §4c). Use for any tour step or change to the tour.
---

# Guided tour (UI-STANDARDS §4c)

## Building blocks

- `GuidedTour` — `src/components/GuidedTour.tsx` (props: `steps`, `canOpen`, `onOpen`, `onMenu`, `onEnd`)
- `tourSteps` — `src/guidedTour.ts` (each step: `id`, `title`, `text`, optional `page`, `target` selector, optional `label`, optional `menu`)
- `findTourTarget` — `src/guidedTour.ts`
- `tourStartsByItself` — `src/guidedTour.ts`
- `markTourSeen` — `src/guidedTour.ts`
- `.tour-spot` — `src/fresh.css`
- `.tour-pop` — `src/fresh.css`
- `--overlay` — `src/index.css`

## Rules

- **One tour component.** A step is data in `tourSteps`; never build another highlight, anchored pop-up or tour layer.
- **A step** opens its page through `onOpen` (the way a menu click does, nothing remembered) and highlights **the exact button or field it names** (TOUR-10), found by `findTourTarget`: the first shown match of `target` whose accessible name or text starts with `label`. Never target a whole page (`main`) or the whole top bar. Prefer a class of the control (`.icon-refresh`, `.act-save-top`); add `label` only where several elements share the selector (Edit, Close <type>). When it is not shown, the step is centred by itself — do not add a fallback in the step.
- **Text**: a title in sentence case and one or two short sentences that **name** what is highlighted (a screen reader user does not see the highlight). Use the Quick start's words (DOC-16) and the UI labels exactly as the app shows them, and say what clicking it does ("Click ↻ Refresh to …"). The tour only points: it never clicks for the person.
- **Buttons**: Skip tour (`text-button`) left; Back (`ghost`, not on step 1) and Next / Finish (`primary`) right. Finish, Skip tour and Escape end at once — no confirmation.
- **Writes nothing**: a step never saves, fetches, loads the sample or changes a setting. The only stored value is the flag (`markTourSeen`).
- **Colours**: `--overlay` for the dimming, `--accent` for the outline, `--surface` / `--shadow-strong` for the pop-up. The position is the one inline `style` allowed.

## Checklist

- [ ] The new or changed step is an entry of `tourSteps`, with `target` (and `label` where the selector matches several) pointing at one button or field, and, when it opens a page, `page`.
- [ ] Its text names the highlighted element and uses the app's own labels.
- [ ] Nothing in the step writes, fetches or remembers a choice.
- [ ] The step works with no data (centred when its element is not there) and at phone width.
- [ ] Quick start (`docs/QUICK-START.md`) and the tour still say the same; the E2E `e2e/guided-tour.e2e.mjs` covers the step.
