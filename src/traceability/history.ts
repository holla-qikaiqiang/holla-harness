import { z } from 'zod'
import { local, read, save } from '../config/index.js'
import type { Task } from '../task/index.js'

const round = z.object({
  at: z.string(),
  snapshot: z.string().optional(),
  deliveryStatus: z.string(),
  repair: z.number().int().nonnegative(),
  problems: z.array(z.string()),
  fixed: z.array(z.string()),
})
const log = z.object({
  revision: z.string().nullable(),
  mode: z.string(),
  runs: z.array(round),
})
type Run = z.infer<typeof round>
const path = (t: Task) =>
  '.harness/local/' + t.id + '/verification-history.json'
export function loopAdvice(runs: Run[]) {
  const last = runs.at(-1)
  if (!last) return 'verify'
  if (last.deliveryStatus.startsWith('READY')) return 'done'
  if (last.repair >= 3) return 'limit'
  if (last.repair >= 2 && !last.fixed.length && !runs.at(-2)?.fixed.length)
    return 'no_progress'
  return 'review'
}
// Self-review completes the same run. It consumes no extra repair round.
export function attachReview(
  task: Task,
  revision: string | null,
  mode: string,
  snapshot: string,
  deliveryStatus: string,
  blockers: string[],
) {
  const raw = read(local(path(task)))
  if (!raw) return
  const history = z.array(log).parse(JSON.parse(raw))
  const runs = history.find(
    (item) => item.mode === mode && item.revision === revision,
  )?.runs
  const last = runs?.at(-1)
  if (!runs || !last || last.snapshot !== snapshot) return
  last.deliveryStatus = deliveryStatus
  last.problems = [
    ...last.problems.filter((key) => !key.startsWith('quality/')),
    ...blockers,
  ]
  save(path(task), JSON.stringify(history, null, 2))
  return { runs: runs.slice(-12), action: loopAdvice(runs) }
}

export function verificationHistory(
  t: Task,
  revision: string | null,
  mode: string,
  repair: boolean,
  snapshot: string,
) {
  const raw = read(local(path(t)))
  const all = raw ? z.array(log).parse(JSON.parse(raw)) : []
  let session = all.find((s) => s.mode === mode && s.revision === revision)
  if (!session) {
    session = { mode, revision, runs: [] }
    all.push(session)
  }
  const runs = session.runs
  const action = loopAdvice(runs)
  const last = runs.at(-1)
  const changedAfterSuccess = action === 'done' && last?.snapshot !== snapshot
  if (repair && (last?.repair ?? 0) >= 3)
    throw Error('已达到三轮修复上限 limit')
  if (repair && action !== 'review' && !changedAfterSuccess)
    throw Error('当前不能再自动修复，请完整复查或人工处理。' + action)
  return (deliveryStatus: string, problems: string[]) => {
    const fixed = repair
      ? last!.problems.filter((key) => !problems.includes(key))
      : []
    runs.push({
      at: new Date().toISOString(),
      deliveryStatus,
      snapshot,
      repair: (last?.repair ?? 0) + (repair ? 1 : 0),
      problems,
      fixed,
    })
    save(path(t), JSON.stringify(all, null, 2))
    return { runs: runs.slice(-12), action: loopAdvice(runs) }
  }
}
