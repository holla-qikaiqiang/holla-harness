import assert from 'node:assert/strict'
async function open({ page, url, mode }, behavior = '') {
  assert.equal(mode, 'mock', '示例只支持 Mock，需另行配置测试环境')
  let profile = { name: '林夏', bio: '周末去海边散步。' }
  let reads = 0
  let count = 0
  const name = page.getByLabel('昵称'),
    bio = page.getByLabel('个人简介'),
    button = page.locator('button')
  await page.route('**/api/profile', async (route) => {
    const req = route.request()
    if (req.method() === 'GET') reads++
    if (req.method() === 'PATCH') {
      count++
      if (behavior === 'delay')
        await new Promise((resolve) => setTimeout(resolve, 500))
      if (behavior === 'retry' && count === 1) return route.abort()
      profile = req.postDataJSON()
    }
    await route.fulfill({ json: profile })
  })
  await page.goto(url)
  await name.waitFor()
  return {
    name,
    bio,
    button,
    reads: () => reads,
    profile: () => profile,
    count: () => count,
    save: async () => {
      await button.click()
      await page.getByText('已保存').waitFor()
    },
  }
}
export default {
  'AC-01': async (p) => {
    const { name, bio } = await open(p)
    const cover = await p.page.locator('.cover').boundingBox()
    const form = await p.page.locator('form').boundingBox()
    const mobile = p.target === 'mobile'
    assert.equal(cover.height, mobile ? 124 : 300)
    assert(
      mobile
        ? form.y >= cover.y + cover.height
        : Math.abs(form.x - cover.x - cover.width - 56) < 1,
    )
    const style = await p.page.locator('button').evaluate((el) => {
      const css = getComputedStyle(el)
      return [css.height, css.borderRadius, css.backgroundColor]
    })
    assert.deepEqual(style, ['52px', '14px', 'rgb(18, 103, 86)'])
    assert.equal(await name.inputValue(), '林夏')
    assert.equal(await bio.inputValue(), '周末去海边散步。')
    assert.equal(
      await p.page.evaluate(() => navigator.maxTouchPoints > 0),
      p.target === 'mobile',
    )
    await p.page.getByLabel('语言').selectOption('en')
    assert.equal(await p.page.title(), 'Edit profile')
    assert.equal(await p.page.getByLabel('Nickname').inputValue(), '林夏')
    assert.equal(
      await p.page.getByLabel('Bio').inputValue(),
      '周末去海边散步。',
    )
    await p.page.getByLabel('Language').selectOption('zh')
  },
  'AC-02': async (p) => {
    const { name, button, profile, reads } = await open(p)
    await name.fill('  林小夏  ')
    for (const width of [320, 899, 900, 901, 1920, p.viewport.width]) {
      await p.page.setViewportSize({ ...p.viewport, width })
      const cover = await p.page.locator('.cover').boundingBox()
      const form = await p.page.locator('form').boundingBox()
      assert.equal(form.x > cover.x, width >= 900)
      assert.equal(await name.inputValue(), '  林小夏  ')
      assert(
        await p.page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
    }
    assert.equal(reads(), 1)
    if (p.target === 'mobile') await button.tap()
    else await button.press('Enter')
    await p.page.getByText('已保存').waitFor()
    assert.equal(profile().name, '林小夏')
    assert.equal(await p.page.getByRole('dialog').count(), 0)
  },
  'AC-03': async (p) => {
    const { bio, save, profile, button } = await open(p)
    await bio.fill('云'.repeat(101))
    assert(await button.isDisabled())
    await bio.fill('想看海')
    await save()
    assert.equal(profile().bio, '想看海')
  },
  'AC-04': async (p) => {
    const { name, save } = await open(p)
    await name.fill('晴空')
    await save()
    await p.page.reload()
    assert.equal(await name.inputValue(), '晴空')
  },
  'AC-05': async (p) => {
    const { name, button } = await open(p)
    for (const s of ['   ', '林']) {
      await name.fill(s)
      assert(await button.isDisabled())
    }
  },
  'AC-06': async (p) => {
    const { name, button } = await open(p)
    await name.fill('🌤'.repeat(20))
    assert(await button.isEnabled())
    await name.fill('林'.repeat(21))
    assert(await button.isDisabled())
  },
  'AC-07': async (p) => {
    const { button, count } = await open(p, 'delay')
    await button.click()
    await p.page.getByText('保存中…').waitFor()
    assert(await button.isDisabled())
    await button.dispatchEvent('click')
    await p.page.getByText('已保存').waitFor()
    assert.equal(count(), 1)
  },
  'AC-08': async (p) => {
    const { name, button, save, count } = await open(p, 'retry')
    await name.fill('小岛')
    await button.click()
    await p.page.getByText('保存失败，请重试').waitFor()
    const status = p.page.getByRole('status')
    assert(await status.evaluate((el) => el.classList.contains('error')))
    assert.equal(await name.inputValue(), '小岛')
    assert(await button.isEnabled())
    await p.page.getByLabel('语言').selectOption('en')
    assert.equal(
      await status.textContent(),
      'Could not save. Please try again.',
    )
    assert.equal(await p.page.getByLabel('Nickname').inputValue(), '小岛')
    await p.page.getByLabel('Language').selectOption('zh')
    await save()
    assert.equal(
      await status.evaluate((el) => el.classList.contains('error')),
      false,
    )
    assert.equal(count(), 2)
  },
}
