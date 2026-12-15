// STT-06 The one check for text that must not be kept in a shared file: what looks like a secret and an e-mail address. Pure and tiny,
// so any module (also the main bundle's) can use it without loading the records or the story templates (QFC-18, RCF-04, RSK-06, IMP-04).
// STT-06: text that looks like a secret is never kept: an Azure DevOps PAT (52 characters a–z, 2–7, or the 84-character
// form), a GitHub token, a "Bearer …" header or a private key. Returns what was found ('' = nothing).
const secretPatterns: [RegExp, string][] = [
  [/(^|[^A-Za-z0-9])[a-z2-7]{52}(?![A-Za-z0-9])/, 'an Azure DevOps PAT'],
  [/(^|[^A-Za-z0-9])[A-Za-z0-9]{76}AZDO[A-Za-z0-9]{4}(?![A-Za-z0-9])/, 'an Azure DevOps PAT'],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/, 'a GitHub token'],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/i, 'a Bearer token'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
]
export function secretIn(text: string): string {
  return secretPatterns.find(([pattern]) => pattern.test(text))?.[1] ?? ''
}

export const emailPattern = /[^\s@]+@[^\s@]+\.[^\s@]+/
// Why a text cannot be stored ('' = it can): an e-mail address or what looks like a secret (STT-06).
export function textProblem(text: string): string {
  if (emailPattern.test(text)) return 'holds an e-mail address'
  const found = secretIn(text)
  return found ? `holds what looks like ${found}` : ''
}
