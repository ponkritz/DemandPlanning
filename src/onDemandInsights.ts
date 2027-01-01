import { optionLabel, additive, blankNarrative, hiddenFigure, isHiddenFigure, cleanOptions, hasAxisTitles, hasOptions, moneyOf, narrativeError, overTime, valuesOf, type DateGroup, type Insight, type InsightFilter, type InsightMeasure, type InsightType, type OnDemandColumn, type OnDemandPage, type OnDemandRow, type OnDemandType } from './onDemand.ts'
import { pad2, formatInteger } from './format.ts'
import { emptyList, listProblems, listRules, listSubject, sortedListRows } from './simpleTable.ts'

// OND-11…OND-17 Insights of an On-Demand page: what each chart or summary table is made of, the checks of its column
// references, and the aggregation of the page's rows into categories × series. Kept free of React so that every rule
// is tested on its own (tests/on-demand-insights.test.mjs).

export const insightTypes: { key: InsightType; label: string; hint: string }[] = [
  { key: 'bar', label: 'Bar / column', hint: 'A value per category, optionally stacked, grouped or 100% stacked by a Dropdown or Multi-select (Series, on the Format tab).' },
  { key: 'line', label: 'Line over time', hint: 'A value per month of a Date column.' },
  { key: 'area', label: 'Area over time', hint: 'A value per month of a Date column as a filled area, optionally one area on top of the other per Dropdown or Multi-select value.' },
  { key: 'pie', label: 'Pie / donut', hint: 'Each category’s share of the total; more than 5 categories: the 5 largest and “Other”.' },
  { key: 'pareto', label: 'Pareto', hint: 'Categories largest first as columns, the cumulative share (%) as a line on a 0–100% axis and an 80% line.' },
  { key: 'heatmap', label: 'Heatmap', hint: 'A grid of two columns with a number in each cell: the darker the cell, the higher the number.' },
  { key: 'bullet', label: 'Planned against actual', hint: 'Two Number or Currency columns per category: the bar is the actual, the mark is the plan, the number is actual ÷ planned.' },
  { key: 'waterfall', label: 'Waterfall', hint: 'How categories add up, step by step, from zero or a starting total to the last total.' },
  { key: 'histogram', label: 'Histogram', hint: 'How often a number occurs: the rows counted in equal steps of a Number or Currency column, with the median.' },
  { key: 'kpi', label: 'KPI (one number)', hint: 'One number: the count, sum, average, median, minimum, maximum or distinct count of the rows.' },
  { key: 'table', label: 'Pivot table', hint: 'Rows by up to 3 fields and optional columns by up to 2 (＋ then by), with subtotals and totals; groups open and close, and a click lists the rows behind a number.' },
  { key: 'narrative', label: 'Narrative (text)', hint: 'Sentences about the measure — the total, the highest and lowest, the change against the previous period — and rules of your own, as plain text.' },
  { key: 'list', label: 'Simple table', hint: 'The rows themselves with the columns you tick, in that order, after the filters; optionally sorted and cut to a number of rows; with search, Filter by column and Export.' },
]
export const insightTypeLabel = (type: InsightType) => insightTypes.find((entry) => entry.key === type)?.label ?? type
export const measures: { key: InsightMeasure; label: string }[] = [{ key: 'count', label: 'Count of rows' }, { key: 'sum', label: 'Sum' }, { key: 'average', label: 'Average' }, { key: 'median', label: 'Median' }, { key: 'min', label: 'Minimum' }, { key: 'max', label: 'Maximum' }, { key: 'distinct', label: 'Distinct count' }]
// CHT-07: the measures a type offers — a pie or Pareto shows shares of a total, so only the measures that add up.
export const measuresFor = (type: InsightType) => measures.filter((measure) => type === 'list' || type === 'histogram' ? measure.key === 'count' : type === 'bullet' ? twoColumn(measure.key) : !needsAdditive(type) || additive(measure.key))
// The types whose parts add up to a total, and the measures a plan and an actual can both have.
const needsAdditive = (type: InsightType) => type === 'pie' || type === 'pareto' || type === 'waterfall' || type === 'area'
const twoColumn = (measure: InsightMeasure) => measure !== 'count' && measure !== 'distinct'

// Which columns each part may use.
const categoryTypes: Record<InsightType, OnDemandType[]> = { area: ['date'], heatmap: ['dropdown', 'multi', 'text', 'date'], bullet: ['dropdown', 'multi', 'text', 'date'], waterfall: ['dropdown', 'text', 'date'], histogram: ['number', 'currency'], bar: ['dropdown', 'multi', 'text', 'date'], line: ['date'], pie: ['dropdown', 'multi', 'text', 'date'], table: ['dropdown', 'multi', 'text', 'date'], pareto: ['dropdown', 'multi', 'text', 'date'], kpi: [], narrative: ['dropdown', 'multi', 'text', 'date'], list: [] }
const secondTypes: Record<InsightType, OnDemandType[]> = { area: ['dropdown', 'multi'], heatmap: ['dropdown', 'multi', 'text', 'date'], bullet: [], waterfall: [], histogram: [], bar: ['dropdown', 'multi'], line: ['dropdown', 'multi'], pie: [], table: ['dropdown', 'multi', 'text', 'date'], pareto: [], kpi: [], narrative: [], list: [] }
export const categoryColumns = (page: OnDemandPage, type: InsightType) => page.columns.filter((column) => categoryTypes[type].includes(column.type))
export const secondColumns = (page: OnDemandPage, type: InsightType) => page.columns.filter((column) => secondTypes[type].includes(column.type))
// OND-24: Sum and Average take a Number or a Currency column.
const valueTypes: OnDemandType[] = ['number', 'currency']
export const valueColumns = (page: OnDemandPage) => page.columns.filter((column) => valueTypes.includes(column.type))
// CHT-07: Minimum and Maximum take a Number or Currency column like Sum; Distinct count any column but Long text.
const distinctTypes: OnDemandType[] = ['text', 'number', 'currency', 'date', 'dropdown', 'multi']
const measureTypes = (measure: InsightMeasure) => measure === 'distinct' ? distinctTypes : valueTypes
export const measureColumns = (page: OnDemandPage, measure: InsightMeasure) => page.columns.filter((column) => measureTypes(measure).includes(column.type))
export const filterColumns = (page: OnDemandPage) => page.columns.filter((column) => hasOptions(column.type) || column.type === 'date')
// CHT-40: a bar chart whose series are drawn side by side (grouped) — only with a second field.
export const isGrouped = (insight: Pick<Insight, 'type' | 'second' | 'options'>) => insight.type === 'bar' && Boolean(insight.second) && insight.options?.grouping === 'grouped'
// CHT-90: bars stacked to 100% — only with a second field.
export const isShare = (insight: Pick<Insight, 'type' | 'second' | 'options'>) => insight.type === 'bar' && Boolean(insight.second) && insight.options?.grouping === 'share'
// The editors' names of the category and of the measured column.
export const categoryLabelOf = (type: InsightType) => overTime(type) ? 'Months of' : type === 'histogram' ? 'Values of' : 'Categories by'
export const valueLabelOf = (insight: Pick<Insight, 'type' | 'measure'>) => insight.type === 'bullet' ? 'Actual' : insight.measure === 'distinct' ? 'Of the column' : 'Of the Number column'
export const secondLabel = (type: InsightType) => type === 'table' || type === 'heatmap' ? 'Columns by' : type === 'area' ? 'One area per' : type === 'line' ? 'One line per' : 'Stacked by'
// CHT-03: the words of a date grouping.
export const dateGroupLabels: Record<DateGroup, { label: string; unit: string }> = { day: { label: 'Day', unit: 'day' }, week: { label: 'Week (ISO, from Monday)', unit: 'week' }, month: { label: 'Month', unit: 'month' }, quarter: { label: 'Quarter', unit: 'quarter' }, year: { label: 'Year', unit: 'year' } }
export const grainOf = (insight: Insight): DateGroup => insight.options?.dateGroup ?? 'month'

