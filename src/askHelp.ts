import { pageTabList } from './pageTabList.ts'
import { pages, pageMeta, type Page } from './pages/registry.ts'
import { adminSections, piSetupTab, settingsAreas, type AdminCommand } from './settingsTabs.ts'
import { canChangeSetting, settingsCatalogue, type SettingId } from './pageSettings.ts'
import type { Action } from './access.ts'
import type { AskTarget } from './askTheApp.ts'

// Only non-sensitive flags cross the boundary. Never pass records, credentials or the whole store.
export interface HelpContext {
  page: Page
  viewingAs?: boolean
  readOnly?: boolean
  sample?: boolean
  hasItems?: boolean
  gitReadOnly?: boolean
  gitConnected?: boolean
  scopeHidden?: boolean
}
export interface Guidance {
  kind: 'guidance'
  source: string
  text: string
  targets: AskTarget[]
  choices: string[]
  lookup?: boolean
  adminMenu?: boolean
  // HLP-18: the question as it was read when a word was misspelled.
  corrected?: string
}
export const normalize = (text: string) => text.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const pageTarget = (page: Page): AskTarget => ({ kind: 'page', page, label: pageMeta(page).label })
const recommend = (source: string, text: string, ids: Page[] = [], choices: string[] = []): Guidance => ({
  kind: 'guidance', source, text, targets: ids.map(pageTarget), choices,
})

// Rebuilt from the registered destinations of this build, including newly added settings.
export function destinations(): AskTarget[] {
  const all = pages.filter(entry => !entry.hidden).map(entry => pageTarget(entry.id))
  // NAV-105: the tabs of the built-in pages, by name.
  for (const entry of pageTabList) if (!entry.needs) all.push({ kind: 'page', page: entry.page, tab: entry.tab, label: pageMeta(entry.page).label + ' → ' + entry.label })
  for (const tab of settingsAreas) {
    all.push({ kind: 'settings', tab: tab.key, label: tab.place })
    for (const section of adminSections[tab.key]) {
      all.push({ kind: 'settings', tab: tab.key, section: section.key, label: tab.place + ' → ' + section.label })
      for (const child of section.children ?? []) {
        all.push({ kind: 'settings', tab: tab.key, section: child.key, label: tab.place + ' → ' + section.label + ' → ' + child.label })
      }
    }
  }
  return all
}

type AdminTarget = Extract<AskTarget, { kind: 'settings' }>
export type AdminAction = { label: string; kind: 'open' | NonNullable<AdminCommand['launch']> } | { label: string; kind: 'editor'; id: SettingId }

// The index stores destinations only. Recompute controls from the current viewer for every render and click.
export function adminActions(target: AdminTarget, can: (action: Action) => boolean): AdminAction[] {
  const parent = adminSections[target.tab].find(s => s.key === target.section || s.children?.some(child => child.key === target.section))
  const section = parent?.key === target.section ? parent : parent?.children?.find(child => child.key === target.section)
  if (target.section && (!section || (parent?.needs && !parent.needs.some(can)) || (section.needs && !section.needs.some(can)))) return []
  const label = section?.viewLabel ?? section?.label ?? target.label
  const result: AdminAction[] = [{ kind: 'open', label }]
  if (!section) return result
  if (Array.isArray(section.actions)) {
    for (const command of section.actions) {
      if (!command.needs.some(can)) continue
      if (command.launch) result.push({ kind: command.launch, label: command.label })
      else result[0] = { kind: 'open', label: command.label }
    }
  }
  for (const setting of Object.values(settingsCatalogue)) {
    if (setting.tab !== target.tab || (setting.sub ?? setting.section) !== section.key || !canChangeSetting(setting.id, can)) continue
    result.push({ kind: 'editor', id: setting.id, label: 'Edit ' + setting.label })
  }
  return result
}

function requestedSettings(request: string, targets: AskTarget[]) {
  const name = request.replace(/^(?:show|list|view|open|create|add|send|publish|edit|change|manage|configure|update)(?: me)? /, '')
    .replace(/^(?:(?:all|the|a|new|existing|current) )+/, '')
  const stem = (label: string) => normalize(label).replace(/s$/, '')
  return targets.filter((target): target is AdminTarget => {
    if (target.kind !== 'settings' || !target.section) return false
    return adminActions(target, () => true).some(action => {
      const label = normalize(action.label)
      return label === request || stem(label.replace(/^(edit|manage|list|add|new) /, '')) === stem(name)
    }) || stem(target.label.split(' → ').at(-1)!) === stem(name)
  })
}

