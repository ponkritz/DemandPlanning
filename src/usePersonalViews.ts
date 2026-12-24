import { useCallback, useEffect, useRef, useState } from 'react'
import { GitConflictError } from './gitStorage'
import { emptyViews, parseViews, withDefaultEntries, personalViewsPath, serializeViews, viewsDefaultsPath, withDefaults, type MenuLayout, type PersonalViews, type SectionLayout } from './personalViews'
import type { GitStorage } from './useGitStorage'
import { isPageFilter, remembersPages, saveVisitFilter, visitFilters } from './pageMemory'

// Each person's views (MYD-06…MYD-09): kept in this browser at once (so a change shows immediately and survives without
// Git), and in Git per person a moment after the last change, read back at start on any computer. The admin's
// defaults apply to every page a person has not changed.
const cacheKey = (email: string) => `demand-planning-views-v1:${email || 'local'}`
const read = (key: string) => { try { return parseViews(localStorage.getItem(key)) } catch { return emptyViews() } }
const write = (key: string, views: PersonalViews) => { try { localStorage.setItem(key, serializeViews(views)) } catch { /* Git keeps it */ } }

export function usePersonalViews(git: GitStorage, myEmail: string) {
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
  useEffect(() => { setMine(read(cacheKey(email))); sha.current = null }, [email])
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
        if (own.text != null) { const parsed = parseViews(own.text); setMine(parsed); latest.current = parsed; write(cacheKey(email), parsed) }
      } catch (failure) { if (active) setNote(`Your views were not read from Git: ${failure instanceof Error ? failure.message : String(failure)}`) }
    })()
    return () => { active = false }
  }, [connected, email, readPersonalViews, readViewsDefaults, reads])

  const pushToGit = useCallback(async () => {
    if (!connected || readOnly || !email) return
    const text = serializeViews(latest.current)
    try {
      const saved = await git.writePersonalViews(email, text, sha.current, `My views (${email})`)
      sha.current = saved.sha; setNote('')
    } catch (failure) {
      if (failure instanceof GitConflictError) { try { const fresh = await git.readPersonalViews(email); sha.current = fresh.sha; const saved = await git.writePersonalViews(email, text, sha.current, `My views (${email})`); sha.current = saved.sha; setNote(''); return } catch { /* reported below */ } }
      setNote(`Your views are kept in this browser; saving them to Git failed: ${failure instanceof Error ? failure.message : String(failure)}`)
    }
  }, [connected, readOnly, email, git])
  const change = (edit: (views: PersonalViews) => PersonalViews) => {
    const next = edit(latest.current)
    latest.current = next; setMine(next); write(cacheKey(email), next)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { timer.current = null; void pushToGit() }, 1500)
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  // The defaults file is read fresh first, so the other defaults in it are kept (GIT-17 merges a save in between).
  const saveDefaults = async (changes: Record<string, unknown>, message: string) => {
    const fresh = await readViewsDefaults()
    const current = fresh.text != null ? parseViews(fresh.text) : defaults
    const text = serializeViews(withDefaultEntries(current, changes))
    const saved = await git.writeViewsDefaults(text, message)
    const parsed = parseViews(saved.text)
    setDefaults(parsed); write(cacheKey('defaults'), parsed)
    return saved
  }
  const views = withDefaults(mine, defaults)
  return {
    views, note, inGit: Boolean(connected && !readOnly && email), who: email,
    reload: () => { if (!timer.current) setReads((count) => count + 1) },
    sections: (page: string): SectionLayout | undefined => views.sections[page],
    setSections: (page: string, layout: SectionLayout) => change((current) => ({ ...current, sections: { ...current.sections, [page]: layout } })),
    // MYD-23: the shared default of a page's sections only (View as shows it, never the viewed person's own layout).
    defaultSections: (page: string): SectionLayout | undefined => defaults.sections[page],
    resetSections: (page: string) => change((current) => { const sections = { ...current.sections }; delete sections[page]; return { ...current, sections } }),
    menu: views.menu,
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
      const text = serializeViews({ ...emptyViews(), sections: views.sections, menu: views.menu })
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
