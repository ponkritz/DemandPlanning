import { createContext } from 'react'
import type { AzureConfig } from './azureClient.ts'
import type { AuditEvent, AzureWorkItem } from './domain'
import type { PiFormSetup } from './piReviewSetup.ts'

// PIR-13, PIR-17, PIR-18: what posting a PI review needs, wherever the form is (PI Review, My PI Review, the Close
// pop-up): the viewer's work email and View as, the Time Writing connection and its PAT, the fetched items (for the PI
// list) and the audit. Provided by the app; without a provider nothing can be posted.
// PIR-19: formSetup — the PI Review form setup in use (pi-review-form.json in Git, else the built-in form), for the form,
// the comment and the split; openFormSetup opens PI Review → Setup → Review form (PIR-29; the ⚙ of PIR-30).
export interface ReviewEnv {
  // PIR-34: name — the viewer's Azure DevOps display name, to know their own comments when a comment has no email.
  email: string; name?: string; viewingAs: string; isSample: boolean; config: AzureConfig | null; pat: string; items: AzureWorkItem[]
  addAudit: (event: Omit<AuditEvent, 'id' | 'timestamp'>) => void
  formSetup?: PiFormSetup; openFormSetup?: () => void
  // PIR-19: why the form in use is not known ('' when it is): still being read from Git, or the read failed.
  formWait?: string
  // DSC-01…DSC-14: the PI review store in the Git data repository (none without Git storage).
  reviewGit?: PiReviewGit
}
// DSC-01, DSC-07: what the PI review store needs from Git storage (useGitStorage) — only paths under
// pi-review/discussions/ (the folders PI-{n}/, the person files and checked.json; the wrappers refuse any other path).
// scope: the repository, branch and folder ('' when Git storage is not connected); writeBlock: why nothing may be written
// ('' when it may: not with sample data, in View as, without Git storage or with a read-only token, DSC-06).
export interface PiReviewGit {
  scope: string; writeBlock: string
  list: (folder: string) => Promise<{ name: string; sha: string; type: 'file' | 'dir' }[]>
  readBlobs: (shas: string[]) => Promise<Map<string, string>>
  read: (path: string) => Promise<{ text: string | null }>
  readAt: (path: string, commit: string) => Promise<string | null>
  queue: (path: string, text: string, message: string) => Promise<{ text: string }>
  commit: (build: (commit: string) => Promise<{ files: Record<string, string>; message: string }>) => Promise<{ commit: string }>
}
export const ReviewEnvContext = createContext<ReviewEnv | null>(null)
