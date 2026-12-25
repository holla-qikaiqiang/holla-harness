import { describeTargets } from '../git/environments.js'
import { personal, scope } from '../config/scope.js'
import { existsSync, readdirSync, renameSync } from 'node:fs'
import { stringify } from 'yaml'
import * as prompt from '@clack/prompts'
import {
  configFile,
  config,
  local,
  read,
  save,
  invocation,
  protectedRefs,
  template,
  schema,
} from '../config/index.js'
import { detect, apps } from '../detector/index.js'
import { branch, optionalGit, rootCheck } from '../git/command.js'

export function managed(old: string, body: string, comment = false) {
  const marker = (name: string) =>
    comment ? '# holla-harness:' + name : '<!-- holla-harness:' + name + ' -->'
  const begin = marker('start'),
    end = marker('end')
  const block = begin + '\n' + body.trimEnd() + '\n' + end
  if (!old.includes(begin) && !old.includes(end))
    return (
      old + (old ? (old.endsWith('\n') ? '\n' : '\n\n') : '') + block + '\n'
    )
  if (
    old.split(begin).length !== 2 ||
    old.split(end).length !== 2 ||
    old.indexOf(begin) > old.indexOf(end)
  )
    throw Error('托管区块不完整或重复，请手动检查')
  return (
    old.slice(0, old.indexOf(begin)) +
    block +
    old.slice(old.indexOf(end) + end.length)
  )
}
type Flags = {
  automatic?: boolean
  dryRun?: boolean
  yes?: boolean
  app?: string
  base?: string
  test?: string
  preproduction?: string
  claude?: boolean
  figma?: boolean
  zeplin?: boolean
  playwright?: boolean
  acceptConflicts?: boolean
}
export type ProjectOptions = Pick<Flags, 'app' | 'base'>

