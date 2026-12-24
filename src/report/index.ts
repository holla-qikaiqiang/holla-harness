import type { Targets } from '../git/environments.js'
import { read, save, template, local } from '../config/index.js'
import { current, output, snapshot, type Task } from '../task/index.js'
import type { Check } from '../verification/index.js'

type Result = {
  snapshot: string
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
const count = (items: Check[]) =>
  items.filter((x) => x.status === 'pass').length + '/' + items.length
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
  const stale = data.snapshot !== snapshot()
  const summary = {
    stale,
    spec: data.spec,
    status: stale ? 'stale' : data.status,
    mode: data.mode,
    checks: count(data.checks),
    scripts: count(data.scripts),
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
        rows,
        image,
        summary,
        other,
        peer,
        peerLabel: peer
          ? peer.snapshot === data.snapshot
            ? labels[peer.status as keyof typeof labels]
            : '代码版本不同'
          : '',
        label: stale
          ? '代码、分支或系分已变化，请重新验收'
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
