import { detectWorkEmail } from './azureDevOps.ts'
import { fetchProblemKind } from './setupGuide.ts'
import type { AzureConfig } from './azureClient.ts'

// CON-259 Your work email comes from your Azure DevOps token only, never typed: saving the token of the Time Writing
// server reads its owner from their work items (NAV-39) in the same step. A token Azure DevOps refuses is not saved; one
// whose owner cannot be read now (no work item yet, no connection) is saved, and the email is read again later.
export interface TokenOwner { save: boolean; email: string; tone: 'ok' | 'warning' | 'error'; text: string }
export const noWorkItemYet = 'No work item is assigned to, created or changed by you yet, so your email could not be read. Until then you have the default role. Ask your lead to assign you one work item, then press Try again.'
export async function readTokenOwner(config: AzureConfig, token: string, detect: typeof detectWorkEmail = detectWorkEmail): Promise<TokenOwner> {
  try {
    const found = await detect(config, token)
    return found ? { save: true, email: found.email, tone: 'ok', text: `You are ${found.name ? `${found.name}, ` : ''}${found.email}.` } : { save: true, email: '', tone: 'warning', text: noWorkItemYet }
  } catch (failure) {
    const message = failure instanceof Error ? failure.message : String(failure)
    if (fetchProblemKind(message) === 'auth') return { save: false, email: '', tone: 'error', text: `Azure DevOps refused this token: create a new one and try again. ${message}` }
    return { save: true, email: '', tone: 'warning', text: `Your email could not be read now: ${message} Press Try again later.` }
  }
}
