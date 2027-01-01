import { deleteFile, fileSha, listEntries, listFolder, readRawFile, readTextFile, siblingConfig, writeTextFile, type Fetch, type GitConfig, gitFetch } from './gitStorage.ts'
import { parseSnapshot, serializeSnapshot, sharedThroughGit, snapshotFileName, snapshotFolder } from './gitSnapshots.ts'
import { isOtherView, otherViewsFolder, otherViewsPath } from './otherViews.ts'
import { parseViews } from './viewDefinitions.ts'
import type { AzureConnectionProfileSummary } from './azureCredentials.ts'

// CON-262: the on-prem data of a person's own Other view is kept in that person's own folder in Git, next to their
// views file: other-views/<email>/<view>.json. The data of the streams stays in the shared azure-data/ (CON-25).
export const ownDataFolder = (email: string) => otherViewsPath(email).replace(/\.json$/, '')

// Where a view's data is saved: '' for an Other view without a work email, which is then not saved at all.
export function viewDataPath(view: AzureConnectionProfileSummary, email: string) {
  if (!isOtherView(view)) return `${snapshotFolder}/${snapshotFileName(view.id)}`
  const folder = ownDataFolder(email)
  return folder ? `${folder}/${snapshotFileName(view.id)}` : ''
}

// CON-263: moves the data of this person's own views out of the shared folder. Only a view listed in the person's own
// file (`own`) and not in the shared setup moves, so a stream never loses its data. The copy in the own folder is
// written first; the shared file is deleted only after that. Newer data in the own folder is kept.
export async function moveOwnViewData(config: GitConfig, token: string, email: string, own: AzureConnectionProfileSummary[], fetchImpl: Fetch = gitFetch) {
  const folder = ownDataFolder(email), views = own.filter((view) => sharedThroughGit(view) && isOtherView(view))
  if (!folder || !views.length) return [] as string[]
  const files = new Set((await listFolder(siblingConfig(config, snapshotFolder), token, fetchImpl)).map((entry) => entry.name))
  const waiting = views.filter((view) => files.has(snapshotFileName(view.id)))
  if (!waiting.length) return []
  const setup = await readTextFile(siblingConfig(config, 'azure-views.json'), token, fetchImpl)
  const shared = new Set(setup.text ? parseViews(setup.text).map((view) => view.id) : [])
  const moved: string[] = []
  for (const view of waiting.filter((entry) => !shared.has(entry.id))) {
    const from = siblingConfig(config, `${snapshotFolder}/${snapshotFileName(view.id)}`), to = siblingConfig(config, `${folder}/${snapshotFileName(view.id)}`)
    const name = view.viewName || view.reason, message = `Move the data of an own view to its owner's folder: ${name}`
    try {
      const text = await readRawFile(from, token, fetchImpl)
      if (!text) continue
      const file = parseSnapshot(text)
      if (file.connection.id !== view.id) continue
      const sha = await fileSha(to, token, fetchImpl)
      const there = sha ? await readRawFile(to, token, fetchImpl) : null
      if (!there || !(Date.parse(parseSnapshot(there).source.fetchedAt) >= Date.parse(file.source.fetchedAt))) await writeTextFile(to, token, serializeSnapshot(file), sha, message, fetchImpl)
      await deleteFile(from, token, message, fetchImpl)
      moved.push(name)
    } catch { /* the shared file stays; tried again at the next start */ }
  }
  return moved
}

// The data files of one view in the folders of every person (CON-110: Delete for everyone).
export async function ownDataFiles(config: GitConfig, token: string, id: string, fetchImpl: Fetch = gitFetch) {
  const found: string[] = []
  for (const folder of (await listEntries(siblingConfig(config, otherViewsFolder), token, fetchImpl)).filter((entry) => entry.type === 'dir')) {
    const path = `${folder.path}/${snapshotFileName(id)}`
    if (await fileSha({ ...config, path }, token, fetchImpl)) found.push(path)
  }
  return found
}
