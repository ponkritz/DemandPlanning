import { piName } from './myWork.ts'

// PIR-13: the PI written in the Move question — "PI" and its number ("PI 26.5", "PI 2026.5"); PIR-25: also read from
// "PI26.4", "PI-26.4", "PI.26.4", "PI_26.4" and "Program Increment 26.4", with any Unicode space (a non-breaking or
// narrow space), zero-width characters, full-width digits and other dot characters, and with text before or after it
// ("Release PI 25.1", "PI 25.1 (Jan–Mar)", "PI 25.1 - Q1": the number is kept); '' when the name has no PI number
// ("PI Planning", "PI Q4 2026", "API2").
export const tidyPiName = (name: string) => name.normalize('NFKC').replace(/[​-‍⁠﻿­]/g, '').replace(/[\s\p{Zs}]+/gu, ' ').replace(/[․﹒]/g, '.').trim()
const piPattern = /(?:^|[^\p{L}\p{N}])(?:pi|program ?increment)[ ._:-]*(\d+(?:\.\d+)*)(?![\p{L}\p{N}]|\.\d)/iu
export const piText = (name: string) => { const match = piPattern.exec(tidyPiName(name)); return match ? `PI ${match[1]}` : '' }
// PIR-25: a PI's number parts ("Q\\PI 26.4" → [26, 4]); null without a PI number. Compared with a two-digit year read
// as 20xx, so PI 26.4 and PI 2026.4 are the same PI and PI 26.4 comes before PI 2027.1.
export const piParts = (path: string) => { const text = piText(piName(path)); return text ? text.slice(3).split('.').map(Number) : null }
export const comparable = (parts: readonly number[]) => parts.length >= 2 && parts[0] < 100 ? [parts[0] + 2000, ...parts.slice(1)] : [...parts]
export function comparePiNumbers(a: readonly number[], b: readonly number[]): number {
  const x = comparable(a), y = comparable(b)
  for (let index = 0; index < Math.max(x.length, y.length); index++) { const diff = (x[index] ?? -1) - (y[index] ?? -1); if (diff) return diff }
  return 0
}
// PIR-91, PIR-55: two PI names are one PI — the same name (letter case ignored) or the same PI number ("PI 26.4", "PI26.4",
// "PI_26.4", "PI 2026.4").
export function samePiName(a: string, b: string): boolean {
  if (piName(a).trim().toLowerCase() === piName(b).trim().toLowerCase()) return true
  const x = piParts(a), y = piParts(b)
  return Boolean(x && y && comparePiNumbers(x, y) === 0)
}
