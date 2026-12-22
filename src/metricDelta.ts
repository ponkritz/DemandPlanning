import { formatNumber } from './format.ts'
// UI-82 (UI-STANDARDS §9): the one change (delta) format of a tile — the sign (+, − or ±0), the difference with its
// unit, an optional percentage, coloured by good (green) or bad (red) when the tile names which direction is good, and
// "against <what it is compared with>". value is the difference (null or undefined: "—"); good 'up' when more is better,
// 'down' when less is better, none for a difference that is neither (the plain bold text colour).
export interface MetricDelta { value: number | null | undefined; against: string; good?: 'up' | 'down'; unit?: string; format?: (value: number) => string; percent?: number | null }
// UI-81: the numbers in the team's number style (formatNumber of src/format.ts) unless the tile passes its own format.
export function deltaText({ value, unit = '', format = (number: number) => formatNumber(number), percent }: MetricDelta) {
  if (value == null || !Number.isFinite(value)) return '—'
  const sign = (number: number) => number > 0 ? '+' : number < 0 ? '−' : '±'
  return `${sign(value)}${format(Math.abs(value))}${unit}${percent == null || !Number.isFinite(percent) ? '' : ` (${percent === 0 ? '' : sign(percent)}${formatNumber(Math.abs(percent))}%)`}`
}
export function deltaTone({ value, good }: Pick<MetricDelta, 'value' | 'good'>): 'positive' | 'negative' | 'delta' | 'muted' {
  if (value == null || !Number.isFinite(value)) return 'muted'
  if (!good || value === 0) return value === 0 && good ? 'muted' : 'delta'
  return (value > 0) === (good === 'up') ? 'positive' : 'negative'
}
