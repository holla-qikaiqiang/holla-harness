import { test, expect } from 'vitest'
import { managed } from '../../src/init/index.js'
import { list, show } from '../../src/skills/index.js'
import { parse } from 'yaml'
import { idSchema } from '../../src/config/index.js'
test('owned section keeps exact outside text', () => {
  const old = 'my rules\r\n'
  const v = managed(old, 'guide') + 'custom\n'
  expect(managed(v, 'guide')).toBe(v)
  expect(managed(v, '2')).toBe(v.replace('guide', '2'))
  expect(() => managed('<!-- holla-harness:end -->', '')).toThrow()
  expect(() => managed(v + v, '')).toThrow()
})
test('unsafe task ids and unknown skills rejected', () => {
  for (const id of ['..', '../id', 'a/b', '--arg', 'a b'])
    expect(idSchema.safeParse(id).success).toBe(false)
  expect(() => show('../')).toThrow()
})
test('all bundled skill names and descriptions are usable', () => {
  expect(list()).toContain('documents')
  for (const name of list()) {
    const front = parse(show(name).split('---')[1])
    expect(front.name).toBe(name)
    expect(front.description.length).toBeGreaterThan(10)
  }
})