// ---- Pivot table fields (CHT-74…CHT-79) ----
// A Pivot table (type 'table') has up to 3 row fields, outermost first (category, rows2, rows3), and up to 2 column
// fields (second, second2); every other type has its category and second only.
export const maxPivotRows = 3, maxPivotColumns = 2
type PivotFields = Pick<Insight, 'type' | 'category' | 'second' | 'rows2' | 'rows3' | 'second2'>
export const pivotRowFields = (insight: PivotFields) => insight.type !== 'table' ? [insight.category].filter(Boolean) : [insight.category, insight.category ? insight.rows2 ?? '' : '', insight.category && insight.rows2 ? insight.rows3 ?? '' : ''].filter(Boolean)
export const pivotColumnFields = (insight: PivotFields) => insight.type !== 'table' ? [insight.second].filter(Boolean) : [insight.second, insight.second ? insight.second2 ?? '' : ''].filter(Boolean)
// A table with more than one row or column field: drawn as the nested Pivot table (CHT-74); a one-level table is the summary table.
export const isNestedPivot = (insight: PivotFields) => insight.type === 'table' && (pivotRowFields(insight).length > 1 || pivotColumnFields(insight).length > 1)
// The insight with these row and column fields (outermost first): the stored fields set, the ones not given cleared.
export function withPivotFields<T extends PivotFields>(insight: T, rows: string[], columns: string[]): T {
  const out = { ...insight, category: rows[0] ?? '', second: columns[0] ?? '' }
  delete out.rows2; delete out.rows3; delete out.second2
  if (insight.type !== 'table') return out
  if (rows[1]) out.rows2 = rows[1]
  if (rows[1] && rows[2]) out.rows3 = rows[2]
  if (columns[0] && columns[1]) out.second2 = columns[1]
  return out
}

// A new insight's starting point: the first column that fits, Count of rows, no filter, largest first.
export function blankInsight(page: OnDemandPage, id: string, type: InsightType = 'bar'): Insight {
  const out: Insight = { id, title: '', type, category: type === 'kpi' ? '' : categoryColumns(page, type)[0]?.id ?? '', second: '', measure: 'count', value: '', filters: [], sort: overTime(type) ? 'label' : 'value' }
  if (startsFull(type)) return withType(page, out, type)
  if (type === 'narrative') out.narrative = blankNarrative()
  return out
}
// CHT-91…CHT-95: the types that need more than a category to be drawn; their other fields start with the first that fits.
export const startsFull = (type: InsightType) => type === 'heatmap' || type === 'bullet' || type === 'waterfall' || type === 'histogram'
const planWords = /plan|budget|target|estimate|forecast|soll/i
// The draft after the type is changed: fields that no longer fit are cleared or replaced by the first that fits.
export function withType(page: OnDemandPage, insight: Insight, type: InsightType): Insight {
  // CHT-84: a Simple table counts nothing — no category, series or measure; its ticked columns are kept.
  if (type === 'list') {
    const out: Insight = { ...insight, type, category: '', second: '', measure: 'count', value: '', sort: 'value', list: insight.list ?? emptyList() }
    const options = cleanOptions(type, 'count', insight.options)
    delete out.narrative; delete out.rows2; delete out.rows3; delete out.second2; delete out.options
    return options ? { ...out, options } : out
  }
  // CHT-60: a Narrative's Group by is optional — kept when it fits, else the first column that fits.
  const category = type === 'kpi' ? '' : categoryColumns(page, type).some((column) => column.id === insight.category) ? insight.category : categoryColumns(page, type)[0]?.id ?? ''
  const second = secondColumns(page, type).some((column) => column.id === insight.second) && insight.second !== category ? insight.second
    : type === 'heatmap' ? secondColumns(page, type).find((column) => column.id !== category)?.id ?? '' : ''
  // A pie or Pareto adds its parts up: Average, Minimum, Maximum become Sum (of the same column), Distinct count Count.
  const shares = needsAdditive(type)
  const measure: InsightMeasure = type === 'histogram' ? 'count' : type === 'bullet' && !twoColumn(insight.measure) ? 'sum' : shares && !additive(insight.measure) ? insight.measure === 'distinct' ? 'count' : 'sum' : insight.measure
  const value = measure === 'count' ? '' : measure === insight.measure ? insight.value : valueColumns(page).some((column) => column.id === insight.value) ? insight.value : valueColumns(page)[0]?.id ?? ''
  // CHT-93: the plan — the column chosen, else one named like a plan, else the next Number or Currency column.
  const numbers = valueColumns(page)
  let actual = value
  let plan = insight.options?.plan
  if (type === 'bullet' && !numbers.some((column) => column.id === plan)) {
    plan = (numbers.find((column) => planWords.test(column.name)) ?? numbers.find((column) => column.id !== actual))?.id
    if (plan === actual) actual = numbers.find((column) => column.id !== plan)?.id ?? actual
  }
  const options = cleanOptions(type, measure, type === 'bullet' ? { ...insight.options, plan } : insight.options)
  // CHT-79: a Pivot table keeps its nested fields that still fit (each column once); any other type drops them.
  const fits = (id: string | undefined) => Boolean(id) && secondColumns(page, 'table').some((column) => column.id === id)
  const nested = type !== 'table' ? { rows: [category], columns: [second] } : (() => {
    const rows = [category, ...[insight.rows2, insight.rows3].filter(fits) as string[]]
    const columns = [second, ...(second && fits(insight.second2) ? [insight.second2!] : [])]
    const seen = new Set<string>()
    const once = (list: string[]) => list.filter((id) => id && !seen.has(id) && Boolean(seen.add(id)))
    return { rows: once(rows), columns: once(columns) }
  })()
  const next: Insight = withPivotFields({ ...insight, type, category, second, measure, value: actual, sort: overTime(type) || type === 'histogram' || type === 'waterfall' && insight.type !== type ? 'label' : type === 'pareto' || type === 'narrative' ? 'value' : insight.sort }, nested.rows, nested.columns)
  if (options) next.options = options
  else delete next.options
  if (type === 'narrative') next.narrative = insight.narrative ?? blankNarrative()
  else delete next.narrative
  delete next.list
  return next
}

