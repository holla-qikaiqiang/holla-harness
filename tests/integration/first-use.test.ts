import { test, expect } from 'vitest'
import {
  mkdtempSync,
  existsSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { project } from '../fixtures/project.js'

function fresh(base = 'stable') {
  const p = project(base)
  const HOME = mkdtempSync(join(tmpdir(), 'holla-first-use-'))
  return {
    ...p,
    HOME,
    run: (cmd: string, code = 0) => p.run(cmd, code, { HOME }),
  }
}
test('first development request with a remote creates personal context then an unapproved task', () => {
  const { run, git, put, commit, cwd, HOME } = fresh()
  put('AGENTS.md', 'Keep this project rule.')
  commit()
  const remote = mkdtempSync(join(tmpdir(), 'first-use-origin-'))
  git('init', '--bare', '-q', '-b', 'stable', remote)
  git('remote', 'add', 'origin', remote)
  git('push', '-q', 'origin', 'stable')
  const task = run('start edit-profile')
  expect(task).toMatchObject({
    initialized: true,
    scope: 'local',
    app: '.',
    base: 'stable',
    task: { branch: 'feature/edit-profile' },
    spec: { status: 'draft', allowed: false },
  })
  expect(task.root.startsWith(HOME + '/')).toBe(true)
  expect(existsSync(join(task.path, 'acceptance.yaml'))).toBe(true)
  expect(run('start edit-profile')).toMatchObject({
    scope: 'local',
    initialized: false,
    mode: 'current',
  })
  expect(run('status').task.id).toBe('edit-profile')
  expect(git('status', '--porcelain')).toBe('')
  expect(existsSync(join(cwd, '.harness'))).toBe(false)
  expect(existsSync(join(cwd, 'CLAUDE.md'))).toBe(false)
  expect(git('ls-remote', '--heads', 'origin')).not.toContain('feature/')
}, 15000)

test('prepare precedes doctor, never switches branches and preserves edits on the next request', () => {
  const { run, git, put, cwd } = fresh('main')
  put('notes.txt', 'unfinished')
  const before = git('status', '--porcelain')
  const prep = run('prepare')
  expect(prep).toMatchObject({
    scope: 'local',
    initialized: true,
    base: 'main',
  })
  const file = join(prep.root, 'context/conventions.md')
  writeFileSync(file, 'my edits')
  expect(run('prepare')).toMatchObject({ ...prep, initialized: false })
  expect(run('doctor').root).toBe(prep.root)
  expect(run('context').root).toBe(prep.root)
  expect(run('start edit --local-base main', 1).error).toContain('未提交')
  expect(readFileSync(file, 'utf8')).toBe('my edits')
  expect(git('branch', '--show-current')).toBe('main')
  expect(git('status', '--porcelain')).toBe(before)
  expect(existsSync(join(cwd, '.harness'))).toBe(false)
}, 15000)

test('read-only commands and explicit shared requests cannot bootstrap or switch', () => {
  const { run, git, HOME } = fresh()
  run('skill show documents')
  run('doctor --mcp google --result metadata')
  for (const cmd of [
    'doctor',
    'context',
    'status',
    'prepare --shared',
    'start edit --shared',
    'start',
  ])
    expect(run(cmd, 1).error).toBeTruthy()
  expect(readdirSync(HOME)).toEqual([])
  expect(git('branch', '--show-current')).toBe('stable')
  expect(git('status', '--porcelain')).toBe('')
}, 15000)
test('plain init is personal, existing shared config takes precedence without sync', () => {
  const { run, git, put, get, commit } = fresh()
  expect(run('init --dry-run').scope).toBe('local')
  const personal = run('init')
  expect(personal.scope).toBe('local')
  expect(git('status', '--porcelain')).toBe('')
  const shared = run('init --shared')
  put('AGENTS.md', 'manual')
  put('.harness/context/conventions.md', 'in progress')
  commit()
  expect(run('prepare')).toMatchObject({
    scope: 'shared',
    root: shared.root,
    initialized: false,
  })
  expect(run('prepare --local').root).toBe(personal.root)
  expect(run('start edit --local-base stable')).toMatchObject({
    initialized: false,
    scope: 'shared',
  })
  expect(get('AGENTS.md')).toBe('manual')
  expect(get('.harness/context/conventions.md')).toBe('in progress')
  put('.harness/config.yaml', 'invalid: [')
  expect(run('prepare', 1).error).toBeTruthy()
  expect(get('.harness/config.yaml')).toBe('invalid: [')
}, 15000)

test('workspace and baseline ambiguity require explicit choices before writing anything', () => {
  const { run, put, git, commit, HOME } = fresh('feature/test')
  put('package.json', '{"workspaces":["apps/*"]}')
  put('apps/shop/package.json', '{"dependencies":{"vue":"3"}}')
  put('apps/chat/package.json', '{"dependencies":{"react":"19"}}')
  commit()
  git('branch', 'main')
  git('branch', 'stable')
  expect(run('prepare', 1).error).toContain('--app')
  expect(run('start edit --app apps/shop', 1).error).toContain('--base')
  expect(run('prepare --app apps/shop --base nonexistent', 1).error).toContain(
    '--base',
  )
  expect(readdirSync(HOME)).toEqual([])
  const result = run('start edit --app apps/chat --base main --local-base main')
  expect(result).toMatchObject({
    scope: 'local',
    initialized: true,
    base: 'main',
    app: 'apps/chat',
  })
  expect(run('prepare --app apps/shop', 1).error).toContain('不一致')
  expect(run('context').config.project.app).toBe('apps/chat')
  expect(git('status', '--porcelain')).toBe('')
}, 15000)
