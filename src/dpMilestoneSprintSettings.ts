// DMS-14, DMS-16: the shared setting of DP milestone Sprints (Admin → Streams → DP milestone Sprints, kept with the
// release settings in Git). Read strictly: `on` only when it is exactly true, `from` only when it is a real
// YYYY-MM-DD day; anything else — and a file without the setting — is Off with no from-day. Kept apart from
// dpMilestoneSprints.ts so the release settings can read it without importing the plan's code.
export interface DpMilestoneSprintSettings { on: boolean; from?: string }
export const dpMilestoneSprintsOff: DpMilestoneSprintSettings = { on: false }
const realDay = (text: string) => { const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text); return Boolean(match) && new Date(Date.UTC(Number(match![1]), Number(match![2]) - 1, Number(match![3]))).toISOString().slice(0, 10) === text }

// What is stored: nothing for the default (Off, no day), so an untouched file stays as it is.
export function normalizeDpMilestoneSprints(value: unknown): DpMilestoneSprintSettings | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const raw = value as Record<string, unknown>
  const on = raw.on === true, from = typeof raw.from === 'string' && realDay(raw.from) ? raw.from : undefined
  return on || from ? { on, ...(from ? { from } : {}) } : undefined
}
export const dpMilestoneSprintsOf = (saved: DpMilestoneSprintSettings | undefined): DpMilestoneSprintSettings => saved ?? dpMilestoneSprintsOff
