// PI Review form setup (PIR-19…PIR-24, CON-114): the fields of the "Write review…" form — their order, label, the
// heading written in the comment, type (paragraph or choice), options, required, default and help — shared in the Git
// data repository as pi-review-form.json, queued and merged like the other shared setup (GIT-17), read strictly, and
// changed by the roles with "PI Review: set up the review form" (Scrum Master and Tool Owner by default). Without the
// file the built-in form applies (the form of PIR-13). The field "Move to next PI" keeps its special behaviour: Yes /
// No, the PI it moves to ({PI} in its heading) and the reason; it can be relabelled but not removed.
import { cannotJoin, cannotMerge, mergeKeyed, merge3, shortId, type Merge } from './gitSaveQueue.ts'
import { builtInSectionOf, isReviewShow, modeShow, piPlaceholder, reviewedPiPlaceholder, reviewModes, showOfValue, type ReviewShow } from './piReview.ts'
import { columnsError, typeLabel, type ColumnDraft, type OnDemandType } from './onDemand.ts'
import { meetingSettingsProblems, mergeMeetingSettings, parseMeetingSettings, sameMeetingSettings, serializeMeetingSettings, type MeetingSettings } from './piMeetingSettings.ts'

import { piFormFile } from './fileNames.ts'
export { piFormFile }
export const piFormKind = 'pi-review-form'
// PIR-22: the types are those of the On-Demand columns (OND-05), so the fields share their editor: a paragraph is
// Long text ('longtext'), a choice is Dropdown (one value) ('dropdown').
export type PiFieldType = Extract<OnDemandType, 'longtext' | 'dropdown'>
export const piFieldTypes: { key: PiFieldType; label: string }[] = [{ key: 'longtext', label: typeLabel('longtext') }, { key: 'dropdown', label: typeLabel('dropdown') }]
export const isChoice = (field: Pick<PiFormField, 'type'>) => field.type === 'dropdown'
export type BuiltInFieldId = 'learnings' | 'struggles' | 'move' | 'review' | 'remarks'
export const builtInFieldIds: readonly BuiltInFieldId[] = ['learnings', 'struggles', 'move', 'review', 'remarks']
export const isBuiltInField = (id: string): id is BuiltInFieldId => (builtInFieldIds as readonly string[]).includes(id)
// PIR-194: shows — on the Review meeting advice only: what each of its values means for the PI Review Meeting (by the
// value as listed; ReviewShow). A value without an entry is read from its words (showOfValue).
export interface PiFormField { id: string; label: string; heading: string; type: PiFieldType; options: string[]; required: boolean; defaultValue: string; help: string; shows?: Record<string, ReviewShow> }
// PIR-33: reviewStart — "PI Review starts from" (YYYY-MM-DD): PIs that ended before it are not offered and comments
// before it are ignored; missing in older files (and without the file), then defaultReviewStart applies.
// PIR-58: meeting — the Meeting presentation settings (piMeetingSettings.ts); a file holding them is schema 2, one without
// them stays schema 1 (so an older app still reads it), and a schema 1 file loads with the default settings.
// PIR-217: reminderDays — how many calendar days before the PI's end date the PI review reminder starts (PIR-214…PIR-216);
// a whole number 1–60, missing in older files (and without the file), then reminderDaysDefault applies.
// PIR-218: meetingDates — the day of the PI Review meeting per PI ("PI 26.4" → "2026-12-15"), set on Admin → PI Review
// setup → Dates and reminders; read strictly (an entry whose key is not "PI <number>" or whose day is not a real YYYY-MM-DD is left
// out, never refusing the file); missing in older files (and without the file): no meeting date is known.
export interface PiFormSetup { schema: 1 | 2; kind: typeof piFormKind; fields: PiFormField[]; reviewStart?: string; reminderDays?: number; meetingDates?: Record<string, string>; meeting?: MeetingSettings; former?: FormerHeading[]; changedAt?: string; changedBy?: string }
// PIR-20: former — the headings of fields removed or renamed since: reviews written with them are still split at them.
export interface FormerHeading { id: string; heading: string }
export const maxFormerHeadings = 60
const validFormer = (entry: unknown): entry is FormerHeading => { const { id, heading } = (entry ?? {}) as Partial<FormerHeading>; return typeof id === 'string' && (isBuiltInField(id) || /^f-[a-z0-9]{1,20}$/.test(id)) && typeof heading === 'string' && heading.trim().length > 0 && heading.length <= maxHeading && !/[:\r\n#*_<>]/.test(heading) }
// The former headings of a list, once each, without the headings in use.
function formerOf(fields: readonly PiFormField[], entries: readonly unknown[]): FormerHeading[] {
  const seen = new Set(fields.map((field) => headingKey(field.heading)))
  return entries.filter(validFormer).map(({ id, heading }) => ({ id, heading: heading.trim() })).filter(({ heading }) => { const key = headingKey(heading); if (seen.has(key)) return false; seen.add(key); return true }).slice(-maxFormerHeadings)
}
// The setup to save, with the headings the one before had and this one no longer has.
export function withFormerHeadings(next: PiFormSetup, before: PiFormSetup | null | undefined): PiFormSetup {
  const former = formerOf(next.fields, [...(before?.former ?? []), ...(next.former ?? []), ...(before?.fields ?? []).map(({ id, heading }) => ({ id, heading }))])
  const { former: _former, ...rest } = next
  return former.length ? { ...rest, former } : rest
}
// PIR-33: the default start (21 Sep 2026), defined with the Discussions it filters.
export { defaultReviewStart } from './piReview.ts'
// PIR-33: a calendar day written YYYY-MM-DD (a real day of 2000…2099).
export const isReviewStartDay = (value: unknown): value is string => typeof value === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
// PIR-217: the reminder window — 10 days by default; a value that is not a whole number 1–60 is never used.
export const reminderDaysDefault = 10
export const reminderDaysMin = 1
export const reminderDaysMax = 60
export const isReminderDays = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= reminderDaysMin && value <= reminderDaysMax
export const reminderDaysOf = (setup: Pick<PiFormSetup, 'reminderDays'> | null | undefined): number => { const days = setup?.reminderDays; return isReminderDays(days) ? days : reminderDaysDefault }
// PIR-218: the PI Review meeting dates — a key is a PI written as the tool writes it ("PI 26.4", "PI 2026.4": "PI", one
// space, numbers with dots), a value a real calendar day (as "PI Review starts from"); at most maxMeetingDates entries.
export const maxMeetingDates = 40
export const isMeetingPiKey = (value: unknown): value is string => typeof value === 'string' && /^PI \d{1,4}(?:\.\d{1,3}){1,3}$/.test(value)
// The valid entries of a value read from the file (anything else left out), sorted by key; undefined when none.
export function cleanMeetingDates(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const entries = Object.entries(value as Record<string, unknown>).filter((entry): entry is [string, string] => isMeetingPiKey(entry[0]) && isReviewStartDay(entry[1])).slice(0, maxMeetingDates)
  return entries.length ? Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))) : undefined
}

