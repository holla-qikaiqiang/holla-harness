import { test, expect } from 'vitest'
import { project } from '../fixtures/project.js'
import { createHash } from 'node:crypto'
import { stringify } from 'yaml'

test('scoped project conventions, confirmed constraints and optional context survive sync', () => {
  const { run, put, get } = project()
  put('pnpm-workspace.yaml', 'packages: ["apps/*"]')
  put('apps/store/package.json', '{"dependencies":{"vue-i18n":"9"}}')
  put('apps/store/src/i18n.ts', 'const {localize}=useI18n()')
  put('apps/store/src/_localize/en.json', '{}')
  put('apps/store/src/generated/types.ts', '// @generated')
  put(
    'apps/store/src/App.vue',
    '<style lang="less">@media (min-width: 900px){}</style>',
  )
  put('apps/store/src/room.ts', 'const socket = new WebSocket()')
  put('apps/other/package.json', '{}')
  put('apps/other/src/view.tsx', 'useTranslation()')
  const { config, detected } = run('init --shared --app apps/store')
  const signals = detected.conventions.items
  expect(signals.i18n.status).toBe('candidate')
  expect(signals.i18n.evidence.join()).not.toContain('other')
  expect(signals.generated.status).toBe('candidate')
  expect(get('.harness/context/integrations.md')).toContain('WebSocket')
  expect(get('.harness/context/styling.md')).toContain('@media')
  const file = '.harness/context/i18n.md'
  put(file, get(file) + 'manual notes\n')
  put(
    '.harness/config.yaml',
    stringify({
      ...config,
      conventions: { confirmed: { i18n: 'useI18n in app' } },
    }),
  )
  run('sync')
  expect(get(file)).toContain('confirmed')
  expect(get(file)).toContain('manual notes')
  expect(run('context').facts.conventions.items.i18n.status).toBe('confirmed')
  expect(run('sync').changes).toEqual([])
})
test('release scan limits line matches to additions without exposing source or attributing authors', () => {
  const { run, put, get, git, commit } = project()
  put('src/app.ts', 'console.log("unchanged")\nuseTranslation()\n')
  const { config } = run('init --shared')
  expect(run('context').context.join()).not.toContain('styling.md')
  put(
    '.harness/config.yaml',
    stringify({
      ...config,
      conventions: { protectedFiles: ['src/generated.ts'] },
    }),
  )
  put('src/generated.ts', '// original')
  commit()
  run('start verify --type bugfix --local-base stable')
  put(
    'src/app.ts',
    'console.log("unchanged")\nuseTranslation()\nconsole.log(user,"sensitive-value")\n',
  )
  git('add', 'src/app.ts')
  put('src/Banner.tsx', '<div>Hello</div>\nconst volume = 0')
  const scan = run('release-check')
  expect(scan.blocked).toBe(false)
  expect(
    scan.findings
      .filter((f: any) => f.file === 'src/app.ts')
      .map((f: any) => f.line),
  ).toEqual([3, 3])
  expect(JSON.stringify(scan.findings)).toContain('国际化')
  expect(get('.harness/local/verify/release-check.json')).not.toContain(
    'sensitive-value',
  )
  put('src/generated.ts', '// changed')
  expect(run('release-check', 1).blocked).toBe(true)
  expect(run('verify', 1).deliveryStatus).toBe('BLOCKED')
}, 20000)

