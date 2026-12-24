import { useCallback, useContext, useEffect, useState } from 'react'
import { RightsDialog } from './components/PageRightsDialog'
import { recordJob } from './backgroundJobs'
import { outcomeText } from './gitSaveQueue'
import type { ViewAction } from './components/ViewActions'
import { builtinEntry, builtinOwnerHosts, builtinOwns, builtinOwnersReason, builtinTabsFile, emptyBuiltinTabs, parseBuiltinTabs, serializeBuiltinTabs, withBuiltinOwners, type BuiltinTabsFile } from './builtinPageTabs'
import { ToolValidationsContext } from './useToolValidations'

// REC-29…REC-31: the co-owners of a page of the shared records (Risks, Improvements, AI Initiatives), as a built-in page
// keeps its co-owners (PGB-43): in builtin-page-tabs.json, read when the page opens, named by the Tool Owner ("Manage
// pages and menu groups", CON-106) and the co-owners with ⋯ → Page rights… (PGR-11) and saved there at once (queued, merged, GIT-17). owns: the viewer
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
  // PGR-11: the Tool Owner and the page's co-owners set who changes the page, as on an added page (PGR-05).
  const why = !env ? 'Connect Git storage first.' : (state.error && state.scope === scope ? `${builtinTabsFile} cannot be read: ${state.error}` : fresh ? '' : `Reading the co-owners of ${name} from Git…`) || builtinOwnersReason(env.viewer, env.git, pageId, owns)
  async function save(next: string[]) {
    if (!git) throw new Error('Connect Git storage first.')
    // Read again first: the save starts from the file as it is in Git and is merged with a save made meanwhile.
    const current = (await git.readBuiltinTabs()).text
    const base = current == null ? emptyBuiltinTabs() : parseBuiltinTabs(current)
    const saved = await git.writeBuiltinTabs(serializeBuiltinTabs(withBuiltinOwners(base, pageId, next)), `Pages & menu: the co-owners of ${name}`)
    setState({ scope, file: parseBuiltinTabs(saved.text), loaded: true, error: '' })
    recordJob(`pages:${name}`, `Page rights · ${name}`, { text: `${outcomeText(saved)} ${builtinTabsFile}` })
    setOpen(false)
  }
  const item: ViewAction = { key: 'rights', label: 'Page rights…', disabled: Boolean(why), title: why || `Who owns ${name} and who contributes to it`, onClick: () => setOpen(true) }
  const dialog = open && <RightsDialog name={name} owners={owners} fixedOwner="The Tool Owner (Admin → People & access)" reason={why} where={builtinTabsFile} onCancel={() => setOpen(false)} onSave={(value) => save(value.owners)}
    help={`They change, close, reopen and remove anyone’s entry of ${name}, move the entries, set up the Insights and set these rights.`} />
  return { owners, owns, item, dialog }
}
