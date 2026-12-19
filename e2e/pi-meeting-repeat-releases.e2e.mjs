import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { buildMeetingHtml, meetingSlides } from '../src/piMeeting.ts'
import { piMonths, piReleases } from '../src/piMeetingData.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'

// TC-PIR-340 and TC-PIR-343 (PIR-242…PIR-248, UAT): the Releases in the PI slide of a 4-month PI with the Product Owner
// column, and Topics for discussion one page per person, in the downloaded file in a browser — inside the 16:9 slide,
// nothing outside it, every value as text. Synthetic data only; every step waits for what it needs, never for a time.
let browser
before(async () => { browser = await chromium.launch() })
after(async () => { await browser.close() })

async function openFile(html) {
  const dir = mkdtempSync(join(tmpdir(), 'dph-pir-rr-'))
  const path = join(dir, 'PI-Review-Meeting-PI-26.4.html')
  writeFileSync(path, html)
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  const requests = [], problems = []
  await context.route(/^(?!file:)/, (route) => { requests.push(route.request().url()); return route.abort() })
  const file = await context.newPage()
  const slowdown = Number(process.env.E2E_CPU_SLOWDOWN ?? 1)
  if (slowdown > 1) await (await context.newCDPSession(file)).send('Emulation.setCPUThrottlingRate', { rate: slowdown })
  file.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text()) })
  file.on('pageerror', (error) => problems.push(error.message))
  await file.goto(pathToFileURL(path).href)
  await file.locator('html.js').waitFor({ state: 'attached' })
  return { file, requests, problems, close: async () => { await context.close(); rmSync(dir, { recursive: true, force: true }) } }
}
// Step to slide `at` (0-based) and wait for its counter.
async function goTo(file, at, total) {
  await file.keyboard.press('Home')
  await file.locator('#counter', { hasText: `1 / ${total}` }).waitFor()
  for (let step = 0; step < at; step += 1) await file.keyboard.press('ArrowRight')
  await file.locator('#counter', { hasText: `${at + 1} / ${total}` }).waitFor()
}
// What reaches outside the current slide, and whether its body scrolls.
const outside = (file) => file.locator('.slide.current').evaluate((slide) => {
  const box = slide.getBoundingClientRect(), body = slide.querySelector('.body'), out = []
  for (const element of slide.querySelectorAll('*')) { const rect = element.getBoundingClientRect(); if ((rect.width || rect.height) && (rect.left < box.left - 1 || rect.top < box.top - 1 || rect.right > box.right + 1 || rect.bottom > box.bottom + 1)) out.push(element.tagName) }
  return { out, scroll: body.scrollHeight - body.clientHeight, ratio: box.width / box.height }
})

const words = 'calibrate the rig before the audit window and book the vendor slot early so that the fixture library stays in step with the supplier pack'.split(' ')
const sentence = (count, seed) => Array.from({ length: count }, (_, at) => words[(at * 7 + seed) % words.length]).join(' ')

