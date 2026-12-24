import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { openPage, startApp } from './helpers.mjs'

// HLP-01…HLP-10 (TC-HLP-07, TC-HLP-08, UAT): Ask the app in the top bar opens a drawer that answers from the documents
// of this build, in the browser — a User guide passage as plain text with where it comes from, "Go to … →" to the page it
// names and "Open in Documentation →" at its section; a question the documents do not answer says so. No request
// leaves the page for an answer. Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

async function askPanel(page) {
  await page.locator('header.topbar').getByRole('button', { name: 'Ask the app' }).click()
  const drawer = page.getByRole('dialog', { name: 'Ask the app' })
  await drawer.waitFor()
  return drawer
}
async function ask(drawer, question) {
  const before = await drawer.locator('.ask-turn').count()
  const input = drawer.getByRole('textbox', { name: 'Your question' })
  await input.fill(question)
  await input.press('Enter')
  await drawer.locator('.ask-turn').nth(before).waitFor()
  return drawer.locator('.ask-turn').first()
}

test('TC-HLP-07: "how do I add a broadcast" answers with a User guide passage as text, and Go to … → opens Settings → Pages & reports → Broadcasts; nonsense says nothing matches', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  const outside = []
  page.on('request', (request) => { if (!request.url().startsWith(app.url)) outside.push(request.url()) })
  const drawer = await askPanel(page)
  // HLP-01: the question field has the focus; nothing asked yet shows how to ask.
  assert.equal(await drawer.getByRole('textbox', { name: 'Your question' }).evaluate((element) => element === document.activeElement), true)
  await drawer.getByRole('button', { name: 'What can I do here?' }).waitFor()

  const turn = await ask(drawer, 'how do I add a broadcast')
  assert.match(await turn.locator('.ask-question').innerText(), /You asked:\s+how do I add a broadcast/)
  const first = turn.locator('.ask-passage').first()
  assert.match(await first.locator('.ask-source').innerText(), /^User guide › Admin › Broadcasts/, 'HLP-04: the User guide\'s how-to first, not its release history')
  const passage = await first.locator('.ask-text').innerText()
  assert.match(passage, /Add broadcast/)
  assert.doesNotMatch(passage, /\*\*|\[BRD-\d+\]\(|<\/?[a-z]+>/, 'HLP-06: plain text, no Markdown or HTML')
  assert.equal(await first.locator('.ask-text *').count(), 0, 'the passage is one text node, nothing rendered from the document')
  // HLP-06: one passage, short (its lead line and steps); Show all gives the whole passage; the others behind More answers.
  assert.equal(await turn.locator('.ask-passage').count(), 1, 'one answer shown')
  assert.ok(passage.length <= 700, `short: ${passage.length} characters`)
  await first.getByRole('button', { name: 'Show all' }).click()
  await first.getByRole('button', { name: 'Show less' }).waitFor()
  assert.ok((await first.locator('.ask-text').innerText()).length > passage.length, 'Show all: the whole passage')
  await turn.getByRole('button', { name: 'More answers (2)' }).click()
  await turn.locator('.ask-passage').nth(2).waitFor()
  assert.equal(await turn.locator('.ask-passage').count(), 3, 'at most three passages')
  assert.equal(await first.getByRole('button', { name: 'Open in Documentation →' }).count(), 1)

  // HLP-05: Go to … → closes the drawer and opens the Settings page and its section the passage names.
  await first.getByRole('button', { name: 'List broadcasts' }).click()
  await drawer.waitFor({ state: 'detached' })
  await page.locator('header.topbar h1', { hasText: 'Pages & reports' }).waitFor()
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Broadcasts', exact: true, selected: true }).waitFor()

  // HLP-08: a question the documents do not answer.
  const again = await askPanel(page)
  const none = await ask(again, 'xyzzy plugh frobnicate')
  await none.getByText('Nothing in the documents of this build matches your question.').waitFor()
  assert.equal(await none.locator('.ask-passage').count(), 0)
  await none.getByRole('button', { name: 'Open the User guide →' }).waitFor()
  await page.keyboard.press('Escape')
  await again.waitFor({ state: 'detached' })
  assert.deepEqual(outside, [], 'HLP-09: no request leaves the app for an answer')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-HLP-08: "What can the app do?" lists the README areas; Open in Documentation → opens the User guide at the passage\'s section', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  const drawer = await askPanel(page)
  const capabilities = await ask(drawer, 'What can the app do?')
  const features = capabilities.locator('.ask-features li')
  await features.first().waitFor()
  assert.ok(await features.count() >= 10, 'the README areas')
  assert.equal(await features.filter({ hasText: /^Broadcasts$/ }).count(), 1)
  assert.match(await capabilities.locator('.ask-source').first().innerText(), /^User guide › .*What the app is for$/)

  const where = await ask(drawer, 'where do I find Backlog Health')
  const first = where.locator('.ask-passage').first()
  assert.match(await first.locator('.ask-source').innerText(), /^User guide › Reports › Backlog Health$/)
  // HLP-10: the section's screenshot, a file of this build, with the document's alt text; a click opens it full size.
  const picture = first.getByRole('img', { name: 'Backlog Health' })
  await picture.waitFor()
  await page.waitForFunction((element) => element.complete && element.naturalWidth > 0, await picture.elementHandle())
  const src = await picture.evaluate((element) => element.currentSrc || element.src)
  assert.ok(src.startsWith('data:') || new URL(src).origin === new URL(app.url).origin, `served by the app itself: ${src.slice(0, 60)}`)
  assert.equal(await first.locator('a.ask-image').getAttribute('target'), '_blank')
  await first.getByRole('button', { name: 'Open in Documentation →' }).click()
  await drawer.waitFor({ state: 'detached' })
  await page.locator('.section-index-item[aria-current]', { hasText: 'User guide' }).waitFor()
  // HLP-06: the section is scrolled into view (its heading in the window).
  await page.waitForFunction(() => { const heading = document.getElementById('backlog-health'); if (!heading) return false; const box = heading.getBoundingClientRect(); return box.top >= 0 && box.top < window.innerHeight })
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-HLP-12: page help and follow-ups work offline', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  try {
    const drawer = await askPanel(page)
    await context.setOffline(true)
    const requests = []
    page.on('request', request => requests.push(request.url()))
    await drawer.getByRole('button', { name: 'What can I do here?' }).click()
    await drawer.getByText(/^Current page · /).waitFor()
    await ask(drawer, 'capcity')
    await drawer.getByRole('button', { name: 'capacity', exact: true }).click()
    await drawer.getByRole('button', { name: 'My capacity', exact: true }).click()
    await drawer.getByRole('button', { name: /Go to My dashboard/ }).waitFor()
    const turn = await ask(drawer, 'timesheet')
    await turn.getByRole('button', { name: /Go to Time Writing/ }).waitFor()
    assert.deepEqual(requests, [])
    assert.deepEqual(errors, [])
  } finally { await context.close() }
})

