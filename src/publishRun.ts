import { useSyncExternalStore } from 'react'
import { isRunning, recordJob, runInBackground } from './backgroundJobs'
import { periodOf } from './dashboard'
import { viewerKey, type Dashboard, type Dataset } from './dashboardPages'
import { emptyChoice, insightsLocalKey, insightsViewerKey, readChoice, type ViewerChoice } from './insightFilters'
import { hasTable, type OnDemandPage } from './onDemand'
import { exportStamp } from './printExport'
import { cutDashboard, cutSummary, cutTablePage, hoursChoicesOf, readCut, sampleRefusal, type PublishCut, type PublishedFile } from './publishData'
export { rememberHoursChoices, rememberedHoursChoices } from './publishData'
import { isDue, parseSchedules, scheduleKey, type PublishSchedule } from './publishSchedule'
import { downloadHtml, targetKind, writeTarget } from './publishTarget'
import { buildStandaloneHtml } from './standaloneHtml'
import { reportSummary } from './publishReport'
import type { OnDemandStore } from './useOnDemand'
import type { PersonalViewsStore } from './usePersonalViews'

// OND-90…OND-99 Publishing a page as an interactive HTML file — now (from the page ⋯) or on its schedule (while the app
// is open, this hook in the app shell): a table page (Table, Table + Insights) or an On-Demand Dashboard, with only the
// rows that pass the publisher's filters (Publish now: the filters on screen; a schedule: the filters saved with it,
// OND-96), the publisher's name and the viewer built with the app (OND-98).

export { sampleRefusal }
// OND-55: the publisher's Insights filter row choice for a table page — their personal views, else this browser.
export function viewerChoice(pageId: string, views?: PersonalViewsStore): ViewerChoice {
  const stored = views?.filter(insightsViewerKey(pageId), (value) => value)
  if (stored && typeof stored === 'object') return readChoice(stored)
  try { return readChoice(JSON.parse(localStorage.getItem(insightsLocalKey(pageId)) ?? 'null')) } catch { return emptyChoice() }
}
// DSH-07: the publisher's period and filter values on a dashboard — their personal views, else this browser (the key
// of CustomDashboardPage).
const dashboardLocalKey = (pageId: string) => `demand-planning-dashboard-page-view-v1:${pageId}`
export function dashboardChoice(pageId: string, views?: PersonalViewsStore): PublishCut {
  let stored: unknown = views?.filter(viewerKey(pageId), (value) => value)
  if (!stored || typeof stored !== 'object') { try { stored = JSON.parse(localStorage.getItem(dashboardLocalKey(pageId)) ?? 'null') } catch { stored = null } }
  const saved = (stored && typeof stored === 'object' ? stored : {}) as { period?: unknown; choices?: unknown }
  return readCut({ kind: 'dashboard', period: periodOf(saved.period, { years: [], quarters: [], months: [] }), choices: saved.choices }) ?? { kind: 'dashboard', period: { years: [], quarters: [], months: [] }, choices: {} }
}
// The cut a publish uses when none is given (a schedule saved before v10.4): the publisher's filters remembered for the page.
export const rememberedCut = (pageId: string, kind: string, views?: PersonalViewsStore): PublishCut => kind === 'dashboard' ? dashboardChoice(pageId, views) : { kind: 'table', choice: viewerChoice(pageId, views) }