// PIR-22: the limits of the setup.
export const maxFormFields = 15
export const maxOptions = 10
export const maxLabel = 80
export const maxHeading = 100
export const maxOption = 60
export const maxHelp = 200
export const moveOptions = ['Yes', 'No'] as const
export const listHelp = 'One point per line; start a line with - or 1. for a list.'
// The built-in type of each built-in field: Learnings, Struggles and Additional Remarks are paragraphs; Move to next PI
// and the Review meeting advice are choices.
export const builtInType: Record<BuiltInFieldId, PiFieldType> = { learnings: 'longtext', struggles: 'longtext', move: 'dropdown', review: 'dropdown', remarks: 'longtext' }

// PIR-19: the built-in form — exactly the form and comment of PIR-13 and PIR-14 (Move to next PI = No pre-selected).
// PIR-28: Learnings and Struggles name the reviewed PI ("Learnings of PI 26.4:"; "Learnings" when it is not known).
export const builtInFields = (): PiFormField[] => [
  { id: 'learnings', label: 'Learnings', heading: `Learnings of ${reviewedPiPlaceholder}`, type: 'longtext', options: [], required: true, defaultValue: '', help: listHelp },
  { id: 'struggles', label: 'Struggles', heading: `Struggles of ${reviewedPiPlaceholder}`, type: 'longtext', options: [], required: true, defaultValue: '', help: listHelp },
  { id: 'move', label: 'Move to next PI', heading: `Whether the feature needs to be shifted to ${piPlaceholder}`, type: 'dropdown', options: [...moveOptions], required: true, defaultValue: 'No', help: '' },
  // PIR-194: the four default values, each with what it shows in the meeting.
  { id: 'review', label: 'Advise to discuss the Feature during the Review meeting?', heading: 'Advise to discuss the Feature during the Review meeting', type: 'dropdown', options: [...reviewModes], required: true, defaultValue: '', help: '', shows: { ...modeShow } },
  { id: 'remarks', label: 'Additional Remarks', heading: 'Additional Remarks', type: 'longtext', options: [], required: false, defaultValue: '', help: 'Anything else for the review.' },
]
// PIR-194: the meanings as the setup names them.
export const reviewShowLabels: Record<ReviewShow, string> = { both: 'Learnings and Struggles', learnings: 'Learnings only', struggles: 'Struggles only', none: 'No Feature slide (listed as reviewed offline)' }
// PIR-194: what each value of the Review meeting advice shows — set, else read from its words; '' when neither.
export const optionShows = (field: Pick<PiFormField, 'options' | 'shows'>): Record<string, ReviewShow | ''> => Object.fromEntries(field.options.map((option) => [option, showOfValue(field, option) ?? '']))
// PIR-194: the meanings after the options changed in the editor — kept by value; a value renamed in place (the same list
// but for one value) keeps the meaning it had.
export function rekeyShows(before: readonly string[], after: readonly string[], shows: Record<string, ReviewShow>): Record<string, ReviewShow> {
  const out: Record<string, ReviewShow> = {}
  const renamed = before.length === after.length ? after.map((option, at) => option !== before[at] ? at : -1).filter((at) => at >= 0) : []
  after.forEach((option, at) => {
    const was = renamed.length === 1 && renamed[0] === at ? before[at] : option
    const show = shows[was] ?? shows[option]
    if (show) out[option] = show
  })
  return out
}
// PIR-194: the editor's check — every value of the Review meeting advice says what it shows in the meeting.
export function showProblems(field: Pick<PiFormField, 'options' | 'shows' | 'label'> | undefined): string[] {
  if (!field) return []
  const missing = field.options.filter((option) => option.trim() && !(field.shows && Object.hasOwn(field.shows, option) && field.shows[option]) && !showOfValue({ options: field.options }, option))
  return missing.map((option) => `${field.label || 'The Review meeting advice'}: choose what “${option}” shows in the PI Review Meeting.`)
}
export const builtInFormSetup = (): PiFormSetup => ({ schema: 1, kind: piFormKind, fields: builtInFields() })
// One shared instance of the built-in form, for the pages (a split is cached per comment and setup).
export const builtInSetup: PiFormSetup = builtInFormSetup()
// The form in use of a PI form store (usePiFormSetup): its setup, else the built-in form while it is still loading (NFR-08).
export const setupOf = (store: { setup?: PiFormSetup }): PiFormSetup => store.setup ?? builtInSetup
export const fieldOf = (setup: PiFormSetup, id: string) => setup.fields.find((field) => field.id === id)
export const customFields = (setup: PiFormSetup) => setup.fields.filter((field) => !isBuiltInField(field.id))
// A new field's id: "f-" and eight random characters, so two people who add a field at the same time never get the same
// id (the merge is by id: GIT-73, M07-006).
export const customIdPattern = /^f-[a-z0-9]{1,20}$/
export function newFieldId(taken: readonly string[], random: () => number = Math.random) { for (;;) { const id = `f-${shortId(8, random)}`; if (!taken.includes(id)) return id } }

