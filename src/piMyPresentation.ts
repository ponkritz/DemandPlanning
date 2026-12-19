import type { Meeting } from './piMeeting.ts'
import { emptyArrangement } from './piMeetingArrange.ts'
import { defaultMeetingSettings } from './piMeetingSettings.ts'
import { meetingStamp, piSlug } from './piMeetingFile.ts'
import type { SlideKind } from './piMeetingSlides.ts'

// PIR-409…PIR-410: Preview My PI Presentation on My PI Review — a person's own slides of the PI Review Meeting (the
// scoped Review of PIR-181), always with a slide per reviewed Feature and the person's Learnings and Struggles, whatever
// the Meeting presentation setup or this PI's Conduct arrangement hides; downloaded as .pptx or HTML for the person's
// own use, never saved to Git.
export const myPresentationLabel = 'Preview My PI Presentation'
// The kinds the preview always shows: the person sections (divider and Feature slides) and Learnings and Struggles per person.
export const previewKinds: readonly SlideKind[] = ['team', 'person-themes']
// PIR-409: the meeting as the preview shows it — the setup's hidden kinds without the two above, no Conduct arrangement,
// and everyFeature: a Feature reviewed offline gets its slide too, and each Feature slide shows both its Learnings and
// its Struggles (the advice of the review does not cut them).
export function myPresentation(meeting: Meeting): Meeting {
  const settings = meeting.settings ?? defaultMeetingSettings()
  return { ...meeting, settings: { ...settings, hiddenSlides: settings.hiddenSlides.filter((kind) => !previewKinds.includes(kind)) }, arrangement: emptyArrangement(), everyFeature: true }
}

// PIR-411: who may preview, download and export the list — the person whose list it is, or the Product Owner (Setup per
// Epic, PIR-71) of the Epic of every Feature listed. viewerEpics: the Epics whose Product Owner is the viewer, by their
// work email (none when it is not known). '' when allowed, else the reason.
export const presentationRule = 'Preview, download and Export are for your own list, or for the Product Owner of the Epics of all the Features listed.'
export function presentationBlock({ other, viewerEpics, epicIds }: { other: string; viewerEpics: readonly number[]; epicIds: readonly (number | undefined)[] }): string {
  if (!other) return ''
  if (epicIds.length && epicIds.every((id) => id != null && viewerEpics.includes(id))) return ''
  return `This is ${other}’s list. ${presentationRule}`
}

// PIR-410: the file name of a downloaded copy — "My-PI-Presentation-PI-26-4-Rita-Gomez-2026-12-18-1430.pptx".
export function myPresentationFile(pi: string, person: string, at: Date, extension: 'pptx' | 'html'): string {
  const who = person.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'Person'
  return `My-PI-Presentation-PI-${piSlug(pi)}-${who}-${meetingStamp(at)}.${extension}`
}
