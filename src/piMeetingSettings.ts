// PIR-51…PIR-62 The settings of the PI Review Meeting presentation, kept with the PI Review
// form setup in Git (pi-review-form.json, `meeting`; schema 2 — a file without them, schema 1, still loads with the
// defaults below) and edited in Admin → PI Review setup → Meeting presentation by the holders of
// "PI Review: set up the review form" (others read only):
// - the release-based streams whose releases and long-running Features the meeting shows (none ticked by default);
// - "Long-running after (months)" (PIR-85): a number of calendar months per Epic of those streams, and a default for
//   the others (6). Saved as meeting.longRunningMonths / longRunningMonthsDefault; the PI-based values of PIR-57
//   (meeting.longRunning / longRunningDefault) are not converted: a file holding them loads with the defaults and says
//   so (oldPiLimits), and they are dropped at the next save. The file stays schema 2 (an older app refuses any other
//   schema; it ignores the new keys and keeps its own PI default);
// - PIR-206 "Repeat carry-overs: at least (PIs in a row)" (meeting.repeatCarryPis, 2…8, default 2): a Feature of the PI is
//   on the Repeat carry-overs slide when it was carried forward in at least this many PIs in a row (or is long-running);
//   PIR-239, PIR-240: only the Features of the Epics that count (meeting.repeatEpics, [] = all) and not carrying the tag
//   meeting.repeatSkipTag ('' = none);
// - the title slide (Title, Subtitle) and the footer text, with the placeholders {PI} {date} {time} {builtBy} {team};
// - the accent colour (#rrggbb, refused when its contrast with white is below WCAG AA 4.5:1) and a light or dark title
//   slide (dark: the accent fills the title slide with white text — the same contrast check);
// - the order of the Epics on every per-Epic slide: Epic ID (ascending, the default) or Number of Features (most first);
// - PIR-86…PIR-90, PIR-96 the groups (meeting.teams, the stored key:
//   [{ name, short?, epics: [Epic IDs] }], in the order they present) and the Agenda sentence (meeting.agenda, with the
//   placeholders): a Feature belongs to the group of its Epic, an Epic to at most one group. PIR-97: the built-in General /
//   Misc group (meeting.general: { name?, epics? }) — its name (default "General / Misc") and the Epics ticked for it; it
//   also holds every Feature whose Epic is in no group, and is always last. No groups (the default): no Agenda slide, no
//   Features per group slide and no group sections. Read tolerantly: a malformed group (or General /
//   Misc, or the Agenda sentence) is left out with a note (teamNotes, never written), never refused; the next save writes
//   only the good ones. Still schema 2 (an older app ignores the new keys).
// - PIR-100 the background colours of the discussion points — Learnings (default light green) and Struggles (default light
//   red) — each #rrggbb with a contrast of at least 4.5:1 for the slide text (deckText); a colour of the file that fails is
//   left out with a note (colourNotes, never written) and the default used; only the validated, lower-case value ever
//   reaches the file's styles.
// - PIR-104 the title page: Org name, PI name and number (default "PI {PI}"), QMS, Author,
//   Dept and Date (default "{date}"), each one line with the placeholders, an empty one left out of the slide. While none of
//   them is in use (usesTitlePage: Org name, QMS, Author and Dept empty, PI name and Date empty or their defaults — every
//   file written before) the title slide shows the Title and Subtitle. PIR-105: the footer text is the optional
//   centre text of the footer (default empty; a footer text saved in the file stays shown).
// - PIR-106, PIR-107 the order of the slide kinds and the hidden ones (piMeetingSlides.ts; meeting.slideOrder,
//   meeting.hiddenSlides), read tolerantly.
// - PIR-272 "Show the counts on group dividers" (meeting.groupDividerCounts, off by default): the four counts on the group
//   dividers of PIR-270. Written only when ticked; a value that is not true / false takes the default with a note.
// Pure: nothing here touches the DOM, Git or the network.
import { defaultHiddenSlides, defaultSlideOrder, readSlides, type SlideKind } from './piMeetingSlides.ts'
import { sameStream } from './streams.ts'