function setup() {
  const p = project()
  p.put('src/main.ts', 'const name="demo"')
  p.run('init --shared')
  p.commit()
  const { path } = p.run('start sample --local-base stable')
  const doc = {
    title: 'Demo',
    rules: [{ id: 'R1', title: '显示', source: 'doc', priority: 'critical' }],
    cases: [{ id: 'A1', title: '显示成功提醒', manual: true, rules: ['R1'] }],
  }
  p.put(
    path + '/spec.md',
    p.get(path + '/spec.md').replace(/^## .*$/gm, (x) => x + '\nR1 对应 A1'),
  )
  p.put(
    path + '/questions.yaml',
    'sources: [{name: Demo, version: v1, status: read}]\nquestions: []',
  )
  const setDoc = (value: unknown) =>
    p.put(path + '/acceptance.yaml', stringify(value))
  const base = '.harness/local/sample/'
  return { ...p, doc, setDoc, base, path }
}

test('new task validates dependencies, references, priorities, repeat ids and real evidence', () => {
  const { doc, setDoc, run, put, path, base, get } = setup()
  for (const value of [
    { title: 'demo', cases: doc.cases },
    { ...doc, rules: [...doc.rules, ...doc.rules] },
    { ...doc, cases: [{ ...doc.cases[0], rules: ['X'] }] },
    { ...doc, cases: [{ ...doc.cases[0], rules: [] }] },
    { ...doc, cases: [{ ...doc.cases[0], title: '  ' }] },
  ]) {
    setDoc(value)
    expect(run('spec check', 2).ready).toBe(false)
  }
  setDoc(doc)
  const draft = get(path + '/spec.md')
  put(path + '/spec.md', draft.replace('关联模块与依赖关系', '忽略'))
  expect(run('spec check', 2).ready).toBe(false)
  put(path + '/spec.md', draft)
  const { revision } = run('spec check')
  run('spec approve --revision ' + revision)
  const missing = run('verify', 2)
  expect(missing.coverage.design.percent).toBe(100)
  expect(missing.coverage.implementation.count).toBe(0)
  expect(missing.deliveryStatus).toBe('INCOMPLETE')
  const map = (file: string) =>
    put(
      base + 'implementation.json',
      JSON.stringify({ revision, rules: { R1: [file] } }),
    )
  map('../outside')
  expect(run('status').coverage.implementation.count).toBe(0)
  map('src/main.ts')
  expect(run('spec status').status).toBe('approved')
  const record = 'evidence --case A1 --file screenshot.png --result '
  expect(run(record + 'pass', 1).error).toBeTruthy()
  put(base + 'evidence/screenshot.png', 'private-test-fixture')
  run(record + 'pass')
  expect(run('verify --real', 2).deliveryStatus).toBe('INCOMPLETE')
  const ready = run('verify')
  expect(ready.deliveryStatus).toBe('READY')
  expect(ready.coverage.verification.percent).toBe(100)
  const html = get('.harness/reports/sample/index.html')
  expect(html).toContain('src/main.ts')
  expect(html).not.toContain('private-test-fixture')
  expect(run('finish').deliveryStatus).toBe('READY')
  run(record + 'fail')
  expect(run('status').deliveryStatus).toBe('STALE')
  expect(run('report').deliveryStatus).toBe('STALE')
  expect(run('verify', 1).deliveryStatus).toBe('BLOCKED')
  put('src/app.js', 'console.log("test")')
  run(record + 'pass')
  expect(run('verify').deliveryStatus).toBe('READY_WITH_WARNINGS')
  put(base + 'evidence/screenshot.png', 'modified')
  expect(run('finish').deliveryStatus).toBe('STALE')
}, 30000)

test('v1.3 approval keeps exact hash and old cases without rules stay untracked', () => {
  const { run, put, get, path, base, setDoc } = setup()
  const file = base.replace('sample/', 'branches/sample.json')
  const state = JSON.parse(get(file))
  delete state.tracking
  put(file, JSON.stringify(state))
  setDoc({ title: 'legacy', cases: [{ id: 'A1', title: 'legacy' }] })
  put(path + '/spec.md', get(path + '/spec.md').split('## 15.')[0])
  const docs = Object.fromEntries(
    [
      'spec.md',
      'questions.yaml',
      'requirement.md',
      'api.md',
      'design.md',
      'plan.md',
      'acceptance.yaml',
    ].map((name) => [name, get(path + '/' + name)]),
  )
  const revision = createHash('sha256')
    .update(JSON.stringify(['sample', 'feature', docs]))
    .digest('hex')
  put(base + 'approval.json', JSON.stringify({ revision, at: '2026-01-01' }))
  expect(run('start sample').spec.status).toBe('approved')
  expect(run('verify', 2).coverage).toBeNull()
  expect(run('verify --repair', 2).loop.action).toBe('review')
  expect(run('verify --repair', 2).loop.action).toBe('no_progress')
  expect(run('verify --repair', 1).error).toContain('no_progress')
}, 20000)

test('React real-only manual case cannot pass in Mock, code changes invalidate JSON and HTML', () => {
  const { run, put, get, commit } = project('main')
  put(
    'package.json',
    '{"dependencies":{"react":"18","react-i18next":"1"},"scripts":{"codegen":"node generate.js"}}',
  )
  put('src/Button.tsx', 'const { t } = useTranslation()')
  const { detected } = run('init --shared')
  expect(detected.conventions.items.i18n.evidence.join()).toContain(
    'useTranslation',
  )
  expect(detected.conventions.items.generated.status).toBe('candidate')
  commit()
  const { path } = run('start REAL --type ui --local-base main')
  expect(run('finish').deliveryStatus).toBe('INCOMPLETE')
  put(
    path + '/acceptance.yaml',
    'title: device\ncases: [{id: D, title: shows message, real: true, manual: true}]',
  )
  put('.harness/local/REAL/evidence/device.txt', 'observed message')
  const command = 'evidence --case D --result pass --file device.txt'
  expect(run(command, 1).error).toContain('验收模式')
  run(command + ' --real')
  expect(run('verify', 2).deliveryStatus).toBe('INCOMPLETE')
  expect(run('verify --real').deliveryStatus).toBe('READY')
  put('src/new.ts', 'export const changed=1')
  expect(run('status').deliveryStatus).toBe('STALE')
  expect(run('report').deliveryStatus).toBe('STALE')
  expect(
    JSON.parse(get('.harness/reports/REAL/result.json')).deliveryStatus,
  ).toBe('STALE')
  expect(get('.harness/reports/REAL/index.html')).toContain('STALE')
}, 20000)

test('passing cases alone cannot replace an implementation and a fourth repair is refused', () => {
  const { run, doc, put, setDoc, path, base, get } = setup()
  const rules = ['R1', 'R2', 'R3', 'R4'].map((id) => ({ ...doc.rules[0], id }))
  const p = path + '/spec.md'
  put(p, get(p).replaceAll('R1 对应', 'R1 R2 R3 R4 对应'))
  setDoc({
    ...doc,
    rules,
    cases: [{ ...doc.cases[0], rules: rules.map((r) => r.id) }],
  })
  const { revision } = run('spec check')
  run('spec approve --revision ' + revision)
  put(base + 'evidence/result.txt', 'ok')
  const map: Record<string, string[]> = {}
  for (let index = 0; index <= 3; index++) {
    if (index) map['R' + index] = ['src/main.ts']
    put(base + 'implementation.json', JSON.stringify({ revision, rules: map }))
    run('evidence --case A1 --file result.txt --result pass')
    const result = run(index ? 'verify --repair' : 'verify', 2)
    expect(result.status).toBe('pass')
    expect(result.deliveryStatus).toBe('INCOMPLETE')
    expect(result.coverage.verification.percent).toBe(100)
    expect(result.coverage.implementation.count).toBe(index)
    expect(result.loop.action).toBe(index === 3 ? 'limit' : 'review')
  }
  expect(run('verify --repair', 1).error).toContain('limit')
}, 30000)