test('TC-PIR-340: the Releases in the PI slide of a 4-month PI with the Product Owner column — tiles, the chart above the table, every column, the total row and the note inside 16:9; an old snapshot shows "—" with the reason', async () => {
  const span = { start: '2026-09-07', end: '2026-12-27', sprints: [] }, months = piMonths(span)
  assert.equal(months.length, 4)
  const hostile = '<img src=x onerror=alert(1)>'
  const streams = ['DP', 'CP', 'IOCC', 'Content', 'Tool Validations', 'S&S IT', 'ECP', 'Platform']
  const inputs = streams.map((stream, at) => stream === 'Platform' ? { stream, why: `No Release Details data: ${sentence(24, at)}.`, releases: [] } : {
    stream, releases: Array.from({ length: 3 + at * 4 }, (_, index) => ({ key: `${stream}-${index}`, release: index % 3 ? `${index}.${at}.1` : '', type: index % 2 ? hostile : 'Service', month: months[index % 4] })),
    supported: Array.from({ length: 10 + at * 11 }, (_, index) => ({ key: `s-${index}`, name: 'Release', release: '1.0', month: months[index % 4] })),
    ...(stream === 'IOCC' ? { byType: true } : stream === 'Tool Validations' ? { classWhy: 'Periodic Review / New Validation: where these values are kept is not known yet.' } : stream === 'S&S IT' || stream === 'ECP' ? { noClasses: true, sameSupported: true } : { classify: (release) => release ? ['Major release of the platform', 'Minor', 'MLD service pack'][release.length % 3] : '' }),
    ...(stream === 'Content' ? { noSupported: 'One count of releases, no Supported (CMR-07).' } : {}),
    ...(stream === 'CP' ? { entered: { [months[3]]: { completed: 120, supported: 340 } } } : {}),
  })
  const releases = piReleases(inputs, span, months, '')
  const exec = { span, spanWhy: '', previousWhy: '', streaks: [], streakWhy: '', trendsBy: '', trends: [], releases, releasesWhy: '', hours: { months, total: 0, byEpic: [], byMonth: [], why: 'none' }, utilization: { months, actual: 0, capacity: 0, percent: null, byMonth: [], people: 0, why: 'none' }, long: { rows: [], byStream: [], piDays: null, why: '' } }
  const owners = Object.fromEntries(streams.map((stream, at) => [stream, at % 2 ? 'Rita Gomez, Ken Ito' : 'Ana Silva']))
  const meeting = { pi: 'PI 26.4', builtAt: '13 Dec 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features: [], exec, streamOwners: owners, only: ['title', 'releases'], settings: { ...defaultMeetingSettings(), hiddenSlides: [] } } // PIR-281: Releases in the PI is hidden by default — shown here
  const slides = meetingSlides(meeting).filter((slide) => slide.kind === 'releases')
  const { file, requests, problems, close } = await openFile(await buildMeetingHtml(meeting))
  const total = await file.locator('.slide').count()
  const first = total - slides.length
  for (let at = first; at < total; at += 1) {
    await goTo(file, at, total)
    const found = await outside(file)
    assert.deepEqual(found.out, [], `slide ${at + 1}: nothing outside the slide`)
    assert.equal(found.scroll, 0, `slide ${at + 1}: the body does not scroll`)
    assert.ok(Math.abs(found.ratio / (16 / 9) - 1) <= 0.005)
  }
  await goTo(file, first, total)
  const slide = file.locator('.slide.current')
  assert.match(await slide.locator('.tiles').innerText(), /Completed in the PI[\s\S]*Supported in the PI[\s\S]*Streams/)
  // PIR-245 layout exception (PIR-109): the chart full width above the table — the table cannot fit at half width.
  const [chart, sheet] = await Promise.all([slide.locator('figure.chart').boundingBox(), slide.locator('table[aria-label="Releases per stream"]').boundingBox()])
  assert.ok(chart.y + chart.height <= sheet.y + 1, 'the chart above the table')
  assert.ok(Math.abs(sheet.width - chart.width) <= 2, 'the table as wide as the chart')
  const headers = await slide.locator('table[aria-label="Releases per stream"] thead th').allInnerTexts()
  assert.deepEqual(headers.map((label) => label.trim()), ['Stream', 'Product Owner', 'Completed', 'Supported', 'Sep 2026', 'Oct 2026', 'Nov 2026', 'Dec 2026', 'Breakdown'])
  // Every header and every month cell readable in one line at 1366 px: no cell cut.
  const cut = await slide.locator('table[aria-label="Releases per stream"] th span.c, table[aria-label="Releases per stream"] td.num div.c').evaluateAll((cells) => cells.filter((cell) => cell.scrollWidth > cell.clientWidth + 1 || cell.scrollHeight > cell.clientHeight + 1).map((cell) => cell.textContent))
  assert.deepEqual(cut, [])
  assert.equal(await slide.locator('img').count(), 0, 'a hostile Type of Release stays text')
  // The note on the last part; the total row with the last part that holds the table (STR-19: the longer name
  // "IEN (Capabilities)" can move the note onto a part of its own).
  await goTo(file, total - 1, total)
  assert.match(await file.locator('.slide.current').innerText(), /a month whose 15th day is inside the PI’s dates[\s\S]*\(entered\): the counts an Admin entered/)
  let footAt = total - 1
  while (footAt > first && !(await file.locator('.slide.current tfoot').count())) { footAt -= 1; await goTo(file, footAt, total) }
  assert.match(await file.locator('.slide.current tfoot').innerText(), /^All streams/)
  assert.deepEqual(requests, [])
  assert.deepEqual(problems, [])
  await close()
  // A meeting built before 13 Dec 2026: Completed from its number, "—" for Supported and the months, the reason said.
  const old = { ...meeting, exec: { ...exec, releases: [{ stream: 'DP', releases: 4, classes: [['Major', 4]], unclassified: 0, why: '', classWhy: '' }] } }
  const opened = await openFile(await buildMeetingHtml(old))
  const count = await opened.file.locator('.slide').count()
  await goTo(opened.file, count - 1, count)
  assert.deepEqual((await opened.file.locator('.slide.current tbody tr td').allInnerTexts()).map((cell) => cell.trim()), ['Digital Platform', 'Ana Silva', '4', '—', '—', '—', '—', '—', 'Major 4'])
  assert.match(await opened.file.locator('.slide.current').innerText(), /Built before 13 Dec 2026: rebuild the meeting for Supported and the months\./)
  assert.deepEqual(opened.problems, [])
  await opened.close()
})

test('TC-PIR-343: Topics for discussion — one page per person in name order, the points grouped with the Features’ titles, Additional Remarks, a long table running on "(n of N)" with nothing cut, inside 16:9', async () => {
  const review = (learnings, struggles, remarks, show = 'both') => ({ author: 'Ken Ito', date: '01 Nov 2026', from: 'Headings', learnings, struggles, remarks, show, mode: 'Discuss during Meeting', reviewMode: 'Discuss during Meeting', move: 'No', moveValue: 'No', movePi: '', fields: [], text: '' })
  const long = Array.from({ length: 36 }, (_, at) => `Point ${at + 1}: ${sentence(14 + at % 9, at)}`).join('\n')
  const feature = (id, assignedTo, value) => ({ id, title: `Feature ${id} <b>bold</b>`, epic: 'Tools', epicId: 100, assignedTo, state: 'Active', status: 'reviewed', review: value })
  const features = [
    feature(701, 'Rita Gomez', review(long, 'Vendor late', 'Order spares')),
    feature(702, 'Ken Ito', review('Book the rig early', 'Vendor late', '')),
    feature(703, 'Ken Ito', review('book the rig early.', 'Parts <script>x</script> late', 'Ask the lab')),
    feature(704, 'Ken Ito', review('Learnings only point', 'not shown', '', 'learnings')),
  ]
  const meeting = { pi: 'PI 26.4', builtAt: '13 Dec 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features, only: ['title', 'topics'], settings: defaultMeetingSettings() }
  const { file, requests, problems, close } = await openFile(await buildMeetingHtml(meeting))
  const total = await file.locator('.slide').count()
  const seen = []
  for (let at = 1; at < total; at += 1) {
    await goTo(file, at, total)
    const slide = file.locator('.slide.current')
    const found = await outside(file)
    assert.deepEqual(found.out, [], `slide ${at + 1}: nothing outside the slide`)
    assert.equal(found.scroll, 0)
    seen.push({ eyebrow: (await slide.locator('.eyebrow').innerText()).trim(), title: (await slide.locator('h1, h2').first().innerText()).trim(), rows: (await slide.locator('table.person-themes tbody tr').allInnerTexts()).map((row) => row.replace(/\s+/g, ' ').trim()) })
  }
  assert.deepEqual([...new Set(seen.map((entry) => entry.eyebrow))].map((value) => value.toUpperCase()), ['TOPICS FOR DISCUSSION · 1 OF 2', 'TOPICS FOR DISCUSSION · 2 OF 2'])
  const rita = seen.filter((entry) => entry.title.startsWith('Rita Gomez'))
  assert.equal(seen[0].title, 'Ken Ito', 'name order')
  assert.ok(rita.length >= 2)
  assert.deepEqual(rita.map((entry) => entry.title), rita.map((_, at) => `Rita Gomez (${at + 1} of ${rita.length})`))
  assert.equal(rita[1].rows[0], 'Learnings (continued)')
  // Every point once, nothing cut; Ken's same points joined with both Features' titles; the Learnings of #704 (its advice
  // shows the Learnings only) are there, no Additional Remarks (PIR-246, PIR-247 as changed by PIR-281).
  const all = seen.flatMap((entry) => entry.rows)
  for (let at = 1; at <= 36; at += 1) assert.equal(all.filter((row) => row.startsWith(`Point ${at}:`)).length, 1, `point ${at}`)
  assert.deepEqual(seen[0].rows, ['Learnings', 'Book the rig early #702 Feature 702 <b>bold</b>, #703 Feature 703 <b>bold</b>', 'Learnings only point #704 Feature 704 <b>bold</b>', 'Struggles', 'Vendor late #702 Feature 702 <b>bold</b>', 'Parts <script>x</script> late #703 Feature 703 <b>bold</b>'])
  assert.equal(await file.locator('.slide b, .slide script:not([src])').count(), 0, 'the titles and points stay text')
  assert.ok(!all.some((row) => /Additional Remarks|Ask the lab|Raised by/.test(row)))
  assert.deepEqual(requests, [])
  assert.deepEqual(problems, [])
  await close()
})
