import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from 'vitest'
import { parse } from 'yaml'
import { project } from '../fixtures/project.js'
import { criteria, ruleErrors, trace } from '../../src/traceability/index.js'
import {
  expandCases,
  summarizeTargets,
  countCases,
} from '../../src/verification/responsive.js'
import { defaultViewports, type Config } from '../../src/config/index.js'
import type { Task } from '../../src/task/index.js'

const shared = { id: 'OPEN', title: '打开表单' }
const both = ['mobile', 'desktop'] as const
const config = {
  features: { playwright: true },
  verify: {
    viewport: { width: 375, height: 812 },
    viewports: { desktop: { width: 1280, height: 800 } },
  },
} as Config
const designs = both.map((target) => ({
  target,
  source: 'reference',
  reference: target + '.png',
  design: '参考',
  viewport: defaultViewports[target],
  caseId: undefined,
}))

test('device discovery records evidence and preserves hand-written guidance', () => {
  const { run, put, get } = project()
  put('package.json', JSON.stringify({ dependencies: { nuxt: '3', vue: '3' } }))
  put('nuxt.config.ts', 'wrapPcLessInMediaQuery()')
  put('src/Profile.pc.less', '@media(min-width: 912px){main{padding:2rem}}')
  put(
    'src/ProfileMobile.vue',
    '<script>const isMobile = useDevice()</script><style>main{padding:env(safe-area-inset-bottom)}</style>',
  )
  const hints = run('init --shared').detected.conventions.responsive
  expect(hints.styles.join()).toContain('.pc.less')
  expect(hints.styles.join()).toContain('wrapPcLessInMediaQuery')
  expect(hints.breakpoints.join()).toContain('912px')
  expect(hints.units.join()).toContain('2rem')
  expect(hints.ssr.join()).toContain('nuxt')
  expect(hints.touch.join()).toContain('safe-area')
  expect(hints.device.join()).toContain('useDevice')
  const path = '.harness/context/styling.md'
  expect(get(path)).toContain('912px')
  put(path, get(path) + '保留说明\n')
  put('package.json', '{"dependencies":{"react":"19","next":"15"}}')
  put('src/Desktop.tsx', 'const wide=matchMedia("(min-width: 840px)")')
  run('sync')
  expect(get(path)).toContain('matchMedia')
  expect(get(path)).toContain('保留说明')
  expect(run('context').facts.conventions.responsive.ssr.join()).toContain(
    'next',
  )
  expect(run('sync').changes).toEqual([])
}, 15000)

test('validate target scope and expand shared, width-specific, exclusive and legacy cases', () => {
  const base = { title: '表单', targets: both, cases: [shared] }
  for (const targets of [[], ['tablet'], ['mobile', 'mobile']]) {
    expect(criteria.safeParse({ ...base, targets }).success).toBe(false)
    expect(
      criteria.safeParse({ ...base, cases: [{ ...shared, targets }] }).success,
    ).toBe(false)
  }
  const phone = { ...shared, targets: ['mobile'] }
  expect(ruleErrors(criteria.parse({ ...base, cases: [phone] }))).toContain(
    'desktop 缺少验收用例',
  )
  expect(
    ruleErrors(
      criteria.parse({ ...base, targets: ['desktop'], cases: [phone] }),
    ).join(),
  ).toContain('超出')
  expect(
    ruleErrors(
      criteria.parse({ ...base, targets: ['mobile'], cases: [phone] }),
    ),
  ).toEqual([])
  const doc = criteria.parse({
    ...base,
    cases: [
      shared,
      {
        id: 'TAP',
        title: '触摸',
        targets: ['mobile'],
        widths: [320, 375, 320],
      },
    ],
  })
  const runs = expandCases(doc, config)
  expect(runs.map((c) => [c.id, c.target, c.viewport?.width])).toEqual([
    ['OPEN', 'mobile', 375],
    ['OPEN', 'desktop', 1280],
    ['TAP', 'mobile', 375],
    ['TAP', 'mobile', 320],
  ])
  expect(
    expandCases(criteria.parse({ ...base, targets: undefined }), config),
  ).toEqual([expect.objectContaining({ id: 'OPEN', status: 'skipped' })])
  expect(summarizeTargets(runs, undefined).responsive).toBeNull()
})

