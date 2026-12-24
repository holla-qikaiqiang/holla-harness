import assert from 'node:assert/strict'
async function enter({ page, url, mode }) {
  assert.equal(mode, 'mock', 'Only simulated room events are available')
  const start = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(+start + 60_000))
  await page.goto(url)
  await page.clock.runFor(10_000)
  return page
}
const elapsed = (page) => page.locator('output').textContent()
const alert = (page) => page.locator('[role=alert]').isVisible()
export default {
  async WAIT(args) {
    const page = await enter(args)
    assert.equal(await elapsed(page), '00:00')
    assert.equal(await page.locator('#status').textContent(), '连续静默')
  },
  async LIMIT(args) {
    const page = await enter(args)
    await page.clock.runFor(299_000)
    assert.equal(await alert(page), false)
    await page.clock.runFor(1000)
    assert.equal(await alert(page), true)
    await page.clock.runFor(1000)
    assert.equal(await page.locator('#messages').textContent(), '提醒 · 1')
  },
  async INVALID(args) {
    const page = await enter(args)
    await page.clock.runFor(45_000)
    await page.selectOption('#kai', 'invalid')
    await page.clock.runFor(1_000)
    assert.equal(await elapsed(page), '00:00')
    await page.selectOption('#kai', 'quiet')
    await page.clock.runFor(1000)
    assert.equal(await elapsed(page), '00:01')
  },
  async ACTIVE(args) {
    const page = await enter(args)
    await page.clock.runFor(299_000)
    await page.selectOption('#lin', 'active')
    await page.clock.runFor(1_000)
    assert.equal(await alert(page), false)
    await page.selectOption('#lin', 'quiet')
    assert.equal(await elapsed(page), '00:00')
  },
  async ROLE(args) {
    const page = await enter(args)
    await page.evaluate(() => {
      for (const [sequence, owner] of [
        [3, false],
        [2, true],
        [3, true],
      ])
        window.dispatchEvent(
          new CustomEvent('role-message', { detail: { sequence, owner } }),
        )
    })
    await page.clock.runFor(301_000)
    assert.equal(await alert(page), false)
    assert.equal(await page.locator('#role').textContent(), '听众')
  },
  async LANG(args) {
    const page = await enter(args)
    await page.locator('#lang').dispatchEvent('click')
    assert.equal(await page.locator('#status').textContent(), 'Quiet time')
    for (const width of [360, 1024]) {
      await page.setViewportSize({ width, height: 780 })
      const labels = await page
        .locator('label')
        .evaluateAll((nodes) => nodes.map((n) => n.offsetTop))
      assert.equal(labels[0] === labels[1], width > 520)
    }
  },
}
