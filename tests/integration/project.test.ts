import { test, expect } from 'vitest'
import { project } from '../fixtures/project.js'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('Vue preview and idempotent managed files', () => {
  const { run, git, put, get } = project()
  put('AGENTS.md', 'existing rules\n')
  put('CLAUDE.md', 'keep\n')
  const before = git('status', '--porcelain')
  const dry = run('init --dry-run')
  expect(dry.config.project.stack).toContain('vue')
  expect(git('status', '--porcelain')).toBe(before)
  run('init')
  expect(get('AGENTS.md')).toMatch(/^existing rules/)
  expect(get('CLAUDE.md')).toContain('@AGENTS.md')
  expect(run('init').changes).toEqual([])
  put('.harness/context/api.md', get('.harness/context/api.md') + 'user\n')
  expect(run('sync').changes).toEqual([])
  expect(get('.harness/context/api.md')).toContain('user')
  expect(run('context').skills.length).toBe(8)
})
test('existing rules require explicit resolution', () => {
  const { run, put, get } = project()
  put('AGENTS.md', '禁止创建分支')
  expect(run('init', 1).error).toContain('核对')
  run('init --accept-conflicts --no-claude')
  expect(get('AGENTS.md')).toContain('禁止创建分支')
})
test('Nuxt workspace app and CI rules', () => {
  const { run, put } = project()
  put('pnpm-workspace.yaml', 'packages: ["sites/*"]')
  put('sites/a/package.json', '{"dependencies":{"nuxt":"^4","@vant/nuxt":"1"}}')
  put('sites/b/package.json', '{}')
  put('.github/workflows/test.yml', 'on: {push: {branches: [stable,dev]}}')
  expect(run('init', 1).error).toContain('--app')
  const x = run('init --app sites/a')
  expect(x.config.project).toMatchObject({
    manager: 'pnpm',
    monorepo: true,
    app: 'sites/a',
  })
  expect(x.detected.ui).toContain('@vant/nuxt')
  expect(x.config.git.environments.test).toBe('dev')
})
test('main beta issue pattern and protected branch', () => {
  const { run, git, commit } = project('main')
  for (const name of ['beta', 'issue2', 'issue3', 'issue4']) git('branch', name)
  const { config } = run('init')
  expect(config.git.environments).toEqual({ test: 'beta', production: 'main' })
  commit()
  expect(run('start abc', 1).error).toContain('Issue')
  expect(run('start 6 --current', 1).error).toContain('保护')
  expect(run('start 6 --local-base main').task.branch).toBe('issue6')
})
test('remote branch tracking, clean switch, local resume, ignored private artifacts', () => {
  const { git, run, commit, put, get } = project()
  git('branch', 'dev')
  run('init')
  commit()
  const remote = mkdtempSync(join(tmpdir(), 'holla-remote-'))
  git('init', '--bare', '-q', '-b', 'stable', remote)
  git('remote', 'add', 'origin', remote)
  git('push', '-q', 'origin', 'stable', 'stable:refs/heads/fix/B')
  const a = run('start A --slug profile')
  expect(a.task.branch).toBe('feature/A-profile')
  put('.harness/tasks/A/plan.md', 'in progress')
  expect(run('start A').mode).toBe('current')
  expect(run('start B --type bugfix', 1).error).toContain('未提交')
  expect(get('.harness/tasks/A/plan.md')).toBe('in progress')
  commit()
  expect(run('start B --type bugfix').mode).toBe('remote')
  expect(git('rev-parse', '--abbrev-ref', '@{u}')).toBe('origin/fix/B')
  commit()
  git('remote', 'remove', 'origin')
  expect(run('start A').mode).toBe('local')
  put('.harness/local/A/raw.md', 'private')
  put('.harness/reports/A/index.html', 'private')
  expect(git('status', '--porcelain')).toBe('')
  expect(run('start C', 1).error).toContain('--local-base')
  expect(git('branch', '--show-current')).toBe('feature/A-profile')
}, 20000)
test('script failure and missing case remain visible, raw material excluded', () => {
  const { run, put, commit, get, cwd } = project()
  put(
    'package.json',
    JSON.stringify({ scripts: { build: 'node -e "process.exit(7)"' } }),
  )
  run('init')
  commit()
  run('start UI --local-base stable')
  put('.harness/local/UI/raw/prd.md', 'sensitive-test-123')
  put(
    '.harness/tasks/UI/acceptance.yaml',
    'title: "<script>Hi</script>"\ncases: [{id: AC-1,title: Hello}]',
  )
  expect(run('verify', 1).status).toBe('fail')
  const data = JSON.parse(get('.harness/reports/UI/result.json'))
  expect(data.scripts[0].detail).toContain('7')
  expect(data.checks[0].status).toBe('skipped')
  const html = get('.harness/reports/UI/index.html')
  expect(html).not.toContain('sensitive-test-123')
  expect(html).not.toContain('<script>')
  expect(existsSync(join(cwd, '.harness/reports/UI/index.html'))).toBe(true)
  expect(run('finish').lastRun.status).toBe('fail')
  put('new.ts', 'export const value=1')
  expect(run('finish').lastRun.status).toBe('stale')
}, 15000)
test('empty checks never pass, doctor includes fallback', () => {
  const { run, commit } = project()
  run('init')
  expect(run('doctor').integrations).toContain('Figma')
  commit()
  run('start TASK --local-base stable')
  expect(run('verify', 2).status).toBe('incomplete')
})
