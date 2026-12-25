import { readReview } from '../quality/index.js'
import { personal, scope } from '../config/scope.js'
import { createHash } from 'node:crypto'
import {
  existsSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
  lstatSync,
  readFileSync,
  readlinkSync,
} from 'node:fs'
import { z } from 'zod'
import {
  config,
  idSchema,
  local,
  read,
  save,
  taskType,
  template,
  protectedRefs,
} from '../config/index.js'
import { branch, optionalGit, changed, git, rootCheck } from '../git/command.js'
import { parse } from 'yaml'
import {
  delivery,
  criteria,
  type Criteria,
  trace,
  mappingPath,
  evidenceChanged,
} from '../traceability/index.js'
import { initSpec, needsSpec, specStatus } from '../spec/index.js'
import { createIssue } from '../git/issue.js'
import { prepareProject, type ProjectOptions } from '../init/index.js'
import { semanticSlug, switchTask, type Options } from '../git/index.js'

const task = z.object({
  id: idSchema,
  branch: z.string(),
  type: taskType,
  specRequired: z.boolean().optional(),
  tracking: z.boolean().optional(),
  previousBranches: z.array(z.string()).optional(),
  issueUrl: z.url().optional(),
  base: z.string(),
  revision: z.string().regex(/^[a-f0-9]{40,64}$/),
})
export type Task = z.infer<typeof task>
export const dir = (id: string) => '.harness/tasks/' + idSchema.parse(id)
export const output = (id: string) => '.harness/reports/' + idSchema.parse(id)
const state = '.harness/local/branches'
function entries() {
  if (!existsSync(local(state))) return []
  return readdirSync(local(state))
    .filter((x) => x.endsWith('.json'))
    .map((x) => task.parse(JSON.parse(read(local(state + '/' + x)))))
}
export function current() {
  const name = branch(),
    active = entries().find((x) => x.branch === name)
  if (!active || protectedRefs(config()).includes(name))
    throw Error('请先运行 holla start 建立或恢复当前任务')
  return active
}
export async function start(
  id: string | undefined,
  opts: Options & ProjectOptions & { createIssue?: string; body?: string },
) {
  if (opts.createIssue !== undefined) {
    if (opts.type !== 'technical' || id || opts.current || opts.slug)
      throw Error(
        '新建 Issue 仅适用于 --type technical，不要同时指定编号、当前分支或短名',
      )
    const project = await prepareProject(opts)
    const issue = createIssue(opts.createIssue, opts.body ?? '')
    try {
      return { ...project, ...startBranch(issue.number, opts, issue.link) }
    } catch (e) {
      throw Error(
        '已创建 ' +
          issue.link +
          '，请复用 holla start ' +
          issue.number +
          ' --type technical。' +
          (e instanceof Error ? e.message : String(e)),
      )
    }
  }
  if (!id || opts.body !== undefined)
    throw Error(
      '请提供任务编号，或使用 --type technical --create-issue <标题> --body <说明>',
    )
  idSchema.parse(id)
  taskType.parse(opts.type ?? 'feature')
  const project = await prepareProject(opts)
  return { ...project, ...startBranch(id, opts) }
}
function startBranch(id: string, opts: Options, issueUrl?: string) {
  idSchema.parse(id)
  const c = config(),
    known = entries(),
    prev = known.find((t) => t.id === id)
  if (
    prev &&
    ((opts.type && prev.type !== opts.type) ||
      (opts.current && prev.branch !== branch()))
  )
    throw Error('已有同 ID 任务 ' + prev.branch)
  const result = switchTask(
    id,
    { ...opts, type: prev?.type ?? opts.type },
    prev?.branch,
    known.filter((t) => t.id !== id).map((t) => t.branch),
  )
  const from = opts.localBase ?? c.git.remote + '/' + c.git.base
  const base =
    optionalGit('merge-base', from, 'HEAD') || optionalGit('rev-parse', 'HEAD')
  const info =
    prev ??
    task.parse({
      id,
      type: opts.type ?? 'feature',
      issueUrl,
      branch: result.name,
      base: from,
      revision: base,
    })
  config()
  if (
    !prev &&
    !existsSync(local(dir(id) + '/acceptance.yaml')) &&
    (opts.spec || needsSpec(info))
  )
    info.tracking = true
  for (const file of [
    'requirement.md',
    'design.md',
    'api.md',
    'plan.md',
    'acceptance.yaml',
  ]) {
    const p = dir(id) + '/' + file
    if (!existsSync(local(p)))
      save(
        p,
        template('task/' + file, {
          ...info,
          responsive: ['feature', 'ui'].includes(info.type),
        }),
      )
  }
  if (opts.spec || needsSpec(info)) {
    info.specRequired = true
    initSpec(info)
  }
  save(state + '/' + id + '.json', JSON.stringify(info))
  return {
    task: info,
    spec: specStatus(info),
    mode: result.mode,
    path: personal ? local(dir(id)) : dir(id),
  }
}
export function enableSpec() {
  const t = current()
  if (!needsSpec(t)) t.tracking = true
  initSpec(t)
  save(
    state + '/' + t.id + '.json',
    JSON.stringify({ ...t, specRequired: true }),
  )
  return specStatus(t)
}