// ---- references (OND-17) ----
const columnOf = (page: OnDemandPage, id: string) => page.columns.find((column) => column.id === id)
const typeName: Record<OnDemandType, string> = { text: 'Text', longtext: 'Long text', number: 'Number', currency: 'Currency', date: 'Date', dropdown: 'Dropdown', multi: 'Multi-select', formula: 'Formula' }
const measureWord: Record<InsightMeasure, string> = { count: 'count', sum: 'sum', average: 'average', median: 'median', min: 'minimum', max: 'maximum', distinct: 'distinct count' }
const allowed = (types: OnDemandType[]) => types.map((type) => typeName[type]).join(', ').replace(/, ([^,]*)$/, ' or $1')
// Why an insight cannot be drawn with the page's columns as they are now — empty when it can. A removed column is named
// by its role (its name went with it); a renamed column is simply followed.
export function insightProblems(page: OnDemandPage, insight: Insight): string[] {
  const problems: string[] = []
  const check = (id: string, role: string, types: OnDemandType[]) => {
    const column = columnOf(page, id)
    if (!id || !column) problems.push(`The column ${role} is no longer on the page (removed).`)
    else if (!types.includes(column.type)) problems.push(`“${column.name}” ${role} is now a ${typeName[column.type]} column; it needs ${allowed(types)}.`)
  }
  // CHT-60: a Narrative without a Group by has no category to check; its period must be a Date column.
  if (insight.type === 'narrative') {
    if (insight.category) check(insight.category, 'for Group by', categoryTypes.narrative)
    if (insight.narrative?.period) check(insight.narrative.period, 'for the period', ['date'])
  } else if (insight.type === 'list') problems.push(...listProblems(page, insight.list))
  else if (insight.type !== 'kpi') check(insight.category, insight.type === 'histogram' ? 'for the values' : overTime(insight.type) ? `for the ${dateGroupLabels[grainOf(insight)].unit}s` : 'for the categories', categoryTypes[insight.type])
  if (insight.second) {
    if (insight.second === insight.category) problems.push('The same column is used twice: choose another one, or none.')
    else check(insight.second, insight.type === 'table' ? 'for the table’s columns' : insight.type === 'heatmap' ? 'for the heatmap’s columns' : insight.type === 'area' ? 'for the areas' : insight.type === 'line' ? 'for the lines' : 'for the stacks', secondTypes[insight.type])
  }
  // CHT-92, CHT-93: a heatmap needs its columns; a plan a second Number or Currency column of the same kind as the actual.
  if (insight.type === 'heatmap' && !insight.second) problems.push('A heatmap needs two columns: choose Columns by.')
  if (insight.type === 'bullet') {
    const plan = columnOf(page, insight.options?.plan ?? ''), actual = columnOf(page, insight.value)
    if (!insight.options?.plan) problems.push('Planned against actual needs a second Number or Currency column: choose Planned.')
    else check(insight.options.plan, 'for the plan', valueTypes)
    if (plan && plan.id === insight.value) problems.push('Planned and Actual are the same column: choose another one.')
    else if (plan && actual && valueTypes.includes(plan.type) && valueTypes.includes(actual.type) && plan.type !== actual.type) problems.push('Planned and Actual must both be Number columns or both be Currency columns.')
    if (!twoColumn(insight.measure)) problems.push('Planned against actual measures two columns: choose Sum, Average, Median, Minimum or Maximum.')
  }
  // CHT-79: a Pivot table's further row and column fields, each a column of a kind the table takes, each column once.
  if (insight.type === 'table') {
    const nested: [string | undefined, string][] = [[pivotRowFields(insight)[1], 'for the rows (level 2)'], [pivotRowFields(insight)[2], 'for the rows (level 3)'], [pivotColumnFields(insight)[1], 'for the columns (level 2)']]
    for (const [id, role] of nested) if (id) check(id, role, secondTypes.table)
    const used = [...pivotRowFields(insight), ...pivotColumnFields(insight)]
    if (isNestedPivot(insight) && new Set(used).size < used.length && insight.second !== insight.category) problems.push('The same column is used twice: choose another one, or none.')
  }
  if (insight.measure !== 'count' && insight.type !== 'list') check(insight.value, `for the ${measureWord[insight.measure]}`, measureTypes(insight.measure))
  if (!additive(insight.measure) && insight.type === 'pie') problems.push('A pie shows shares of a total: choose Count of rows or Sum.')
  if (!additive(insight.measure) && insight.type === 'pareto') problems.push('A Pareto adds its categories up to 100%: choose Count of rows or Sum.')
  if (!additive(insight.measure) && (insight.type === 'waterfall' || insight.type === 'area')) problems.push(`${insight.type === 'area' ? 'An area chart' : 'A waterfall'} adds its parts up: choose Count of rows or Sum.`)
  // CHT-40: grouped bars (side by side) take every measure; stacked ones add their parts up.
  if (!additive(insight.measure) && insight.type === 'bar' && insight.second && !isGrouped(insight)) problems.push(`Stacked bars add their parts up: ${insight.measure === 'average' ? 'an Average' : `a ${measureWord[insight.measure]}`} cannot be stacked. Choose Count or Sum, Grouped (side by side) under Format, or no stack.`)
  for (const filter of insight.filters) {
    const column = columnOf(page, filter.column)
    if (!column) problems.push('A filter’s column is no longer on the page (removed).')
    else if (filter.values?.length && !hasOptions(column.type)) problems.push(`The filter on “${column.name}” picks values, but it is now a ${typeName[column.type]} column.`)
    else if ((filter.from || filter.to) && column.type !== 'date') problems.push(`The filter on “${column.name}” is a date range, but it is now a ${typeName[column.type]} column.`)
  }
  return problems
}
// The pop-up's check before Add / Save: a title and the problems above.
export function insightError(page: OnDemandPage, insight: Insight): string {
  if (!insight.title.trim()) return 'Give the chart or table a title.'
  if (overTime(insight.type) && !categoryColumns(page, 'line').length) return `${insight.type === 'line' ? 'A line' : 'An area'} over time needs a Date column on the page.`
  const target = insight.options?.target
  if (target && !Number.isFinite(target.value)) return 'The target line needs a number.'
  if (insight.type === 'narrative') { const problem = narrativeError(insight.narrative, Boolean(insight.category)); if (problem) return problem }
  return insightProblems(page, insight)[0] ?? ''
}

// ---- values of a row in a field ----
export const noneKey = '', noneLabel = '(none)', otherKey = '\u0000other'
export interface Bucket { key: string; label: string }
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthLabel = (month: string) => `${monthNames[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`
const none: Bucket = { key: noneKey, label: noneLabel }
// CHT-03: the period a date falls in — day (YYYY-MM-DD), ISO week (YYYY-Www: weeks start on Monday, week 1 holds the
// year's first Thursday), month (YYYY-MM), quarter (YYYY-Qn) or year (YYYY). Keys sort in time order.
const day = 86_400_000
const utc = (date: string) => new Date(`${date}T00:00:00Z`)
function isoWeek(date: string) {
  const at = utc(date)
  const thursday = new Date(at.getTime() + (3 - (at.getUTCDay() + 6) % 7) * day)
  const year = thursday.getUTCFullYear()
  return { year, week: 1 + Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / day / 7) }
}
const mondayOf = (year: number, week: number) => { const jan4 = Date.UTC(year, 0, 4); return new Date(jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * day + (week - 1) * 7 * day) }
export function periodOf(date: string, grain: DateGroup = 'month'): Bucket {
  if (grain === 'day') return { key: date, label: `${Number(date.slice(8, 10))} ${monthLabel(date.slice(0, 7))}` }
  if (grain === 'week') { const { year, week } = isoWeek(date); return { key: `${year}-W${pad2(week)}`, label: `W${pad2(week)} ${year}` } }
  if (grain === 'quarter') { const quarter = Math.ceil(Number(date.slice(5, 7)) / 3); return { key: `${date.slice(0, 4)}-Q${quarter}`, label: `Q${quarter} ${date.slice(0, 4)}` } }
  if (grain === 'year') return { key: date.slice(0, 4), label: date.slice(0, 4) }
  return { key: date.slice(0, 7), label: monthLabel(date.slice(0, 7)) }
}
// The period after a period's key (to draw every period from the first to the last).
export function periodAfter(key: string, grain: DateGroup = 'month'): Bucket {
  if (grain === 'day') return periodOf(new Date(utc(key).getTime() + day).toISOString().slice(0, 10), 'day')
  if (grain === 'week') { const monday = mondayOf(Number(key.slice(0, 4)), Number(key.slice(6))); return periodOf(new Date(monday.getTime() + 7 * day).toISOString().slice(0, 10), 'week') }
  if (grain === 'quarter') { const year = Number(key.slice(0, 4)), quarter = Number(key.slice(6)); return periodOf(quarter === 4 ? `${year + 1}-01-01` : `${year}-${pad2(quarter * 3 + 1)}-01`, 'quarter') }
  if (grain === 'year') return periodOf(`${Number(key) + 1}-01-01`, 'year')
  const [y, m] = key.split('-').map(Number)
  const month = m === 12 ? `${y + 1}-01` : `${y}-${pad2(m + 1)}`
  return { key: month, label: monthLabel(month) }
}
// The categories one row falls in for a column: a Date by its month (or the chosen period, CHT-03); a Dropdown /
// Multi-select by each of its values in the list (a Multi-select row in each of them); a Text by its text. Empty, "not
// in the list" or not a date: "(none)".
export function bucketsOf(column: OnDemandColumn, value: OnDemandRow['cells'][string] | undefined, grain: DateGroup = 'month'): Bucket[] {
  const values = valuesOf(value).map((entry) => entry.trim()).filter(Boolean)
  if (column.type === 'date') return values.length === 1 && isDate(values[0]) ? [periodOf(values[0], grain)] : [none]
  if (hasOptions(column.type)) {
    const known = [...new Set(values.filter((entry) => column.options.includes(entry)))]
    const out = known.map((entry) => ({ key: entry, label: optionLabel(column, entry) }))
    return !values.length || known.length < new Set(values).size ? [...out, none] : out
  }
  return values.length ? [{ key: values.join(', '), label: values.join(', ') }] : [none]
}
export const numberOf = (value: OnDemandRow['cells'][string] | undefined) => { const text = valuesOf(value).join(', ').trim(); return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null }

