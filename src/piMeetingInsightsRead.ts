// PIS-07 The read of the Insights when the meeting is built: the Insights ticked as slides in the PI Review Insights file
// (dashboards/builtin-pireviewsummary.json) over the six sources, worked out with the rights of the person who builds the
// meeting (a source that person may not see: the fixed sentence, no row worked out or kept), read only — nothing is written,
// no Git or Azure DevOps error text reaches the deck (PIR-43). Pure apart from the reads given; the heavy modules load here.
import type { Area } from './access.ts'
import type { AzureConnectionProfileSummary } from './azureCredentials.ts'
import type { WindchillInput } from './cumulativeReleases.ts'
import type { AppState } from './domain'
import type { MeetingInsights } from './piMeetingInsights.ts'
import type { SiteInput } from './piSummarySources.ts'

export interface InsightsGit { connected: boolean; isSample?: boolean; readDashboard?: (id: string) => Promise<{ text: string | null }>; readToolValidations?: () => Promise<{ text: string | null }>; readKpiTracker?: () => Promise<{ text: string | null }> }
export interface InsightsInput {
  // PIS-13: months — every month the PI's dates touch; the release sources count each on the period's days only.
  pi: string; piText: string; today: string; period?: { start: string; end: string }; months: string[]
  summaryRows: { person: string; features: number; reviewed: number; pending: number; notRead: number; percent: number | null; moves: number; lastReview: string; closed?: number | null }[]
  releases?: { state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings' | 'windchillSources'>>; profiles: AzureConnectionProfileSummary[]; windchill?: WindchillInput }
  // PIS-17: every other source of the Summary dashboard (PIS-14), as the app has loaded it for the builder.
  site?: SiteInput
}
export type InsightsRead = (input: InsightsInput) => Promise<{ insights?: MeetingInsights; note?: string }>
export const insightsNotRead = 'The Insights of PI Review → Summary could not be read, so the meeting has no Insight slides.'
export const insightsFileId = 'builtin-pireviewsummary'

export function insightsReader(git: InsightsGit | undefined, isSample: boolean, sees: ((area: Area) => boolean) | undefined): InsightsRead {
  return async (input) => {
    if (isSample || git?.isSample || !git?.connected || !git.readDashboard) return {}
    try {
      const { parseDashboard, piReviewSourcePattern } = await import('./dashboardPages.ts')
      const read = await git.readDashboard(insightsFileId)
      if (read.text == null) return {}
      const blocks = parseDashboard(read.text, insightsFileId, piReviewSourcePattern).dashboard.blocks.filter((block) => block.slide)
      if (!blocks.length) return {}
      const can = sees ?? (() => false)
      const used = new Set(blocks.map((block) => block.source))
      // The Tool Validations master list is read only for an Insight that uses it and only for a builder who may see it.
      let tools: { file: import('./toolValidations.ts').ToolValidationsFile; connected: boolean; loaded: boolean } | undefined
      if ((used.has('tools:master') || used.has('tools:expiry')) && can('release') && git.readToolValidations) {
        try { const { parseToolValidations } = await import('./toolValidations.ts'); tools = { file: parseToolValidations((await git.readToolValidations()).text).file, connected: true, loaded: true } } catch { tools = undefined }
      }
      const [{ piReviewDatasets, piReviewSummaryDataset }, { buildInsights }, { defaultStreamReleases }] = await Promise.all([import('./builtinInsights.ts'), import('./piMeetingInsightsBuild.ts'), import('./releaseOverview.ts')])
      const state = input.releases?.state
      const loaded = Boolean(state && (state.releaseSource || state.azureSources?.length || (input.releases?.windchill?.sources.length ?? 0) > 0))
      const releases = input.releases && state ? { loaded, input: { state, profiles: input.releases.profiles, streamsOf: (month: string, range?: { from: string; to: string }) => defaultStreamReleases(state, input.releases!.profiles, month, undefined, range), ...(input.releases.windchill ? { windchill: input.releases.windchill } : {}), excluded: [], ...(input.period ? { days: { from: input.period.start, to: input.period.end } } : {}) } } : undefined
      const six = piReviewDatasets({ sees: can, today: input.today, months: input.months, summary: piReviewSummaryDataset(input.summaryRows, input.piText), ...(tools ? { tools } : {}), ...(releases ? { releases } : {}) }, (key) => used.has(key))
      // PIS-17: a block over another source of the site — the registry's rows over the PI's months with the builder's rights
      // (fail closed); the KPI tracker is read for it when the builder may see it and it is not loaded in this visit.
      const { isSummaryExtra, summaryEntries, summarySourceOf } = await import('./piSummarySources.ts')
      let site = input.site
      if (site && used.has('kpi:tracker') && site.kpi === undefined && can('insights') && git.readKpiTracker) {
        try { const { parseTracker } = await import('./kpiTracker.ts'); const text = (await git.readKpiTracker()).text; site = { ...site, kpi: text == null ? null : parseTracker(text) } } catch { /* the slide says the source was not read */ }
      }
      const entries = site && [...used].some(isSummaryExtra) ? summaryEntries(site, input.months, input.today, (key) => used.has(key), input.period ? { from: input.period.start, to: input.period.end } : undefined) : []
      const datasets = [...used].map((key) => summarySourceOf(six, entries, key, can))
      return { insights: buildInsights({ blocks, datasets, pi: input.piText, ...(input.period ? { period: input.period } : {}) }) }
    } catch { return { note: insightsNotRead } }
  }
}

// PIS-04: how many Insight slides the panel's ticked Insights give — for "Insights: n slides" in the confirmation before the
// build (PIR-234); null when the file cannot be read (sample data, no Git storage, a failed read): the line is left out.
export async function countInsightSlides(git: InsightsGit | undefined, isSample: boolean): Promise<number | null> {
  if (isSample || git?.isSample || !git?.connected || !git.readDashboard) return null
  try {
    const [{ parseDashboard, piReviewSourcePattern }, { insightSlideCount, maxInsightSlides }] = await Promise.all([import('./dashboardPages.ts'), import('./piMeetingInsights.ts')])
    const read = await git.readDashboard(insightsFileId)
    if (read.text == null) return 0
    const ticked = parseDashboard(read.text, insightsFileId, piReviewSourcePattern).dashboard.blocks.filter((block) => block.slide).map((block) => ({ topic: block.slideTopic ?? '', page: block.slidePage ?? 1 }))
    return Math.min(maxInsightSlides, insightSlideCount(ticked))
  } catch { return null }
}
