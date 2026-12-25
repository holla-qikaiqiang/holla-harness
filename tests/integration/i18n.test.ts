import { test, expect } from 'vitest'
import { project } from '../fixtures/project.js'
import { visibleCopy } from '../../src/release-check/index.js'
import {
  internationalization,
  localeReview,
} from '../../src/verification/i18n.js'
import type { Check } from '../../src/verification/index.js'

test('i18n discovery distinguishes signals, configuration, app boundaries and manual instructions', () => {
  const { run, put, get } = project()
  put('pnpm-workspace.yaml', 'packages: ["apps/*"]')
  put(
    'apps/web/package.json',
    '{"dependencies":{"nuxt":"3","vue-i18n":"9"},"scripts":{"i18n:pull":"sync"}}',
  )
  put(
    'apps/web/i18n.config.ts',
    `export default defineI18nConfig(() => ({ locale:'zh', fallbackLocale:'en', locales: ['zh','en','ar'] }))`,
  )
  put(
    'apps/web/src/Page.vue',
    'const {localize}=useI18n(); Intl.DateTimeFormat(); const isRTL=true',
  )
  put('apps/web/locales/en.json', '{"title":"Private content"}')
  put('apps/other/package.json', '{}')
  put('apps/other/locales/it.json', '{}')
  const { detected } = run('init --shared --app apps/web')
  const hints = detected.conventions.i18n
  expect(hints.defaults.join()).toContain('fallbackLocale')
  expect(hints.defaults.join()).toContain("locale:'zh'")
  expect(hints.supported.join()).toContain('ar')
  expect(hints.maintenance.join()).toContain('i18n:pull')
  expect(hints.resources).toEqual(['apps/web/locales/en.json'])
  expect(hints.formatting.join()).toContain('Intl.DateTimeFormat')
  expect(hints.direction.join()).toContain('isRTL')
  const file = '.harness/context/i18n.md'
  const before = get(file)
  expect(before).toContain('localize')
  expect(before).not.toContain('Private content')
  put(file, before + '手工维护\n')
  run('sync')
  expect(get(file).endsWith('手工维护\n')).toBe(true)
  expect(run('sync').changes).toEqual([])
}, 15000)

test('unknown translation wrapper still checks new UI lines and skips resources, mocks, logs and generated code', () => {
  const { run, get, put, commit, git } = project()
  put('src/Page.vue', '<span>old</span>\n')
  expect(run('init --shared').detected.conventions.items.i18n.status).toBe(
    'unknown',
  )
  expect(get('.harness/context/i18n.md')).toContain('待核实')
  commit()
  run('start ui --type bugfix --local-base stable')
  put('src/Page.vue', '<span>old</span>\n<button>编辑</button>\n')
  git('add', 'src/Page.vue')
  put(
    'src/Hint.tsx',
    '<input placeholder="編集" />\n<div aria-label="معلومات">{name}</div>\n',
  )
  put('src/alerts.js', "toast.error('Retry')\nconsole.log('debug')\n")
  put('src/messages/Inbox.vue', '<div>Inbox</div>')
  put('src/messages/actions.ts', "showToast('Sent')")
  put('src/messages/en.ts', "export const message='OK'")
  put('src/generated/labels.ts', "const title='Hello'")
  put('tests/button.tsx', '<div>test</div>')
  put('src/Settings.vue', '<input :placeholder="localize(\'edit\')" />')
  const { blocked, findings } = run('release-check')
  const hits = findings.filter((item: any) => item.category.includes('国际化'))
  expect(blocked).toBe(false)
  expect(hits.map((item: any) => item.file + '#' + item.line).sort()).toEqual([
    'src/Hint.tsx#1',
    'src/Hint.tsx#2',
    'src/Page.vue#2',
    'src/alerts.js#1',
    'src/messages/Inbox.vue#1',
    'src/messages/actions.ts#1',
  ])
  expect(hits.every((item: any) => item.level === 'WARNING')).toBe(true)
  expect(findings.some((item: any) => item.category.includes('生成文件'))).toBe(
    true,
  )
  expect(JSON.stringify(hits)).not.toContain('编辑')
}, 15000)

test('visible text heuristics cover JSX and popup calls without treating domain values as copy', () => {
  for (const line of [
    '<span>안녕하세요</span>',
    "ElMessage.success('Done')",
    "showToast('失败')",
    '<img alt="avatar"/>',
    "aria-label={'保存'}",
    "confirmButtonText: 'Yes'",
    "<button>{'Save'}</button>",
  ])
    expect(visibleCopy(line), line).toBe(true)
  for (const line of [
    'const invalid = computed(() => size < 2 || size > 20)',
    '() => !isSaving.value && bioLength.value <= maxBioLength',
    "enum Role { Owner = 'owner' }",
    "toast(t('retry'))",
    '<div>{user.name}</div>',
    "// alert('Test')",
    "logger.error('Failed')",
    '<span>{{ t("save") }}</span>',
    "const id = 'error'",
  ])
    expect(visibleCopy(line), line).toBe(false)
})

