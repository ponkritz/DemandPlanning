import { useContext, useEffect, useRef, useState } from 'react'
import { MultiSelect } from './MultiSelect'
import { SearchSelect } from './SearchSelect'
import { ownerOptions, ownersFromList } from '../ownerPeople'
import { OwnerPeopleContext } from '../usePageNames'
import { usePageNameClash } from '../usePageNames'
import { playgroundFolder, privateDashboardReason } from '../playground'
import { addedPageOwners, contributeOf, ownerProblem, ownersChoiceOf, ownersFromChoice, type OwnersChoice, defaultGroupOrder, defaultIcon, findGroup, type ContributeMode, homeLabelFor, maxHomeLabel, groupNameError, hideReason, groupsForAdding, menuGroups, moveReason, pageIcons, placementOf, playgroundGroup, type MenuLayout, type PageKind, type Viewer } from '../menuLayout'
import { editedKind, tableSourceOf, ticksOf, type PageSource, type TypeLock, type TypeTicks } from '../pageType'
import type { QueryPickerOptions } from '../useAzureQueryPicker'
import { usePageTypeChoice } from '../usePageTypeChoice'
import { PageTypeField } from './PageTypeField'
import type { NewPage } from '../useMenuLayout'
import { Modal, Notice, RequiredLegend, RequiredMark } from './ui'
import { readSheets, uploadAccept, uploadName } from '../bulkUpload'
import { fileColumns } from '../startFromFile'
import type { StartFile } from './StartFromFileDialog'
import { formatInteger } from '../format'

// PGB-05…PGB-08: the pop-ups of the page builder (UI-STANDARDS §3/§4), shared by Admin → Pages & reports → Menu groups & pages, the ⋯ of a menu
// group and ＋ Add page… on a page: add a page, edit a page's place in the menu, add or edit a group.