test('each language and rule must be proven on every required target', () => {
  const doc = criteria.parse({
    title: '表单',
    targets: both,
    rules: [{ id: 'R1', title: '打开', source: '需求' }],
    cases: [{ ...shared, rules: ['R1'] }],
  })
  const runs = expandCases(doc, config)
  for (const item of runs) {
    item.status = 'pass'
    item.image = item.target + '.png'
    item.locales = item.target === 'mobile' ? ['zh'] : ['en']
  }
  const task = { id: 'DeviceTest' } as Task
  const summary = () => summarizeTargets(runs, designs)
  expect(summary().i18n.status).toBe('incomplete')
  expect(summary().responsive?.targets.map((t) => t.i18n.status)).toEqual([
    'incomplete',
    'incomplete',
  ])
  for (const item of runs) item.locales = ['en', 'zh']
  expect(summary().responsive?.status).toBe('pass')
  expect(trace(task, doc, null, runs.slice(0, 1))?.rows[0].verified).toBe(false)
  expect(trace(task, doc, null, runs)?.rows[0].verified).toBe(true)
  runs[1].status = 'fail'
  expect(summary().responsive?.status).toBe('blocked')
  expect(countCases(runs)).toBe('0/1')
  expect(trace(task, doc, null, runs)?.rows[0].status).toBe('fail')
})

test('manual evidence, screenshots, mode and design freshness are independent per device', () => {
  const { run, get, put, commit, cwd } = project()
  run('init --shared')
  commit()
  const { path } = run('start devices --type ui --local-base stable')
  const acceptance = path + '/acceptance.yaml'
  expect(parse(get(acceptance)).targets).toEqual(both)
  const base = '.harness/local/devices/'
  const report = '.harness/reports/devices/'
  const doc = {
    title: '表单',
    targets: both,
    cases: [{ ...shared, manual: true, kind: 'layout' }],
  }
  put(
    acceptance,
    JSON.stringify({
      ...doc,
      cases: [{ ...doc.cases[0], targets: ['mobile'] }],
    }),
  )
  expect(run('verify', 2).deliveryStatus).toBe('INCOMPLETE')
  put(acceptance, JSON.stringify(doc))
  put(base + 'evidence/note.txt', 'observed')
  const png = (path: string, black = false) => {
    put(base + path, '')
    writeFileSync(
      join(cwd, base, path),
      Buffer.from(
        black
          ? 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII='
          : 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
        'base64',
      ),
    )
  }
  png('evidence/mobile.png')
  png('evidence/desktop.png', true)
  const command = 'evidence --case OPEN --result pass --file '
  expect(run(command + 'mobile.png', 1).error).toContain('--target')
  const mobile = command + 'mobile.png --target mobile'
  const desktop = command + 'desktop.png --target desktop'
  run(mobile)
  expect(run(command + 'mobile.png --target desktop', 1).error).toContain(
    '复用',
  )
  expect(run('verify', 2).responsive.targets[1].missingScreenshot).toBe(true)
  run(command + 'note.txt --target desktop')
  expect(run('verify', 2).deliveryStatus).toBe('INCOMPLETE')
  run(desktop.replace('pass', 'fail'))
  expect(run('verify', 1).deliveryStatus).toBe('BLOCKED')
  run(desktop)
  const result = run('verify')
  expect(result.deliveryStatus).toBe('READY_WITH_WARNINGS')
  expect(result.responsive.targets.map((t: any) => t.image)).toEqual([
    'mock/mobile/OPEN.png',
    'mock/desktop/OPEN.png',
  ])
  expect(get(report + 'index.html')).toContain('mock/desktop/OPEN.png')
  expect(run('verify --real', 2).deliveryStatus).toBe('INCOMPLETE')
  run('verify')
  put(report + 'mock/desktop/OPEN.png', 'changed')
  expect(run('report').deliveryStatus).toBe('STALE')
  run('verify')
  png('design/mobile.png')
  png('design/desktop.png', true)
  expect(run('report').deliveryStatus).toBe('STALE')
  run(mobile)
  run(desktop)
  expect(run('verify').deliveryStatus).toBe('READY')
  expect(get(report + 'index.html')).toContain('mock/design/mobile.png')
  put(
    '.harness/config.yaml',
    get('.harness/config.yaml').replace('1440', '1536'),
  )
  expect(run('report').deliveryStatus).toBe('STALE')
  put(acceptance, JSON.stringify({ ...doc, targets: undefined }))
  run(command + 'note.txt')
  expect(run('verify').responsive).toBeNull()
}, 30000)
