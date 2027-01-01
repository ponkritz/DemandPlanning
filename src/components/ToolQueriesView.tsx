import type { DataColumn } from './DataTable'
import { QueryView } from './QueryView'
import { Pill, TablePanel } from './ui'
import { monthName } from '../format'
import type { AzureWorkItem } from '../domain'
import type { QueryColumn, QueryOrder } from '../queryView'
import { documentToolOf, notInToolList, parentIdsToRead, parentToolOf, type ParentTitles, type ToolMonthReport } from '../toolQueries'
import { plural } from '../format'

// TVL-14, TVL-31: the two Azure DevOps tabs of Tool Validations — Tool List [TFS] (the Tools query's rows) and
// Validation Documents [TFS] (every document of the Signed documents query, with its tool's name; those whose Parent is
// no tool of the Tools query marked "Not in Tool List (Azure)", never counted). Each is one table with every column its
// query selects, in its SELECT order (none hidden until someone hides one with Column options). There is no Releases table:
// the month's Completed and Supported tools are the master list's Current Month Status (TVL-35).
export type QuerySource = { name: string; items: AzureWorkItem[]; columns?: QueryColumn[]; orderBy?: QueryOrder[]; unresolved?: string[] }

export function ToolListTable({ tools, single = false }: { tools: QuerySource; single?: boolean }) {
  return <TablePanel title="Tool List [TFS]" detail={tools.name} count={plural(tools.items.length, 'row')}
    info={single
      ? <p>The rows of the Tool Validations query, with all its columns.</p>
      : <p>The rows of the Tools query, one per tool. Only these tools are counted.</p>}>
    <QueryView name={tools.name} items={tools.items} columns={tools.columns} orderBy={tools.orderBy} unresolved={tools.unresolved} summary={false} queryOnly />
  </TablePanel>
}

// Validation Documents [TFS] starts with Tool (the Parent's name), Parent ID and Tool List (Azure).
export function ValidationDocumentsTable({ report, documents, parentTitles }: { report: ToolMonthReport; documents: QuerySource; parentTitles?: ParentTitles }) {
  const toolOf = (item: AzureWorkItem) => documentToolOf(report, item.id, parentTitles)
  const lead: DataColumn<AzureWorkItem>[] = [
    { id: '@tvl-tool', label: 'Tool', value: (item) => toolOf(item).name, title: (item) => toolOf(item).note, render: (item) => { const tool = toolOf(item), listed = tool.parentId != null ? report.toolsById.get(tool.parentId) : undefined; return listed ? <a href={listed.url} target="_blank" rel="noreferrer">{tool.name}</a> : tool.name } },
    { id: '@tvl-parent', label: 'Parent ID', align: 'right', value: (item) => toolOf(item).parentId ?? '', render: (item) => toolOf(item).parentId ?? '—' },
    { id: '@tvl-listed', label: 'Tool List (Azure)', value: (item) => { const tool = toolOf(item); return tool.listed ? 'Listed' : tool.parentId == null ? 'No Parent' : notInToolList }, render: (item) => { const tool = toolOf(item); return tool.listed ? 'Listed' : <Pill tone="warning">{tool.parentId == null ? 'No Parent' : notInToolList}</Pill> } },
  ]
  const outside = report.unlinked.length
  const notRead = parentIdsToRead(report).flatMap((id) => { const tool = parentToolOf(report, id, parentTitles); return tool.name === `#${id}` ? [{ id, note: tool.note ?? '' }] : [] })
  const reasons = [...new Set(notRead.map((entry) => entry.note))]
  return <TablePanel title="Validation Documents [TFS]" detail={documents.name} count={`${plural(documents.items.length, 'document')}${outside ? ` · ${outside} not in Tool List (Azure) · not counted` : ''}`}
    info={<>
      <p>The documents of the Signed documents query, with their tool.</p>
      <p><strong>Tool</strong>: the name and version of the Parent in the Tools query. A Parent that is not there (e.g. a retired tool) shows its Azure DevOps title.</p>
      <p><strong>{notInToolList}</strong>: {plural(outside, 'document')} without a Parent in the Tools query ({report.unlinkedSigned.length} with a Quality signature in {monthName(report.month)}). Listed here, <strong>not counted</strong>.</p>
      {reasons.length > 0 && <p>{plural(notRead.length, 'Parent name')} not read — shown as #ID: {reasons.join(' ')}</p>}
    </>}>
    <QueryView name={documents.name} items={documents.items} columns={documents.columns} orderBy={documents.orderBy} unresolved={documents.unresolved} summary={false} queryOnly lead={lead} />
  </TablePanel>
}
