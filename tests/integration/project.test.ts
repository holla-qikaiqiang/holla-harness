import { test, expect } from 'vitest'
import { project } from '../fixtures/project.js'
import { chmodSync, existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('Vue preview and idempotent managed files', () => {
  const { run, git, put, get } = project()
  put('AGENTS.md', 'existing rules\n')
  put('CLAUDE.md', 'keep\n')
  const before = git('status', '--porcelain')
  const dry = run('init --shared --dry-run')
  expect(dry.config.project.stack).toContain('vue')
  expect(git('status', '--porcelain')).toBe(before)
  run('init --shared')
  expect(get('AGENTS.md')).toMatch(/^existing rules/)
  expect(get('CLAUDE.md')).toContain('@AGENTS.md')
  expect(run('init --shared').changes).toEqual([])
  put('.harness/context/api.md', get('.harness/context/api.md') + 'user\n')
  expect(run('sync').changes).toEqual([])
  expect(get('.harness/context/api.md')).toContain('user')
  expect(run('context').skills).toContain('documents')
  expect(get('AGENTS.md')).toContain('skill show documents')
})
test('existing rules require explicit resolution', () => {
  const { run, put, get } = project()
  put('AGENTS.md', '禁止创建分支')
  expect(run('init --shared', 1).error).toContain('核对')
  run('init --shared --accept-conflicts --no-claude')
  expect(get('AGENTS.md')).toContain('禁止创建分支')
})
test('coding guide discovers only reusable directories in the selected app and root, sync keeps project rules', () => {
  const { run, get, put } = project('main')
  put('package.json', '{"devDependencies":{"@holla-world/harness":"1.3.0"}}')
  put('pnpm-workspace.yaml', 'packages: ["apps/*"]')
  put('apps/web/package.json', '{"dependencies":{"react":"19"}}')
  put('apps/other/package.json', '{}')
  put('apps/web/src/hooks/useProfile.ts', '')
  put('apps/other/src/hooks/useOther.ts', '')
  put('apps/web/utils', 'file, not a directory')
  put('utils/format.ts', '')
  const path = '.harness/context/conventions.md'
  run('init --shared --app apps/web')
  expect(run('context').facts.logicDirs).toEqual([
    'apps/web/src/hooks',
    'utils',
  ])
  expect(get('AGENTS.md')).toContain('pnpm exec holla skill show coding')
  expect(get(path)).toContain('apps/web/src/hooks')
  const custom = '项目约定：优先使用 useProfile。\n'
  put(path, get(path) + custom)
  put('apps/web/src/utils/text.ts', '')
  expect(run('sync --dry-run').changes).toContain(path)
  expect(get(path)).not.toContain('apps/web/src/utils')
  run('sync')
  expect(get(path)).toContain('apps/web/src/utils')
  expect(get(path).endsWith(custom)).toBe(true)
  expect(run('sync').changes).toEqual([])
}, 15000)
test('Nuxt workspace app and CI rules', () => {
  const { run, put } = project()
  put('pnpm-workspace.yaml', 'packages: ["sites/*"]')
  put('sites/a/package.json', '{"dependencies":{"nuxt":"^4","@vant/nuxt":"1"}}')
  put('sites/b/package.json', '{}')
  put('.github/workflows/test.yml', 'on: {push: {branches: [stable,dev]}}')
  expect(run('init --shared', 1).error).toContain('--app')
  const x = run('init --shared --app sites/a')
  expect(x.config.project).toMatchObject({
    manager: 'pnpm',
    monorepo: true,
    app: 'sites/a',
  })
  expect(x.detected.ui).toContain('@vant/nuxt')
  expect(x.config.git.environments.test).toBe('dev')
})
test('main beta uses semantic branches even with historical issue branches', () => {
  const { run, git, commit } = project('main')
  for (const name of ['beta', 'issue2', 'issue3', 'issue4']) git('branch', name)
  const { config } = run('init --shared')
  expect(config.git.environments).toEqual({
    test: null,
    preproduction: 'beta',
    production: 'main',
  })
  commit()
  expect(run('start 6', 1).error).toContain('--slug')
  expect(run('start 6 --current', 1).error).toContain('保护')
  expect(run('start 6 --slug upgrade-im --local-base main').task.branch).toBe(
    'feature/upgrade-im',
  )
})
test('remote branch tracking, clean switch, local resume, ignored private artifacts', () => {
  const { git, run, commit, put, get } = project()
  git('branch', 'dev')
  run('init --shared')
  commit()
  const remote = mkdtempSync(join(tmpdir(), 'holla-remote-'))
  git('init', '--bare', '-q', '-b', 'stable', remote)
  git('remote', 'add', 'origin', remote)
  git('push', '-q', 'origin', 'stable', 'stable:refs/heads/fix/b')
  const a = run('start A --slug profile')
  expect(a.task.branch).toBe('feature/profile')
  put('.harness/tasks/A/plan.md', 'in progress')
  expect(run('start A').mode).toBe('current')
  expect(run('start B --type bugfix', 1).error).toContain('未提交')
  expect(get('.harness/tasks/A/plan.md')).toBe('in progress')
  commit()
  expect(run('start B --type bugfix').mode).toBe('remote')
  expect(git('rev-parse', '--abbrev-ref', '@{u}')).toBe('origin/fix/b')
  commit()
  git('remote', 'remove', 'origin')
  expect(run('start A').mode).toBe('local')
  put('.harness/local/A/raw.md', 'private')
  put('.harness/reports/A/index.html', 'private')
  expect(git('status', '--porcelain')).toBe('')
  expect(run('start C', 1).error).toContain('--local-base')
  expect(git('branch', '--show-current')).toBe('feature/profile')
}, 20000)
test('script failure and missing case remain visible, raw material excluded', () => {
  const { run, put, commit, get, cwd } = project()
  put(
    'package.json',
    JSON.stringify({ scripts: { build: 'node -e "process.exit(7)"' } }),
  )
  run('init --shared')
  commit()
  run('start UI --type ui --local-base stable')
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
test('empty checks never pass, new requirements track coverage', () => {
  const { run, commit, get } = project()
  run('init --shared')
  expect(run('doctor').integrations).toContain('Figma')
  commit()
  run('start TASK --type bugfix --local-base stable')
  expect(get('.harness/tasks/TASK/requirement.md')).toContain('读取状态')
  expect(run('verify', 2).status).toBe('incomplete')
})
test('business environments include only real preonline refs, independent of default HEAD', () => {
  const { git, run, get, commit, put } = project('stable')
  git('branch', 'dev')
  git('update-ref', 'refs/remotes/origin/dev', 'HEAD')
  git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/dev')
  put(
    '.github/workflows/deploy.yml',
    'on: {push: {branches: [stable,dev,preonline]}}',
  )
  expect(run('init --shared --dry-run').config.git.environments).toEqual({
    test: 'dev',
    preproduction: null,
    production: 'stable',
  })
  git('update-ref', 'refs/remotes/origin/preonline', 'HEAD')
  const { config } = run('init --shared')
  expect(config.git.base).toBe('stable')
  expect(config.git.environments).toEqual({
    test: 'dev',
    preproduction: 'preonline',
    production: 'stable',
  })
  expect(config.git.protectedBranches).toContain('preonline')
  expect(get('AGENTS.md')).toContain('测试 dev，预发 preonline，线上 stable')
  commit()
  git('switch', '-qc', 'preonline')
  expect(run('start edit --current', 1).error).toContain('保护')
  git('switch', '-q', 'stable')
  expect(run('start upgrade-im --local-base stable').task.branch).toBe(
    'feature/upgrade-im',
  )
  expect(run('start NEWS-1 --slug upgrade-im', 1).error).toContain('其他任务')
  expect(run('verify', 1).status).toBe('blocked')
  expect(run('status').spec.allowed).toBe(false)
  // A separate optional task can still produce an incomplete report.
  commit()
  run('start sample --type ui --local-base stable')
  run('verify', 2)
  expect(get('.harness/reports/sample/index.html')).toContain(
    '预发 <code>preonline</code>',
  )
}, 20000)
test('legacy main/beta config keeps file content and corrects runtime targets', () => {
  const { run, put, get } = project('main')
  const { config } = run('init --shared')
  config.git.environments = { test: 'beta', production: 'main' }
  config.git.requireIssue = true
  delete config.git.branches.technical
  for (const key in config.git.branches) config.git.branches[key] = 'issue{id}'
  const original = JSON.stringify(config)
  put('.harness/config.yaml', original)
  expect(run('status').targets).toEqual({
    production: 'main',
    test: null,
    preproduction: 'beta',
  })
  expect(run('context').config.git.branches.feature).toBe('feature/{slug}')
  run('sync')
  expect(get('.harness/config.yaml')).toBe(original)
  expect(get('.harness/context/git.md')).toContain('预发 beta，线上 main')
  expect(get('.harness/context/git.md')).not.toContain('测试 beta')
})

test('technical tasks reuse a GitHub number without creating an issue', () => {
  const { git, run, commit } = project('main')
  git('branch', 'beta')
  run('init --shared')
  commit()
  expect(run('start ABC --type technical', 1).error).toContain('GitHub Issue')
  expect(run('start 72 --type technical --local-base main').task.branch).toBe(
    'issue72',
  )
  expect(run('start 72').mode).toBe('current')
  expect(run('start 73 --type technical --current', 1).error).toContain(
    'issue73',
  )
}, 15000)

test('explicit issue creation uses the configured GitHub repo and its returned number', () => {
  const { git, run, put, commit, cwd, get } = project()
  git('remote', 'add', 'origin', 'git@github.com:example/demo.git')
  run('init --shared')
  put(
    'bin/gh',
    `#!/bin/sh
echo "$@" >> .git/issued
echo "https://github.com/example/demo/issues/123"
`,
  )
  chmodSync(join(cwd, 'bin/gh'), 0o755)
  commit()
  const result = run(
    'start --type technical --create-issue upgrade --body dependencies --local-base stable',
    0,
    { PATH: join(cwd, 'bin') + ':/usr/bin:/bin' },
  )
  expect(result.task).toMatchObject({
    id: '123',
    branch: 'issue123',
    type: 'technical',
    issueUrl: 'https://github.com/example/demo/issues/123',
  })
  expect(get('.harness/tasks/123/plan.md')).toContain('/issues/123')
  expect(run('start 123 --type technical').mode).toBe('current')
  expect(get('.git/issued').trim()).toBe(
    'issue create --repo github.com/example/demo --title upgrade --body dependencies',
  )
}, 15000)

test('when checkout fails after issue creation, return the existing issue for recovery', () => {
  const { git, run, put, commit, cwd } = project()
  git('remote', 'add', 'origin', 'https://github.com/example/demo.git')
  run('init --shared')
  put('bin/gh', '#!/bin/sh\necho "https://github.com/example/demo/issues/92"\n')
  chmodSync(join(cwd, 'bin/gh'), 0o755)
  commit()
  const error = run(
    'start --type technical --create-issue upgrade --body details --local-base missing',
    1,
    { PATH: join(cwd, 'bin') + ':/usr/bin:/bin' },
  ).error
  expect(error).toContain('holla start 92 --type technical')
  expect(error).toContain('https://github.com/example/demo/issues/92')
  expect(run('start 92 --type technical --local-base stable').task.branch).toBe(
    'issue92',
  )
}, 15000)
