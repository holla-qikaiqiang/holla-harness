import { execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, dirname, relative, sep } from 'node:path'
import { z } from 'zod'
import { pkg } from '../config/index.js'
import { check, compare, download, latest, releaseVersion } from './releases.js'
import { settings, writeUserFile } from './settings.js'
import { home } from '../config/scope.js'

const paths = { codex: '.agents', claude: '.claude', cursor: '.cursor' }
const agent = z.enum(['codex', 'claude', 'cursor'])
type Agent = z.infer<typeof agent>
const runtimeInfo = z.object({
  version: releaseVersion,
  runtime: z.string().regex(/^runtime-[a-zA-Z0-9]+$/),
})
const manifest = runtimeInfo.extend({
  history: z.array(runtimeInfo).default([]),
  hold: releaseVersion.optional(),
  agents: z.array(agent),
})
type State = z.infer<typeof manifest>
const stateFile = join(home, 'version.json')
const binary = join(home, 'bin', 'holla')
const skillPath = (a: Agent) =>
  join(homedir(), paths[a], 'skills', 'holla-harness')
const guide = 'bootstrap/holla-harness'
const cli = 'dist/cli/index.js'
const stat = (p: string) => lstatSync(p, { throwIfNoEntry: false })
export const version = JSON.parse(
  readFileSync(join(pkg, 'package.json'), 'utf8'),
).version as string

// Never follow a redirected installation directory when writing or deleting.
function checkParents(path: string) {
  let dir = homedir()
  for (const part of relative(dir, dirname(path)).split(sep)) {
    dir = join(dir, part)
    if (stat(dir)?.isSymbolicLink())
      throw Error('安装目录为符号链接，未修改 ' + dir)
  }
}
function state() {
  checkParents(stateFile)
  if (!stat(stateFile)) return null
  if (!stat(stateFile)?.isFile()) throw Error('用户安装记录无效')
  return manifest.parse(JSON.parse(readFileSync(stateFile, 'utf8')))
}
function targets(s: State): [string, string][] {
  const runtime = join(home, s.runtime)
  return [
    [binary, join(runtime, cli)],
    ...s.agents.map((a): [string, string] => [
      skillPath(a),
      join(runtime, guide),
    ]),
  ]
}
function owned(path: string, target?: string) {
  return stat(path)?.isSymbolicLink() && readlinkSync(path) === target
}
function validate(s: State | null, agents: Agent[]) {
  const previous = new Map(s ? targets(s) : [])
  for (const path of [binary, ...agents.map(skillPath)]) {
    checkParents(path)
    if (stat(path) && !owned(path, previous.get(path)))
      throw Error('已有非托管文件，保留原状 ' + path)
  }
  for (const item of s ? [s, ...s.history] : []) {
    const rt = join(home, item.runtime)
    if (
      !stat(rt)?.isDirectory() ||
      !stat(join(rt, '.holla-runtime'))?.isFile() ||
      readFileSync(join(rt, '.holla-runtime'), 'utf8') !== item.runtime
    )
      throw Error('运行时标记异常，已停止')
  }
}
export function userDoctor() {
  const s = state()
  if (!s) return { ok: false, home, version, warning: '未安装用户级 CLI' }
  const links = targets(s).map(([path, target]) => ({
    path,
    ok: owned(path, target) && existsSync(target),
  }))
  return {
    ...s,
    home,
    links,
    ok:
      links.every((x) => x.ok) &&
      existsSync(join(home, s.runtime, guide, 'SKILL.md')),
  }
}
function replaceLink(path: string, target: string) {
  mkdirSync(dirname(path), { recursive: true })
  const tmp = path + '.tmp-' + process.pid
  symlinkSync(target, tmp)
  try {
    renameSync(tmp, path)
  } finally {
    if (stat(tmp)) unlinkSync(tmp)
  }
}
function run(cmd: string, args: string[], cwd: string) {
  return execFileSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    timeout: 180000,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}
