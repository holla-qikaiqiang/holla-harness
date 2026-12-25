import { locale } from '../verification/i18n.js'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import { z } from 'zod'
import {
  target,
  type Target,
  idSchema,
  local,
  read,
  save,
} from '../config/index.js'
import type { Task } from '../task/index.js'
import type { Check } from '../verification/index.js'

const text = z.string().trim().min(1)
const rule = z.object({
  id: idSchema,
  title: text,
  source: text,
  priority: z.enum(['critical', 'normal']).default('normal'),
})
const targets = z
  .array(target)
  .min(1)
  .max(2)
  .refine((values) => new Set(values).size === values.length)
const design = z.strictObject({
  provider: z.enum(['figma', 'zeplin', 'offline']).optional(),
  source: z.enum(['reference', 'specs', 'inferred', 'missing']),
  required: z.boolean().optional(),
})
export type Design = z.infer<typeof design>

export const criteria = z.object({
  title: text,
  targets: targets.optional(),
  designs: z
    .partialRecord(target, design.extend({ caseId: idSchema.optional() }))
    .optional(),
  rules: z.array(rule).optional(),
  cases: z.array(
    z.object({
      id: idSchema,
      title: text,
      expected: text.optional(),
      rules: z.array(idSchema).optional(),
      targets: targets.optional(),
      widths: z.array(z.int().positive().max(8192)).min(1).max(12).optional(),
      kind: z.enum(['layout', 'interaction', 'functional', 'spec']).optional(),
      design: z
        .union([
          design,
          z
            .partialRecord(target, design)
            .refine((x) => Object.keys(x).length > 0),
        ])
        .optional(),
      fallbackKeys: z.array(text).min(1).optional(),
      locales: z.array(locale).min(1).optional(),
      manual: z.boolean().optional(),
      real: z.boolean().optional(),
    }),
  ),
})
export type Criteria = z.infer<typeof criteria>

export function ruleErrors(
  doc: Criteria,
  required = false,
  stage: 'spec' | 'verify' = 'spec',
) {
  const errors: string[] = []
  const rules = doc.rules ?? []
  if (!rules.length && (required || doc.rules))
    errors.push('需要至少一条业务规则')
  if (new Set(rules.map((r) => r.id.toLowerCase())).size !== rules.length)
    errors.push('业务规则编号重复')
  const covered = new Set<string>()
  for (const device of doc.targets ?? []) {
    const cases = doc.cases.filter(
      (c) => !c.targets || c.targets.includes(device),
    )
    if (stage === 'spec' && !cases.length) errors.push(device + ' 缺少验收用例')
    const reference = doc.designs?.[device]?.caseId
    const selected = cases.find((c) => c.id === reference)
    if (reference && !selected) errors.push(device + ' 的设计对照用例无效')
  }
  for (const key of Object.keys(doc.designs ?? {})) {
    if (!doc.targets?.includes(target.parse(key)))
      errors.push('设计稿超出任务范围 ' + key)
  }
  for (const c of doc.cases) {
    if (c.targets?.some((device) => !doc.targets?.includes(device)))
      errors.push(c.id + ' 验收端超出任务 targets')
    if (c.design) {
      const scope = c.targets ?? doc.targets
      if (
        !scope ||
        (!('source' in c.design) &&
          Object.keys(c.design).some(
            (key) => !scope.includes(target.parse(key)),
          ))
      )
        errors.push(c.id + ' 设计来源超出用例验收端')
    }
    if (c.widths && (!doc.targets || c.manual))
      errors.push(c.id + ' 附加宽度仅适用于分端浏览器用例')
    if (c.fallbackKeys && !c.locales)
      errors.push(c.id + ' 缺少回退验收语言 locales')
    if (doc.rules && !c.rules?.length) errors.push(c.id + ' 缺少关联规则')
    for (const id of c.rules ?? []) {
      if (!rules.some((r) => r.id === id))
        errors.push(c.id + ' 引用了未知规则 ' + id)
      covered.add(id)
    }
    if (
      doc.rules &&
      /^(检查|测试|验证|TODO|TBD|待定|待确认|待补充|未填写|[?？-]+)$/i.test(
        c.expected ?? c.title,
      )
    )
      errors.push(c.id + ' 缺少预期结果')
  }
  for (const r of rules)
    if (r.priority === 'critical' && !covered.has(r.id))
      errors.push(r.id + ' 关键规则缺少验收用例')
  return errors
}

