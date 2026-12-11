import { setupOf } from '../piReviewSetup'
import { SaveQueueStatus } from '../components/ui'
import { PiFormSetupPanel, ReviewMeetingPanel, ReviewReminderPanel, ReviewStartPanel } from '../components/PiFormSetupPanel'
import { PiGroupsPanel, PiMeetingSettingsPanel } from '../components/PiMeetingSettingsPanel'
import { PiDeckTemplatePanel, type DeckTemplateGit } from '../components/PiDeckTemplatePanel'
import { defaultMeetingSettings } from '../piMeetingSettings'
import type { PiFormStore } from '../usePiFormSetup'
import type { AzureWorkItem } from '../domain'

// SET-42: Admin → PI Review setup: each part in a tab of its own, shown inside the page's SectionTabs (with its scope chip) only to the
// holders of "PI Review: set up the review form" (CON-114: Scrum Master and Tool Owner by default; SET-27). The ⚙ in My
// PI Review and PI Review opens its Review form (PIR-30). part:
// - start: "PI Review starts from" (PIR-33), the review reminder (PIR-217) and the PI Review meeting dates (PIR-218);
// - form: the summary of the form in use, Edit form… with the shared column-list editor, Save to Git, the notices and the
//   read-only state with its reason (PIR-19…PIR-22, PIR-29, PIR-31);
// - meeting: the Meeting presentation settings (PIR-58…PIR-62; items: the fetched data, for the Epic names);
//   onOpenGroups opens the tab Groups (SET-39, SET-42);
// - template: the PowerPoint template of the meeting (kept in Storage: template) and its placeholders (PIR-110, PIR-111).
// The saves of the tabs that write pi-review-form.json show the queue's state below the tab (the form has it in its panel).
export type PiSetupPart = 'start' | 'form' | 'meeting' | 'template'
export function PiReviewSetupSection({ part, store, block, by, items, onOpenGroups, template }: { part: PiSetupPart; store: PiFormStore; block: string; by: string; items?: AzureWorkItem[]; onOpenGroups?: () => void; template?: DeckTemplateGit }) {
  const queue = <SaveQueueStatus state={store.queue} onRetry={() => void store.retry()} />
  // PIR-217, PIR-218: the tab Review start also holds the review reminder and the PI Review meeting dates.
  if (part === 'start') return <><ReviewStartPanel store={store} block={block} by={by} /><ReviewReminderPanel store={store} block={block} by={by} /><ReviewMeetingPanel store={store} block={block} by={by} />{queue}</>
  if (part === 'form') return <PiFormSetupPanel store={store} block={block} by={by} />
  if (part === 'meeting') return <><PiMeetingSettingsPanel store={store} block={block} by={by} items={items} onOpenGroups={onOpenGroups} />{queue}</>
  return <PiDeckTemplatePanel git={template} block={block} accent={(setupOf(store).meeting ?? defaultMeetingSettings()).accent} fields={setupOf(store).fields} />
}

// SET-39, SET-42: Admin → PI Review setup → Groups — the groups of the PI Review Meeting.
export function PiGroupsSection({ store, block, by, items }: { store: PiFormStore; block: string; by: string; items?: AzureWorkItem[] }) {
  return <><PiGroupsPanel store={store} block={block} by={by} items={items} /><SaveQueueStatus state={store.queue} onRetry={() => void store.retry()} /></>
}