test('TC-HLP-15: page capabilities open a setting and a broadcast draft without writable storage', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  try {
    const capacity = await ask(await askPanel(page), 'Edit funded hours per day')
    await capacity.getByRole('button', { name: 'Edit Funded hours per day', exact: true }).click()
    const editor = page.getByRole('dialog', { name: 'Funded hours per day' })
    await editor.waitFor()
    await editor.getByRole('button', { name: 'Cancel' }).click()
    await editor.waitFor({ state: 'detached' })
    const lists = await ask(await askPanel(page), 'Add a new team list')
    await lists.getByRole('button', { name: /New team list/ }).click()
    const list = page.getByRole('dialog', { name: 'New team list' })
    await list.getByRole('button', { name: 'Cancel' }).click()
    await list.waitFor({ state: 'detached' })
    const broadcast = await ask(await askPanel(page), 'Add broadcast')
    await broadcast.getByRole('button', { name: /Add broadcast/ }).click()
    const draft = page.getByRole('dialog', { name: 'Add a broadcast' })
    await draft.getByRole('textbox', { name: 'Message' }).fill('Local draft')
    assert.ok(await draft.getByRole('button', { name: 'Add broadcast', exact: true }).isDisabled())
    await draft.getByRole('button', { name: 'Cancel' }).click()
    assert.deepEqual(errors, [])
  } finally { await context.close() }
})

