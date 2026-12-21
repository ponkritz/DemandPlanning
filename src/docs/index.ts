// The project documents shown on the Documentation page. They are bundled from docs/ at build time, so the page always
// shows the documents of the running build. The user guide comes first (DOC-12), the Quick start second (DOC-16).
import userGuide from '../../docs/USER-GUIDE.md?raw'
import quickStart from '../../docs/QUICK-START.md?raw'
import requirements from '../../docs/REQUIREMENTS-SPECIFICATION.md?raw'
import testPlan from '../../docs/TEST-PLAN.md?raw'
import verification from '../../docs/VERIFICATION-PLAN.md?raw'
import uat from '../../docs/UAT-PLAN.md?raw'
import azureSetup from '../../docs/azure-devops-connection.md?raw'
import projectPlan from '../../docs/PROJECT-PLAN.md?raw'
import codeReviewBacklog from '../../docs/CODE-REVIEW-BACKLOG.md?raw'
import uiStandards from '../../docs/UI-STANDARDS.md?raw'
import validationPackage from '../../docs/VALIDATION-PACKAGE.md?raw'
import traceability from '../../docs/TRACEABILITY-MATRIX.md?raw'
import knownIssues from '../../docs/KNOWN-ISSUES.md?raw'
import handover from '../../docs/HANDOVER.md?raw'
import components from '../../docs/SOFTWARE-COMPONENTS.md?raw'
import swbom from '../../docs/SWBOM.md?raw'
import security from '../../docs/SECURITY-ASSESSMENT.md?raw'
import dfmea from '../../docs/DFMEA.md?raw'
import process from '../../docs/DEVELOPMENT-PROCESS.md?raw'
import cpReporting from '../../docs/CP_Release_Reporting_Implementation.md?raw'
import releaseNotes from '../../docs/RELEASE-NOTES.md?raw'
import configuration from '../../docs/CONFIGURATION-MANAGEMENT.md?raw'
import technicalDesign from '../../docs/TECHNICAL-DESIGN.md?raw'

// DOC-17: the documents are grouped by the phases of the V-model (VALIDATION-PACKAGE.md §1.1), in this order. The User
// guide and the Quick start come first, under Start here (DOC-12, DOC-16); they belong to phase 7.
export const docPhases = ['Start here', '1 Plan', '2 Design inputs', '3 Risk and security', '4 Design outputs', '5 Verification', '6 Validation', '7 Release and transfer', 'Reference'] as const
export type DocPhase = typeof docPhases[number]
export interface ProjectDoc { file: string; label: string; source: string; phase: DocPhase }
export const projectDocs: ProjectDoc[] = [
  { file: 'USER-GUIDE.md', label: 'User guide', source: userGuide, phase: 'Start here' },
  { file: 'QUICK-START.md', label: 'Quick start', source: quickStart, phase: 'Start here' },
  { file: 'VALIDATION-PACKAGE.md', label: 'Validation package', source: validationPackage, phase: '1 Plan' },
  { file: 'PROJECT-PLAN.md', label: 'Project plan', source: projectPlan, phase: '1 Plan' },
  { file: 'DEVELOPMENT-PROCESS.md', label: 'Development process', source: process, phase: '1 Plan' },
  { file: 'CONFIGURATION-MANAGEMENT.md', label: 'Configuration management', source: configuration, phase: '1 Plan' },
  { file: 'REQUIREMENTS-SPECIFICATION.md', label: 'Requirements', source: requirements, phase: '2 Design inputs' },
  { file: 'UI-STANDARDS.md', label: 'UI standards', source: uiStandards, phase: '2 Design inputs' },
  { file: 'DFMEA.md', label: 'DFMEA', source: dfmea, phase: '3 Risk and security' },
  { file: 'SECURITY-ASSESSMENT.md', label: 'Security assessment', source: security, phase: '3 Risk and security' },
  { file: 'TECHNICAL-DESIGN.md', label: 'Technical design', source: technicalDesign, phase: '4 Design outputs' },
  { file: 'SOFTWARE-COMPONENTS.md', label: 'Software components', source: components, phase: '4 Design outputs' },
  { file: 'SWBOM.md', label: 'SWBOM', source: swbom, phase: '4 Design outputs' },
  { file: 'azure-devops-connection.md', label: 'Azure DevOps setup', source: azureSetup, phase: '4 Design outputs' },
  { file: 'VERIFICATION-PLAN.md', label: 'Verification plan', source: verification, phase: '5 Verification' },
  { file: 'TEST-PLAN.md', label: 'Test plan', source: testPlan, phase: '5 Verification' },
  { file: 'TRACEABILITY-MATRIX.md', label: 'Traceability matrix', source: traceability, phase: '5 Verification' },
  { file: 'CODE-REVIEW-BACKLOG.md', label: 'Code review backlog', source: codeReviewBacklog, phase: '5 Verification' },
  { file: 'UAT-PLAN.md', label: 'UAT plan', source: uat, phase: '6 Validation' },
  { file: 'RELEASE-NOTES.md', label: 'Release notes', source: releaseNotes, phase: '7 Release and transfer' },
  { file: 'KNOWN-ISSUES.md', label: 'Known issues', source: knownIssues, phase: '7 Release and transfer' },
  { file: 'HANDOVER.md', label: 'Handover to a new owner', source: handover, phase: '7 Release and transfer' },
  { file: 'CP_Release_Reporting_Implementation.md', label: 'CP release reporting brief', source: cpReporting, phase: 'Reference' },
]

// DOC-13: the user guide's screenshots, clips and their posters, bundled as files of this build (served from the app's
// own origin, or inlined as data: when tiny) — a document can never make the page load an image or video from elsewhere.
// Paths are as the documents write them, relative to docs/ (e.g. "user-guide/images/home.png").
const mediaFiles = import.meta.glob(['../../docs/user-guide/images/*.png', '../../docs/user-guide/media/*.webm', '../../docs/user-guide/media/*.png'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const docMedia = new Map(Object.entries(mediaFiles).map(([path, url]) => [path.replace('../../docs/', ''), url]))
export function mediaUrl(href: string): string | undefined {
  return docMedia.get(href.replace(/^\.\//, '').replace(/^docs\//, ''))
}