// ---- filters (OND-14) ----
export function passesFilter(column: OnDemandColumn | undefined, filter: InsightFilter, row: OnDemandRow) {
  if (!column) return true // a broken filter is reported (OND-17); it filters nothing
  const keys = bucketsOf(column, row.cells[column.id]).map((bucket) => bucket.key)
  if (filter.values?.length && !keys.some((key) => filter.values!.includes(key))) return false
  if (filter.from || filter.to) {
    const month = keys[0]
    if (!month) return false
    if (filter.from && month < filter.from) return false
    if (filter.to && month > filter.to) return false
  }
  return true
}
export const filterRowsFor = (page: OnDemandPage, insight: Insight) => page.rows.filter((row) => insight.filters.every((filter) => passesFilter(columnOf(page, filter.column), filter, row)))

// ---- aggregation (OND-13) ----
export interface InsightData {
  categories: Bucket[]
  series: Bucket[] // one entry with key '' when there is no second field
  values: (number | null)[][] // [category][series]; null: no row (average) — count and sum give 0
  categoryTotals: (number | null)[] // each row once per category, whatever its series
  seriesTotals: (number | null)[]
  total: number | null // each row once
  rows: { all: number; matched: number; used: number; noNumber: number; noDate: number; multi: boolean; otherCurrency: number; gaps?: boolean }
  // OND-24: for a Sum / Average of a Currency column, the currencies found in the matched rows (with how many rows
  // each, most first) and the one shown; '' / [] otherwise. Amounts of different currencies are never added up.
  currencies: { code: string; rows: number }[]
  currency: string
}
// CHT-07: the smallest and largest number; for Distinct count the set of the values seen.
// OND-208: for a Median also every number (all).
export interface Acc { sum: number; n: number; min: number; max: number; seen?: Set<string>; all?: number[] }
const middle = (all: number[]) => {
  if (all.some(Number.isNaN)) return NaN // OND-143: a withheld figure withholds the median too
  const sorted = [...all].sort((a, b) => a - b), half = sorted.length >> 1
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2
}
export const result = (measure: InsightMeasure, acc: Acc | undefined): number | null => {
  if (measure === 'average') return acc && acc.n ? acc.sum / acc.n : null
  if (measure === 'count') return acc?.n ?? 0
  if (measure === 'median') return acc?.all?.length ? middle(acc.all) : null
  if (measure === 'min') return acc && acc.n ? acc.min : null
  if (measure === 'max') return acc && acc.n ? acc.max : null
  if (measure === 'distinct') return acc?.seen?.size ?? 0
  return acc?.sum ?? 0
}
export const add = (map: Map<string, Acc>, key: string, value: number, distinct?: string[], keep = false) => {
  const acc = map.get(key) ?? { sum: 0, n: 0, min: Infinity, max: -Infinity }
  acc.sum += value; acc.n += 1; acc.min = Math.min(acc.min, value); acc.max = Math.max(acc.max, value)
  if (distinct) { acc.seen ??= new Set(); for (const entry of distinct) acc.seen.add(entry) }
  if (keep) (acc.all ??= []).push(value)
  map.set(key, acc)
}
const dedupe = (buckets: Bucket[]) => buckets.filter((bucket, index) => buckets.findIndex((entry) => entry.key === bucket.key) === index)
const maxPeriods = (grain: DateGroup) => grain === 'day' ? 4000 : 600

// The rows an aggregation measures, each with its number and the categories and series it falls in — shared by the
// aggregation and the drill-down (CHT-10), so the rows listed behind a bar are exactly the rows counted in it.
interface Prepared { row: OnDemandRow; x: number; d?: string[]; cats: Bucket[]; sers: Bucket[] }
// CHT-76: also the Pivot table's (src/pivotTable.ts), which groups the same measured rows by its nested fields.
export function prepare(page: OnDemandPage, insight: Insight, currencyWanted?: string) {
  const category = columnOf(page, insight.category)
  const second = insight.second ? columnOf(page, insight.second) : undefined
  const value = insight.measure === 'count' ? undefined : columnOf(page, insight.value)
  const grain = grainOf(insight)
  const matched = filterRowsFor(page, insight)
  // OND-24: a Currency column — the currencies of the matched rows; only the rows of one of them are measured.
  const money = value?.type === 'currency' && insight.measure !== 'distinct'
  const found = new Map<string, number>()
  if (money) for (const row of matched) { const amount = moneyOf(row.cells[value.id], value.currency); if (amount) found.set(amount.currency, (found.get(amount.currency) ?? 0) + 1) }
  const currencies = [...found].map(([code, rows]) => ({ code, rows })).sort((a, b) => b.rows - a.rows || a.code.localeCompare(b.code))
  const currency = !money ? '' : currencies.some((entry) => entry.code === currencyWanted) ? currencyWanted! : currencies[0]?.code ?? value.currency ?? ''
  let noNumber = 0, noDate = 0, multi = false, otherCurrency = 0
  const prepared = !category ? [] : matched.flatMap((row): Prepared[] => {
    let x: number | null = 1
    let d: string[] | undefined
    // Distinct count: the values' texts (each value of a Multi-select on its own); a row without one adds nothing.
    if (insight.measure === 'distinct') d = value ? valuesOf(row.cells[value.id]).map((entry) => entry.trim()).filter(Boolean) : []
    else if (insight.measure !== 'count') {
      if (money) { const amount = moneyOf(row.cells[value.id], value.currency); x = amount?.amount ?? null; if (amount && amount.currency !== currency) { otherCurrency++; return [] } }
      // OND-143: a withheld figure of a published file counts as NaN, so every total that includes it is withheld too.
      else x = value ? row.cells[value.id] === hiddenFigure ? NaN : numberOf(row.cells[value.id]) : null
    }
    if (x == null) { noNumber++; return [] }
    let cats = bucketsOf(category, row.cells[category.id], grain)
    if (overTime(insight.type)) { cats = cats.filter((bucket) => bucket.key !== noneKey); if (!cats.length) { noDate++; return [] } }
    const sers = second ? bucketsOf(second, row.cells[second.id], grain) : [{ key: '', label: '' }]
    if (cats.length > 1 || sers.length > 1) multi = true
    return [{ row, x, d, cats, sers }]
  })
  return { category, second, matched, prepared, currencies, currency, noNumber, noDate, multi, otherCurrency }
}

