import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { loadSample, navigate, openPage, startApp } from './helpers.mjs'

// UI-49 (TC-UI-44): the one filter row on Team Capacity's Team workload with the synthetic sample, in a 1300 px window.
// Every step waits for what it needs (the More filters button, the fold), never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

test('TC-UI-44: Team Capacity\'s filters on one line — More filters shows the rest, Reset filters stays, Filters folds the row with the count in use and stays folded after a reload', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, width: 1300, allFilters: false })
  await loadSample(page)
  await navigate(page, 'Team Capacity')
  const bar = page.locator('.filter-bar').first()
  const more = bar.getByRole('button', { name: /^▾ More filters \(\d+\)$/ })
  await more.waitFor()
  const reset = bar.getByRole('button', { name: 'Reset filters' })
  const fold = bar.locator('.filter-bar-fold')
  const top = async (locator) => (await locator.boundingBox()).y
  const line = async (locator) => Math.round((await locator.boundingBox()).y + (await locator.boundingBox()).height)
  assert.equal(await line(reset), await line(fold), 'Reset filters is on the first line')
  assert.equal(await line(more), await line(fold), 'More filters is on the first line')
  const hidden = Number((await more.innerText()).match(/\((\d+)\)/)[1])
  assert.ok(hidden > 0)
  assert.equal(await bar.locator('[data-filter-hidden]').count(), hidden, 'n = the filters hidden')
  // More filters: every filter in view; Fewer filters: one line again.
  await more.click()
  const fewer = bar.getByRole('button', { name: 'Fewer filters' })
  await fewer.waitFor()
  assert.equal(await bar.locator('[data-filter-hidden]').count(), 0)
  await fewer.click()
  await more.waitFor()
  // A value chosen in the first filter that has one: the folded row says 1 in use.
  const filters = bar.locator('.multi-select:not([data-filter-hidden])')
  for (let index = 0; index < await filters.count(); index++) {
    await filters.nth(index).locator('.multi-button').click()
    const option = page.locator('.multi-list .multi-option input:not([disabled])').first()
    if (await option.count()) { await option.check(); await page.keyboard.press('Escape'); break }
    await page.keyboard.press('Escape')
  }
  await bar.locator('[data-filter-active="true"]').first().waitFor()
  await fold.click()
  await bar.getByRole('button', { name: '▸ Filters · 1 in use' }).waitFor()
  assert.equal(await reset.isVisible(), false, 'folded: only the button')
  assert.ok(await top(bar) >= 0)
  // Remembered on this computer.
  await page.reload()
  await navigate(page, 'Team Capacity')
  const again = page.locator('.filter-bar').first()
  await again.locator('.filter-bar-fold', { hasText: '▸ Filters' }).waitFor()
  await again.locator('.filter-bar-fold').click()
  await again.getByRole('button', { name: 'Reset filters' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})