const newGroupKey = '@new'
// PGB-15, PGB-16: the page name field — the clash with another page's name (usePageNameClash) is shown at the field while
// it is typed, and the form's main button stays disabled while it clashes.
export function PageNameField({ value, onChange, clash }: { value: string; onChange: (value: string) => void; clash: string }) {
  return <div className="field-with-error"><label><span className="field-label">Page name<RequiredMark /></span><input autoFocus required maxLength={80} aria-invalid={clash ? true : undefined} aria-describedby={clash ? 'page-name-clash' : undefined} value={value} onChange={(event) => onChange(event.target.value)} /></label>{clash && <small id="page-name-clash" className="field-error" role="alert">{clash}</small>}</div>
}
// PGB-18: co-owners picked from the people the app knows (Admin → People & access → People), type to filter; the name is
// shown, the work email kept. Co-owners not in that list stay chosen ("not in Azure DevOps"); people without a work
// email are listed disabled with the reason; at most 50.
const ownersHelp = 'Pick people from Admin → People & access → People (Azure DevOps team members and assignees); their work email is kept.'
// TVL-11: also the co-owners of the Tool Validations master list (disabled with its reason for anyone but a Tool Owner).
export function OwnersField({ label, value, onChange, help, disabled = '' }: { label: string; value: string[]; onChange: (value: string[]) => void; help: string; disabled?: string }) {
  const options = ownerOptions(useContext(OwnerPeopleContext), value)
  const reasons = new Map(options.map((option) => [option.key, option.disabled]))
  return <div className="pgb-owners"><MultiSelect label={label} search selectAll={false} emptyLabel="Nobody" disabled={Boolean(disabled)} title={disabled || undefined} options={options.map((option) => [option.key, option.label])} value={value} onChange={(keys) => onChange(ownersFromList(keys))} disabledReason={(key) => reasons.get(key) ?? ''} /><small>{disabled || help} {disabled ? '' : ownersHelp}</small></div>
}
// PGR-02: who contributes to the page — adds rows and changes the rows they added. Everyone who sees the page (the
// default), only the people named, or only its owners. The owners always change every row, the insights and the setup.
export interface ContributeChoice { mode: ContributeMode; people: string[] }
export function ContributorsField({ value, onChange }: { value: ContributeChoice; onChange: (value: ContributeChoice) => void }) {
  const option = (mode: ContributeMode, label: string, hint: string) => <label className="check" key={mode}><input type="radio" name="contribute" checked={value.mode === mode} onChange={() => onChange({ ...value, mode })} /><span>{label} <small className="muted">{hint}</small></span></label>
  return <fieldset className="plain-fieldset pgb-contribute"><legend className="field-label">Who contributes</legend>
    {option('everyone', 'Everyone who sees the page', 'adds rows and changes the rows they added (the default)')}
    {option('named', 'Only the people named', 'they add rows and change their own; everyone else views')}
    {option('owners', 'Only the owners', 'everyone else views')}
    {value.mode === 'named' && <OwnersField label="Contributors" value={value.people} onChange={(people) => onChange({ ...value, people })} help="They add rows and change the rows they added." />}
    <small className="muted">The owners — you and the co-owners — change every row, set up the columns, the insights and the tabs, and set these rights here.</small>
  </fieldset>
}
// PGR-10, PGR-11: one way to say who owns a page, on an added page and on a page of the shared records — the Owner (one
// person; on a records page the Tool Owner, fixedOwner) and the Co-owners, with the same rights on the page as the owner.
// Kept as one list, the owner first (an added page's `owners` in menu-layout.json, PGR-01): nothing changes in the file.
export function PageOwnersFields({ value, onChange, help, fixedOwner, disabled = '' }: { value: OwnersChoice; onChange: (value: OwnersChoice) => void; help: string; fixedOwner?: string; disabled?: string }) {
  const people = useContext(OwnerPeopleContext)
  const options = ownerOptions(people, value.owner ? [value.owner] : []).filter((option) => !option.disabled && !option.key.startsWith('name:')).map((option) => ({ value: option.key, label: option.label }))
  return <>
    {fixedOwner != null
      ? <p className="pgb-owner"><span className="field-label">Owner</span> {fixedOwner}</p>
      : <div className="pgb-owner"><SearchSelect label="Owner" listLabel="People" value={value.owner} options={options} placeholder="Search the people by name or work e-mail…" empty="Nobody matches: type a work e-mail" onChange={(owner) => onChange({ ...value, owner: owner.trim().toLowerCase() })} maxLength={254} /><small>The person the page belongs to: they and the co-owners change every row, set the page up and set these rights.</small></div>}
    <OwnersField label="Co-owners" value={value.coOwners.filter((email) => email !== value.owner)} disabled={disabled} onChange={(coOwners) => onChange({ ...value, coOwners })} help={`${help} The same rights as the owner.`} />
  </>
}
export { addedPageOwners, ownerProblem, ownersChoiceOf, ownersFromChoice, type OwnersChoice }
const contributeFrom = (choice: ContributeChoice) => choice.mode === 'everyone' ? {} : choice.mode === 'owners' ? { contribute: 'owners' as const } : { contribute: 'named' as const, contributors: choice.people }
export { contributeFrom }
const queryNote = (mode: 'saved' | 'wiql') => `; the page file keeps only the query — ${mode === 'wiql' ? 'server, project, name and its WIQL' : 'the saved query’s reference: server, project, query id and name'}, never a PAT, never rows: each viewer reads the rows from Azure DevOps with their own PAT when the page opens`
function IconField({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  return <label>Icon<select aria-label="Icon" value={value} onChange={(event) => onChange(event.target.value)}>{pageIcons.map((entry) => <option key={entry.icon} value={entry.icon}>{entry.icon} {entry.label}</option>)}</select><small>Shown next to the page’s name in the menu and on Home.</small></label>
}

// PGB-40: Show a button on Home — the page as a button in Home's Quick links (NAV-60) for everyone who may open it, with
// its label (empty: the page's name, which then follows a rename). Saved with the page's place in menu-layout.json.
export interface HomeChoice { home: boolean; label: string }
function HomeButtonField({ value, onChange, name, hidden = false }: { value: HomeChoice; onChange: (value: HomeChoice) => void; name: string; hidden?: boolean }) {
  return <>
    <label className="check"><input type="checkbox" checked={value.home} onChange={(event) => onChange({ ...value, home: event.target.checked })} />Show a button on Home<small>For everyone who may open the page, in Home’s Quick links{hidden ? '; not while the page is hidden from the menu' : ''}.</small></label>
    {value.home && <label>Button label<input aria-label="Button label" maxLength={maxHomeLabel} placeholder={name.trim() || 'The page name'} value={value.label} onChange={(event) => onChange({ ...value, label: event.target.value })} /><small>Empty: the page name.</small></label>}
  </>
}

// OND-136: Start from a file (not required) in Add page, offered only with Table (Build your own): the file is read here when
// it is chosen (nothing is sent anywhere; refused with the reason as Upload Excel… refuses it, OND-107) and handed to the
// new page, which opens Start from a file with it — the columns and rows are saved only there, after their preview.
function StartFileField({ value, onChange }: { value: { file: StartFile | null; reading: string; problem: string }; onChange: (value: { file: StartFile | null; reading: string; problem: string }) => void }) {
  async function choose(chosen: File | undefined) {
    if (!chosen) { onChange({ file: null, reading: '', problem: '' }); return }
    onChange({ file: null, reading: chosen.name, problem: '' })
    try {
      const sheets = await readSheets(chosen)
      // One sheet: its columns checked now (too many, none); several: the sheet is picked on the new page.
      const refused = sheets.length === 1 ? fileColumns(sheets[0]).refused : ''
      onChange(refused ? { file: null, reading: '', problem: refused } : { file: { name: chosen.name, sheets }, reading: '', problem: '' })
    } catch (failure) { onChange({ file: null, reading: '', problem: failure instanceof Error ? failure.message : String(failure) }) }
  }
  const read = value.file ? fileColumns(value.file.sheets[0]) : null
  return <div className="field-with-error"><label>Start from a file<input type="file" accept={uploadAccept} aria-label="Start from a file" aria-invalid={value.problem ? true : undefined} aria-describedby={value.problem ? 'start-file-problem' : undefined} onChange={(event) => void choose(event.target.files?.[0])} />
    <small>An Excel (.xlsx) or CSV file: its first row names the columns. After Add page you check each column’s suggested type and the rows, then Save to Git. Without a file the page starts empty.</small></label>
    {value.reading && <small className="muted" role="status">Reading {value.reading}…</small>}
    {value.file && read && !read.refused && <small className="muted" role="status">{uploadName(value.file.name)}: {read.columns.length} column{read.columns.length === 1 ? '' : 's'} and {formatInteger(read.rows)} row{read.rows === 1 ? '' : 's'} read{value.file.sheets.length > 1 ? ` from “${value.file.sheets[0].name}”` : ''}.</small>}
    {value.problem && <small id="start-file-problem" className="field-error" role="alert">{value.problem}</small>}
  </div>
}

// PGB-05: ＋ Add page — type, name, description, icon, menu group (one that accepts added pages and that the viewer may
// add to, or ＋ New group… for a Tool Owner) and the page's co-owners. OND-136: with Table (Build your own) ticked, Start
// from a file (not required); onCreate gets the file read, to open the new page's Start from a file with it.
// PGB-32 (KB-244): the pop-up is never left busy — a file still being read or refused is said before anything is saved
// (busy is set only once every check has passed) and busy is cleared on every way out of the save (done, refused,
// thrown). While Git has not answered, Cancel reads Close: the pop-up closes and the save goes on, its result in
// Background jobs (createPage records it); onCreated (open the new page) runs only while the pop-up is still open. A
// request GitHub never answers is given up after GIT-46's time limit.
export function AddPageDialog({ viewer, layout, group: preset, azure, homeDefault = false, onCancel, onCreate, onCreated }: { viewer: Viewer; layout: MenuLayout; group?: string; azure: QueryPickerOptions; homeDefault?: boolean; onCancel: () => void; onCreate: (input: NewPage) => Promise<string>; onCreated: (id: string, start?: StartFile) => void }) {
  const groups = groupsForAdding(viewer, layout)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [icon, setIcon] = useState(defaultIcon)
  // PGB-44 (ui-defaults): the group chosen first is the first one the viewer may add to in the default order, so moving
  // groups never changes what Add page pre-selects.
  const standard = defaultGroupOrder(layout), first = [...groups].sort((a, b) => standard.indexOf(a.id) - standard.indexOf(b.id))[0]
  const [group, setGroup] = useState(preset && groups.some((entry) => entry.id === preset) ? preset : first?.id ?? (viewer.manager ? newGroupKey : ''))
  const [groupName, setGroupName] = useState('')
  // PGR-10: asked when the page is added — the Owner (the person adding it, unless they pick someone else; they then stay a
  // co-owner), the Co-owners and who contributes (everyone by default, PGR-02).
  const [owners, setOwners] = useState<OwnersChoice>({ owner: viewer.email.trim().toLowerCase(), coOwners: [] })
  const [contribute, setContribute] = useState<ContributeChoice>({ mode: 'everyone', people: [] })
  // PGB-40: not ticked, unless the pop-up was opened from Home (NAV-61).
  const [home, setHome] = useState<HomeChoice>({ home: homeDefault, label: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const open = useRef(true)
  useEffect(() => () => { open.current = false }, [])
  const clash = usePageNameClash(name)
  const choice = usePageTypeChoice(azure, () => setError(''))
  const kind = choice.kind
  const [start, setStart] = useState<{ file: StartFile | null; reading: string; problem: string }>({ file: null, reading: '', problem: '' })
  const ownTable = typeof choice.result !== 'string' && choice.result.kind !== 'dashboard' && !choice.result.source
  const startReason = !ownTable ? '' : start.reading ? 'Reading the file…' : start.problem ? 'Choose a file the app can read, or clear Start from a file.' : ''
  // PGB-90, PGB-92: a page of your own in My Playground — a Table or Table + Insights, no co-owners, contributors or Home
  // button (only you see it), saved to your own file.
  const mine = group === playgroundGroup
  const typeReason = typeof choice.result === 'string' ? choice.result : mine && choice.result.kind === 'dashboard' ? privateDashboardReason : startReason
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const chosen = choice.result
    if (typeof chosen === 'string') { setError(chosen); return }
    if (mine && chosen.kind === 'dashboard') { setError(privateDashboardReason); return }
    if (!name.trim()) { setError('Give the page a name.'); return }
    if (clash) return
    const isNew = group === newGroupKey
    if (isNew) { const problem = groupNameError(layout, groupName); if (problem) { setError(problem); return } }
    else if (!groups.some((entry) => entry.id === group)) { setError('Choose a menu group.'); return }
    if (startReason) { setError(startReason); return }
    const problem = mine ? '' : ownerProblem(owners)
    if (problem) { setError(problem); return }
    if (busy) return
    setBusy(true); setError('')
    const file = ownTable && start.file ? start.file : undefined
    try { const id = await onCreate({ kind: chosen.kind, name, description, icon, group: isNew ? '' : group, newGroup: isNew ? groupName : null, owners: mine ? [] : addedPageOwners(viewer.email, owners), ...(mine ? {} : contributeFrom(contribute)), ...(home.home && !mine ? { home: true, homeLabel: homeLabelFor(home, name) } : {}), ...(chosen.source ? { source: chosen.source } : {}) }); if (open.current) onCreated(id, file) }
    catch (failure) { if (open.current) setError(failure instanceof Error ? failure.message : String(failure)) }
    finally { if (open.current) setBusy(false) }
  }
  const close = () => { open.current = false; onCancel() }
  const presetName = preset ? findGroup(layout, preset)?.name : undefined
  return <Modal eyebrow="PAGES & MENU" title={presetName ? `Add a page to ${presetName}` : 'Add a page'} onClose={close}>
    <form onSubmit={(event) => void submit(event)} className="pgb-form">
      <RequiredLegend />
      {choice.field}
      {ownTable && <StartFileField value={start} onChange={setStart} />}
      <PageNameField value={name} clash={clash} onChange={(value) => { setName(value); setError('') }} />
      <label>Description<input maxLength={300} value={description} onChange={(event) => setDescription(event.target.value)} /><small>Shown under the page name and as the title’s tooltip.</small></label>
      <IconField value={icon} onChange={setIcon} />
      {!mine && <HomeButtonField value={home} onChange={setHome} name={name} />}
      <label><span className="field-label">Menu group<RequiredMark /></span><select aria-label="Menu group" required value={group} onChange={(event) => { setGroup(event.target.value); setError('') }}>
        {groups.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        {viewer.manager && <option value={newGroupKey}>＋ New group…</option>}
      </select><small>The groups that accept added pages{viewer.manager ? ', or a new group of your own' : ' and that you co-own'}.</small></label>
      {group === newGroupKey && <label><span className="field-label">New group name<RequiredMark /></span><input aria-label="New group name" required maxLength={40} value={groupName} onChange={(event) => { setGroupName(event.target.value); setError('') }} /><small>Shown as a heading of its own in the menu, after On-Demand; it accepts added pages.</small></label>}
      {mine ? <Notice tone="info" className="pgb-private-note">A page of your own: only you see it — not the Tool Owner, not when someone views the app as you. It is saved to your own file in Git ({playgroundFolder}/your-work-email.json), not to the shared menu.</Notice> : <><PageOwnersFields value={owners} onChange={setOwners} help={kind === 'dashboard' ? 'They may build this dashboard (add, edit, reorder and remove its blocks, tabs and filters).' : choice.query ? 'They may set up this page’s insights; its rows come from the query.' : 'They may set up this page (columns, options, key prefix, insights) and edit its rows.'} />
      {kind !== 'dashboard' && !choice.query && <ContributorsField value={contribute} onChange={setContribute} />}
      <small className="muted">The page is created in Git at once (on-demand/page-id.json) and its place in the menu is saved to menu-layout.json{kind === 'dashboard' ? '; its blocks are saved to dashboards/page-id.json when the first one is added' : choice.query ? queryNote(choice.queryMode) : ''}.</small></>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">{busy ? <span className="muted" role="status">Saving to Git… Close leaves it saving: the result is in Background jobs.</span> : typeReason && !error && <span className="muted">{typeReason}</span>}<button type="button" className="ghost" onClick={close}>{busy ? 'Close' : 'Cancel'}</button><button className="primary" disabled={busy || Boolean(clash) || Boolean(typeReason)}>{busy ? 'Saving to Git…' : 'Add page'}</button></div>
    </form>
  </Modal>
}

// PGB-07: a page in the menu — name and description (in the page's file), type, icon, group and co-owners (in the menu
// layout). A move offers the groups the viewer may move it to.
// PGB-19: hidden — hidden from the menu, Home and search for everyone (Tool Owner, the page's and its group's co-owners).
export interface PageEdit { name: string; description: string; kind: PageKind; icon: string; group: string; owners: string[]; hidden: boolean; home: boolean; homeLabel: string; contribute?: 'named' | 'owners'; contributors?: string[] }
export function EditPageDialog({ viewer, layout, page, pending, onCancel, onSave }: { viewer: Viewer; layout: MenuLayout; page: { id: string; name: string; description: string; source?: PageSource }; pending: boolean; onCancel: () => void; onSave: (edit: PageEdit) => Promise<void> }) {
  const placement = placementOf(layout, page.id)
  const [name, setName] = useState(page.name)
  const [description, setDescription] = useState(page.description)
  // PGB-26: the family and the table's source stay as the page was added; only Insights is switched.
  const lock: TypeLock = placement.type === 'dashboard' ? { family: 'dashboard' } : { family: 'table', source: tableSourceOf(page.source) }
  const [ticks, setTicks] = useState<TypeTicks>(() => ticksOf(placement.type === 'table' || placement.type === 'dashboard' ? placement.type : 'table-insights', lock.family === 'table' ? lock.source : 'own'))
  const edited = editedKind(ticks, lock)
  const kind: PageKind = 'kind' in edited ? edited.kind : 'table'
  const [icon, setIcon] = useState(placement.icon)
  const [group, setGroup] = useState(placement.group)
  const [owners, setOwners] = useState<OwnersChoice>(() => ownersChoiceOf(placement.owners))
  const [contribute, setContribute] = useState<ContributeChoice>({ mode: contributeOf(placement), people: placement.contributors ?? [] })
  const [hidden, setHidden] = useState(placement.hidden === true)
  const [home, setHome] = useState<HomeChoice>({ home: placement.home === true, label: placement.homeLabel ?? '' })
  const hiding = hideReason(viewer, layout, page.id)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const targets = menuGroups(layout).filter((entry) => entry.id === placement.group || !moveReason(viewer, layout, page.id, entry.id))
  // PGB-16: checked on every save — a rename and a move alike (a page that already shares its name is renamed first).
  const clash = usePageNameClash(name, `ondemand:${page.id}`)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if ('problem' in edited) { setError(edited.problem); return }
    if (!name.trim()) { setError('Give the page a name.'); return }
    if (clash) return
    if (pending && (name.trim() !== page.name || description.trim() !== page.description)) { setError(`Save or discard the unsaved changes to ${page.name} first: the name is saved in the page’s file.`); return }
    const problem = ownerProblem(owners)
    if (problem) { setError(problem); return }
    setBusy(true); setError('')
    try { await onSave({ name, description, kind, icon, group, owners: ownersFromChoice(owners), hidden, home: home.home, homeLabel: homeLabelFor(home, name), ...contributeFrom(contribute) }) }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal eyebrow={`PAGES & MENU · ${page.name.toUpperCase()}`} title="Edit the page" onClose={() => { if (!busy) onCancel() }}>
    <form onSubmit={(event) => void submit(event)} className="pgb-form">
      <RequiredLegend />
      <PageTypeField ticks={ticks} onChange={setTicks} lock={lock} hideStreamNote />
      {kind === 'table' && placement.type !== 'table' && <small className="muted">The Insights tab is hidden, its charts and tables kept in the page’s file.</small>}
      <PageNameField value={name} clash={clash} onChange={(value) => { setName(value); setError('') }} />
      <label>Description<input maxLength={300} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <IconField value={icon} onChange={setIcon} />
      <label>Menu group<select aria-label="Menu group" value={group} onChange={(event) => setGroup(event.target.value)}>{targets.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select><small>{viewer.manager ? 'Any group that accepts added pages.' : 'A group co-owner moves pages within the groups they co-own.'}</small></label>
      <PageOwnersFields value={owners} onChange={setOwners} help={kind === 'dashboard' ? 'They may build this dashboard.' : page.source ? 'They may set up this page’s insights; its rows come from the query.' : 'They may set up this page and edit its rows.'} />
      {kind !== 'dashboard' && !page.source && <ContributorsField value={contribute} onChange={setContribute} />}
      <label className="check"><input type="checkbox" checked={hidden} disabled={Boolean(hiding)} title={hiding || undefined} onChange={(event) => setHidden(event.target.checked)} />Hidden from the menu<small>Not in the menu, on Home or in search for anyone; the page’s data stays in Git and dashboards keep reading it. Only a Tool Owner deletes a page.</small></label>
      <HomeButtonField value={home} onChange={setHome} name={name} hidden />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="primary" disabled={busy || Boolean(clash)}>{busy ? 'Saving to Git…' : 'Save to Git'}</button></div>
    </form>
  </Modal>
}

// PGB-06, PGB-08: a group — its name (custom groups only; a built-in group keeps its name), whether it accepts added
// pages and its co-owners. Tool Owner only.
export interface GroupEdit { name: string; acceptsPages: boolean; owners: string[] }
export function GroupDialog({ layout, group, onCancel, onSave }: { layout: MenuLayout; group: { id: string; name: string; builtIn: boolean; acceptsPages: boolean; owners: string[] } | null; onCancel: () => void; onSave: (edit: GroupEdit) => Promise<void> }) {
  const [name, setName] = useState(group?.name ?? '')
  // PGB-93: My Playground is renamed (its pages are private: no settings, no co-owners); it cannot be removed.
  const playground = group?.id === playgroundGroup
  const [accepts, setAccepts] = useState(group?.acceptsPages ?? true)
  const [owners, setOwners] = useState<string[]>(group?.owners ?? [])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!group?.builtIn || (playground && name.trim())) { const problem = groupNameError(layout, name, group?.id); if (problem) { setError(problem); return } }
    setBusy(true); setError('')
    try { await onSave({ name, acceptsPages: accepts, owners }) }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal eyebrow="PAGES & MENU · GROUPS" title={group ? `Edit the group ${group.name}` : 'Add a group'} onClose={() => { if (!busy) onCancel() }}>
    <form onSubmit={(event) => void submit(event)} className="pgb-form">
      {!group?.builtIn && <RequiredLegend />}
      {playground ? <><label><span className="field-label">Group name</span><input aria-label="Group name" autoFocus maxLength={40} value={name} onChange={(event) => { setName(event.target.value); setError('') }} /><small>Its heading in everyone’s menu. Empty: My Playground.</small></label>
        <p className="muted">Everyone adds pages of their own to this group, and only each person sees theirs: it has no settings or co-owners, and it cannot be removed.</p></>
      : group?.builtIn ? <p><strong>{group.name}</strong> is a built-in group: it keeps its name and place in the menu; only these settings change.</p>
        : <label><span className="field-label">Group name<RequiredMark /></span><input aria-label="Group name" autoFocus required maxLength={40} value={name} onChange={(event) => { setName(event.target.value); setError('') }} /><small>Shown as a heading in the menu, after On-Demand.</small></label>}
      {!playground && <><label className="check"><input type="checkbox" checked={accepts} onChange={(event) => setAccepts(event.target.checked)} />Accepts added pages</label>
      <small className="muted">Off: no page can be added or moved into the group, and its co-owners hold nothing until it is on again.</small>
      <OwnersField label="Group co-owners" value={owners} onChange={setOwners} help="While the group accepts added pages they may add, rename, reorder, move within and remove its pages, name the pages’ co-owners, set the pages up and edit their rows — not change the group itself." /></>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving to Git…' : group ? 'Save to Git' : 'Add group'}</button></div>
    </form>
  </Modal>
}
