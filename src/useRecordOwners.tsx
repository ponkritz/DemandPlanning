import { useCallback, useContext, useEffect, useState } from 'react'
import { BuiltinOwnersDialog } from './components/BuiltinOwnersDialog'
import type { ViewAction } from './components/ViewActions'
import { builtinEntry, builtinOwnerHosts, builtinOwns, builtinOwnersReason, builtinTabsFile, emptyBuiltinTabs, parseBuiltinTabs, serializeBuiltinTabs, withBuiltinOwners, type BuiltinTabsFile } from './builtinPageTabs'
import { ToolValidationsContext } from './useToolValidations'

// REC-29…REC-31: the co-owners of a page of the shared records (Risks, Improvements, AI Initiatives), as a built-in page
// keeps its co-owners (PGB-43): in builtin-page-tabs.json, read when the page opens, named by the Tool Owner ("Manage
// pages and menu groups", CON-106) with ⋯ → Co-owners… and saved there at once (queued, merged, GIT-17). owns: the viewer
// is a co-owner (never in View as, without the roles file or before the file is read: fail closed). Everyone who sees
// the page still records (contributes); only the rights over anyone's entries are the co-owners'.
interface State { scope: string; file: BuiltinTabsFile; loaded: boolean; error: string }
const message = (failure: unknown) => failure instanceof Error ? failure.message : String(failure)

export function useRecordOwners(pageId: 'risks' | 'improvements' | 'initiatives') {
  const env = useContext(ToolValidationsContext)?.pages
  const git = env?.git
  const scope = git?.connected ? git.accessScope : ''
  const read = git?.readBuiltinTabs
  const [state, setState] = useState<State>({ scope: '', file: emptyBuiltinTabs(), loaded: false, error: '' })
  const [open, setOpen] = useState(false)
  const load = useCallback(async () => {
    if (!scope || !read) return
    try {
      const text = (await read()).text
      setState({ scope, file: text == null ? emptyBuiltinTabs() : parseBuiltinTabs(text), loaded: true, error: '' })
    } catch (failure) { setState({ scope, file: emptyBuiltinTabs(), loaded: false, error: message(failure) }) }
  }, [scope, read])
  useEffect(() => { void Promise.resolve().then(load) }, [load])
  const fresh = state.scope === scope && Boolean(scope) && state.loaded
  const owners = fresh ? builtinEntry(state.file, pageId).owners : []
  // The co-owner's rights only (the Tool Owner has the kind's manage right in Role rights as before).
  const email = (env?.viewer.email ?? '').trim().toLowerCase()
  const owns = Boolean(env && fresh && !env.viewer.readOnly && !env.viewer.viewingAs && email && owners.includes(email) && builtinOwns(env.viewer, state.file, pageId))
  const name = builtinOwnerHosts[pageId].name
  const why = !env ? 'Connect Git storage first.' : builtinOwnersReason(env.viewer, env.git, pageId) || (state.error && state.scope === scope ? `${builtinTabsFile} cannot be read: ${state.error}` : fresh ? '' : `Reading the co-owners of ${name} from Git…`)
  async function save(next: string[]) {
    if (!git) throw new Error('Connect Git storage first.')
    // Read again first: the save starts from the file as it is in Git and is merged with a save made meanwhile.
    const current = (await git.readBuiltinTabs()).text
    const base = current == null ? emptyBuiltinTabs() : parseBuiltinTabs(current)
    const saved = await git.writeBuiltinTabs(serializeBuiltinTabs(withBuiltinOwners(base, pageId, next)), `Pages & menu: the co-owners of ${name}`)
    setState({ scope, file: parseBuiltinTabs(saved.text), loaded: true, error: '' })
    return saved
  }
  const item: ViewAction = { key: 'owners', label: 'Co-owners…', disabled: Boolean(why), title: why || `Name the people who change, close and remove anyone’s ${name.toLowerCase()} here`, onClick: () => setOpen(true) }
  const dialog = open && <BuiltinOwnersDialog name={name} owners={owners} reason={why} where={builtinTabsFile} onClose={() => setOpen(false)} onSave={save}
    help={`They change, close, reopen and remove anyone’s entry of ${name}, move the entries and set up the Insights and the Epic for created Features, as the holders of the right in Role rights do. Everyone who sees ${name} still records their own.`} />
  return { owners, owns, item, dialog }
}
