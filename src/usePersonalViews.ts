import { useEffect, useRef, useState } from 'react'
import { applyEdits, changedSince, savePersonalViews, type ViewEdit } from './personalViewSave'
import type { Role } from './access'
import { parseRoleHome, roleHomeKey, rolePins, ownCardsKey, parseOwnCards, type RoleHome } from './roleHome'
import { emptyViews, menuIsOwn, parseViews, withDefaultEntries, personalViewsPath, serializeViews, viewsDefaultsPath, withDefaults, type MenuLayout, type PersonalViews, type SectionLayout } from './personalViews'
import type { GitStorage } from './useGitStorage'
import { isPageFilter, remembersPages, saveVisitFilter, visitFilters } from './pageMemory'

// Each person's views (MYD-06…MYD-09): kept in this browser at once (so a change shows immediately and survives without
// Git), and in Git per person a moment after the last change, read back at start on any computer. The admin's
// defaults apply to every page a person has not changed.
const cacheKey = (email: string) => `demand-planning-views-v1:${email || 'local'}`
// The views as they were before the changes that are not in Git yet; there only while such changes wait.
const waitingKey = (email: string) => `${cacheKey(email)}:unsaved`
const waiting = (email: string) => { try { return localStorage.getItem(waitingKey(email)) } catch { return null } }
const read = (key: string) => { try { return parseViews(localStorage.getItem(key)) } catch { return emptyViews() } }
const write = (key: string, views: PersonalViews) => { try { localStorage.setItem(key, serializeViews(views)) } catch { /* Git keeps it */ } }