// PIR-21: a heading compared with another — letter case, spaces and a final "?" ignored; {PI} as one PI.
const headingKey = (heading: string) => heading.trim().replace(/\s+/g, ' ').replace(/\s*\?$/, '').replace(piPlaceholder, 'PI 1').replace(reviewedPiPlaceholder, 'PI 1').toLowerCase()
const fieldName: Record<BuiltInFieldId, string> = { learnings: 'Learnings', struggles: 'Struggles', move: 'Move to next PI', review: 'the Review meeting advice', remarks: 'Additional Remarks' }

// PIR-21, PIR-22: the problems of a setup, each naming the field — the shape (limits, types, options, default), empty or
// duplicate headings, a heading that collides with another field (one that older reviews already use for another field,
// e.g. "Issues" is read as Struggles), and Move to next PI with {PI} once. The read-back check of the comment comes on
// top (formSetupProblems, piReviewPost.ts).
export function setupProblems(setup: PiFormSetup): string[] {
  // OND-05: the checks shared with the On-Demand columns (names, options) first.
  const shared = columnsError(fieldDrafts(setup.fields), 'field')
  const problems: string[] = shared ? [shared] : []
  const fields = setup.fields
  if (!fields.length) problems.push('The form needs at least Move to next PI.')
  if (fields.length > maxFormFields) problems.push(`The form has ${fields.length} fields; at most ${maxFormFields}.`)
  if (setup.reviewStart !== undefined && !isReviewStartDay(setup.reviewStart)) problems.push(`PI Review starts from: “${setup.reviewStart}” is not a date (YYYY-MM-DD).`)
  if (setup.reminderDays !== undefined && !isReminderDays(setup.reminderDays)) problems.push(`Review reminder: “${String(setup.reminderDays)}” is not a whole number of days from ${reminderDaysMin} to ${reminderDaysMax}.`)
  // PIR-218: the editor's check of the meeting dates (the reader leaves bad entries out instead).
  for (const [pi, day] of Object.entries(setup.meetingDates ?? {})) {
    if (!isMeetingPiKey(pi)) problems.push(`PI Review meeting: “${pi}” is not a PI (PI and its number, e.g. PI 26.4).`)
    else if (!isReviewStartDay(day)) problems.push(`PI Review meeting of ${pi}: “${day}” is not a date (YYYY-MM-DD).`)
  }
  if (Object.keys(setup.meetingDates ?? {}).length > maxMeetingDates) problems.push(`PI Review meeting: at most ${maxMeetingDates} PIs have a meeting date.`)
  if (setup.meeting) problems.push(...meetingSettingsProblems(setup.meeting))
  if (!fields.some((field) => field.id === 'move')) problems.push('Move to next PI cannot be removed: it is the PI decision PI Review filters by.')
  const ids = new Set<string>(), headings = new Map<string, string>()
  for (const [index, field] of fields.entries()) {
    const name = field.label.trim() || `Field ${index + 1}`
    if (ids.has(field.id)) problems.push(`${name}: the field is in the form twice.`)
    ids.add(field.id)
    if (!isBuiltInField(field.id) && !customIdPattern.test(field.id)) problems.push(`${name}: the field id “${field.id}” is not valid.`)
    if (field.label.length > maxLabel) problems.push(`${name}: the label is longer than ${maxLabel} characters.`)
    if (field.help.length > maxHelp) problems.push(`${name}: the help text is longer than ${maxHelp} characters.`)
    if (/[\r\n]/.test(field.label) || /[\r\n]/.test(field.help)) problems.push(`${name}: the label and the help text are one line each.`)
    // The heading: written as "{heading} :" at the start of a line, so it starts with a letter and holds no colon, line
    // break, # or bold marker; unique (ignoring letter case and spaces).
    const heading = field.heading.trim()
    if (!heading) problems.push(`${name}: enter the heading written in the comment.`)
    else if (heading.length > maxHeading) problems.push(`${name}: the heading is longer than ${maxHeading} characters.`)
    else if (!/^\p{L}/u.test(heading) || /[:\r\n#*_<>]/.test(heading)) problems.push(`${name}: the heading “${heading}” must start with a letter and hold no colon, line break, #, *, _, < or >.`)
    else if (!/[\p{L}\p{N}]$|\?$|\)$/u.test(heading.replace(piPlaceholder, 'PI').replaceAll(reviewedPiPlaceholder, 'PI'))) problems.push(`${name}: the heading “${heading}” must end with a letter, a digit, “?” or “)”.`)
    else {
      const key = headingKey(heading)
      const other = headings.get(key)
      if (other) problems.push(`${name}: the heading “${heading}” is also the heading of ${other}. Each field needs its own heading.`)
      else headings.set(key, name)
      const count = heading.split(piPlaceholder).length - 1
      if (field.id === 'move' && count !== 1) problems.push(`${name}: the heading must contain ${piPlaceholder} once, where the PI it moves to is written (e.g. “Whether the feature needs to be shifted to ${piPlaceholder}”).`)
      if (field.id !== 'move' && count) problems.push(`${name}: only the Move to next PI heading may contain ${piPlaceholder}.`)
      // PIR-28: the reviewed PI at most once, and with a word of the heading besides it.
      const reviewed = heading.split(reviewedPiPlaceholder).length - 1
      if (reviewed > 1) problems.push(`${name}: the heading may contain ${reviewedPiPlaceholder} (the reviewed PI) once only.`)
      else if (reviewed && !heading.replace(reviewedPiPlaceholder, '').replace(/\b(?:of|for|in)\b/gi, '').trim()) problems.push(`${name}: the heading needs words besides ${reviewedPiPlaceholder}.`)
      // PIR-21: a heading older reviews already use for another field would read those reviews into this field.
      const reads = builtInSectionOf(heading.replace(piPlaceholder, 'PI 1').replace(reviewedPiPlaceholder, 'PI 1'))
      if (reads && reads !== field.id) problems.push(`${name}: the heading “${heading}” is already read as ${fieldName[reads]} (one of its headings), so reviews written with it would land in the wrong column. Choose another heading.`)
    }
    // The type: a built-in field keeps its own; Move to next PI is Yes / No, required.
    if (field.type !== 'longtext' && field.type !== 'dropdown') problems.push(`${name}: the type must be ${typeLabel('longtext')} or ${typeLabel('dropdown')}.`)
    if (isBuiltInField(field.id) && field.type !== builtInType[field.id]) problems.push(`${name}: a built-in field keeps its type (${typeLabel(builtInType[field.id])}).`)
    if (field.id === 'move' && (field.options.join('|') !== moveOptions.join('|') || !field.required)) problems.push(`${name}: Move to next PI is always Yes / No and required.`)
    // PIR-194: meanings only on the Review meeting advice, each for one of its values.
    if (field.shows) {
      if (field.id !== 'review') problems.push(`${name}: only the Review meeting advice says what its values show in the meeting.`)
      for (const [option, show] of Object.entries(field.shows)) {
        if (!field.options.includes(option)) problems.push(`${name}: “${option}” has a meaning in the meeting but is not one of its options.`)
        if (!isReviewShow(show)) problems.push(`${name}: “${option}” has no valid meaning in the meeting (both, learnings, struggles or none).`)
      }
    }
    if (field.type === 'dropdown') {
      const options = field.options.map((option) => option.trim())
      if (options.length < 2) problems.push(`${name}: a ${typeLabel('dropdown')} field needs at least two options.`)
      if (options.length > maxOptions) problems.push(`${name}: at most ${maxOptions} options.`)
      if (options.some((option) => option.length > maxOption)) problems.push(`${name}: an option is longer than ${maxOption} characters.`)
      if (options.some((option) => /[:\r\n<>]/.test(option) || /^[-*•+–]|^\d{1,2}[.)]/.test(option))) problems.push(`${name}: an option must not hold a colon, a line break, < or >, nor start with a bullet or a number.`)
      if (field.defaultValue && !options.includes(field.defaultValue)) problems.push(`${name}: the default “${field.defaultValue}” is not one of its options.`)
    } else {
      if (field.options.length) problems.push(`${name}: a ${typeLabel('longtext')} field has no options.`)
      if (field.defaultValue) problems.push(`${name}: a ${typeLabel('longtext')} field has no default.`)
    }
  }
  return problems
}

