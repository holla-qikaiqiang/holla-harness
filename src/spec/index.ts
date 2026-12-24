import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { parse } from 'yaml'
import { z } from 'zod'
import { idSchema, local, read, save, template } from '../config/index.js'
import { criteria, ruleErrors } from '../traceability/index.js'
import type { Task } from '../task/index.js'

const text = z.string().trim().min(1)
const ledger = z.object({
  sources: z.array(
    z.object({
      name: text,
      version: text,
      status: z.enum(['read', 'offline', 'missing']),
    }),
  ),
  questions: z.array(
    z.object({
      id: idSchema,
      round: z.number().int().positive(),
      question: text,
      answer: z.string().trim().nullish(),
    }),
  ),
})
function yaml<T>(schema: z.ZodType<T>, raw: string) {
  try {
    return schema.safeParse(parse(raw)).data
  } catch {
    return undefined
  }
}
const files = [
  'spec.md',
  'questions.yaml',
  'requirement.md',
  'api.md',
  'design.md',
  'plan.md',
  'acceptance.yaml',
]
const folder = (t: Task) => '.harness/tasks/' + t.id + '/'
const receipt = (t: Task) => '.harness/local/' + t.id + '/approval.json'
export function needsSpec(t: Task) {
  return (
    t.type === 'feature' ||
    !!t.specRequired ||
    ['spec.md', 'questions.yaml'].some((f) => existsSync(local(folder(t) + f)))
  )
}

export function initSpec(t: Task) {
  for (const f of files) {
    const path = folder(t) + f
    if (!existsSync(local(path))) save(path, template('task/' + f, t))
  }
}

function duplicate(ids: string[]) {
  return new Set(ids.map((x) => x.toLowerCase())).size !== ids.length
}

function sections(raw: string) {
  const values = new Map<string, string>()
  for (const part of raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .split(/^##[ \t]+/m)
    .slice(1)) {
    const [name, ...body] = part.split('\n')
    values.set(name.replace(/^\d+[.、]\s*/, '').trim(), body.join('\n').trim())
  }
  return values
}
const required = [
  '需求背景与目标',
  '资料来源与版本',
  '功能范围与非目标',
  '业务规则与权限',
  '实施计划',
  '验收标准',
]
export function specStatus(t: Task) {
  const errors: string[] = []
  const open: string[] = []
  if (!needsSpec(t))
    return {
      status: 'not_required',
      allowed: true,
      ready: false,
      errors,
      open,
      total: 0,
      revision: null,
    }
  const docs = Object.fromEntries(
    files.map((f) => [f, read(local(folder(t) + f))]),
  )
  const revision = createHash('sha256')
    .update(JSON.stringify([t.id, t.type, docs]))
    .digest('hex')
  const log = yaml(ledger, docs['questions.yaml'])
  const checks = yaml(criteria, docs['acceptance.yaml'])
  if (checks) errors.push(...ruleErrors(checks, t.tracking))
  else errors.push('请检查 acceptance.yaml 规则、来源、用例与预期结果格式')
  const body = sections(docs['spec.md'])
  const extra = checks?.rules
    ? [
        '关联模块与依赖关系',
        '业务规则清单',
        '状态变化与触发条件',
        '异常与边界场景',
        '项目工程约束',
        '需求与验收条件对应关系',
      ]
    : []
  if (checks?.rules) {
    const ids = new Set(body.get('业务规则清单')?.match(/[A-Za-z0-9_-]+/g))
    for (const r of checks.rules)
      if (!ids.has(r.id)) errors.push('业务规则清单缺少 ' + r.id)
  }
  for (const section of [...required, ...extra]) {
    if (
      !body.get(section) ||
      /^(待定|待确认|待补充|TODO|TBD)$/i.test(body.get(section)!)
    )
      errors.push('请补充系分章节 ' + section)
  }
  if (!log) errors.push('请检查 questions.yaml 格式')
  else {
    if (!log.sources.length || log.sources.some((s) => s.status === 'missing'))
      errors.push('请核实必要来源和版本')
    if (duplicate(log.questions.map((q) => q.id))) errors.push('问题编号重复')
    for (const q of log.questions)
      if (!q.answer || /^(待定|待确认|待补充|TODO|TBD)$/i.test(q.answer))
        open.push(q.id)
    if (open.length) errors.push('存在未决问题')
    if (log.questions.length && !body.get('已确认的问题与决策'))
      errors.push('请汇总用户决策')
  }
  if (!checks?.cases.length || duplicate(checks.cases.map((c) => c.id)))
    errors.push('请提供非空且编号唯一的验收条件')
  else {
    const refs = new Set(body.get('验收标准')?.match(/[A-Za-z0-9_-]+/g))
    if (checks.cases.some((c) => !refs.has(c.id)))
      errors.push('系分验收标准需引用每条验收编号')
  }
  const prior = read(local(receipt(t)))
  const approval = yaml(z.object({ revision: text, at: text }), prior)
  const ready = errors.length === 0
  const status =
    prior && approval?.revision !== revision
      ? 'stale'
      : open.length
        ? 'clarifying'
        : !ready
          ? 'draft'
          : approval
            ? 'approved'
            : 'pending_approval'
  return {
    status,
    allowed: status === 'approved',
    ready,
    errors,
    open,
    total: log?.questions.length ?? 0,
    revision,
    approvedAt: status === 'approved' ? approval?.at : undefined,
  }
}
export function approveSpec(t: Task, revision: string) {
  const current = specStatus(t)
  if (!current.ready) throw Error('系分尚未就绪，请先运行 holla spec check')
  if (current.revision !== revision)
    throw Error('系分版本已变化，请重新展示摘要并确认')
  if (!current.allowed)
    save(receipt(t), JSON.stringify({ revision, at: new Date().toISOString() }))
  return specStatus(t)
}
