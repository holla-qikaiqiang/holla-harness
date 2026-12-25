#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { quality, recordQuality, readReview } from '../quality/index.js'
import { Command } from 'commander'
import { parse, stringify } from 'yaml'
import { init, prepareProject } from '../init/index.js'
import { connectionPlan } from '../context/connections.js'
import { context, doctor } from '../context/index.js'
import {
  diagnoseDocument,
  designRoute,
  documentChecks,
  googleOutcomes,
  outcomes,
  services,
} from '../context/documents.js'
import { git } from '../git/command.js'
import { releaseCheck } from '../release-check/index.js'
import { criteria, recordManual } from '../traceability/index.js'
import { config, local, read } from '../config/index.js'
import { specStatus, approveSpec } from '../spec/index.js'
import {
  start,
  status,
  current,
  changeList,
  output,
  enableSpec,
  dir,
  snapshot,
  renameBranch,
} from '../task/index.js'
import { list, show } from '../skills/index.js'
import { verify } from '../verification/index.js'
import { report } from '../report/index.js'
import { describeTargets } from '../git/environments.js'

import {
  install,
  uninstall,
  update,
  notice,
  versions,
  rollback,
  userDoctor,
  version,
} from '../user/index.js'
import { set, settings } from '../user/settings.js'
import { selectScope } from '../config/scope.js'
const json = process.argv.includes('--json')
function print(x: unknown) {
  console.log(
    json
      ? JSON.stringify(x)
      : typeof x === 'string'
        ? x
        : stringify(x).trimEnd(),
  )
}
const cli = new Command()
  .name('holla')
  .description('Holla Harness · 前端研发助手')
  .option('--json', '输出结构化结果')
  // Commander otherwise consumes "update --version <number>" as a global flag.
  .version(
    version,
    process.argv.includes('update') ? '-V, --cli-version' : '-V, --version',
  )
  .option('--local', '使用个人配置，Harness 文件仅写入用户目录')
  .option('--shared', '使用团队配置')
  .hook('preAction', (_root, action) =>
    selectScope(
      action.parent?.name() === 'spec' ? 'spec' : action.name(),
      _root.opts(),
    ),
  )
  .exitOverride()
cli
  .command('init')
  .description('默认初始化个人配置，团队初始化须加 --shared')
  .option('--dry-run')
  .option('-y, --yes')
  .option('--app <path>')
  .option('--base <branch>')
  .option('--test <branch>', '测试分支，- 表示无')
  .option('--preproduction <branch>', '预发分支，- 表示无')
  .option('--no-claude')
  .option('--no-playwright')
  .option('--no-figma')
  .option('--no-zeplin')
  .option('--accept-conflicts')
  .action(async (opts) => {
    print(await init(opts, false, !!process.stdin.isTTY && !json))
  })
cli
  .command('prepare')
  .description('开发前复用团队或个人配置，首次使用自动初始化个人配置')
  .option('--app <path>', '指定目标应用')
  .option('--base <branch>', '指定开发基线')
  .action(async (opts) => print(await prepareProject(opts)))
cli
  .command('sync')
  .description('同步托管区块，保留项目配置')
  .option('--dry-run')
  .option('--accept-conflicts')
  .action(async (opts) => print(await init(opts, true)))
cli
  .command('design')
  .command('route')
  .description('从标准输入识别一条设计链接，只返回平台和工具建议')
  .option('--component', '短链指向组件')
  .action((opts) => {
    if (process.stdin.isTTY) throw Error('请从标准输入提供设计链接')
    print(designRoute(readFileSync(0, 'utf8').trim(), opts.component))
  })
cli.command('context').action(() => print(context()))
cli
  .command('install')
  .description('安装用户级运行时和 Agent 入口')
  .option('--agent <names>', 'codex,claude,cursor，逗号分隔', 'codex')
  .action((opts) => print(install(opts.agent)))
