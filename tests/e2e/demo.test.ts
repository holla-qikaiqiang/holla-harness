import { test, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
test.runIf(process.env.HOLLA_E2E === '1')(
  'Vue profile with Mock and browser evidence',
  () => {
    const output = execFileSync(process.execPath, ['scripts/demo.mjs'], {
      encoding: 'utf8',
    })
    expect(output).toContain("checks: '8/8'")
    expect(output).toContain("status: 'pass'")
  },
  60000,
)
