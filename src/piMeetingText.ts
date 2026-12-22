// PIR-43 Safe text for the PI Review Meeting file, shared by the slide makers (piMeeting.ts, piMeetingExec.ts): every
// value goes through `text()` — e-mail addresses and identity ids are taken out and the rest HTML-escaped — so comment
// text from Azure DevOps can never become markup or script; people by their display name only.
import { escapeHtml } from './standaloneHtml.ts'
import { formatInteger } from './format.ts'

// PIR-43: no e-mail address and no identity id (a GUID, also as "@<GUID>") reaches the file; then HTML-escaped.
const emailPattern = /[^\s@<>()[\]"',;:]+@[^\s@<>()[\]"',;:]+\.[A-Za-z]{2,}/g
const identityPattern = /@?<?\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b>?/gi
export const scrub = (value: unknown) => String(value ?? '').replace(identityPattern, '[id]').replace(emailPattern, '[email]')
export const text = (value: unknown) => escapeHtml(scrub(value))
// A person: the display name only ("Rita Gomez <rita@…>" → "Rita Gomez"); "Unknown" when nothing is left.
export const unknown = 'Unknown'
export const displayName = (value: unknown) => { const name = scrub(String(value ?? '').replace(/<[^>]*>/g, ' ')).replace(/\[email\]|\[id\]/g, ' ').replace(/\s+/g, ' ').trim(); return name || unknown }
export const lines = (value: string) => value.split(/\r?\n/).map((line) => line.trim().replace(/^(?:[-*•+–◦▪]|\d{1,2}[.)])[ \t]+(?=\S)/, '')).filter(Boolean)
export const plural = (count: number, word: string, many = `${word}s`) => `${formatInteger(count)} ${count === 1 ? word : many}`
// PIR-64: how long lists and texts split over slides is worked out from the 16:9 canvas (piMeetingLayout.ts).
// PIR-99: a Feature's person as the meeting groups by it — the Assigned To's display name, "Unassigned" when empty; people
// in name order (letter case ignored), "Unassigned" last.
export const unassigned = 'Unassigned'
// PM-19: an Assigned To that is only an e-mail address (or an identity id) is "Unknown" —
// nothing derived from an e-mail address reaches the file (PIR-43); such people share one "Unknown" section (LIM-351).
export const assigneeOf = (value: string | undefined) => value?.trim() ? displayName(value) : unassigned
// PIR-207: the Assigned To of a Feature on the risk slides (Repeat carry-overs, Long-running Features) — the display name
// only, never the e-mail (as PIR-68): '' when none, or when what is left is only an e-mail address or an identity id
// (the slide shows "—").
export const assignedName = (value: string | undefined) => { if (!value?.trim()) return ''; const name = displayName(value); return name === unknown ? '' : name }
export const comparePeople = (a: string, b: string) => Number(a === unassigned) - Number(b === unassigned) || a.localeCompare(b, undefined, { sensitivity: 'base' }) || a.localeCompare(b)
// PIR-102, PIR-240: a work item carries a tag — its System.Tags split on ";", each trimmed, letter case ignored; compared
// as text (never as a pattern). An empty tag matches nothing.
export const hasTag = (tags: string | undefined, tag: string) => { const wanted = tag.trim().toLowerCase(); return Boolean(wanted) && (tags ?? '').split(';').some((entry) => entry.trim().toLowerCase() === wanted) }
// PIR-296: an Epic with its ID — "#110 Audits" ("#110" without a name), the name alone without an ID, else none ("No Epic").
export const epicWithId = (id: number | undefined, name: string | undefined, none = 'No Epic') => id != null ? (name?.trim() ? `#${id} ${name.trim()}` : `#${id}`) : name?.trim() || none
