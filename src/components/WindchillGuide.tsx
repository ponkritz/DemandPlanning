import { useEffect, useState, useSyncExternalStore } from 'react'
import { recordJob } from '../backgroundJobs'
import { useWriteBlock } from '../useCan'
import type { GitStorage } from '../useGitStorage'
import type { WindchillWorkspace } from '../useWindchill'
import { labelForView } from '../streams'
import { readExportFile } from '../windchillExport'
import type { GuideStep } from '../guideSteps'
import { emptyReminder, parseReminder, type ExportGuide, type ReminderFile } from '../windchillReminder'
import { replaceExport } from '../windchillReplace'
import type { WindchillView } from '../windchillViews'
import { FileButton, Modal, Notice, WriteBlocked } from './ui'

export type GuideGit = Pick<GitStorage, 'accessScope' | 'status' | 'windchillGuide' | 'connected' | 'pullWindchillOne' | 'readOnly' | 'isSample'>
// The reminder file as last read from Git, shared by the notice, the export pages and Admin; null until it was read.
let current: { scope: string; file: ReminderFile; error: string } | null = null
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const setReminder = (scope: string, file: ReminderFile, error = '') => { current = { scope, file, error }; for (const listener of listeners) listener() }

export function useReminder(git: GuideGit): { file: ReminderFile; error: string } | null {
  const held = useSyncExternalStore(subscribe, () => current)
  const { accessScope: scope, windchillGuide } = git, loading = git.status === 'loading'
  useEffect(() => {
    if (!scope || loading) return
    let live = true
    windchillGuide().then((store) => store.read()).then((read) => { if (live) setReminder(scope, read.text == null ? emptyReminder() : parseReminder(read.text)) })
      .catch((failure: unknown) => { if (live) setReminder(scope, current?.scope === scope ? current.file : emptyReminder(), failure instanceof Error ? failure.message : String(failure)) })
    return () => { live = false }
  }, [scope, loading, windchillGuide])
  return held && held.scope === scope ? held : null
}

// CON-276: a picture of the guide, read from Git with the person's own token when it is shown.
export function GuidePicture({ name, alt, git }: { name: string; alt: string; git: GuideGit }) {
  const [shown, setShown] = useState<{ name: string; url: string; error: string }>({ name: '', url: '', error: '' })
  const { windchillGuide } = git
  useEffect(() => {
    let live = true, url = ''
    windchillGuide().then((store) => store.readPicture(name)).then((blob) => { if (live) { url = URL.createObjectURL(blob); setShown({ name, url, error: '' }) } })
      .catch((failure: unknown) => { if (live) setShown({ name, url: '', error: failure instanceof Error ? failure.message : String(failure) }) })
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [name, windchillGuide])
  if (shown.name !== name) return <p className="muted" role="status">Loading the picture…</p>
  return shown.error ? <Notice tone="warning">{shown.error}</Notice> : <img className="guide-picture" src={shown.url} alt={alt} />
}

// CON-278: a click on a picture of a guide shows it twice as wide, in a box that scrolls; another click makes it fit again.
function ZoomPicture({ step, name, alt, git }: { step: number; name: string; alt: string; git: GuideGit }) {
  const [large, setLarge] = useState(false)
  return <div className="guide-zoom"><button type="button" className={large ? 'large' : ''} aria-pressed={large} aria-label={`Enlarge the picture of step ${step}`} title={large ? 'Click to fit the window' : 'Click to enlarge'} onClick={() => setLarge(!large)}><GuidePicture name={name} alt={alt} git={git} /></button></div>
}
export const GuideStepsList = ({ steps, git }: { steps: readonly GuideStep[]; git: GuideGit }) => <ol>{steps.map((step, index) => <li key={index}>{step.text && <p>{step.text}</p>}{step.picture && <ZoomPicture step={index + 1} name={step.picture} alt={`Step ${index + 1}${step.text ? `: ${step.text}` : ''}`} git={git} />}</li>)}</ol>
// BRD-43: the guide of a reminder a person added.
export function ReminderGuideDialog({ message, steps, git, onClose }: { message: string; steps: readonly GuideStep[]; git: GuideGit; onClose: () => void }) {
  return <Modal full eyebrow="REMINDER · GUIDE" title="How to do it" form={false} onClose={onClose}><div><p><strong>{message}</strong></p><div className="modal-scroll windchill-guide"><GuideStepsList steps={steps} git={git} /></div><div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Close</button></div></div></Modal>
}

const noGuide = 'No steps yet. Add them in Admin → Pages & reports → Reminders.'
// CON-275: how to make one export — the filters to set in Windchill, the steps with their pictures — and the upload.
export function WindchillGuideDialog({ view, guide, windchill, git, onClose }: { view: WindchillView; guide?: ExportGuide; windchill: WindchillWorkspace; git: GuideGit; onClose: () => void }) {
  const shown = labelForView(view.name, 'windchill'), blocked = useWriteBlock().why('windchill.import')
  const [error, setError] = useState('')
  async function upload(file: File | undefined) {
    if (!file) return
    setError('')
    try { if (await replaceExport(windchill, view, { text: await readExportFile(file), name: file.name }, git.connected ? () => git.pullWindchillOne(view.id) : undefined)) onClose() } catch (failure) {
      const text = failure instanceof Error ? failure.message : 'The file could not be read.'
      setError(text); recordJob(`windchill:${view.id}`, `Import Windchill export · ${shown}`, { text, failed: true })
    }
  }
  return <Modal full eyebrow="WINDCHILL · EXPORTS" title={`How to export ${shown}`} form={false} onClose={onClose}><div>
    <div className="modal-scroll windchill-guide">
      {guide?.filters.length ? <><h3>Filters in Windchill</h3><ul>{guide.filters.map((row, index) => <li key={index}><strong>{row.field}</strong> {row.condition} <strong>{row.value}</strong></li>)}</ul></> : null}
      {guide?.steps.length ? <><h3>Steps</h3><GuideStepsList steps={guide.steps} git={git} /></> : <p className="muted">{noGuide}</p>}
    </div>
    {error && <Notice tone="error">{error}</Notice>}
    <div className="modal-actions"><WriteBlocked reason={blocked} /><button type="button" className="ghost" onClick={onClose}>Close</button><FileButton label="Upload latest export…" inputLabel={`Upload the export of ${shown}`} className="primary" accept=".csv,.txt,text/csv,text/plain" disabled={Boolean(blocked)} title={blocked || undefined} onFile={(file) => void upload(file)} /></div>
  </div></Modal>
}
