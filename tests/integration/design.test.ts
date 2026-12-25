import { test, expect } from 'vitest'
import { parse, stringify } from 'yaml'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
import { project } from '../fixtures/project.js'
import { criteria, ruleErrors } from '../../src/traceability/index.js'
import { designRoute } from '../../src/context/documents.js'

test('identify exact origins and resources without following private links or starting a task', () => {
  const { run, git } = project()
  const routes = [
    ['www.figma.com/design/p/s?node-id=2-3', 'read_node'],
    ['figma.com/file/design1', 'read_node'],
    ['app.zeplin.io/project/p/screen/a', 'get_screen'],
    ['app.zeplin.io/project/p/styleguide/component/a', 'get_component'],
    ['app.zeplin.io/styleguide/lib/component/a', 'get_component'],
    ['app.zeplin.io/projects', 'request_link'],
    ['zpl.io/short', 'get_screen'],
  ]
  for (const [link, action] of routes)
    expect(designRoute('https://' + link).action).toBe(action)
  const short = run(
    'design route --component',
    0,
    {},
    'https://zpl.io/private-id',
  )
  expect(short).toMatchObject({
    provider: 'zeplin',
    action: 'get_component',
    retryOn: 'type_mismatch_only',
  })
  expect(JSON.stringify(short)).not.toContain('private-id')
  for (const link of [
    'https://figma.com.invalid/file/private-id',
    'https://private-id@zpl.io/x',
    'http://zpl.io/private-id',
  ])
    expect(run('design route', 1, {}, link).error).not.toContain('private-id')
  expect(git('branch', '--show-current')).toBe('stable')
  expect(git('status', '--porcelain')).toBe('')
}, 15000)

test('independent guidance flags and unchanged v1.8 config on sync', () => {
  const { run, get, put } = project()
  expect(
    run('init --shared --no-figma --dry-run').config.features,
  ).toMatchObject({ figma: false, zeplin: true })
  run('init --shared --no-zeplin')
  expect(get('AGENTS.md')).toContain('Figma')
  expect(get('AGENTS.md')).not.toContain('Zeplin')
  const path = '.harness/config.yaml'
  const legacy = parse(get(path))
  delete legacy.features.zeplin
  put(path, stringify(legacy))
  put('AGENTS.md', get('AGENTS.md') + '保留人工说明\n')
  run('sync')
  expect(get('AGENTS.md')).toContain('Zeplin')
  expect(get('AGENTS.md')).toContain('保留人工说明')
  expect(get(path)).toBe(stringify(legacy))
  expect(run('context').config.features.zeplin).toBe(true)
}, 15000)

test('reject unknown providers and cross-device overrides', () => {
  const doc = {
    title: 'Demo',
    targets: ['mobile'],
    cases: [
      {
        id: 'A',
        title: '开',
        design: { desktop: { provider: 'offline', source: 'specs' } },
      },
    ],
  }
  expect(ruleErrors(criteria.parse(doc)).join()).toContain('超出用例')
  expect(
    criteria.safeParse({
      ...doc,
      designs: { mobile: { provider: 'private', source: 'specs' } },
    }).success,
  ).toBe(false)
})

test('specs-only, mixed states and references gate delivery with per-case provenance', () => {
  const { run, get, put, commit, cwd } = project()
  run('init --shared')
  commit()
  const { path } = run('start screens --type ui --local-base stable')
  const base = '.harness/local/screens/'
  const report = '.harness/reports/screens/'
  function png(file: string) {
    put(base + file, '')
    writeFileSync(
      join(cwd, base, file),
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=',
        'base64',
      ),
    )
  }
  png('evidence/phone.png')
  png('design/mobile.png')
  const setDoc = (kind: string, source: string, override?: string) => {
    put(
      path + '/acceptance.yaml',
      stringify({
        title: '设置',
        targets: ['mobile'],
        designs: { mobile: { provider: 'zeplin', source, caseId: 'OPEN' } },
        cases: [
          { id: 'OPEN', title: '规格', kind, manual: true },
          {
            id: 'ERROR',
            title: '错误状态',
            kind: 'interaction',
            manual: true,
            design: override
              ? { mobile: { provider: 'figma', source: override } }
              : undefined,
          },
        ],
      }),
    )
  }
  function verify(exit: number, expectation = 'pass') {
    for (const id of ['OPEN', 'ERROR'])
      run(
        'evidence --case ' +
          id +
          ' --target mobile --file phone.png --result ' +
          (id === 'OPEN' ? expectation : 'pass'),
      )
    return run('verify', exit)
  }
  setDoc('functional', 'specs')
  expect(verify(2).deliveryStatus).toBe('INCOMPLETE')
  setDoc('spec', 'missing')
  expect(verify(2).deliveryStatus).toBe('INCOMPLETE')
  setDoc('spec', 'specs', 'reference')
  expect(verify(2).responsive.targets[0].designGaps.join()).toContain('ERROR')
  png('design/mobile/ERROR.png')
  const summary = verify(0)
  expect(summary.deliveryStatus).toBe('READY_WITH_WARNINGS')
  const target = summary.responsive.targets[0]
  expect(target.reference).toBeUndefined()
  expect(target.specs).toBe('1/1')
  expect(target.cases[0].design.provider).toBe('zeplin')
  expect(target.cases[1].design).toMatchObject({
    provider: 'figma',
    reference: 'mock/design/mobile/ERROR.png',
  })
  expect(get(report + 'index.html')).toContain('无整屏参考图')
  expect(get(report + 'index.html')).toContain('mock/design/mobile/ERROR.png')
  expect(verify(1, 'fail').deliveryStatus).toBe('BLOCKED')
  put(base + 'design/mobile/ERROR.png', 'updated')
  expect(run('report').deliveryStatus).toBe('STALE')
  png('design/mobile/ERROR.png')
  verify(0)
  setDoc('spec', 'reference')
  expect(run('report').deliveryStatus).toBe('STALE')
}, 30000)

test('a state-specific Zeplin specification replaces only that case and target', () => {
  const { run, commit, put } = project()
  run('init --shared')
  commit()
  const { path } = run('start sheet --type ui --local-base stable')
  put(
    path + '/acceptance.yaml',
    stringify({
      title: 'Sheet',
      targets: ['mobile', 'desktop'],
      designs: {
        mobile: { provider: 'figma', source: 'reference', caseId: 'A' },
        desktop: { provider: 'offline', source: 'inferred' },
      },
      cases: [
        {
          id: 'A',
          title: 'Initial',
          kind: 'spec',
          design: { mobile: { provider: 'zeplin', source: 'specs' } },
        },
      ],
    }),
  )
  const [phone, pc] = run('verify', 2).responsive.targets
  expect(phone.provider).toBe('zeplin')
  expect(phone.designGaps.join()).toContain('规格验收')
  expect(phone.designGaps.join()).not.toContain('参考图')
  expect(pc.cases[0].design.provider).toBe('offline')
}, 15000)