// Rows grouped by the category field and the second field, the measure of each cell. Totals take each row once
// (a Multi-select row in two categories counts once in the total), so with a Multi-select field the parts can add up
// to more than the total — said in the insight's ⓘ. maxCategories / maxSeries keep that many largest values and put the
// rest, with "(none)", in "Other" (pie: 5 + Other = 6 slices; stacks and lines: the 5 series colours + Other).
// limits.currency: the currency to show for a Currency column (OND-24); not found or not given, the one of most rows.
export function aggregate(page: OnDemandPage, insight: Insight, limits: { maxCategories?: number; maxSeries?: number; currency?: string } = {}): InsightData {
  const { category, second, matched, prepared, currencies, currency, noNumber, noDate, multi, otherCurrency } = prepare(page, insight, limits.currency)
  const empty: InsightData = { categories: [], series: [], values: [], categoryTotals: [], seriesTotals: [], total: null, rows: { all: page.rows.length, matched: matched.length, used: 0, noNumber: 0, noDate: 0, multi: false, otherCurrency: 0 }, currencies, currency }
  if (!category) return empty
  const grain = grainOf(insight), keepAll = insight.measure === 'median'
  // Keep the largest (by the measure over each row once), the rest in "Other".
  const keep = (pick: (entry: Prepared) => Bucket[], max: number | undefined) => {
    const totals = new Map<string, Acc>()
    for (const entry of prepared) for (const bucket of dedupe(pick(entry))) add(totals, bucket.key, entry.x, entry.d, keepAll)
    const real = [...totals.keys()].filter((key) => key !== noneKey)
    if (!max || real.length <= max) return null
    // Grouping: "(none)" goes into "Other" too, so the chart has at most max colours and one neutral.
    const order = real.sort((a, b) => (result(insight.measure, totals.get(b)) ?? 0) - (result(insight.measure, totals.get(a)) ?? 0) || a.localeCompare(b))
    return new Set(order.slice(0, max))
  }
  const keptCats = overTime(insight.type) ? null : keep((entry) => entry.cats, limits.maxCategories)
  const keptSers = second ? keep((entry) => entry.sers, limits.maxSeries) : null
  const other = (kept: Set<string> | null, buckets: Bucket[]) => dedupe(kept ? buckets.map((bucket) => kept.has(bucket.key) ? bucket : { key: otherKey, label: 'Other' }) : buckets)
  const cells = new Map<string, Acc>(), catTotals = new Map<string, Acc>(), serTotals = new Map<string, Acc>(), all = new Map<string, Acc>()
  const catSeen = new Map<string, Bucket>(), serSeen = new Map<string, Bucket>()
  for (const entry of prepared) {
    const cats = other(keptCats, entry.cats), sers = other(keptSers, entry.sers)
    for (const cat of cats) { catSeen.set(cat.key, cat); add(catTotals, cat.key, entry.x, entry.d, keepAll); for (const ser of sers) add(cells, `${cat.key}\u0001${ser.key}`, entry.x, entry.d, keepAll) }
    for (const ser of sers) { serSeen.set(ser.key, ser); add(serTotals, ser.key, entry.x, entry.d, keepAll) }
    add(all, '', entry.x, entry.d, keepAll)
  }
  // Order: Dropdown / Multi-select by their option order, Date by period, Text by name; "(none)" and "Other" last.
  const natural = (column: OnDemandColumn | undefined) => (a: Bucket, b: Bucket) => {
    const rank = (bucket: Bucket) => bucket.key === otherKey ? 2 : bucket.key === noneKey ? 1 : 0
    if (rank(a) !== rank(b)) return rank(a) - rank(b)
    if (column && hasOptions(column.type)) return column.options.indexOf(a.key) - column.options.indexOf(b.key)
    return a.key.localeCompare(b.key, undefined, { numeric: true, sensitivity: 'base' })
  }
  let categories = [...catSeen.values()].sort(natural(category)), gaps = false
  if (overTime(insight.type) && categories.length) {
    // Every period from the first to the last, so the line keeps time to scale.
    const periods: Bucket[] = []
    const last = categories[categories.length - 1].key
    for (let period = categories[0]; period.key <= last && periods.length < maxPeriods(grain); period = periodAfter(period.key, grain)) periods.push(period)
    // CHT-03: a span too long to draw (one mistyped year is enough) keeps the periods with data, never cuts the last ones off.
    gaps = periods[periods.length - 1].key < last
    if (!gaps) categories = periods
  } else if (insight.sort === 'value' || insight.type === 'pareto') {
    const rank = (bucket: Bucket) => bucket.key === otherKey ? 2 : bucket.key === noneKey ? 1 : 0
    categories.sort((a, b) => rank(a) - rank(b) || (result(insight.measure, catTotals.get(b.key)) ?? -Infinity) - (result(insight.measure, catTotals.get(a.key)) ?? -Infinity) || natural(category)(a, b))
  }
  const series = second ? [...serSeen.values()].sort(natural(second)) : [{ key: '', label: '' }]
  const blank = insight.measure === 'average' || insight.measure === 'median' || insight.measure === 'min' || insight.measure === 'max'
  return {
    categories, series,
    values: categories.map((cat) => series.map((ser) => result(insight.measure, cells.get(`${cat.key}\u0001${ser.key}`)))),
    categoryTotals: categories.map((cat) => result(insight.measure, catTotals.get(cat.key))),
    seriesTotals: series.map((ser) => result(insight.measure, serTotals.get(ser.key))),
    total: prepared.length ? result(insight.measure, all.get('')) : blank ? null : 0,
    rows: { all: page.rows.length, matched: matched.length, used: prepared.length, noNumber: insight.measure === 'count' || insight.measure === 'distinct' ? 0 : noNumber, noDate, multi, otherCurrency, ...(gaps ? { gaps } : {}) },
    currencies, currency,
  }
}

// ---- chart options (CHT-01…CHT-12) ----
// The limits of each type (a pie: the 5 largest and "Other"; bars: 20 and 5 stacks; lines: 5 lines; a
// table: all) — or the chosen Top N (CHT-04).
export function limitsFor(insight: Insight): { maxCategories?: number; maxSeries?: number } {
  const top = insight.options?.top
  const chosen = top === 'all' ? undefined : top
  if (insight.type === 'pie') return { maxCategories: top ? chosen : 5 }
  if (insight.type === 'table') return top ? { maxCategories: chosen } : {}
  if (overTime(insight.type)) return { maxCategories: undefined, maxSeries: 5 }
  if (insight.type === 'heatmap') return { maxCategories: top ? chosen : 20, maxSeries: maxHeatColumns }
  if (insight.type === 'kpi' || insight.type === 'narrative') return {}
  return { maxCategories: top ? chosen : 20, maxSeries: 5 }
}
// CHT-92: a heatmap's widest grid (a Date column across shows every period).
const maxHeatColumns = 24
// The data a chart draws: the aggregation, then the running total (CHT-05) and the share of the total (CHT-06); a
// Pareto (CHT-12) also gets each category's share and the cumulative share. Without options: the aggregation as is.
export interface ChartData extends InsightData {
  unit: '' | '%'
  shares?: number[] // Pareto: each category's share of the sum of the bars (%)
  cumulative?: number[] // Pareto: the running share (%), ending at 100
  histogram?: { step: number; from: number; median: number } // CHT-95: the width of a step, where the first one starts and the median of the values
}
// ---- CHT-93 Planned against actual ----
// Each row counted twice, once with its actual and once with its planned number, so that a category with only a plan is
// shown too, the filters and Top N work as in every chart, and both numbers are in one currency.
const sideColumn: OnDemandColumn = { id: 'cht-side', name: 'Actual and planned', type: 'dropdown', options: ['actual', 'plan'], required: false }
function asBullet(page: OnDemandPage, insight: Insight) {
  const actual = columnOf(page, insight.value), plan = columnOf(page, insight.options?.plan ?? '')
  const both: OnDemandColumn = { id: 'cht-both', name: actual?.name ?? '', type: actual?.type === 'currency' ? 'currency' : 'number', options: [], required: false }
  const cell = (row: OnDemandRow, column: OnDemandColumn | undefined) => {
    if (!column) return ''
    if (column.type !== 'currency') return row.cells[column.id] ?? ''
    const amount = moneyOf(row.cells[column.id], column.currency)
    return amount ? `${amount.amount} ${amount.currency}` : ''
  }
  const rows = page.rows.flatMap((row) => ([['actual', actual], ['plan', plan]] as const).map(([side, column]) => ({ ...row, cells: { ...row.cells, [sideColumn.id]: side, [both.id]: cell(row, column) } })))
  return { page: { ...page, columns: [...page.columns, sideColumn, both], rows }, insight: { ...insight, second: sideColumn.id, value: both.id } }
}
function bulletData(page: OnDemandPage, insight: Insight, currency: string): ChartData {
  const asked = asBullet(page, insight)
  const data = aggregate(asked.page, asked.insight, { ...limitsFor(insight), currency })
  const at = ['actual', 'plan'].map((key) => data.series.findIndex((entry) => entry.key === key))
  const pair = (row: (number | null)[]) => at.map((col) => col < 0 ? null : row[col])
  const order = data.categories.map((_, index) => index)
  // Largest first: by the actual, "(none)" and "Other" last.
  const last = (key: string) => key === otherKey ? 2 : key === noneKey ? 1 : 0
  const actualOf = (index: number) => { const value = pair(data.values[index])[0]; return value == null || isHiddenFigure(value) ? -Infinity : value }
  if (insight.sort === 'value') order.sort((a, b) => last(data.categories[a].key) - last(data.categories[b].key) || (actualOf(b) > actualOf(a) ? 1 : actualOf(b) < actualOf(a) ? -1 : 0) || a - b)
  const totals = pair(data.seriesTotals)
  // The rows counted are the page's own, not the doubled ones.
  const { prepared } = prepare(asked.page, asked.insight, data.currency)
  const used = new Set(prepared.map((entry) => entry.row.id)).size, matched = data.rows.matched / 2
  return {
    ...data, unit: '',
    categories: order.map((index) => data.categories[index]),
    series: [{ key: 'actual', label: columnOf(page, insight.value)?.name ?? 'Actual' }, { key: 'plan', label: columnOf(page, insight.options?.plan ?? '')?.name ?? 'Planned' }],
    values: order.map((index) => pair(data.values[index])),
    categoryTotals: order.map((index) => pair(data.values[index])[0]),
    seriesTotals: totals, total: totals[0],
    rows: { ...data.rows, all: page.rows.length, matched, used, noNumber: data.rows.otherCurrency ? 0 : matched - used, otherCurrency: Math.ceil(data.rows.otherCurrency / 2) },
    currencies: data.currencies.map((entry) => ({ ...entry, rows: Math.ceil(entry.rows / 2) })),
  }
}
// Actual ÷ planned in %; null without a plan above zero.
export const planShare = ([actual, plan]: (number | null)[]): number | null => isHiddenFigure(actual) || isHiddenFigure(plan) ? NaN : actual == null || plan == null || plan <= 0 ? null : actual / plan * 100

