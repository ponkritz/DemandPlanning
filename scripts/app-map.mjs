// The map of the app (DOC-33): draws docs/diagrams/app-map.svg, the flow from view to view, from the numbered table of
// docs/APP-MAP.md §1, so that the chart and the table cannot say different things.
//   node scripts/app-map.mjs          write the chart
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
export const mapFile = new URL('docs/APP-MAP.md', root), chartFile = new URL('docs/diagrams/app-map.svg', root)
export const readText = (url) => readFileSync(url, 'utf8').replace(/\r\n/g, '\n')

// The parts: each ### heading of section 2 with the rows of its table.
export function branchesOf(text) {
  const section = text.split(/^## /m).find((part) => part.startsWith('2.')) ?? ''
  return section.split(/^### /m).slice(1).map((part) => ({
    name: part.slice(0, part.indexOf('\n')).trim(),
    rows: [...part.matchAll(/^\| (?!Part \||-)(.+) \|$/gm)].filter((match) => !match[0].startsWith('|---')).map((match) => {
      const [name, link, setup, code, areas] = match[1].split(' | ')
      return { name, link, setup, code: [...code.matchAll(/`([^`]+)`/g)].map((entry) => entry[1]), areas: areas.split(', ') }
    }),
  }))
}

// The arrows: the numbered table of section 1.
export function flowsOf(text) {
  const section = text.split(/^## /m).find((part) => part.startsWith('1.')) ?? ''
  return [...section.matchAll(/^\| (\d+) \| (.+) \|$/gm)].map((match) => {
    const [from, to, what, code] = match[2].split(' | ')
    return { no: Number(match[1]), from, to, what, code: code.replace(/`/g, '') }
  })
}

// Where each view stands in the chart: a column per step, from the sources to Home. A view in no column fails the test.
export const columns = [
  { title: 'DATA COMES FROM', colour: '#526070', views: ['Azure DevOps cloud', 'On-premises servers', 'Windchill', 'Files you upload'] },
  { title: 'SET UP, OWN TABLES', colour: '#8a6100', views: ['Feature setup', 'Streams', 'On-Demand', 'Capacity & time', 'People & access'] },
  { title: 'ENTER AND FETCH', colour: '#2563a8', views: ['Release details', 'Time Writing', 'My Tasks [Board]'] },
  { title: 'PLAN', colour: '#2f7d4f', views: ['Backlogs', 'Team Capacity'] },
  { title: 'CHECK AND REVIEW', colour: '#7e3fa3', views: ['Backlog Health', 'My PI Review', 'Risks, Improvements, AI Initiatives', 'Sprint check'] },
  { title: 'SEE THE WHOLE', colour: '#b4540a', views: ['Home', 'PI Review', 'Pulse Check', 'Dashboards', 'My dashboard'] },
]

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const boxWidth = 176, step = 296, left = 30, top = 84, port = 20, lane = 20, space = 22
const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length

export function drawMap(text) {
  const flows = flowsOf(text), at = new Map(columns.flatMap((column, index) => column.views.map((view) => [view, index])))
  // The boxes, and a lane through each column that an arrow passes without stopping.
  const stacks = columns.map((column) => column.views.map((view) => ({ view, in: [], out: [], y: 0 })))
  const boxes = new Map(stacks.flat().map((box) => [box.view, box]))
  const paths = flows.map((flow) => {
    const first = at.get(flow.from), last = at.get(flow.to)
    const lanes = Array.from({ length: Math.max(0, last - first - 1) }, (_, index) => ({ lane: true, in: [], out: [], y: 0, column: first + 1 + index }))
    for (const entry of lanes) stacks[entry.column].push(entry)
    const nodes = [boxes.get(flow.from), ...lanes, boxes.get(flow.to)]
    const links = nodes.slice(1).map((to, index) => ({ from: nodes[index], to, flow, first: index === 0 }))
    for (const link of links) { link.from.out.push(link); link.to.in.push(link) }
    return { flow, links, colour: columns[first].colour }
  })
  const sizeOf = (node) => node.lane ? lane : Math.max(46, node.view.split(', ').length * 17 + 24, Math.max(node.in.length, node.out.length) * port + 10)
  const place = (stack) => { let y = 0; for (const node of stack) { node.y = y + sizeOf(node) / 2; y += sizeOf(node) + space } }
  stacks.forEach(place)
  // Sorted by where the arrows come from and go to, kept when fewer arrows cross.
  const near = (node, side) => { const list = side === 'in' ? node.in.map((link) => link.from.y) : node.out.map((link) => link.to.y); return list.length ? mean(list) : node.y }
  const crossings = () => stacks.reduce((sum, stack) => { const links = stack.flatMap((node) => node.out); return sum + links.reduce((count, a, index) => count + links.slice(index + 1).filter((b) => (a.from.y - b.from.y) * (a.to.y - b.to.y) < 0).length, 0) }, 0)
  let best = { count: Infinity }
  const keep = () => { const count = crossings(); if (count < best.count) best = { count, order: stacks.map((stack) => [...stack]) } }
  keep()
  for (let round = 0; round < 40; round++) {
    const down = round % 2 === 0, order = down ? stacks : [...stacks].reverse()
    for (const stack of order) { const want = new Map(stack.map((node) => [node, near(node, down ? 'in' : 'out')])); stack.sort((a, b) => want.get(a) - want.get(b)); place(stack) }
    keep()
  }
  // Two neighbours change places as long as that saves a crossing.
  stacks.forEach((stack, index) => { stack.splice(0, stack.length, ...best.order[index]); place(stack) })
  for (let better = true; better;) {
    better = false
    for (const stack of stacks) for (let index = 0; index + 1 < stack.length; index++) {
      const before = crossings(); [stack[index], stack[index + 1]] = [stack[index + 1], stack[index]]; place(stack)
      if (crossings() < before) better = true
      else { [stack[index], stack[index + 1]] = [stack[index + 1], stack[index]]; place(stack) }
    }
  }
  // Each box moves towards its arrows; the order and the space between the boxes stay.
  for (let round = 0; round < 60; round++) for (const stack of stacks) {
    for (const node of stack) node.want = mean([...node.in.map((link) => link.from.y), ...node.out.map((link) => link.to.y), node.y])
    const gap = (a, b) => (sizeOf(a) + sizeOf(b)) / 2 + space
    stack.forEach((node, index) => { node.low = index ? Math.max(node.want, stack[index - 1].low + gap(stack[index - 1], node)) : node.want })
    for (let index = stack.length - 1; index >= 0; index--) { const node = stack[index]; node.high = index + 1 < stack.length ? Math.min(node.want, stack[index + 1].high - gap(node, stack[index + 1])) : node.want }
    for (const node of stack) node.y = (node.low + node.high) / 2
  }
  const all = stacks.flat(), lift = top - Math.min(...all.map((node) => node.y - sizeOf(node) / 2))
  for (const node of all) node.y = Math.round(node.y + lift)
  const height = Math.max(...all.map((node) => node.y + sizeOf(node) / 2)) + 30, width = left * 2 + step * (columns.length - 1) + boxWidth
  // Each arrow has its own place on the side of a box, in the order of the other ends.
  for (const node of all) for (const [side, other] of [['in', 'from'], ['out', 'to']]) {
    const list = [...node[side]].sort((a, b) => a[other].y - b[other].y || a.flow.no - b.flow.no)
    list.forEach((link, index) => { link[`${side}Y`] = node.lane ? node.y : node.y + (index - (list.length - 1) / 2) * port })
  }
  const x = (index) => left + index * step
  const out = [], marks = []
  for (const { flow, links, colour } of paths) {
    let index = at.get(flow.from), line = ''
    links.forEach((link, place) => {
      const from = x(index) + boxWidth, to = x(index + 1) - (link.to.lane ? 0 : 9), middle = (from + to) / 2
      line += `${place ? 'L' : 'M'}${from} ${link.outY}C${middle} ${link.outY} ${middle} ${link.inY} ${to} ${link.inY}`
      index++
    })
    out.push(`<path class="flow" d="${line}" fill="none" stroke="${colour}" stroke-width="1.8" marker-end="url(#end${at.get(flow.from)})"/>`)
    // The number stands where the arrow arrives, so that it is read next to the view it feeds.
    const last = links.at(-1), markX = x(at.get(flow.to)) - 24
    marks.push(`<circle cx="${markX}" cy="${last.inY}" r="9" fill="#fff" stroke="${colour}" stroke-width="1.4"/><text x="${markX}" y="${last.inY + 4}" font-size="11" font-weight="700" fill="${colour}" text-anchor="middle">${flow.no}</text>`)
  }
  const box = (view, index) => {
    const node = boxes.get(view), size = sizeOf(node), lines = view.split(', ').map((part, place, list) => place < list.length - 1 ? `${part},` : part)
    return `<rect x="${x(index)}" y="${node.y - size / 2}" width="${boxWidth}" height="${size}" rx="10" fill="${columns[index].colour}"/>`
      + lines.map((entry, place) => `<text ${place ? '' : 'class="view" '}x="${x(index) + boxWidth / 2}" y="${node.y + 5 + (place - (lines.length - 1) / 2) * 17}" font-size="14" font-weight="700" fill="#fff" text-anchor="middle">${escape(entry)}</text>`).join('')
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Inter,Segoe UI,Arial,sans-serif">
<title>From view to view: which page feeds which</title>
<defs>${columns.map((column, index) => `<marker id="end${index}" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" fill="${column.colour}"/></marker>`).join('')}</defs>
<rect width="${width}" height="${height}" fill="#f6f8fa"/>
${columns.map((column, index) => `<text x="${x(index) + boxWidth / 2}" y="40" font-size="13" font-weight="700" letter-spacing="1.2" fill="#526070" text-anchor="middle">${column.title}</text>`).join('\n')}
${out.join('\n')}
${columns.flatMap((column, index) => column.views.map((view) => box(view, index))).join('\n')}
${marks.join('\n')}
</svg>
`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(chartFile, drawMap(readText(mapFile)))
  console.log('Wrote docs/diagrams/app-map.svg.')
}
