import type { LinkPage } from '../broadcasts'
import { streamLabel } from '../streams'
import { Fragment, lazy, Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { subscribeJobs } from '../backgroundJobs'
import { loadJobRunning as anyLoadRunning } from '../loadEverythingJob'
import { dpQueryDateColumns } from '../dpQueryColumns'
import { EpicFeatureEditor } from '../components/EpicFeatureEditor'
import { AdminOverview } from '../components/AdminOverview'
import { setupGaps } from '../adminOverview'
import { UsagePanel } from '../components/UsagePanel'
import type { SetupStep } from '../setupGuide'
import { useBulkEpic } from '../useStreamEpics'
import { NamingPatternsPanel } from '../components/NamingPatternsPanel'
import { EpicSetupPanel } from '../components/EpicSetupPanel'
import { HoursPerStoryPanel } from '../components/HoursPerStoryPanel'
import { nameOf } from '../storyHours'
import { useStoryHoursStore } from '../useStoryHours'
import { ProductOwnersPanel } from '../components/ProductOwnersPanel'
import { SharedListsPanel, type SharedListsEnv } from '../components/SharedListsPanel'
import { StoryTemplatesPanel } from '../components/StoryTemplatesPanel'
import { MyStoryTemplatesPanel } from '../components/MyStoryTemplatesPanel'
import type { EpicSetupStore } from '../useEpicSetup'
import { MyViewsPanel } from '../components/MyViewsPanel'
import { RoleStarterViewsPanel } from '../components/RoleStarterViews'
import { startersBlocked } from '../roleStarters'
import { useNow } from '../useNow'
import { actualsLockDate, actualsLocked, defaultActualsLockDay, defaultPlanLockDay, planLockDate, planningLocked } from '../planningLock'
import { groupOf } from '../history'
import { fetchTeamMembers } from '../azureDevOps'
import { HistoryPanel } from '../components/HistoryPanel'
import type { HistoryStore } from '../useHistory'
import { PageLayoutPanel, StartViewPanel, ThemePanel } from '../components/LookAndFeel'
import type { StartView } from '../homeTiles'
import { EmptyState, Info, Modal, Notice, Page, Panel, Pill, SettingsSummary } from '../components/ui'
import { formatDate, formatDateTime, formatHours, monthName } from '../format'
import { utcToday } from '../businessTime'
import { azureResources, capacityContext, capacityModel, profileKeyOf, profileOf, type CapacityRoles, normalizeCapacitySettings, normalizeProfiles, resourceRows, type CapacitySettings, type MonthLock, type ResourceProfile, type SharedTimeRule } from '../capacity'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { GitStorage } from '../useGitStorage'
import { GitStoragePanel, GitSyncBar } from '../components/GitStorage'
import { chooseSetup } from '../featureSetup'
import { needsQePage } from '../qePage'
import { RetiredFilesPanel } from '../components/RetiredFiles'
import { AzureViewsGitPanel } from '../components/AzureViewsGit'
import { AzureConnections } from '../components/AzureConnections'
import { AccessPanel } from '../components/AccessPanel'
import { SharedTimePanel } from '../components/SharedTimePanel'
import { CalculationProfilesPanel } from '../components/CalculationProfilesPanel'
import { CapacityRolesPanel } from '../components/CapacityRolesPanel'
import { canManagePages, defaultPolicy, toolOwnerExists, withGrants, type Action, type Role } from '../access'
import { PeoplePanel } from '../components/PeoplePanel'
import { ChangeLogPanel } from '../components/PeopleLog'
import { usePeopleLog } from '../usePeopleLog'
import { saveBlocked, seesChangeLog, type SaveState } from '../peopleLog'
import { recordJob } from '../backgroundJobs'
import { linkProfile, patchProfiles, personStatus, setRolesFor, type PersonEntry } from '../people'
import { BucketRulesPanel } from '../components/BucketRulesPanel'
import { InsightThresholdsPanel } from '../components/InsightThresholdsPanel'
import type { InsightThresholds } from '../insightThresholds'
import { ConnectionSpeedPanel } from '../components/ConnectionSpeedPanel'
import { ConnectionSpeedThresholdsPanel } from '../components/ConnectionSpeedThresholdsPanel'
import { speedThresholdsOf, type SpeedThresholds } from '../connectionSpeed'
import type { BucketRules } from '../bucketRules'
import type { CalculationProfile, ProfileTerms } from '../calculationProfiles'
import type { FeatureSetup } from '../useFeatureSetup'
import type { Access } from '../useAccess'
import type { PageProps } from './types'
import { sectionsFor, shownSettingsTab, subSectionsFor, subSectionsKey, type AdminTab, type SettingsTab } from '../settingsTabs'
import type { PiSetupPart } from './PiReviewSetupPage'
import { SectionTabs, type Section } from '../components/SectionTabs'
import { RecordsSetupPanel } from '../components/RecordsSetupPanel'
// RCF-06: the field editor of a kind and the records' code, loaded when a kind's section or its ⚙ is opened (NFR-08).
const RecordFieldsPanel = lazy(() => import('../components/RecordFieldsPanel').then((module) => ({ default: module.RecordFieldsPanel })))
// RFE-02: the Epic for created Features of improvements and AI initiatives, loaded on demand.
// BRD-02: the broadcasts setup, loaded when its section is opened (NFR-08).
// UI-52: Admin → Design defaults, loaded when opened.
const DesignDefaultsPage = lazy(() => import('../components/DesignDefaultsPage').then((module) => ({ default: module.DesignDefaultsPage })))
const AppLocationPanel = lazy(() => import('../components/AppLocationPanel').then((module) => ({ default: module.AppLocationPanel })))
const BroadcastsPanel = lazy(() => import('../components/BroadcastsPanel').then((module) => ({ default: module.BroadcastsPanel })))
const RecordFeatureEpicPanel = lazy(() => import('../components/RecordFeatureEpicPanel').then((module) => ({ default: module.RecordFeatureEpicPanel })))
import { recordKinds, type RecordKindKey } from '../recordsSetup'
import { useRecordsSetupEnv } from '../useRecordsSetup'
import { MonthlyPackSetupPanel } from '../components/MonthlyPackSetupPanel'
import type { MonthlyPackStore } from '../useMonthlyPack'
import { settingsCatalogue, type CapacityPart, type SettingId } from '../pageSettings'
import { applyCapacityPart, capacityParts, settingValueText } from '../settingSaves'
import { CapacitySettingEditor } from '../components/CapacitySettingEditors'

// SET-46, SET-47, SET-52: ONE setting's editor for a ⚙ pop-up of a page (the person may change it) — the same editor and
// save as on the Admin page. stream: the stream of a Release Details page or of a row; countsMonth: the month whose
// Release counts are edited (fixed with the stream); blocked: why nothing is saved here (View as); onCancel: Cancel of
// an editor with its own Cancel / Save.
export interface PageSettingsOnly { setting: SettingId; stream?: string; countsMonth?: string; blocked?: string; onCancel: () => void }

const shortMonthName = (month: string) => new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' }).format(new Date(`${month}-01T00:00:00`))

// The Windchill host and views setup is hidden (Windchill exports are imported under Release Details instead).
// Everyone sets up their own connections and tokens here; the shared sections need the role right to manage them.
export function AdminPage({ adminDraft, clearAdminDraft, store, month, azure, git, access, featureSetup, epicSetup, sharedLists, setupSteps = [], onSearch = () => undefined, monthlyPack, history, loadEverything, onOpenBoard, tab: requested, onOpenTab, look, piReview, piGroups, pagesMenu, listsOwner = false, only, pageNameOf, linkPages }: PageProps & { adminDraft?: import('../settingsTabs').AdminDraft; clearAdminDraft?: () => void; linkPages?: LinkPage[]; only?: PageSettingsOnly; pageNameOf?: (key: string) => string | null; piReview?: (part: PiSetupPart) => ReactNode; piGroups?: ReactNode; pagesMenu?: ReactNode; listsOwner?: boolean; look?: { startView: StartView; onStartView: (view: StartView) => void; onCustomizeMenu: () => void }; tab: SettingsTab; onOpenTab: (tab: SettingsTab, section?: string) => void; azure: AzureWorkspace; git: GitStorage; access: Access; featureSetup: FeatureSetup; epicSetup: EpicSetupStore; sharedLists?: SharedListsEnv; setupSteps?: SetupStep[]; onSearch?: () => void; monthlyPack: MonthlyPackStore; history: HistoryStore; loadEverything: () => Promise<{ loaded: string[]; failed: string[] }> | null; onOpenBoard: () => void }) {
  const [everything, setEverything] = useState<{ busy: boolean; loaded?: string[]; failed?: string[] }>({ busy: false })
  // GIT-33, GIT-34: Load everything runs as the background job of the forced load (Jobs done); one at a time.
  const loadJobRunning = useSyncExternalStore(subscribeJobs, anyLoadRunning)
  // CON-94: each shared section needs its own permission.
  const can = access.can
  // REC-08: the setup of risks, improvements and AI initiatives (records-setup.json).
  const recordsEnv = useRecordsSetupEnv()
  // BKL-57: the Features that track hours per User Story (story-hours.json).
  const storyHours = useStoryHoursStore()
  const [reason, setReason] = useState('Approved operational extension')
  const [capacityMessage, setCapacityMessage] = useState('')
  const [capacityEdit, setCapacityEdit] = useState<CapacityPart | null>(null)
  const capacity = capacityContext(store.state)
  const lockNow = useNow(60000)
  const profiles = capacity.profiles ?? {}
  // Resources (CAP-29…CAP-31): Time Writing people with their figures, plus everyone else who can be given a region and role.
  const historyPeople = history.file ? [...new Set(history.file.rows.filter((row) => !groupOf(row.person)).map((row) => history.file!.people[row.person] || row.person))] : []
  const allResources = resourceRows(azureResources(azure.items, month, capacity), [...new Set(azure.items.map((item) => item.assignedTo).filter(Boolean))], historyPeople, profiles)
  // CAP-51: the people come from Azure DevOps — the members of the Time Writing connection's team (read when People &
  // access or PO & Team mapping opens — its Team members, SET-40 — and after every Azure refresh) and everyone Assigned To a fetched work item; names and work emails are
  // Azure's and are not typed here.
  const [team, setTeam] = useState<{ key: string; members: { name: string; email?: string }[]; error?: string } | null>(null)
  const [teamRead, setTeamRead] = useState(0)
  const teamKey = azure.config && azure.pat && !azure.isSample ? `${azure.config.organization}/${azure.config.project}/${azure.config.team}|${azure.items.length}|${teamRead}` : ''
  useEffect(() => {
    if (!teamKey || (requested !== 'resources' && requested !== 'mappings') || !azure.config) return
    let live = true
    fetchTeamMembers(azure.config, azure.pat).then((members) => { if (live) setTeam({ key: teamKey, members }) }, (failure: unknown) => { if (live) setTeam({ key: teamKey, members: [], error: failure instanceof Error ? failure.message : String(failure) }) })
    return () => { live = false }
  }, [teamKey, requested]) // eslint-disable-line react-hooks/exhaustive-deps
  const teamMembers = team?.members ?? []
  const teamNames = new Set(teamMembers.map((member) => member.name))
  // Listed: the team members and the people Assigned To in Azure DevOps (with their Time Writing, if any). Anyone else
  // with settings (historical hours, added by name before v7.0.0) is shown apart, so nothing set for them is lost.
  const fromAzure = (person: typeof allResources[number]) => teamNames.has(person.name) || person.sources.some((source) => source === 'time writing' || source === 'assigned' || source === 'team')
  const resources = [...allResources.filter(fromAzure), ...teamMembers.filter((member) => !allResources.some((person) => person.name === member.name)).map((member) => ({ name: member.name, firstMonth: '', lastMonth: '', months: 0, tasks: 0, work: 0, absence: 0, streams: [], status: 'No bookings' as const, utilization: null, sources: ['team' as const] }))].sort((a, b) => a.name.localeCompare(b.name))
  const notInAzure = allResources.filter((person) => !fromAzure(person) && !profiles[person.name]?.removed && profiles[person.name] && Object.keys(profiles[person.name]).some((key) => key !== 'listed'))
  const monthModel = capacityModel(azure.items, month, capacity)
  const holidays = monthModel.holidays
  // CAP-34: who counts in the month's capacity (a month Time Writing Task, employed that month, not removed) and how much.
  const counted = monthModel.people.filter((person) => person.name !== 'Unassigned')
  const sumOf = (pick: (person: typeof counted[number]) => number) => counted.reduce((sum, person) => sum + pick(person), 0)
  const removedNames = Object.entries(profiles).filter(([, profile]) => profile.removed).map(([name]) => name).sort((a, b) => a.localeCompare(b))
  const unmapped = resources.filter((person) => !profiles[person.name]?.region).map((person) => person.name)
  const names = resources.map((person) => person.name)

  // Managers typed in by name because they have no Time Writing Tasks (not on the board): offered to everyone too.
  const outside = [...new Set(Object.values(profiles).map((profile) => profile.reportsTo).filter((name): name is string => Boolean(name) && !names.includes(name!)))].sort((a, b) => a.localeCompare(b))
  // Everyone with an email in the Time Writing backlog, offered when adding members to access roles.
  const people = [...new Map(azure.items.filter((item) => item.assignedToEmail).map((item) => [item.assignedToEmail!, item.assignedTo])).entries()].map(([email, name]) => ({ email, name })).sort((a, b) => a.name.localeCompare(b.name))
  // PAL-04: every save of People & access goes to Git at once — disabled, with the reason, without Git storage, with a
  // token that cannot write, with the sample, in View as, before the roles are loaded, and (for the profiles and the
  // team-wide settings) while the planning data is still one file (GIT-43).
  const saveState: SaveState = { connected: git.connected, isSample: git.isSample || azure.isSample, readOnly: git.readOnly, viewingAs: Boolean(access.viewingAs), rolesLoaded: access.loaded && !access.error && Boolean(access.policy || access.bootstrap), planningMode: git.planningMode }
  const peopleReason = saveBlocked(saveState, true) || (can('people.edit') ? '' : 'Changing people needs “Edit people” (Role rights).')
  // CAP-49: People & access — each person's email links them to their app access role (access.json, by email).
  const accessReason = saveBlocked(saveState, false) || (can('access.manage') ? '' : 'Changing app access roles needs “Manage access” (Role rights).')
  const accessEditable = !accessReason
  // PAL-06: the change log only for the holders of Edit people or Edit roles and members (in View as, the viewed rights);
  // for everyone else it is not read at all. PAL-10: the Tool Owner fills it from the Git history.
  const canSeeLog = seesChangeLog(access.policy, access.rights)
  const peopleLog = usePeopleLog(git, canSeeLog && (requested === 'resources'))
  const [splitting, setSplitting] = useState(false)
  const members = access.policy?.members ?? {}
  // The work email Azure DevOps gives for each name (team member, else Assigned To); an email saved before v7.0.0 is
  // used only where Azure has none.
  const emailOfName = new Map([...people.map((person) => [person.name, person.email] as const), ...teamMembers.flatMap((member) => member.email ? [[member.name, member.email] as const] : [])])
  const emailOf = (name: string) => emailOfName.get(name) ?? profiles[name]?.email
  // CON-104: a person may hold several roles (their rights are the union, CON-94); the People section sets all of them.
  const appRolesOf = (email?: string): Role[] => email ? members[email] ?? [] : []
  const mappedEmails = new Set(resources.map((person) => emailOf(person.name)).filter(Boolean))
  const accessOnly = Object.entries(members).filter(([email]) => !mappedEmails.has(email)).sort(([a], [b]) => a.localeCompare(b))
  // CAP-58: everyone in one list with their Status — the people from Azure DevOps, those with settings who are not in
  // Azure DevOps, and those not part of the team (removed) — instead of separate lists below the table.
  const noteOf = (person: typeof allResources[number]) => person.months ? `${person.months} ${person.months === 1 ? 'month' : 'months'} · ${person.firstMonth === person.lastMonth ? shortMonthName(person.firstMonth) : `${shortMonthName(person.firstMonth)} – ${shortMonthName(person.lastMonth)}`}`
    : `${teamNames.has(person.name) || person.sources.includes('team') ? 'Team member' : 'Assigned To in Azure DevOps'} · no Time Writing yet`
  const entryOf = (name: string, inAzure: boolean, note?: string): PersonEntry => {
    const profile = profiles[name] ?? {}, email = emailOf(name)
    return { name, email, emailSaved: Boolean(email) && !emailOfName.has(name), roles: appRolesOf(email), grants: email ? access.policy?.grants?.[email] ?? [] : [], profile, status: personStatus(profile, inAzure, utcToday()), note }
  }
  const listedNames = new Set(resources.map((person) => person.name))
  const peopleEntries: PersonEntry[] = [
    ...resources.map((person) => entryOf(person.name, true, noteOf(person))),
    ...notInAzure.filter((person) => !listedNames.has(person.name)).map((person) => entryOf(person.name, false, person.months ? noteOf(person) : 'Settings kept; not in the team and not Assigned To')),
    ...removedNames.filter((name) => !listedNames.has(name)).map((name) => entryOf(name, false)),
  ]
  // PAL-02: the person's work email (by name) and Azure DevOps name (by email) for the log entries.
  const nameOfEmail = new Map([...emailOfName.entries()].map(([name, email]) => [email, name] as const))
  const named = { emailOf: (name: string) => emailOf(name), nameOf: (email: string) => nameOfEmail.get(email) }
  const audit = (entity: string, entityId: string, detail: string) => store.update((draft) => { draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity, entityId, detail: detail.slice(0, 2000) }); return draft })
  const profilesNow = () => normalizeProfiles(store.state.resourceProfiles)
  // CON-131: access.save checks the Tool Owner rule (CON-93) and that the saver keeps “Manage access”; PAL-04: one commit.
  async function saveRoles(chosenFor: { name: string; email?: string }[], chosen: Role[]) {
    if (!accessEditable) throw new Error(accessReason)
    const result = setRolesFor(access.policy ?? defaultPolicy(access.email), chosenFor, chosen)
    if (!result.changed.length) return { changed: [], skipped: result.skipped, path: access.path }
    await access.save(result.policy, `People & access: app access ${result.changed.join(', ')} → ${chosen.join(', ') || 'no app access role'}`, undefined, named)
    return { changed: result.changed, skipped: result.skipped, path: access.path }
  }
  // CAP-58…CAP-60, PAL-04: one commit of the profiles for one person (drawer) or everyone selected (bulk edit).
  async function savePeopleProfiles(names: string[], patch: Partial<ResourceProfile>, detail: string) {
    if (peopleReason) throw new Error(peopleReason)
    const base = profilesNow()
    await git.savePeople({ message: `People & access: ${detail}`, profiles: { base, mine: patchProfiles(base, names, patch) }, ...named })
    audit('Resource', names.length === 1 ? names[0] : `${names.length} people`, detail)
  }
  // CAP-59, PAL-04: the drawer, Mark as left… and Not part of the team — the profile and the roles in ONE commit.
  async function savePerson(person: { name: string; email?: string }, patch: Partial<ResourceProfile>, chosen: Role[] | null, detail: string, given: Action[] | null = null) {
    const changesProfile = Object.keys(patch).length > 0
    if (changesProfile && peopleReason) throw new Error(peopleReason)
    const base = profilesNow()
    const profilesPart = changesProfile ? { profiles: { base, mine: patchProfiles(base, [person.name], patch) } } : {}
    const roles = chosen ? setRolesFor(access.policy ?? defaultPolicy(access.email), [person], chosen) : null
    // RIN-03: the person's own Insights rights, in the same access.json save (and commit) as their roles.
    const granted = given && person.email ? withGrants(roles?.policy ?? access.policy ?? defaultPolicy(access.email), person.email, given) : null
    if (roles?.changed.length || granted) {
      if (!accessEditable) throw new Error(accessReason)
      await access.save(granted ?? roles!.policy, `People & access: ${detail}`, undefined, { ...profilesPart, ...named })
    } else if (changesProfile) await git.savePeople({ message: `People & access: ${detail}`, ...profilesPart, ...named })
    else return
    if (changesProfile) audit('Resource', person.name, detail)
  }
  // CAP-70 (KB-236), PAL-04: "Same person as…" — the profile of a name not in Azure DevOps moved to the person's Azure
  // DevOps name, one commit with its entries (as savePeopleProfiles; Team Capacity does the same).
  async function linkPeopleProfile(from: string, to: string) {
    if (peopleReason) throw new Error(peopleReason)
    const base = profilesNow()
    const result = linkProfile(base, from, to, profileKeyOf(to, capacity) ?? to)
    await git.savePeople({ message: `People & access: Same person as… ${from} → ${to}`, profiles: { base, mine: result.profiles, link: { from, to } }, ...named })
    audit('Resource', to, result.detail)
    return result.detail
  }
  // PAL-01, PAL-04: the Capacity roles and the Default Time tracking started go to Git at once (capacity.json, that key).
  const capacityRolesReason = saveBlocked(saveState, true) || (can('people.capacityRoles') ? '' : 'Changing the Capacity roles needs “Capacity roles” (Role rights).')
  async function saveCapacityRoles(next: CapacityRoles, detail: string) {
    if (only?.blocked) return // SET-53: View as — a ⚙ pop-up is read only, nothing is written
    try {
      if (capacityRolesReason) throw new Error(capacityRolesReason)
      await git.savePeople({ message: `People & access: Capacity roles — ${detail}`, capacity: { capacityRoles: next } }, ['capacityRoles'])
      audit('CapacitySettings', 'capacity-roles', detail)
      recordJob('people-capacity-roles', 'Capacity roles', { text: `${detail}. Saved to Git with its change log entry.` })
    } catch (failure) { recordJob('people-capacity-roles', 'Capacity roles', { text: `Not saved: ${failure instanceof Error ? failure.message : String(failure)}`, failed: true }) }
  }
  // The default Time tracking started (Admin → People & access → People) of everyone without their own; '' clears it.
  async function setDefaultJoined(value: string) {
    if (peopleReason) throw new Error(peopleReason)
    await git.savePeople({ message: `People & access: Default Time tracking started = ${value || 'none'}`, capacity: { defaultJoinedOn: value } }, ['defaultJoinedOn'])
    audit('CapacitySettings', 'capacity', `Default Time tracking started = ${value || 'none'}`)
  }
  // PAL-04 (GIT-43): the one-off move of the planning data to one file per part, so People saves can go to Git at once.
  const splitOffer = git.connected && !git.readOnly && !git.isSample && !azure.isSample && !access.viewingAs && can('people.edit') && git.planningMode !== 'split' && saveBlocked({ ...saveState, planningMode: 'split' }, true) === ''
  async function moveToParts() {
    setSplitting(true)
    try { await git.save('Move the planning data to one file per part (GIT-43), so People & access saves go to Git at once') } finally { setSplitting(false) }
  }
  // Month locks (MON-21…MON-24): the lock dates and early locks of the header month, and the default lock days, kept with
  // the capacity settings (planning data in Git); every lock is worked out from the current time.
  function setLocks(change: (settings: CapacitySettings) => CapacitySettings, detail: string) {
    if (only?.blocked) return // SET-53: View as — a ⚙ pop-up is read only, nothing is written
    store.update((draft) => {
      const now = new Date().toISOString()
      draft.capacitySettings = normalizeCapacitySettings(change(normalizeCapacitySettings(draft.capacitySettings)))
      draft.audits.unshift({ id: crypto.randomUUID(), timestamp: now, actor: 'u-owner', action: 'Update', entity: 'PeriodControl', entityId: month, detail: reason ? `${detail} — ${reason}` : detail })
      return draft
    })
  }
  function setMonthLock(patch: Partial<MonthLock>, detail: string) {
    setLocks((settings) => {
      const current = settings.monthLocks?.[month] ?? {}
      const next: MonthLock = { ...current, ...patch, ...(reason ? { reason } : {}), updatedAt: new Date().toISOString(), updatedBy: access.email || 'Settings' }
      for (const key of Object.keys(patch) as (keyof MonthLock)[]) if (patch[key] === undefined) delete next[key]
      return { ...settings, monthLocks: { ...(settings.monthLocks ?? {}), [month]: next } }
    }, detail)
  }

  // CAP-41/42: the custom calculation profiles and the default profile, shared in Git and audited.
  function saveProfiles(profiles: CalculationProfile[], defaultId: string, detail: string) {
    if (only?.blocked) return // SET-53: View as — a ⚙ pop-up is read only, nothing is written
    store.update((draft) => {
      draft.capacitySettings = normalizeCapacitySettings({ ...normalizeCapacitySettings(draft.capacitySettings), calculationProfiles: profiles, defaultProfileId: defaultId, defaultChosenWithV3: true })
      draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'CapacitySettings', entityId: 'calculation-profiles', detail: detail.slice(0, 2000) })
      return draft
    })
  }

  // CAP-52: the names of the figures per calculation profile, shared in Git and audited.
  function saveProfileTerms(terms: ProfileTerms, detail: string) {
    if (only?.blocked) return // SET-53: View as — a ⚙ pop-up is read only, nothing is written
    store.update((draft) => {
      draft.capacitySettings = normalizeCapacitySettings({ ...normalizeCapacitySettings(draft.capacitySettings), profileTerms: terms })
      draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'CapacitySettings', entityId: 'profile-terms', detail: detail.slice(0, 2000) })
      return draft
    })
  }

  // CAP-46: the bucket rules (words and tags), shared in Git and audited; undefined = the built-in ones.
  function saveBucketRules(rules: BucketRules | undefined, detail: string) {
    if (only?.blocked) return // SET-53: View as — a ⚙ pop-up is read only, nothing is written
    store.update((draft) => {
      draft.capacitySettings = normalizeCapacitySettings({ ...normalizeCapacitySettings(draft.capacitySettings), bucketRules: rules })
      draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'CapacitySettings', entityId: 'bucket-rules', detail: detail.slice(0, 2000) })
      return draft
    })
  }

  // CAP-47: the insight thresholds, shared in Git and audited; undefined = the built-in values.
  function saveInsightThresholds(thresholds: InsightThresholds | undefined, detail: string) {
    if (only?.blocked) return // SET-53: View as — a ⚙ pop-up is read only, nothing is written
    store.update((draft) => {
      draft.capacitySettings = normalizeCapacitySettings({ ...normalizeCapacitySettings(draft.capacitySettings), insightThresholds: thresholds })
      draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'CapacitySettings', entityId: 'insight-thresholds', detail: detail.slice(0, 2000) })
      return draft
    })
  }

  // SPD-05: the connection-speed thresholds, shared in Git and audited; undefined = the built-in values. Nothing in
  // View as (CON-92) or without the right (the panel disables its buttons with the reason; this is the second check).
  function saveSpeedThresholds(thresholds: SpeedThresholds | undefined, detail: string) {
    if (only?.blocked || access.viewingAs || !can('capacity.rules')) return
    store.update((draft) => {
      draft.capacitySettings = normalizeCapacitySettings({ ...normalizeCapacitySettings(draft.capacitySettings), connectionSpeed: thresholds })
      draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'CapacitySettings', entityId: 'connection-speed', detail: detail.slice(0, 2000) })
      return draft
    })
  }

  // SET-47: one save per capacity setting (Standard deductions, Funded hours per day, Team Holidays and Training Epic,
  // Utilization bands, NPRA maximum) — used by this page's Edit… of each and by the ⚙ pop-ups of the pages. It writes
  // only that setting's fields; everything else (the other four, holidays and activities, default Time tracking
  // started, month locks, Standard Hours, Old Calculation groups, calculation profiles, locked figures) is kept (KB-41).
  function saveCapacityPart(part: CapacityPart, input: Record<string, unknown>) {
    if (only?.blocked) return // SET-53: View as — a ⚙ pop-up is read only, nothing is written
    const now = new Date().toISOString()
    store.update((draft) => {
      const next = applyCapacityPart(draft.capacitySettings, part, input)
      draft.capacitySettings = next.settings
      draft.audits.unshift({ id: crypto.randomUUID(), timestamp: now, actor: 'u-owner', action: 'Update', entity: 'CapacitySettings', entityId: 'capacity', detail: next.detail })
      return draft
    })
    setCapacityMessage(`${settingsCatalogue[part].label} saved here. Save to Git (bar below) so everyone gets it.`)
  }

  // Holidays and common activities: saved with the capacity settings (shared app data), audited.
  function saveSharedTime(rules: SharedTimeRule[], detail: string) {
    if (only?.blocked) return // SET-53: View as — a ⚙ pop-up is read only, nothing is written
    const now = new Date().toISOString()
    store.update((draft) => {
      draft.capacitySettings = normalizeCapacitySettings({ ...normalizeCapacitySettings(draft.capacitySettings), sharedTime: rules })
      draft.audits.unshift({ id: crypto.randomUUID(), timestamp: now, actor: 'u-owner', action: 'Update', entity: 'CapacitySettings', entityId: 'shared-time', detail })
      return draft
    })
    setCapacityMessage(`${detail}. Save to Git (bar above) so everyone gets it.`)
  }

  // One Admin page at a time (chosen in the menu, SET-14, SET-26); a page the viewer may not see opens the Overview.
  // SET-15: My settings for everyone; an older page key opens the page it moved to.
  const tab = shownSettingsTab(requested, can)
  // ADM-01: the Overview's shared-setup checks.
  const ioccBulk = useBulkEpic('IOCC').epicId, dpBulk = useBulkEpic('DP').epicId, contentBulk = useBulkEpic('Content').epicId
  const releaseEpic = (only?.setting !== 'releaseClass' ? 0 : only.stream === 'DP' ? dpBulk : only.stream === 'IOCC' ? ioccBulk : only.stream === 'Content' ? contentBulk : 0) || 0
  const facts = { policy: Boolean(access.policy), toolOwner: toolOwnerExists(access.policy), epicSetups: epicSetup.file?.epics.filter((entry) => entry.fields.length).length ?? 0, sharedFeatureSetups: featureSetup.shared?.epics.length ?? 0, bulkEpicsUnset: ([['DP', dpBulk], ['IOCC', ioccBulk], ['Content', contentBulk]] as const).filter(([, epicId]) => !epicId).map(([stream]) => stream), unsaved: git.dirty, gitConnected: git.connected, gitReadOnly: git.readOnly,
    ...setupGaps(featureSetup.shared, [{ stream: 'DP', epicId: dpBulk }, { stream: 'IOCC', epicId: ioccBulk }]) }
  // ADM-04: the Changes, filtered by area and text.
  const [auditFilter, setAuditFilter] = useState({ entity: '', text: '' })
  const auditEntities = [...new Set(store.state.audits.map((item) => item.entity))].sort()
  const auditShown = store.state.audits.filter((item) => (!auditFilter.entity || item.entity === auditFilter.entity) && (!auditFilter.text.trim() || `${item.entity} ${item.detail} ${item.action}`.toLowerCase().includes(auditFilter.text.trim().toLowerCase())))
  // SET-26, SET-27: the sections of an Admin page in the order of adminSections, only those the viewer may see.
  // LST-12: a co-owner of an On-Demand page creates and refreshes the built-in lists, so Lists is shown to them too.
  const sees = (action: Action) => can(action) || (action === 'lists.manage' && listsOwner)
  // SET-43: a section with sub-sections shows them as a second row of tabs (remembered as 'page:section'); the node of a
  // sub-section is nodes['section:sub'].
  const sections = (page: AdminTab, nodes: Record<string, ReactNode>): Section[] => sectionsFor(page, sees).map((section) => {
    const children = subSectionsFor(page, section.key, sees)
    return { key: section.key, label: section.label, scope: section.scope, node: section.children?.length
      ? <SectionTabs page={subSectionsKey(page, section.key)} label={`${section.label} sections`} sections={children.map((child) => ({ key: child.key, label: child.label, node: nodes[`${section.key}:${child.key}`] }))} />
      : nodes[section.key] }
  })
  const connection = (part: 'mapping' | 'counts' | 'bulk' | 'views' | 'sample' | 'mybulk', extra: Partial<Parameters<typeof AzureConnections>[0]> = {}) => <AzureConnections section={part} azure={azure} store={store} git={git} onOpenBoard={onOpenBoard} canManage={can('streams.options')} canEnterCounts={can('release.counts')} canManageStreams={access.canManageStreams} {...extra} />
  const gitBar = <div className="shared-time-panel"><GitSyncBar git={git} /></div>
  // SET-47: the editors of the settings that share an Admin section with others, each on its own for a ⚙ pop-up.
  const bucketRulesPanel = <BucketRulesPanel settings={capacity} items={azure.items} month={month} canEdit={can('capacity.rules')} onSave={saveBucketRules} />
  const sharedTimePanel = <SharedTimePanel settings={capacity} items={azure.items} month={month} onSave={saveSharedTime} />
  const capacityRolesPanel = <CapacityRolesPanel settings={capacity} canEdit={can('people.capacityRoles')} blocked={can('people.capacityRoles') ? capacityRolesReason : ''} onSave={saveCapacityRoles} />
  const releaseClass = only?.setting === 'releaseClass' ? only.stream : undefined
  // The panels of each Admin page by section — shown here; a page's ⚙ pop-up shows one setting's editor of them (`only`).
  // SET-55: Git storage (with GIT-37's Load everything from Git) is shown in My settings → Servers and PATs.
  const gitStorage = <><GitStoragePanel git={git} />{git.connected && <Panel className="connection-panel load-everything-panel" eyebrow="GIT" title="Load everything from Git" info="Loads everything shared through Git at once: planning data, the connection setup, on-prem view data, Windchill exports, access roles and the Feature setup. Data here is replaced only by newer data from Git; connections you changed here are kept."
        action={<button type="button" className="primary" disabled={loadJobRunning || git.isSample} onClick={() => { const done = loadEverything(); if (!done) return; setEverything({ busy: true }); void done.then((result) => setEverything({ busy: false, ...result })) }}>{loadJobRunning ? 'Loading in the background…' : 'Load everything from Git'}</button>}>
        {git.isSample && <Notice tone="warning">Synthetic sample data is loaded: loading from Git is disabled.</Notice>}
        {loadJobRunning && <Notice tone="info" className="load-job-running">A load from Git is running in the background — follow it in Background jobs (top bar); you can go on working.</Notice>}
        {everything.loaded && <Notice tone={everything.failed?.length ? 'warning' : 'success'}>Loaded: {everything.loaded.join('; ') || 'nothing'}.{everything.failed?.length ? ` Not loaded — ${everything.failed.join(' · ')}` : ''}</Notice>}
      </Panel>}</>
  const nodes = {
    connections: {
      // SET-29: Stream mapping, with the Epics to match Features in on each stream's row.
      // SET-34: in a Release Details page's settings, the row of its stream only and its Release counts.
      // CON-155: a stream's connection is removed for everyone from its Stream mapping row (the right of CON-109, as under Other views).
      mapping: connection('mapping', { canRemoveForEveryone: access.canManageStreams, viewingAs: Boolean(access.viewingAs), ...(only?.stream ? { stream: only.stream } : {}) }),
      counts: connection('counts', only?.stream ? { stream: only.stream, countsMonth: only.countsMonth } : {}),
      bulk: connection('bulk'),
    } as Record<string, ReactNode>,
    storage: {
      // SET-29, AR-141: Other views, with each read-only view's work items by type in its row (no Read-only sources section).
      views: <>{connection('views', { canRemoveForEveryone: access.canManageStreams, canAssignOtherViews: can('storage.shared'), people: Object.keys(access.policy?.members ?? {}).sort(), viewingAs: Boolean(access.viewingAs) })}<RoleStarterViewsPanel git={git} azure={azure} admin={can('storage.shared')} viewingAs={Boolean(access.viewingAs)} /></>,
      // Connections in Git.
      shared: <><RetiredFilesPanel git={git} viewingAs={Boolean(access.viewingAs)} toolOwner={access.rights.roles.includes('Tool Owner')} staleQeEpics={([['DP', dpBulk], ['IOCC', ioccBulk]] as const).flatMap(([stream, id]) => id && needsQePage(chooseSetup(featureSetup.setups, id, true).setup) ? [`Epic #${id} (${streamLabel(stream)})`] : [])} /><AzureViewsGitPanel git={git} azure={azure} /></>,
      // HIS-01: Historical hours.
      history: <HistoryPanel history={history} git={git} items={azure.items} profileNames={Object.keys(capacityContext(store.state).profiles ?? {})} editable={git.connected && !git.readOnly && !git.isSample} importedBy={access.email} />,
      // ADM-04: the Changes.
      changes: <Panel eyebrow="CHANGES" title="Changes" info="The changes made to the shared planning data, newest first, with who and what. Filter by area or text.">
        <div className="query-toolbar"><select aria-label="Area" value={auditFilter.entity} onChange={(event) => setAuditFilter({ ...auditFilter, entity: event.target.value })}><option value="">All areas</option>{auditEntities.map((entity) => <option key={entity}>{entity}</option>)}</select><input className="search" aria-label="Search changes" placeholder="Search changes" value={auditFilter.text} onChange={(event) => setAuditFilter({ ...auditFilter, text: event.target.value })} /><small className="muted">{auditShown.length} of {store.state.audits.length}</small></div>
        {auditShown.slice(0, 200).map((item) => <div className="audit-row" key={item.id}><span>{item.action}</span><div><strong>{item.entity}</strong><small>{item.detail}</small></div><time>{formatDateTime(item.timestamp)}</time></div>)}
        {!store.state.audits.length && <EmptyState title="No changes recorded yet." detail="Changes made in the app will appear here." />}
      </Panel>,
      // Demo data: the synthetic sample, and Reset synthetic MVP data for the holders of storage.shared (as on History before).
      sample: connection('sample', can('storage.shared') ? { onResetDemo: () => store.reset() } : {}),
    } as Record<string, ReactNode>,
    pages: {
      // PGB-12: the menu groups, the added pages and the row locks.
      menu: pagesMenu,
      pack: <MonthlyPackSetupPanel pack={monthlyPack} git={git} items={azure.items} />,
      broadcasts: <Suspense fallback={<p className="muted" role="status">Loading the broadcasts…</p>}><BroadcastsPanel viewingAs={Boolean(access.viewingAs)} draft={adminDraft === 'broadcastDraft' && can('broadcast.manage')} clearDraft={clearAdminDraft} git={git} by={nameOf(azure.items, azure.creatorEmail)} people={peopleEntries.map((entry) => entry.name)} linkPages={linkPages} /></Suspense>,
      // MOV-02: where the app lives — the Tool Owner ("Manage pages and menu groups") only.
      location: <Suspense fallback={<p className="muted" role="status">Loading the app address…</p>}><AppLocationPanel git={git} by={nameOf(azure.items, azure.creatorEmail)} canEdit={!git.connected ? 'Connect Git storage first: the app address is shared through Git.' : git.readOnly ? 'View only: your Git token can read but not save.' : git.isSample ? 'Synthetic sample data is loaded: nothing is saved to Git.' : access.viewingAs ? 'Read only while viewing as someone else.' : canManagePages(access.policy, access.rights) ? '' : 'Only the Tool Owner (“Manage pages and menu groups”) sets where the app lives.'} /></Suspense>,
      // REC-08: the setup of each kind of the shared records (SET-43 sub-sections).
      // RCF-06: under it the kind's fields (its manage permission), loaded on demand.
      ...(recordsEnv ? Object.fromEntries(recordKinds.map((kind) => [`records:${kind}`, <Fragment key={kind}><RecordsSetupPanel kind={kind} env={recordsEnv} /><Suspense fallback={<p className="muted" role="status">Loading the fields…</p>}><RecordFieldsPanel kind={kind} env={recordsEnv} />{kind !== 'risks' && <RecordFeatureEpicPanel kind={kind} env={recordsEnv} items={azure.items} />}</Suspense></Fragment>])) : {}),
    } as Record<string, ReactNode>,
    capacity: {
      capacity: <>{can('capacity.settings') && <Panel eyebrow="CAPACITY" title="Capacity and absence" info="Used by the Dashboard to compute available hours and utilization. Saved with the planning data in Git (with the holidays and common activities), so everyone who loads from Git gets the same settings.">
        {/* CAP-34 (moved here from People, CAP-61): who counts in the month's capacity, and the regional holidays. */}
        {resources.length > 0 && <Notice tone="info"><strong>Capacity in {monthName(month)}: {counted.length} {counted.length === 1 ? 'person' : 'people'}, {formatHours(sumOf((person) => person.available))}h available</strong> = {formatHours(sumOf((person) => person.funded))}h contractual − {formatHours(sumOf((person) => person.absence))}h absence (PTO, sick, unplanned leave, public holidays, other absence). Actual utilization = Total actual (project work, training, other NPRA, common activities) ÷ Available hours. <Info label="Who counts">Counted: everyone with a {monthName(month)} Time Writing Task (absence included), employed that month (Time tracking started / Left on), not removed. Per person: working days employed × {capacity.hoursPerDay}h (contractual), less absence and the public holidays of their region; never below 0. The team total is the sum.<br />{counted.map((person) => `${person.name} ${formatHours(person.available)}h`).join(' · ') || 'Nobody yet.'}{monthModel.people.some((person) => person.name === 'Unassigned') ? ' · Tasks without an assignee (Unassigned) are not in this total.' : ''}</Info></Notice>}
        {resources.length > 0 && <Notice tone={unmapped.length ? 'warning' : 'info'}>
          {holidays.length ? `Regional holidays in ${monthName(month)}: ${holidays.map((item) => `${item.region} ${formatHours(item.hours)}h → ${item.people} ${item.people === 1 ? 'person' : 'people'}`).join(' · ')}.` : `No regional holidays in ${monthName(month)}. Add a Feature such as "Public Holidays - India" under absence Epic #${capacity.absenceEpicId} with a "… - Time Writing" story and "<Month YYYY> | <Holiday>" Tasks.`}
          {unmapped.length > 0 && ` No region yet for ${unmapped.join(', ')}; regional holidays are not applied to them.`}
        </Notice>}
        {/* SET-47: one Edit… per setting — the editor the ⚙ pop-ups of the pages show too. */}
        <SettingsSummary rows={capacityParts.map((part) => [part === 'deductions' ? 'Standard deductions per person per month (taken off by the v3 profile, pro-rated)' : settingsCatalogue[part].label, settingValueText(part, { settings: capacity, month }),
          <button key={part} type="button" className="ghost summary-edit" aria-label={`Edit ${settingsCatalogue[part].label}…`} onClick={() => { setCapacityMessage(''); setCapacityEdit(part) }}>Edit…</button>])} />
        {capacityEdit && <Modal title={settingsCatalogue[capacityEdit].label} eyebrow="SETTINGS · CAPACITY" form onClose={() => setCapacityEdit(null)}>
          <CapacitySettingEditor part={capacityEdit} settings={capacity} onCancel={() => setCapacityEdit(null)} onSave={(input) => { saveCapacityPart(capacityEdit, input); setCapacityEdit(null) }} />
        </Modal>}
        {capacityMessage && <Notice tone="success">{capacityMessage}</Notice>}
      </Panel>}
        {/* CAP-57: the Capacity roles. */}
        {(can('capacity.settings') || can('people.capacityRoles')) && gitBar}
        {can('people.capacityRoles') && capacityRolesPanel}</>,
      profiles: <>{gitBar}<CalculationProfilesPanel settings={capacity} canEdit={can('capacity.settings')} onSave={saveProfiles} onSaveTerms={saveProfileTerms} /></>,
      // Hour classification: the Bucket rules (CAP-46) and the Holidays and common activities.
      classification: <>{gitBar}{can('capacity.rules') && bucketRulesPanel}{can('capacity.time') && sharedTimePanel}</>,
      // Thresholds: the Insight thresholds (CAP-47); the Overloaded / Has capacity bands stay with the capacity settings.
      thresholds: <>{gitBar}<InsightThresholdsPanel settings={capacity} canEdit={can('capacity.rules')} onSave={saveInsightThresholds} />{/* SPD-05: below the Insight thresholds. */}<ConnectionSpeedThresholdsPanel settings={capacity} onSave={saveSpeedThresholds} viewingAs={Boolean(access.viewingAs)} /></>,
      // Month locks (MON-21…MON-24).
      locks: <Panel eyebrow="MONTH LOCKS" title={`Locks of ${monthName(month)}`} info={<ul><li>Every month has its own last days to update: the plan of the month and its actuals. The day itself is still open; the month locks from the next day (the day ends at midnight UTC, the same moment for everyone).</li><li>Without a date of its own, a month uses the default days below — e.g. the November plan can be updated until 5 November (locked from 6 November), November actuals until 4 December (locked from 5 December).</li><li>Lock now locks a month before its date; to reopen a locked month, set a later last day. Saved with the planning data in Git, so everyone sees the same locks.</li></ul>}>
        <GitSyncBar git={git} />
        <div className="lock-defaults">
          <label>Last day to update the plan<input type="number" min={1} max={28} value={capacity.planLockDay ?? defaultPlanLockDay} onChange={(event) => { const day = Number(event.target.value); if (day >= 1 && day <= 28) setLocks((settings) => ({ ...settings, planLockDay: day }), `Default planning lock day = ${day}`) }} /><small className="muted">of the month (every month without its own date); locked from the next day</small></label>
          <label>Last day to update actuals<input type="number" min={1} max={28} value={capacity.actualsLockDay ?? defaultActualsLockDay} onChange={(event) => { const day = Number(event.target.value); if (day >= 1 && day <= 28) setLocks((settings) => ({ ...settings, actualsLockDay: day }), `Default actuals lock day = ${day}`) }} /><small className="muted">of the next month; locked from the next day</small></label>
        </div>
        <label>Reason for change<textarea value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        {([['planning', 'Planning', planLockDate(capacity, month), planningLocked(capacity, month, lockNow), 'planOn', 'planLocked'], ['actuals', 'Actuals', actualsLockDate(capacity, month), actualsLocked(capacity, month, lockNow), 'actualsOn', 'actualsLocked']] as const).map(([kind, label, date, locked, dateKey, flagKey]) => {
          const own = capacity.monthLocks?.[month]
          return <div className="control-card" key={kind}><div><strong>{label} of {monthName(month)}</strong><p>Last day to update: {formatDate(date)}{own?.[dateKey] ? ' (date of this month)' : ' (default)'}{own?.[flagKey] ? ' · locked early' : ''}</p></div>
            <Pill tone={locked ? 'locked' : 'open'}>{locked ? 'Locked' : 'Open'}</Pill>
            <label>Last day to update<input type="date" aria-label={`${label} last day to update of ${monthName(month)}`} value={date} onChange={(event) => event.target.value && setMonthLock({ [dateKey]: event.target.value }, `${label} of ${month} locks after ${event.target.value}`)} /></label>
            {own?.[dateKey] && <button type="button" className="ghost" onClick={() => setMonthLock({ [dateKey]: undefined }, `${label} of ${month}: default lock date`)}>Use default</button>}
            <button type="button" className="primary" onClick={() => setMonthLock({ [flagKey]: own?.[flagKey] ? undefined : true }, `${label} of ${month} ${own?.[flagKey] ? 'no longer locked early' : 'locked now'}`)}>{own?.[flagKey] ? 'Undo early lock' : 'Lock now'}</button>
          </div>
        })}
      </Panel>,
    } as Record<string, ReactNode>,
    resources: {
      people: <PeoplePanel entries={peopleEntries} names={names} outside={outside} defaultRole={access.policy?.defaultRole ?? null} defaultJoinedOn={capacity.defaultJoinedOn} accessReason={accessReason} accessOnly={accessOnly}
        saveReason={peopleReason} split={splitOffer ? { onMove: () => void moveToParts(), busy: splitting } : undefined} log={peopleLog} namesOf={(name) => [profileKeyOf(name, capacity)].filter((key): key is string => Boolean(key) && key !== name)}
        teamError={team?.error} readTeam={{ disabled: azure.isSample || !azure.config || !azure.pat, onClick: () => setTeamRead((count) => count + 1) }}
        source={<>
          <p>Names and work emails come from Azure DevOps: the members of the team <strong>{azure.config?.team || '(Time Writing connection)'}</strong> and everyone Assigned To a work item. To add someone, add them to the Azure DevOps team (or assign them a work item), then refresh.</p>
          <p className="people-team-status">{azure.isSample ? 'Sample data: the Azure DevOps team is not read; the people Assigned To in the sample are listed.'
            : !azure.config || !azure.pat ? 'Set up the Time Writing connection (Admin → Streams) to read the team; until then the people Assigned To in the fetched work are listed.'
            : team?.error ? `The team was not read: ${team.error}. The PAT needs Project and Team (Read); the people Assigned To in the fetched work are listed.`
            : team ? `${team.members.length} team member${team.members.length === 1 ? '' : 's'} read from ${azure.config.team}.` : 'Reading the team from Azure DevOps…'}</p>
        </>}
        saves={{ profiles: savePeopleProfiles, roles: saveRoles, person: savePerson, defaultJoined: setDefaultJoined, link: linkPeopleProfile }}
        linkTargets={names.filter((name) => !profileOf(name, capacity)?.joinedOn).map((name) => ({ name, profile: profileOf(name, capacity) }))} />,
      // CON-134 (AR-011): Role rights with "Access for emails not in Azure DevOps".
      rights: <AccessPanel access={access} git={git} people={people} accessOnly={accessOnly} blocked={saveBlocked(saveState, false)} />,
      // PAL-08…PAL-10: the Change log (managers only, PAL-06); Fill the log from Git history… for the Tool Owner.
      log: canSeeLog ? <ChangeLogPanel log={peopleLog} git={git} fill={{ show: access.canManageStreams, blocked: saveBlocked(saveState, false) }} /> : null,
    } as Record<string, ReactNode>,
    // SET-37…SET-40: PO & Team mapping — Epic → Product Owner, Person → Team (Groups is in PI Review setup, SET-42).
    mappings: {
      owners: <ProductOwnersPanel epicSetup={epicSetup} git={git} items={azure.items} />,
      // CAP-62, SET-40: the reporting lines.
      members: <Panel className="admin-section" title="Team tree" info="Who reports to whom, from Reports to in People & access → People.">
        {resources.some((person) => profiles[person.name]?.reportsTo) ? <TeamTree names={names} profiles={profiles} /> : <EmptyState title="No reporting lines yet." detail="Open a person in People & access → People, choose Edit and set Reports to." />}
      </Panel>,
    } as Record<string, ReactNode>,
    epics: {
      // SET-34: in a Release Details page's settings, the Release Classification of its stream — Setup per Epic opened on
      // the stream's bulk creation Epic (its Release Classification field and the rules, DPF-10, are under Fields & title).
      setup: <>{releaseClass && <Notice tone="info" className="page-settings-class">{releaseEpic ? <>The Release Classification of {releaseClass} is the List field <strong>Release Classification</strong> of its bulk creation Epic #{releaseEpic} — its values and the rules that detect them from the release number are under <strong>Fields &amp; title</strong>.</> : <>No {releaseClass} bulk creation Epic is mapped yet (Admin → Streams → Bulk creation): the Release Classification is set on that Epic. All Epics is shown.</>}</Notice>}
        <EpicFeatureEditor key={releaseClass ? `class:${releaseEpic}` : 'setup'} initialEpicId={releaseClass ? releaseEpic : 0} setup={featureSetup} epicSetup={epicSetup} git={git} items={azure.items} dateColumns={dpQueryDateColumns(store.state, azure.connectionProfiles).options} /></>,
      // LST-03…LST-07: Lists — the Value lists and, below them, the team lists from Azure DevOps (two files in Git) —
      // both usable as built-in lists of the On-Demand columns (LST-08).
      lists: <><EpicSetupPanel section="lists" setup={epicSetup} git={git} items={azure.items} canEdit={can('setup.epic')} canEditLists={can('setup.values')} />{sharedLists && <SharedListsPanel env={sharedLists} draft={adminDraft === 'listDraft' && sees('lists.manage')} clearDraft={clearAdminDraft} />}</>,
      templates: <><StoryTemplatesPanel setup={epicSetup} featureSetup={featureSetup} git={git} items={azure.items} canEdit={can('setup.values')} />{/* SET-33: My templates stay in Admin (personal). */}{!only && <MyStoryTemplatesPanel email={azure.creatorEmail} viewingAs={Boolean(access.viewingAs)} items={azure.items} epicFile={epicSetup.file} />}</>,
      // BKL-57: the Features that track hours per User Story.
      storyhours: storyHours ? <HoursPerStoryPanel store={storyHours} items={azure.items} me={azure.creatorEmail} /> : null,
    } as Record<string, ReactNode>,
    // SET-42: PI Review setup — one tab each (PIR-33, PIR-251
    // Dates and reminders, PIR-29 Review form, PIR-58…PIR-62 Meeting presentation, PIR-110 PowerPoint template), and the Groups
    // of the meeting (SET-39).
    pireview: {
      start: piReview?.('start'),
      form: piReview?.('form'),
      meeting: piReview?.('meeting'),
      groups: piGroups,
      template: piReview?.('template'),
    } as Record<string, ReactNode>,
  }
  // SET-46, SET-47, SET-52: a ⚙ pop-up of a page — ONE setting's editor: the same panel, save and Git bar as on the
  // Admin pages (a capacity setting: its own small form; Insight thresholds: the insights of the setting only).
  // SET-53: in View as (only.blocked) every editor is read only — all its controls are disabled (the pop-up's notice
  // says why, above the editor) and the saves above write nothing. The capacity form disables its own fields and Save
  // with the reason next to the button and keeps its Cancel (CapacitySettingEditor blocked), so it is not wrapped.
  if (only) {
    const setting = settingsCatalogue[only.setting]
    const part = capacityParts.find((entry) => entry === only.setting)
    const readOnly = (node: ReactNode) => <fieldset disabled={Boolean(only.blocked)} className="plain-fieldset">{node}</fieldset>
    if (part) return <>{readOnly(gitBar)}<CapacitySettingEditor part={part} settings={capacity} stay blocked={only.blocked} onCancel={only.onCancel} onSave={(input) => saveCapacityPart(part, input)} /></>
    if (setting.groups) return readOnly(<>{gitBar}<InsightThresholdsPanel settings={capacity} canEdit={can('capacity.rules')} onSave={saveInsightThresholds} groups={setting.groups} /></>)
    if (only.setting === 'bucketRules') return readOnly(<>{gitBar}{bucketRulesPanel}</>)
    if (only.setting === 'sharedTime') return readOnly(<>{gitBar}{sharedTimePanel}</>)
    if (only.setting === 'capacityRoles') return readOnly(<>{gitBar}{capacityRolesPanel}</>)
    // REC-08: a page ⚙ of Risks, Improvements or AI Initiatives — its kind's setup (in View as: blocked, read only).
    // RCF-06: a page ⚙ "Fields of …" — the kind's field editor (its manage permission; in View as read only).
    // RFE-02: a page ⚙ or item ⚙ "Epic for created Features of …" — the kind's Epic editor (its manage permission).
    if (setting.sub && recordsEnv && only.setting.startsWith('epic:')) return readOnly(<Suspense fallback={<p className="muted" role="status">Loading the Epic…</p>}><RecordFeatureEpicPanel kind={setting.sub as 'improvements' | 'initiatives'} env={recordsEnv} items={azure.items} blocked={only.blocked} /></Suspense>)
    if (setting.sub && recordsEnv && only.setting.startsWith('fields:')) return readOnly(<Suspense fallback={<p className="muted" role="status">Loading the fields…</p>}><RecordFieldsPanel kind={setting.sub as RecordKindKey} env={recordsEnv} blocked={only.blocked} /></Suspense>)
    if (setting.sub && recordsEnv) return readOnly(<RecordsSetupPanel kind={setting.sub as RecordKindKey} env={only.blocked ? { ...recordsEnv, blocked: only.blocked } : recordsEnv} />)
    return readOnly(setting.tab === 'home' ? null : nodes[setting.tab as 'capacity'][setting.section])
  }
  // SET-42: PI Review setup says in one sentence what its tabs hold.
  // UI-42: every second panel tinted on the pages of the Admin menu group — not on My settings or Look & feel.
  return <Page alternatePanels={tab !== 'my' && tab !== 'look'} intro={tab === 'pireview' ? 'When PI Review starts, the fields of the PI review form and the headings each writes in the Feature’s Discussion, the PI Review Meeting presentation, its groups and its PowerPoint template — shared with everyone through Git.' : undefined}>
    {tab === 'home' && <AdminOverview steps={setupSteps} facts={facts} git={git} audits={store.state.audits} showChanges={can('storage.shared')} onOpenTab={(page, section) => page === 'connections' && section === 'bulk' && !can('streams.options') ? onOpenTab('my', 'bulk') : onOpenTab(page, section)} onSearch={onSearch} />}
    {tab === 'my' && <SectionTabs page="my" sections={[
      { key: 'email', label: 'Your work email', scope: 'you', node: <AzureConnections section="email" azure={azure} store={store} git={git} onOpenBoard={onOpenBoard} canManage={can('streams.options')} canManageStreams={access.canManageStreams} /> },
      { key: 'servers', label: 'Servers and PATs', scope: 'you', node: <><AzureConnections section="servers" azure={azure} store={store} git={git} onOpenBoard={onOpenBoard} canManage={can('streams.options')} canManageStreams={access.canManageStreams} />{gitStorage}</> },
      // SPD-08: the measurements of this computer, after Servers and PATs.
      { key: 'speed', label: 'Connection speed', scope: 'you', node: <ConnectionSpeedPanel profiles={azure.connectionProfiles} thresholds={speedThresholdsOf(store.state.capacitySettings)} viewingAs={Boolean(access.viewingAs)} failures={azure.fetchFailures} pageNameOf={pageNameOf} /> },
      { key: 'myviews', label: 'My views', scope: 'you', node: <MyViewsPanel azure={azure} startersBlocked={startersBlocked({ email: azure.creatorEmail, connected: git.connected, isSample: azure.isSample || git.isSample, viewingAs: Boolean(access.viewingAs) })} /> },
      // SET-29, AR-114: each person's own bulk creation Epics.
      { key: 'bulk', label: 'My bulk creation Epics', scope: 'you', node: connection('mybulk') },
      { key: 'patterns', label: 'My naming patterns', scope: 'you', node: <NamingPatternsPanel store={store} canManage mode="mine" /> },
      { key: 'usage', label: 'My page usage', scope: 'you', node: <UsagePanel /> },
    ]} />}
    {tab === 'connections' && <SectionTabs page="connections" sections={sections('connections', nodes.connections)} />}
    {tab === 'storage' && <SectionTabs page="storage" sections={sections('storage', nodes.storage)} />}
    {tab === 'look' && <SectionTabs page="look" sections={[
      { key: 'layout', label: 'Page layout', scope: 'you', node: <PageLayoutPanel /> },
      { key: 'theme', label: 'Theme and zoom', scope: 'you', node: <ThemePanel desktop={Boolean(window.desktopZoom)} /> },
      ...(look ? [{ key: 'start', label: 'Start view and menu', scope: 'you' as const, node: <StartViewPanel startView={look.startView} onStartView={look.onStartView} onCustomizeMenu={look.onCustomizeMenu} /> }] : []),
    ]} />}
    {tab === 'pages' && <SectionTabs page="pages" sections={sections('pages', nodes.pages)} />}
    {tab === 'design' && <Suspense fallback={<p className="muted" role="status">Loading the design defaults…</p>}><DesignDefaultsPage store={store} git={git} canEdit={can('layout.defaults')} by={nameOf(azure.items, azure.creatorEmail)} can={sees} /></Suspense>}
    {tab === 'resources' && !can('people.edit') && <Notice tone="info">People are edited by roles allowed “Edit people” (Role rights).</Notice>}
    {tab === 'capacity' && <SectionTabs page="capacity" sections={sections('capacity', nodes.capacity)} />}
    {tab === 'resources' && <SectionTabs page="resources" sections={sections('resources', nodes.resources)} />}
    {tab === 'epics' && <SectionTabs page="epics" sections={sections('epics', nodes.epics)} />}
    {tab === 'mappings' && <SectionTabs page="mappings" sections={sections('mappings', nodes.mappings)} />}
    {tab === 'pireview' && <SectionTabs page="pireview" sections={sections('pireview', nodes.pireview)} />}
  </Page>
}

// Reporting lines as a nested list: people without a manager, and managers typed in who are not in the Azure list
// (no Time Writing Tasks, marked "not on the board"), are the roots.
function TeamTree({ names, profiles }: { names: string[]; profiles: Record<string, ResourceProfile> }) {
  const outside = [...new Set(names.map((name) => profiles[name]?.reportsTo).filter((manager): manager is string => Boolean(manager) && !names.includes(manager!)))].sort((a, b) => a.localeCompare(b))
  const reports = (manager: string | undefined) => manager ? names.filter((name) => profiles[name]?.reportsTo === manager) : [...outside, ...names.filter((name) => !profiles[name]?.reportsTo)]
  const label = (name: string) => outside.includes(name) ? 'not on the board' : [profiles[name]?.role, profiles[name]?.peopleManager ? 'people manager' : '', profiles[name]?.region].filter(Boolean).join(' · ')
  const branch = (name: string, seen: Set<string>): React.ReactNode => {
    const children = reports(name).filter((child) => !seen.has(child))
    const next = new Set(seen).add(name)
    return <li key={name}><strong>{name}</strong>{label(name) && <small>{label(name)}</small>}{children.length > 0 && <ul>{children.map((child) => branch(child, next))}</ul>}</li>
  }
  const placed = new Set<string>(), walk = (name: string) => { if (placed.has(name)) return; placed.add(name); reports(name).forEach(walk) }
  reports(undefined).forEach(walk)
  const circular = names.filter((name) => !placed.has(name))
  return <div className="team-tree"><ul>{reports(undefined).map((name) => branch(name, new Set()))}</ul>{circular.length > 0 && <Notice tone="warning">Circular reporting line, not shown above: {circular.join(', ')}.</Notice>}</div>
}
