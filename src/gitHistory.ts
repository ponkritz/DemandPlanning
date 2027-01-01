import { api, failure, gitFetch, headers, saverOf, siblingConfig, type Fetch, type GitConfig, type Saver } from './gitStorage.ts'
import type { AuditEvent } from './domain.ts'
import type { PlanningPart } from './planningSplit.ts'

// GIT-67: the Git history page — the commits of the data repository (Git storage), newest first, 100 per read. Read
// only. The owner of a change is the app user its message names (GIT-22), else the commit's own author name; the email
// likewise. Nothing is kept in the browser.
export const historyPageSize = 100
export interface GitChange { sha: string; date: string; text: string; owner: string; email: string; inApp: boolean; details: string[] }

// The files offered as a filter: [path beside the planning data ('' = everything), label].
export const historyFiles: [string, string][] = [
  ['', 'All files'], ['setup', 'Planning data and setup'], ['access.json', 'Roles and rights'], ['people-access-log', 'People and access log'],
  ['azure-views.json', 'Stream mapping'], ['azure-data', 'On-premises stream data'], ['windchill-data', 'Windchill exports'],
  ['on-demand', 'On-Demand pages'], ['dashboards', 'Dashboards'], ['risks', 'Risks'], ['improvements', 'Improvements'], ['ai-initiatives', 'AI initiatives'],
  ['pi-review', 'PI Review'], ['lte-snapshots', 'Snapshots (retired)'], ['broadcasts.json', 'Reminders'], ['windchill-reminder.json', 'Windchill reminder'], ['windchill-guide', 'Windchill guide pictures'], ['menu-layout.json', 'Menu groups & pages'],
]

// The first line of the message without the stamps the app adds ("[saved …]", "[by …]").
export const changeText = (message: string) => message.split('\n')[0].replace(/\s*\[(?:saved|by) [^\]]*\]/g, '').trim().slice(0, 300)

// GIT-68: what a save changed, one line per change, below the first line of the commit message ("- …"). Brackets that
// look like the app's stamps are taken out of a line, so a change can never name another person as the saver.
const maxDetails = 30
const cleanDetail = (line: string) => line.replace(/\s+/g, ' ').replace(/\[(by|saved) /gi, '($1 ').trim().slice(0, 300)
export function withDetails(message: string, details: string[]): string {
  const lines = [...new Set(details.map(cleanDetail).filter(Boolean))]
  const more = lines.length - maxDetails
  return lines.length ? `${message.trim()}\n\n${lines.slice(0, maxDetails).map((line) => `- ${line}`).join('\n')}${more > 0 ? `\n- and ${more} more` : ''}` : message
}
export const detailsOf = (message: string) => message.split('\n').slice(1).filter((line) => /^\s*- /.test(line))
  .map((line) => line.replace(/^\s*- /, '').replace(/\s*\[(?:saved|by) [^\]]*\]/g, '').trim().slice(0, 300)).filter(Boolean).slice(0, maxDetails + 1)

// The recorded changes (audits) since the last load or save that belong to the parts being written, oldest first. A
// People and access save is its own commit (PAL-04) with its own message, so "Resource" and the Capacity roles are not here.
const partOfEntity: Record<string, PlanningPart> = { CapacitySettings: 'capacity', PeriodControl: 'capacity', Connections: 'setup-links', DesignDefaults: 'table-defaults', ReleaseSourceSettings: 'release-sources' }
export const changesSince = (audits: AuditEvent[], since: string, parts: readonly PlanningPart[]): string[] =>
  audits.filter((entry) => entry.timestamp >= since && entry.entityId !== 'capacity-roles' && !entry.detail.startsWith('Default Time tracking started') && parts.includes(partOfEntity[entry.entity])).map((entry) => entry.detail).reverse()

// Whose changes are shown: '' everyone, 'me' the signed-in user, else an owner as listed. An email decides when there is one.
const same = (a: string, b: string) => Boolean(a) && a.trim().toLowerCase() === b.trim().toLowerCase()
export const isMine = (row: Pick<GitChange, 'owner' | 'email'>, me: Saver) => row.email && me.email ? same(row.email, me.email) : same(row.owner, me.name ?? '')
export const ownerLabel = (row: Pick<GitChange, 'owner' | 'email'>) => row.owner || row.email

const text = (value: unknown, max = 200) => typeof value === 'string' ? value.trim().slice(0, max) : ''
export function gitChanges(body: unknown): GitChange[] {
  return (Array.isArray(body) ? body : []).flatMap((entry: { sha?: unknown; commit?: { message?: unknown; author?: { name?: unknown; email?: unknown; date?: unknown }; committer?: { date?: unknown } } }) => {
    if (typeof entry?.sha !== 'string' || !/^[0-9a-f]{40}$/.test(entry.sha)) return []
    const message = String(entry.commit?.message ?? ''), saver = saverOf(message), author = entry.commit?.author
    return [{
      sha: entry.sha, date: text(entry.commit?.committer?.date) || text(author?.date), text: changeText(message),
      // An app user known by one of the two only keeps the other empty: the commit's author may be another person's token.
      owner: saver ? saver.name ?? '' : text(author?.name, 100), email: saver ? saver.email ?? '' : text(author?.email), inApp: Boolean(saver), details: detailsOf(message),
    }]
  })
}

export async function readGitHistory(config: GitConfig, token: string, file: string, page: number, fetchImpl: Fetch = gitFetch): Promise<{ changes: GitChange[]; more: boolean }> {
  const target = siblingConfig(config, file), path = target.path.replace(/\/$/, '')
  const url = `${api}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/commits?${path ? `path=${encodeURIComponent(path)}&` : ''}sha=${encodeURIComponent(config.branch)}&per_page=${historyPageSize}&page=${page}`
  const response = await fetchImpl(url, { headers: headers(token), cache: 'no-store' })
  if (!response.ok) throw await failure(response, target, 'read the Git history')
  const body = await response.json() as unknown
  return { changes: gitChanges(body), more: Array.isArray(body) && body.length === historyPageSize }
}
export const commitUrl = (config: Pick<GitConfig, 'owner' | 'repo'>, sha: string) => `https://github.com/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/commit/${sha}`
