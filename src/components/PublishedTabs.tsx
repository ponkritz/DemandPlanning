import { useEffect, useRef, useState, type ReactNode } from 'react'
import { collectPart, registerPublishParts, type CollectedPart, type PublishParts } from '../publishCollect'

// PUB-16: a page whose built-in tabs are published together (Team Capacity). The open tab is read as it is shown (its
// month, its switches); the others are drawn out of view once, read when they have loaded, and removed. An added tab
// (PGB-41) is offered only while it is open.
export interface PublishedTab { key: string; label: string; draw: (offscreen: boolean) => ReactNode }
const loadLimit = 15_000
const partKey = (key: string) => key.replace(/[^\w-]/g, '') // PUB-18: as a schedule keeps it ("@main" → "main")
export function PublishedTabs({ tabs, open, openLabel, children }: { tabs: PublishedTab[]; open: string; openLabel?: string; children: ReactNode }) {
  const shown = useRef<HTMLDivElement>(null), off = useRef<HTMLDivElement>(null)
  const [drawing, setDrawing] = useState<{ keys: string[]; open: string; done: (parts: CollectedPart[]) => void } | null>(null)
  const offered = [...tabs.map(({ key, label }) => ({ key: partKey(key), label })), ...(openLabel ? [{ key: partKey(open), label: openLabel }] : [])]
  const latest = useRef(offered)
  useEffect(() => { latest.current = offered })
  useEffect(() => {
    if (!drawing) return
    const until = performance.now() + loadLimit
    let frame = 0
    const read = () => {
      if (off.current?.querySelector('[data-publish-loading]') && performance.now() < until) { frame = requestAnimationFrame(read); return }
      const labels = new Map(latest.current.map((part) => [part.key, part.label]))
      drawing.done(drawing.keys.map((key) => collectPart({ key, label: labels.get(key) ?? key }, key === drawing.open ? shown.current : off.current?.querySelector(`[data-publish-part="${key}"]`) ?? null)))
      setDrawing(null)
    }
    frame = requestAnimationFrame(read)
    return () => cancelAnimationFrame(frame)
  }, [drawing])
  const parts: PublishParts = { parts: offered, collect: (keys) => new Promise((resolve) => setDrawing({ keys: offered.map((part) => part.key).filter((key) => keys.includes(key)), open: partKey(open), done: resolve })) }
  return <>
    <div className="publish-tab-body" data-publish-tab-body ref={(element) => { shown.current = element; registerPublishParts(element, parts); return () => registerPublishParts(element, null) }}>{children}</div>
    {drawing && <div className="publish-offscreen" ref={off} inert>{tabs.filter((tab) => drawing.keys.includes(partKey(tab.key)) && partKey(tab.key) !== drawing.open).map((tab) => <div key={tab.key} data-publish-part={partKey(tab.key)}>{tab.draw(true)}</div>)}</div>}
  </>
}
