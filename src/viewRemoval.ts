import { deleteFile, fileSha, GitConflictError, readTextFile, siblingConfig, writeTextFile, type Fetch, type GitConfig, gitFetch } from './gitStorage.ts'
import { snapshotFileName, snapshotFolder } from './gitSnapshots.ts'
import { ownDataFiles } from './ownViewData.ts'
import { parseViews, parseViewRemovals, removalBackupName, serializeViewRemovals, serializeViews, viewsBackupFolder, viewsFile, viewsRemovedPath, withRemoval, withoutRemoval, type RemovalMode, type ViewRemoval } from './viewDefinitions.ts'
import type { AzureConnectionProfileSummary } from './azureCredentials.ts'

// CON-109…CON-112: the Git side of the Tool Owner's Remove / Delete for everyone of a shared view, and of its Restore.
// Every file sits next to the planning data file (siblingConfig). Nothing here reads or writes a PAT.
const viewsPath = 'azure-views.json'

export async function readRemovals(config: GitConfig, token: string, fetchImpl: Fetch = gitFetch) {
  const file = await readTextFile(siblingConfig(config, viewsRemovedPath), token, fetchImpl)
  return { removals: parseViewRemovals(file.text), sha: file.sha }
}
// The data files in Git of a view that exist (its on-prem data: azure-data/<id>.json, or in the folder of a person,
// CON-262): what Delete deletes.
export async function viewDataFiles(config: GitConfig, token: string, id: string, fetchImpl: Fetch = gitFetch) {
  const target = siblingConfig(config, `${snapshotFolder}/${snapshotFileName(id)}`)
  return [...((await fileSha(target, token, fetchImpl)) ? [target.path] : []), ...await ownDataFiles(config, token, id, fetchImpl)]
}
// A write that lost a race with another commit reads the file again and tries once more, at most three times in all.
async function onConflictAgain<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) { try { return await run() } catch (error) { if (!(error instanceof GitConflictError) || attempt >= 2) throw error } }
}
// A save of the markers that lost a race with another commit reads them again and tries once more.
async function saveRemovals(config: GitConfig, token: string, change: (removals: ViewRemoval[]) => ViewRemoval[] | null, message: string, fetchImpl: Fetch) {
  const marker = siblingConfig(config, viewsRemovedPath)
  const once = async () => { const current = await readRemovals(config, token, fetchImpl); const next = change(current.removals); if (!next) return false; await writeTextFile(marker, token, serializeViewRemovals(next), current.sha, message, fetchImpl); return true }
  return onConflictAgain(once)
}

// In this order, so a failure part-way never loses the view: (1) a backup of its definition (views-file format, never a
// PAT or email) as a new file in azure-views-backups/, (2) the removal marker in azure-views-removed.json — from then
// on every computer leaves the view out and removes it at its next start —, (3) the shared setup (azure-views.json)
// without it, (4) Delete only: its data files in Git.
export async function removeViewInGit(config: GitConfig, token: string, view: AzureConnectionProfileSummary, mode: RemovalMode, by: string, fetchImpl: Fetch = gitFetch, now = new Date()) {
  if (view.mine) throw new Error('A personal view (My views) is not part of the shared setup.')
  const name = view.viewName || view.reason, verb = mode === 'delete' ? 'Delete' : 'Remove'
  const files = mode === 'delete' ? await viewDataFiles(config, token, view.id, fetchImpl) : []
  const backup = siblingConfig(config, `${viewsBackupFolder}/${removalBackupName(view.id, now)}`)
  await writeTextFile(backup, token, serializeViews(viewsFile([view])), await fileSha(backup, token, fetchImpl), `Backup before ${verb.toLowerCase()} for everyone: ${name}`, fetchImpl)
  const entry: ViewRemoval = { id: view.id, name, by, at: now.toISOString(), mode, backup: backup.path, ...(files.length ? { files } : {}), view }
  await saveRemovals(config, token, (removals) => withRemoval(removals, entry), `${verb} shared view for everyone: ${name}`, fetchImpl)
  // From here on the view is removed for everyone (the marker is in Git): a later step that fails is named, never told
  // as "nothing was removed" (CON-109).
  const deleted: string[] = [], unfinished: string[] = []
  const step = async (path: string, run: () => Promise<void>) => { try { await run() } catch (error) { unfinished.push(`${path}: ${error instanceof Error ? error.message : String(error)}`) } }
  const setup = siblingConfig(config, viewsPath)
  await step(setup.path, () => onConflictAgain(async () => {
    const current = await readTextFile(setup, token, fetchImpl)
    const inGit = current.text ? parseViews(current.text) : []
    if (inGit.some((item) => item.id === view.id)) await writeTextFile(setup, token, serializeViews(viewsFile(inGit.filter((item) => item.id !== view.id))), current.sha, `${verb} shared view for everyone: ${name}`, fetchImpl)
  }))
  for (const path of files) await step(path, () => onConflictAgain(async () => { if (await deleteFile({ ...config, path }, token, `${verb} shared view for everyone: ${name} (its data)`, fetchImpl)) deleted.push(path) }))
  return { backup: backup.path, deleted, entry, unfinished }
}
// Restore (CON-112): the marker goes, so the view comes back for everyone; false when it had none.
export const clearRemovalInGit = (config: GitConfig, token: string, id: string, name: string, fetchImpl: Fetch = gitFetch) =>
  saveRemovals(config, token, (removals) => removals.some((entry) => entry.id === id) ? withoutRemoval(removals, id) : null, `Restore shared view for everyone: ${name}`, fetchImpl)