// What a publish needs to cut its data at the moment it runs (throws with the reason when it cannot, e.g. Sample).
export type Prepare = (now: Date, scheduled: boolean) => PublishedFile
export function prepareTable(page: OnDemandPage, kind: string, cut: PublishCut, publishedBy: string): Prepare {
  return (now, scheduled) => cutTablePage(page, { kind, choice: cut.kind === 'table' ? cut.choice : emptyChoice(), publishedBy, now, at: exportStamp(now), scheduled })
}
// hours (OND-143): the Time Writing hours over the cut's months as the publisher may see them (DSH-16).
export type HoursOf = (months: string[]) => Dataset
export function prepareDashboard(page: Pick<OnDemandPage, 'name' | 'description'>, dashboard: Dashboard, pageOf: (id: string) => OnDemandPage | null, cut: PublishCut, publishedBy: string, hours?: HoursOf): Prepare {
  const { period, choices } = cut.kind === 'dashboard' ? cut : { period: { years: [], quarters: [], months: [] }, choices: {} }
  // OND-144: the hours choices of the cut (Publish now: the pop-up's; a schedule: those saved with it, else the safe ones).
  const hoursChoices = hoursChoicesOf(cut)
  return (now, scheduled) => cutDashboard({ name: page.name, description: page.description, dashboard, pageOf, period, choices, publishedBy, now, at: exportStamp(now), scheduled, hours, hoursChoices })
}

// The file's text: the data and the viewer (loaded with the first publish; it is not part of the app shell).
export async function buildPageHtml(data: PublishedFile) {
  const { viewerJs, viewerCss } = await import('virtual:standalone-viewer')
  return buildStandaloneHtml(data, { js: viewerJs, css: viewerCss })
}

// ---- the schedules of this computer (localStorage), shared by the pages and the scheduler ----
const listeners = new Set<() => void>()
// Read again whenever the stored text changed, so another tab's change (a schedule removed, a run counted) is seen before
// every check and never written back over. unsaved: storage refused the last write, so this visit's copy counts.
let snapshot: Record<string, PublishSchedule> = {}, storedText: string | null | undefined, unsaved = false
export function readSchedules(): Record<string, PublishSchedule> {
  if (unsaved) return snapshot
  try {
    const text = localStorage.getItem(scheduleKey)
    if (text !== storedText) { storedText = text; snapshot = parseSchedules(text) }
  } catch { /* storage cannot be read: what this visit knows */ }
  return snapshot
}
export function writeSchedule(pageId: string, change: (current: PublishSchedule | undefined) => PublishSchedule | undefined) {
  const next = { ...readSchedules() }
  const value = change(next[pageId])
  if (value) next[pageId] = value; else delete next[pageId]
  snapshot = next
  const text = JSON.stringify(next)
  try { localStorage.setItem(scheduleKey, text); storedText = text; unsaved = false } catch { unsaved = true /* this visit only */ }
  for (const listener of listeners) listener()
}
const otherTab = (event: StorageEvent) => { if (event.key === scheduleKey || event.key === null) for (const listener of listeners) listener() }
const subscribe = (listener: () => void) => {
  if (!listeners.size) window.addEventListener('storage', otherTab)
  listeners.add(listener)
  return () => { listeners.delete(listener); if (!listeners.size) window.removeEventListener('storage', otherTab) }
}
export const useSchedules = () => useSyncExternalStore(subscribe, readSchedules, readSchedules)

// OND-76, OND-94: one publish of a page as a Background job; interactive — from the person's click (the browser may ask
// for its write permission once per session; without the File System Access API the file is downloaded instead).
export function runPublish({ pageId, name, prepare, interactive, scheduled = false, onDone }: { pageId: string; name: string; prepare: Prepare; interactive: boolean; scheduled?: boolean; onDone?: (ok: boolean, text: string) => void }) {
  return runInBackground(`publish:${pageId}`, `${scheduled ? 'Scheduled publish' : 'Publish HTML'} · ${name}`, async (progress) => {
    const finish = (ok: boolean, text: string) => { if (scheduled) writeSchedule(pageId, (current) => current && { ...current, lastOk: ok, lastText: text }); onDone?.(ok, text) }
    try {
      progress('Cutting the data and building the file…')
      const data = prepare(new Date(), scheduled)
      const html = await buildPageHtml(data)
      // PUB-12: a report page's result names its tables, rows and tiles.
      const rows = data.kind === 'page' ? reportSummary(data) : `${data.meta.rows} row${data.meta.rows === 1 ? '' : 's'}`, cut = cutSummary(data)
      if (targetKind() === 'download') {
        if (scheduled) throw new Error('This browser cannot write to a chosen file, so a scheduled publish cannot run here. Use the desktop app, or Chrome or Edge.')
        const file = downloadHtml(html, name)
        const text = `This browser cannot write to a chosen file (or it is blocked): downloaded ${file} (${rows}; ${cut}) instead — move it where it belongs.`
        finish(true, text); return { text }
      }
      progress('Writing the file…')
      const done = await writeTarget(pageId, html, { interactive })
      const size = `${Math.max(1, Math.round(done.bytes / 1024))} KB`
      const text = data.kind === 'page' ? `Published ${name} (${rows}) to ${done.where} (${size}).` : `Published ${rows} of ${name} (${cut}) to ${done.where} (${size}).`
      finish(true, text); return { text }
    } catch (failure) {
      const text = failure instanceof Error ? failure.message : String(failure)
      finish(false, text)
      throw failure
    }
  })
}

