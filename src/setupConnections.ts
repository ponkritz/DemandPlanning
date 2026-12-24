import { collectionUrlFrom, serverKey } from './azureCredentials.ts'
import { isCloudBase } from './azureClient.ts'
import { secretIn } from './secretText.ts'

// CON-258 The connections of the team, one row per place that needs a token: the Git storage (type GIT) and each Azure
// DevOps server (type ADO). The list — its order, each row's own name, how to get access and where the token is made —
// is shared in Git with the setup links (setup-links.json); Get started shows the same rows in the same order. A row
// never holds a token: a text that looks like one is refused, and dropped when read.
export type ConnectionType = 'git' | 'ado'
export interface SetupConnection { type: ConnectionType; name: string; serverUrl?: string; organization?: string; link?: string; help?: string; required?: boolean }
export const typeLabel: Record<ConnectionType, string> = { git: 'GIT', ado: 'ADO' }
export const connectionLimits = { rows: 50, name: 60, help: 1000 } as const
export const gitConnectionKey = 'git'

const httpsLink = (value: string) => { try { const url = new URL(value.trim()); return url.protocol === 'https:' && value.length <= 2000 && !url.username && !url.password ? url.toString() : '' } catch { return '' } }
// The key a token is kept under: 'git', or the server as every connection on it names it. '' for an unusable address.
export function setupConnectionKey(row: Pick<SetupConnection, 'type' | 'serverUrl' | 'organization'>): string {
  if (row.type === 'git') return gitConnectionKey
  try { const base = collectionUrlFrom(row.serverUrl ?? '', row.organization ?? ''); return serverKey({ url: base, ...(isCloudBase(base) ? {} : { baseUrl: base }) }) } catch { return '' }
}
// NAV-103: the key of a dev.azure.com organization, from its name or its pasted address; '' when it is neither.
export function cloudKey(value: string): string {
  const text = value.trim(), pasted = /^(?:https:\/\/)?dev\.azure\.com\/([^/?#]+)/i.exec(text)
  let organization = text
  if (pasted) try { organization = decodeURIComponent(pasted[1]) } catch { return '' }
  return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(organization) ? setupConnectionKey({ type: 'ado', organization }) : ''
}
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

// Read field by field: an unknown type, a server without a usable address and a second row of one place are dropped; so
// are a link that is not https and a text that looks like a token.
export function normalizeSetupConnections(value: unknown): SetupConnection[] | undefined {
  if (!Array.isArray(value)) return undefined
  const rows: SetupConnection[] = [], keys = new Set<string>()
  for (const entry of value as unknown[]) {
    if (rows.length >= connectionLimits.rows || !entry || typeof entry !== 'object') continue
    const raw = entry as Record<string, unknown>
    const text = (key: string, limit: number) => typeof raw[key] === 'string' && !secretIn(raw[key] as string) ? (raw[key] as string).trim().slice(0, limit) : ''
    if (raw.type !== 'git' && raw.type !== 'ado') continue
    const row: SetupConnection = { type: raw.type, name: text('name', connectionLimits.name) }
    if (row.type === 'ado') { row.serverUrl = text('serverUrl', 500); row.organization = text('organization', 200) }
    const key = setupConnectionKey(row).toLowerCase()
    if (!key || keys.has(key)) continue
    const link = httpsLink(text('link', 2000)), help = text('help', connectionLimits.help)
    keys.add(key); rows.push({ ...row, ...(link ? { link } : {}), ...(help ? { help } : {}), ...(raw.required === true && row.type === 'ado' ? { required: true } : {}) })
  }
  return rows.length ? rows : undefined
}

// Why a row cannot be saved, '' when it can. others: the keys of the other rows.
export function setupConnectionProblem(row: SetupConnection, others: string[]): string {
  if (!row.name.trim()) return 'Give the connection a name.'
  if (row.name.trim().length > connectionLimits.name) return `The name is longer than ${connectionLimits.name} characters.`
  if ((row.help ?? '').trim().length > connectionLimits.help) return `The instructions are longer than ${connectionLimits.help} characters.`
  for (const text of [row.name, row.help ?? '', row.link ?? '', row.serverUrl ?? '', row.organization ?? '']) { const found = secretIn(text); if (found) return `This looks like ${found}. Never write a token here: this list is shared with everyone.` }
  if (row.link?.trim() && !httpsLink(row.link)) return 'The token page must be an https link.'
  if (row.type === 'ado') {
    if (!row.organization?.trim()) return 'Enter the organization or collection.'
    const key = setupConnectionKey(row)
    if (!key) return 'The server address is not valid: https, or empty for dev.azure.com.'
    if (others.some((other) => same(other, key))) return 'This server is already in the list.'
  } else if (others.includes(gitConnectionKey)) return 'The app uses one Git storage, and it is already in the list.'
  return ''
}

// A server the shared setup uses: the Time Writing connection, the streams and the presets.
export interface UsedServer { key: string; label: string; serverUrl: string; organization: string; uses: string[]; timeWriting: boolean }
export interface SetupRow extends SetupConnection { key: string; where: string; uses: string[]; timeWriting: boolean }
// The rows as shown: the saved list in its order, then what it lacks — the Git storage first, the Time Writing server,
// the other servers. links: the token pages set before the list existed (NAV-40), used while a row has no page of its own.
export function setupRows(saved: SetupConnection[] | undefined, servers: UsedServer[], git: { where: string }, links: { github?: string; azure?: string; tfs?: string } = {}): SetupRow[] {
  const rows: SetupRow[] = []
  const add = (row: SetupConnection) => {
    const key = setupConnectionKey(row), server = servers.find((entry) => same(entry.key, key))
    if (!key || rows.some((entry) => same(entry.key, key))) return
    const base = row.type === 'ado' ? collectionUrlFrom(row.serverUrl ?? '', row.organization ?? '') : ''
    const link = row.link || (row.type === 'git' ? links.github : server?.timeWriting ? links.azure : isCloudBase(base) ? `${base}/_usersSettings/tokens` : links.tfs)
    const { link: _link, ...rest } = row
    rows.push({ ...rest, key: server?.key ?? key, name: row.name || (row.type === 'git' ? 'Git storage' : server?.timeWriting ? 'Azure DevOps · Time Writing' : server?.label ?? base.replace(/^https:\/\//, '')), where: row.type === 'git' ? git.where : base.replace(/^https:\/\//, ''), uses: row.type === 'git' ? ['Shared setup'] : server?.uses ?? [], timeWriting: Boolean(server?.timeWriting), ...(link ? { link } : {}) })
  }
  const list = saved ?? []
  if (!list.some((row) => row.type === 'git')) add({ type: 'git', name: '' })
  for (const row of list) add(row)
  for (const server of [...servers].sort((a, b) => Number(b.timeWriting) - Number(a.timeWriting))) add({ type: 'ado', name: '', serverUrl: server.serverUrl, organization: server.organization })
  return rows
}
// CON-261: whether Get started asks for the row's token as a mandatory step. The Git storage and the Time Writing server
// always are (the app does not work without them); any other server as the Tool Owner set it, Optional by default.
export const alwaysRequired = (row: Pick<SetupRow, 'type' | 'timeWriting'>) => row.type === 'git' || row.timeWriting
export const isRequired = (row: Pick<SetupRow, 'type' | 'timeWriting' | 'required'>) => alwaysRequired(row) || row.required === true
// The rows written back as the shared list.
export const rowsToSave = (rows: SetupRow[]): SetupConnection[] => rows.map(({ type, name, serverUrl, organization, link, help, required }) => ({ type, name: name.trim(), ...(type === 'ado' ? { serverUrl: (serverUrl ?? '').trim(), organization: (organization ?? '').trim() } : {}), ...(link?.trim() ? { link: link.trim() } : {}), ...(help?.trim() ? { help: help.trim() } : {}), ...(required && type === 'ado' ? { required: true } : {}) }))
export function moveRow<T>(rows: T[], from: number, by: -1 | 1): T[] {
  const to = from + by
  if (from < 0 || to < 0 || from >= rows.length || to >= rows.length) return rows
  const next = [...rows]; [next[from], next[to]] = [next[to], next[from]]; return next
}
