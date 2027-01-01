import type { BaselineRule, ReleaseScope } from './baseline'

export interface PeriodControl {
  month: string
  planningDeadline: string
  actualsDeadline: string
  planningLocked: boolean
  actualsLocked: boolean
  planningExtendedUntil?: string
  actualsExtendedUntil?: string
  extensionReason?: string
  updatedAt: string
  updatedBy: string
}

export interface AuditEvent {
  id: string
  timestamp: string
  actor: string
  action: string
  entity: string
  entityId: string
  detail: string
}

export interface AppState {
  schemaVersion: number
  periods: PeriodControl[]
  audits: AuditEvent[]
  azureWorkItems?: AzureWorkItem[]
  azureBacklogScope?: { organization: string; project: string; team: string; itemKeys: string[]; areaPaths: string[]; fetchedAt: string; sample?: boolean }
  // NAV-40: the token pages linked from Get started (shared in Git with the planning data). NAV-102: guideOff — Get started never opens by itself, for everyone.
  setupLinks?: { github?: string; azure?: string; tfs?: string; guideOff?: true; connections?: import('./setupConnections').SetupConnection[] }
  capacitySettings?: { teamCapacityDeductions?: { travel: number; breaks: number; meetings: number }; actualsNotUpdatedBelow?: number; planningNotCompletedBelow?: number; absenceEpicId?: number; hoursPerDay?: number; overloadedAt?: number; availableBelow?: number; sharedTime?: { id: number; kind: 'holiday' | 'activity'; scope: string; label?: string }[]; standardHours?: { label: string; hours: number }[]; oldCalcExcludedScopes?: string[] }
  baselineRules?: BaselineRule[]
  releaseScopes?: ReleaseScope[]
  resourceProfiles?: Record<string, { region?: string; role?: string; reportsTo?: string; peopleManager?: boolean; sample?: boolean }>
  releaseSource?: { sample?: boolean; organization: string; project: string; query: string; fetchedAt: string; items: AzureWorkItem[]; columns?: { ref: string; name: string; type?: 'number' | 'date' }[]; orderBy?: { ref: string; desc: boolean }[]; unresolved?: string[] }
  // The design default of every table (UI-12), normalized on read (tableDefaults.ts).
  tableDefaults?: unknown
  releaseSourceSettings?: { streamSegment?: number; releasePattern?: string; approvalDateField?: string; matchThreshold?: number; namingPatterns?: unknown; featureEpics?: Record<string, number[]>; bulkEpics?: unknown; dpBulkDates?: unknown; dpMilestoneSprints?: unknown; dpBulkDatesByStream?: unknown; dpMilestoneSprintsByStream?: unknown; toolValidations?: unknown; modelReleases?: unknown; ienPulse?: unknown; streamSources?: unknown }
  // Read-only snapshots from additional Azure connections (backlog views, document sources such as Vault, reference data).
  // Windchill views' last results (Settings → Windchill views), fetched from the desktop app or loaded from Git.
  windchillSources?: { viewId: string; name: string; fetchedAt: string; query: string; columns: string[]; rows: Record<string, unknown>[]; next?: string; fromGit?: boolean }[]
  // TVL-31: parentTitles — on the Tool Validations Signed documents query, the titles of Parents that are no tool of
  // the Tools query (e.g. retired tools), read by ID at ↻ (or why not), kept with the fetched rows.
  azureSources?: { connectionId: string; name: string; role: 'documents' | 'reference' | 'backlog-view' | 'release-source'; fromGit?: boolean; organization: string; project: string; query: string; fetchedAt: string; items: AzureWorkItem[]; columns?: { ref: string; name: string; type?: 'number' | 'date' }[]; orderBy?: { ref: string; desc: boolean }[]; unresolved?: string[]; parentTitles?: Record<string, { title: string } | { error: string }> }[]
}

export interface AzureWorkItem {
  key: string
  id: number
  organization: string
  project: string
  title: string
  description?: string
  // PIR-196: the Acceptance Criteria field (Microsoft.VSTS.Common.AcceptanceCriteria, rich text) when it holds text.
  acceptanceCriteria?: string
  storyPoints?: number
  originalEstimate?: number
  completedWork?: number
  remainingWork?: number
  createdDate?: string
  createdBy?: string
  workItemType: string
  state: string
  assignedTo: string
  assignedToEmail?: string
  areaPath: string
  iterationPath: string
  parentId?: number
  targetDate?: string
  closedDate?: string
  // Where closedDate came from when the item has no Closed Date (owner decision 10).
  closedDateFrom?: 'state-change' | 'resolved' | 'history'
  changedDate?: string
  // PIR-205: the number of comments in the item's Discussion (System.CommentCount) when Azure DevOps returns it; 0 lets
  // a Discussion read skip the request.
  commentCount?: number
  changedBy?: string
  approvalDate?: string
  // Values of the connection query's selected columns (read-only views), keyed by field reference name.
  fields?: Record<string, string | number | boolean | null>
  tags: string
  url: string
  syncedAt: string
}

// Release planning record (TFS / Windchill / manual): milestone dates per release, kept beside the Azure data.
export type ReleaseMilestone = 'PRD' | 'SFV' | 'DT' | 'PR' | 'Design Review'