// ---- CHT-95 Histogram ----
export const maxSteps = 60
// The automatic width of a step: 1, 2, 2.5 or 5 times a power of ten, for about 5 to 12 steps; whole numbers get whole steps.
export function autoStep(values: number[]): number {
  const min = Math.min(...values), max = Math.max(...values), whole = values.every(Number.isInteger)
  if (!(max > min)) return 1
  const raw = (max - min) / Math.min(12, Math.max(5, Math.ceil(Math.log2(values.length) + 1)))
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((entry) => entry * power).find((entry) => entry >= raw * 0.999 && (!whole || entry < 1 || Number.isInteger(entry))) ?? 10 * power
  return whole ? Math.max(1, step) : Number(step.toPrecision(3))
}
const binColumn = (page: OnDemandPage, insight: Insight, options: string[]): OnDemandColumn => ({ id: 'cht-step', name: columnOf(page, insight.category)?.name ?? '', type: 'dropdown', options, required: false })
function asHistogram(page: OnDemandPage, insight: Insight, currency = '') {
  // The numbers of the matched rows, in one currency (OND-24), as a KPI reads them; a withheld figure is left out.
  const probe = prepare({ ...page, columns: [...page.columns, allColumn] }, { ...insight, type: 'table', category: allColumn.id, second: '', measure: 'sum', value: insight.category, options: undefined }, currency)
  const kept = probe.prepared.filter((entry) => Number.isFinite(entry.x))
  const values = kept.map((entry) => entry.x)
  let step = insight.options?.step ?? (values.length ? autoStep(values) : 1)
  const index = (value: number) => Math.floor(value / step + 1e-9)
  // A step too small for the values: a multiple of it, so that at most 60 steps are drawn.
  if (values.length) { const count = index(Math.max(...values)) - index(Math.min(...values)) + 1; if (count > maxSteps) step *= Math.ceil(count / (maxSteps - 1)) }
  const first = values.length ? index(Math.min(...values)) : 0, last = values.length ? index(Math.max(...values)) : -1
  const start = (at: number) => Number((at * step).toPrecision(12))
  const whole = Number.isInteger(step) && values.every(Number.isInteger)
  const number = (value: number) => formatInteger(Number(value.toFixed(6)))
  const labels = Array.from({ length: last - first + 1 }, (_, at) => whole ? step === 1 ? number(start(first + at)) : `${number(start(first + at))} to ${number(start(first + at + 1) - 1)}` : `${number(start(first + at))} to <${number(start(first + at + 1))}`)
  const column = binColumn(page, insight, labels)
  const rows = kept.map(({ row, x }) => ({ ...row, cells: { ...row.cells, [column.id]: labels[index(x) - first] } }))
  return { page: { ...page, columns: [...page.columns, column], rows }, insight: { ...insight, type: 'table' as const, category: column.id, second: '', measure: 'count' as const, value: '', sort: 'label' as const, filters: [], options: undefined }, step, from: start(first), values, labels, probe, withheld: probe.prepared.length - kept.length }
}
function histogramData(page: OnDemandPage, insight: Insight, currency: string): ChartData {
  const asked = asHistogram(page, insight, currency)
  const data = aggregate(asked.page, asked.insight)
  const counts = asked.labels.map((label) => { const at = data.categories.findIndex((entry) => entry.key === label); return at < 0 ? 0 : data.values[at][0] ?? 0 })
  return {
    ...data, unit: '', categories: asked.labels.map((label) => ({ key: label, label })), values: counts.map((value) => [value]), categoryTotals: counts,
    rows: { ...data.rows, all: page.rows.length, matched: asked.probe.matched.length, noNumber: asked.probe.noNumber + asked.withheld, otherCurrency: asked.probe.otherCurrency },
    currencies: asked.probe.currencies, currency: asked.probe.currency,
    ...(asked.values.length ? { histogram: { step: asked.step, from: asked.from, median: middle(asked.values) } } : {}),
  }
}

// ---- CHT-94 Waterfall ----
// The bars of a waterfall: each category from the running total before it to the one after it, then the last total.
// startTotal: the first category is a total itself. A withheld number withholds every total after it.
export interface WaterfallBar { label: string; from: number; to: number; value: number; kind: 'total' | 'up' | 'down'; category: number | null }
export function waterfallBars(data: ChartData, startTotal = false): WaterfallBar[] {
  let running = 0
  const bars = data.categories.map((cat, index): WaterfallBar => {
    const value = data.values[index][0] ?? 0, from = running
    running += value
    return { label: cat.label, from, to: running, value, kind: startTotal && index === 0 ? 'total' : value < 0 ? 'down' : 'up', category: index }
  })
  return bars.length ? [...bars, { label: 'Total', from: 0, to: running, value: running, kind: 'total', category: null }] : []
}
// A KPI (CHT-02): the measure over the matched rows, each row once — one category "All".
const allColumn: OnDemandColumn = { id: 'cht-all', name: 'All', type: 'text', options: [], required: false }
const asKpi = (page: OnDemandPage, insight: Insight) => ({ page: { ...page, columns: [...page.columns, allColumn] }, insight: { ...insight, type: 'table' as const, category: allColumn.id, second: '', options: undefined } })
export function kpiData(page: OnDemandPage, insight: Insight, currency = ''): InsightData {
  const probe = asKpi(page, insight)
  return aggregate(probe.page, probe.insight, { currency })
}
export function chartData(page: OnDemandPage, insight: Insight, currency = ''): ChartData {
  // CHT-60: a Narrative counts its rows as a KPI does (what ⓘ and a Dashboard's empty state read).
  if (insight.type === 'kpi' || insight.type === 'narrative') return { ...kpiData(page, insight, currency), unit: '' }
  if (insight.type === 'bullet') return bulletData(page, insight, currency)
  if (insight.type === 'histogram') return histogramData(page, insight, currency)
  const limits = limitsFor(insight)
  if (insight.type === 'heatmap' && columnOf(page, insight.second)?.type === 'date') limits.maxSeries = undefined
  const data = aggregate(page, insight, { ...limits, currency })
  const out: ChartData = { ...data, unit: '' }
  const options = insight.options ?? {}
  if (insight.type === 'pareto') {
    const bars = data.values.map((row) => isHiddenFigure(row[0]) ? NaN : Math.max(0, row[0] ?? 0))
    const sum = bars.reduce((all, value) => all + value, 0)
    let running = 0
    // OND-143: with a withheld bar the sum is unknown, so every share is withheld (NaN) too.
    out.shares = bars.map((value) => Number.isNaN(sum) ? NaN : sum ? value / sum * 100 : 0)
    out.cumulative = bars.map((value) => { running += value; return Number.isNaN(sum) ? NaN : sum ? running / sum * 100 : 0 })
    return out
  }
  if (!additive(insight.measure)) return out
  // CHT-90: 100% stacked — each part as a share of its own bar; parts below zero count as zero.
  if (isShare(insight)) {
    const sharesOf = (row: (number | null)[]) => {
      if (row.some(isHiddenFigure)) return row.map(() => NaN)
      const parts = row.map((value) => Math.max(0, value ?? 0)), sum = parts.reduce((all, value) => all + value, 0)
      return parts.map((value) => sum ? value / sum * 100 : 0)
    }
    out.values = data.values.map(sharesOf)
    out.categoryTotals = out.values.map((row) => row.some(isHiddenFigure) ? NaN : row.some(Boolean) ? 100 : 0)
    out.seriesTotals = sharesOf(data.seriesTotals)
    out.total = out.seriesTotals.some(isHiddenFigure) ? NaN : out.seriesTotals.some(Boolean) ? 100 : 0
    out.unit = '%'
    return out
  }
  if (options.cumulative && (insight.type === 'bar' || overTime(insight.type))) {
    const run = (list: (number | null)[]) => { let at = 0; return list.map((value) => (at += value ?? 0)) }
    const columns = data.series.map((_, col) => run(data.values.map((row) => row[col])))
    out.values = data.values.map((row, index) => row.map((_, col) => columns[col][index]))
    out.categoryTotals = run(data.categoryTotals)
  }
  if (options.percent && (insight.type === 'bar' || insight.type === 'line' || insight.type === 'table')) {
    const total = data.total ?? 0
    // OND-143: a share of a withheld total is withheld (NaN) too.
    const share = (value: number | null) => value == null ? null : isHiddenFigure(total) ? NaN : total ? value / total * 100 : 0
    out.values = out.values.map((row) => row.map(share))
    out.categoryTotals = out.categoryTotals.map(share)
    out.seriesTotals = out.seriesTotals.map(share)
    out.total = isHiddenFigure(total) ? NaN : total ? 100 : 0
    out.unit = '%'
  }
  return out
}
// CHT-10: the rows behind a category (and a series) of a chart — the matched rows counted there, "Other" included.
export function drillRows(page: OnDemandPage, insight: Insight, data: InsightData, category: number, series: number | null = null): OnDemandRow[] {
  const cat = data.categories[category], ser = series == null ? undefined : data.series[series]
  if (!cat) return []
  const keysOf = (buckets: Bucket[]) => new Set(buckets.map((bucket) => bucket.key))
  const cats = keysOf(data.categories), sers = keysOf(data.series)
  const mapped = (buckets: Bucket[], keys: Set<string>) => buckets.map((bucket) => keys.has(bucket.key) && bucket.key !== otherKey ? bucket.key : keys.has(otherKey) ? otherKey : '\u0002')
  const asked = insight.type === 'kpi' || insight.type === 'narrative' ? asKpi(page, insight) : insight.type === 'bullet' ? asBullet(page, insight) : insight.type === 'histogram' ? asHistogram(page, insight, data.currency) : { page, insight }
  const found = prepare(asked.page, asked.insight, data.currency).prepared
    .filter((entry) => mapped(entry.cats, cats).includes(cat.key) && (!ser || !insight.second || mapped(entry.sers, sers).includes(ser.key)))
    .map((entry) => entry.row)
  // CHT-93, CHT-95: the page's own rows, each once.
  if (insight.type !== 'bullet' && insight.type !== 'histogram') return found
  const ids = new Set(found.map((row) => row.id))
  return page.rows.filter((row) => ids.has(row.id))
}

