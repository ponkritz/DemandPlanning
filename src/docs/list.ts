// DOC-01, DOC-17: the documents of the Tool Documentation page — name and V-model phase, without their text (src/docs/index.ts
// bundles that), so the search and Home can find a document by name without loading any (NAV-105).
// The phases are those of the V-model (VALIDATION-PACKAGE.md §1.1), in this order. The User guide and the Quick start come
// first, under Start here (DOC-12, DOC-16); they belong to phase 7.
export const docPhases = ['Start here', '1 Plan', '2 Design inputs', '3 Risk and security', '4 Design outputs', '5 Verification', '6 Validation', '7 Release and transfer', 'Reference'] as const
export type DocPhase = typeof docPhases[number]
export interface DocEntry { file: string; label: string; phase: DocPhase }
export const docList: DocEntry[] = [
  { file: 'USER-GUIDE.md', label: 'User guide', phase: 'Start here' },
  { file: 'QUICK-START.md', label: 'Quick start', phase: 'Start here' },
  { file: 'VALIDATION-PACKAGE.md', label: 'Validation package', phase: '1 Plan' },
  { file: 'PROJECT-PLAN.md', label: 'Project plan', phase: '1 Plan' },
  { file: 'DEVELOPMENT-PROCESS.md', label: 'Development process', phase: '1 Plan' },
  { file: 'CONFIGURATION-MANAGEMENT.md', label: 'Configuration management', phase: '1 Plan' },
  { file: 'REQUIREMENTS-SPECIFICATION.md', label: 'Requirements', phase: '2 Design inputs' },
  { file: 'RETIRED-REQUIREMENTS.md', label: 'Retired requirements', phase: '2 Design inputs' },
  { file: 'UI-STANDARDS.md', label: 'UI standards', phase: '2 Design inputs' },
  { file: 'DFMEA.md', label: 'DFMEA', phase: '3 Risk and security' },
  { file: 'SECURITY-ASSESSMENT.md', label: 'Security assessment', phase: '3 Risk and security' },
  { file: 'TECHNICAL-DESIGN.md', label: 'Technical design', phase: '4 Design outputs' },
  { file: 'APP-MAP.md', label: 'Mind map', phase: '4 Design outputs' },
  { file: 'DATA-FLOW.md', label: 'Data flow', phase: '4 Design outputs' },
  { file: 'SOFTWARE-COMPONENTS.md', label: 'Software components', phase: '4 Design outputs' },
  { file: 'SWBOM.md', label: 'SWBOM', phase: '4 Design outputs' },
  { file: 'azure-devops-connection.md', label: 'Azure DevOps setup', phase: '4 Design outputs' },
  { file: 'VERIFICATION-PLAN.md', label: 'Verification plan', phase: '5 Verification' },
  { file: 'TEST-PLAN.md', label: 'Test plan', phase: '5 Verification' },
  { file: 'TRACEABILITY-MATRIX.md', label: 'Traceability matrix', phase: '5 Verification' },
  { file: 'CODE-REVIEW-BACKLOG.md', label: 'Code review backlog', phase: '5 Verification' },
  { file: 'UAT-PLAN.md', label: 'UAT plan', phase: '6 Validation' },
  { file: 'RELEASE-NOTES.md', label: 'Release notes', phase: '7 Release and transfer' },
  { file: 'KNOWN-ISSUES.md', label: 'Known issues', phase: '7 Release and transfer' },
  { file: 'FIXED-ISSUES.md', label: 'Fixed issues', phase: '7 Release and transfer' },
  { file: 'HANDOVER.md', label: 'Handover to a new owner', phase: '7 Release and transfer' },
  { file: 'MOVE-GUIDE.md', label: 'Moving the app', phase: '7 Release and transfer' },
  { file: 'CP_Release_Reporting_Implementation.md', label: 'CP release reporting', phase: 'Reference' },
]
// DOC-15: the Version history is an entry of its own (a table read from the release notes), right before them.
export const historyTab = 'version-history'
export const docEntries: DocEntry[] = docList.flatMap((entry) => entry.file === 'RELEASE-NOTES.md' ? [{ file: historyTab, label: 'Version history', phase: entry.phase }, entry] : [entry])
