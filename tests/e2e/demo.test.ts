import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
test.runIf(process.env.HOLLA_E2E === '1')(
  'Vue profile with Mock and browser evidence',
  () => {
    const output = execFileSync(process.execPath, ['scripts/demo.mjs'], {
      encoding: 'utf8',
    })
    expect(output).toContain("checks: '8/8'")
    expect(output).toContain('模拟自审 已评审')
    expect(output).toContain('模拟澄清 1 clarifying')
    expect(output).toContain('模拟澄清 2 clarifying')
    expect(output).toContain('pending_approval')
    expect(output).toContain("status: 'approved'")
    expect(output).toContain("status: 'pass'")
    const report = join(output.split('\n')[0], '.harness/reports/PROFILE-001')
    const result = JSON.parse(readFileSync(join(report, 'result.json'), 'utf8'))
    expect(output).toContain('模拟澄清 3 clarifying')
    expect(result.checks).toHaveLength(16)
    const [phone, pc] = result.responsive.targets
    expect(phone).toMatchObject({
      provider: 'zeplin',
      source: 'specs',
      specs: '1/1',
      status: 'warning',
    })
    expect(phone.reference).toBeUndefined()
    expect(pc).toMatchObject({
      provider: 'figma',
      reference: 'mock/design/desktop.png',
      specs: '1/1',
      status: 'pass',
    })
    expect(existsSync(join(report, pc.reference))).toBe(true)
    expect(result.responsive.targets).toHaveLength(2)
    const html = readFileSync(join(report, 'index.html'), 'utf8')
    for (const target of result.responsive.targets) {
      expect(target.checks).toBe('8/8')
      expect(target.i18n.status).toBe('pass')
      expect(target.image).toBe('mock/' + target.target + '/AC-01.png')
      const png = readFileSync(join(report, target.image))
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(
        target.target === 'mobile' ? [390, 844] : [1440, 900],
      )
      expect(html).toContain(target.image)
    }
  },
  60000,
)

import { mkdtempSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
test.runIf(process.env.HOLLA_E2E === '1')(
  'personal browser evidence stays outside the project',
  () => {
    const home = mkdtempSync(join(tmpdir(), 'holla-e2e-'))
    const output = execFileSync(
      process.execPath,
      ['scripts/demo.mjs', '--local'],
      { encoding: 'utf8', env: { ...process.env, HOME: home } },
    )
    const cwd = output.split('\n')[0]
    expect(output).toContain("checks: '8/8'")
    expect(output).toContain('模拟自审 已评审')
    expect(output).toContain(home + '/.holla-harness/projects/')
    expect(existsSync(join(cwd, '.harness'))).toBe(false)
    expect(existsSync(join(cwd, 'AGENTS.md'))).toBe(false)
  },
  60000,
)

test.runIf(process.env.HOLLA_E2E === '1')(
  'simulated room rejects timing regressions then passes after repair',
  () => {
    const output = execFileSync(
      process.execPath,
      ['scripts/demo.mjs', '--room'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    )
    expect(output).toContain('预置缺陷 BLOCKED')
    const before = JSON.parse(
      readFileSync(
        join(
          output.split('\n')[0],
          '.harness/reports/ROOM-001-before/result.json',
        ),
        'utf8',
      ),
    )
    const rtl = before.checks.filter((x: any) => x.id === 'RTL')
    expect(rtl.map((x: any) => [x.target, x.status])).toEqual([
      ['mobile', 'pass'],
      ['desktop', 'fail'],
    ])
    expect(before.responsive.status).toBe('blocked')
    expect(output).toContain("checks: '8/8'")
    expect(output).toContain('FALLBACK')
    expect(output).toContain('READY_WITH_WARNINGS 回退验证通过，翻译待补')
    expect(output).toContain("action: 'done'")
  },
  90000,
)