const pending = {
  key: 'retry',
  locale: 'ja',
  file: 'src/Page.vue',
  fallback: 'en',
  caseId: 'LANG',
}
const summary = {
  defaultLocale: 'en',
  method: 'localize',
  reused: ['save'],
  added: ['retry'],
  pending: [pending],
}
test('only actual language and fallback evidence counts', () => {
  const run = (checks: Check[]) => internationalization(checks, summary).status
  const check: Check = {
    id: 'LANG',
    title: 'translations',
    status: 'pass',
    locales: ['en', 'ja'],
    fallbackKeys: ['retry'],
    detail: 'checked',
  }
  expect(run([check])).toBe('warning')
  expect(run([{ ...check, status: 'fail' }])).toBe('blocked')
  expect(run([{ ...check, status: 'skipped' }])).toBe('incomplete')
  expect(run([{ ...check, locales: ['en', 'EN'] }])).toBe('incomplete')
  expect(run([{ ...check, locales: ['zh', 'ja'] }])).toBe('incomplete')
  expect(run([{ ...check, fallbackKeys: ['other'] }])).toBe('incomplete')
  expect(run([{ ...check, id: 'OTHER' }])).toBe('incomplete')
  expect(run([])).toBe('incomplete')
  expect(internationalization([]).status).toBe('untracked')
  expect(
    internationalization([], { applicable: false, reason: 'no UI' }).status,
  ).toBe('not_applicable')
  expect(
    internationalization([check], { ...summary, pending: [] }).status,
  ).toBe('pass')
  expect(localeReview.safeParse({ ...summary, status: 'pass' }).success).toBe(
    false,
  )
})

test('verification, review, history and reports agree on blocked, incomplete, fallback and stale results', () => {
  const { run, get, put, commit } = project()
  run('init --shared')
  commit()
  const { path } = run('start lang --type bugfix --local-base stable')
  put(
    path + '/acceptance.yaml',
    'title: Languages\ncases: [{id: LANG, title: Verify fallback, manual: true, locales: [en, ja], fallbackKeys: [retry]}]',
  )
  put('src/Page.vue', '<p>{{ localize("retry") }}</p>')
  put('.harness/local/lang/evidence/locale.txt', 'manual check')
  expect(run('verify', 2).i18n.status).toBe('incomplete')
  run('evidence --case LANG --result fail --file locale.txt')
  expect(run('verify', 1).i18n.status).toBe('blocked')
  run('evidence --case LANG --result pass --file locale.txt')
  const verified = run('verify')
  expect(verified.i18n.verifiedLocales).toEqual(['en', 'ja'])
  const draft = {
    scope: ['locale review'],
    improvements: [],
    findings: [],
    snapshot: verified.quality.snapshot,
    i18n: summary,
  }
  const record = (input: unknown, code = 0) =>
    run('quality record', code, {}, JSON.stringify(input))
  expect(
    record({ ...draft, i18n: { ...summary, pass: true } }, 1).error,
  ).toContain('格式')
  expect(
    record({
      ...draft,
      i18n: { ...summary, pending: [{ ...pending, caseId: 'X' }] },
    }).deliveryStatus,
  ).toBe('INCOMPLETE')
  expect(run('status').loop.runs.at(-1).problems).toContain('quality/i18n')
  expect(record(draft).deliveryStatus).toBe('READY_WITH_WARNINGS')
  expect(run('verify').deliveryStatus).toBe('READY_WITH_WARNINGS')
  const html = '.harness/reports/lang/index.html'
  expect(get(html)).toContain('回退已验，翻译待补')
  expect(get(html)).toContain('src/Page.vue')
  expect(run('finish').lastRun.i18n.pending[0].verified).toBe(true)
  expect(
    record({
      ...draft,
      findings: [
        {
          level: 'BLOCKER',
          file: 'src/Page.vue',
          line: 1,
          problem: '裸 Key',
          impact: '文案缺失',
          suggestion: '补齐资源',
        },
      ],
    }).deliveryStatus,
  ).toBe('BLOCKED')
  put('src/Page.vue', 'edited')
  expect(run('report').i18n.status).toBe('stale')
  expect(JSON.parse(get('.harness/reports/lang/result.json')).i18n.status).toBe(
    'stale',
  )
  expect(get(html)).not.toContain('回退已验，翻译待补')
}, 30000)
