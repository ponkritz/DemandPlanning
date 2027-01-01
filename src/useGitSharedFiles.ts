/* eslint-disable react-hooks/exhaustive-deps, react/immutability -- the refs and functions passed in are
   useGitStorage's own (one hook split into parts): the linter cannot see that and reports what it did not in one hook. */
import { appLocationFile } from './appLocation'
import { assertCanWriteEpicSetup, assertCanWriteFeatureSetup, assertCanWriteRoleStarters, assertCanChangeTableFormulas, assertCanManageBroadcasts, assertCanSetAppLocation, assertCanManageStreams, assertCanMarkBroadcastDone, assertCanSavePulseSnapshot } from './accessSave'
import { snapshotFolderName, snapshotMonthOf, snapshotPath, snapshotSetupPath } from './pulseSnapshot'
import { useCallback } from 'react'
import { deleteFile, deleteFileAt, fileSha, listFolder, readBinaryFile, readTextFile, siblingConfig, writeTextFile, type GitConfig } from './gitStorage'
import { historyPath } from './history'
import { isRetiredFile } from './retiredData'
import { personalSetupPath } from './featureSetup'
import { personalViewsPath, viewsDefaultsPath } from './personalViews'
import { playgroundPath } from './playground'
import { roleStartersPath } from './roleStarters'
import { customStreamsFile } from './customStreams'
import { connectionPresetsFile } from './connectionPresets'
import { toolValidationsFile } from './toolValidationsBasics'
import { piFormFile } from './fileNames'
import { mergeSharedListsText, sharedListsFile } from './sharedLists'
import { mergeTableFormulasText, tableFormulasFile } from './tableFormulas'
import { menuLayoutFile, mergeMenuLayoutText } from './menuLayout'
import { mergeStoryHoursText, storyHoursFile } from './storyHours'
import { mergeHistoryText, mergeViewsDefaultsText, saveStamp } from './gitSaveQueue'
import type { GitTracking } from './useGitTracking'
import type { GitSaveQueue } from './useGitSaveQueue'

// PGB-42: the name only (builtinPageTabs.ts is loaded with the merge, not with the main script, NFR-08).
const builtinTabsFile = 'builtin-page-tabs.json'
// BRD-09: the name only (broadcasts.ts is loaded with the banner, not with the main script, NFR-08).
const broadcastsFile = 'broadcasts.json'

type SharedFilesNeeds = Pick<GitTracking, 'trackRead' | 'trackWrite' | 'saving' | 'rememberSaved' | 'watch' | 'seenText'> & Pick<GitSaveQueue, 'queueText' | 'queue'> & {
  isSample: boolean
  config: GitConfig | null
  token: string
  readOnly: boolean
}