// roles: the person's access roles (their default pins, NAV-110); asRole: View as a role shows the role's defaults, not my menu.
// viewing: View as is on — a change shows until it ends and is kept nowhere.
export function usePersonalViews(git: GitStorage, myEmail: string, roles: readonly Role[] = [], asRole = false, viewing = false) {
  const email = personalViewsPath(myEmail) ? myEmail.trim().toLowerCase() : ''
  const [mine, setMine] = useState<PersonalViews>(() => read(cacheKey(email)))
  const [defaults, setDefaults] = useState<PersonalViews>(() => read(cacheKey('defaults')))
  const [note, setNote] = useState('')
  // UI-87: with "Remember my tabs and filters" off, a page's filters last for this visit, over the team's default.
  const [visit, setVisit] = useState<Record<string, unknown>>(() => visitFilters())
  const forVisit = (page: string) => isPageFilter(page) && !remembersPages()
  const sha = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef(mine)
  const { connected, readOnly, readPersonalViews, readViewsDefaults } = git
  // GIT-18: newer views saved elsewhere are read again quietly (reload), unless a change here is still waiting to be saved.
  const [reads, setReads] = useState(0)
  // The changes made here that are not in Git yet, and whose they are (GIT-77): another person's views start afresh, so
  // nothing of the person before (View as) is written into their file.
  const edits = useRef<ViewEdit[]>([])
  const person = useRef(email)
  useEffect(() => {
    const own = read(cacheKey(email))
    setMine(own); latest.current = own; sha.current = null; edits.current = []; person.current = email
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
  }, [email, viewing])
  useEffect(() => {
    if (!connected) return
    let active = true
    void (async () => {
      try {
        const shared = await readViewsDefaults()
        if (active && shared.text != null) { const parsed = parseViews(shared.text); setDefaults(parsed); write(cacheKey('defaults'), parsed) }
        if (!email) return
        const own = await readPersonalViews(email)
        if (!active) return
        sha.current = own.sha
        // Changes of the last visit that never reached Git are made again and saved.
        const before = viewing || edits.current.length ? null : waiting(email), kept = before ? changedSince(parseViews(before), read(cacheKey(email))) : null
        if (kept) { edits.current = [kept]; timer.current ??= setTimeout(() => { timer.current = null; void push.current() }, 1500) }
        if (own.text != null) { const parsed = applyEdits(parseViews(own.text), edits.current); setMine(parsed); latest.current = parsed; write(cacheKey(email), parsed) }
      } catch (failure) { if (active) setNote(`Your views were not read from Git: ${failure instanceof Error ? failure.message : String(failure)}`) }
    })()
    return () => { active = false }
  }, [connected, email, readPersonalViews, readViewsDefaults, reads, viewing])

  const pushToGit = async () => {
    const made = edits.current
    if (!connected || readOnly || !email || !made.length) return
    edits.current = []
    try {
      const saved = await savePersonalViews(latest.current, made, sha.current, { read: () => git.readPersonalViews(email), write: (text, version) => git.writePersonalViews(email, text, version, `My views (${email})`) })
      if (person.current !== email) return
      sha.current = saved.sha; setNote('')
      // What someone changed on another computer meanwhile, with the changes made here since this save started.
      const next = applyEdits(saved.views, edits.current)
      latest.current = next; setMine(next); write(cacheKey(email), next)
      if (!edits.current.length) try { localStorage.removeItem(waitingKey(email)) } catch { /* nothing kept */ }
    } catch (failure) {
      if (person.current !== email) return
      edits.current = [...made, ...edits.current]
      setNote(`Your views are kept in this browser; saving them to Git failed: ${failure instanceof Error ? failure.message : String(failure)}`)
    }
  }
  const push = useRef(pushToGit)
  useEffect(() => { push.current = pushToGit })
  const change = (edit: ViewEdit) => {
    const next = edit(latest.current)
    if (viewing) { latest.current = next; setMine(next); return }
    if (email && waiting(email) == null) try { localStorage.setItem(waitingKey(email), serializeViews(latest.current)) } catch { /* saved in a moment */ }
    latest.current = next; setMine(next); write(cacheKey(email), next)
    edits.current = [...edits.current, edit]
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { timer.current = null; void push.current() }, 1500)
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  // The defaults file is read fresh first, so the other defaults in it are kept (GIT-17 merges a save in between).
  // changes may be made from the fresh setup per role (NAV-109), so another role changed meanwhile is kept.
  const saveDefaults = async (asked: Record<string, unknown> | ((current: RoleHome) => Record<string, unknown>), message: string) => {
    const fresh = await readViewsDefaults()
    const current = fresh.text != null ? parseViews(fresh.text) : defaults
    const changes = typeof asked === 'function' ? asked(parseRoleHome(current.filters[roleHomeKey])) : asked
    const text = serializeViews(withDefaultEntries(current, changes))
    const saved = await git.writeViewsDefaults(text, message)
    const parsed = parseViews(saved.text)
    setDefaults(parsed); write(cacheKey('defaults'), parsed)
    return saved
  }
  const roleHome = parseRoleHome(defaults.filters[roleHomeKey])
  const views = withDefaults(asRole ? { ...mine, menu: { pinned: [], hidden: [] } } : mine, defaults, rolePins(roleHome, roles))
  return {
    views, note, inGit: Boolean(connected && !readOnly && email), who: email,
    reload: () => { if (!timer.current) setReads((count) => count + 1) },
    sections: (page: string): SectionLayout | undefined => views.sections[page],
    setSections: (page: string, layout: SectionLayout) => change((current) => ({ ...current, sections: { ...current.sections, [page]: layout } })),
    // MYD-23: the shared default of a page's sections only (My dashboard shows it in View as, never the viewed person's own layout).
    defaultSections: (page: string): SectionLayout | undefined => defaults.sections[page],
    resetSections: (page: string) => change((current) => { const sections = { ...current.sections }; delete sections[page]; return { ...current, sections } }),
    menu: views.menu,
    // NAV-109, NAV-110: the pages the person pinned themself, and what an Admin set per role.
    ownPins: !asRole && menuIsOwn(mine.menu) ? mine.menu.pinned : [],
    roleHome,
    // NAV-112: the person's own Home cards; an empty list brings back those of the role.
    ownCards: asRole ? [] : parseOwnCards(mine.filters[ownCardsKey]),
    setOwnCards: (cards: string[]) => change((current) => { const filters = { ...current.filters }; if (cards.length) filters[ownCardsKey] = cards; else delete filters[ownCardsKey]; return { ...current, filters } }),
    setMenu: (menu: MenuLayout) => change((current) => ({ ...current, menu })),
    filter: <T,>(page: string, check: (value: unknown) => T | undefined): T | undefined => check(forVisit(page) ? visit[page] ?? defaults.filters[page] : views.filters[page]),
    setFilter: (page: string, value: unknown) => forVisit(page) ? (saveVisitFilter(page, value), setVisit((current) => ({ ...current, [page]: value }))) : change((current) => ({ ...current, filters: { ...current.filters, [page]: value } })),
    // CHT-17, CHT-19: an entry of the person's own (not the default) and of the shared defaults apart, and an own
    // entry removed so the default applies again (a chart's "Reset to default").
    ownFilter: (page: string): unknown => mine.filters[page],
    sharedFilter: (page: string): unknown => defaults.filters[page],
    clearFilter: (page: string) => { if (page in latest.current.filters) change((current) => { const filters = { ...current.filters }; delete filters[page]; return { ...current, filters } }) },
    // BKL-47: one entry (e.g. the QMS-0025 column order) as everyone's default; the defaults file is read fresh first so
    // the other defaults in it are kept.
    saveEntryAsDefault: (page: string, value: unknown) => saveDefaults({ [page]: value }, `Default ${page} from ${email || 'a Tool Owner'}`),
    // UI-21: entries for everyone set or (undefined) removed in one queued commit — a view for everyone with who and when.
    saveDefaults,
    // Admins: my sections and menu become everyone's default (filters stay personal). GIT-17: queued and merged with a
    // default saved by someone else in between (per page; the later save wins for a page both changed).
    saveAsDefault: async () => {
      // The other defaults in the file (views for everyone, Home and pins per role) are read fresh and kept.
      const fresh = await readViewsDefaults()
      const menu = menuIsOwn(mine.menu) ? mine.menu : defaults.menu
      const text = serializeViews({ ...emptyViews(), sections: views.sections, menu: { pinned: menu.pinned, hidden: menu.hidden }, filters: parseViews(fresh.text).filters })
      const saved = await git.writeViewsDefaults(text, `Default views from ${email || 'an admin'}`)
      const parsed = parseViews(saved.text)
      setDefaults(parsed); write(cacheKey('defaults'), parsed)
      return saved
    },
    defaultsQueue: git.queueState(viewsDefaultsPath),
    retryDefaults: () => git.retryQueued(viewsDefaultsPath),
  }
}
export type PersonalViewsStore = ReturnType<typeof usePersonalViews>
