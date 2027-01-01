import type { PageCommand } from './pageCommands.ts'
import type { Action } from './access.ts'
import { pages, type Page } from './pages/registry.ts'
import { bulkStreams, settingsFor, settingsPageOf, type SettingId } from './pageSettings.ts'
import { normalize } from './askHelp.ts'

// Only labels, capability checks and existing UI launchers enter the drawer. Never cache a viewer or a callback.
type Button = { label: string; run: () => void }
type MenuItem = { key: string; label: string; onClick: () => void }
export interface AskSources {
  allowed: (page: Page) => boolean
  can: (action: Action) => boolean
  open: (page: Page, command?: PageCommand) => void
  viewingAs: boolean
  writableBacklog: boolean
  edit: (id: SettingId, stream?: string) => void
  profile: MenuItem[]
  records: MenuItem[]
  addPage?: () => void
  custom: {
    id: string; label: string; kind: 'dashboard' | 'query' | 'table'
    rows: boolean; setup: boolean; editAll: boolean; anyRow: boolean; build: boolean
    open: () => void; add: () => void
  }[]
  views: { id: string; label: string; stream?: string; open: () => void }[]
}
export interface ActionGroup { key: string; label: string; buttons: Button[]; tasks: string[]; settings: Button[] }

// Commands needing a row, a period or confirmation are described on their destination.
// Every new Page must declare its tasks here, including pages served entirely by shared controls.
type Task = [label: string, ...requires: Action[]]
export const pageCommands: Record<PageCommand, { page: Page; label: string; needs: Action[] }> = {
  activity: { page: 'activities', label: 'Add a new activity', needs: ['azure.write'] },
  dashboardBlock: { page: 'mydash', label: 'Add block', needs: [] },
  monthlyPack: { page: 'pulse', label: 'Monthly pack', needs: [] },
}
const publish: Task = ['Publish report', 'pages.publish']
const exportTable: Task = ['Export table', 'data.export']
const recordTasks = (page: 'risks' | 'improvements' | 'initiatives'): Task[] => [
  ['Manage team records', `${page}.manage`], ['Edit insights', `${page}.insights`], exportTable,
]
export const pageTasks: Record<Page, Task[]> = {
  home: [], admin: [], docs: [['Search documents']], roles: [['Read what my role does']],
  mydash: [['Set the default layout', 'layout.defaults']],
  teamcapacity: [['Compare planned and actual hours'], ['Review workload'], publish, exportTable],
  pulse: [['Compare periods'], ['Edit monthly pack text', 'pack.text'], ['Open a monthly snapshot'], ['Save the monthly snapshot', 'pulse.snapshot'], ['Choose the pages in the snapshot', 'pulse.snapshot'], exportTable],
  pireview: [['Review features'], ['Conduct PI Review meeting', 'pireview.conduct'], ['Post team reviews', 'pireview.post', 'work.comment'], ['Set up PI Review', 'pireview.setup']],
  people: [['Edit people', 'people.edit'], exportTable],
  mypireview: [['Write a review', 'work.comment']],
  risks: recordTasks('risks'), improvements: recordTasks('improvements'), initiatives: recordTasks('initiatives'),
  activities: [['Enter hours', 'work.hours'], ['Close activity', 'work.state'], ['Add my leave days in the Leave Calendar', 'work.hours', 'work.edit']],
  actuals: [['Complete last month’s actuals', 'work.hours'], ['Mark actuals as done']],
  mywork: [['Edit work items', 'work.edit'], ['Change work item state', 'work.state'], ['Add a comment', 'work.comment']],
  bulk: [['Move to another sprint', 'work.move'], ['Change work item state', 'work.state']],
  board: [['Create work items', 'azure.write'], ['Assign new work to others', 'azure.write', 'azure.createForOthers'],
    ['Edit work items', 'work.edit'], ['Add a comment', 'work.comment'], exportTable],
  windchill: [['Import Windchill export', 'windchill.import']], brite: [publish],
  health: [['Review backlog health'], publish, exportTable],
  ondemand: [],
}

