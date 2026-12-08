import { writeBlockedReason } from './access.ts'
import { piFormFile } from './fileNames.ts'

// ---- who may change the PI Review form setup (CON-114) ----
// NFR-08: kept apart from piReviewSetup.ts (which re-exports it) so the main script can say why without loading that module.
// PIR-31: why the viewer cannot change the form setup ('' when they can): View as, the roles not loaded (CON-101), the
// permission, the synthetic sample, Git storage (not connected, a read-only token), the file unreadable or still loading.
export interface FormSetupViewer { viewingAs: string; readOnly: boolean; can: (action: 'pireview.setup') => boolean }
export interface FormSetupGit { connected: boolean; readOnly: boolean; isSample: boolean }
export function formSetupBlock(viewer: FormSetupViewer, git: FormSetupGit, state: { loaded: boolean; error: string }): string {
  if (viewer.viewingAs) return `Read only while viewing as ${viewer.viewingAs}: nothing is saved to Git. Exit View as to change the PI Review form.`
  if (viewer.readOnly) return writeBlockedReason(true, ['pireview.setup'], 'in the PI Review form')
  if (!viewer.can('pireview.setup')) return `${writeBlockedReason(false, ['pireview.setup'])} Scrum Masters and Tool Owners set up the form.`
  if (git.isSample) return 'Synthetic sample data is loaded: the PI Review form is not saved to Git. Fetch your data first.'
  if (!git.connected) return 'Connect Git storage (My settings → Servers and PATs) to change the PI Review form; it is shared through Git.'
  if (git.readOnly) return 'View only: your Git token can read but not save.'
  if (state.error) return `${piFormFile} could not be read from Git, so the form cannot be changed here: ${state.error}`
  if (!state.loaded) return 'The PI Review form is still being read from Git.'
  return ''
}