function activate(previous: State | null, next: State) {
  const switched: string[] = []
  const originals = new Map(previous ? targets(previous) : [])
  const dir = join(home, next.runtime)
  if (run(process.execPath, [cli, '--version'], dir).trim() !== next.version)
    throw Error('运行时版本校验未通过')
  if (
    !existsSync(join(dir, guide, 'SKILL.md')) ||
    !JSON.parse(
      run(process.execPath, [cli, 'skill', 'list', '--json'], dir),
    ).includes('git')
  )
    throw Error('入口或 Skill 不完整')
  validate(previous, next.agents)
  try {
    for (const [path, target] of targets(next)) {
      replaceLink(path, target)
      switched.push(path)
    }
    if (run(binary, ['--version'], home).trim() !== next.version)
      throw Error('CLI 入口检查失败')
    writeUserFile(stateFile, JSON.stringify(next, null, 2))
  } catch (e) {
    for (const path of switched.reverse()) {
      const old = originals.get(path)
      if (old) replaceLink(path, old)
      else unlinkSync(path)
    }
    throw e
  }
}
function locked<T>(action: () => T) {
  checkParents(stateFile)
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const lock = join(home, 'install.lock')
  writeFileSync(lock, String(process.pid), { flag: 'wx' })
  try {
    return action()
  } finally {
    unlinkSync(lock)
  }
}
export function install(names: string) {
  return locked(() => stage(names, pkg, version))
}
function stage(
  names: string,
  source: string,
  targetVersion: string,
  expected?: string,
) {
  const previous = state()
  if (expected && previous?.runtime !== expected)
    throw Error('安装状态已改变，请重试')
  const agents = [
    ...new Set([
      ...(previous?.agents ?? []),
      ...names.split(',').map((x) => agent.parse(x.trim())),
    ]),
  ]
  validate(previous, agents)
  if (
    previous?.version === targetVersion &&
    previous.agents.length === agents.length &&
    userDoctor().ok
  )
    return userDoctor()
  const keep = settings().retainVersions - 1
  const older = previous
    ? [
        { runtime: previous.runtime, version: previous.version },
        ...previous.history,
      ]
    : []
  const versions = older.filter(
    (v, i) =>
      v.version !== targetVersion &&
      older.findIndex((x) => x.version === v.version) === i,
  )
  const dir = mkdtempSync(join(home, 'runtime-'))
  const next = {
    runtime: relative(home, dir),
    agents,
    version: targetVersion,
    history: versions.slice(0, keep),
  }
  try {
    for (const f of [
      'dist',
      'skills',
      'templates',
      'bootstrap',
      'package.json',
      'package-lock.json',
    ]) {
      if (existsSync(join(source, f)))
        cpSync(join(source, f), join(dir, f), { recursive: true })
    }
    writeFileSync(join(dir, '.holla-runtime'), next.runtime)
    run(
      'npm',
      [
        existsSync(join(dir, 'package-lock.json')) ? 'ci' : 'install',
        '--ignore-scripts',
        '--omit=dev',
        '--legacy-peer-deps',
        '--no-fund',
        '--no-audit',
      ],
      dir,
    )
    activate(previous, next)
  } catch (e) {
    rmSync(dir, { recursive: true, force: true })
    throw e
  }
  for (const old of older)
    if (!next.history.some((x) => x.runtime === old.runtime)) {
      rmSync(join(home, old.runtime), { recursive: true, force: true })
    }
  return userDoctor()
}
export function rollback() {
  return locked(() => {
    const s = state()
    if (!s?.history.length) throw Error('没有可用的历史版本')
    const [target, ...rest] = s.history
    const next = {
      ...target,
      agents: s.agents,
      history: [{ runtime: s.runtime, version: s.version }, ...rest],
      hold: s.version,
    }
    validate(s, s.agents)
    activate(s, next)
    return userDoctor()
  })
}
export function uninstall() {
  return locked(() => {
    const s = state()
    if (!s) return { removed: false }
    validate(s, s.agents)
    for (const [path, target] of targets(s))
      if (owned(path, target)) unlinkSync(path)
    unlinkSync(stateFile)
    for (const item of [s, ...s.history])
      rmSync(join(home, item.runtime), { recursive: true, force: true })
    return { removed: true, preserved: join(home, 'projects') }
  })
}
export function versions() {
  const s = state()
  return {
    cli: version,
    installed: s?.version,
    previous: s?.history.map((x) => x.version) ?? [],
    settings: settings(),
  }
}

export async function update(specific?: string) {
  const s = state()
  if (!s) throw Error('请先安装用户级 Harness')
  validate(s, s.agents)
  const r = await latest(settings().channel, specific)
  if (
    s.version === r.version ||
    (!specific && compare(r.version, s.version) < 0)
  )
    return userDoctor()
  const data = await download(r)
  const dir = mkdtempSync(join(tmpdir(), 'holla-update-'))
  try {
    writeFileSync(join(dir, 'release.tgz'), data)
    const entries = run('tar', ['-tzf', 'release.tgz'], dir).trim().split('\n')
    if (
      entries.some(
        (x) =>
          !/^(dist|skills|templates|bootstrap)\/|^package(-lock)?\.json$/.test(
            x,
          ) || x.split('/').includes('..'),
      )
    )
      throw Error('安装包文件清单异常')
    run('tar', ['-xzf', 'release.tgz'], dir)
    const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    if (
      manifest.name !== '@holla-world/harness' ||
      manifest.version !== r.version ||
      !stat(join(dir, 'package-lock.json'))?.isFile()
    )
      throw Error('安装包与版本不匹配')
    return locked(() => stage(s.agents.join(','), dir, r.version, s.runtime))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export async function notice(trigger: 'doctor' | 'finish' | 'check') {
  try {
    const s = state()
    if (trigger !== 'check' && (!s || relative(home, pkg) !== s.runtime)) return
    const info = await check(s?.version ?? version, trigger === 'check')
    if (
      trigger === 'finish' &&
      s &&
      info.status === 'available' &&
      'latest' in info &&
      info.latest &&
      info.strategy === 'auto' &&
      info.latest !== s.hold
    ) {
      const result = await update(info.latest)
      return { ...info, status: 'updated', installed: result.version }
    }
    return info
  } catch (e) {
    if (trigger === 'check') throw e
    return {
      status: 'unavailable',
      warning: e instanceof Error ? e.message : '无法检查版本',
    }
  }
}