export function status(revisionForTask?: string) {
  const c = config(),
    name = branch(),
    t = entries().find((x) => x.branch === name)
  const path = t ? output(t.id) + '/result.json' : ''
  const raw = path && read(local(path))
  const last = raw ? JSON.parse(raw) : null
  const revision = t && (revisionForTask ?? snapshot())
  const stale =
    last && t && (last.snapshot !== revision || evidenceChanged(t, last))
  const spec = t ? specStatus(t) : null
  let tracking = null
  if (t && spec) {
    try {
      const doc = criteria.parse(
        parse(read(local(dir(t.id) + '/acceptance.yaml'))),
      )
      tracking = trace(t, doc, spec.revision, stale ? [] : last?.checks)
    } catch {
      /* spec.errors carries invalid draft diagnostics */
    }
  }
  return {
    ...scope(),
    branch: name,
    task: t ?? null,
    spec,
    tracking,
    responsive:
      stale && last?.responsive
        ? { status: 'stale' }
        : (last?.responsive ?? null),
    i18n: stale
      ? { status: 'stale', label: '已过期' }
      : (last?.i18n ?? { status: 'untracked', label: '未统计' }),
    review: t && revision ? readReview(t, revision) : null,
    coverage: tracking?.coverage ?? null,
    deliveryStatus: stale
      ? 'STALE'
      : spec && !spec.allowed
        ? 'BLOCKED'
        : (last?.verifiedDeliveryStatus ??
          last?.deliveryStatus ??
          delivery(last?.status, null, [])),
    changes: changed().split('\n').filter(Boolean),
    targets: c.git.environments,
    loop: last?.loop ?? null,
    lastVerification: last
      ? {
          at: last.at,
          result: last.status,
          stale,
        }
      : null,
  }
}
export function changeList(t: Task) {
  const files = [
    ...optionalGit('diff', '--name-only', t.revision, '--').split('\n'),
    ...optionalGit('ls-files', '--others', '--exclude-standard').split('\n'),
  ]
  return [...new Set(files.filter(Boolean))]
}

