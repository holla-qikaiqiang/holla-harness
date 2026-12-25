import { readFileSync, writeFileSync, cpSync } from 'node:fs'
import { join, dirname } from 'node:path'
import assert from 'node:assert/strict'
import { parse } from 'yaml'

export function demoRoom({
  cwd,
  folder,
  sources,
  run,
  confirmDemo,
  recordReview,
}) {
  const { rules, cases } = parse(
    readFileSync(join(folder, 'acceptance.yaml'), 'utf8'),
  )
  const summary = rules.map((r) => r.id + ' ' + r.title).join('\n')
  writeFileSync(join(folder, 'requirement.md'), summary)
  writeFileSync(
    join(folder, 'questions.yaml'),
    'sources: [{name: 房间协议与界面说明, version: v1, status: offline}]\nquestions: []',
  )
  const revision = confirmDemo([
    '让房主观察双人自习室的静默状态。',
    '本地演示协议和界面说明 v1',
    '模拟成员采样与角色消息，不访问外部服务。',
    '单页，计时逻辑与界面分离。',
    '房主进入房间，采样并展示提醒。',
    summary,
    '成员每秒反馈状态，角色消息有递增序号。',
    '房主有效时才累计。',
    '拒绝过时消息，无效采样重置。',
    '原生控件，中文为默认语言，英文 retry 缺失时回退中文，阿拉伯语使用 RTL。',
    '本地模拟，设备未验证。',
    '无待决项。',
    '实现计时、角色、文案与布局。',
    cases.map((c) => c.id + ' ' + c.title).join('\n'),
    '房间进入时刻决定准备期。角色和样本有效性决定计时权限。',
    summary,
    '准备十秒后以首个有效样本为起点，连续静默三百秒提醒一次。',
    '任意成员活跃或无效时清零，防止乱序恢复权限。',
    '不修改计时参数，采用虚拟时钟。',
    cases.map((c) => c.id + ' → ' + c.rules.join(',')).join('\n'),
  ])
  writeFileSync(
    join(sources, 'implementation.json'),
    JSON.stringify({
      revision,
      rules: Object.fromEntries(
        rules.map((r) => [
          r.id,
          r.id === 'R5' ? ['app.js', 'index.html'] : ['room.js'],
        ]),
      ),
    }),
  )
  const file = join(cwd, 'room.js')
  const reference = readFileSync(file, 'utf8')
  // Inject reproducible regressions only in this demo's temporary workspace.
  writeFileSync(
    file,
    reference
      .replace('time - joined < grace', 'false')
      .replace('|| !valid ||', '||'),
  )
  const app = join(cwd, 'app.js')
  const localized = readFileSync(app, 'utf8')
  writeFileSync(app, localized.replace('?? copy.zh[key]', '?? key'))
  const layout = join(cwd, 'index.html')
  const html = readFileSync(layout, 'utf8')
  writeFileSync(
    layout,
    html.replace('@media(min-width:900px)', '@media(min-width:2000px)'),
  )
  let failed
  try {
    run('verify')
  } catch (error) {
    if (error.status !== 1 || !error.stdout) throw error
    failed = JSON.parse(error.stdout)
  }
  assert.equal(failed?.deliveryStatus, 'BLOCKED')
  for (const id of [
    'mobile/WAIT',
    'desktop/INVALID',
    'mobile/FALLBACK',
    'desktop/RTL',
  ])
    assert.ok(failed.loop.runs[0].problems.includes(id), id)
  assert.ok(!failed.loop.runs[0].problems.includes('mobile/RTL'))
  assert.equal(
    failed.tracking.rows.find((rule) => rule.id === 'R5').verified,
    false,
  )
  const before = dirname(failed.path) + '-before'
  cpSync(dirname(failed.path), before, { recursive: true })
  console.log(
    '预置缺陷',
    failed.deliveryStatus,
    failed.loop.runs[0].problems,
    before + '/index.html',
  )
  assert.equal(failed.i18n.status, 'blocked')
  writeFileSync(layout, html)
  writeFileSync(app, localized)
  writeFileSync(file, reference)
  const repaired = run('verify', '--repair')
  assert.equal(repaired.checks, '8/8')
  assert.equal(repaired.loop.action, 'done')
  assert.equal(repaired.loop.runs.at(-1).repair, 1)
  console.log('恢复参考实现', repaired)
  recordReview({
    snapshot: repaired.quality.snapshot,
    scope: ['演示自审 · 默认语言、动态计数、长文案、RTL 和缺失翻译'],
    improvements: ['修复 PC 分栏和用户看到裸 Key 的问题'],
    findings: [],
    i18n: {
      method: 'translate',
      defaultLocale: 'zh',
      reused: ['duration', 'alerts', 'prompt'],
      added: ['retry'],
      pending: [
        {
          key: 'retry',
          locale: 'en',
          fallback: 'zh',
          file: 'app.js',
          caseId: 'FALLBACK',
        },
      ],
    },
  })
  const result = run('finish')
  assert.equal(result.deliveryStatus, 'READY_WITH_WARNINGS')
  assert.equal(result.lastRun.i18n.pending[0].verified, true)
  console.log(
    result.deliveryStatus,
    result.lastRun.i18n.label,
    result.suggestion,
  )
}