// Part of useGitStorage: the shared setup files next to the planning data (each read with its version and written
// over it, or queued and merged, GIT-17), the retired files, the history and workbooks, the Monthly pack and the
// personal files.
export function useGitSharedFiles({ isSample, config, token, readOnly, trackRead, trackWrite, saving, rememberSaved, watch, seenText, queueText, queue }: SharedFilesNeeds) {
  // The per-Epic Feature setup (feature-setup.json): the same rules as the access file.
  const readFeatureSetup = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, 'feature-setup.json'), token)
  }, [config, token])
  async function writeFeatureSetup(text: string, sha: string | null, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    assertCanWriteFeatureSetup()
    return trackWrite(siblingConfig(config, 'feature-setup.json'), token, text, sha, commitMessage)
  }
  // EPS-01: the Epic setup (epic-setup.json): the same rules as the shared Feature setup.
  const readEpicSetup = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, 'epic-setup.json'), token)
  }, [config, token])
  async function writeEpicSetup(text: string, sha: string | null, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    assertCanWriteEpicSetup()
    return trackWrite(siblingConfig(config, 'epic-setup.json'), token, text, sha, commitMessage)
  }
  // GIT-28: a shared file the app no longer uses (retiredData.ts — qe-mapping.json): whether it is there (its version
  // id), its text for Download a copy — neither tracked, so the open-app check never watches it — and its delete at the
  // version downloaded, as one commit (refused when it changed since: false). Only the listed names.
  const retiredTarget = (name: string) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (!isRetiredFile(name)) throw new Error(`${name} is not a file the app has retired.`)
    return { target: siblingConfig(config, name), key: token }
  }
  const retiredFileSha = useCallback(async (name: string) => { if (!config || !token) return null; const { target, key } = retiredTarget(name); return fileSha(target, key) },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config, token])
  const readRetiredFile = useCallback(async (name: string) => { const { target, key } = retiredTarget(name); return readTextFile(target, key) },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config, token])
  async function deleteRetiredFile(name: string, sha: string, commitMessage: string) {
    const { target, key } = retiredTarget(name)
    if (isSample) throw new Error('Synthetic sample data is loaded. Deleting from Git is disabled.')
    if (readOnly) throw new Error('Your Git token is read-only: it cannot delete files.')
    return saving(target.path, () => deleteFileAt(target, key, sha, commitMessage))
  }
  // STR-01: the custom streams (custom-streams.json, next to the stream mapping): read by everyone with Git storage,
  // saved by the Tool Owner with a token that can write; the version read is required, so a concurrent change is refused.
  const readCustomStreams = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, customStreamsFile), token)
  }, [config, token])
  // The team's connection presets (connection-presets.json, next to the custom streams): company-internal, so kept in the
  // private Git storage, not in the source code; read at start by everyone with Git storage (its version is kept);
  // CON-162: saved by the Tool Owner with a token that can write, with the version read, so a concurrent change is refused.
  const readConnectionPresets = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, connectionPresetsFile), token)
  }, [config, token])
  async function writeConnectionPresets(text: string, sha: string | null, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    // CON-162: CON-93 here too, not only in the panel.
    assertCanManageStreams()
    return trackWrite(siblingConfig(config, connectionPresetsFile), token, text, sha, commitMessage)
  }
  async function writeCustomStreams(text: string, sha: string | null, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    // STR-07, CON-133 (SE-94): CON-93 here too, not only in the page.
    assertCanManageStreams()
    return trackWrite(siblingConfig(config, customStreamsFile), token, text, sha, commitMessage)
  }
  // TVL-02: the Tool Validations master list (tool-validations.json next to the planning data), read by everyone with
  // Git storage; saved with a token that can write, queued and merged with what others saved meanwhile (GIT-17).
  const readToolValidations = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, toolValidationsFile), token)
  }, [config, token])
  async function writeToolValidations(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    return queueText(siblingConfig(config, toolValidationsFile), token, text, commitMessage, { load: async () => (await import('./toolValidations')).mergeToolValidationsText })
  }
  // PIR-19: the PI Review form setup (pi-review-form.json next to the planning data), read by everyone with Git storage;
  // saved with a token that can write, queued and merged with what others saved meanwhile (GIT-17). Never with the sample.
  const readPiForm = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, piFormFile), token)
  }, [config, token])
  async function writePiForm(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    return queueText(siblingConfig(config, piFormFile), token, text, commitMessage, { load: async () => (await import('./piReviewSetup')).mergePiFormText })
  }
  // LST-02: the built-in lists (shared-lists.json next to the planning data), read by everyone with Git storage; saved
  // with a token that can write, queued and merged with what others saved meanwhile (GIT-17). Never with the sample.
  const readSharedLists = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, sharedListsFile), token)
  }, [config, token])
  async function writeSharedLists(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    return queueText(siblingConfig(config, sharedListsFile), token, text, commitMessage, mergeSharedListsText)
  }
  // QFC-05: the Formula columns of the view and Release tables (table-formulas.json next to the planning data), read by
  // everyone with Git storage; saved queued and merged by column (GIT-17), only with the right of Save view for everyone
  // (QFC-04, checked here too) and never with the sample.
  const readTableFormulas = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, tableFormulasFile), token)
  }, [config, token])
  async function writeTableFormulas(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    assertCanChangeTableFormulas()
    return queueText(siblingConfig(config, tableFormulasFile), token, text, commitMessage, mergeTableFormulasText)
  }
  // BKL-55, BKL-57: the Features that track hours per User Story (story-hours.json next to the planning data). Read by
  // everyone with Git storage; saved queued and merged by Feature (GIT-17). Never with the sample.
  const readStoryHours = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, storyHoursFile), token)
  }, [config, token])
  async function writeStoryHours(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    return queueText(siblingConfig(config, storyHoursFile), token, text, commitMessage, mergeStoryHoursText)
  }
  // BRD-09, BRD-11: the broadcasts (broadcasts.json next to the planning data), read by everyone with Git storage; saved
  // with broadcast.manage and a token that can write, queued and merged by broadcast (GIT-17). Never with the sample.
  const readBroadcasts = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, broadcastsFile), token)
  }, [config, token])
  async function writeBroadcasts(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    assertCanManageBroadcasts()
    return queueText(siblingConfig(config, broadcastsFile), token, text, commitMessage, { load: async () => (await import('./broadcasts')).mergeBroadcastsText })
  }
  // CON-272: the Windchill reminder, its guide and pictures (windchillGuideGit.ts, loaded on demand, NFR-08).
  const windchillGuide = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return (await import('./windchillGuideGit')).windchillGuideStore({ config, token, isSample, trackRead, queueText })
  }, [config, token, isSample]) // eslint-disable-line react-hooks/exhaustive-deps
  // MOV-01, MOV-02: where the app has moved (app-location.json next to the planning data): read by every copy with Git
  // storage; written by the Tool Owner only, whole (one small file, the last save wins). Never with the sample.
  const readAppLocation = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, appLocationFile), token)
  }, [config, token])
  async function writeAppLocation(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    assertCanSetAppLocation()
    return queueText(siblingConfig(config, appLocationFile), token, text, commitMessage, (_base: string | null, mine: string, theirs: string, mineLater: boolean) => mineLater ? mine : theirs)
  }
  // BRD-17, BRD-20: a person marks a task assigned to them done — no right needed, as only their own Done mark is
  // written: it is applied to the file as it is in Git (read first, and again on a merge), never the copy shown here.
  async function markBroadcastDone(id: string, me: string, at: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    assertCanMarkBroadcastDone()
    const { markDone, parseBroadcasts, serializeBroadcasts } = await import('./broadcasts')
    const target = siblingConfig(config, broadcastsFile), read = await trackRead(target, token)
    if (read.text == null) throw new Error(`${broadcastsFile} is not in Git any more.`)
    const apply = (text: string) => serializeBroadcasts(markDone(parseBroadcasts(text), id, me, at))
    return queueText(target, token, apply(read.text), `Broadcast done: ${me}`, (_base: string | null, _mine: string, theirs: string) => apply(theirs), undefined, read.text)
  }
  // PGB-03: the menu layout (menu-layout.json next to the planning data): custom groups, group settings and the added
  // pages' placement. Read by everyone with Git storage; saved queued and merged by group and page (GIT-17).
  const readMenuLayout = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, menuLayoutFile), token)
  }, [config, token])
  async function writeMenuLayout(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    return queueText(siblingConfig(config, menuLayoutFile), token, text, commitMessage, mergeMenuLayoutText)
  }
  // PGB-42: the tabs and co-owners of the built-in pages that take tabs (builtin-page-tabs.json next to the planning data).
  // Read by everyone with Git storage; saved queued and merged page by page (GIT-17); the rights are checked on the page.
  const readBuiltinTabs = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, builtinTabsFile), token)
  }, [config, token])
  async function writeBuiltinTabs(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    return queueText(siblingConfig(config, builtinTabsFile), token, text, commitMessage, { load: async () => (await import('./builtinPageTabs')).mergeBuiltinTabsText })
  }
  // Historical hours (HIS-04): the imported history (history-hours.json), read by everyone, saved or removed by roles
  // with Manage shared settings (checked on the page).
  const readHistory = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, historyPath), token)
  }, [config, token])
  async function writeHistory(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    return queueText(siblingConfig(config, historyPath), token, text, commitMessage, mergeHistoryText)
  }
  // The planning workbooks kept in the data repository (HIS-11): .xlsx files in its folder and in history/, read for the
  // import without downloading them first.
  const dataFolder = () => config ? siblingConfig(config, '').path.replace(/\/$/, '') : ''
  async function listWorkbooks() {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const base = dataFolder()
    const folders = [base, base ? `${base}/history` : 'history']
    const found = (await Promise.all(folders.map((path) => listFolder({ ...config, path }, token)))).flat()
    return found.filter((entry) => /\.xlsx$/i.test(entry.name)).map((entry) => ({ name: entry.name, path: entry.path }))
  }
  async function readWorkbook(path: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const base = dataFolder()
    if (!/\.xlsx$/i.test(path) || path.includes('..') || (base && !path.startsWith(`${base}/`))) throw new Error('Not a workbook of the data repository.')
    const bytes = await readBinaryFile({ ...config, path }, token)
    if (!bytes) throw new Error(`${path} was not found in the data repository.`)
    return bytes
  }
  async function removeHistory(commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const path = siblingConfig(config, historyPath).path, replaced = watch.current.seen[path]
    const removed = await saving(path, () => queue.current.enqueue(path, saveStamp(), () => deleteFile(siblingConfig(config, historyPath), token, commitMessage))); rememberSaved(path, null, replaced); seenText.current[path] = null; return removed
  }
  // The Monthly pack: its shared setup (monthly-pack-setup.json) and a month's text (monthly-pack/<YYYY-MM>.json),
  // read and saved like the shared Feature setup.
  const packPath = (name: string) => { if (!/^(?:monthly-pack-setup\.json|monthly-pack\/\d{4}-(?:0[1-9]|1[0-2])\.json)$/.test(name)) throw new Error('Not a Monthly pack file.'); return name }
  const readMonthlyPack = useCallback(async (name: string) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, packPath(name)), token)
  }, [config, token])
  async function writeMonthlyPack(name: string, text: string, sha: string | null, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    return trackWrite(siblingConfig(config, packPath(name)), token, text, sha, commitMessage)
  }
  // PSN-01…PSN-06: the monthly snapshots of Pulse Check (pulse-snapshots/<YYYY-MM>.json): listed and read by everyone with
  // Git storage; written once, only as a new file (GitHub refuses a write without the version id of a file that exists).
  const snapshotFile = (month: string) => { if (!snapshotMonthOf(`${month}.json`)) throw new Error('Not a month.'); return snapshotPath(month) }
  const listPulseSnapshots = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return (await listFolder(siblingConfig(config, snapshotFolderName), token)).flatMap((entry) => snapshotMonthOf(entry.name) ?? []).sort().reverse()
  }, [config, token])
  const readPulseSnapshot = useCallback(async (month: string) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return (await readTextFile(siblingConfig(config, snapshotFile(month)), token)).text
  }, [config, token])
  async function createPulseSnapshot(month: string, text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    assertCanSavePulseSnapshot()
    return writeTextFile(siblingConfig(config, snapshotFile(month)), token, text, null, commitMessage)
  }
  // PSN-09: the pages of the snapshot (pulse-snapshots/setup.json), saved over the version read (else refused as changed).
  const readSnapshotSetup = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return readTextFile(siblingConfig(config, snapshotSetupPath), token)
  }, [config, token])
  async function writeSnapshotSetup(text: string, sha: string | null, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    assertCanSavePulseSnapshot()
    return writeTextFile(siblingConfig(config, snapshotSetupPath), token, text, sha, commitMessage)
  }
  // A person's own Feature setup (feature-setup/<email>.json): read and saved like the shared one.
  const readPersonalFeatureSetup = useCallback(async (email: string) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const path = personalSetupPath(email)
    if (!path) throw new Error('Read your work email from your token (My settings) to keep your own Feature setup.')
    return trackRead(siblingConfig(config, path), token)
  }, [config, token])
  // Personal views (MYD-06…MYD-09): personal-views/<email>.json per person, personal-views-defaults.json for everyone.
  // SET-21…SET-25: the starter views per access role (other-views/role-starters.json): read by everyone with Git storage,
  // saved by an admin with a token that can write; the version read is required, so a concurrent change is refused.
  const readRoleStarters = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, roleStartersPath), token)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, token])
  async function writeRoleStarters(text: string, sha: string | null, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    assertCanWriteRoleStarters()
    return trackWrite(siblingConfig(config, roleStartersPath), token, text, sha, commitMessage)
  }
  const readPersonalViews = useCallback(async (email: string) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const path = personalViewsPath(email)
    if (!path) throw new Error('Read your work email from your token (My settings) to keep your own views.')
    return trackRead(siblingConfig(config, path), token)
  }, [config, token])
  async function writePersonalViews(email: string, text: string, sha: string | null, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const path = personalViewsPath(email)
    if (!path) throw new Error('Read your work email from your token (My settings) to keep your own views.')
    return trackWrite(siblingConfig(config, path), token, text, sha, commitMessage)
  }
  // PGB-91: each person's My Playground (my-playground/<email>.json): only the signed-in person's own file, version-checked.
  const readPlayground = useCallback(async (email: string) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const path = playgroundPath(email)
    if (!path) throw new Error('Read your work email from your token (My settings) to keep pages of your own.')
    return trackRead(siblingConfig(config, path), token)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, token])
  async function writePlayground(email: string, text: string, sha: string | null, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const path = playgroundPath(email)
    if (!path) throw new Error('Read your work email from your token (My settings) to keep pages of your own.')
    return trackWrite(siblingConfig(config, path), token, text, sha, commitMessage)
  }
  const readViewsDefaults = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, viewsDefaultsPath), token)
  }, [config, token])
  async function writeViewsDefaults(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    return queueText(siblingConfig(config, viewsDefaultsPath), token, text, commitMessage, mergeViewsDefaultsText)
  }
  async function writePersonalFeatureSetup(email: string, text: string, sha: string | null, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const path = personalSetupPath(email)
    if (!path) throw new Error('Read your work email from your token (My settings) to keep your own Feature setup.')
    return trackWrite(siblingConfig(config, path), token, text, sha, commitMessage)
  }
  return { listPulseSnapshots, readPulseSnapshot, createPulseSnapshot, readSnapshotSetup, writeSnapshotSetup, readAppLocation, writeAppLocation, readFeatureSetup, writeFeatureSetup, readEpicSetup, writeEpicSetup, retiredFileSha, readRetiredFile, deleteRetiredFile, readCustomStreams, readConnectionPresets, writeConnectionPresets, writeCustomStreams, readToolValidations, writeToolValidations, readPiForm, writePiForm, readSharedLists, writeSharedLists, readTableFormulas, writeTableFormulas, readStoryHours, writeStoryHours, readBroadcasts, writeBroadcasts, markBroadcastDone, windchillGuide, readMenuLayout, writeMenuLayout, readBuiltinTabs, writeBuiltinTabs, builtinTabsPath: builtinTabsFile, readHistory, writeHistory, listWorkbooks, readWorkbook, removeHistory, readMonthlyPack, writeMonthlyPack, readPersonalFeatureSetup, readRoleStarters, writeRoleStarters, readPersonalViews, writePersonalViews, readPlayground, writePlayground, readViewsDefaults, writeViewsDefaults, writePersonalFeatureSetup }
}