export function actionGroups(source: AskSources): ActionGroup[] {
  const groups: ActionGroup[] = []
  const { can, allowed } = source
  const records: Record<string, Page> = { risk: 'risks', improvement: 'improvements', initiative: 'initiatives' }
  for (const { id, label, hidden } of pages) {
    if (hidden || !allowed(id) || id === 'admin') continue
    const buttons: Button[] = []
    if (id !== 'ondemand') buttons.push({ label: 'Go to ' + label + ' →', run: () => source.open(id) })
    for (const [key, command] of Object.entries(pageCommands)) {
      if (command.page !== id || !command.needs.every(can) || (key === 'dashboardBlock' && source.viewingAs)) continue
      buttons.push({ label: command.label, run: () => source.open(id, key as PageCommand) })
    }
    if (id === 'ondemand' && source.addPage) buttons.push({ label: 'Add page', run: source.addPage })
    for (const entry of source.records) if (records[entry.key] === id) buttons.push({ label: entry.label, run: entry.onClick })
    const page = settingsPageOf(id)
    const settings = page ? settingsFor(page, can).map(setting => ({ label: 'Edit ' + setting.label, run: () => source.edit(setting.id) })) : []
    const tasks = pageTasks[id].filter(([, ...needs]) => needs.every(can) &&
      (id !== 'board' || source.writableBacklog || needs.includes('data.export'))).map(([name]) => name)
    if (buttons.length) groups.push({ key: id, label, buttons, tasks, settings })
  }
  for (const view of source.views) {
    const tasks: string[] = []
    if (can('data.export')) tasks.push('Export table')
    if (view.stream && can('pages.publish')) tasks.push('Publish report')
    if (view.stream && bulkStreams.includes(view.stream) && can('work.bulk')) tasks.push('Bulk create features')
    const settings = settingsFor('release', can, view.stream).map(item => ({
      label: 'Edit ' + item.label, run: () => source.edit(item.id, view.stream),
    }))
    groups.push({ key: 'view:' + view.id, label: view.label, buttons: [{ label: 'Go to ' + view.label + ' →', run: view.open }], tasks, settings })
  }
  if (allowed('ondemand')) for (const item of source.custom) {
    const buttons = [{ label: 'Go to ' + item.label + ' →', run: item.open }]
    const tasks: string[] = []
    if (item.kind === 'dashboard') {
      if (item.build) tasks.push('Edit dashboard')
    } else {
      if (item.setup) tasks.push(item.kind === 'query' ? 'Configure query' : 'Edit columns')
      if (item.kind === 'table' && item.rows) {
        buttons.push({ label: 'Add row', run: item.add })
        tasks.push(item.anyRow ? 'Edit selected rows' : 'Edit selected rows (your own)')
        if (item.editAll) tasks.push('Upload Excel', 'Replace rows')
      }
      if (can('data.export')) tasks.push('Export table')
    }
    groups.push({ key: 'ondemand:' + item.id, label: item.label, buttons, tasks, settings: [] })
  }
  const profile = source.profile.filter(entry => !Object.hasOwn(records, entry.key))
  if (profile.length) groups.push({ key: 'profile', label: 'Profile', buttons: profile.map(entry => ({ label: entry.label, run: entry.onClick })), tasks: [], settings: [] })
  return groups
}

export function matchActions(groups: ActionGroup[], question: string): ActionGroup[] | undefined {
  const q = normalize(question)
  if (/^(?:all |my |show |available |app )*actions$/.test(q)) return groups
  const name = q.replace(/^(?:show |list )?(?:actions (?:for|on) |what can i do (?:in|on) |open |go to )/, '').replace(/ actions$/, '')
  if (!name) return
  const exact = groups.filter(group => normalize(group.label) === name)
  if (exact.length) return exact
  const simplify = (label: string) => label.replace(/^add (?:a |an )?(?:new )?/, 'add ')
  const verb = name.replace(/^(?:add|create|record|new|log) (?:a |an )?/, 'record ')
  const matches = groups.filter(group => {
    const page = normalize(group.label)
    return [...group.buttons, ...group.tasks.map(label => ({ label }))].some(({ label }) => {
      const action = normalize(label)
      return name === action || simplify(name) === simplify(action) || verb === action || name === action + ' on ' + page || name === action + ' to ' + page ||
        name === action + ' in ' + page || (action === 'add row' && name === 'add a row to ' + page)
    })
  })
  return matches.length ? matches : undefined
}
