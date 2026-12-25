import { lstatSync, readFileSync } from 'node:fs'
import { dirname, extname } from 'node:path'
import { z } from 'zod'
import { config, local, read, save } from '../config/index.js'
import { localeReview } from '../verification/i18n.js'
import { git } from '../git/command.js'
import type { Task } from '../task/index.js'
import type { Check } from '../verification/index.js'
import type { Trace } from '../traceability/index.js'

type Change = {
  path: string
  change: 'added' | 'modified' | 'deleted'
  insertions: number | null
  deletions: number | null
}

function untrackedLines(path: string) {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat?.isFile() || stat.size > 8 * 1024 * 1024) return null
  const bytes = readFileSync(path)
  if (bytes.includes(0)) return null
  let lines = bytes.length && bytes.at(-1) !== 10 ? 1 : 0
  for (const byte of bytes) if (byte === 10) lines++
  return lines
}

// Count the net change once, including files edited again after staging.
function changes(base: string) {
  const diff = (format: string) =>
    git(
      'diff',
      '--no-ext-diff',
      '--no-textconv',
      '--no-renames',
      format,
      '-z',
      base,
      '--',
    ).split('\0')
  const names = diff('--name-status')
  const files = new Map<string, Change>()
  for (let i = 0; i + 1 < names.length; i += 2) {
    const path = names[i + 1]
    if (path.startsWith('.harness/')) continue
    const change =
      names[i] === 'A' ? 'added' : names[i] === 'D' ? 'deleted' : 'modified'
    files.set(path, { path, change, insertions: null, deletions: null })
  }
  for (const entry of diff('--numstat')) {
    const [added, deleted, ...parts] = entry.split('\t')
    const file = files.get(parts.join('\t'))
    if (!file || added === '-') continue
    file.insertions = Number(added)
    file.deletions = Number(deleted)
  }
  for (const path of git(
    'ls-files',
    '--others',
    '--exclude-standard',
    '-z',
  ).split('\0')) {
    if (!path || path.startsWith('.harness/')) continue
    const replaced = files.get(path)
    files.set(path, {
      path,
      change: replaced ? 'modified' : 'added',
      insertions: untrackedLines(path),
      deletions: replaced ? replaced.deletions : 0,
    })
  }
  return [...files.values()].map((file) => ({
    ...file,
    module: dirname(file.path),
    type: extname(file.path).slice(1) || 'other',
  }))
}

const note = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .regex(/^[^\r\n]+$/)
const review = z.strictObject({
  snapshot: z.string().regex(/^[a-f0-9]{64}$/),
  i18n: localeReview.optional(),
  scope: z.array(note).min(1).max(50),
  improvements: z.array(note).max(50),
  findings: z
    .array(
      z.strictObject({
        level: z.enum(['BLOCKER', 'WARNING', 'INFO']),
        file: z.string().min(1),
        line: z.number().int().positive(),
        problem: note,
        impact: note,
        suggestion: note,
      }),
    )
    .max(100),
})
const stored = review.extend({ at: z.iso.datetime() })
const reviewPath = (t: Task) => '.harness/local/' + t.id + '/quality.json'

function parseReview(raw: string, saved: boolean) {
  try {
    return (saved ? stored : review).parse(JSON.parse(raw))
  } catch {
    throw Error('自审记录格式无效，请按 simplify 指南提供脱敏 JSON')
  }
}

export function readReview(t: Task, snapshot: string) {
  const raw = read(local(reviewPath(t)))
  if (!raw)
    return {
      status: 'unreviewed',
      label: '未评审',
      i18n: undefined,
      findings: [],
    }
  const record = parseReview(raw, true)
  if (record.snapshot !== snapshot)
    return { status: 'stale', label: '已过期', i18n: undefined, findings: [] }
  return { ...record, status: 'reviewed', label: '已评审' }
}

export function qualityBlockers(assessment: Quality) {
  return assessment.review.findings
    .filter((finding) => finding.level === 'BLOCKER')
    .map((finding) => 'quality/' + finding.file + '#' + finding.line)
}

export function recordQuality(t: Task, snapshot: string, input: string) {
  const record = parseReview(input, false)
  if (record.snapshot !== snapshot)
    throw Error('自审快照已过期，请重新运行 quality')
  const paths = new Set(changes(t.revision).map((file) => file.path))
  if (record.findings.some((f) => !paths.has(f.file)))
    throw Error('自审问题必须定位到本次变更文件')
  save(
    reviewPath(t),
    JSON.stringify({ ...record, at: new Date().toISOString() }, null, 2),
  )
}

export function quality(
  t: Task,
  snapshot: string,
  scripts: Check[] = [],
  tracking?: Trace,
) {
  const c = config()
  const files = changes(t.revision)
  const totals = {
    added: 0,
    modified: 0,
    deleted: 0,
    insertions: 0,
    deletions: 0,
    uncounted: 0,
  }
  for (const file of files) {
    totals[file.change]++
    totals.insertions += file.insertions ?? 0
    totals.deletions += file.deletions ?? 0
    if (file.insertions === null || file.deletions === null) totals.uncounted++
  }
  return {
    snapshot,
    base: t.revision,
    files,
    totals,
    project: c.project,
    confirmedConventions: Object.keys(c.conventions?.confirmed ?? {}),
    checks: c.verify.scripts.map((id) => ({
      id,
      status: scripts.find((item) => item.id === id)?.status ?? 'unverified',
    })),
    rules: tracking?.rows.map(({ id, files }) => ({ id, files })) ?? [],
    review: readReview(t, snapshot),
  }
}
export type Quality = ReturnType<typeof quality>
