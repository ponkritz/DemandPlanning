// NFR-08: what usePiFormSetup needs to read, write and apply the PI Review form setup — loaded on its first use, so
// the PI Review modules are not part of the main script.
import { piFormFile } from './fileNames.ts'
import { formSetupProblems } from './piReviewPost.ts'
import { parsePiFormSetup, type PiFormSetup } from './piReviewSetup.ts'

export { builtInSetup, serializePiFormSetup, withFormerHeadings } from './piReviewSetup.ts'
export { setDiscussionsFrom } from './piReview.ts'
export { reviewStartOf } from './piReviewStart.ts'

// The strict reader: the file's shape, then the read-back of a review written with it.
export function readPiFormSetup(text: string): PiFormSetup {
  const setup = parsePiFormSetup(text)
  const problems = formSetupProblems(setup)
  if (problems.length) throw new Error(`${piFormFile} cannot be used: ${problems.join(' ')}`)
  return setup
}
