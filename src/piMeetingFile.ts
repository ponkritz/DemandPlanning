// PIR-47 Where a PI Review Meeting (src/piMeeting.ts) is kept in the Git data repository, and the only paths that are read
// or written there. Small and without dependencies, so Git storage (useGitStorage) can check a path without loading the
// presentation builder.
// PIR-47: pi-review/meetings/PI-<pi>/PI-Review-Meeting-PI-<pi>-<yyyy-mm-dd-hhmm>.html in the Git data repository (next to
// the planning data), the time in the builder's time zone; "-2", "-3" … when that minute is taken.
export const meetingsFolder = 'pi-review/meetings'
// PIR-110: the meeting's PowerPoint template, kept only in Storage next to the data file (piMeetingPptx.ts).
export const meetingTemplateFile = 'pi-meeting-template.pptx'
// PM-16 (KB-182): trimmed after cutting to 40 characters, so a long name never ends in "-" or "." (a path every save and
// read refused). Different names whose letters are replaced alike still share a folder (LIM-324).
export const piSlug = (pi: string) => (pi.replace(/^PI[\s._-]*/i, '').replace(/[^A-Za-z0-9.]+/g, '-').replace(/\.{2,}/g, '.').replace(/^[-.]+/, '').slice(0, 40).replace(/[-.]+$/, '')) || 'PI'
export const meetingFolder = (pi: string) => `${meetingsFolder}/PI-${piSlug(pi)}`
const two = (value: number) => String(value).padStart(2, '0')
export const meetingStamp = (at: Date) => `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}`
export const meetingFileName = (pi: string, at: Date, taken: readonly string[] = []) => {
  const base = `PI-Review-Meeting-PI-${piSlug(pi)}-${meetingStamp(at)}`
  for (let index = 1; ; index += 1) { const name = `${base}${index > 1 ? `-${index}` : ''}.html`; if (!taken.includes(name)) return name }
}
export const meetingPath = (pi: string, at: Date, taken: readonly string[] = []) => `${meetingFolder(pi)}/${meetingFileName(pi, at, taken)}`
// PM-23: what the list of saved meetings is read for — the repository and branch as well as the
// PI's folder, so connecting another repository or branch (same PI) reads the list again; the round (↻ Refresh, a save)
// follows the "#".
export const savedMeetingsKey = (folder: string, repository?: { owner: string; repo: string; branch: string } | null) => `${repository ? `${repository.owner}/${repository.repo}@${repository.branch}` : ''}|${folder}#`
const pathPattern = /^pi-review\/meetings\/PI-([A-Za-z0-9](?:[A-Za-z0-9.-]{0,38}[A-Za-z0-9])?)\/PI-Review-Meeting-PI-([A-Za-z0-9.-]{1,40})-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(?:-(\d{1,3}))?\.html$/
// Only such a path is read or written (no "..", no other folder or file type).
export const isMeetingPath = (path: string) => { const found = pathPattern.exec(path); return Boolean(found && found[1] === found[2] && !path.includes('..')) }
// The time a saved meeting was built, from its file name (the builder's local time), for the list.
export function meetingBuiltOf(path: string): string {
  const found = pathPattern.exec(path)
  return found ? `${found[3]}-${found[4]}-${found[5]} ${found[6]}:${found[7]}` : ''
}
// PIR-47: the largest file kept in Git (larger ones are downloaded only).
export const maxMeetingBytes = 5 * 1024 * 1024
export const meetingBytes = (html: string) => new TextEncoder().encode(html).length

// PIR-183: this PI's slide arrangement (Conduct), next to its saved meetings: pi-review/meetings/PI-<pi>/arrangement.json.
// Only such a path is read or written (no "..").
export const arrangementFile = 'arrangement.json'
export const arrangementPath = (pi: string) => `${meetingFolder(pi)}/${arrangementFile}`
export const isArrangementPath = (path: string) => /^pi-review\/meetings\/PI-[A-Za-z0-9](?:[A-Za-z0-9.-]{0,38}[A-Za-z0-9])?\/arrangement\.json$/.test(path) && !path.includes('..')
// PIR-257: the team's actions of a PI (the retired preview's path, kept so no file moves, LIM-575) — only this pattern.
export const notesFolder = 'pi-review-testing'
export const notesPath = (pi: string) => `${notesFolder}/PI-${piSlug(pi)}.json`
export const isNotesPath = (path: string) => /^pi-review-testing\/PI-[A-Za-z0-9](?:[A-Za-z0-9.-]{0,38}[A-Za-z0-9])?\.json$/.test(path) && !path.includes('..')
