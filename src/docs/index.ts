// The project documents shown on the Tool Documentation page. They are bundled from docs/ at build time, so the page always
// shows the documents of the running build. The user guide comes first (DOC-12), the Quick start second (DOC-16).
import userGuide from '../../docs/USER-GUIDE.md?raw'
import quickStart from '../../docs/QUICK-START.md?raw'
import requirements from '../../docs/REQUIREMENTS-SPECIFICATION.md?raw'
import retired from '../../docs/RETIRED-REQUIREMENTS.md?raw'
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
import fixedIssues from '../../docs/FIXED-ISSUES.md?raw'
import handover from '../../docs/HANDOVER.md?raw'
import moveGuide from '../../docs/MOVE-GUIDE.md?raw'
import components from '../../docs/SOFTWARE-COMPONENTS.md?raw'
import swbom from '../../docs/SWBOM.md?raw'
import security from '../../docs/SECURITY-ASSESSMENT.md?raw'
import dfmea from '../../docs/DFMEA.md?raw'
import process from '../../docs/DEVELOPMENT-PROCESS.md?raw'
import cpReporting from '../../docs/CP_Release_Reporting_Implementation.md?raw'
import releaseNotes from '../../docs/RELEASE-NOTES.md?raw'
import configuration from '../../docs/CONFIGURATION-MANAGEMENT.md?raw'
import appMap from '../../docs/APP-MAP.md?raw'
import dataFlow from '../../docs/DATA-FLOW.md?raw'
import technicalDesign from '../../docs/TECHNICAL-DESIGN.md?raw'
import { docList, type DocEntry } from './list'

// The names, order and phases are in ./list.ts; every document there has its text here.
const sources: Record<string, string> = {
  'USER-GUIDE.md': userGuide,
  'QUICK-START.md': quickStart,
  'VALIDATION-PACKAGE.md': validationPackage,
  'PROJECT-PLAN.md': projectPlan,
  'DEVELOPMENT-PROCESS.md': process,
  'CONFIGURATION-MANAGEMENT.md': configuration,
  'REQUIREMENTS-SPECIFICATION.md': requirements,
  'RETIRED-REQUIREMENTS.md': retired,
  'UI-STANDARDS.md': uiStandards,
  'DFMEA.md': dfmea,
  'SECURITY-ASSESSMENT.md': security,
  'TECHNICAL-DESIGN.md': technicalDesign,
  'APP-MAP.md': appMap,
  'DATA-FLOW.md': dataFlow,
  'SOFTWARE-COMPONENTS.md': components,
  'SWBOM.md': swbom,
  'azure-devops-connection.md': azureSetup,
  'VERIFICATION-PLAN.md': verification,
  'TEST-PLAN.md': testPlan,
  'TRACEABILITY-MATRIX.md': traceability,
  'CODE-REVIEW-BACKLOG.md': codeReviewBacklog,
  'UAT-PLAN.md': uat,
  'RELEASE-NOTES.md': releaseNotes,
  'KNOWN-ISSUES.md': knownIssues,
  'FIXED-ISSUES.md': fixedIssues,
  'HANDOVER.md': handover,
  'MOVE-GUIDE.md': moveGuide,
  'CP_Release_Reporting_Implementation.md': cpReporting,
}
export interface ProjectDoc extends DocEntry { source: string }
export const projectDocs: ProjectDoc[] = docList.map((entry) => ({ ...entry, source: sources[entry.file] ?? '' }))

// DOC-13, DOC-29: the user guide's screenshots, clips and their posters, and the charts of docs/diagrams, bundled as files of this build (served from the app's
// own origin, or inlined as data: when tiny) — a document can never make the page load an image or video from elsewhere.
// Paths are as the documents write them, relative to docs/ (e.g. "user-guide/images/home.png").
const mediaFiles = import.meta.glob(['../../docs/user-guide/images/*.png', '../../docs/user-guide/media/*.webm', '../../docs/user-guide/media/*.png', '../../docs/diagrams/*.svg'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const docMedia = new Map(Object.entries(mediaFiles).map(([path, url]) => [path.replace('../../docs/', ''), url]))
export function mediaUrl(href: string): string | undefined {
  return docMedia.get(href.replace(/^\.\//, '').replace(/^docs\//, ''))
}
