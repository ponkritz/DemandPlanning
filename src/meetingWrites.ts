import { siblingConfig, writeTextFile, type Fetch, type GitConfig } from './gitStorage.ts'
import { retryTransient, writeQueuedBinary, saveStamp, type QueuedOutcome } from './gitSaveQueue.ts'
import { viewingAs } from './viewAs.ts'
import { arrangementPath, isArrangementPath, isMeetingPath, isNotesPath, meetingTemplateFile, notesPath } from './piMeetingFile.ts'
import { packTemplateFile } from './fileNames.ts'

// PIR-47, PIR-110, PIR-187, PCK-08 (PM-49, KB-190; SM-273, SM-430): the one guard of the PI Review Meeting writers in Git
// storage — the meeting file (HTML), the slide arrangement (arrangement.json) and the PowerPoint templates (the meeting's
// and the Monthly pack's). Every writer refuses, before anything is sent, in the same order: Git not connected, the
// synthetic sample data, View as, a read-only token, the access roles not read, the viewer without the file's right, a
// path that is not the file's own. The right is checked here (not only by the caller that shows the button): "PI Review
// Meeting: conduct" for the meeting and the arrangement, "PI Review: set up the review form" for the meeting template,
// "Monthly pack: setup" for the Monthly pack template. useAccess sets the viewer's rights (setMeetingWriteGuard). Fail
// closed (M08-013, M08-101; KB-271): until useAccess has read this Git storage's access.json nobody may — not from the
// copy cached in this browser, not after a failed read, not before the module is set. Pure apart from that guard: the
// Git calls take a fetch, so the tests reach the writers.
// PIR-259: and the team's actions of a PI (pi-review-testing/PI-<pi>.json), "PI Review Meeting: conduct" too.
export type MeetingWriteKind = 'meeting' | 'arrangement' | 'actions' | 'meetingTemplate' | 'packTemplate'
export const meetingWriteRights = { meeting: 'pireview.conduct', arrangement: 'pireview.conduct', actions: 'pireview.conduct', meetingTemplate: 'pireview.setup', packTemplate: 'pack.setup' } as const
const rightLabels: Record<MeetingWriteKind, string> = {
  meeting: 'PI Review Meeting: conduct', arrangement: 'PI Review Meeting: conduct', actions: 'PI Review Meeting: conduct',
  meetingTemplate: 'PI Review: set up the review form', packTemplate: 'Monthly pack: setup',
}
const fileLabels: Record<MeetingWriteKind, string> = { meeting: 'the PI Review Meeting', arrangement: 'the slide arrangement', actions: 'the team’s actions', meetingTemplate: 'the PI Review Meeting template', packTemplate: 'the Monthly pack template' }

let allowed: (right: string) => boolean = () => false
let rolesRead = false
// check: the viewer's rights; read: this Git storage's access.json was read (true only after a successful read of it).
export function setMeetingWriteGuard(check: (right: string) => boolean, read: boolean) { allowed = check; rolesRead = read }

export interface MeetingWriter { config: GitConfig | null; token: string; isSample: boolean; readOnly: boolean; fetchImpl?: Fetch }

// Why this writer must not write ('' when it may), the same list for all four files.
export function meetingWriteRefusal(writer: Pick<MeetingWriter, 'config' | 'token' | 'isSample' | 'readOnly'>, kind: MeetingWriteKind): string {
  if (!writer.config || !writer.token) return 'Connect Git storage first.'
  if (writer.isSample) return 'Synthetic sample data is loaded. Saving to Git is disabled.'
  const viewing = viewingAs()
  if (viewing) return `Read only while viewing as ${viewing}: nothing is saved to Azure DevOps or Git. Exit View as to make changes.`
  if (writer.readOnly) return 'Your Git token is read-only: it cannot save files.'
  if (!rolesRead) return `Not saved: the access roles (access.json) have not been read from Git storage, so nobody may save ${fileLabels[kind]} yet. Nothing was changed in Git.`
  if (!allowed(meetingWriteRights[kind])) return `Not saved: only the holders of “${rightLabels[kind]}” may save ${fileLabels[kind]} to Git. Nothing was changed in Git.`
  return ''
}
function checked(writer: MeetingWriter, kind: MeetingWriteKind) {
  const why = meetingWriteRefusal(writer, kind)
  if (why) throw new Error(why)
  return { config: writer.config!, token: writer.token }
}

// PIR-47: a built meeting (pi-review/meetings/PI-<pi>/….html) — only such a path.
export async function writeMeetingFile(writer: MeetingWriter, path: string, html: string, commitMessage: string) {
  const { config, token } = checked(writer, 'meeting')
  if (!isMeetingPath(path)) throw new Error('Not a PI Review Meeting file.')
  return writeTextFile(siblingConfig(config, path), token, html, null, commitMessage, writer.fetchImpl)
}

// PIR-183, PIR-187: the target of this PI's arrangement, after the guard; the queued write itself stays in Git storage
// (useGitStorage queueText: it keeps a newer arrangement).
export function arrangementTarget(writer: MeetingWriter, pi: string): { target: GitConfig; token: string } {
  const { config, token } = checked(writer, 'arrangement')
  const path = arrangementPath(pi)
  if (!isArrangementPath(path)) throw new Error('Not a PI Review Meeting arrangement file.')
  return { target: siblingConfig(config, path), token }
}

// PIR-259: the team's actions of a PI — only that path; written with the version read (saveNotes merges and retries).
export async function writeActionsFile(writer: MeetingWriter, pi: string, text: string, sha: string | null, commitMessage: string) {
  const { config, token } = checked(writer, 'actions')
  const path = notesPath(pi)
  if (!isNotesPath(path)) throw new Error('Not a file of the PI Review Meeting’s actions.')
  return writeTextFile(siblingConfig(config, path), token, text, sha, commitMessage, writer.fetchImpl)
}

// PIR-110, PCK-08: a template — only the file of its kind (pi-meeting-template.pptx, monthly-pack-template.pptx), never
// another path; bytes null removes it. enqueue: Git storage's save queue (GIT-17: a newer template is kept).
export type Enqueue = (path: string, at: string, run: () => Promise<QueuedOutcome>) => Promise<QueuedOutcome>
export const templateFileOf = (kind: 'meetingTemplate' | 'packTemplate') => kind === 'meetingTemplate' ? meetingTemplateFile : packTemplateFile
export async function writeTemplateBytes(writer: MeetingWriter, kind: 'meetingTemplate' | 'packTemplate', bytes: Uint8Array | null, commitMessage: string, enqueue: Enqueue = (_path, _at, run) => run()) {
  const { config, token } = checked(writer, kind)
  const target = siblingConfig(config, templateFileOf(kind)), at = saveStamp()
  const result = await enqueue(target.path, at, () => retryTransient(() => writeQueuedBinary(target, token, { bytes, at, message: commitMessage }, writer.fetchImpl), target.path, bytes?.length ?? 0))
  return { ...result, target }
}
