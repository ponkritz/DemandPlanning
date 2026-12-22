// CON-163: the width of the Epic list of Setup per Epic (Admin → Feature setup), set by dragging the divider between
// the two columns or with the arrow keys on it — kept per person in this browser's local storage (never in Git).
export const splitKey = 'demand-planning-feature-setup-split-v1'
export const splitMin = 200, splitMax = 600, splitDefault = 280, splitStep = 16

export const clampSplit = (width: number) => Math.round(Math.min(splitMax, Math.max(splitMin, width)))
// The width read from local storage; null when none is kept or it cannot be read (private window, blocked storage).
export function readSplit(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): number | null {
  try { const value = Number(storage?.getItem(splitKey)); return Number.isFinite(value) && value > 0 ? clampSplit(value) : null } catch { return null }
}
export function writeSplit(width: number | null, storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = globalThis.localStorage) {
  try { if (width == null) storage?.removeItem(splitKey); else storage?.setItem(splitKey, String(clampSplit(width))) } catch { /* this visit only */ }
}
// The keys of the separator: ← → by one step (Shift: four steps), Home / End the narrowest / widest; null: not a key of it.
export function splitByKey(width: number, key: string, shift = false): number | null {
  const step = shift ? splitStep * 4 : splitStep
  if (key === 'ArrowLeft' || key === 'ArrowDown') return clampSplit(width - step)
  if (key === 'ArrowRight' || key === 'ArrowUp') return clampSplit(width + step)
  if (key === 'Home') return splitMin
  if (key === 'End') return splitMax
  return null
}
