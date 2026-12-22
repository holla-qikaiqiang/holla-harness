import {
  existsSync,
  readFileSync,
  mkdirSync,
  renameSync,
  writeFileSync,
  lstatSync,
} from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { parse, stringify } from 'yaml'
import { z } from 'zod'
import { home } from '../config/scope.js'

const policy = z
  .object({
    enabled: z.boolean().default(true),
    channel: z.enum(['stable', 'beta']).default('stable'),
    checkIntervalHours: z.int().min(1).max(720).default(24),
    strategy: z
      .object({
        patch: z.enum(['auto', 'notify', 'manual']).default('notify'),
        minor: z.enum(['notify', 'manual']).default('notify'),
        major: z.literal('manual').default('manual'),
      })
      .strict()
      .prefault({}),
    retainVersions: z.int().min(2).max(5).default(2),
  })
  .strict()
const schema = z.object({ update: policy.prefault({}) }).passthrough()
const path = join(home, 'config.yaml')

export function writeUserFile(file: string, data: string) {
  if (lstatSync(home, { throwIfNoEntry: false })?.isSymbolicLink())
    throw Error('用户目录不可为符号链接')
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const tmp = join(home, '.tmp-' + randomUUID())
  writeFileSync(tmp, data, { flag: 'wx', mode: 0o600 })
  renameSync(tmp, file)
}
function document() {
  if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink())
    throw Error('更新配置不可为符号链接')
  return schema.parse(
    existsSync(path) ? (parse(readFileSync(path, 'utf8')) ?? {}) : {},
  )
}
export function settings() {
  return document().update
}
export function set(key: string, value: string) {
  const d = document()
  const parts = key.split('.')
  if (
    parts[0] !== 'update' ||
    (parts.length !== 2 && !(parts.length === 3 && parts[1] === 'strategy'))
  )
    throw Error('未知配置项')
  const target = parts.length === 3 ? d.update.strategy : d.update
  const field = parts.at(-1)!
  if (!Object.hasOwn(target, field) || field === 'strategy')
    throw Error('未知配置项')
  Object.assign(target, { [field]: parse(value) })
  const validated = schema.parse(d)
  writeUserFile(path, stringify(validated))
  return validated.update
}
