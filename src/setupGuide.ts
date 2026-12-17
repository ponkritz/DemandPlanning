import type { SettingsTab } from './settingsTabs'
import { streamLabel } from './streams.ts'

// The "Get started" guide: the few things a first-time user configures, in order, each with a live status read from
// the app. The four required steps make the app work for one person; the optional ones add the release streams and
// the region-dependent views. The pop-up opens by itself while a required step is open (until dismissed).
export interface SetupFacts {
  gitConnected: boolean; gitReadOnly: boolean
  timeWriting: boolean; email: string; pat: boolean
  fetched: boolean; sample: boolean
  region?: string; canManage: boolean
  streams: { name: string; connected: boolean }[]
  // DP's background data sets (Pedestal releases, DHFI documents): the DP views are incomplete without them.
  dataSets?: { name: string; connected: boolean }[]
  fetchProblem?: FetchProblemKind
}
export type StepState = 'done' | 'todo' | 'blocked'
// NAV-41: why the Time Writing data could not be fetched — 'auth' (no, wrong or expired token), 'network' (no
// connection to Azure DevOps) or 'other'; it reopens the token step and the Fetch step of Get started.
export type FetchProblemKind = 'auth' | 'network' | 'other'
export interface FetchProblem { kind: FetchProblemKind; message: string; at: string }
export function fetchProblemKind(message: string): FetchProblemKind {
  if (/\b40[13]\b|unauthori[sz]ed|forbidden|expired|revoked|\bPAT\b|token|sign[- ]?in|credentials/i.test(message)) return 'auth'
  if (/failed to fetch|network|timed? ?out|offline|ENOTFOUND|ECONN|DNS|could not reach|unreachable|\b50[234]\b/i.test(message)) return 'network'
  return 'other'
}
// input (NAV-38): the value the step needs, entered in the pop-up itself — the Git token, your work email, your PAT.
export type SetupInput = 'git-token' | 'email' | 'pat'
export interface SetupStep { id: string; title: string; why: string; how: string[]; state: StepState; required: boolean; tab?: SettingsTab; section?: string; action?: 'fetch' | 'detect-email'; input?: SetupInput; link?: 'github' | 'azure' | 'tfs' }

export function setupSteps(facts: SetupFacts): SetupStep[] {
  const azureReady = facts.timeWriting && Boolean(facts.email) && facts.pat
  const views = [...facts.streams, ...(facts.dataSets ?? [])]
  const connected = views.filter((stream) => stream.connected).length
  const missing = views.filter((stream) => !stream.connected).map((stream) => streamLabel(stream.name))
  return [
    {
      id: 'git', title: 'Connect Git storage', required: true, tab: 'my', section: 'servers', input: 'git-token', link: 'github',
      state: facts.gitConnected ? 'done' : 'todo',
      why: 'The team keeps its shared setup in one private GitHub repository: the Azure DevOps connections, Feature setup, holidays and common activities, regions and roles. Connecting it first fills most of the next steps for you.',
      how: ['My settings → Servers and PATs → Git storage.', 'The team\'s data repository is already filled in (philips-internal/InD_DemandPlanningStorage, branch main); change it only if your team uses another.', 'Paste a GitHub fine-grained token limited to that repository (Contents: Read, or Read and write to save changes), tick “Remember token in this browser” and press Connect & load.', ...(facts.gitConnected && facts.gitReadOnly ? ['Your token can read but not save: that is enough to use the app.'] : [])],
    },
    {
      // NAV-39: the connection and the token come before the email, so the email can be read from the token.
      id: 'pat', title: 'Azure DevOps token (PAT) [QMS-0025]', required: true, tab: 'my', section: 'servers', link: 'azure', ...(facts.timeWriting ? { input: 'pat' as const } : {}),
      state: facts.timeWriting && facts.pat && facts.fetchProblem !== 'auth' ? 'done' : 'todo',
      why: 'The QMS-0025 Time Writing backlog is where your Features, User Stories and month Tasks live. The app reads and updates it as you, with your own Personal Access Token; it stays in this browser only and is never saved to Git.',
      how: [facts.gitConnected ? 'The Time Writing connection comes from Git: it is already set up.' : 'My settings → Servers and PATs: add a connection with the role Time Writing (server https://dev.azure.com, your organization, project and team).', 'In Azure DevOps: User settings → Personal access tokens → New token, scope Work Items: Read & write.', 'Paste it below and press Save PAT. One token covers every connection on that server.'],
    },
    {
      id: 'email', title: 'Your work email', required: true, tab: 'my', section: 'email', input: 'email', action: 'detect-email',
      state: facts.email ? 'done' : facts.timeWriting && facts.pat ? 'todo' : 'blocked',
      why: 'Your email tells the app which work is yours and who new work is assigned to. It is kept on this computer on its own, not in the connection.',
      how: ['Press Detect from my token: the app reads it from a work item assigned to, created or changed by you in Azure DevOps.', 'Or type it — the email Azure DevOps shows for you — and press Save email.'],
    },
    {
      id: 'fetch', title: 'Fetch data', required: true, action: 'fetch',
      state: facts.fetched && !facts.fetchProblem ? 'done' : azureReady ? 'todo' : 'blocked',
      why: facts.sample ? 'Sample data is loaded now. Fetching from Azure DevOps replaces it with your team’s real data.' : 'The first fetch loads the Time Writing backlog; after that the app refreshes by itself.',
      how: ['Press Fetch now (or the ↻ button in the top bar).'],
    },
    {
      id: 'region', title: 'Region and role', required: false, tab: facts.canManage ? 'resources' : undefined,
      state: facts.region ? 'done' : facts.fetched ? 'todo' : 'blocked',
      why: 'Your region decides which public holidays and regional activities lower your capacity; your role groups you on the Dashboard.',
      how: facts.canManage ? ['Admin → People & access → People: set your region and role, then Save to Git.'] : ['Ask your People Manager or Scrum Master to set your region and role in Admin → People & access → People.'],
    },
    {
      id: 'streams', title: 'TFS APAC settings [Digital Platform / Clinical Platform / Interoperability / Content / Model Releases]', required: false, tab: 'connections', section: 'mapping', link: 'tfs',
      state: views.length && connected === views.length ? 'done' : facts.pat ? 'todo' : 'blocked',
      why: `Release Details, Pulse Check and the Dashboard’s delivery counts read the Digital Platform, Clinical Platform, Interoperability, Content / Model Releases and Tool Validations views from the on-premises Azure DevOps Server; Digital Platform also needs its Pedestal releases and DHFI documents (${connected} of ${views.length} ready${missing.length ? `; missing: ${missing.join(', ')}` : ''}). Only needed if you look at releases.`,
      how: ['My settings → Servers and PATs → the on-premises server → paste a PAT created on that server (Work Items: Read). The stream connections come from Git.', 'Admin → Streams → Stream mapping: set up any row still marked missing (Digital Platform, Pedestal, DHFI) from its pre-filled default.'],
    },
  ]
}
export const requiredOpen = (steps: SetupStep[]) => steps.filter((step) => step.required && step.state !== 'done').length
export const guideKey = 'demand-planning-setup-guide-v1'
