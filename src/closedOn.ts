import type { AzureWorkItem } from './domain'
import { approvalMonthOf } from './releaseQuery.ts'
import { isFinishedState } from './workStates.ts'

// FET-24, QV-105, PCK-04: the one rule for "when was it closed" of every page — the Closed Date, else (a finished item
// without one) its last change. The fetch fills the Closed Date from the State Change Date, the Resolved Date or the
// history where it can (closedHistory.ts).
export const closedOn = (item: Pick<AzureWorkItem, 'closedDate' | 'changedDate' | 'state'>) => item.closedDate ? item.closedDate : isFinishedState(item.state) ? item.changedDate : undefined
export const closedMonthOf = (item: Pick<AzureWorkItem, 'closedDate' | 'changedDate' | 'state'>, timeZone?: string) => approvalMonthOf(closedOn(item), timeZone)