export const destructive = /\b(delete|remove|reset|erase|wipe|discard|clear)\b/
const capacityChoices = ['My capacity', 'Team Capacity', 'Capacity settings']
const timeEntry = /\b(time sheets?|timesheets?|log (my |the )?(hours|time)|enter (my |the )?(hours|time)|record (my |the )?(hours|time)|book (my )?(hours|time)|fill (in )?(my )?hours)\b/
const hours = /\b(hours?|time writing|timesheets?|time sheets?)\b/
const cannotSave = /\b(disabled|greyed out|grayed out|locked|read only|cannot|cant|unable|not able|wont|blocked|permission denied)\b/
const corrections = ['capacity', 'timesheet', 'dashboard', 'broadcast', 'backlog', 'settings', 'export', 'documentation', 'writing', 'improvements', 'risks']

// One insertion, deletion, replacement or adjacent swap. Only suggest unique corrections.
export function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length !== b.length) return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
}

export function guidance(question: string, context: HelpContext, targets: AskTarget[], known: (word: string) => boolean): Guidance | undefined {
  const q = normalize(question), short = q.split(' ').length <= 9
  const here = pageMeta(context.page).label
  const local = 'Current page · ' + here
  if (/\b(password|passwords|passcode)\b/.test(q)) return recommend('Account help', 'Ask the app cannot reset a password. Use your account provider’s recovery instructions. Never enter a password or token here.')
  if (destructive.test(q)) return undefined
  const request = q.replace(/^(please |can you |i want to )/, '')
  if (/^(?:(?:list|show|open|view|what are)(?: me)? (?:all |my |the )?)?(?:admin|admin settings|administration settings|settings)(?: i can access)?$/.test(request)) {
    return { ...recommend('Admin settings', 'Choose a section.'), adminMenu: true, targets: targets.filter(t => t.kind === 'settings') }
  }
  const area = settingsAreas.find(page => normalize(page.label) === request.replace(/^(?:show|list|open|view) (?:me )?/, '').replace(/ settings$/, ''))
  if (area && area.key !== 'home' && !targets.some(t => t.kind === 'page' && normalize(t.label) === request)) {
    return { ...recommend(area.label, 'Choose a section.'), adminMenu: true, targets: targets.filter(t => t.kind === 'settings' && t.tab === area.key) }
  }
  const requested = requestedSettings(request.replace(/broadcast list$/, 'broadcasts'), targets)
  if (requested.length && (/^(?:list|view|open|create|add|send|publish|edit|change|manage|configure|update|show) /.test(request) ||
    !targets.some(t => t.kind === 'page' && normalize(t.label) === request) && request !== 'capacity')) {
    return { ...recommend('Admin settings', requested.length === 1 ? requested[0].label : 'Choose a section.'), targets: requested }
  }
  if (/^(help( me)?( with)? (here|this page)|what (can i do here|is this page)|current page)$/.test(q)) {
    return recommend(local, pageMeta(context.page).detail, [], ['Why is Save disabled?', 'Why is my data missing?'])
  }
  // A locked row is about another person's edit (row locks): the documents say it.
  if (cannotSave.test(q) && !/\brow\b/.test(q) && /\b(save|saving|button|edit|change|update|write|hours?|read only|locked)\b/.test(q)) {
    const time = hours.test(q) || context.page === 'activities'
    const destination: Page[] = time ? ['activities'] : []
    if (context.viewingAs) return recommend(local, 'View as is read-only. Exit View as to work with your own permissions.', destination)
    if (context.readOnly) return recommend(local, 'Access roles are not loaded. Check Git storage and ask the team owner to confirm your access.', destination)
    if (context.sample) return recommend(local, 'Sample data is active. Changes cannot be saved to Git or Azure DevOps from the sample.', destination)
    if (time) return recommend('Time Writing · Checks', 'Check the selected month and the last update day. Look for a lock or a save still running. Read the reason beside Save before retrying.', destination)
    if (q.includes('git') || context.page === 'ondemand') {
      if (context.gitConnected === false) return recommend(local, 'Git storage is disconnected. Check your team connection before saving.')
      if (context.gitReadOnly) return recommend(local, 'Your Git connection is read-only. Ask the repository owner to check write access.')
    }
    return recommend(local, 'Check the reason beside the disabled control and any required fields. Which save are you trying to use?', [], ['Why is Time Writing locked?', 'Why is Save to Git disabled?'].filter(choice => normalize(choice) !== q))
  }
  if (/\b(missing data|data missing|no data|data not showing|empty page|data is missing|no results)\b/.test(q)) {
    const reason = context.scopeHidden ? 'Cached work is hidden because the team or backlog changed. Check the selected source.'
      : context.sample ? 'You are viewing sample data. Team data is not displayed in this mode.'
      : context.hasItems === false ? 'No work items are loaded for this backlog. Check setup and the selected source.'
      : 'Check the period and active filters, then review the last refresh in Background jobs.'
    return recommend(local, reason, [], ['Where do I find Backlog Health?', 'How do I change my PAT?'])
  }
  if (/\b(how many|how much|total)\b/.test(q) && hours.test(q)) return recommend('Time Writing', 'This help search does not calculate totals. Check the selected month in Time Writing. Monthly totals cannot establish a weekly figure.', ['activities'])
  if (/\b(overloaded|overbooked|over capacity)\b/.test(q)) return recommend('Team Capacity → Workload', 'Select the period in Team Capacity → Workload and check planned utilization by person. This search does not read individual workloads.', ['teamcapacity'])
  if (/\b(open risks|risk list)\b/.test(q)) return recommend('Risks', 'Open Risks and check the status filter for open items.', ['risks'])
  if (/\bnpra\b/.test(q) && /\b(mean|meaning|define|what|stand)\b/.test(q)) return recommend('README · NPRA', 'NPRA means non-project related activities. Your team’s bucket rules determine which hours count.', ['teamcapacity'])
  if (/\b(pto|time off|vacation|sick leave)\b/.test(q) && !/\b(capacity|calculation|rules)\b/.test(q)) return recommend('User guide · Leave and holidays', 'In Time Writing, select the month and open Leave and holidays. Use the relevant absence activity for your hours.', ['activities'])
  if (/\b(pat|personal access token)\b/.test(q) && !/\b(git|github)\b/.test(q)) return recommend('User guide · Connect Azure DevOps', 'Open your profile → My settings → Connections. Select the server and use Save PAT there. Never paste a token into help.')
  if (/\bexport\b/.test(q) && /\b(excel|xlsx|csv)\b/.test(q)) return recommend('Table controls', 'Use Export in the table toolbar and choose Excel or CSV. Check the active filters first. Some tables do not offer export.')
  // A long question says more than "log my hours": it is searched (HLP-18).
  if (short && !/\bhow many\b/.test(q) && timeEntry.test(q)) return recommend('My work · Time Writing', 'Select the month and person in Time Writing. Enter planned or actual hours on the activity. Use Add a new activity if it is missing.', ['activities'])
  if (/\bmy (available )?capacity\b/.test(q)) return recommend('My work · My dashboard', 'Open My dashboard to compare your hours and available capacity for the selected month.', ['mydash'])
  if (q === 'capacity settings') return {
    ...recommend('Admin · Capacity & time', 'Capacity & time contains the calculation rules and working hours.'),
    targets: targets.filter(t => t.kind === 'settings' && t.tab === 'capacity' && !t.section),
  }
  if (/^(capacity|what is capacity|show capacity|where is capacity)$/.test(q)) return recommend('Capacity', 'Which capacity do you mean?', [], capacityChoices)
  const name = q.replace(/^(where (can i find|do i find|is)|go to|take me to|open|show me|find) (the )?/, '').replace(/ page$/, '')
  const exact = targets.filter(t => normalize(t.label) === name)
  const matches = exact.length ? exact : targets.filter(t => (t.kind === 'settings' ? t.section : t.tab) && normalize(t.label.split(' → ').at(-1)!) === name)
  if (matches.length) {
    const first = matches[0]
    const text = matches.length > 1 ? 'Which area do you want to open?' : first.kind === 'page' ? (first.tab ? 'Open ' + first.label + '.' : pageMeta(first.page).detail) : 'Open ' + (first.tab === piSetupTab ? '' : 'Admin → ') + first.label + '.'
    return { ...recommend(first.kind === 'page' ? pageMeta(first.page).group + ' · ' + first.label : 'Navigation', text), targets: matches, lookup: true }
  }
  for (const word of q.split(' ')) {
    if (word.length < 5 || known(word)) continue
    const matches = corrections.filter(term => near(word, term))
    if (matches.length === 1) return recommend('Spelling', 'Did you mean…', [], [q.split(' ').map(token => token === word ? matches[0] : token).join(' ')])
  }
}
