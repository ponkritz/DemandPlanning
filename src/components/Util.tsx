import { bandOf, type Bands } from '../dashboard'

// Utilization against capacity in the Settings bands (Admin → Capacity & time): ↑ red above the overloaded threshold,
// green balanced, ↓ blue spare below the available threshold — the arrow is the cue that does not rely on colour.
// One look on every page that shows a utilization (Team overview, Team Capacity, KB-241). unit=false leaves the % out,
// for a table column whose header carries the unit (UI-STANDARDS §5).
export function Util({ value, bands, unit = true }: { value: number | null | undefined; bands: Bands; unit?: boolean }) {
  if (value == null) return <span className="muted">—</span>
  const band = bandOf(value, bands)
  return <span className={`util util-${band}`}>{band === 'over' ? '↑ ' : band === 'spare' ? '↓ ' : ''}{value.toFixed(1)}{unit ? '%' : ''}</span>
}