export type EpicOrder = 'id' | 'features'
export type TitleTheme = 'light' | 'dark'
export interface MeetingSettings {
  streams: string[]
  longRunningMonthsDefault: number
  // Epic ID (as text) → N months.
  longRunningMonths: Record<string, number>
  // PIR-206: the Repeat carry-overs slide lists a Feature carried forward in at least this many PIs in a row (2…8).
  repeatCarryPis: number
  // PIR-239: the Epics whose Features count for Repeat carry-overs (IDs, sorted, each once; [] = all Epics).
  repeatEpics: number[]
  // PIR-240: a Feature carrying this Azure DevOps tag is left out of Repeat carry-overs ('' = none).
  repeatSkipTag: string
  epicOrder: EpicOrder
  title: string
  subtitle: string
  footer: string
  team: string
  accent: string
  titleTheme: TitleTheme
  // PIR-85: the file still held the PI-based long-running limits of PIR-57 (not used; set the months again). Never written.
  oldPiLimits?: boolean
  // PIR-86, PIR-96: the groups in the order they present (none: no Agenda slide, no group sections). Stored as `teams`.
  teams: MeetingGroup[]
  // PIR-97: the built-in General / Misc group — its name and the Epics ticked for it (always last).
  general: GeneralGroup
  // PIR-87: the sentence of the Agenda slide, with the placeholders.
  agenda: string
  // PIR-100: the background colours of the Learnings and the Struggles on the slides (#rrggbb).
  learningsColour: string
  strugglesColour: string
  // PIR-90: the groups (General / Misc, the Agenda sentence) of the file that were left out, and why. Never written.
  teamNotes?: string[]
  // PIR-100: the colours of the file that were left out (the default used), and why. Never written.
  colourNotes?: string[]
  // PIR-104: the title page — each one line with the placeholders; empty: left out of the slide.
  orgName: string
  piTitle: string
  qms: string
  author: string
  dept: string
  titleDate: string
  // PIR-106: the slide kinds in the order the deck shows them (the Title first) and the hidden ones.
  slideOrder: SlideKind[]
  hiddenSlides: SlideKind[]
  // PIR-272: the four counts on the group dividers (PIR-271); off by default. Optional: an older settings object is off.
  groupDividerCounts?: boolean
  // PIR-107: why the file's slide order or hidden slides were not used. Never written.
  slideNotes?: string[]
  // PIR-58 (PM-59): the other values of the file that could not be used (the default used), and why.
  // Never written.
  fieldNotes?: string[]
}
// PIR-86, PIR-96: a group — its name, an optional short name ("PLS") and its Epics (IDs; each Epic in one group only).
export interface MeetingGroup { name: string; short: string; epics: number[] }
// PIR-97: General / Misc — a name and the Epics ticked for it (none is fine: it still holds the Features of no group).
// PIR-275, PIR-277: include — General / Misc is part of the PI Review Meeting (only when true; missing or any other value = not included).
export interface GeneralGroup { name: string; epics: number[]; include?: boolean }
export const meetingPlaceholders = ['{PI}', '{date}', '{time}', '{builtBy}', '{team}'] as const
export const defaultLongRunning = 6
export const maxLongRunning = 120
// PIR-206: the bounds and the default of "Repeat carry-overs: at least (PIs in a row)" (2: the rule before PIR-206).
export const minRepeatCarryPis = 2, maxRepeatCarryPis = 8, defaultRepeatCarryPis = 2
// PIR-206: the value of a settings object (an older meeting or settings object without it: the default).
// PIR-239, PIR-240: the limits of the Epics that count and of the tag that leaves a Feature out.
export const maxRepeatEpics = 200, maxRepeatSkipTag = 100
export const repeatCarryPisOf = (settings: Partial<Pick<MeetingSettings, 'repeatCarryPis'>> | undefined) => { const value = settings?.repeatCarryPis; return Number.isInteger(value) && value! >= minRepeatCarryPis && value! <= maxRepeatCarryPis ? value! : defaultRepeatCarryPis }
export const defaultAccent = '#0b5394'
export const maxTitle = 120, maxSubtitle = 200, maxFooter = 160, maxTeam = 60, maxStreams = 40, maxLongRunningEpics = 200
// PIR-104: the length caps of the title-page fields (one constant each) and the defaults of PI name and Date.
export const maxOrgName = 80, maxPiTitle = 80, maxQms = 120, maxAuthor = 80, maxDept = 80, maxTitleDate = 40
export const defaultPiTitle = 'PI {PI}', defaultTitleDate = '{date}'
// PIR-86, PIR-87: the groups' limits and the default Agenda sentence.
export const maxGroups = 20, maxGroupName = 60, maxShortName = 12, maxGroupEpics = 50, maxAgenda = 200
export const defaultAgenda = 'The following teams will present the Features they have been working on during PI {PI}'
// PIR-97: the default name of the built-in group.
export const defaultGeneralName = 'General / Misc'
// PIR-100: the slide text colour the discussion colours are checked against, and their defaults (light green, light red;
// both about 14:1 with the text).
export const deckText = '#1b2430'
export const defaultLearningsColour = '#e8f5e9', defaultStrugglesColour = '#fdecea'
export const defaultMeetingSettings = (): MeetingSettings => ({
  streams: [], longRunningMonthsDefault: defaultLongRunning, longRunningMonths: {}, repeatCarryPis: defaultRepeatCarryPis, repeatEpics: [], repeatSkipTag: '', epicOrder: 'id',
  title: 'PI Review Meeting — PI {PI}', subtitle: 'Built {date}, {time} by {builtBy}', footer: '', team: '',
  accent: defaultAccent, titleTheme: 'light', teams: [], general: { name: defaultGeneralName, epics: [] }, agenda: defaultAgenda,
  learningsColour: defaultLearningsColour, strugglesColour: defaultStrugglesColour,
  orgName: '', piTitle: defaultPiTitle, qms: '', author: '', dept: '', titleDate: defaultTitleDate,
  // PIR-203: Sections per person hidden by default (a setup never saved); a saved setup keeps its own list.
  slideOrder: [...defaultSlideOrder], hiddenSlides: [...defaultHiddenSlides],
  // PIR-272: no counts on the group dividers by default.
  groupDividerCounts: false,
})
// PIR-104: the title-page fields in the order the title slide shows them (Org name above the PI name).
export const titlePageFields = [
  { key: 'orgName', label: 'Org name', max: maxOrgName },
  { key: 'piTitle', label: 'PI name and number', max: maxPiTitle },
  { key: 'qms', label: 'QMS', max: maxQms },
  { key: 'author', label: 'Author', max: maxAuthor },
  { key: 'dept', label: 'Dept', max: maxDept },
  { key: 'titleDate', label: 'Date', max: maxTitleDate },
] as const
export type TitlePageKey = typeof titlePageFields[number]['key']
// PIR-104: the title page is in use when Org name, QMS, Author or Dept holds a text, or PI name and number or Date holds
// a text other than its default; otherwise (every file written before, and a new setup until it is edited) the title
// slide shows the Title and Subtitle.
export function usesTitlePage(settings: Partial<Pick<MeetingSettings, TitlePageKey>> | undefined): boolean {
  if (!settings) return false
  const filled = (value: string | undefined) => Boolean(value?.trim())
  return filled(settings.orgName) || filled(settings.qms) || filled(settings.author) || filled(settings.dept)
    || (filled(settings.piTitle) && settings.piTitle!.trim() !== defaultPiTitle) || (filled(settings.titleDate) && settings.titleDate!.trim() !== defaultTitleDate)
}
// PIR-86: how a group is named on the Agenda slide and its divider: "Name (SHORT)" with a short name, else the name.
// PIR-86, PIR-88, PIR-97 (PIR-235): the one rule that puts a Feature in a group — by the group of its Epic (an Epic counts
// in the first group that lists it); the rest (an Epic ticked for General / Misc, an Epic in no group, no Epic) goes to
// General / Misc. Shared by the deck (groupSections) and the confirmation before the build (piMeetingConfirm.ts).
export function groupedBy<T>(groups: readonly MeetingGroup[], list: readonly T[], epicOf: (entry: T) => number | undefined): { groups: T[][]; rest: T[] } {
  const groupOf = new Map<number, number>()
  groups.forEach((group, at) => { for (const epic of group.epics) if (!groupOf.has(epic)) groupOf.set(epic, at) })
  const out: T[][] = groups.map(() => []), rest: T[] = []
  for (const entry of list) { const epic = epicOf(entry), at = epic != null ? groupOf.get(epic) : undefined; if (at === undefined) rest.push(entry); else out[at].push(entry) }
  return { groups: out, rest }
}
// PIR-275…PIR-278: the one rule that leaves General / Misc out of the meeting — with groups and the tick box off, the
// Features that fall in General / Misc (groupedBy's rest) are left out of the deck: kept is the rest of the list in its
// order, left what was left out. Without groups, or with General / Misc included, nothing is left out.
export function leaveOutGeneral<T>(settings: Pick<MeetingSettings, 'teams' | 'general'> | undefined, list: readonly T[], epicOf: (entry: T) => number | undefined): { kept: T[]; left: T[] } {
  if (!settings?.teams.length || settings.general?.include === true) return { kept: [...list], left: [] }
  const left = new Set(groupedBy(settings.teams, list, epicOf).rest)
  return { kept: list.filter((entry) => !left.has(entry)), left: [...left] }
}
export const groupLabel = (group: Pick<MeetingGroup, 'name' | 'short'>) => group.short ? `${group.name} (${group.short})` : group.name
export const epicOrderLabel: Record<EpicOrder, string> = { id: 'Epic ID (ascending)', features: 'Number of Features (most first)' }