const mapping = z.object({
  revision: text.nullable(),
  rules: z.record(idSchema, z.array(text)),
})
const fileFor = (t: Task, name: string) => '.harness/local/' + t.id + '/' + name
export const mappingPath = (t: Task) => fileFor(t, 'implementation.json')
function existingFile(path: string) {
  if (
    path.startsWith('/') ||
    path.includes('\\') ||
    path
      .split('/')
      .some(
        (x) =>
          !x ||
          x === '.' ||
          x === '..' ||
          x === '.git' ||
          x === '.harness' ||
          x.startsWith('.env'),
      )
  )
    return false
  try {
    return !!lstatSync(local(path), { throwIfNoEntry: false })?.isFile()
  } catch {
    return false
  }
}

export function trace(
  t: Task,
  doc: Criteria,
  revision: string | null,
  checks: Check[] = [],
) {
  if (!doc.rules?.length) return null
  const raw = read(local(mappingPath(t)))
  let map: z.infer<typeof mapping> | null = null
  if (raw) {
    try {
      map = mapping.parse(JSON.parse(raw))
    } catch {
      throw Error(
        '请检查 implementation.json 的 revision、rules 和实现文件列表',
      )
    }
  }
  if (map?.revision === revision) {
    const ids = new Set(doc.rules.map((rule) => rule.id))
    const unknown = Object.keys(map.rules).filter((id) => !ids.has(id))
    if (unknown.length)
      throw Error('implementation.json 包含未知规则 ' + unknown.join('、'))
  }
  const rows = doc.rules.map((rule) => {
    const candidates =
      map?.revision === revision && Object.hasOwn(map.rules, rule.id)
        ? map.rules[rule.id]
        : []
    const files = candidates.filter(existingFile)
    const cases = doc.cases
      .filter((c) => c.rules?.includes(rule.id))
      .map((c) => c.id)
    const results = cases.flatMap((id) => {
      const item = doc.cases.find((c) => c.id === id)!
      const expected = item.targets ?? doc.targets ?? [undefined]
      return expected.flatMap((device) => {
        const runs = checks.filter(
          (check) => check.id === id && check.target === device,
        )
        return runs.length ? runs.map((run) => run.status) : ['skipped']
      })
    })
    const verified = !!cases.length && results.every((s) => s === 'pass')
    const status = verified
      ? 'pass'
      : results.includes('fail')
        ? 'fail'
        : results.includes('blocked')
          ? 'blocked'
          : 'incomplete'
    return {
      ...rule,
      files,
      cases,
      implemented: files.length > 0 && files.length === candidates.length,
      verified,
      status,
    }
  })
  const metric = (count: number) => ({
    count,
    total: rows.length,
    percent: Math.round((count / rows.length) * 10000) / 100,
  })
  return {
    rows,
    coverage: {
      design: metric(rows.filter((r) => r.cases.length).length),
      implementation: metric(rows.filter((r) => r.implemented).length),
      verification: metric(rows.filter((r) => r.verified).length),
    },
  }
}

export type Trace = ReturnType<typeof trace>
export function delivery(
  status: string,
  tracking: Trace,
  findings: { level: string }[],
  localeStatus?: string,
  responsiveStatus?: string,
) {
  if (status === 'stale') return 'STALE'
  if (
    responsiveStatus === 'blocked' ||
    localeStatus === 'blocked' ||
    ['blocked', 'fail'].includes(status) ||
    findings.some((x) => x.level === 'BLOCKER') ||
    tracking?.rows.some((r) => r.status === 'fail' || r.status === 'blocked')
  )
    return 'BLOCKED'
  if (
    responsiveStatus === 'incomplete' ||
    localeStatus === 'incomplete' ||
    status !== 'pass' ||
    tracking?.rows.some((r) => !r.implemented || !r.verified)
  )
    return 'INCOMPLETE'
  return responsiveStatus === 'warning' ||
    localeStatus === 'warning' ||
    findings.some((x) => x.level === 'WARNING')
    ? 'READY_WITH_WARNINGS'
    : 'READY'
}