// ---- the file: strict reader, writer, merge (PIR-19, GIT-17) ----
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const text = (value: unknown) => typeof value === 'string' ? value : ''
// The strict reader: anything that is not a valid setup is refused as a whole with the reason (the form in use stays as
// it was); a valid one is returned cleaned (trimmed texts, options as listed).
export function parsePiFormSetup(source: string): PiFormSetup {
  let raw: unknown
  try { raw = JSON.parse(source) } catch { throw new Error(`${piFormFile} is not valid JSON.`) }
  const input = record(raw)
  if (!input || (input.schema !== 1 && input.schema !== 2) || input.kind !== piFormKind || !Array.isArray(input.fields)) throw new Error(`${piFormFile} is not a PI Review form setup (schema 1 or 2, kind “${piFormKind}”, fields).`)
  if (input.schema === 1 && input.meeting !== undefined) throw new Error(`${piFormFile}: a schema 1 file has no meeting settings (they need schema 2).`)
  const fields = input.fields.map((entry, index): PiFormField => {
    const field = record(entry)
    if (!field) throw new Error(`${piFormFile}: field ${index + 1} is not an object.`)
    if (typeof field.id !== 'string' || (field.type !== 'longtext' && field.type !== 'dropdown')) throw new Error(`${piFormFile}: field ${index + 1} has no id or no type (longtext or dropdown).`)
    if (field.options !== undefined && !(Array.isArray(field.options) && field.options.every((option) => typeof option === 'string'))) throw new Error(`${piFormFile}: the options of field ${index + 1} are not a list of texts.`)
    // PIR-194: shows — an object of texts (optional; files written before have none).
    const shows = field.shows === undefined ? undefined : record(field.shows)
    if (field.shows !== undefined && (!shows || !Object.values(shows).every((value) => typeof value === 'string'))) throw new Error(`${piFormFile}: the meanings (shows) of field ${index + 1} are not an object of texts.`)
    return { id: field.id, label: text(field.label).trim(), heading: text(field.heading).trim(), type: field.type, options: ((field.options as string[] | undefined) ?? []).map((option) => option.trim()), required: field.required === true, defaultValue: text(field.defaultValue).trim(), help: text(field.help).trim(), ...(shows && Object.keys(shows).length ? { shows: Object.fromEntries(Object.entries(shows).map(([option, value]) => [option.trim(), value])) as Record<string, ReviewShow> } : {}) }
  })
  if (input.reviewStart !== undefined && !isReviewStartDay(input.reviewStart)) throw new Error(`${piFormFile}: reviewStart (PI Review starts from) is not a date written YYYY-MM-DD.`)
  // PIR-217: reminderDays is read strictly but never refuses the file — a value that is not a whole number 1–60 (a text,
  // 10.5, 0, 61) is left out, so the default of 10 days applies and the form stays in use.
  // PIR-218: meetingDates the same way — the valid entries kept, the others left out (never refusing the file).
  const meetingDates = cleanMeetingDates(input.meetingDates)
  const meeting = input.meeting === undefined ? undefined : parseMeetingSettings(input.meeting, piFormFile)
  const setup: PiFormSetup = { schema: meeting ? 2 : 1, kind: piFormKind, fields, ...(typeof input.reviewStart === 'string' ? { reviewStart: input.reviewStart } : {}), ...(isReminderDays(input.reminderDays) ? { reminderDays: input.reminderDays } : {}), ...(meetingDates ? { meetingDates } : {}), ...(meeting ? { meeting } : {}), ...(typeof input.changedAt === 'string' && input.changedAt ? { changedAt: input.changedAt } : {}), ...(typeof input.changedBy === 'string' && input.changedBy.trim() ? { changedBy: input.changedBy.trim().slice(0, 200) } : {}) }
  // PIR-20: read leniently — a former heading that cannot be used is left out, never refusing the file.
  const former = formerOf(fields, Array.isArray(input.former) ? input.former : [])
  if (former.length) setup.former = former
  const problems = setupProblems(setup)
  if (problems.length) throw new Error(`${piFormFile} cannot be used: ${problems.join(' ')}`)
  return setup
}
export function serializePiFormSetup(setup: PiFormSetup): string {
  const fields = setup.fields.map((field) => ({ id: field.id, label: field.label.trim(), heading: field.heading.trim(), type: field.type, ...(field.type === 'dropdown' ? { options: field.options.map((option) => option.trim()) } : {}), required: field.required, ...(field.defaultValue ? { defaultValue: field.defaultValue } : {}), ...(field.help.trim() ? { help: field.help.trim() } : {}), ...(field.type === 'dropdown' && field.shows && Object.keys(field.shows).length ? { shows: field.shows } : {}) }))
  // PIR-58: schema 2 only when the meeting settings differ from the defaults.
  const meeting = setup.meeting ? serializeMeetingSettings(setup.meeting) : undefined
  return `${JSON.stringify({ schema: meeting ? 2 : 1, kind: piFormKind, fields, ...(setup.reviewStart ? { reviewStart: setup.reviewStart } : {}), ...(isReminderDays(setup.reminderDays) ? { reminderDays: setup.reminderDays } : {}), ...(cleanMeetingDates(setup.meetingDates) ? { meetingDates: cleanMeetingDates(setup.meetingDates) } : {}), ...(meeting ? { meeting } : {}), ...(setup.former?.length ? { former: setup.former.map(({ id, heading }) => ({ id, heading })) } : {}), ...(setup.changedAt ? { changedAt: setup.changedAt } : {}), ...(setup.changedBy ? { changedBy: setup.changedBy } : {}) }, null, 2)}\n`
}
const safeParse = (source: string | null) => { if (!source) return null; try { return parsePiFormSetup(source) } catch { return null } }
// GIT-17: two saves of the form setup meanwhile — the fields by id (both sides' changes kept; where both changed one
// field, the later save wins), the order of the side that changed it (the later one when both did), fields only one side
// has added kept at the end. A merge that is not a valid setup (e.g. both added the same heading) is refused (GIT-73).
export const mergePiFormText: Merge = (baseText, mineText, theirsText, mineLater) => {
  const base = safeParse(baseText), mine = safeParse(mineText), theirs = safeParse(theirsText)
  if (!mine || !theirs) return cannotMerge(mineText, theirsText)
  const byId = (setup: PiFormSetup | null) => setup ? Object.fromEntries(setup.fields.map((field) => [field.id, field])) : null
  const fields = mergeKeyed(byId(base), byId(mine)!, byId(theirs)!, mineLater)
  const order = merge3(base?.fields.map((field) => field.id), mine.fields.map((field) => field.id), theirs.fields.map((field) => field.id), mineLater) ?? mine.fields.map((field) => field.id)
  const ordered = [...order.filter((id) => fields[id]), ...Object.keys(fields).filter((id) => !order.includes(id))]
  const later = mineLater ? mine : theirs
  // PIR-33: the start date of the side that changed it (the later save when both did).
  const reviewStart = mine.reviewStart === theirs.reviewStart ? mine.reviewStart : mine.reviewStart === base?.reviewStart ? theirs.reviewStart : theirs.reviewStart === base?.reviewStart ? mine.reviewStart : later.reviewStart
  // PIR-217: the reminder days of the side that changed them (the later save when both did), as the start date.
  const reminderDays = mine.reminderDays === theirs.reminderDays ? mine.reminderDays : mine.reminderDays === base?.reminderDays ? theirs.reminderDays : theirs.reminderDays === base?.reminderDays ? mine.reminderDays : later.reminderDays
  // PIR-218: the meeting dates PI by PI — each PI's date of the side that changed it (the later save's when both did).
  const meetingDates = cleanMeetingDates(mergeKeyed(base?.meetingDates ?? null, mine.meetingDates ?? {}, theirs.meetingDates ?? {}, mineLater))
  // PIR-58 (PM-53): the meeting settings key by key — each key of the side that changed it (the later
  // save's when both did), so Edit groups… and Edit meeting presentation… saved meanwhile both survive.
  const meeting = sameMeetingSettings(mine.meeting, theirs.meeting) ? mine.meeting : mergeMeetingSettings(base?.meeting, mine.meeting, theirs.meeting, mineLater)
  const merged: PiFormSetup = { schema: meeting ? 2 : 1, kind: piFormKind, fields: ordered.map((id) => fields[id]), ...(reviewStart ? { reviewStart } : {}), ...(reminderDays !== undefined ? { reminderDays } : {}), ...(meetingDates ? { meetingDates } : {}), ...(meeting ? { meeting } : {}), ...(later.changedAt ? { changedAt: later.changedAt } : {}), ...(later.changedBy ? { changedBy: later.changedBy } : {}) }
  const former = formerOf(merged.fields, [...(theirs.former ?? []), ...(mine.former ?? [])])
  if (former.length) merged.former = former
  try { return serializePiFormSetup(parsePiFormSetup(serializePiFormSetup(merged))) } catch (failure) { return cannotJoin(failure) }
}

