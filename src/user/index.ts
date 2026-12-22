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
import { home } from '../config/scope.js'

const paths = { codex: '.agents', claude: '.claude', cursor: '.cursor' }
const agent = z.enum(['codex', 'claude', 'cursor'])
type Agent = z.infer<typeof agent>
const manifest = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  runtime: z.string().regex(/^runtime-[a-zA-Z0-9]+$/),
  agents: z.array(agent),
})
type State = z.infer<typeof manifest>
const stateFile = join(home, 'version.json')
const binary = join(home, 'bin', 'holla')
const repository = 'https://github.com/holla-qikaiqiang/holla-harness.git'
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
  if (s) {
    const rt = join(home, s.runtime)
    if (
      !stat(rt)?.isDirectory() ||
      !stat(join(rt, '.holla-runtime'))?.isFile() ||
      readFileSync(join(rt, '.holla-runtime'), 'utf8') !== s.runtime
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
export function install(names: string) {
  const previous = state()
  const agents = [
    ...new Set([
      ...(previous?.agents ?? []),
      ...names.split(',').map((x) => agent.parse(x.trim())),
    ]),
  ]
  validate(previous, agents)
  if (
    previous?.version === version &&
    previous.agents.length === agents.length &&
    userDoctor().ok
  )
    return userDoctor()
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const dir = mkdtempSync(join(home, 'runtime-'))
  const next = { runtime: relative(home, dir), agents, version }
  const switched: string[] = []
  const originals = new Map(previous ? targets(previous) : [])
  try {
    for (const f of [
      'dist',
      'skills',
      'templates',
      'bootstrap',
      'package.json',
      'package-lock.json',
    ]) {
      if (existsSync(join(pkg, f)))
        cpSync(join(pkg, f), join(dir, f), { recursive: true })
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
    if (run(process.execPath, [cli, '--version'], dir).trim() !== version)
      throw Error('运行时校验未通过')
    if (!existsSync(join(dir, guide, 'SKILL.md')))
      throw Error('缺少 Agent 入口')
    for (const [path, target] of targets(next)) {
      replaceLink(path, target)
      switched.push(path)
    }
    const temp = join(dir, 'manifest.json')
    writeFileSync(temp, JSON.stringify(next, null, 2))
    renameSync(temp, stateFile)
  } catch (e) {
    for (const path of switched.reverse()) {
      const old = originals.get(path)
      if (old) replaceLink(path, old)
      else unlinkSync(path)
    }
    rmSync(dir, { recursive: true, force: true })
    throw e
  }
  if (previous)
    rmSync(join(home, previous.runtime), { recursive: true, force: true })
  return userDoctor()
}
export function uninstall() {
  const s = state()
  if (!s) return { removed: false }
  validate(s, s.agents)
  for (const [path, target] of targets(s))
    if (owned(path, target)) unlinkSync(path)
  unlinkSync(stateFile)
  rmSync(join(home, s.runtime), { recursive: true, force: true })
  return { removed: true, preserved: join(home, 'projects') }
}
export function update() {
  const s = state()
  if (!s) throw Error('请先安装用户级 Harness')
  validate(s, s.agents)
  const refs = run('git', ['ls-remote', '--tags', '--refs', repository], home)
  const latest = refs
    .split('\n')
    .map((r) => r.split('refs/tags/v')[1])
    .filter((x) => /^\d+\.\d+\.\d+$/.test(x))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0]
  if (!latest) throw Error('没有找到稳定标签')
  if (latest.localeCompare(s.version, 'en', { numeric: true }) <= 0)
    return userDoctor()
  const dir = mkdtempSync(join(tmpdir(), 'holla-update-'))
  try {
    run(
      'git',
      ['clone', '--depth', '1', '--branch', 'v' + latest, repository, '.'],
      dir,
    )
    if (
      JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version !==
      latest
    )
      throw Error('标签与版本不一致')
    run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], dir)
    run('npm', ['run', 'build'], dir)
    return JSON.parse(
      run(
        process.execPath,
        [cli, 'install', '--agent', s.agents.join(','), '--json'],
        dir,
      ),
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
