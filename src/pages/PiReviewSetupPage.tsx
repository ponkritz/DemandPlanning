import { useEffect, type ReactNode } from 'react'
import { ScopeChip } from '../components/ScopeChip'
import { adminSections } from '../settingsTabs'
import { setupOf } from '../piReviewSetup'
import { SaveQueueStatus } from '../components/ui'
import { CompletionReminderPanel, PiFormSetupPanel, ReviewMeetingPanel, ReviewReminderPanel, ReviewStartPanel } from '../components/PiFormSetupPanel'
import { PiGroupsPanel, PiMeetingSettingsPanel } from '../components/PiMeetingSettingsPanel'
import { PiDeckTemplatePanel, type DeckTemplateGit } from '../components/PiDeckTemplatePanel'
import { defaultMeetingSettings } from '../piMeetingSettings'
import type { PiFormStore } from '../usePiFormSetup'
import type { AzureWorkItem } from '../domain'

// SET-42, SET-80: PI Review → Setup, the page's last tab, shown only to the holders of "PI Review: set up the review form"
// (CON-114: Scrum Master and Tool Owner by default; SET-27). The ⚙ in My PI Review and PI Review opens its Review form
// (PIR-30). Its five parts stand below each other with a list of them on the left (UI-63: no tab row under a tab):
// - start, Dates and reminders: the PI Review start date, locked (PIR-33, PIR-251), the Team reminder (PIR-217), the PI
//   Review meeting dates (PIR-218) and the completion reminder's rules, read-only (PIR-252);
// - form, Review form: the form in use, Edit form…, the notices and the read-only state with its reason (PIR-19…PIR-22,
//   PIR-29, PIR-31);
// - meeting, Meeting presentation (PIR-58…PIR-62; items: the fetched data, for the Epic names);
// - groups, Teams: the groups of the PI Review Meeting (SET-39);
// - template, PowerPoint template: kept in Storage, with its placeholders (PIR-110, PIR-111).
// The state of the saves to pi-review-form.json is shown once, above the parts. at: the part to show first (a link).
type Part = 'start' | 'form' | 'meeting' | 'groups' | 'template'
const goTo = (key: string) => document.getElementById(`pi-setup-${key}`)?.scrollIntoView({ block: 'start' })
export function PiReviewSetup({ store, block, by, items, template, at }: { store: PiFormStore; block: string; by: string; items?: AzureWorkItem[]; template?: DeckTemplateGit; at?: string }) {
  useEffect(() => { if (at) goTo(at) }, [at])
  const nodes: Record<Part, ReactNode> = {
    start: <><ReviewStartPanel store={store} /><ReviewReminderPanel store={store} block={block} by={by} /><ReviewMeetingPanel store={store} block={block} by={by} /><CompletionReminderPanel /></>,
    form: <PiFormSetupPanel store={store} block={block} by={by} />,
    meeting: <PiMeetingSettingsPanel store={store} block={block} by={by} items={items} onOpenGroups={() => goTo('groups')} />,
    groups: <PiGroupsPanel store={store} block={block} by={by} items={items} />,
    template: <PiDeckTemplatePanel git={template} block={block} accent={(setupOf(store).meeting ?? defaultMeetingSettings()).accent} fields={setupOf(store).fields} />,
  }
  return <div className="docs-layout pi-setup">
    <nav className="docs-toc" aria-label="Setup sections"><p className="eyebrow">ON THIS PAGE</p><ul>{adminSections.pireview.map((section) => <li key={section.key}><a href={`#pi-setup-${section.key}`} onClick={(event) => { event.preventDefault(); goTo(section.key) }}>{section.label}</a></li>)}</ul></nav>
    <div className="pi-setup-parts">
      <div className="scope-line"><ScopeChip scope="everyone" /></div>
      <SaveQueueStatus state={store.queue} onRetry={() => void store.retry()} />
      {adminSections.pireview.map((section) => <section key={section.key} id={`pi-setup-${section.key}`} className="pi-setup-part" aria-label={section.label}>{nodes[section.key as Part]}</section>)}
    </div>
  </div>
}
