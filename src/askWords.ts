// HLP-18: the words people use for the words of the documents — abbreviations, synonyms and typing errors. Fixed lists
// of this build and the documents' own words: nothing is learned, sent or stored.

// An abbreviation and what it stands for. The abbreviation itself still counts.
export const abbreviations: Record<string, string> = {
  dp: 'digital platform', cp: 'clinical platform', iocc: 'interoperability', ecp: 'ien capabilities', tv: 'tool validations', tw: 'time writing',
  bh: 'backlog health', dod: 'definition of done', po: 'product owner', pm: 'people manager', sm: 'scrum master', oe: 'original estimate',
  ado: 'azure devops', tfs: 'azure devops', ppt: 'powerpoint', pptx: 'powerpoint', xls: 'excel', xlsx: 'excel',
}

// What people say in several words for one thing of the app.
const phrases: [RegExp, string][] = [
  [/\b(?:without (?:an? )?(?:owner|assignee)|assigned to (?:nobody|no one)|nobody assigned)\b/g, 'unassigned'],
  [/\b(?:(?:see|look at|open) (?:the )?app )?as (?:another|a different|someone) (?:person|user|role|else)\b/g, 'view as person'],
  [/\b(?:text|letters|font|everything) (?:bigger|larger|smaller)\b/g, 'zoom'],
  [/\bdark (?:mode|colou?rs?)\b/g, 'dark theme'],
  [/\bwhat(?:s| is)? (?:changed|new)\b/g, 'version history changes'],
  [/\bfirst steps\b/g, 'get started'],
  [/\bget rid of\b/g, 'remove'],
  [/\bget (?:it |them |this |that )?back\b/g, 'restore'],
  [/\b(?:without|no) (?:the )?(?:internet|network|connection)\b/g, 'offline'],
  [/\bhalf days?\b/g, 'part time'],
  [/\b(?:warn|tell|notify|inform) (?:everybody|everyone|the team|all people)\b/g, 'reminder'],
  [/\b(?:that |which )?(?:i|we) (?:no longer|dont|do not) (?:need|use|want)(?: any ?more)?\b/g, ''],
  [/\bwho (?:has |have )?changed\b/g, 'change log'],
  [/\bmonth (?:is |gets |will be )?close[sd]?\b|\bclos(?:e|es|ed|ing) (?:a|the|this) month\b/g, 'month lock'],
  [/\b(?:has |have )?left (?:the |our )?(?:company|team|job)\b/g, 'mark as left'],
]
export const readPhrases = (normalized: string) => phrases.reduce((text, [said, meant]) => text.replace(said, meant), normalized)

// Words that mean the same in this app: any word of a row finds the others (light stems, so one form is enough).
const synonymRows = [
  'greyed disabled inactive', 'notice announcement broadcast reminder', 'overloaded overbooked overworked', 'holiday vacation leave absence pto',
  'refresh reload fetch', 'split group', 'empty missing blank', 'accidentally mistake', 'undo revert restore', 'slow fast speed', 'connect connection', 'spreadsheet file', 'latest newest newer', 'token pat', 'error fail', 'role right permission access', 'person people colleague member',
  'formula calculate computed', 'excel csv spreadsheet', 'powerpoint slide presentation deck', 'publish send', 'remove delete',
  'create new', 'change edit modify update', 'upload import', 'lock close freeze', 'stored kept saved', 'chart graph diagram', 'choose select pick',
  'sample demo', 'several bulk multiple many', 'start begin', 'menu navigation sidebar', 'order sequence', 'left leaver',
  'expired 401 403', 'task activity', 'install download', 'book write enter log', 'replace swap',
]
export const synonyms = (stem: (word: string) => string): Map<string, Set<string>> => {
  const out = new Map<string, Set<string>>()
  for (const row of synonymRows) {
    const all = row.split(' ').map(stem)
    for (const word of all) for (const other of all) if (other !== word) out.set(word, (out.get(word) ?? new Set()).add(other))
  }
  return out
}

// How far two words are apart: letters added, left out, changed or swapped with the next one; over `max` counts as max + 1.
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, at) => at)
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i]
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    before = last; last = row
  }
  return Math.min(last[b.length], max + 1)
}
// The word of the documents a misspelled one means: one letter off, or two in a word of eight letters or more, with the
// same first letter (a word of four letters: only two letters swapped, "roel"); the nearest, then the most used. Undefined when nothing is near.
export function nearest(word: string, vocabulary: Map<string, number>): string | undefined {
  const max = word.length >= 8 ? 2 : 1
  let best: { word: string; far: number; count: number; long: number } | undefined
  for (const [candidate, count] of vocabulary) {
    if (candidate[0] !== word[0] || candidate.length < 4 || Math.abs(candidate.length - word.length) > max) continue
    if (word.length < 5 && [...candidate].sort().join('') !== [...word].sort().join('')) continue
    const far = distance(word, candidate, max)
    // A letter is more often left out than added.
    const long = Math.sign(candidate.length - word.length)
    if (far <= max && (!best || far < best.far || (far === best.far && (long !== best.long ? long > best.long : count > best.count)))) best = { word: candidate, far, count, long }
  }
  return best?.word
}

// HLP-19: the two things a comparison asks about, in the question's own words.
const sides = [
  /^(?:what (?:is|are) (?:the )?|whats (?:the )?|show (?:me )?(?:the )?|the )?differences? (?:between|of) (?:the |an? )?(.+?) (?:and|vs|versus|to) (?:the |an? )?(.+)$/,
  /^(?:please )?compare (?:the |an? )?(.+?) (?:and|with|to|vs|versus) (?:the |an? )?(.+)$/,
  /^how (?:is|are|does|do) (?:the |an? )?(.+?) (?:different|differ) (?:from|to|than) (?:the |an? )?(.+)$/,
  /^(?:the |an? )?(.+?) (?:vs|versus) (?:the |an? )?(.+)$/,
]
const either = /^(?:the |an? )?(.+?) or (?:the |an? )?(.+)$/
// certain: the question says it is a comparison; "X or Y" is one only when both are known things.
export function comparison(question: string): { left: string; right: string; certain: boolean } | undefined {
  const normalized = question.replace(/^(?:explain|should i use|when (?:do|should) i use|what about|do i need) /, '')
  for (const cue of sides) { const found = cue.exec(normalized); if (found) return { left: found[1], right: found[2], certain: true } }
  const found = either.exec(normalized)
  return found ? { left: found[1], right: found[2], certain: false } : undefined
}
