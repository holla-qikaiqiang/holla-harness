import { test, expect, vi } from 'vitest'
import { createHash } from 'node:crypto'
vi.mock('../../src/config/scope.js', async () => {
  const { mkdtempSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  return { home: mkdtempSync(join(tmpdir(), 'holla-cache-')) }
})
import {
  select,
  check,
  compare,
  verifyDigest,
  kind,
} from '../../src/user/releases.js'
import { settings, set } from '../../src/user/settings.js'

function entry(v: string) {
  return {
    tag_name: 'v' + v,
    body: 'Release ' + v,
    draft: false,
    prerelease: v.includes('beta'),
    assets: [{ name: 'SHA256SUMS' }, { name: 'holla-harness.tgz' }],
  }
}
test('release selection requires both assets and explicit beta channel', () => {
  const items = [
    entry('1.9.4'),
    entry('1.10.0'),
    entry('2.0.0-beta.3'),
    { ...entry('3.0.0'), draft: true },
    { ...entry('4.0.0'), assets: [] },
  ]
  expect(select(items, 'stable').version).toBe('1.10.0')
  expect(select(items, 'beta').version).toBe('2.0.0-beta.3')
  expect(compare('1.2.0', '1.2.0-beta.9')).toBeGreaterThan(0)
  expect(compare('1.2.0', '1.2.0')).toBe(0)
  expect(kind('1.2.0', '2.0.0')).toBe('major')
  expect(kind('1.2.0', '1.3.0')).toBe('minor')
})
test('checksum and GitHub asset digest must match', () => {
  const bytes = Buffer.from('archive')
  const digest = createHash('sha256').update(bytes).digest('hex')
  const sums = digest + '  holla-harness.tgz\n'
  verifyDigest(bytes, sums, 'sha256:' + digest)
  expect(() => verifyDigest(bytes, sums, 'invalid')).toThrow()
  expect(() => verifyDigest(Buffer.from('different'), sums, null)).toThrow()
})
test('cached daily notification, manual check, offline and opt-in patch policy', async () => {
  const load = vi.fn(async () => select([entry('1.2.1')], 'stable'))
  expect(settings().strategy.patch).toBe('notify')
  expect(await check('1.2.0', false, load)).toMatchObject({
    status: 'available',
    notify: true,
    strategy: 'notify',
  })
  expect(await check('1.2.0', false, load)).toMatchObject({
    cached: true,
    notify: false,
  })
  expect(load).toHaveBeenCalledTimes(1)
  vi.useFakeTimers()
  try {
    vi.advanceTimersByTime(86400001)
    expect(await check('1.2.0', false, load)).toMatchObject({ notify: true })
    expect(load).toHaveBeenCalledTimes(2)
  } finally {
    vi.useRealTimers()
  }
  expect(() => set('update.strategy.minor', 'auto')).toThrow()
  set('update.strategy.patch', 'auto')
  expect(await check('1.2.0', true, load)).toMatchObject({ strategy: 'auto' })
  const fail = vi.fn(async () => {
    throw Error('offline')
  })
  expect(await check('1.2.0', true, fail)).toMatchObject({ status: 'offline' })
  expect(await check('1.2.0', false, fail)).toMatchObject({
    status: 'offline',
    cached: true,
  })
  expect(fail).toHaveBeenCalledTimes(1)
  set('update.enabled', 'false')
  expect(await check('1.2.0', false, load)).toEqual({
    current: '1.2.0',
    status: 'disabled',
  })
})
