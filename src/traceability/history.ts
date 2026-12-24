import { z } from 'zod'
import { local, read, save } from '../config/index.js'
import type { Task } from '../task/index.js'

const round = z.object({
  at: z.string(),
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
export function verificationHistory(
  t: Task,
  revision: string | null,
  mode: string,
  repair: boolean,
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
  if (repair && action !== 'review')
    throw Error('当前不能再自动修复，请完整复查或人工处理。' + action)
  return (deliveryStatus: string, problems: string[]) => {
    const last = runs.at(-1)
    const fixed = repair
      ? last!.problems.filter((key) => !problems.includes(key))
      : []
    runs.push({
      at: new Date().toISOString(),
      deliveryStatus,
      repair: repair ? last!.repair + 1 : 0,
      problems,
      fixed,
    })
    save(path(t), JSON.stringify(all, null, 2))
    return { runs: runs.slice(-12), action: loopAdvice(runs) }
  }
}