// Shared by the Agent preflight and direct CLI starts. Never sync an existing
// project here: even its managed context can contain pending edits.
export async function prepareProject({ app, base }: ProjectOptions) {
  rootCheck()
  const existing = existsSync(local(configFile))
  if (!existing) {
    if (!personal)
      throw Error(
        '团队配置不存在。请移除 --shared 使用个人模式，或明确执行 holla init --shared',
      )
    if (!branch() || !optionalGit('rev-parse', '--verify', 'HEAD'))
      throw Error('请在有提交的本地分支上开始开发')
  }
  const c = existing
    ? config()
    : (await init({ app, base, automatic: true })).config
  if ((app && app !== c.project.app) || (base && base !== c.git.base))
    throw Error('目标与已有配置不一致，请先核对应用和开发基线')
  return {
    ...scope(),
    initialized: !existing,
    app: c.project.app,
    base: c.git.base,
  }
}
function selected<T>(value: T): Exclude<T, symbol> {
  if (typeof value === 'symbol') throw Error('已取消，未写入')
  return value as Exclude<T, symbol>
}
export async function init(opts: Flags, sync = false, interactive = false) {
  if (optionalGit('rev-parse', '--show-prefix'))
    throw Error('请在 Git 根目录初始化')
  const previous = existsSync(local(configFile)) ? config() : null
  if (sync && !previous) throw Error('请先运行 holla init')
  if (previous && opts.app && opts.app !== previous.project.app)
    throw Error('已有配置，切换应用前请先更新 config.yaml')
  const choices = apps()
  let app = previous?.project.app ?? opts.app
  const ask = interactive && !opts.yes && !opts.dryRun && !sync
  if (!app && choices.length && ask)
    app = selected(
      await prompt.select({
        message: '选择应用',
        options: ['.', ...choices].map((value) => ({ label: value, value })),
      }),
    )
  if (!app && choices.length > 1 && !opts.dryRun)
    throw Error('请用 --app 选择应用或根目录 .，候选 ' + choices.join(', '))
  const detected = detect(
    app ?? choices[0] ?? '.',
    opts.base,
    previous?.conventions,
  )
  if (opts.automatic && !detected.baseResolved)
    throw Error(
      '开发基线不明确，请用 --base 指定，已有分支 ' + detected.refs.join(', '),
    )
  const c = previous ?? detected.config
  if (previous) c.project.stack = detected.config.project.stack
  if (!previous) {
    if (opts.test === 'beta' && c.git.environments.production === 'main') {
      c.git.environments.test = null
      c.git.environments.preproduction = 'beta'
    } else if (opts.test)
      c.git.environments.test = opts.test === '-' ? null : opts.test
    if (opts.preproduction)
      c.git.environments.preproduction =
        opts.preproduction === '-' ? null : opts.preproduction
    if (ask) {
      prompt.log.info(stringify(detected))
      for (const key of personal
        ? (['figma', 'zeplin', 'playwright'] as const)
        : (['figma', 'zeplin', 'playwright', 'claude'] as const))
        c.features[key] = selected(
          await prompt.confirm({
            message: '启用 ' + key + '？',
            initialValue: true,
          }),
        )
      c.git.base = selected(
        await prompt.text({
          message: '开发基线',
          defaultValue: c.git.base,
          placeholder: c.git.base,
        }),
      )
      for (const key of ['test', 'preproduction'] as const) {
        const value = c.git.environments[key] ?? '-'
        const input = selected(
          await prompt.text({
            message: (key === 'test' ? '测试' : '预发') + '分支（- 表示无）',
            defaultValue: value,
            placeholder: value,
          }),
        )
        c.git.environments[key] = input === '-' ? null : input
      }
      c.git.environments.production = selected(
        await prompt.text({
          message: '正式分支',
          defaultValue: c.git.environments.production,
          placeholder: c.git.environments.production,
        }),
      )
      c.git.requireIssue = selected(
        await prompt.confirm({
          message: '业务任务也必须提供数字 Issue 编号？',
          initialValue: c.git.requireIssue,
        }),
      )
      for (const key of ['feature', 'bugfix'])
        c.git.branches[key] = selected(
          await prompt.text({
            message: key + ' 分支格式',
            placeholder: c.git.branches[key],
            defaultValue: c.git.branches[key],
          }),
        )
    }
    for (const k of ['claude', 'figma', 'zeplin', 'playwright'] as const)
      if (opts[k] === false) c.features[k] = false
    c.git.protectedBranches = []
    c.git.protectedBranches = protectedRefs(c)
    schema.parse(c)
  }
  if (personal) c.features.claude = false
  const data = {
    ...c,
    cli: invocation(c),
    capabilities: detected.conventions.items,
    protected: protectedRefs(c).join('、'),
    environmentSummary: describeTargets(c.git.environments),
    ...Object.fromEntries(
      Object.entries(detected)
        .filter(([, v]) => Array.isArray(v))
        .map(([k, v]) => [k, (v as string[]).join('、') || '待确认']),
    ),
    logicDirs: detected.logicDirs.join('、'),
  }
  const writes = new Map<string, string>(),
    renames = new Map<string, string>()
  function put(p: string, v: string) {
    if (read(local(p)) !== v) writes.set(p, v)
  }
  function original(name: string) {
    const names = readdirSync('.').filter(
      (x) => x.toLowerCase() === name.toLowerCase(),
    )
    if (names.length > 1) throw Error('存在大小写冲突 ' + name)
    if (names[0] && names[0] !== name) renames.set(names[0], name)
    return read(local(names[0] ?? name))
  }
  const agents = personal ? '' : original('AGENTS.md')
  const claude = c.features.claude ? original('CLAUDE.md') : ''
  const warnings = (agents + '\n' + claude)
    .replace(
      /<!-- holla-harness:start -->[\s\S]*?<!-- holla-harness:end -->/g,
      '',
    )
    .split('\n')
    .filter((line) => /分支|基线|branch|push|commit|提交|合并|发布/i.test(line))
    .map(() => '请核对原有分支或交付规则')
  if (!previous) put(configFile, stringify(c))
  if (!personal) {
    put('AGENTS.md', managed(agents, template('agents/guide.md', data)))
    if (
      c.features.claude &&
      (!/^@AGENTS\.md\s*$/m.test(claude) ||
        claude.includes('<!-- holla-harness:start -->'))
    )
      put('CLAUDE.md', managed(claude, '@AGENTS.md'))
    const ignore = '.harness/.gitignore'
    put(
      ignore,
      managed(
        read(local(ignore)),
        '/local/\n/reports/\n**/.env*\n**/*.png\n**/*.jpg\n**/*.webp\n**/*.har\n**/raw/',
        true,
      ),
    )
  }
  for (const key of [
    'architecture',
    'conventions',
    'api',
    'components',
    'git',
  ]) {
    const file = '.harness/context/' + key + '.md'
    put(
      file,
      managed(read(local(file)), template('context/' + key + '.md', data)),
    )
  }
  for (const key of ['i18n', 'styling', 'integrations']) {
    const file = '.harness/context/' + key + '.md'
    const old = read(local(file))
    const capability = detected.conventions.items[key]
    if (
      key === 'integrations' &&
      capability.status === 'unknown' &&
      !old.includes('<!-- holla-harness:start -->')
    )
      continue
    put(
      file,
      managed(
        old,
        template('context/' + key + '.md', {
          ...data,
          ...capability,
          localeHints: detected.conventions.i18n,
          responsiveHints: detected.conventions.responsive,
        }),
      ),
    )
  }
  if (!existsSync(local('.harness/tasks'))) put('.harness/tasks/.gitkeep', '\n')
  const result = {
    ...scope(),
    dryRun: !!opts.dryRun,
    apps: choices,
    detected,
    config: c,
    changes: [...writes.keys()].map((p) => (personal ? local(p) : p)),
    renames: Object.fromEntries(renames),
    warnings: [...new Set(warnings)],
  }
  if (!opts.dryRun) {
    if (ask) {
      prompt.log.info(
        stringify({
          config: c,
          changes: result.changes,
          renames: result.renames,
          warnings: result.warnings,
        }),
      )
      if (
        !selected(await prompt.confirm({ message: '确认项目规则和以上变更？' }))
      )
        throw Error('未写入')
    } else if (
      warnings.length &&
      !opts.acceptConflicts &&
      (writes.size || renames.size)
    )
      throw Error(
        '检测到已有分支或交付指引，请先核对，确认后传 --accept-conflicts',
      )
    for (const [old, name] of renames) renameSync(old, name)
    for (const [p, v] of writes) save(p, v)
  }
  return result
}