// ---- words (OND-11, OND-14) ----
export const formatValue = (value: number | null | undefined) => value == null ? '—' : isHiddenFigure(value) ? hiddenFigure : formatInteger(Number(value.toFixed(2)))
// CHT-06: a value as the chart shows it — a share in % with one decimal, else as formatValue.
export const formatShown = (value: number | null | undefined, unit: '' | '%' = '') => unit === '%' ? value == null ? '—' : isHiddenFigure(value) ? hiddenFigure : `${formatInteger(Number(value.toFixed(1)))}%` : formatValue(value)
const measureName: Record<InsightMeasure, string> = { count: 'Count of rows', sum: 'Sum', average: 'Average', median: 'Median', min: 'Minimum', max: 'Maximum', distinct: 'Distinct count' }
// currency: the currency shown (OND-24), named after the column: "Sum of Cost (EUR)".
export function measureText(page: OnDemandPage, insight: Insight, currency = '') {
  const value = columnOf(page, insight.value)?.name ?? '?'
  return insight.measure === 'count' ? 'Count of rows' : `${measureName[insight.measure]} of ${value}${currency ? ` (${currency})` : ''}`
}
// CHT-05, CHT-06: the value axis's name — the measure, with "running total" and "% of total" when chosen.
// CHT-24: the automatic titles of a chart's axes (what an empty X / Y axis title shows): horizontal bars have the
// measure along X and the categories along Y; columns and the Pareto the other way round; a line its periods along X.
export function autoAxisTitles(page: OnDemandPage, insight: Insight, currency = ''): { x: string; y: string } {
  const category = page.columns.find((column) => column.id === insight.category)?.name ?? ''
  const measure = valueText(page, insight, currency)
  if (insight.type === 'bullet') return { x: measure, y: category }
  if (insight.type === 'heatmap') return { x: columnOf(page, insight.second)?.name ?? '', y: category }
  if (overTime(insight.type)) return { x: `${dateGroupLabels[grainOf(insight)].label.replace(/ \(.*$/, '')} of ${category}`, y: measure }
  if (insight.type === 'bar' && insight.options?.orientation !== 'vertical') return { x: measure, y: category }
  return { x: category, y: measure }
}
// CHT-83: the name the owners gave the value — the Value name, else the title they typed on the value axis (X of
// horizontal bars, Y of columns, a line or a Pareto); '' when they gave none.
export function ownValueName(insight: Pick<Insight, 'type' | 'options'>): string {
  const options = insight.options ?? {}
  if (options.valueName) return options.valueName
  if (insight.type === 'bar' && options.orientation !== 'vertical') return options.xTitle ?? ''
  if (insight.type === 'bullet') return options.xTitle ?? ''
  return insight.type !== 'heatmap' && hasAxisTitles(insight.type) ? options.yTitle ?? '' : ''
}
// The value's name as the chart shows it — in its legend, data table, tooltips, data labels (Series name), table
// headings, Rows behind and Export (CHT-83: the owners' name when given).
export function valueText(page: OnDemandPage, insight: Insight, currency = '') {
  const options = insight.options ?? {}
  const shown = additive(insight.measure) && (insight.type === 'bar' || overTime(insight.type))
  const parts = [isShare(insight) ? '% of the bar' : '', shown && options.cumulative ? 'running total' : '', shown || insight.type === 'table' ? options.percent && additive(insight.measure) ? '% of total' : '' : ''].filter(Boolean)
  return `${ownValueName(insight) || measureText(page, insight, currency)}${parts.length ? ` — ${parts.join(', ')}` : ''}`
}
// CHT-25: what a chart counted — "n of m rows counted", rows left out and the currency — for its ⓘ (the chart panel no
// longer shows it under the title).
export function countLines(data: ChartData): string[] {
  const all = data.rows.all
  return [
    `${data.rows.used} of ${all} row${all === 1 ? '' : 's'} counted${data.rows.matched < all ? ` (${data.rows.matched} match the filters)` : ''}.`,
    data.rows.noNumber ? `${data.rows.noNumber} row${data.rows.noNumber === 1 ? '' : 's'} without a number left out.` : '',
    data.rows.noDate ? `${data.rows.noDate} row${data.rows.noDate === 1 ? '' : 's'} without a valid date left out.` : '',
    data.rows.otherCurrency ? `${data.rows.otherCurrency} row${data.rows.otherCurrency === 1 ? '' : 's'} in other currencies left out.` : '',
    currencyText(data),
  ].filter(Boolean)
}
// OND-24: the line under a Currency chart — which currencies were found and which one is shown.
export function currencyText(data: Pick<InsightData, 'currencies' | 'currency'>) {
  if (!data.currencies.length) return ''
  const list = data.currencies.map((entry) => `${entry.code} (${entry.rows} row${entry.rows === 1 ? '' : 's'})`).join(', ')
  return data.currencies.length === 1 ? `Currency: ${list}.` : `Currencies found: ${list}; shown: ${data.currency} — amounts in different currencies are not added up.`
}
// "Sum of Cost (EUR) by Category, stacked by Sites" — what is measured and how it is split.
export function insightSubject(page: OnDemandPage, insight: Insight, currency = '') {
  const name = (id: string) => columnOf(page, id)?.name ?? '(removed column)'
  if (insight.type === 'kpi' || insight.type === 'narrative' && !insight.category) return measureText(page, insight)
  if (insight.type === 'list') return listSubject(page, insight)
  // CHT-74: a Pivot table names its row and column fields, outermost first: "by Epic, then Feature, columns by Stream, then Month".
  if (insight.type === 'histogram') return `Count of rows by ${name(insight.category)}, in steps`
  const by = overTime(insight.type) ? `per ${dateGroupLabels[grainOf(insight)].unit} of ${name(insight.category)}` : `by ${pivotRowFields(insight).map(name).join(', then ') || name(insight.category)}`
  const split = insight.second ? `, ${isGrouped(insight) ? 'grouped by' : isShare(insight) ? '100% stacked by' : secondLabel(insight.type).toLowerCase()} ${pivotColumnFields(insight).map(name).join(', then ')}` : ''
  return `${measureText(page, insight, currency)}${insight.type === 'bullet' ? ` against ${name(insight.options?.plan ?? '')}` : ''} ${by}${split}`
}
// The filters in words, stated under the chart's title: "Category: Scrap, Rework · Found on: Jan 2026 – Jun 2026".
export function filterText(page: OnDemandPage, insight: Insight) {
  if (!insight.filters.length) return 'All rows'
  return insight.filters.map((filter) => {
    const column = columnOf(page, filter.column), name = column?.name ?? '(removed column)'
    const parts: string[] = []
    if (filter.values?.length) parts.push(filter.values.map((entry) => optionLabel(column, entry, noneLabel)).join(', '))
    if (filter.from || filter.to) parts.push(filter.from && filter.to ? `${monthLabel(filter.from)} – ${monthLabel(filter.to)}` : filter.from ? `from ${monthLabel(filter.from)}` : `up to ${monthLabel(filter.to!)}`)
    return `${name}: ${parts.join(', ')}`
  }).join(' · ')
}
// The ⓘ of an insight: how it counts, in plain words.
export function insightRules(page: OnDemandPage, insight: Insight): string[] {
  if (insight.type === 'list') return listRules(page, insight)
  const lines: string[] = []
  const options = insight.options ?? {}
  const grain = grainOf(insight)
  const used = [...new Set([...pivotRowFields(insight), ...pivotColumnFields(insight)])].map((id) => columnOf(page, id)).filter((column): column is OnDemandColumn => Boolean(column))
  const valueName = columnOf(page, insight.value)?.name ?? 'Number'
  lines.push(insight.measure === 'count' ? 'Each row counts once in its category.' : insight.measure === 'sum' ? `The ${valueName} values of the rows are added up; rows without a number are left out.`
    : insight.measure === 'median' ? `The median of the ${valueName} values of the rows: the middle value, or the mean of the two middle ones; rows without a number are left out.`
    : insight.measure === 'average' ? `The average of the ${valueName} values of the rows; rows without a number are left out.`
      : insight.measure === 'distinct' ? `The number of different ${valueName} values among the rows (each value of a Multi-select on its own); rows without a value add none.`
        : `The ${insight.measure === 'min' ? 'smallest' : 'largest'} ${valueName} value of the rows; rows without a number are left out.`)
  if (insight.measure !== 'count' && insight.measure !== 'distinct' && columnOf(page, insight.value)?.type === 'currency') lines.push('A Currency column: amounts are never converted or added up across currencies. The chart shows one currency at a time (the one with most rows first; choose another above the chart); rows in the other currencies are left out and ⓘ says how many.')
  if (insight.type === 'kpi') return lines
  if (insight.type === 'histogram') {
    const name = columnOf(page, insight.category)?.name ?? 'Number'
    lines.push(`The rows are counted in equal steps of “${name}” (${options.step ? `${formatValue(options.step)} wide, or a multiple of it when there would be more than ${maxSteps} steps` : 'an automatic width'}); each step includes its start, not its end; steps without rows are shown too. Rows without a number are left out.`)
    lines.push('The dashed line is the median: half of the values are below it, half above.')
    if (columnOf(page, insight.category)?.type === 'currency') lines.push('A Currency column: one currency at a time, the one with most rows first.')
    return lines
  }
  for (const column of used.filter((entry) => entry.type === 'multi')) lines.push(`“${column.name}” is a Multi-select: a row with several values counts once in each of them, so the parts can add up to more than the total (the total takes each row once).`)
  for (const column of used.filter((entry) => entry.type === 'date')) lines.push(`“${column.name}” is grouped by ${grain === 'week' ? 'ISO week (Monday to Sunday; week 1 holds the year’s first Thursday)' : dateGroupLabels[grain].unit}.`)
  lines.push(`Rows with no value, a value “not in the list” or no valid date go to “${noneLabel}”${overTime(insight.type) ? ` (${insight.type === 'line' ? 'a line' : 'an area'} leaves rows without a date out)` : ''}.`)
  const top = options.top
  if (insight.type === 'pie') lines.push(top === 'all' ? 'Every category is a slice.' : `More than ${top ?? 5} categories: the ${top ?? 5} largest, the rest (with “(none)”) as “Other” — at most ${(top ?? 5) + 1} slices.`)
  else if ((insight.type === 'bar' || insight.type === 'pareto' || insight.type === 'table' || insight.type === 'heatmap' || insight.type === 'bullet') && top) lines.push(top === 'all' ? 'Every category is shown.' : `The ${top} largest categories; the rest (with “(none)”) as “Other”, last.`)
  if (overTime(insight.type)) lines.push(`Every ${dateGroupLabels[grain].unit} from the first to the last is shown, also ${dateGroupLabels[grain].unit}s without rows.`)
  else if (insight.type === 'pareto') lines.push('Largest first (“(none)” and “Other” last); the line is the running share of the sum of the columns, read on the 0–100% axis on the right; the dashed line marks 80%.')
  else if (isNestedPivot(insight)) {
    // CHT-75, CHT-76: how a nested Pivot table orders and adds up.
    lines.push(`${insight.sort === 'value' ? 'The outer rows largest first' : 'The outer rows in the order of the options, by month or by name'}; the rows inside a group and the columns in the order of the options, by date or by name (“(none)” and “Other” last).`)
    lines.push('Each group has a subtotal (on its own row; for an outer column a Subtotal column) and the table a Total row and column. Subtotals and totals are measured over the group’s rows, each row once — an average, median, minimum, maximum or distinct count is never made by adding up the cells.')
    lines.push('▸ / ▾ close and open a group, for you and this visit only. A click on a number lists the rows behind it.')
  }
  else if (insight.type !== 'table' || !insight.second) lines.push(insight.sort === 'value' ? 'Largest first.' : 'In the order of the options, by month or by name.')
  if (insight.type === 'area' && insight.second) lines.push('The areas lie on top of each other: the upper edge is the total of the areas drawn. Values below zero are left out of the drawing; the Table view lists them.')
  if (insight.type === 'heatmap') lines.push('The darker the cell, the higher its number — from the lowest to the highest number of this chart. A cell without rows is empty for an average, median, minimum or maximum, and 0 for a count or sum.')
  if (insight.type === 'bullet') lines.push(`The bar is “${valueName}”, the mark and the light band are “${columnOf(page, options.plan ?? '')?.name ?? 'the plan'}”, both measured the same way; the number is actual ÷ planned, left out when nothing is planned.`)
  if (insight.type === 'waterfall') lines.push(`Each bar starts where the one before it ends${options.startTotal ? '; the first category is the starting total' : ''}; the last bar is the total of all of them.`)
  if (isShare(insight)) lines.push('Every bar is 100%: each part as a share of its own bar. Values below zero count as zero.')
  if (options.cumulative) lines.push(`Running total: each ${overTime(insight.type) ? dateGroupLabels[grain].unit : 'category'} shows its value plus all before it; a click lists the rows of that ${overTime(insight.type) ? dateGroupLabels[grain].unit : 'category'} only.`)
  if (options.percent) lines.push('Values as a share of the total (each row once), in %; with a Multi-select the shares can add up to more than 100%.')
  if (options.target) lines.push(`The dashed line is a fixed target of ${formatValue(options.target.value)}${options.target.label ? ` (“${options.target.label}”)` : ''}, set by the chart’s owners.`)
  return lines
}

// CHT-85: a Simple table's rows — the insight's own filters (as every chart's), then its sort and row limit. all: the
// rows given (after the period and the filter row); matched: those that pass its filters.
export function listData(page: OnDemandPage, insight: Insight) {
  const { rows, matched } = sortedListRows(page, insight.list, filterRowsFor(page, insight))
  return { rows, matched, all: page.rows.length }
}
