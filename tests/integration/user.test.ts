import { test, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  readFileSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { resolve, join } from 'node:path'
import { project } from '../fixtures/project.js'

function sandbox() {
  const p = project('main')
  const home = mkdtempSync(join(tmpdir(), 'holla-user-'))
  const bin = join(home, '.holla-harness/bin/holla')
  const run = (args: string, code = 0, installed = false) => {
    const r = spawnSync(
      process.execPath,
      [
        installed ? bin : resolve('dist/cli/index.js'),
        ...args.split(' '),
        '--json',
      ],
      {
        cwd: p.cwd,
        env: {
          ...process.env,
          HOME: home,
          npm_config_cache:
            process.env.npm_config_cache || join(homedir(), '.npm'),
          npm_config_offline: 'true',
        },
        encoding: 'utf8',
      },
    )
    expect(r.status, r.stdout + r.stderr).toBe(code)
    return JSON.parse(r.stdout)
  }
  return { ...p, run, home, bin }
}

test('local lifecycle keeps project untouched and accepts a base without shared config', () => {
  const { git, run, put, get, commit, cwd, home } = sandbox()
  put('agents.md', 'custom rules')
  put('package-lock.json', '{}')
  commit()
  const original = get('package.json')
  const preview = run('init --local --dry-run')
  expect(preview.root.startsWith(home)).toBe(true)
  expect(existsSync(preview.root)).toBe(false)
  const init = run('init --local')
  expect(init.changes.every((p: string) => p.startsWith(init.root + '/'))).toBe(
    true,
  )
  expect(run('context').scope).toBe('local')
  expect(run('sync').changes).toEqual([])
  expect(run('start TEST --local-base main').path).toBe(
    join(init.root, 'tasks/TEST'),
  )
  const report = run('verify', 2)
  expect(report.path.startsWith(init.root)).toBe(true)
  expect(
    readFileSync(join(init.root, 'reports/TEST/mock.html'), 'utf8'),
  ).toContain('TEST')
  expect(run('finish').lastRun.stale).toBe(false)
  writeFileSync(
    join(init.root, 'tasks/TEST/acceptance.yaml'),
    'title: Changed\ncases: []',
  )
  expect(run('status').lastVerification.stale).toBe(true)
  expect(existsSync(join(cwd, '.harness'))).toBe(false)
  expect(existsSync(join(cwd, 'CLAUDE.md'))).toBe(false)
  expect(get('package.json')).toBe(original)
  expect(get('agents.md')).toBe('custom rules')
  expect(git('status', '--porcelain')).toBe('')
}, 15000)
test('shared mode works without a project dependency and stays separate', () => {
  const { run, get } = sandbox()
  const before = get('package.json')
  const personal = run('init --local')
  run('init --shared')
  expect(get('AGENTS.md')).toContain('~/.holla-harness/bin/holla doctor')
  expect(run('context').scope).toBe('shared')
  expect(run('context --local').root).toBe(personal.root)
  expect(get('package.json')).toBe(before)
  expect(run('init --local --shared', 1).error).toContain('不能同时')
})
test('existing agent directory is never overwritten', () => {
  const { home, run, bin } = sandbox()
  const dir = join(home, '.agents/skills/holla-harness')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'SKILL.md'), 'mine')
  expect(run('install', 1).error).toContain('非托管')
  expect(existsSync(bin)).toBe(false)
  expect(readFileSync(join(dir, 'SKILL.md'), 'utf8')).toBe('mine')
})
test('user install, repeated install, add agents, remove only managed entries', () => {
  const { run, git, home, bin } = sandbox()
  const first = run('install --agent codex')
  expect(first.ok).toBe(true)
  expect(run('install', 0, true).runtime).toBe(first.runtime)
  const more = run('install --agent claude,cursor', 0, true)
  expect(more.agents).toEqual(['codex', 'claude', 'cursor'])
  expect(run('doctor --user', 0, true).ok).toBe(true)
  const local = run('init --local', 0, true)
  expect(run('skill list', 0, true)).toHaveLength(8)
  expect(run('uninstall', 0, true).removed).toBe(true)
  expect(existsSync(bin)).toBe(false)
  expect(existsSync(join(home, '.agents/skills/holla-harness'))).toBe(false)
  expect(existsSync(join(local.root, 'config.yaml'))).toBe(true)
  expect(git('status', '--porcelain')).toBe('')
}, 30000)
