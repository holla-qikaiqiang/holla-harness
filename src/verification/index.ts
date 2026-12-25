import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { quality, qualityBlockers } from '../quality/index.js'
import { releaseCheck } from '../release-check/index.js'
import { verificationHistory } from '../traceability/history.js'
import {
  criteria,
  delivery,
  manualCheck,
  trace,
  ruleErrors,
} from '../traceability/index.js'
import { specStatus } from '../spec/index.js'
import { config, local, read, save } from '../config/index.js'
import { current, dir, output, changeList, snapshot } from '../task/index.js'
import { git } from '../git/command.js'
import { internationalization } from './i18n.js'
import { browser } from './browser.js'
import { render } from '../report/index.js'

export type Check = {
  id: string
  title: string
  status: 'pass' | 'fail' | 'skipped' | 'blocked'
  detail: string
  image?: string
  locales?: string[]
  fallbackKeys?: string[]
  manual?: boolean
  real?: boolean
  evidence?: { file: string; digest: string; at: string }
}
export async function verify(opts: {
  real?: boolean
  existing?: boolean
  repair?: boolean
}) {
  const c = config(),
    t = current(),
    folder = dir(t.id),
    out = output(t.id)
  const spec = specStatus(t)
  if (!spec.allowed)
    return {
      status: 'blocked',
      deliveryStatus: 'BLOCKED',
      spec,
      blocker: '请完成系分并取得用户最终确认，未执行脚本和浏览器测试',
    }
  const doc = criteria.parse(parse(read(local(folder + '/acceptance.yaml'))))
  if (
    new Set(doc.cases.map((x) => x.id.toLowerCase())).size !== doc.cases.length
  )
    throw Error('验收编号重复')
  const errors = ruleErrors(doc, t.tracking)
  if (errors.length)
    return {
      status: 'blocked',
      deliveryStatus: 'BLOCKED',
      blocker: errors.join('，'),
    }
  // Reject malformed implementation records before running project scripts.
  trace(t, doc, spec.revision)
  const before = snapshot()
  const mode = opts.real ? 'real' : 'mock'
  const record = verificationHistory(
    t,
    spec.revision,
    mode,
    !!opts.repair,
    before,
  )
  const scripts: Check[] = []
  const checks: Check[] = doc.cases.map((x) => ({
    ...x,
    status: 'skipped',
    detail: c.features.playwright
      ? '缺少对应 cases.mjs 用例'
      : '浏览器验收未启用',
  }))
  for (const item of checks) {
    if (item.real && !opts.real) {
      item.detail = '需真实测试环境复核'
      continue
    }
    if (!item.manual) continue
    const evidence = manualCheck(t, item.id, before, mode)
    if (!evidence) {
      item.detail = '缺少当前版本的人工证据'
      continue
    }
    item.status = evidence.status
    item.detail = '人工验收 · ' + evidence.file
    item.evidence = {
      file: evidence.file,
      digest: evidence.digest,
      at: evidence.at,
    }
  }
  const automated = checks.filter(
    (item) => !item.manual && (!item.real || opts.real),
  )
  for (const name of c.verify.scripts) {
    const result = spawnSync(c.project.manager, ['run', name], {
      cwd: local(c.project.app),
      encoding: 'utf8',
      timeout: 180000,
      maxBuffer: 8388608,
      env: { ...process.env, CI: 'true' },
    })
    const detail =
      result.status === null
        ? result.error?.name || result.signal || '无法运行'
        : '退出码 ' + result.status
    if (result.status !== 0)
      console.error(
        name,
        (result.stderr || result.stdout || detail).slice(-650),
      )
    scripts.push({
      id: name,
      title: c.project.manager + ' run ' + name,
      status: result.status === 0 ? 'pass' : 'fail',
      detail,
    })
  }
  let blocker = ''
  try {
    await browser(c, folder, out + '/' + mode, automated, mode, !!opts.existing)
  } catch (e) {
    console.error(e instanceof Error ? e.message.slice(0, 600) : '启动失败')
    blocker = '浏览器验收中断，检查本地服务、浏览器和 cases.mjs'
    for (const x of automated)
      if (x.status === 'skipped') {
        x.status = 'blocked'
        x.detail = blocker
      }
  }
  for (const check of checks)
    if (check.image) check.image = mode + '/' + check.image
  const design = local('.harness/local/' + t.id + '/design.png')
  const hasDesign = existsSync(design)
  if (hasDesign)
    save(out + '/' + mode + '/design-reference.png', readFileSync(design))
  const all = [...scripts, ...checks]
  const status = all.some((x) => x.status === 'fail')
    ? 'fail'
    : blocker
      ? 'blocked'
      : !checks.length || all.some((x) => x.status !== 'pass')
        ? 'incomplete'
        : 'pass'
  const tracking = trace(t, doc, spec.revision, checks)
  const { findings, snapshot: after } = releaseCheck()
  const assessment = quality(t, after, scripts, tracking)
  const i18n = internationalization(
    checks,
    assessment.review.i18n,
    before !== after,
  )
  const risks = [...findings, ...assessment.review.findings]
  const deliveryStatus = delivery(
    before === after ? status : 'stale',
    tracking,
    risks,
    i18n.status,
  )
  const problems = [
    ...checks.filter((x) => x.status !== 'pass').map((x) => x.id),
    ...scripts.filter((x) => x.status !== 'pass').map((x) => 'script/' + x.id),
    ...(tracking?.rows ?? [])
      .filter((r) => !r.implemented || !r.cases.length)
      .map((r) => 'rule/' + r.id),
    ...(i18n.status === 'incomplete' ? ['quality/i18n'] : []),
    ...qualityBlockers(assessment),
    ...findings
      .filter((x) => x.level === 'BLOCKER')
      .map((x) => 'file/' + x.file),
  ]
  const loop = record(deliveryStatus, problems)
  const data = {
    quality: assessment,
    i18n,
    tracking,
    coverage: tracking?.coverage ?? null,
    deliveryStatus,
    findings,
    loop,
    snapshot: before,
    task: t,
    spec: {
      status: spec.status,
      revision: spec.revision,
      approvedAt: spec.approvedAt,
    },
    title: doc.title,
    head: git('rev-parse', 'HEAD'),
    at: new Date().toISOString(),
    status,
    mode,
    blocker,
    ui: hasDesign ? '待人工确认' : '缺少设计参考',
    design: hasDesign,
    targets: c.git.environments,
    changes: changeList(t),
    scripts,
    checks,
  }
  save(out + '/' + mode + '/result.json', JSON.stringify(data, null, 2))
  save(out + '/result.json', JSON.stringify(data, null, 2))
  return render(data)
}
