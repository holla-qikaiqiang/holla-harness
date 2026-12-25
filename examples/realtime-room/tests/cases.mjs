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
    await page.clock.runFor(300_000)
    assert.equal(await page.locator('#messages').textContent(), '提醒 · 1')
    await page.selectOption('#lang', 'en')
    assert.equal(await page.locator('#messages').textContent(), 'Alerts · 1')
    assert.equal(
      await page.getByRole('alert').textContent(),
      'Is everyone still here? Please confirm whether the room should stay open.',
    )
    assert(await alert(page))
    assert.equal(await page.locator('#status').textContent(), 'Quiet time')
    for (const width of [
      320,
      519,
      520,
      521,
      899,
      900,
      901,
      1920,
      args.viewport.width,
    ]) {
      await page.setViewportSize({ ...args.viewport, width })
      assert(
        await page
          .locator('[role=alert]')
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      )
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      const labels = await page
        .locator('label')
        .evaluateAll((nodes) => nodes.map((n) => n.offsetTop))
      assert.equal(labels[0] === labels[1], width > 520)
      assert.equal(await page.locator('#messages').textContent(), 'Alerts · 1')
    }
  },
  async FALLBACK(args) {
    const page = await enter(args)
    await page.selectOption('#lang', 'en')
    await page.selectOption('#kai', 'invalid')
    assert.equal(
      await page.locator('#status').textContent(),
      'Waiting for data',
    )
    assert.equal(await page.locator('#retry').textContent(), '请检查麦克风连接')
    await page.selectOption('#kai', 'quiet')
    assert.equal(await page.locator('#retry').textContent(), '')
  },
  async RTL(args) {
    const page = await enter(args)

    for (const locale of ['ar', 'zh']) {
      await page.selectOption('#lang', locale)
      const rtl = locale === 'ar'
      assert.equal(
        await page.locator('html').getAttribute('dir'),
        rtl ? 'rtl' : 'ltr',
      )
      assert.equal(
        await page.locator('#status').textContent(),
        rtl ? 'مدة الصمت' : '连续静默',
      )
      const columns = await page
        .locator('label')
        .evaluateAll((nodes) => nodes.map((n) => n.offsetLeft))
      if (args.viewport.width > 520) assert.equal(columns[0] > columns[1], rtl)
      else assert.equal(columns[0], columns[1])
      const section = await page.locator('section').boundingBox()
      const header = await page.locator('header').boundingBox()
      assert.equal(
        section.y >= header.y + header.height,
        args.viewport.width < 900,
      )
    }
  },
}