test('TC-HLP-16: App actions opens page commands through existing controls', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  try {
    const drawer = await askPanel(page)
    await drawer.getByRole('button', { name: 'App actions', exact: true }).click()
    const filter = drawer.getByRole('searchbox', { name: 'Filter actions' })
    await filter.fill('monthly pack')
    await drawer.getByRole('button', { name: 'Monthly pack', exact: true }).click()
    await drawer.waitFor({ state: 'detached' })
    await page.getByRole('tab', { name: /Monthly pack/, selected: true }).waitFor()
    const next = await askPanel(page)
    const profile = await ask(next, 'Customize menu')
    await profile.getByRole('button', { name: 'Customize menu', exact: true }).click()
    await next.waitFor({ state: 'detached' })
    await page.getByRole('dialog', { name: /Customize menu/i }).waitFor()
    assert.deepEqual(errors, [])
  } finally { await context.close() }
})

// HLP-17 (TC-HLP-17, UAT): a concept question gets the User guide's concept — its heading, sentence and bullets with a
// bold term each — with Go to … → links to the pages it names and Open in the User guide → at its section.
test('TC-HLP-17: "concept of time writing" answers with the Time Writing concept as a heading and bullets; Go to Time Writing → opens the page', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, scale: 2 })
  const outside = []
  page.on('request', (request) => { if (!request.url().startsWith(app.url)) outside.push(request.url()) })
  try {
    const drawer = await askPanel(page)
    const turn = await ask(drawer, 'concept of time writing')
    const card = turn.locator('.ask-concept')
    await card.getByRole('heading', { name: 'Time Writing concept', level: 3 }).waitFor()
    assert.match(await card.locator('.ask-source').innerText(), /^User guide › Concepts › Time Writing concept/)
    const bullets = card.locator('.ask-concept-list > li')
    const count = await bullets.count()
    assert.ok(count >= 3 && count <= 6, `3–6 bullets: ${count}`)
    assert.equal(await bullets.locator('strong').count(), count, 'every bullet starts with its bold term')
    assert.match(await bullets.first().innerText(), /^Feature: /)
    assert.match(await card.innerText(), /Original Estimate is your Plan and its Completed Work your Actual/)
    assert.doesNotMatch(await card.innerText(), /\*\*|\]\(|<\/?[a-z]+>/, 'formatted, no Markdown or HTML marks')
    await card.getByRole('button', { name: 'Open in the User guide →' }).waitFor()
    const shot = process.env.ASK_CONCEPT_SCREENSHOT
    if (shot) await drawer.screenshot({ path: shot })
    // The link opens the page the concept names.
    await card.getByRole('button', { name: 'Go to Time Writing →' }).click()
    await drawer.waitFor({ state: 'detached' })
    await page.locator('header.topbar h1', { hasText: 'Time Writing' }).waitFor()
    assert.deepEqual(outside, [], 'HLP-09: no request leaves the app for an answer')
    assert.deepEqual(errors, [])
  } finally { await context.close() }
})

// HLP-18…HLP-20 (TC-HLP-22, UAT): a comparison shows both sides at once, a misspelled question says how it was read, and a
// related concept is asked with one click.
test('TC-HLP-22: a comparison shows both concepts; a misspelled word is read as the right one; a related concept opens with one click', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  const outside = []
  page.on('request', (request) => { if (!request.url().startsWith(app.url)) outside.push(request.url()) })
  try {
    const drawer = await askPanel(page)
    const both = await ask(drawer, 'difference between Team overview and Team Capacity')
    assert.deepEqual(await both.getByRole('heading', { level: 3 }).allInnerTexts(), ['Team overview concept', 'Team Capacity concept'], 'HLP-19: both sides shown')
    assert.equal(await both.getByRole('button', { name: /More answers/ }).count(), 0)
    const typo = await ask(drawer, 'how do I add a brodcast')
    await typo.getByText('Read as: how do I add a broadcast').waitFor()
    assert.match(await typo.locator('.ask-source').first().innerText(), /^User guide › Admin › Broadcasts/)
    const first = await ask(drawer, 'what is Pulse Check')
    const next = first.getByRole('group', { name: 'Related concepts' }).getByRole('button').first()
    const area = await next.innerText()
    await next.click()
    await drawer.locator('.ask-turn').nth(3).waitFor()
    await drawer.locator('.ask-turn').first().getByRole('heading', { name: `${area} concept`, level: 3 }).waitFor()
    assert.deepEqual(outside, [], 'HLP-09: no request leaves the app for an answer')
    assert.deepEqual(errors, [])
  } finally { await context.close() }
})