// PUB-13, PUB-19: a report page's schedule (id from reportTargetId) is run by the page itself while it is drawn
// (useReportSchedule), never by this scheduler.
export const runningReason = (name: string) => `${name} is being published already. Try again when it is done (see Background jobs).`
export const otherRepoReason = 'This schedule was saved for another data repository: open Publish interactive HTML… on the page and save it again.'
export const isReportSchedule = (id: string) => id.startsWith('report--')
// OND-78, OND-79, OND-96: the scheduler — at the start and every minute while the app is open, each due page of this
// computer is published with the filters saved with its schedule (a run missed while the app was closed runs now,
// once). allowed(id): the person may still publish it; dashboardOf(id): the dashboard as in Git (else as last read here).
export interface SchedulerInput { store: OnDemandStore; views?: PersonalViewsStore; publishedBy: string; kindOf: (id: string) => string; allowed: (id: string) => string; dashboardOf: (id: string) => Promise<Dashboard | null>; hours?: HoursOf; ready: boolean; repo?: string }
// One check of the schedules: each due page is published (usePublishScheduler.ts calls it at the start and every minute).
export function publishDue({ store: current, views: personal, publishedBy: name, kindOf: kind, allowed: reason, dashboardOf: readDashboard, hours: hoursOf, repo }: SchedulerInput) {
  // The pages could not be read from Git: the run waits, uncounted, rather than publish this browser's older copy.
  if (current.errors.length) return
  const now = new Date()
  for (const [id, schedule] of Object.entries(readSchedules())) {
    // A publish of this page is running: the scheduled one comes after it.
    if (isReportSchedule(id) || !isDue(schedule, now) || isRunning(`publish:${id}`)) continue
    // The page as it is in Git, without this browser's unsaved changes.
    const page = current.isSample(id) ? current.full(id) : current.stored(id), type = kind(id)
    writeSchedule(id, (entry) => entry && { ...entry, lastRun: now.toISOString() })
    const why = schedule.repo && repo && schedule.repo !== repo ? otherRepoReason : !page ? 'The page is no longer there.' : !hasTable(type) && type !== 'dashboard' ? 'The page is no longer a table page or a dashboard.' : page.sample && type !== 'dashboard' ? sampleRefusal(page.name) : reason(id)
    const fail = (text: string) => { writeSchedule(id, (entry) => entry && { ...entry, lastOk: false, lastText: text }); recordJob(`publish:${id}`, `Scheduled publish · ${page?.name ?? id}`, { text, failed: true }) }
    if (why || !page) { fail(why); continue }
    const cut = schedule.cut ?? rememberedCut(id, type, personal)
    if (type !== 'dashboard') { runPublish({ pageId: id, name: page.name, prepare: prepareTable(page, type, cut, name), interactive: false, scheduled: true }); continue }
    void readDashboard(id).then((dashboard) => {
      if (!dashboard) { fail('The dashboard could not be read from Git.'); return }
      runPublish({ pageId: id, name: page.name, prepare: prepareDashboard(page, dashboard, (source) => current.stored(source), cut, name, hoursOf), interactive: false, scheduled: true })
    }, (failure: unknown) => fail(failure instanceof Error ? failure.message : String(failure)))
  }
}