// ---- who may change it (CON-114) ----
// PIR-31: why the viewer cannot change the form setup ('' when they can): View as, the roles not loaded (CON-101), the
// permission, the synthetic sample, Git storage (not connected, a read-only token), the file unreadable or still loading.
export { formSetupBlock, type FormSetupGit, type FormSetupViewer } from './piFormBlock.ts'

// PIR-30: the ⚙ PI Review Setup button in the headers of My PI Review and PI Review — shown exactly when PI Review → Setup → Review
// form is among the viewer's sections (PIR-29, SET-27): to a holder of "PI Review: set up the review form" (decided by the
// permission, so Role rights changes count; Scrum Master and Tool Owner by default). In View as it follows the viewed
// role, as the menu does, and with the synthetic sample it stays, as the menu entries do; the page then opens read only
// with the reason (PIR-31). Nobody without the right, and nobody before the roles file is loaded (CON-101), sees it.
export const setupGearLabel = 'PI Review Setup'
export function showsSetupGear(viewer: { can: (action: 'pireview.setup') => boolean }): boolean {
  return viewer.can('pireview.setup')
}

// PIR-22: what changed between two setups, for the commit message and the Background jobs entry.
export function setupChanges(before: PiFormSetup, after: PiFormSetup): string[] {
  const was = new Map(before.fields.map((field) => [field.id, field]))
  const now = new Map(after.fields.map((field) => [field.id, field]))
  const changes = [
    ...after.fields.filter((field) => !was.has(field.id)).map((field) => `added ${field.label}`),
    ...before.fields.filter((field) => !now.has(field.id)).map((field) => `removed ${field.label}`),
    ...after.fields.filter((field) => was.has(field.id) && JSON.stringify({ ...field }) !== JSON.stringify({ ...was.get(field.id) })).map((field) => `changed ${field.label}`),
  ]
  const order = (setup: PiFormSetup, keep: Map<string, PiFormField>) => setup.fields.filter((field) => keep.has(field.id)).map((field) => field.id).join('|')
  if (order(before, now) !== order(after, was)) changes.push('new order')
  return changes
}

