import { factoryOf, withGridBox, withSizeOptions, type ChartSize, type GridBox } from './chartSize.ts'
import type { DashboardBlock } from './dashboardPages.ts'
import { cleanOptions, insightKindOf as kindOf } from './onDemand.ts'

// The owners' size and place of a dashboard block, written into its options (CustomDashboardPage, and PGB-39's Insights
// of a built-in page).
// CHT-17: a block with the owners' size written into its options (a factory value left out; a KPI tile takes none).
export function withBlockSize(block: DashboardBlock, size: ChartSize): DashboardBlock {
  const kind = kindOf(block.type)
  const options = block.type === 'kpi' ? undefined : cleanOptions(block.type, block.measure, withSizeOptions(block.options, size, factoryOf(kind), false, kind))
  const out: DashboardBlock = { ...block }
  if (options) out.options = options
  else delete out.options
  return out
}

// CHT-47: a block with the builders' place on the grid (and the nearest presets for older apps).
export function withBlockBox(block: DashboardBlock, box: GridBox): DashboardBlock {
  const options = block.type === 'kpi' ? block.options : cleanOptions(block.type, block.measure, withGridBox(block.options, box, kindOf(block.type)))
  const out: DashboardBlock = { ...block }
  if (options) out.options = options
  else delete out.options
  return out
}

