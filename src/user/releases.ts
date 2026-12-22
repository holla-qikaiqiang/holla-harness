import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { home } from '../config/scope.js'
import { settings, writeUserFile } from './settings.js'

export const releaseVersion = z
  .string()
  .regex(
    /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})(-beta\.\d{1,8})?$/,
  )
const repository = 'holla-qikaiqiang/holla-harness'
const api = 'https://api.github.com/repos/' + repository + '/releases'
const url = (v: string) =>
  'https://github.com/' + repository + '/releases/tag/v' + v
export function compare(a: string, b: string) {
  const parse = (v: string) =>
    releaseVersion
      .parse(v)
      .split(/\.|-beta\./)
      .map(Number)
  const x = parse(a),
    y = parse(b)
  return (
    x[0] - y[0] ||
    x[1] - y[1] ||
    x[2] - y[2] ||
    (x[3] ?? Infinity) - (y[3] ?? Infinity) ||
    0
  )
}
export function kind(a: string, b: string) {
  const x = a.split('.'),
    y = b.split('.')
  return x[0] !== y[0] ? 'major' : x[1] !== y[1] ? 'minor' : 'patch'
}
const release = z.object({
  version: releaseVersion,
  notes: z.string(),
  digest: z.string().nullable(),
})
export type Release = z.infer<typeof release>
const raw = z.object({
  tag_name: z.string(),
  draft: z.boolean(),
  prerelease: z.boolean(),
  body: z.string().nullish(),
  assets: z.array(z.object({ name: z.string(), digest: z.string().nullish() })),
})
export function select(items: unknown[], channel: string) {
  const available: Release[] = []
  for (const item of items) {
    const r = raw.parse(item)
    const v = r.tag_name.slice(1)
    if (
      r.draft ||
      !r.tag_name.startsWith('v') ||
      !releaseVersion.safeParse(v).success
    )
      continue
    if ((r.prerelease || v.includes('-')) && channel !== 'beta') continue
    const file = r.assets.find((a) => a.name === 'holla-harness.tgz')
    if (!file || !r.assets.some((a) => a.name === 'SHA256SUMS')) continue
    available.push({
      version: v,
      notes: (r.body ?? '')
        .replace(/[\x00-\x09\x0b-\x1f\x7f]/g, '')
        .trim()
        .slice(0, 1200),
      digest: file.digest ?? null,
    })
  }
  const top = available.sort((a, b) => compare(b.version, a.version))[0]
  if (!top) throw Error('没有已发布且含完整安装包的版本')
  return top
}

async function request(address: string, timeout: number) {
  const response = await fetch(address, {
    headers: { 'User-Agent': 'holla-harness' },
    signal: AbortSignal.timeout(timeout),
  })
  if (!response.ok) throw Error('GitHub HTTP ' + response.status)
  return response
}
export async function latest(
  channel: string,
  specific?: string,
  timeout = 10000,
) {
  const endpoint = specific
    ? api + '/tags/v' + releaseVersion.parse(specific)
    : api + '?per_page=100'
  const body = await (await request(endpoint, timeout)).json()
  const result = select(specific ? [body] : body, specific ? 'beta' : channel)
  if (specific && specific !== result.version) throw Error('版本不匹配')
  return result
}
export function verifyDigest(
  bytes: Buffer,
  sums: string,
  digest: string | null,
) {
  const expected = /^([a-f0-9]{64})  holla-harness\.tgz$/m.exec(sums)?.[1]
  const actual = createHash('sha256').update(bytes).digest('hex')
  if (actual !== expected || (digest && digest !== 'sha256:' + actual))
    throw Error('SHA-256 校验失败，已中止更新')
}
export async function download(r: Release) {
  const base =
    'https://github.com/' +
    repository +
    '/releases/download/v' +
    releaseVersion.parse(r.version) +
    '/'
  const sums = await (await request(base + 'SHA256SUMS', 15000)).text()
  const bytes = Buffer.from(
    await (await request(base + 'holla-harness.tgz', 30000)).arrayBuffer(),
  )
  verifyDigest(bytes, sums, r.digest)
  return bytes
}

const cacheFile = join(home, 'update-cache.json')
const cacheSchema = z.object({
  at: z.number(),
  channel: z.string(),
  release: release.optional(),
  warning: z.string().optional(),
})
export async function check(current: string, force = false, load = latest) {
  const config = settings()
  if (!force && !config.enabled) return { current, status: 'disabled' }
  let cache: z.infer<typeof cacheSchema> | undefined
  try {
    cache = cacheSchema.parse(JSON.parse(readFileSync(cacheFile, 'utf8')))
  } catch {}
  const now = Date.now()
  const cached =
    !force &&
    cache?.channel === config.channel &&
    now >= cache.at &&
    now - cache.at < config.checkIntervalHours * 3600000
  if (!cached) {
    cache = { at: now, channel: config.channel }
    try {
      cache.release = await load(
        config.channel,
        undefined,
        force ? 10000 : 2500,
      )
    } catch (e) {
      cache.warning = e instanceof Error ? e.message : '无法检查更新'
    }
    try {
      writeUserFile(cacheFile, JSON.stringify(cache))
    } catch {}
  }
  const r = cache?.release
  if (!r) return { current, status: 'offline', warning: cache?.warning, cached }
  const available = compare(r.version, current) > 0
  const type = kind(current, r.version)
  const strategy =
    r.version.includes('-') || current.includes('-')
      ? 'manual'
      : config.strategy[type]
  return {
    current,
    status: available ? 'available' : 'current',
    latest: r.version,
    cached,
    ...(available
      ? {
          type,
          strategy,
          url: url(r.version),
          notes: r.notes,
          command: '~/.holla-harness/bin/holla update --version ' + r.version,
        }
      : {}),
    notify: available && (!cached || force),
  }
}
