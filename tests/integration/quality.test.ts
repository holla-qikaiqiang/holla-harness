import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { project } from '../fixtures/project.js'

test('read-only quality lists net changes including committed, staged, unstaged and new files', () => {
  const { run, put, get, git, commit, cwd } = project()
  put('src/edit.ts', 'before\n')
  put('src/remove.ts', 'remove')
  run('init --shared')
  commit()
  run('start inspect --type bugfix --local-base stable')
  put('src/added.ts', 'first\nsecond')
  commit()
  put('src/staged.ts', 'staged')
  git('add', 'src/staged.ts')
  git('rm', 'src/remove.ts')
  put('src/edit.ts', 'developer edit\n')
  put('src/有 空格.vue', 'private text\nsecond\n')
  put('data.bin', '\0abc')
  const before = git('status', '--porcelain')
  const q = run('quality')
  expect(q.staged).toEqual(['src/remove.ts', 'src/staged.ts'])
  expect(q.totals).toEqual({
    added: 4,
    modified: 1,
    deleted: 1,
    insertions: 6,
    deletions: 2,
    uncounted: 1,
  })
  expect(q.files).toContainEqual(
    expect.objectContaining({
      path: 'src/有 空格.vue',
      type: 'vue',
      module: 'src',
      insertions: 2,
    }),
  )
  expect(JSON.stringify(q)).not.toContain('private text')
  expect(git('status', '--porcelain')).toBe(before)
  expect(get('src/edit.ts')).toBe('developer edit\n')
  expect(existsSync(join(cwd, '.harness/local/inspect/quality.json'))).toBe(
    false,
  )
}, 20000)

test('quality review changes only delivery, respects legacy evidence and expires after edits', () => {
  const { run, put, get, commit } = project()
  put('package.json', '{"scripts":{"lint":"node -v"}}')
  run('init --shared')
  commit()
  const { path } = run('start audit --type bugfix --local-base stable')
  put(
    path + '/acceptance.yaml',
    'title: Demo\ncases: [{id: A, title: success, manual: true}]',
  )
  const report = '.harness/reports/audit/'
  put('src/form.ts', 'save()')
  put('.harness/local/audit/evidence/check.txt', 'checked')
  const evidence = (result = 'pass') =>
    run('evidence --case A --result ' + result + ' --file check.txt')
  evidence()
  const first = run('verify')
  expect(first.deliveryStatus).toBe('READY')
  expect(first.quality.review.label).toBe('未评审')
  expect(first.quality.checks).toContainEqual({ id: 'lint', status: 'pass' })
  const legacy = JSON.parse(get(report + 'result.json'))
  delete legacy.quality
  put(report + 'result.json', JSON.stringify(legacy))
  expect(run('report').quality.review.status).toBe('unreviewed')
  expect(get(report + 'index.html')).toContain('未评审')
  const draft = {
    snapshot: run('quality').snapshot,
    scope: ['提交入口'],
    improvements: ['简化保存状态'],
    findings: [],
  }
  const record = (data: unknown, code = 0) =>
    run('quality record', code, {}, JSON.stringify(data))
  const finding = {
    file: 'src/form.ts',
    line: 1,
    problem: '<danger>',
    impact: '重复保存',
    suggestion: '提交时禁用',
  }
  expect(record({ ...draft, source: 'private text' }, 1).error).not.toContain(
    'private text',
  )
  expect(
    record(
      { ...draft, findings: [{ ...finding, file: 'other.ts', level: 'INFO' }] },
      1,
    ).error,
  ).toContain('变更文件')
  for (const [level, status] of [
    ['INFO', 'READY'],
    ['WARNING', 'READY_WITH_WARNINGS'],
    ['BLOCKER', 'BLOCKED'],
  ]) {
    expect(
      record({ ...draft, findings: [{ ...finding, level }] }).deliveryStatus,
    ).toBe(status)
    expect(run('status').deliveryStatus).toBe(status)
  }
  const reviewed = run('status')
  expect(reviewed.loop.action).toBe('review')
  expect(reviewed.loop.runs.at(-1).problems).toContain('quality/src/form.ts#1')
  expect(get(report + 'index.html')).toContain('&lt;danger&gt;')
  expect(JSON.parse(get(report + 'mock/result.json')).status).toBe('pass')
  expect(run('finish').deliveryStatus).toBe('BLOCKED')
  expect(run('verify', 1).deliveryStatus).toBe('BLOCKED')
  expect(record(draft).deliveryStatus).toBe('READY')
  expect(run('quality').snapshot).toBe(draft.snapshot)
  put('src/form.ts', 'saveOnce()')
  expect(run('quality').review.status).toBe('stale')
  expect(record(draft, 1).error).toContain('过期')
  expect(run('report').deliveryStatus).toBe('STALE')
  expect(get(report + 'index.html')).toContain('已过期')
}, 30000)

test('successful verification can regress after simplification and shares the repair budget', () => {
  const { run, put, commit } = project()
  run('init --shared')
  commit()
  const { path } = run('start refine --type bugfix --local-base stable')
  put(
    path + '/acceptance.yaml',
    'title: Demo\ncases: [{id: A, title: success, manual: true}]',
  )
  put('.harness/local/refine/evidence/check.txt', 'checked')
  for (let i = 0; i <= 3; i++) {
    put('src/view.ts', 'const size=' + i)
    const fail = i === 1
    run(
      'evidence --case A --result ' +
        (fail ? 'fail' : 'pass') +
        ' --file check.txt',
    )
    const result = run(i ? 'verify --repair' : 'verify', fail ? 1 : 0)
    expect(result.deliveryStatus).toBe(fail ? 'BLOCKED' : 'READY')
    expect(result.loop.runs.at(-1).repair).toBe(i)
    if (!i) expect(run('verify --repair', 1).error).toContain('done')
  }
  expect(run('verify').loop.runs.at(-1).repair).toBe(3)
  put('src/view.ts', 'another change')
  expect(run('verify --repair', 1).error).toContain('limit')
}, 30000)

test('personal records stay outside the project', () => {
  const { run, cwd, put } = project()
  const env = { HOME: mkdtempSync(join(tmpdir(), 'holla-quality-')) }
  const { root } = run('init', 0, env)
  run('start local --type bugfix --local-base stable', 0, env)
  put('src/view.ts', 'work')
  const { snapshot } = run('quality', 0, env)
  run(
    'quality record',
    0,
    env,
    JSON.stringify({
      snapshot,
      scope: ['view'],
      i18n: { applicable: false, reason: '请求去重，无界面变化' },
      improvements: [],
      findings: [],
    }),
  )
  expect(run('quality', 0, env).review.status).toBe('reviewed')
  expect(run('quality', 0, env).review.i18n.applicable).toBe(false)
  expect(existsSync(join(root, 'local/local/quality.json'))).toBe(true)
  expect(existsSync(join(cwd, '.harness'))).toBe(false)
}, 20000)