// ---- WCAG AA contrast ----
export const isHexColour = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
const channel = (hex: string, at: number) => { const value = parseInt(hex.slice(at, at + 2), 16) / 255; return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4 }
export const luminance = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5)
export function contrastRatio(a: string, b: string) { const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x); return Math.round((high + 0.05) / (low + 0.05) * 100) / 100 }
export const minContrast = 4.5
// Why the colour choice is refused ('' when it is fine): the accent is text on white on every slide, and with a dark
// title slide also its background under white text — both need 4.5:1 (WCAG AA, normal text).
export function colourProblem(accent: string, theme: TitleTheme): string {
  if (!isHexColour(accent)) return `Accent colour: “${accent}” is not a colour written #rrggbb.`
  const ratio = contrastRatio(accent, '#ffffff')
  if (ratio < minContrast) return `Accent colour ${accent.toLowerCase()}: its contrast with white is ${ratio.toFixed(2)}:1, below the ${minContrast}:1 of WCAG AA — ${theme === 'dark' ? 'the white title on the dark title slide and ' : ''}the headings on white would be hard to read. Choose a darker colour.`
  return ''
}

// PIR-100: why a discussion colour is refused ('' when it is fine): #rrggbb, and the slide text on it at least 4.5:1.
export function discussionColourProblem(label: string, colour: string): string {
  if (!isHexColour(colour)) return `${label}: “${colour}” is not a colour written #rrggbb.`
  const ratio = contrastRatio(colour, deckText)
  if (ratio < minContrast) return `${label} ${colour.toLowerCase()}: the slide text (${deckText}) on it has a contrast of ${ratio.toFixed(2)}:1, below the ${minContrast}:1 of WCAG AA — the points would be hard to read. Choose a lighter colour.`
  return ''
}
// PIR-100: the colour written into the file's styles — only a validated #rrggbb (lower case), else the default.
export const safeDiscussionColour = (colour: unknown, fallback: string) => typeof colour === 'string' && isHexColour(colour) && contrastRatio(colour, deckText) >= minContrast ? colour.toLowerCase() : fallback

// ---- placeholders ----
export interface MeetingValues { pi: string; date: string; time: string; builtBy: string; team: string }
// {PI}: the PI's number ("PI 26.4" → "26.4"; a name without "PI " stays whole).
export const piNumber = (pi: string) => pi.trim().replace(/^PI\s+/i, '') || pi.trim()
// The text with its placeholders filled (plain text — escaped where it is written into the file).
export function fillPlaceholders(template: string, values: MeetingValues): string {
  const map: Record<string, string> = { '{PI}': piNumber(values.pi), '{date}': values.date, '{time}': values.time, '{builtBy}': values.builtBy, '{team}': values.team }
  return template.replace(/\{(?:PI|date|time|builtBy|team)\}/g, (found) => map[found] ?? found).replace(/\s+/g, ' ').trim()
}
const unknownPlaceholders = (text: string) => [...text.matchAll(/\{[^{}]*\}/g)].map((found) => found[0]).filter((found) => !(meetingPlaceholders as readonly string[]).includes(found))

