import { readAzureIterations, type AzureIteration } from './azureDevOps'
import { formSetupOf } from './piReviewWriter'
import { piOptions } from './piReview'
import { piCutoff, reviewStartOf } from './piReviewStart'
import { reminderDaysOf, type PiFormSetup } from './piReviewSetup'
import { closingPisOf, localDay, meetingDateOf } from './piReviewReminder'
import type { ReviewEnv } from './reviewEnv'

// NAV-111: whether a PI review is near — the days of the PI review reminder (PIR-216, PIR-217, PIR-219): from N days before the
// PI's end date until that date, or until the day before its PI Review meeting. Loaded after Home is drawn (NFR-08).
export function reviewNear(iterations: AzureIteration[], setup: PiFormSetup, now: Date): boolean {
  const options = piOptions(iterations, []), start = reviewStartOf(setup)
  return closingPisOf(options, piCutoff(start, iterations, options), localDay(now), reminderDaysOf(setup), (pi) => meetingDateOf(setup, pi)).length > 0
}
// The iteration tree is read once per day and connection; without a PAT, with the sample or after a failed read: not near.
let read: { key: string; list: Promise<AzureIteration[]> } | undefined
export async function piReviewNear(env: Pick<ReviewEnv, 'config' | 'pat' | 'isSample' | 'formSetup'>, now = new Date()): Promise<boolean> {
  const { config, pat, isSample } = env
  if (!config || !pat.trim() || isSample) return false
  const key = [config.baseUrl ?? '', config.organization, config.project, config.team, localDay(now)].join('|')
  if (read?.key !== key) read = { key, list: readAzureIterations(config, pat) }
  try { return reviewNear(await read.list, formSetupOf(env as ReviewEnv), now) } catch { read = undefined; return false }
}