// PIR-22: the fields as the shared column-list editor's drafts (OND-05) and back — label as the name, help as the
// description; the heading and the default are kept by the editor beside them.
export const fieldDrafts = (fields: PiFormField[]): ColumnDraft[] => fields.map((field) => ({ id: field.id, name: field.label, type: field.type, required: field.required, options: field.options.map((label) => ({ label, was: label })), description: field.help }))
// PIR-194: shows — the meanings of the Review meeting advice's values (by value), kept for its current options.
export function fieldsOf(drafts: ColumnDraft[], extras: Record<string, { heading: string; defaultValue: string }>, shows: Record<string, ReviewShow> = {}): PiFormField[] {
  return drafts.map((draft) => {
    const type: PiFieldType = draft.type === 'dropdown' ? 'dropdown' : 'longtext'
    const options = type === 'dropdown' ? draft.options.map((option) => option.label.trim()) : []
    const extra = extras[draft.id] ?? { heading: draft.name, defaultValue: '' }
    const kept = draft.id === 'review' && type === 'dropdown' ? Object.fromEntries(options.filter((option) => shows[option]).map((option) => [option, shows[option]])) : {}
    return { id: draft.id, label: draft.name.trim(), heading: extra.heading.trim(), type, options, required: draft.required, defaultValue: type === 'dropdown' && options.includes(extra.defaultValue) ? extra.defaultValue : '', help: (draft.description ?? '').trim(), ...(Object.keys(kept).length ? { shows: kept } : {}) }
  })
}