cli
  .command('update')
  .description('检查或安装用户级更新')
  .option('--check', '只检查更新，忽略缓存')
  .option('--version <number>', '安装指定 Release 版本')
  .action(async (opts) => {
    if (opts.check && opts.version)
      throw Error('检查与指定版本安装不可同时执行')
    const result = opts.check
      ? await notice('check')
      : await update(opts.version)
    print(result)
    if (result && 'status' in result && result.status === 'offline')
      process.exitCode = 1
  })
cli.command('version').action(() => print(versions()))
cli
  .command('rollback')
  .description('恢复上一运行时')
  .action(() => print(rollback()))
const policy = cli.command('config')
policy.command('show').action(() => print({ update: settings() }))
policy
  .command('set <key> <value>')
  .action((key, value) => print({ update: set(key, value) }))
cli
  .command('uninstall')
  .description('卸载用户级运行时与托管入口，保留项目资料')
  .action(() => print(uninstall()))
cli
  .command('connect <services...>')
  .description(
    '缺少会话工具时按需检查本机连接线索，服务 ' + services.join(' | '),
  )
  .requiredOption('--agent <client>', 'codex | claude | cursor | grok')
  .option('--prepare', '本人确认后只为自托管 Confluence 创建私有空白模板')
  .action((sources, opts) => print(connectionPlan(sources, opts)))
cli
  .command('doctor')
  .option('--user', '检查用户级 CLI 和 Agent 入口')
  .option('--mcp <source>', '解释会话读取失败，来源 ' + services.join(' | '))
  .option(
    '--result <category>',
    '仅传类别 ' +
      outcomes.join(' | ') +
      '。Google 另支持 ' +
      googleOutcomes.join(' | ') +
      '。Zeplin 另支持 asset_unavailable',
  )
  .action(async (opts) => {
    if (opts.mcp !== undefined || opts.result !== undefined) {
      if (opts.user) throw Error('请单独运行 MCP 诊断')
      return print(diagnoseDocument(opts.mcp, opts.result))
    }
    const x = opts.user ? userDoctor() : doctor()
    print({ ...x, ...documentChecks(), update: await notice('doctor') })
    if (!x.ok) process.exitCode = 1
  })
cli
  .command('start [id]')
  .option('--app <path>', '首次开发指定目标应用')
  .option('--base <branch>', '首次开发指定项目基线')
  .option(
    '--type <type>',
    'feature | technical | ui | bugfix | hotfix | refactor',
  )
  .option('--create-issue <title>', '显式在当前项目 GitHub 远端创建技术 Issue')
  .option('--body <text>', '新建技术 Issue 的说明')
  .option('--slug <slug>')
  .option('--current')
  .option('--spec', '启用系分确认，feature 默认启用')
  .option('--local-base <branch>')
  .action(async (id, o) => print(await start(id, o)))
cli.command('status').action(() => print(status()))
const spec = cli.command('spec')
spec.command('init').action(() => print(enableSpec()))
spec.command('status').action(() => print(specStatus(current())))
spec.command('check').action(() => {
  const result = specStatus(current())
  print(result)
  if (!result.ready && !result.allowed) process.exitCode = 2
})
spec
  .command('approve')
  .requiredOption('--revision <hash>')
  .action((opts) => print(approveSpec(current(), opts.revision)))
cli
  .command('branch')
  .command('rename')
  .requiredOption('--slug <slug>')
  .option('--dry-run')
  .action((opts) => print(renameBranch(opts.slug, opts.dryRun)))
const skills = cli.command('skill')
skills.command('list').action(() => print(list()))
skills
  .command('show <name>')
  .option('--example <name>', '按场景读取 coding 示例')
  .action((name, opts) => print(show(name, opts.example)))
