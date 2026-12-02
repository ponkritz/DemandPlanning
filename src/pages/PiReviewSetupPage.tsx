import { PiFormSetupPanel, ReviewStartPanel } from '../components/PiFormSetupPanel'
import { PiGroupsPanel, PiMeetingSettingsPanel } from '../components/PiMeetingSettingsPanel'
import { PiDeckTemplatePanel, type DeckTemplateGit } from '../components/PiDeckTemplatePanel'
import { defaultMeetingSettings } from '../piMeetingSettings'
import type { PiFormStore } from '../usePiFormSetup'
import type { AzureWorkItem } from '../domain'

// PIR-29, SET-26: Admin → Feature & PI setup → PI Review form (formerly the page PI Review Setup): the start date of PI
// Review, the summary of the form in use, Edit form… with the shared column-list editor, Save to Git, the notices and the
// read-only state with its reason (PIR-19…PIR-22, PIR-31, PIR-33). Shown inside the page's SectionTabs (with its scope
// chip) only to the holders of "PI Review: set up the review form" (CON-114: Scrum Master and Tool Owner by default; SET-27).
// The ⚙ in My PI Review and PI Review opens it (PIR-30).
// PIR-58…PIR-62: then the Meeting presentation settings (items: the fetched data, for the Epic names).
// SET-39: onOpenGroups opens Admin → PO & Team mapping → Groups (the groups are set there).
// PIR-110, PIR-111: then the PowerPoint template of the meeting (kept in Storage: template) and its placeholders.
export function PiReviewSetupSection({ store, block, by, items, onOpenGroups, template }: { store: PiFormStore; block: string; by: string; items?: AzureWorkItem[]; onOpenGroups?: () => void; template?: DeckTemplateGit }) {
  return <>
    <p className="muted section-intro">When PI Review starts, and the fields of the PI review form — Review… in PI Review, My PI Review and the Close pop-up — and the headings each writes in the Feature’s Discussion comment. Shared with everyone through Git.</p>
    {/* PIR-33: the start date of PI Review, before the form. */}
    <ReviewStartPanel store={store} block={block} by={by} />
    <PiFormSetupPanel store={store} block={block} by={by} />
    <PiMeetingSettingsPanel store={store} block={block} by={by} items={items} onOpenGroups={onOpenGroups} />
    <PiDeckTemplatePanel git={template} block={block} accent={(store.setup.meeting ?? defaultMeetingSettings()).accent} fields={store.setup.fields} />
  </>
}

// SET-39: Admin → PO & Team mapping → Groups — the groups of the PI Review Meeting (moved from the Meeting presentation).
export function PiGroupsSection({ store, block, by, items }: { store: PiFormStore; block: string; by: string; items?: AzureWorkItem[] }) {
  return <PiGroupsPanel store={store} block={block} by={by} items={items} />
}