// ---- problems, parse, serialize ----
const isCount = (value: unknown, max = maxLongRunning): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max
export function meetingSettingsProblems(settings: MeetingSettings): string[] {
  const problems: string[] = []
  const line = (label: string, text: string, max: number, required = false) => {
    if (required && !text.trim()) problems.push(`${label}: enter a text.`)
    if (text.length > max) problems.push(`${label} is longer than ${max} characters.`)
    if (/[\r\n]/.test(text)) problems.push(`${label} is one line.`)
    const unknown = unknownPlaceholders(text)
    if (unknown.length) problems.push(`${label}: ${unknown.join(', ')} is not a placeholder (use ${meetingPlaceholders.join(' ')}).`)
  }
  line('Title', settings.title, maxTitle, true)
  line('Subtitle', settings.subtitle, maxSubtitle)
  line('Footer text', settings.footer, maxFooter)
  for (const field of titlePageFields) line(field.label, settings[field.key] ?? '', field.max)
  if (settings.team.length > maxTeam || /[\r\n{}]/.test(settings.team)) problems.push(`Team name: one line of at most ${maxTeam} characters, without { }.`)
  const colour = colourProblem(settings.accent, settings.titleTheme)
  if (colour) problems.push(colour)
  if (settings.titleTheme !== 'light' && settings.titleTheme !== 'dark') problems.push('Title slide: light or dark.')
  if (settings.epicOrder !== 'id' && settings.epicOrder !== 'features') problems.push('Order Epics by: Epic ID or Number of Features.')
  if (settings.streams.length > maxStreams) problems.push(`At most ${maxStreams} release-based streams.`)
  if (!isCount(settings.longRunningMonthsDefault)) problems.push(`Long-running after (months), default: a whole number from 1 to ${maxLongRunning}.`)
  const repeat = settings.repeatCarryPis ?? defaultRepeatCarryPis
  if (!Number.isInteger(repeat) || repeat < minRepeatCarryPis || repeat > maxRepeatCarryPis) problems.push(`Repeat carry-overs, at least (PIs in a row): a whole number from ${minRepeatCarryPis} to ${maxRepeatCarryPis}.`)
  // PIR-239, PIR-240 (SM-657): Epic IDs as whole numbers, each once; the tag one line without ";" or control characters.
  const repeatEpics = settings.repeatEpics ?? []
  if (repeatEpics.length > maxRepeatEpics) problems.push(`Epics that count for Repeat carry-overs: at most ${maxRepeatEpics} Epics.`)
  const badEpic = repeatEpics.find((epic) => !Number.isInteger(epic) || epic < 1 || epic > 999999999)
  if (badEpic !== undefined) problems.push(`Epics that count for Repeat carry-overs: “${String(badEpic).slice(0, 20)}” is not an Epic ID.`)
  else if (new Set(repeatEpics).size !== repeatEpics.length) problems.push('Epics that count for Repeat carry-overs: an Epic is listed twice.')
  const skipTag = settings.repeatSkipTag ?? ''
  if (skipTag.length > maxRepeatSkipTag || /[;\p{Cc}]/u.test(skipTag)) problems.push(`Leave out of Repeat carry-overs (tag): one line of at most ${maxRepeatSkipTag} characters, without “;”.`)
  const epics = Object.entries(settings.longRunningMonths)
  if (epics.length > maxLongRunningEpics) problems.push(`Long-running after (months): at most ${maxLongRunningEpics} Epics.`)
  for (const [epic, count] of epics) {
    if (!/^\d{1,9}$/.test(epic)) problems.push(`Long-running after (months): “${epic}” is not an Epic ID.`)
    else if (!isCount(count)) problems.push(`Long-running after (months), Epic #${epic}: a whole number from 1 to ${maxLongRunning}.`)
  }
  line('Agenda sentence', settings.agenda, maxAgenda)
  problems.push(...groupsProblems(settings.teams, settings.general))
  for (const [label, colour] of [['Learnings colour', settings.learningsColour], ['Struggles colour', settings.strugglesColour]] as const) { const problem = discussionColourProblem(label, colour); if (problem) problems.push(problem) }
  return problems
}
// PIR-86: what is wrong with one group ('' when it is fine) — taken: the Epic IDs of the groups before it (an Epic belongs
// to one group only); names: their names in lower case (each name once). PIR-97: generalProblem — General / Misc (no short
// name, no Epic needed).
const nameProblem = (name: string) => !name ? 'Group name: enter a name.' : name.length > maxGroupName || /[\r\n{}]/.test(name) ? `Group name “${name.slice(0, maxGroupName)}”: one line of at most ${maxGroupName} characters, without { }.` : ''
const epicsProblem = (name: string, epics: readonly number[], taken: ReadonlySet<number>, required: boolean) => {
  if (required && !epics.length) return `${name}: choose at least one Epic.`
  if (epics.length > maxGroupEpics) return `${name}: at most ${maxGroupEpics} Epics.`
  const bad = epics.find((epic) => !Number.isInteger(epic) || epic < 1 || epic > 999999999)
  if (bad !== undefined) return `${name}: “${bad}” is not an Epic ID.`
  if (new Set(epics).size !== epics.length) return `${name}: an Epic is listed twice.`
  const used = epics.find((epic) => taken.has(epic))
  if (used !== undefined) return `${name}: Epic #${used} already belongs to another group (an Epic belongs to one group only).`
  return ''
}
export function groupProblem(group: MeetingGroup, taken: ReadonlySet<number> = new Set(), names: ReadonlySet<string> = new Set()): string {
  const name = group.name.trim()
  const named = nameProblem(name)
  if (named) return named
  if (names.has(name.toLowerCase())) return `Group name “${name}” is used twice.`
  if (group.short.length > maxShortName || /[\r\n{}()]/.test(group.short)) return `${name}: the short name is one line of at most ${maxShortName} characters, without { } ( ).`
  return epicsProblem(name, group.epics, taken, true)
}
// PIR-97: what is wrong with General / Misc — taken: the Epics of the groups; names: theirs.
export function generalProblem(general: GeneralGroup, taken: ReadonlySet<number> = new Set(), names: ReadonlySet<string> = new Set()): string {
  const name = general.name.trim()
  const named = nameProblem(name)
  if (named) return named.replace('Group name', 'General / Misc name')
  if (names.has(name.toLowerCase())) return `Group name “${name}” is used twice (General / Misc and a group).`
  return epicsProblem(name, general.epics, taken, false)
}
export function groupsProblems(groups: readonly MeetingGroup[], general?: GeneralGroup): string[] {
  const problems: string[] = [], taken = new Set<number>(), names = new Set<string>()
  if (groups.length > maxGroups) problems.push(`At most ${maxGroups} groups.`)
  for (const group of groups) {
    const problem = groupProblem(group, taken, names)
    if (problem) problems.push(problem)
    for (const epic of group.epics) taken.add(epic)
    names.add(group.name.trim().toLowerCase())
  }
  const problem = general ? generalProblem(general, taken, names) : ''
  if (problem) problems.push(problem)
  return problems
}
// PIR-90: the tolerant reader of meeting.teams (the groups) — every group that can be used, in the file's order, and a
// note for each entry left out (not an object, no name, a bad short name, no or bad Epics, an Epic of an earlier group, a
// name used twice, more than the limit). Never throws.
export function readGroups(value: unknown): { teams: MeetingGroup[]; notes: string[] } {
  if (value === undefined) return { teams: [], notes: [] }
  if (!Array.isArray(value)) return { teams: [], notes: ['Groups: not a list — left out.'] }
  const teams: MeetingGroup[] = [], notes: string[] = [], taken = new Set<number>(), names = new Set<string>()
  value.forEach((entry: unknown, at) => {
    const where = `Group ${at + 1}`
    const input = record(entry)
    if (!input) { notes.push(`${where}: not a group — left out.`); return }
    if (typeof input.name !== 'string' || !input.name.trim()) { notes.push(`${where}: no name — left out.`); return }
    const called = `${where} (${input.name.trim().slice(0, maxGroupName)})`
    if (input.short !== undefined && typeof input.short !== 'string') { notes.push(`${called}: the short name is not a text — left out.`); return }
    if (!Array.isArray(input.epics)) { notes.push(`${called}: no list of Epics — left out.`); return }
    if (teams.length >= maxGroups) { notes.push(`${called}: more than ${maxGroups} groups — left out.`); return }
    const group: MeetingGroup = { name: input.name.trim(), short: typeof input.short === 'string' ? input.short.trim() : '', epics: (input.epics as unknown[]).map((epic) => typeof epic === 'number' ? epic : NaN) }
    const problem = groupProblem(group, taken, names)
    if (problem) { notes.push(`${where}: ${problem.replace(/\.$/, '')} — left out.`); return }
    teams.push(group)
    for (const epic of group.epics) taken.add(epic)
    names.add(group.name.toLowerCase())
  })
  return { teams, notes }
}
// PIR-97: the tolerant reader of meeting.general — the default when missing; a malformed one is left out with a note.
export function readGeneral(value: unknown, groups: readonly MeetingGroup[]): { general: GeneralGroup; notes: string[] } {
  const base: GeneralGroup = { name: defaultGeneralName, epics: [] }
  if (value === undefined) return { general: base, notes: [] }
  const input = record(value)
  if (!input) return { general: base, notes: ['General / Misc: not an object — the default is used.'] }
  if (input.name !== undefined && typeof input.name !== 'string') return { general: base, notes: ['General / Misc: the name is not a text — the default is used.'] }
  if (input.epics !== undefined && !Array.isArray(input.epics)) return { general: base, notes: ['General / Misc: the Epics are not a list — the default is used.'] }
  const general: GeneralGroup = { name: typeof input.name === 'string' && input.name.trim() ? input.name.trim() : defaultGeneralName, epics: ((input.epics ?? []) as unknown[]).map((epic) => typeof epic === 'number' ? epic : NaN), ...(input.include === true ? { include: true } : {}) }
  // PIR-275: a value that is not true or false is read as "not included", with a note (the name and Epics stay).
  const includeNote = input.include !== undefined && typeof input.include !== 'boolean' ? ['General / Misc: “include” is not true or false — it is not included in the meeting.'] : []
  const problem = generalProblem(general, new Set(groups.flatMap((group) => group.epics)), new Set(groups.map((group) => group.name.toLowerCase())))
  return problem ? { general: base, notes: [`General / Misc: ${problem.replace(/\.$/, '')} — the default is used.`] } : { general, notes: includeNote }
}
// PIR-90: the one line while entries of the file were left out (shown in the panel and the pop-up until saved again).
export const groupNotesNote = (notes: readonly string[]) => `Not all of the groups saved in Git can be used — the meeting leaves out: ${notes.join(' ')} Save the groups to write only the ones shown.`
// PIR-107: the one line while the file's slide order or hidden slides could not be used.
export const slideNotesNote = (notes: readonly string[]) => `Not all of the slide setup saved in Git can be used: ${notes.join(' ')} Save the meeting presentation to write the slides shown.`
// PIR-100: the one line while a colour of the file was left out.
export const colourNotesNote = (notes: readonly string[]) => `Not all of the discussion colours saved in Git can be used: ${notes.join(' ')} Save the meeting presentation to write the colours shown.`
// PIR-58 (PM-59): the one line while other values of the file were left out.
export const fieldNotesNote = (notes: readonly string[]) => `Not all of the Meeting presentation settings saved in Git can be used: ${notes.join(' ')} Save the meeting presentation to write the values shown.`
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
// The reader of the `meeting` part (missing parts take the defaults). PIR-58 (PM-59): every value is
// read tolerantly — one that cannot be used takes its default with a note (fieldNotes), so one bad value (a hand-edited
// accent, a title that is too long) never refuses the whole pi-review-form.json and its review form.
export function parseMeetingSettings(value: unknown, file = 'pi-review-form.json'): MeetingSettings {
  const base = defaultMeetingSettings()
  if (value === undefined) return base
  const input = record(value)
  if (!input) return { ...base, fieldNotes: [`${file}: meeting is not an object — the defaults are used.`] }
  const fieldNotes: string[] = []
  const text = (key: keyof MeetingSettings) => { const found = input[key]; if (found === undefined) return base[key] as string; if (typeof found !== 'string') { fieldNotes.push(`meeting.${key} is not a text — the default is used.`); return base[key] as string } return found.trim() }
  let streams = input.streams === undefined ? [] : input.streams
  if (!Array.isArray(streams) || !streams.every((entry) => typeof entry === 'string')) { fieldNotes.push('The release-based streams are not a list of stream names — none is used.'); streams = [] }
  let longRunning = input.longRunningMonths === undefined ? {} : record(input.longRunningMonths)
  if (!longRunning) { fieldNotes.push('Long-running after (months) per Epic is not a map of Epic IDs to months — the default is used.'); longRunning = {} }
  // PIR-85: the PI-based limits of PIR-57 are not read (a number of PIs is not a number of months): the defaults apply.
  const oldPiLimits = input.longRunningDefault !== undefined || input.longRunning !== undefined
  // PIR-90: the groups, General / Misc and the Agenda sentence are read tolerantly — what cannot be used is left out with a
  // note.
  const { teams, notes } = readGroups(input.teams)
  const { general, notes: generalNotes } = readGeneral(input.general, teams)
  notes.push(...generalNotes)
  // PIR-100: the discussion colours — a colour that fails is left out with a note, the default used.
  const colourNotes: string[] = []
  const colourOf = (key: 'learningsColour' | 'strugglesColour', label: string) => {
    const found = input[key]
    if (found === undefined) return base[key]
    const problem = typeof found === 'string' ? discussionColourProblem(label, found.trim()) : `${label} is not a text.`
    if (problem) { colourNotes.push(`${problem.replace(/\.$/, '')} — the default ${base[key]} is used.`); return base[key] }
    return (found as string).trim().toLowerCase()
  }
  const learningsColour = colourOf('learningsColour', 'Learnings colour'), strugglesColour = colourOf('strugglesColour', 'Struggles colour')
  // PIR-107: the slide order and the hidden slides — tolerant (unknown kinds left out, missing ones at their place).
  const slides = readSlides(input.slideOrder, input.hiddenSlides)
  // PIR-272: true / false only; anything else is off, with a note.
  const groupDividerCounts = () => { const found = input.groupDividerCounts; if (found === undefined || typeof found === 'boolean') return found === true; fieldNotes.push('meeting.groupDividerCounts (Show the counts on group dividers) is not true or false — the default (off) is used.'); return false }
  let agenda = base.agenda
  if (typeof input.agenda === 'string') {
    const problems = meetingSettingsProblems({ ...base, agenda: input.agenda.trim() })
    if (problems.length) notes.push(`The Agenda sentence: ${problems.join(' ').replace(/\.$/, '')} — the default is used.`)
    else agenda = input.agenda.trim()
  } else if (input.agenda !== undefined) notes.push('The Agenda sentence is not a text — the default is used.')
  const read: MeetingSettings = {
    streams: [...new Set((streams as string[]).map((entry) => entry.trim()).filter(Boolean))],
    longRunningMonthsDefault: input.longRunningMonthsDefault === undefined ? base.longRunningMonthsDefault : input.longRunningMonthsDefault as number,
    longRunningMonths: Object.fromEntries(Object.entries(longRunning).map(([epic, count]) => [epic.trim(), count as number])),
    repeatCarryPis: input.repeatCarryPis === undefined ? base.repeatCarryPis : input.repeatCarryPis as number,
    // PIR-239: a list of whole numbers only (anything else fails the check below and takes the default); sorted, each once.
    repeatEpics: input.repeatEpics === undefined ? [] : Array.isArray(input.repeatEpics) ? [...new Set((input.repeatEpics as unknown[]).map((epic) => typeof epic === 'number' ? epic : NaN))].sort((a, b) => a - b) : [NaN],
    repeatSkipTag: text('repeatSkipTag'),
    epicOrder: (input.epicOrder ?? base.epicOrder) as EpicOrder,
    title: text('title'), subtitle: text('subtitle'), footer: text('footer'), team: text('team'),
    accent: text('accent').toLowerCase(), titleTheme: (input.titleTheme ?? base.titleTheme) as TitleTheme,
    teams, general, agenda, learningsColour, strugglesColour,
    orgName: text('orgName'), piTitle: text('piTitle'), qms: text('qms'), author: text('author'), dept: text('dept'), titleDate: text('titleDate'),
    slideOrder: slides.slideOrder, hiddenSlides: slides.hiddenSlides,
    groupDividerCounts: groupDividerCounts(),
    ...(slides.notes.length ? { slideNotes: slides.notes } : {}),
    ...(oldPiLimits ? { oldPiLimits: true } : {}),
    ...(notes.length ? { teamNotes: notes } : {}),
    ...(colourNotes.length ? { colourNotes } : {}),
  }
  // PM-59: each value checked on its own against the defaults (the accent with the title slide kept); one that fails takes
  // the default, with the reason. An Epic's long-running months that fail are left out one by one.
  const settings: MeetingSettings = { ...read }
  const baseline = { ...base, teams: read.teams, general: read.general, agenda: read.agenda, learningsColour: read.learningsColour, strugglesColour: read.strugglesColour, slideOrder: read.slideOrder, hiddenSlides: read.hiddenSlides }
  const known = new Set(meetingSettingsProblems(baseline))
  const problemsOf = (change: Partial<MeetingSettings>) => meetingSettingsProblems({ ...baseline, ...change }).filter((problem) => !known.has(problem))
  const own = Object.entries(read.longRunningMonths), kept = own.filter(([epic, count]) => !problemsOf({ longRunningMonths: { [epic]: count } }).length)
  if (kept.length < own.length) { fieldNotes.push(`Long-running after (months): ${own.length - kept.length} Epic${own.length - kept.length === 1 ? '' : 's'} without a valid Epic ID or a whole number from 1 to ${maxLongRunning} — the default is used for ${own.length - kept.length === 1 ? 'it' : 'them'}.`); settings.longRunningMonths = Object.fromEntries(kept) }
  const keys: (keyof MeetingSettings)[] = ['title', 'subtitle', 'footer', 'team', ...titlePageFields.map((field) => field.key), 'titleTheme', 'epicOrder', 'streams', 'longRunningMonthsDefault', 'longRunningMonths', 'repeatCarryPis', 'repeatEpics', 'repeatSkipTag', 'accent']
  for (const key of keys) {
    const problems = problemsOf(key === 'accent' ? { accent: settings.accent, titleTheme: settings.titleTheme } : { [key]: settings[key] })
    if (problems.length) { fieldNotes.push(`${problems.join(' ').replace(/\.$/, '')} — the default is used.`); Object.assign(settings, { [key]: key === 'longRunningMonths' ? {} : base[key] }) }
  }
  // Whatever still cannot be used together (none known): the defaults, with the reason — the file is never refused.
  const left = problemsOf(settings)
  if (left.length) return { ...base, slideOrder: read.slideOrder, hiddenSlides: read.hiddenSlides, fieldNotes: [...fieldNotes, `${left.join(' ').replace(/\.$/, '')} — the defaults are used.`] }
  return fieldNotes.length ? { ...settings, fieldNotes } : settings
}
// PIR-58 (PM-53): two saves of the meeting settings meanwhile merge key by key (as written in the
// file): each key of the side that changed it, the later save's where both did — so Edit groups…
// (groups, General / Misc) and Edit meeting presentation… (the other keys) saved at about the same time both survive.
export function mergeMeetingSettings(base: MeetingSettings | undefined, mine: MeetingSettings | undefined, theirs: MeetingSettings | undefined, mineLater: boolean): MeetingSettings | undefined {
  if (!mine && !theirs) return undefined
  // PIR-200: every value is written, so a side (or the common base) without meeting settings counts as the defaults.
  const written = (settings: MeetingSettings | undefined) => serializeMeetingSettings(settings ?? defaultMeetingSettings())
  const before = written(base), ours = written(mine), others = written(theirs), same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
  const out: Record<string, unknown> = {}
  for (const key of new Set([...Object.keys(before), ...Object.keys(ours), ...Object.keys(others)])) {
    const value = same(ours[key], others[key]) ? ours[key] : same(ours[key], before[key]) ? others[key] : same(others[key], before[key]) ? ours[key] : mineLater ? ours[key] : others[key]
    if (value !== undefined) out[key] = value
  }
  return parseMeetingSettings(out)
}
// PIR-85 (PM-18): tick or untick one release-based stream — the saved streams are kept as written
// (also one no longer in the stream list, or written in another case); a ticked stream is added once (letter case and
// spaces ignored), an unticked one removed.
export function tickStream(saved: readonly string[], name: string, ticked: boolean): string[] {
  const kept = saved.filter((entry) => !sameStream(entry, name))
  return ticked ? (kept.length < saved.length ? [...saved] : [...saved, name]) : kept
}
// PIR-200 (decision D7, LIM-340): every value that has a default is written, so a default changed in a later version
// does not change the deck of a team that saved its Meeting presentation. A value the settings object does not carry
// (written by an older version) is written as today's default. Lists that are empty by default (streams, the months
// per Epic, the groups, the Epics of General / Misc) are written only when they hold something.
export function serializeMeetingSettings(settings: MeetingSettings): Record<string, unknown> {
  const base = defaultMeetingSettings(), out: Record<string, unknown> = {}
  if (settings.streams.length) out.streams = [...settings.streams]
  out.longRunningMonthsDefault = settings.longRunningMonthsDefault
  if (Object.keys(settings.longRunningMonths).length) out.longRunningMonths = Object.fromEntries(Object.entries(settings.longRunningMonths).sort((a, b) => Number(a[0]) - Number(b[0])))
  // PIR-206: written as every value with a default (PIR-200); an older settings object: the default.
  out.repeatCarryPis = settings.repeatCarryPis ?? base.repeatCarryPis
  // PIR-239, PIR-240: written in full ([] = all Epics, '' = no tag); an older settings object: the defaults.
  out.repeatEpics = [...(settings.repeatEpics ?? [])].sort((a, b) => a - b)
  out.repeatSkipTag = settings.repeatSkipTag ?? ''
  for (const key of ['epicOrder', 'title', 'subtitle', 'footer', 'team', 'accent', 'titleTheme'] as const) out[key] = settings[key]
  // PIR-104: the title-page fields.
  for (const field of titlePageFields) out[field.key] = settings[field.key] ?? base[field.key]
  // PIR-86, PIR-87: the groups in their order ("short" only when set); the Agenda sentence.
  if (settings.teams.length) out.teams = settings.teams.map((team) => ({ name: team.name, ...(team.short ? { short: team.short } : {}), epics: [...team.epics] }))
  // PIR-97: General / Misc — its name, and its Epics when it has any.
  const general = settings.general ?? base.general
  out.general = { name: general.name, ...(general.epics.length ? { epics: [...general.epics] } : {}), ...(general.include === true ? { include: true } : {}) }
  out.agenda = settings.agenda
  // PIR-100: the discussion colours.
  for (const key of ['learningsColour', 'strugglesColour'] as const) out[key] = settings[key] || base[key]
  // PIR-106: the slide order and the hidden slides (also when none is hidden: what is shown is the team's choice).
  out.slideOrder = [...(settings.slideOrder ?? base.slideOrder ?? [])]
  out.hiddenSlides = [...(settings.hiddenSlides ?? base.hiddenSlides ?? [])]
  // PIR-272: written only when ticked (an older version ignores the key, LIM-580).
  if (settings.groupDividerCounts) out.groupDividerCounts = true
  return out
}
export const sameMeetingSettings = (a: MeetingSettings | undefined, b: MeetingSettings | undefined) => Boolean(a?.oldPiLimits) === Boolean(b?.oldPiLimits) && Boolean(a?.teamNotes?.length) === Boolean(b?.teamNotes?.length) && Boolean(a?.colourNotes?.length) === Boolean(b?.colourNotes?.length) && Boolean(a?.slideNotes?.length) === Boolean(b?.slideNotes?.length) && Boolean(a?.fieldNotes?.length) === Boolean(b?.fieldNotes?.length) && JSON.stringify(serializeMeetingSettings(a ?? defaultMeetingSettings()) ?? null) === JSON.stringify(serializeMeetingSettings(b ?? defaultMeetingSettings()) ?? null)
// N months of an Epic: its own value, else the default.
export const longRunningOf = (settings: Pick<MeetingSettings, 'longRunningMonths' | 'longRunningMonthsDefault'>, epicId: number | undefined) => (epicId != null ? settings.longRunningMonths[String(epicId)] : undefined) ?? settings.longRunningMonthsDefault
// PIR-85: the date N calendar months after a day (YYYY-MM-DD; the month's last day when it is shorter: 31 Aug + 6 → 28 Feb).
export function addMonths(date: string, months: number): string {
  const [year, month, dayOf] = date.split('-').map(Number), total = month - 1 + months
  const toYear = year + Math.floor(total / 12), toMonth = ((total % 12) + 12) % 12
  const last = new Date(Date.UTC(toYear, toMonth + 1, 0)).getUTCDate()
  return `${String(toYear).padStart(4, '0')}-${String(toMonth + 1).padStart(2, '0')}-${String(Math.min(dayOf, last)).padStart(2, '0')}`
}
// PIR-85: long-running when the Created Date plus N calendar months is before the build day (exactly N months is not).
export const isLongRunning = (created: string, months: number, today: string) => addMonths(created, months) < today
export const monthsLabel = (months: number) => `${months} month${months === 1 ? '' : 's'}`
// PIR-85: the one-line note while a file still holds the PI-based limits.
export const oldPiLimitsNote = 'The long-running limits are now in months (default 6): the limits saved in PIs by an earlier version are not used — set them again here if they were set.'
// What changed, for the commit message.
export function meetingSettingsChanges(before: MeetingSettings, after: MeetingSettings): string[] {
  const changes: string[] = []
  if (before.streams.join('|') !== after.streams.join('|')) changes.push('release-based streams')
  if (before.longRunningMonthsDefault !== after.longRunningMonthsDefault || JSON.stringify(before.longRunningMonths) !== JSON.stringify(after.longRunningMonths) || Boolean(before.oldPiLimits) !== Boolean(after.oldPiLimits)) changes.push('long-running after (months)')
  if ((before.repeatCarryPis ?? defaultRepeatCarryPis) !== (after.repeatCarryPis ?? defaultRepeatCarryPis) || (before.repeatEpics ?? []).join(',') !== (after.repeatEpics ?? []).join(',') || (before.repeatSkipTag ?? '') !== (after.repeatSkipTag ?? '')) changes.push('repeat carry-overs')
  if (before.epicOrder !== after.epicOrder) changes.push('Epic order')
  if (before.title !== after.title || before.subtitle !== after.subtitle || before.team !== after.team || titlePageFields.some((field) => (before[field.key] ?? '') !== (after[field.key] ?? ''))) changes.push('title slide')
  if (before.footer !== after.footer) changes.push('footer')
  if (before.accent !== after.accent || before.titleTheme !== after.titleTheme) changes.push('colours')
  if (JSON.stringify(before.teams) !== JSON.stringify(after.teams) || JSON.stringify(before.general) !== JSON.stringify(after.general) || Boolean(before.teamNotes?.length) !== Boolean(after.teamNotes?.length)) changes.push('groups')
  // SET-39: the Agenda sentence is set in Edit meeting presentation…, apart from the groups (PI Review setup → Groups).
  if (before.agenda !== after.agenda) changes.push('Agenda sentence')
  if (before.learningsColour !== after.learningsColour || before.strugglesColour !== after.strugglesColour || Boolean(before.colourNotes?.length) !== Boolean(after.colourNotes?.length)) changes.push('discussion colours')
  if (JSON.stringify(before.slideOrder ?? defaultSlideOrder) !== JSON.stringify(after.slideOrder ?? defaultSlideOrder) || JSON.stringify(before.hiddenSlides ?? []) !== JSON.stringify(after.hiddenSlides ?? []) || Boolean(before.slideNotes?.length) !== Boolean(after.slideNotes?.length)) changes.push('slides')
  if (Boolean(before.groupDividerCounts) !== Boolean(after.groupDividerCounts)) changes.push('counts on group dividers')
  // PM-59: the values of the file that could not be used are written as shown at this save.
  if (Boolean(before.fieldNotes?.length) !== Boolean(after.fieldNotes?.length)) changes.push('values that could not be used')
  return changes
}
