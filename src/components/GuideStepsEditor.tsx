import { useEffect, useRef, useState, type ClipboardEvent } from 'react'
import { maxSteps, maxStepText, pictureName, type GuideStep } from '../guideSteps'
import { preparePicture } from '../guidePicture'
import { GuidePicture, type GuideGit } from './WindchillGuide'
import { FileButton } from './ui'

// BRD-43, CON-276: the steps of a guide being edited, with pictures from a file or pasted (Ctrl+V). The pictures are kept
// here until the form is saved: ready() gives the steps and the new pictures to save first.
type DraftStep = GuideStep & { key: number; added?: { bytes: Uint8Array; url: string } }
export function useGuideSteps(start: readonly GuideStep[], onTouch: () => void, onError: (text: string) => void) {
  const next = useRef(start.length), urls = useRef<string[]>([])
  const [steps, setSteps] = useState<DraftStep[]>(() => start.map((step, key) => ({ ...step, key })))
  useEffect(() => { const made = urls.current; return () => { for (const url of made) URL.revokeObjectURL(url) } }, [])
  const change = (to: (held: DraftStep[]) => DraftStep[]) => { onTouch(); setSteps(to) }
  const setStep = (key: number, part: Partial<DraftStep>) => change((held) => held.map((step) => step.key === key ? { ...step, ...part } : step))
  const addPicture = async (key: number, file: Blob | null | undefined) => {
    if (!file) return
    try { const bytes = await preparePicture(file), url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' })); urls.current.push(url); setStep(key, { picture: undefined, added: { bytes, url } }) } catch (failure) { onError(failure instanceof Error ? failure.message : String(failure)) }
  }
  const ready = async () => {
    const names = await Promise.all(steps.map(async (step) => step.added ? await pictureName(step.added.bytes) : step.picture))
    return { steps: steps.map((step, index): GuideStep => ({ text: step.text, ...(names[index] ? { picture: names[index] } : {}) })), added: steps.flatMap((step) => step.added ? [step.added.bytes] : []) }
  }
  return { steps, setStep, addPicture, ready, add: () => { next.current += 1; const key = next.current; change((held) => [...held, { key, text: '' }]) }, remove: (key: number) => change((held) => held.filter((step) => step.key !== key)),
    move: (index: number, by: number) => change((held) => { const out = [...held]; [out[index], out[index + by]] = [out[index + by], out[index]]; return out }) }
}

export function GuideStepsEditor({ editor: { steps, setStep, addPicture, add, remove, move }, git }: { editor: ReturnType<typeof useGuideSteps>; git: GuideGit }) {
  const paste = (key: number) => (event: ClipboardEvent) => { const file = [...event.clipboardData.files].find((entry) => entry.type.startsWith('image/')); if (file) { event.preventDefault(); void addPicture(key, file) } }
  return <>
    <ol className="guide-steps">{steps.map((step, index) => <li key={step.key} onPaste={paste(step.key)}>
      <label>Step {index + 1}<textarea rows={2} maxLength={maxStepText} value={step.text} onChange={(event) => setStep(step.key, { text: event.target.value })} /></label>
      {step.added ? <img className="guide-picture" src={step.added.url} alt={`Step ${index + 1}`} /> : step.picture ? <GuidePicture name={step.picture} alt={`Step ${index + 1}`} git={git} /> : null}
      <div className="button-row"><FileButton label={step.added || step.picture ? 'Change picture…' : '＋ Add picture…'} name={`Picture of step ${index + 1}`} inputLabel={`Picture file of step ${index + 1}`} accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" onFile={(file) => void addPicture(step.key, file)} />
        {(step.added || step.picture) && <button type="button" className="ghost" aria-label={`Remove the picture of step ${index + 1}`} onClick={() => setStep(step.key, { picture: undefined, added: undefined })}>Remove picture</button>}
        <button type="button" className="ghost" disabled={index === 0} aria-label={`Move step ${index + 1} up`} onClick={() => move(index, -1)}>Up</button><button type="button" className="ghost" disabled={index === steps.length - 1} aria-label={`Move step ${index + 1} down`} onClick={() => move(index, 1)}>Down</button>
        <button type="button" className="ghost" aria-label={`Remove step ${index + 1}`} onClick={() => remove(step.key)}>Remove step</button></div>
    </li>)}</ol>
    <div className="button-row"><button type="button" className="ghost" disabled={steps.length >= maxSteps} onClick={add}>＋ Add step</button></div>
    <p className="muted">Add a picture from this computer, or click in a step and paste a screenshot (Ctrl+V). Pictures are saved in the Git data repository for everyone who can read it; a removed picture stays in its history.</p>
  </>
}
