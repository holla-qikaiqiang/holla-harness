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
  put('src/composables/useProfile.ts', '')
  put('agents.md', 'custom rules')
  put('package-lock.json', '{}')
  commit()
  const original = get('package.json')
  const preview = run('init --local --dry-run')
  expect(preview.root.startsWith(home)).toBe(true)
  expect(existsSync(preview.root)).toBe(false)
  const init = run('init --local')
  const rules = readFileSync(join(init.root, 'context/conventions.md'), 'utf8')
  expect(rules).toContain('src/composables')
  expect(rules).toContain('--local skill show coding')
  expect(init.changes.every((p: string) => p.startsWith(init.root + '/'))).toBe(
    true,
  )
  expect(run('context').scope).toBe('local')
  expect(run('sync').changes).toEqual([])
  expect(run('start TEST --type bugfix --local-base main').path).toBe(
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
  expect(run('doctor --user', 0, true)).toMatchObject({
    ok: true,
    documents: { guideInstalled: true, sessionAccess: 'unverified' },
  })
  for (const dir of ['.agents', '.claude', '.cursor']) {
    const guide = readFileSync(
      join(home, dir, 'skills/holla-harness/SKILL.md'),
      'utf8',
    )
    expect(guide).toContain('帮我开发这个需求')
    expect(guide).toContain('prepare --json')
  }
  const local = run('prepare', 0, true)
  expect(local).toMatchObject({ scope: 'local', initialized: true })
  expect(run('start edit-profile --local-base main', 0, true)).toMatchObject({
    initialized: false,
    scope: 'local',
    spec: { allowed: false },
  })
  expect(run('skill list', 0, true)).toEqual(
    expect.arrayContaining([
      'documents',
      'connections',
      'release-check',
      'verify-loop',
      'simplify',
      'i18n',
      'responsive',
      'design',
      'zeplin',
      'figma',
    ]),
  )
  expect(run('skill show coding', 0, true)).toEqual(
    readFileSync('skills/coding/SKILL.md', 'utf8'),
  )
  for (const skill of ['design', 'zeplin', 'figma', 'connections'])
    expect(run('skill show ' + skill, 0, true)).toEqual(
      readFileSync('skills/' + skill + '/SKILL.md', 'utf8'),
    )
  expect(run('skill show responsive', 0, true)).toEqual(
    readFileSync('skills/responsive/SKILL.md', 'utf8'),
  )
  expect(run('skill show i18n', 0, true)).toEqual(
    readFileSync('skills/i18n/SKILL.md', 'utf8'),
  )
  expect(run('skill show simplify', 0, true)).toContain('quality record')
  for (const name of ['form', 'list', 'dialog', 'room', 'im', 'i18n']) {
    expect(run('skill show coding --example ' + name, 0, true)).toEqual(
      readFileSync('skills/coding/references/' + name + '.md', 'utf8'),
    )
  }
  expect(run('skill show spec', 0, true)).toEqual(
    readFileSync('skills/spec/SKILL.md', 'utf8'),
  )
  expect(run('skill show documents', 0, true)).toEqual(
    readFileSync('skills/documents/SKILL.md', 'utf8'),
  )
  expect(run('uninstall', 0, true).removed).toBe(true)
  expect(existsSync(bin)).toBe(false)
  expect(existsSync(join(home, '.agents/skills/holla-harness'))).toBe(false)
  expect(existsSync(join(local.root, 'config.yaml'))).toBe(true)
  expect(git('status', '--porcelain')).toBe('')
}, 30000)

import { execFileSync } from 'node:child_process'
import { cpSync } from 'node:fs'
test('release update validates the asset, keeps old CLI on failure, rolls back offline', () => {
  const { home, run, bin } = sandbox()
  const env = {
    ...process.env,
    HOME: home,
    npm_config_cache: process.env.npm_config_cache || join(homedir(), '.npm'),
    npm_config_offline: 'true',
    COPYFILE_DISABLE: '1',
  }
  const first = run('install')
  const local = run('init --local', 0, true)
  const personal = join(home, '.codex/mcp/confluence.env')
  mkdirSync(join(home, '.codex/mcp'), { recursive: true })
  writeFileSync(personal, 'fixture', { mode: 0o600 })
  const config = join(local.root, 'config.yaml')
  const before = readFileSync(config, 'utf8')
  const src = join(home, 'bundle')
  mkdirSync(src)
  const files = [
    'dist',
    'templates',
    'bootstrap',
    'skills',
    'package.json',
    'package-lock.json',
  ]
  for (const f of files) cpSync(f, join(src, f), { recursive: true })
  const next = '98.10.1'
  const file = join(src, 'package.json')
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  manifest.version = next
  writeFileSync(file, JSON.stringify(manifest))
  execFileSync('tar', ['-czf', join(home, 'asset.tgz'), ...files], {
    cwd: src,
    env,
  })
  const mock = join(home, 'responses.mjs')
  writeFileSync(
    mock,
    `
 import {readFileSync} from 'node:fs'
 import {createHash} from 'node:crypto'
 const bytes=readFileSync(process.env.HOME+'/asset.tgz')
 const digest=createHash('sha256').update(bytes).digest('hex')
 const release={tag_name:'v98.10.1',draft:false,prerelease:false,assets:[{name:'holla-harness.tgz',digest:'sha256:'+digest},{name:'SHA256SUMS'}]}
 globalThis.fetch=async url=>{
 if(url.endsWith('SHA256SUMS'))return new Response((process.env.CORRUPT==='1'?'broken':digest)+'  holla-harness.tgz')
 if(url.endsWith('.tgz'))return new Response(bytes)
 return Response.json(url.includes('/tags/')?release:[release])
 }
 `,
  )
  function execute(args: string, corrupt = false) {
    const r = spawnSync(
      process.execPath,
      ['--import', mock, bin, ...args.split(' '), '--json'],
      { env: { ...env, CORRUPT: corrupt ? '1' : '0' }, encoding: 'utf8' },
    )
    expect(r.status, r.stderr + r.stdout).toBe(corrupt ? 1 : 0)
    return JSON.parse(r.stdout)
  }
  expect(execute('update --check').status).toBe('available')
  expect(execute('update --version 98.10.1', true).error).toContain('SHA-256')
  expect(run('version', 0, true).installed).toBe(first.version)
  expect(execute('update --version 98.10.1').version).toBe(next)
  expect(run('skill show coding', 0, true)).toEqual(
    readFileSync('skills/coding/SKILL.md', 'utf8'),
  )
  expect(run('skill show documents', 0, true)).toEqual(
    readFileSync('skills/documents/SKILL.md', 'utf8'),
  )
  expect(readFileSync(config, 'utf8')).toBe(before)
  expect(readFileSync(personal, 'utf8')).toBe('fixture')
  expect(run('rollback', 0, true).version).toBe(first.version)
  expect(existsSync(join(local.root, 'config.yaml'))).toBe(true)
}, 30000)
