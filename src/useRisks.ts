import { riskRecords } from './risks'
import type { GitStorage } from './useGitStorage'
import { useRecords, type RecordsWho } from './useRecords'

// RSK-05…RSK-07: the project risks as the app holds them — the shared records' hook (src/useRecords.ts) for the risks
// file. Loaded on demand with the Record risk pop-up (NFR-08): nothing of it is in the main script.
export type RisksWho = RecordsWho
export const useRisks = (git: GitStorage, who: RisksWho) => useRecords(git, who, riskRecords.any)
export type RisksStore = ReturnType<typeof useRisks>
