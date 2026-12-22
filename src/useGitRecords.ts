/* eslint-disable react-hooks/exhaustive-deps -- the refs and functions passed in are
   useGitStorage's own (one hook split into parts): the linter cannot see that and reports what it did not in one hook. */
import { useCallback } from 'react'
import { siblingConfig, type GitConfig } from './gitStorage'
import { mergeRecordsSetupText, recordsSetupFile } from './recordsSetup'
import type { GitTracking } from './useGitTracking'
import type { GitSaveQueue } from './useGitSaveQueue'

// RSK-05: the one path of the project risks (src/risks.ts names it too; that module is loaded on demand, NFR-08).
const risksFilePath = 'risks/risks.json'
// The shared records (RSK-05, IMP-03, AII-04): per kind its one fixed path, its name in a message and its merge — the
// merge is loaded with the kind's module at the save (NFR-08).
const recordFiles = {
  risks: { path: risksFilePath, name: 'risks', merge: async () => (await import('./risks')).mergeRisksText },
  improvements: { path: 'improvements/improvements.json', name: 'improvements', merge: async () => (await import('./improvements')).mergeImprovementsText },
  initiatives: { path: 'ai-initiatives/ai-initiatives.json', name: 'AI initiatives', merge: async () => (await import('./aiInitiatives')).mergeInitiativesText },
}
export type RecordFileKind = keyof typeof recordFiles

type RecordsNeeds = Pick<GitTracking, 'trackRead'> & Pick<GitSaveQueue, 'queueText'> & {
  isSample: boolean
  config: GitConfig | null
  token: string
  readOnly: boolean
}

// Part of useGitStorage: the shared records — risks, scopes for improvement and AI initiatives — and their setup.
export function useGitRecords({ isSample, config, token, readOnly, trackRead, queueText }: RecordsNeeds) {
  // RSK-05, RSK-06: the project risks — one file, risks/risks.json next to the planning data, and only that path. Read
  // by everyone with Git storage; saved with a token that can write, queued and merged by the risks' id with what others
  // saved meanwhile (GIT-17; the merge refuses a file that cannot be used or would pass its limits, so nothing is written
  // over it). Never with the synthetic sample, never in View as (writeTextFile refuses, CON-89).
  // IMP-03, AII-04: scopes for improvement and AI initiatives are files of their own, read and saved the same way —
  // one fixed path per kind, and only that path; the risks file is never written for them.
  const readRecords = useCallback(async (kind: RecordFileKind) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, recordFiles[kind].path), token)
  }, [config, token])
  async function writeRecords(kind: RecordFileKind, text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    if (readOnly) throw new Error(`Your Git token is read-only: it cannot save ${recordFiles[kind].name}.`)
    return queueText(siblingConfig(config, recordFiles[kind].path), token, text, commitMessage, { load: recordFiles[kind].merge })
  }
  // REC-08: the setup of the records per kind (records-setup.json next to the planning data). Read by everyone with Git
  // storage at start; saved queued and merged per kind (GIT-17) with a token that can write. Never with the sample.
  const readRecordSetup = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, recordsSetupFile), token)
  }, [config, token])
  async function writeRecordsSetup(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    if (readOnly) throw new Error('Your Git token is read-only: it cannot save the setup of risks, improvements and AI initiatives.')
    return queueText(siblingConfig(config, recordsSetupFile), token, text, commitMessage, mergeRecordsSetupText)
  }
  // REC-33…REC-35: the History of a kind's entries — its own file beside the data file (src/recordHistory.ts), read by
  // everyone with Git storage, written after a save of the kind's data (queued, merged by log entry, GIT-17). Never with
  // the sample, never with a read-only token, never in View as (writeTextFile refuses, CON-89).
  const readRecordHistory = useCallback(async (kind: RecordFileKind) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const { historyPaths } = await import('./recordHistory')
    return trackRead(siblingConfig(config, historyPaths[kind]), token)
  }, [config, token])
  async function writeRecordHistory(kind: RecordFileKind, text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    if (readOnly) throw new Error(`Your Git token is read-only: it cannot save the History of ${recordFiles[kind].name}.`)
    const { historyPaths, mergeRecordHistoryText } = await import('./recordHistory')
    return queueText(siblingConfig(config, historyPaths[kind]), token, text, commitMessage, mergeRecordHistoryText(kind))
  }
  const readRisks = useCallback(() => readRecords('risks'), [readRecords])
  const writeRisks = (text: string, commitMessage: string) => writeRecords('risks', text, commitMessage)
  return { readRecords, writeRecords, readRecordHistory, writeRecordHistory, readRecordSetup, writeRecordsSetup, readRisks, writeRisks }
}
