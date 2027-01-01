import { initiativeRecords } from '../aiInitiatives'
import type { AzureWorkItem } from '../domain'
import { improvementRecords } from '../improvements'
import type { GitStorage } from '../useGitStorage'
import type { RecordFields } from '../records'
import { useRecords } from '../useRecords'
import { RecordDialog } from './RecordDialog'

// IMP-01, IMP-02, AII-01: the Record scope for improvement and the Record AI initiative pop-ups — the pop-up of the
// risks (RecordDialog) for the kind asked for. Loaded on demand and mounted only while it is open (NFR-08), so the
// kind's file is read when the pop-up opens, not when the app starts (IMP-04, AII-05). No monthly question (IMP-06).
export interface RecordCenterProps {
  kind: 'improvements' | 'initiatives'
  git: GitStorage
  onClose: () => void
  // The person: the display name Azure DevOps has for their work e-mail ('' = not known) and that e-mail, which only
  // finds the Features assigned to them; it is never saved.
  name: string; email: string
  viewingAs: boolean; isSample: boolean
  // REC-07: the fields of the kind's form as set up; REC-03: opens the kind's page (absent: no "See all …" link);
  // onSaved: the kind's page reads its file again.
  fields?: RecordFields
  onSeeAll?: () => void
  // REC-36: opens My settings → Your work email, for a person whose name is not known yet.
  onMySettings?: () => void
  onSaved?: () => void
  items: readonly AzureWorkItem[]
  // RCF-04: the team's display names for an Assigned To field.
  people?: readonly string[]
}
const kinds = { improvements: improvementRecords.any, initiatives: initiativeRecords.any }

export function RecordCenter({ kind, git, onClose, name, email, viewingAs, isSample, fields, onSeeAll, onMySettings, onSaved, items, people }: RecordCenterProps) {
  const records = kinds[kind]
  const store = useRecords(git, { name, viewingAs, isSample }, records)
  return <RecordDialog kind={records} store={store} name={name} email={email.trim().toLowerCase()} fields={fields} people={people} onSeeAll={onSeeAll} onMySettings={onMySettings} onSaved={onSaved} items={items} onClose={onClose} />
}
