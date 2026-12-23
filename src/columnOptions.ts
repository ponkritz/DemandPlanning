import { orderedIds } from './tableDefaults.ts'

// UI-76: the choice behind the one Column options pop-up of every table (src/components/ColumnOptions.tsx) — kept apart
// from the pop-up so that it can be tested on its own. Each table keeps its choice where it kept it before (a DataTable's
// view; the QMS-0025 board's list of shown columns): these helpers only read it into the pop-up and back.

export interface ColumnOption {
  id: string
  label: string
  // A short mark before the label (the ƒx of a Formula column) and the words a screen reader says for it.
  mark?: string
  markLabel?: string
  // Always shown: ticked and greyed, with "(always shown)".
  always?: boolean
}

// The columns' order (every column, hidden ones too) and the hidden ones.
export interface ColumnChoice { order: string[]; hidden: string[] }

export const columnOptionsLabel = 'Column options'

// The choice as the pop-up shows it: every known column once, in the saved order, new ones last; hidden ones known only.
export function fitColumnChoice(ids: string[], choice: ColumnChoice, always: string[] = []): ColumnChoice {
  return { order: orderedIds(ids, choice.order), hidden: choice.hidden.filter((id, index) => ids.includes(id) && !always.includes(id) && choice.hidden.indexOf(id) === index) }
}

export const sameColumnChoice = (a: ColumnChoice, b: ColumnChoice) => a.order.join('\n') === b.order.join('\n') && [...a.hidden].sort().join('\n') === [...b.hidden].sort().join('\n')

// The QMS-0025 board keeps the shown columns in their order (a list of ids); the pop-up's choice is that list, then the
// other columns in the board's built-in order, hidden.
export const choiceFromShown = (all: string[], shown: string[]): ColumnChoice => ({ order: [...shown.filter((id) => all.includes(id)), ...all.filter((id) => !shown.includes(id))], hidden: all.filter((id) => !shown.includes(id)) })
export const shownFromChoice = (choice: ColumnChoice) => choice.order.filter((id) => !choice.hidden.includes(id))

