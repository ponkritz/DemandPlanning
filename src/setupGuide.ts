import type { SettingsTab } from './settingsTabs'
import { isRequired, type SetupRow } from './setupConnections.ts'

// The "Get started" guide: the few things a first-time user configures, in order, each with a live status read from
// the app: the team's connections, one step per row of My settings → Connections in the same order (CON-258), then
// Fetch data and the region. Required: the Git storage, the Time Writing server, the servers set as Mandatory (CON-261) and the fetch. The pop-up opens by itself while a required step is open (until dismissed).
export interface SetupFacts {
  gitConnected: boolean; gitReadOnly: boolean
  // email: the work email read from the token (CON-259). tokens: the rows whose token is saved here, by key.
  connections: SetupRow[]; tokens: string[]; email: string
  fetched: boolean; sample: boolean
  region?: string; canManage: boolean
  fetchProblem?: FetchProblemKind
  // NAV-103: the dev.azure.com organizations whose token is already saved here.
  organizations?: string[]
}
export type StepState = 'done' | 'todo' | 'blocked'
// NAV-41: why the Time Writing data could not be fetched — 'auth' (no, wrong or expired token), 'network' (no
// connection to Azure DevOps) or 'other'; it reopens the token step and the Fetch step of Get started.
export type FetchProblemKind = 'auth' | 'network' | 'other'
export interface FetchProblem { kind: FetchProblemKind; message: string; at: string }
export function fetchProblemKind(message: string): FetchProblemKind {
  if (/\b40[13]\b|unauthori[sz]ed|forbidden|expired|revoked|sign[- ]?in|credentials/i.test(message)) return 'auth'
  if (/failed to fetch|network|timed? ?out|offline|ENOTFOUND|ECONN|DNS|could not (?:be )?reach(?:ed)?|unreachable|cross-origin|CORS|\b50[234]\b/i.test(message)) return 'network'
  if (/\bPAT\b|token/i.test(message)) return 'auth'
  return 'other'
}
// input (NAV-38): the token the step needs, entered in the pop-up itself. connection: its row of the shared list, whose
// name is the title, whose instructions are shown as the help text and whose link opens the token page.
export type SetupInput = 'git-token' | 'pat'
export interface SetupStep { id: string; title: string; why: string; how: string[]; state: StepState; required: boolean; tab?: SettingsTab; section?: string; action?: 'fetch'; input?: SetupInput; connection?: SetupRow; needsEmail?: boolean; askOrganization?: { saved: string[] }; awaitsGit?: boolean }

export function setupSteps(facts: SetupFacts): SetupStep[] {
  const has = (row: SetupRow) => facts.tokens.includes(row.key)
  const timeWriting = facts.connections.find((row) => row.timeWriting), tokenReady = Boolean(timeWriting && has(timeWriting))
  // KB-419: before Git is connected no row is marked as the Time Writing server, but the shared list already holds it: the
  // dev.azure.com row named Time Writing, or the only one. Its own step takes the token; no second step is added.
  const cloud = timeWriting ? [] : facts.connections.filter((row) => /^https:\/\/dev\.azure\.com\//i.test(row.key))
  const early = cloud.find((row) => /time.?writing/i.test(row.name)) ?? (cloud.length === 1 ? cloud[0] : undefined)
  const step = (row: SetupRow): SetupStep => {
    if (row.type === 'git') return {
      id: 'git', title: row.name, required: true, tab: 'my', section: 'servers', input: 'git-token', connection: row,
      state: facts.gitConnected ? 'done' : 'todo',
      why: 'The team keeps its shared setup in one private GitHub repository: the Azure DevOps connections, Feature setup, holidays and common activities, regions and roles. Connecting it first fills the next steps for you.',
      how: ['My settings → Connections has it too.', 'Create a GitHub fine-grained token for this repository only: Contents Read, or Read and write to save.', 'Paste it here and press Connect.', ...(facts.gitConnected && facts.gitReadOnly ? ['Your token can read but not save: that is enough to use the app.'] : [])],
    }
    // CON-259: the email comes with the Time Writing token; without one the step stays open and offers Try again.
    if (row.timeWriting || row === early) return {
      id: 'pat', title: row.name, required: true, tab: 'my', section: 'servers', connection: row, input: 'pat',
      ...(!has(row) ? {} : row === early ? { awaitsGit: true } : facts.email ? {} : { needsEmail: true }),
      state: row !== early && has(row) && facts.email && facts.fetchProblem !== 'auth' ? 'done' : 'todo',
      why: 'The Time Writing backlog is where your Features, User Stories and month Tasks live. The app reads and updates it as you, with your own token; it stays in this browser only and is never saved to Git. Your work email is read from the token: it tells the app which work is yours.',
      how: ['In Azure DevOps: User settings → Personal access tokens → New token, scope Work Items: Read & write.', 'Paste it here and press Save PAT. One token covers every connection on that server.'],
    }
    return {
      id: `ado:${row.key}`, title: row.name, required: isRequired(row), tab: 'my', section: 'servers', connection: row, input: 'pat',
      state: has(row) ? 'done' : 'todo',
      why: `${row.uses.length ? `Read by: ${row.uses.join(', ')}.` : 'No stream reads this server yet.'}${isRequired(row) ? '' : ' Only needed if you look at these pages.'}`,
      how: ['Create a token on that server, scope Work Items: Read, paste it here and press Save PAT.'],
    }
  }
  const steps = facts.connections.map(step)
  // NAV-103: with no dev.azure.com server known at all (the list comes with the Git storage) the step asks for the organization too, so
  // the token can be saved or replaced at any time; the connection finds it under the same server.
  if (!timeWriting && !cloud.length) steps.push({
    id: 'pat', title: 'Azure DevOps · Time Writing', required: true, tab: 'my', section: 'servers', state: 'todo', input: 'pat', askOrganization: { saved: facts.organizations ?? [] },
    why: 'The project and team come from Git storage. You can save or replace your token before that; it stays in this browser only.',
    how: ['Type the organization (the name after dev.azure.com/) and paste the token, scope Work Items: Read & write. Press Save PAT.', 'Without Git storage: Admin → Streams → Stream mapping, set up Time Writing (server https://dev.azure.com, your organization, project and team).'],
  })
  return [
    ...steps,
    {
      id: 'fetch', title: 'Fetch data', required: true, action: 'fetch',
      state: facts.fetched && !facts.fetchProblem ? 'done' : tokenReady ? 'todo' : 'blocked',
      why: facts.sample ? 'Sample data is loaded now. Fetching from Azure DevOps replaces it with your team’s real data.' : 'The first fetch loads the Time Writing backlog; after that the app refreshes by itself.',
      how: ['Press Fetch now (or the ↻ button in the top bar).'],
    },
    {
      id: 'region', title: 'Region and role', required: false, tab: facts.canManage ? 'resources' : undefined,
      state: facts.region ? 'done' : facts.fetched ? 'todo' : 'blocked',
      why: 'Your region decides which public holidays and regional activities lower your capacity; your role groups you on the Dashboard.',
      how: facts.canManage ? ['Admin → People & access → People: set your region and role, then Save to Git.'] : ['Ask your People Manager or Scrum Master to set them in Admin → People & access → People.'],
    },
  ]
}
export const requiredOpen = (steps: SetupStep[]) => steps.filter((step) => step.required && step.state !== 'done').length
export const guideKey = 'demand-planning-setup-guide-v1'
