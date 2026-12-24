import { test, expect } from 'vitest'
import { project } from '../fixtures/project.js'
import { readFileSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

function feature() {
  const p = project()
  p.run('init --shared')
  p.commit()
  const start = p.run('start LIVE-MASK-BAN --local-base stable')
  expect(start.task.branch).toBe('feature/live-mask-ban')
  expect(start.spec.status).toBe('draft')
  const { path } = start
  const write = (name: string, value: string) => p.put(path + '/' + name, value)
  const log = (answers: (string | null)[] = [], status = 'read') =>
    write(
      'questions.yaml',
      JSON.stringify({
        sources: [{ name: '产品说明', version: 'v1', status }],
        questions: answers.map((answer, i) => ({
          round: i + 1,
          id: 'Q' + i,
          question: '选择方案 ' + i,
          answer,
        })),
      }),
    )
  const draft = p
    .get(path + '/spec.md')
    .replace(
      /^## .*$/gm,
      (heading) => heading + '\nR1 对应 AC-01，用户保存昵称',
    )
  const fill = () => {
    write('spec.md', draft)
    write(
      'acceptance.yaml',
      'title: Profile\nrules: [{id: R1, title: 昵称, source: PRD, priority: critical}]\ncases: [{id: AC-01, title: 保存昵称成功, rules: [R1]}]',
    )
    log()
  }
  return { ...p, path, write, log, fill }
}
test('multi-round decisions survive resume; approval binds exact revision and gates delivery', () => {
  const { run, write, fill, log, path, get } = feature()
  fill()
  log(['同意', null])
  expect(run('spec check', 2)).toMatchObject({
    status: 'clarifying',
    open: ['Q1'],
    total: 2,
  })
  expect(run('start LIVE-MASK-BAN').spec.open).toEqual(['Q1'])
  expect(run('spec approve --revision bad', 1).error).toContain('尚未就绪')
  log(['同意', '20 个码点', null])
  expect(run('spec status').open).toEqual(['Q2'])
  log(['同意', '20 个码点', '允许重试'])
  const pending = run('spec check')
  expect(pending.status).toBe('pending_approval')
  expect(run('verify', 1).status).toBe('blocked')
  expect(run('finish', 1).status).toBe('blocked')
  write('api.md', 'v2')
  expect(run('spec approve --revision ' + pending.revision, 1).error).toContain(
    '版本已变化',
  )
  const rev = run('spec check').revision
  expect(run('spec approve --revision ' + rev).allowed).toBe(true)
  expect(run('status').spec.status).toBe('approved')
  expect(run('verify', 2).spec.revision).toEqual(rev)
  expect(get('.harness/reports/LIVE-MASK-BAN/index.html')).toContain(rev)
  for (const f of [
    'spec.md',
    'questions.yaml',
    'api.md',
    'requirement.md',
    'acceptance.yaml',
    'design.md',
    'plan.md',
  ]) {
    const raw = get(path + '/' + f)
    write(f, raw + '\n')
    expect(run('spec status').status).toBe('stale')
    write(f, raw)
  }
  write('requirement.md', 'new rules')
  expect(run('verify', 1).status).toBe('blocked')
  expect(run('report').stale).toBe(true)
  expect(run('finish', 1).spec.status).toBe('stale')
}, 30000)

test('empty spec, missing sources, malformed decisions and unreferenced acceptance block approval', () => {
  const { run, fill, write, log } = feature()
  expect(run('spec check', 2).ready).toBe(false)
  fill()
  log([], 'missing')
  expect(run('spec check', 2).ready).toBe(false)
  write('questions.yaml', 'bad: [')
  expect(run('spec check', 2).ready).toBe(false)
  log()
  expect(run('spec check')).toMatchObject({
    status: 'pending_approval',
    allowed: false,
    total: 0,
  })
  write('acceptance.yaml', 'title: Test\ncases: [{id: AC-02, title: B}]')
  expect(run('spec check', 2).ready).toBe(false)
}, 15000)

test('optional tasks can enable spec in personal mode and cannot drop the flag on resume', () => {
  const { run: call, git } = project()
  const HOME = mkdtempSync(join(tmpdir(), 'spec-home-'))
  const run = (args: string) => call(args, 0, { HOME })
  run('init --local')
  const { path, spec } = run('start fixme --type bugfix --local-base stable')
  expect(spec.status).toBe('not_required')
  expect(run('spec init').status).toBe('draft')
  expect(readFileSync(join(path, 'spec.md'), 'utf8')).toContain('技术系分')
  expect(run('start fixme').spec.allowed).toBe(false)
  expect(
    run('start other --type ui --spec --local-base stable').spec.allowed,
  ).toBe(false)
  expect(git('status', '--porcelain')).toBe('')
}, 15000)

test('legacy preset migrates independently, preserving custom templates and file', () => {
  const { run, get, put, commit } = project()
  const c = run('init --shared').config
  c.git.branches.feature = 'feature/{id}-{slug}'
  c.git.branches.bugfix = 'custom/{id}'
  const original = JSON.stringify(c)
  put('.harness/config.yaml', original)
  commit()
  expect(run('context').config.git.branches.bugfix).toBe('custom/{id}')
  expect(
    run('start LIVE-MASK-BAN --slug live-mask-ban --local-base stable').task
      .branch,
  ).toBe('feature/live-mask-ban')
  expect(get('.harness/config.yaml')).toBe(original)
})

test('rename preserves staged and unstaged changes, remote tracking and original evidence', () => {
  const { run, git, commit, put, get } = project()
  run('init --shared')
  commit()
  const old = 'feature/LIVE-MASK-BAN-live-mask-ban'
  git('switch', '-qc', old)
  run('start LIVE-MASK-BAN --current --type ui')
  run('verify', 2)
  const evidence = '.harness/reports/LIVE-MASK-BAN/result.json'
  const before = get(evidence)
  git('remote', 'add', 'origin', mkdtempSync(join(tmpdir(), 'rename-')))
  git('update-ref', 'refs/remotes/origin/' + old, 'HEAD')
  git('branch', '--set-upstream-to=origin/' + old)
  put('staged', 'keep')
  git('add', 'staged')
  put('untracked', 'keep')
  const changes = git('status', '--porcelain')
  const head = git('rev-parse', 'HEAD')
  const command = 'branch rename --slug live-mask-ban'
  const to = 'feature/live-mask-ban'
  expect(run(command + ' --dry-run')).toMatchObject({
    from: old,
    to,
    dryRun: true,
    upstream: 'origin/' + old,
  })
  expect(git('branch', '--show-current')).toBe(old)
  git('branch', to)
  expect(run(command, 1).error).toContain('已存在')
  expect(run('status').task.branch).toBe(old)
  git('branch', '-d', to)
  git('update-ref', 'refs/remotes/origin/' + to, 'HEAD')
  expect(run(command, 1).error).toContain('已存在')
  git('update-ref', '-d', 'refs/remotes/origin/' + to)
  expect(run(command).to).toBe(to)
  expect(git('branch', '--show-current')).toBe(to)
  expect(git('rev-parse', '--abbrev-ref', '@{u}')).toBe('origin/' + old)
  expect(git('rev-parse', 'HEAD')).toBe(head)
  expect(git('status', '--porcelain')).toBe(changes)
  expect(run('start LIVE-MASK-BAN').task.branch).toBe(to)
  expect(run('report').stale).toBe(true)
  expect(get(evidence)).toBe(before)
}, 20000)
