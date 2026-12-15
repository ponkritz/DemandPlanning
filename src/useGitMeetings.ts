import { useCallback } from 'react'
import { historyUrl, listEntries, listFolder, readBinaryFile, readRawFile, readTextAt, readTextFile, siblingConfig, type GitConfig } from './gitStorage'
import { packTemplateFile } from './fileNames'
import { meetingTemplateFile } from './piMeetingFile'
import { arrangementTarget, writeActionsFile, writeMeetingFile, writeTemplateBytes, type MeetingWriter } from './meetingWrites'
import { arrangementPath, isArrangementPath, isMeetingPath, isNotesPath, notesPath } from './piMeetingFile'
import { commitFiles, readBlobs } from './gitTrees'
import type { GitTracking } from './useGitTracking'
import type { GitSaveQueue } from './useGitSaveQueue'

type MeetingsNeeds = Pick<GitTracking, 'trackRead'> & Pick<GitSaveQueue, 'queueText' | 'queue' | 'queued'> & {
  isSample: boolean
  config: GitConfig | null
  token: string
  readOnly: boolean
}

// Part of useGitStorage: the PI review store, the PI Review Meetings with their slide arrangement, and the PowerPoint
// templates (the Monthly pack's and the PI Review Meeting's).
export function useGitMeetings({ isSample, config, token, readOnly, trackRead, queueText, queue, queued }: MeetingsNeeds) {
  // DSC-01…DSC-09: the PI review store — thin reads, lists and writes of the paths under pi-review/discussions/ only (the
  // file rules, merges and the check are in src/piReviewStore.ts, loaded on demand, NFR-08). Read by everyone with Git
  // storage; written with a token that can write (never with the sample, never in View as, CON-89): one person's file
  // queued and merged (GIT-17, the merge loaded with the store), a batch of the check as one commit (commitFiles, OND-32).
  const piReviewPath = (path: string) => {
    if (!/^pi-review\/discussions(?:\/checked\.json|\/PI-\d{1,4}(?:\.\d{1,4}){0,3}(?:\/[\p{L}\p{M}\p{N}-]{1,100}\.json)?)?$/u.test(path)) throw new Error(`${path} is not a path of the PI review store.`)
    if (!config || !token) throw new Error('Connect Git storage first.')
    return siblingConfig(config, path)
  }
  const piReviewWrite = (path: string) => {
    const target = piReviewPath(path)
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    if (readOnly) throw new Error('Your Git token is read-only: it cannot save PI reviews.')
    return target
  }
  const piReviewGit = {
    list: async (folder: string) => (await listEntries(piReviewPath(folder), token)).map(({ name, sha, type }) => ({ name, sha, type })),
    readBlobs: (shas: string[]) => { if (!config || !token) throw new Error('Connect Git storage first.'); return readBlobs(config, token, shas) },
    read: async (path: string) => ({ text: (await readTextFile(piReviewPath(path), token)).text }),
    readAt: (path: string, commit: string) => readTextAt(piReviewPath(path), token, commit),
    queue: (path: string, text: string, commitMessage: string) => queueText(piReviewWrite(path), token, text, commitMessage, { load: async () => (await import('./piReviewStore')).mergeStoreText }),
    commit: (build: (commit: string) => Promise<{ files: Record<string, string>; message: string }>) => { if (!config || !token) throw new Error('Connect Git storage first.'); piReviewWrite('pi-review/discussions'); return commitFiles(config, token, async (commit) => { const made = await build(commit); return { message: made.message, files: Object.fromEntries(Object.entries(made.files).map(([path, text]) => [piReviewPath(path).path, text])) } }) },
  }
  // PIR-47: the PI Review Meetings (pi-review/meetings/PI-<pi>/…html, next to the planning data): listed per PI, read raw
  // (a file can be above 1 MB), and a new one written once (never replacing another). Only meeting paths (isMeetingPath);
  // never with the synthetic sample or a read-only token, never in View as (writeTextFile refuses).
  async function listMeetings(folder: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return (await listFolder(siblingConfig(config, folder), token)).map((entry) => `${folder}/${entry.name}`).filter(isMeetingPath)
  }
  async function readMeeting(path: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (!isMeetingPath(path)) throw new Error('Not a PI Review Meeting file.')
    const html = await readRawFile(siblingConfig(config, path), token)
    if (html == null) throw new Error(`${path} is no longer in the data repository.`)
    return html
  }
  // PM-49 (KB-190): the three meeting writers check the right themselves, with one refusal list (meetingWrites.ts).
  const meetingWriter = (): MeetingWriter => ({ config, token, isSample, readOnly })
  const writeMeeting = (path: string, html: string, commitMessage: string) => writeMeetingFile(meetingWriter(), path, html, commitMessage)
  // PIR-183, PIR-187: this PI's slide arrangement (pi-review/meetings/PI-<pi>/arrangement.json) — read by everyone who
  // opens the meeting; written through the queue (GIT-17: an arrangement saved by someone else since the deck was opened
  // is kept, mergeArrangementText). Only that path; never with the synthetic sample or a read-only token, never in View as,
  // never without "PI Review Meeting: conduct" — checked here (arrangementTarget, PM-49), as well as by saveArrangement.
  async function readMeetingArrangement(pi: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const path = arrangementPath(pi)
    if (!isArrangementPath(path)) throw new Error('Not a PI Review Meeting arrangement file.')
    return (await trackRead(siblingConfig(config, path), token)).text
  }
  // base (PIR-187, KB-180): the arrangement the deck was opened with (null: none was saved then).
  async function writeMeetingArrangement(pi: string, text: string, commitMessage: string, base?: string | null) {
    const { target, token: key } = arrangementTarget(meetingWriter(), pi)
    return queueText(target, key, text, commitMessage, { load: async () => (await import('./piMeetingArrange')).mergeArrangementText }, undefined, base)
  }
  // PIR-257, PIR-259: the team's actions of a PI (pi-review-testing/PI-<pi>.json) — read by everyone who builds or opens
  // the whole deck; written only to that path with the version read (the merge in saveNotes), through the one guard of
  // the meeting writers (PM-49: never with the sample or a read-only token, never in View as, only with the right).
  async function readMeetingActions(pi: string) {
    const path = notesPath(pi)
    if (!isNotesPath(path)) throw new Error('Not a file of the PI Review Meeting’s actions.')
    if (!config || !token) throw new Error('Connect Git storage first.')
    return readTextFile(siblingConfig(config, path), token)
  }
  const writeMeetingActions = (pi: string, text: string, sha: string | null, commitMessage: string) => writeActionsFile(meetingWriter(), pi, text, sha, commitMessage)
  // The PowerPoint templates — the Monthly pack's (monthly-pack-template.pptx, PCK-08) and the PI Review Meeting's
  // (pi-meeting-template.pptx, PIR-110): kept only in this private data repository, never in the app's source; read when
  // the deck is exported, replaced or removed from their Admin panel. One read and one queued write for both; the write
  // only to the file of its kind, with the same refusals as the meeting (read-only token, View as, the right: PM-49).
  const readTemplateFile = useCallback(async (file: string) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return readBinaryFile(siblingConfig(config, file), token)
  }, [config, token])
  async function writeTemplateFile(kind: 'meetingTemplate' | 'packTemplate', bytes: Uint8Array | null, commitMessage: string) {
    const result = await writeTemplateBytes(meetingWriter(), kind, bytes, commitMessage, (path, at, run) => { queued.current.add(path); return queue.current.enqueue(path, at, run) })
    return { ...result, commitUrl: result.commitUrl || historyUrl(result.target) }
  }
  const readPackTemplate = useCallback(() => readTemplateFile(packTemplateFile), [readTemplateFile])
  const writePackTemplate = (bytes: Uint8Array | null, commitMessage: string) => writeTemplateFile('packTemplate', bytes, commitMessage)
  const readMeetingTemplate = useCallback(() => readTemplateFile(meetingTemplateFile), [readTemplateFile])
  const writeMeetingTemplate = (bytes: Uint8Array | null, commitMessage: string) => writeTemplateFile('meetingTemplate', bytes, commitMessage)
  return { piReviewGit, listMeetings, readMeeting, writeMeeting, readMeetingArrangement, writeMeetingArrangement, readMeetingActions, writeMeetingActions, readPackTemplate, writePackTemplate, readMeetingTemplate, writeMeetingTemplate }
}
