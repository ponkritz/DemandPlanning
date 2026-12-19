import { useCallback, useContext, useEffect, useState } from 'react'
import { BuiltinOwnersDialog } from './components/BuiltinOwnersDialog'
import type { ViewAction } from './components/ViewActions'
import { Notice } from './components/ui'
import { builtinEntry, builtinOwns, builtinOwnersReason, builtinTabHosts, builtinTabsFile, builtinTabsReason, emptyBuiltinTabs, parseBuiltinTabs, serializeBuiltinTabs, withBuiltinOwners, withBuiltinTabs, type BuiltinTabsFile } from './builtinPageTabs'
import type { PageTab, TabsHost } from './pageTabs'
import { useTabsUi, type PageTabsUi } from './usePageTabs'
import { ToolValidationsContext } from './useToolValidations'

// PGB-41…PGB-43: the tabs of a built-in page (Team Capacity) — the same ＋ Add tab…, Tabs…, tab row and pop-ups as an
// added page's (useTabsUi), the list and the page's co-owners read from builtin-page-tabs.json when the page opens and
// saved there (queued, merged, GIT-17); ⋯ → Co-owners… for the Tool Owner. A page not in builtinTabHosts gets nothing.
interface State { scope: string; file: BuiltinTabsFile; loaded: boolean; error: string }
const message = (failure: unknown) => failure instanceof Error ? failure.message : String(failure)

export function useBuiltinPageTabs(pageId: string): PageTabsUi {
  const env = useContext(ToolValidationsContext)?.pages
  const git = env?.git
  const scope = git?.connected ? git.accessScope : ''
  const read = git?.readBuiltinTabs
  const [state, setState] = useState<State>({ scope: '', file: emptyBuiltinTabs(), loaded: false, error: '' })
  const [owning, setOwning] = useState(false)
  const load = useCallback(async () => {
    if (!scope || !read) return
    try {
      const text = (await read()).text
      setState({ scope, file: text == null ? emptyBuiltinTabs() : parseBuiltinTabs(text), loaded: true, error: '' })
    } catch (failure) { setState({ scope, file: emptyBuiltinTabs(), loaded: false, error: message(failure) }) }
  }, [scope, read])
  useEffect(() => { void Promise.resolve().then(load) }, [load])
  const fresh = state.scope === scope && Boolean(scope)
  const file = fresh ? state.file : emptyBuiltinTabs()
  const known = Object.hasOwn(builtinTabHosts, pageId)
  // Saves a change of the file as it is in Git (read again first; merged with a save made meanwhile).
  async function change(update: (file: BuiltinTabsFile) => BuiltinTabsFile, commit: string) {
    if (!git) throw new Error('Connect Git storage first.')
    const current = (await git.readBuiltinTabs()).text
    const base = current == null ? emptyBuiltinTabs() : parseBuiltinTabs(current)
    const saved = await git.writeBuiltinTabs(serializeBuiltinTabs(update(base)), commit)
    setState({ scope, file: parseBuiltinTabs(saved.text), loaded: true, error: '' })
    return saved
  }
  const host: TabsHost | null = env && known ? {
    id: pageId, name: builtinTabHosts[pageId].name, tabs: builtinEntry(file, pageId).tabs, group: builtinTabHosts[pageId].group, owners: builtinEntry(file, pageId).owners,
    // Until the file is read nothing is changed (a save would start from an unknown list).
    reason: builtinTabsReason(env.viewer, env.git, file, pageId) || (state.error && fresh ? `${builtinTabsFile} cannot be read: ${state.error}` : fresh && state.loaded ? '' : `Reading the tabs of ${builtinTabHosts[pageId].name} from Git…`),
    owns: builtinOwns(env.viewer, file, pageId), where: builtinTabsFile, loaded: fresh && state.loaded,
    saveTabs: (update: (tabs: PageTab[]) => PageTab[], commit: string) => change((base) => withBuiltinTabs(base, pageId, update(builtinEntry(base, pageId).tabs)), commit),
  } : null
  const ui = useTabsUi(host, ({ dialog }) => {
    void dialog
    if (!env || !host) return { items: [], dialogs: null }
    const why = builtinOwnersReason(env.viewer, env.git, pageId) || (host.loaded ? '' : host.reason)
    const item: ViewAction = { key: 'owners', label: 'Co-owners…', disabled: Boolean(why), title: why || `Name the people who add and change the tabs of ${host.name}`, onClick: () => setOwning(true) }
    return {
      items: [item],
      dialogs: owning && <BuiltinOwnersDialog name={host.name} owners={host.owners} reason={why} where={builtinTabsFile} onClose={() => setOwning(false)}
        onSave={(owners) => change((base) => withBuiltinOwners(base, pageId, owners), `Pages & menu: the co-owners of ${host.name}`)} />,
    }
  })
  const error = fresh && state.error ? <Notice tone="error">The tabs of {host?.name ?? pageId}: {state.error}</Notice> : null
  return { ...ui, notice: <>{error}{ui.notice}</> }
}