cli
  .command('quality [operation]')
  .description('只读变更分析，record 从标准输入记录当前快照自审摘要')
  .action((operation) => {
    const t = current()
    const path = local(output(t.id) + '/result.json')
    if (operation !== undefined) {
      if (operation !== 'record' || process.stdin.isTTY)
        throw Error('请通过标准输入向 quality record 传入 JSON')
      const input = readFileSync(0, 'utf8')
      const revision = snapshot()
      recordQuality(t, revision, input)
      const result = read(path) ? report() : null
      return print({
        review: readReview(t, revision),
        deliveryStatus: result?.deliveryStatus ?? null,
      })
    }
    const revision = snapshot()
    const raw = read(path)
    const last = raw ? JSON.parse(raw) : null
    const checks = last?.snapshot === revision ? last.scripts : []
    // The worktree can undo a staged edit. Keep index paths visible even for a zero net diff.
    const staged = git('diff', '--cached', '--name-only', '-z', '--')
      .split('\0')
      .filter((file) => file && !file.startsWith('.harness/'))
    print({
      ...quality(t, revision, checks, status(revision).tracking),
      staged,
    })
  })
cli.command('release-check').action(() => {
  const result = releaseCheck()
  print(result)
  if (result.blocked) process.exitCode = 1
})
cli
  .command('evidence')
  .requiredOption('--case <id>')
  .requiredOption('--result <pass|fail>')
  .requiredOption('--file <name>')
  .option('--target <target>', '界面人工证据所属端 mobile 或 desktop')
  .option('--real')
  .action((opts) => {
    const t = current()
    if (!specStatus(t).allowed) throw Error('请先确认系分')
    const doc = criteria.parse(
      parse(read(local(dir(t.id) + '/acceptance.yaml'))),
    )
    print(recordManual(t, doc, snapshot(), opts))
  })
cli
  .command('verify')
  .option('--repair', '记录一次自动修复后的完整复查')
  .description('运行项目检查和验收用例')
  .option('--real', '显式使用已配置的测试接口')
  .option('--existing', '使用运行中的测试应用')
  .action(async (opts) => {
    const x = await verify(opts)
    print(x)
    if (!x.deliveryStatus.startsWith('READY'))
      process.exitCode = x.deliveryStatus === 'INCOMPLETE' ? 2 : 1
  })
cli.command('report').action(() => print(report()))
cli.command('finish').action(async () => {
  const t = current(),
    c = config()
  const spec = specStatus(t)
  if (!spec.allowed) {
    print({
      task: t,
      spec,
      status: 'blocked',
      deliveryStatus: 'BLOCKED',
      suggestion: '按 holla skill show spec 完成澄清并取得最终确认',
    })
    process.exitCode = 1
    return
  }
  if (!read(local(output(t.id) + '/result.json'))) {
    print({
      task: t,
      spec,
      status: 'incomplete',
      deliveryStatus: 'INCOMPLETE',
      suggestion: '尚无验收记录，请执行 verify',
    })
    return
  }
  const lastRun = report()
  const ready = lastRun.deliveryStatus.startsWith('READY')
  print({
    task: t,
    changes: changeList(t),
    lastRun,
    deliveryStatus: lastRun.deliveryStatus,
    spec,
    targets: c.git.environments,
    update: ready ? await notice('finish') : undefined,
    suggestion: !ready
      ? '检查未通过项并重新执行 verify'
      : '核对最近验收与当前改动，按项目流程手动提交。' +
        describeTargets(c.git.environments),
    commit:
      (t.type === 'bugfix' || t.type === 'hotfix'
        ? 'fix'
        : t.type === 'technical'
          ? 'chore'
          : t.type === 'refactor'
            ? 'refactor'
            : 'feat') +
      '(' +
      t.id +
      '): <变更摘要>',
  })
})
try {
  await cli.parseAsync()
} catch (e) {
  if (
    e instanceof Error &&
    e.name === 'CommanderError' &&
    'exitCode' in e &&
    e.exitCode === 0
  )
    process.exitCode = 0
  else {
    const error = e instanceof Error ? e.message : String(e)
    if (json) print({ error })
    else console.error(error)
    process.exitCode = 1
  }
}
