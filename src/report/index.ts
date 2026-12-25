import { summarizeTargets, countCases } from '../verification/responsive.js'
import type { references } from '../verification/design.js'
import { attachReview } from '../traceability/history.js'
import {
  quality,
  qualityBlockers,
  readReview,
  type Quality,
} from '../quality/index.js'
import { delivery, evidenceChanged, type Trace } from '../traceability/index.js'
import type { Finding } from '../release-check/index.js'
import type { Targets } from '../git/environments.js'
import { read, save, template, local } from '../config/index.js'
import { current, output, snapshot, type Task } from '../task/index.js'
import type { Check } from '../verification/index.js'

type Result = {
  designs?: ReturnType<typeof references>
  responsive?: ReturnType<typeof summarizeTargets>['responsive']
  i18n?: ReturnType<typeof summarizeTargets>['i18n']
  quality?: Quality
  snapshot: string
  verifiedDeliveryStatus?: string
  deliveryStatus?: string
  tracking?: Trace
  findings?: Finding[]
  loop?: { action: string; runs: unknown[] }
  spec?: { status: string; revision: string | null; approvedAt?: string }
  task: Task
  status: string
  checks: Check[]
  scripts: Check[]
  mode: string
  at: string
  changes: string[]
  targets: Targets
}
export function render(data: Result, archive = false) {
  const out = output(data.task.id)
  const path = out + (archive ? '/' + data.mode + '.html' : '/index.html')
  const labels = {
    pass: '通过',
    fail: '失败',
    skipped: '跳过',
    blocked: '阻塞',
    incomplete: '未完成',
  }
  const rows = [...data.checks, ...data.scripts].map((x) => ({
    ...x,
    label: labels[x.status],
  }))
  const image = data.checks.find((x) => x.image)?.image
  const revision = snapshot()
  const changed = data.snapshot !== revision
  const stale = changed || evidenceChanged(data.task, data)
  const findings = data.findings ?? []
  // Never attach a new review to evidence from another code revision.
  let assessment = data.quality
  if (!changed) {
    assessment = assessment
      ? { ...assessment, review: readReview(data.task, revision) }
      : quality(data.task, revision, data.scripts, data.tracking)
  } else if (assessment && assessment.review.status !== 'unreviewed') {
    assessment = {
      ...assessment,
      review: {
        status: 'stale',
        label: '已过期',
        i18n: undefined,
        findings: [],
      },
    }
  }
  const { i18n, responsive } = summarizeTargets(
    data.checks,
    data.designs,
    assessment?.review.i18n,
    stale,
  )
  if (stale && data.i18n && data.i18n.status !== 'untracked') {
    i18n.status = 'stale'
    i18n.label = '已过期'
  }
  const verifiedDeliveryStatus = changed
    ? (data.verifiedDeliveryStatus ??
      data.deliveryStatus ??
      delivery(data.status, null, []))
    : delivery(
        data.status,
        data.tracking ?? null,
        [...findings, ...(assessment?.review.findings ?? [])],
        i18n.status,
        responsive?.status,
      )
  const deliveryStatus = stale ? 'STALE' : verifiedDeliveryStatus
  // A previous branch retains its original evidence after a local rename.
  if (
    !archive &&
    (data.deliveryStatus !== deliveryStatus ||
      data.i18n?.status !== i18n.status ||
      JSON.stringify(assessment?.review) !==
        JSON.stringify(data.quality?.review)) &&
    data.task.branch === current().branch
  ) {
    if (!stale && assessment && data.loop) {
      data.loop =
        attachReview(
          data.task,
          data.spec?.revision ?? null,
          data.mode,
          revision,
          deliveryStatus,
          i18n.status === 'incomplete'
            ? [...qualityBlockers(assessment), 'quality/i18n']
            : qualityBlockers(assessment),
        ) ?? data.loop
    }
    const json = JSON.stringify(
      {
        ...data,
        quality: assessment,
        i18n,
        responsive,
        verifiedDeliveryStatus,
        deliveryStatus,
      },
      null,
      2,
    )
    save(out + '/result.json', json)
    save(out + '/' + data.mode + '/result.json', json)
  }
  const summary = {
    quality: assessment,
    i18n,
    responsive,
    stale,
    deliveryStatus,
    tracking: data.tracking ?? null,
    coverage: data.tracking?.coverage ?? null,
    findings,
    loop: data.loop,
    spec: data.spec,
    status: stale ? 'stale' : data.status,
    mode: data.mode,
    checks: countCases(data.checks),
    scripts: countCases(data.scripts),
    path: local(path),
    at: data.at,
  }
  const other = data.mode === 'mock' ? 'real' : 'mock'
  const old = read(local(out + '/' + other + '/result.json'))
  const peer = old ? JSON.parse(old) : null
  save(
    path,
    template(
      'report/index.html',
      {
        ...data,
        quality: assessment,
        i18n,
        responsive,
        deliveryStatus,
        findings,
        readiness:
          deliveryStatus === 'READY'
            ? 'pass'
            : deliveryStatus === 'BLOCKED'
              ? 'blocked'
              : 'warning',
        coverage: data.tracking?.coverage,
        rows,
        image,
        summary,
        other,
        peer,
        peerLabel: peer
          ? !stale &&
            peer.snapshot === data.snapshot &&
            !evidenceChanged(data.task, peer)
            ? labels[peer.status as keyof typeof labels]
            : '版本或证据不同'
          : '',
        label: stale
          ? '代码、分支、系分或证据已变化，请重新验收'
          : labels[data.status as keyof typeof labels],
        mock: data.mode === 'mock',
      },
      true,
    ),
  )
  if (!archive) save(out + '/' + data.mode + '.html', read(local(path)))
  return summary
}
export function report() {
  const t = current()
  const raw = read(local(output(t.id) + '/result.json'))
  if (!raw) throw Error('尚无验收记录，请执行 verify')
  const data = JSON.parse(raw)
  if (
    (data.task.branch !== t.branch &&
      !t.previousBranches?.includes(data.task.branch)) ||
    data.task.id !== t.id
  )
    throw Error('验收任务不匹配')
  return render(data)
}
