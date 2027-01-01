import { useState } from 'react'
import source from '../../docs/roles/ROLE-GUIDES.md?raw'
import { useAskedTab } from '../askedTab'
import { Markdown } from '../components/Markdown'
import { remember, ResultTabs } from '../components/ResultTabs'
import { Page, Panel } from '../components/ui'
import { downloadMarkdown } from '../download'
import { parseMarkdown } from '../markdown'
import { roleGuideSection, roleGuideTabs } from '../roleGuides'

const id = 'role-guides'
// DOC-35: what each role does in the app, when and where. Opens on the person's own role.
export function RoleGuidesPage({ roles }: { roles: readonly string[] }) {
  const asked = useAskedTab('roles')
  useState(() => { if (asked) remember(id, asked) })
  const own = roleGuideTabs.find((tab) => roles.includes(tab.label))?.key ?? roleGuideTabs[0].key
  const [first, ...others] = roleGuideTabs.map((tab) => ({ ...tab, node: <Panel className="docs-panel" action={<button type="button" className="ghost" onClick={() => downloadMarkdown(source, 'ROLE-GUIDES.md')}>Download .md</button>}>
    <Markdown blocks={parseMarkdown(roleGuideSection(source, tab.label))} docs={[]} onLink={() => undefined} />
  </Panel> }))
  return <Page className="docs-page" intro="What each role does in the app, when, and where.">
    <ResultTabs id={id} mainKey={first.key} mainLabel={first.label} main={first.node} extra={others} open={(chosen, keys) => keys.includes(chosen) ? chosen : own} />
  </Page>
}
