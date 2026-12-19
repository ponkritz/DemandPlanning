import { useEffect, useMemo, useState } from 'react'
import { Page, Panel } from '../components/ui'
import { Markdown } from '../components/Markdown'
import { parseMarkdown, plainText } from '../markdown'
import { docPhases, mediaUrl, projectDocs } from '../docs'
import { downloadMarkdown } from '../download'
import { ToolValidationPackage } from '../components/ToolValidationPackage'
import type { GitStorage } from '../useGitStorage'
import { VersionHistory } from '../components/VersionHistory'

// Documentation: project files from this build and the separate private Tool Validation Package view.
const docKey = 'demand-planning-docs-tab-v1'
const files = projectDocs.map((doc) => doc.file)
const historyTab = 'version-history'
const initialDoc = () => { try { const saved = localStorage.getItem(docKey); return saved && (files.includes(saved) || saved === historyTab) ? saved : files[0] } catch { return files[0] } }

export function DocsPage({ git, onConfigure, at = '' }: { git: GitStorage; onConfigure: () => void; at?: string }) {
  const [showPackage, setShowPackage] = useState(false)
  return <Page className="docs-page" actions={<button type="button" className="ghost" onClick={() => setShowPackage(!showPackage)}>{showPackage ? 'Back to project documentation' : 'Tool Validation Package'}</button>}>
    {showPackage ? <ToolValidationPackage key={git.accessScope} git={git} onConfigure={onConfigure} /> : <ProjectDocumentation at={at} />}
  </Page>
}

function ProjectDocumentation({ at }: { at: string }) {
  const [file, setFileState] = useState(initialDoc)
  const history = file === historyTab
  const doc = projectDocs.find((entry) => entry.file === (history ? 'RELEASE-NOTES.md' : file)) ?? projectDocs[0]
  const blocks = useMemo(() => parseMarkdown(doc.source), [doc])
  const sections = history ? [] : blocks.filter((block) => block.kind === 'heading' && block.level === 2)
  const open = (next: string) => { setFileState(next); try { localStorage.setItem(docKey, next) } catch { /* convenience only */ } }
  // Scroll after the chosen document has rendered, so links into another document land on the section.
  const go = (next: string | null, target: string) => {
    if (next && next !== file) open(next)
    requestAnimationFrame(() => { const element = target ? document.getElementById(target) : null; if (element) element.scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0 }) })
  }
  // at (HLP-06): the section to show first — Ask the app's "Open in Documentation →" (a heading's anchor).
  useEffect(() => { if (at) requestAnimationFrame(() => document.getElementById(at)?.scrollIntoView({ block: 'start' })) }, [at])
  return <>
    {/* DOC-17: tabs grouped under the phases of the V-model in their order. */}
    <div className="overview-tabs docs-tabs" role="tablist" aria-label="Documents">{docPhases.map((phase, index) => {
      const entries = projectDocs.filter((entry) => entry.phase === phase).flatMap((entry) => entry.file === 'RELEASE-NOTES.md' ? [{ file: historyTab, label: 'Version history' }, entry] : [entry])
      if (!entries.length) return null
      const labelId = `docs-phase-${index}`
      return <div key={phase} className="docs-phase" role="presentation">
        <span id={labelId} className="eyebrow docs-phase-label" aria-hidden="true">{phase}</span>
        <div className="docs-phase-tabs" role="presentation">{entries.map((entry) => <button key={entry.file} type="button" role="tab" aria-selected={entry.file === file} aria-describedby={labelId} className={`backlog-tab ${entry.file === file ? 'backlog-tab-active' : ''}`} onClick={() => { open(entry.file); window.scrollTo({ top: 0 }) }}>{entry.label}</button>)}</div>
      </div>
    })}</div>
    <div className="docs-layout">
      {sections.length > 1 && <nav className="docs-toc" aria-label="Sections"><p className="eyebrow">ON THIS PAGE</p><ul>{sections.map((section) => section.kind === 'heading' && <li key={section.id}><a href={`#${section.id}`} onClick={(event) => { event.preventDefault(); go(null, section.id) }}>{plainText(section.text)}</a></li>)}</ul></nav>}
      {history ? <VersionHistory source={doc.source} /> : <Panel className="docs-panel" action={<div className="button-row"><span className="muted">docs/{doc.file} · this build</span><button type="button" className="ghost" onClick={() => downloadMarkdown(doc.source, doc.file)}>Download .md</button></div>}>
        <Markdown blocks={blocks} docs={files} onLink={go} media={mediaUrl} />
      </Panel>}
    </div>
  </>
}