const filename = z.string().regex(/^[a-zA-Z0-9][\w.-]{0,119}$/)
const evidence = z.object({
  snapshot: text,
  mode: z.enum(['mock', 'real']),
  status: z.enum(['pass', 'fail']),
  file: filename,
  digest: text,
  at: text,
})
function evidenceHash(t: Task, file: string) {
  const path = local(fileFor(t, 'evidence/' + filename.parse(file)))
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat?.isFile() || !stat.size || !readFileSync(path, 'utf8').trim())
    throw Error('请提供非空的本地脱敏证据文件')
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}
function recordPath(t: Task, id: string, mode: string, device?: Target) {
  const folder = device ? target.parse(device) + '/' : ''
  return fileFor(
    t,
    'manual/' + mode + '/' + folder + idSchema.parse(id) + '.json',
  )
}
export function recordManual(
  t: Task,
  doc: Criteria,
  snapshot: string,
  opts: {
    case: string
    result: string
    file: string
    real?: boolean
    target?: Target
  },
) {
  const item = doc.cases.find((c) => c.id === opts.case)
  if (!item?.manual || (item.real && !opts.real))
    throw Error('需要匹配的人工验收项及验收模式')
  const allowed = item.targets ?? doc.targets
  if (
    allowed
      ? !opts.target ||
        !doc.targets?.includes(opts.target) ||
        !allowed.includes(opts.target)
      : opts.target
  )
    throw Error('请按用例范围指定 --target mobile 或 desktop，旧用例不指定端')
  const data = evidence.parse({
    snapshot,
    status: opts.result,
    mode: opts.real ? 'real' : 'mock',
    file: opts.file,
    digest: evidenceHash(t, opts.file),
    at: new Date().toISOString(),
  })
  if (opts.target) {
    const other = opts.target === 'mobile' ? 'desktop' : 'mobile'
    const previous = manualCheck(t, item.id, snapshot, data.mode, other)
    if (previous?.digest === data.digest)
      throw Error('不同端不能复用同一份人工证据')
  }
  save(recordPath(t, item.id, data.mode, opts.target), JSON.stringify(data))
  return {
    id: item.id,
    target: opts.target,
    status: data.status,
    mode: data.mode,
    at: data.at,
  }
}
export function manualCheck(
  t: Task,
  id: string,
  snapshot: string,
  mode: string,
  device?: Target,
) {
  try {
    const item = evidence.parse(
      JSON.parse(read(local(recordPath(t, id, mode, device)))),
    )
    if (
      item.snapshot === snapshot &&
      item.mode === mode &&
      item.digest === evidenceHash(t, item.file)
    )
      return item
  } catch {
    /* absent, malformed or removed evidence never passes */
  }
  return null
}

export function evidenceChanged(
  t: Task,
  last: { mode: string; snapshot: string; checks: Check[] },
) {
  return last.checks.some((item) => {
    if (item.imageDigest && item.image) {
      try {
        const file = local('.harness/reports/' + t.id + '/' + item.image)
        if (
          createHash('sha256').update(readFileSync(file)).digest('hex') !==
          item.imageDigest
        )
          return true
      } catch {
        return true
      }
    }
    if (!item.evidence) return false
    const actual = manualCheck(
      t,
      item.id,
      last.snapshot,
      last.mode,
      item.target,
    )
    return (
      !actual ||
      actual.digest !== item.evidence.digest ||
      actual.status !== item.status ||
      actual.at !== item.evidence.at
    )
  })
}
