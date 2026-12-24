import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { specStatus, criteria } from '../spec/index.js'
import { config, local, read, save } from '../config/index.js'
import { current, dir, output, changeList, snapshot } from '../task/index.js'
import { git } from '../git/command.js'
import { browser } from './browser.js'
import { render } from '../report/index.js'

export type Check = {
  id: string
  title: string
  status: 'pass' | 'fail' | 'skipped' | 'blocked'
  detail: string
  image?: string
}
export async function verify(opts: { real?: boolean; existing?: boolean }) {
  const c = config(),
    t = current(),
    folder = dir(t.id),
    out = output(t.id)
  const spec = specStatus(t)
  if (!spec.allowed)
    return {
      status: 'blocked',
      spec,
      blocker: '请完成系分并取得用户最终确认，未执行脚本和浏览器测试',
    }
  const doc = criteria.parse(parse(read(local(folder + '/acceptance.yaml'))))
  if (
    new Set(doc.cases.map((x) => x.id.toLowerCase())).size !== doc.cases.length
  )
    throw Error('验收编号重复')
  const before = snapshot()
  const scripts: Check[] = []
  const checks: Check[] = doc.cases.map((x) => ({
    ...x,
    status: 'skipped',
    detail: c.features.playwright
      ? '缺少对应 cases.mjs 用例'
      : '浏览器验收未启用',
  }))
  const mode = opts.real ? 'real' : 'mock'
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
    await browser(c, folder, out + '/' + mode, checks, mode, !!opts.existing)
  } catch (e) {
    console.error(e instanceof Error ? e.message.slice(0, 600) : '启动失败')
    blocker = '浏览器验收中断，检查本地服务、浏览器和 cases.mjs'
    for (const x of checks)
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
  const data = {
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
