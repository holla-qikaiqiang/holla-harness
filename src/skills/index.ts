import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pkg } from '../config/index.js'
const dir = resolve(pkg, 'skills')
export const list = () =>
  readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
export function show(name: string, example?: string) {
  if (example !== undefined) {
    if (
      name !== 'coding' ||
      !['form', 'list', 'dialog', 'room', 'im', 'i18n'].includes(example)
    )
      throw Error('请选择 coding 示例 form、list、dialog、room、im 或 i18n')
    return readFileSync(
      resolve(dir, 'coding', 'references', example + '.md'),
      'utf8',
    )
  }
  if (!list().includes(name)) throw Error('未知 Skill ' + name)
  return readFileSync(resolve(dir, name, 'SKILL.md'), 'utf8')
}
