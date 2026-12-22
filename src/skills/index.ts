import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pkg } from '../config/index.js'
const dir = resolve(pkg, 'skills')
export const list = () =>
  readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
export function show(name: string) {
  if (!list().includes(name)) throw Error('未知 Skill ' + name)
  return readFileSync(resolve(dir, name, 'SKILL.md'), 'utf8')
}
