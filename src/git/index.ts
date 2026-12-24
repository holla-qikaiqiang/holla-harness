import { personal } from '../config/scope.js'
import {
  configFile,
  config,
  protectedRefs,
  idSchema,
  taskType,
} from '../config/index.js'
import { git, optionalGit, changed, branch, rootCheck } from './command.js'

export function semanticSlug(value: string) {
  const slug = idSchema.parse(value).toLowerCase().replaceAll('_', '-')
  if (
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug) ||
    /^(?:issue-?\d+|[a-z]+-\d+)$/.test(slug)
  )
    throw Error('请以 --slug upgrade-im 提供语义化分支短名')
  return slug
}

export type Options = {
  type?: string
  slug?: string
  spec?: boolean
  current?: boolean
  localBase?: string
}
export function switchTask(
  id: string,
  opts: Options,
  previous?: string,
  occupied: string[] = [],
) {
  rootCheck()
  const c = config(),
    g = c.git,
    start = branch()
  if (!start) throw Error('请先切换到本地分支')
  if (g.requireIssue && !/^\d+$/.test(id))
    throw Error('该项目要求数字 Issue 编号')
  const type = taskType.parse(opts.type ?? 'feature')
  if (type === 'technical') {
    if (!/^[1-9]\d*$/.test(id))
      throw Error('技术任务需要 GitHub Issue 正整数编号')
    if (opts.slug) throw Error('技术任务分支使用 issue<序号>，无需 --slug')
    if (opts.current && start !== 'issue' + id)
      throw Error('技术任务分支应为 issue' + id)
  }
  const pattern =
    g.branches[type] ?? (type === 'ui' ? g.branches.feature : undefined)
  if (!pattern && !opts.current && !previous)
    throw Error('请配置分支模板 ' + type)
  const semantic = pattern?.includes('{slug}') && !pattern.includes('{id}')
  const slug =
    semantic && !opts.current && !previous
      ? semanticSlug(opts.slug ?? id)
      : opts.slug
        ? idSchema.parse(opts.slug)
        : ''
  const name = opts.current
    ? start
    : (previous ??
      pattern
        .replaceAll('{id}', id)
        .replaceAll('{slug}', slug)
        .replace(/[-_]+$/, ''))
  if (occupied.includes(name)) throw Error('分支已关联其他任务，请更换 --slug')
  if (!/^[\w][\w./-]*$/.test(name) || protectedRefs(c).includes(name))
    throw Error('不能使用保护分支或非法名称 ' + name)
  git('check-ref-format', '--branch', name)
  function ensureTarget(ref: string) {
    if (personal) return
    if (!optionalGit('rev-parse', '--verify', ref + ':' + configFile))
      throw Error(
        '目标分支尚未接入 Harness，请先将初始化配置合入基线或显式使用已初始化的本地分支',
      )
  }
  if (start === name) return { name, mode: 'current' }
  if (changed())
    throw Error(
      '工作区有未提交修改，请先自行处理，再切换任务。' +
        (personal ? '' : '团队初始化后请先提交项目配置。'),
    )
  if (optionalGit('show-ref', '--verify', '--hash', 'refs/heads/' + name)) {
    ensureTarget('refs/heads/' + name)
    git('switch', name)
    return { name, mode: 'local' }
  }
  if (opts.localBase) {
    git('check-ref-format', '--branch', opts.localBase)
    if (!g.autoCreate) throw Error('当前项目禁用了自动建分支')
    ensureTarget('refs/heads/' + opts.localBase)
    git('switch', '--no-track', '-c', name, 'refs/heads/' + opts.localBase)
    return { name, mode: 'offline' }
  }
  git(
    'fetch',
    '--no-tags',
    g.remote,
    '+refs/heads/*:refs/remotes/' + g.remote + '/*',
  )
  const remote = 'refs/remotes/' + g.remote + '/'
  if (optionalGit('show-ref', '--verify', '--hash', remote + name)) {
    ensureTarget(remote + name)
    git('switch', '--track', '-c', name, remote + name)
    return { name, mode: 'remote' }
  }
  if (!g.autoCreate) throw Error('当前项目禁用了自动建分支')
  ensureTarget(remote + g.base)
  git('switch', '--no-track', '-c', name, remote + g.base)
  return { name, mode: 'created' }
}
