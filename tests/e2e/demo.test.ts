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
  },
  60000,
)

import { mkdtempSync, existsSync } from 'node:fs'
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
    expect(output).toContain("checks: '8/8'")
    expect(output).toContain('FALLBACK')
    expect(output).toContain('READY_WITH_WARNINGS 回退验证通过，翻译待补')
    expect(output).toContain("action: 'done'")
  },
  90000,
)
