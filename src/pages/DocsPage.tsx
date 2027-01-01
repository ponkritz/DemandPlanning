import { useEffect, useMemo, useState } from 'react'
import { Page, Panel } from '../components/ui'
import { Markdown } from '../components/Markdown'
import { parseMarkdown, plainText } from '../markdown'
import { mediaUrl, projectDocs } from '../docs'
import { docEntries, docPhases, historyTab } from '../docs/list'
import { SectionIndex } from '../components/SectionIndex'
import { downloadMarkdown } from '../download'
import { VersionHistory } from '../components/VersionHistory'
import { pageMemory } from '../pageMemory'

// Documentation: the requirements, test plan and other project documents of this build, read in the app. The chosen
// document is remembered in this browser; links between documents and to sections stay in the page.
const docKey = 'demand-planning-docs-tab-v1'
const files = projectDocs.map((doc) => doc.file)
const docGroups = docPhases.map((phase) => ({ label: phase, items: docEntries.filter((entry) => entry.phase === phase).map((entry) => ({ key: entry.file, label: entry.label })) })).filter((group) => group.items.length)
const initialDoc = () => { try { const saved = pageMemory.getItem(docKey); return saved && (files.includes(saved) || saved === historyTab) ? saved : files[0] } catch { return files[0] } }

// at (HLP-06): the section to show first — Ask the app's "Open in Tool Documentation →" (a heading's anchor).
export function DocsPage({ at = '' }: { at?: string }) {
  const [file, setFileState] = useState(initialDoc)
  const history = file === historyTab
  const doc = projectDocs.find((entry) => entry.file === (history ? 'RELEASE-NOTES.md' : file)) ?? projectDocs[0]
  const blocks = useMemo(() => parseMarkdown(doc.source), [doc])
  const sections = history ? [] : blocks.filter((block) => block.kind === 'heading' && block.level === 2)
  const open = (next: string) => { setFileState(next); try { pageMemory.setItem(docKey, next) } catch { /* convenience only */ } }
  // Scroll after the chosen document has rendered, so links into another document land on the section.
  const go = (next: string | null, target: string) => {
    if (next && next !== file) open(next)
    requestAnimationFrame(() => { const element = target ? document.getElementById(target) : null; if (element) element.scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0 }) })
  }
  useEffect(() => { if (at) requestAnimationFrame(() => document.getElementById(at)?.scrollIntoView({ block: 'start' })) }, [at])
  return <Page className="docs-page">
    {/* DOC-17, UI-63: the documents in an index on the left, grouped under the phases of the V-model in their order. */}
    <SectionIndex id="docs" label="Documents" groups={docGroups} chosen={file} onChoose={(next) => { open(next); window.scrollTo({ top: 0 }) }}>
    <div className="docs-layout">
      {sections.length > 1 && <nav className="docs-toc" aria-label="Sections"><p className="eyebrow">ON THIS PAGE</p><ul>{sections.map((section) => section.kind === 'heading' && <li key={section.id}><a href={`#${section.id}`} onClick={(event) => { event.preventDefault(); go(null, section.id) }}>{plainText(section.text)}</a></li>)}</ul></nav>}
      {history ? <VersionHistory source={doc.source} /> : <Panel className="docs-panel" action={<div className="button-row"><span className="muted">docs/{doc.file} · this build</span><button type="button" className="ghost" onClick={() => downloadMarkdown(doc.source, doc.file)}>Download .md</button></div>}>
        <Markdown blocks={blocks} docs={files} onLink={go} media={mediaUrl} />
      </Panel>}
    </div>
    </SectionIndex>
  </Page>
}
