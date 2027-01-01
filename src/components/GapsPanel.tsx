import { useState, type ReactNode } from 'react'
import { Info, Panel, Pill } from './ui'
import { monthName } from '../format'
import type { timeWritingGaps } from '../azureInsights'

// A long list shows its first 60 items, says so and opens the rest.
const firstItems = 60
function GapList({ items }: { items: ReactNode[] }) {
  const [all, setAll] = useState(false)
  return <><ul>{all ? items : items.slice(0, firstItems)}</ul>
    {!all && items.length > firstItems && <p className="muted">Showing the first {firstItems} of {items.length}. <button type="button" className="text-button" onClick={() => setAll(true)}>Show all</button></p>}</>
}

// Lists what the page did not pick up for the month and why, so naming or hierarchy problems are visible.
export function GapsPanel({ gaps, month }: { gaps: ReturnType<typeof timeWritingGaps>; month: string }) {
  const label = monthName(month)
  const total = gaps.storiesWithoutTask.length + gaps.tasksWithoutMonth.length + gaps.tasksWithoutFeature.length
  const link = (item: { id: number; title: string; url: string }) => <a href={item.url} target="_blank" rel="noreferrer">#{item.id} {item.title}</a>
  return <Panel className="admin-section gaps-panel" eyebrow="CHECK" title={total ? `Not picked up for ${label} (${total})` : `Everything picked up for ${label}`}
    info={<>A Task counts for the month when its title starts or ends with it, e.g. “{label} | …” or “… - {label.slice(0, 3)} {month.slice(0, 4)}”. Only saved items are checked: refresh from Azure and save after adding items.</>}>
    {gaps.storiesWithoutTask.length > 0 && <details open><summary><Pill tone="warning">{gaps.storiesWithoutTask.length}</Pill> Time Writing stories with no {label} Task <Info>Open stories with earlier month Tasks (or “Time Writing” in the title) but none for {label}. Add the month Task, or close the story.</Info></summary><GapList items={gaps.storiesWithoutTask.map((story) => <li key={story.key}>{link(story)}{story.assignedTo && <small> · {story.assignedTo}</small>}</li>)} /></details>}
    {gaps.tasksWithoutMonth.length > 0 && <details open><summary><Pill tone="warning">{gaps.tasksWithoutMonth.length}</Pill> Tasks under a Time Writing story without a month in the title <Info>Not counted for any month. Start or end the title with the month and year, e.g. “{label} | …” or “… | {label}”.</Info></summary><GapList items={gaps.tasksWithoutMonth.map((task) => <li key={task.key}>{link(task)}</li>)} /></details>}
    {gaps.tasksWithoutFeature.length > 0 && <details open><summary><Pill tone="warning">{gaps.tasksWithoutFeature.length}</Pill> {label} Tasks with no Feature above them <Info>Counted, but not attributed to a stream. Link them under a story or Feature of the right Epic.</Info></summary><GapList items={gaps.tasksWithoutFeature.map(({ task, parent }) => <li key={task.key}>{link(task)}<small> · parent: {parent ? `#${parent.id} ${parent.title} (${parent.workItemType})` : task.parentId ? `#${task.parentId} (not in the saved data)` : 'none'}</small></li>)} /></details>}
  </Panel>
}
