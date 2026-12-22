import { personal, scope } from '../config/scope.js'
import { createHash } from 'node:crypto'
import {
  existsSync,
  readdirSync,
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
import { branch, optionalGit, changed, git } from '../git/command.js'
import { createIssue } from '../git/issue.js'
import { switchTask, type Options } from '../git/index.js'

const task = z.object({
  id: idSchema,
  branch: z.string(),
  type: taskType,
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
export function start(
  id: string | undefined,
  opts: Options & { createIssue?: string; body?: string },
) {
  if (opts.createIssue !== undefined) {
    if (opts.type !== 'technical' || id || opts.current || opts.slug)
      throw Error(
        '新建 Issue 仅适用于 --type technical，不要同时指定编号、当前分支或短名',
      )
    const issue = createIssue(opts.createIssue, opts.body ?? '')
    try {
      return startBranch(issue.number, opts, issue.link)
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
  return startBranch(id, opts)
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
    opts,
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
  for (const file of [
    'requirement.md',
    'design.md',
    'api.md',
    'plan.md',
    'acceptance.yaml',
  ]) {
    const p = dir(id) + '/' + file
    if (!existsSync(local(p))) save(p, template('task/' + file, info))
  }
  save(state + '/' + id + '.json', JSON.stringify(info))
  return {
    task: info,
    mode: result.mode,
    path: personal ? local(dir(id)) : dir(id),
  }
}
export function status() {
  const c = config(),
    name = branch(),
    t = entries().find((x) => x.branch === name)
  const path = t ? output(t.id) + '/result.json' : ''
  const last = path && read(local(path))
  return {
    ...scope(),
    branch: name,
    task: t ?? null,
    changes: changed().split('\n').filter(Boolean),
    targets: c.git.environments,
    lastVerification: last
      ? {
          at: JSON.parse(last).at,
          result: JSON.parse(last).status,
          stale: JSON.parse(last).snapshot !== snapshot(),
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
  if (personal) {
    const t = current()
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
  return hash.digest('hex')
}