// Include untracked source files as well as edits on top of HEAD.
export function snapshot() {
  const hash = createHash('sha256').update(git('rev-parse', 'HEAD'))
  const files = [
    ...git('diff', '--name-only', '-z', 'HEAD', '--').split('\0'),
    ...git('ls-files', '-z', '--others', '--exclude-standard').split('\0'),
  ]
  for (const file of files.filter(Boolean).sort()) {
    const stat = lstatSync(file, { throwIfNoEntry: false })
    hash.update(JSON.stringify([file, stat?.mode, stat?.size]))
    if (stat?.isFile()) hash.update(readFileSync(file))
    if (stat?.isSymbolicLink()) hash.update(readlinkSync(file))
  }
  const t = current()
  const spec = specStatus(t)
  hash.update(JSON.stringify([t.branch, spec.revision, spec.status]))
  const mapping = read(local(mappingPath(t)))
  if (mapping) hash.update(mapping)
  if (personal) {
    for (const file of [
      'config.yaml',
      'tasks/' + t.id + '/acceptance.yaml',
      'tasks/' + t.id + '/cases.mjs',
      'local/' + t.id + '/design.png',
    ]) {
      const path = local('.harness/' + file)
      if (existsSync(path)) hash.update(file).update(readFileSync(path))
    }
  }
  for (const target of ['mobile', 'desktop']) {
    const file = '.harness/local/' + t.id + '/design/' + target + '.png'
    if (existsSync(local(file)))
      hash.update(file).update(readFileSync(local(file)))
  }
  // Approved tasks already include design.md in the spec revision. Avoid
  // invalidating legacy personal snapshots that predate provider metadata.
  if (personal && !spec.revision) {
    const raw = read(local(dir(t.id) + '/acceptance.yaml'))
    let doc: Criteria | undefined
    try {
      doc = criteria.safeParse(parse(raw)).data
    } catch {
      /* Draft YAML is already included in the snapshot. */
    }
    if (
      doc &&
      (doc.cases.some((c) => c.design || c.kind === 'spec') ||
        Object.values(doc.designs ?? {}).some(
          (d) => d?.provider || d?.source === 'specs',
        ))
    )
      hash.update(read(local(dir(t.id) + '/design.md')))
  }
  const designRoot = '.harness/local/' + t.id + '/design/'
  for (const device of ['mobile', 'desktop']) {
    const directory = local(designRoot + device)
    if (!existsSync(directory)) continue
    for (const name of readdirSync(directory).sort()) {
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]*\.png$/.test(name)) continue
      const file = designRoot + device + '/' + name
      hash.update(file).update(readFileSync(local(file)))
    }
  }
  return hash.digest('hex')
}

// A local rename keeps the index, working tree, upstream and previous evidence intact.
export function renameBranch(slug: string, dryRun = false) {
  rootCheck()
  const t = current(),
    from = t.branch
  if (
    t.type === 'technical' ||
    !/^(feature|fix|refactor|hotfix)\/[^/]+$/.test(from)
  )
    throw Error('仅支持当前任务的标准业务分支改名')
  const to = from.split('/')[0] + '/' + semanticSlug(slug)
  const c = config()
  if (protectedRefs(c).includes(to)) throw Error('不能使用保护分支')
  git('check-ref-format', '--branch', to)
  const refs = git(
    'for-each-ref',
    '--format=%(refname)',
    'refs/heads',
    'refs/remotes',
  ).split('\n')
  if (
    entries().some((e) => e.branch === to) ||
    refs.some(
      (ref) =>
        ref === 'refs/heads/' + to ||
        ref.replace(/^refs\/remotes\/[^/]+\//, '') === to,
    )
  )
    throw Error('目标分支已存在或关联其他任务')
  const worktrees = git('worktree', 'list', '--porcelain', '-z').split('\0')
  if (
    worktrees.filter((line) => line === 'branch refs/heads/' + from).length !==
      1 ||
    worktrees.includes('branch refs/heads/' + to)
  )
    throw Error('请检查其他工作树的分支占用')
  const upstream = git(
    'for-each-ref',
    '--format=%(upstream:short)',
    'refs/heads/' + from,
  )
  const result = {
    dryRun,
    from,
    to,
    upstream: upstream || null,
    notice: '仅本地改名，保留原跟踪关系。请手动核对远端分支和 PR，重新验收。',
  }
  if (dryRun) return result
  const file = local(state + '/' + t.id + '.json')
  const next = {
    ...t,
    branch: to,
    previousBranches: [...new Set([...(t.previousBranches ?? []), from])],
  }
  const tmp = file + '.rename'
  writeFileSync(tmp, JSON.stringify(next), { flag: 'wx' })
  try {
    if (branch() !== from) throw Error('当前分支已改变')
    git('branch', '-m', from, to)
    try {
      renameSync(tmp, file)
    } catch (error) {
      git('branch', '-m', to, from)
      throw error
    }
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp)
  }
  return result
}
