import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  cpSync,
  symlinkSync,
} from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
import { chrome } from '../dist/context/index.js'
import { createServer } from 'node:net'
import { parse, stringify } from 'yaml'

const personal = process.argv.includes('--local')
const practice = process.argv.includes('--practice')
const room = process.argv.includes('--room')
const src = resolve(room ? 'examples/realtime-room' : 'examples/profile-edit'),
  cli = resolve('dist/cli/index.js')
mkdirSync('.demo', { recursive: true })
const cwd = mkdtempSync(resolve('.demo', practice ? 'practice-' : 'run-'))
console.log(cwd)
const git = (...args) =>
  execFileSync(
    'git',
    [
      '-c',
      'user.name=Harness Demo',
      '-c',
      'user.email=demo@example.invalid',
      '-c',
      'commit.gpgsign=false',
      '-c',
      'core.hooksPath=/dev/null',
      ...args,
    ],
    { cwd },
  )
const run = (...args) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [cli, ...args, personal ? '--local' : '--shared', '--json'],
      {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'inherit'],
      },
    ),
  )
cpSync(join(src, 'starter'), cwd, { recursive: true })
writeFileSync(join(cwd, '.gitignore'), 'node_modules/\ndist/\n')
mkdirSync(join(cwd, 'node_modules/.bin'), { recursive: true })
symlinkSync(cli, join(cwd, 'node_modules/.bin/holla'))
git('init', '-q', '-b', 'stable')
const { root } = run('init', '--yes', '--test', 'dev')
const configPath = join(root, 'config.yaml')
const cfg = parse(readFileSync(configPath, 'utf8'))
const server = createServer()
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port
await new Promise((resolve) => server.close(resolve))
const manifest = join(cwd, 'package.json')
const p = JSON.parse(readFileSync(manifest, 'utf8'))
p.scripts.dev += ' --port ' + port
writeFileSync(manifest, JSON.stringify(p, null, 2))
cfg.verify.url = 'http://127.0.0.1:' + port
writeFileSync(configPath, stringify(cfg))
git('add', '.')
git('commit', '-qm', 'Local demo base')
git('branch', 'dev')
const id = room ? 'ROOM-001' : 'PROFILE-001'
const { task, path } = run(
  'start',
  id,
  '--slug',
  room ? 'quiet-room' : 'edit-profile',
  '--local-base',
  'stable',
)
console.log(task.branch)
const folder = resolve(cwd, path)
cpSync(join(src, 'tests'), folder, { recursive: true })
const sources = join(root, 'local', id)
function confirmDemo(sections) {
  const specFile = join(folder, 'spec.md')
  writeFileSync(
    specFile,
    readFileSync(specFile, 'utf8').replace(
      /^## (\d+)\..*$/gm,
      (heading, i) => heading + '\n' + sections[i - 1],
    ),
  )
  const check = run('spec', 'check')
  console.log('演示专用模拟最终确认', check.status, check.revision)
  if (
    run('spec', 'approve', '--revision', check.revision).status !== 'approved'
  )
    throw Error('模拟确认失败')
  return check.revision
}
function recordReview(review) {
  execFileSync(
    process.execPath,
    [cli, 'quality', 'record', personal ? '--local' : '--shared'],
    {
      cwd,
      input: JSON.stringify(review),
    },
  )
}
if (room) {
  const { demoRoom } = await import('./room-demo.mjs')
  await demoRoom({ cwd, folder, sources, run, confirmDemo, recordReview })
} else {
  cpSync(join(src, 'requirements'), sources, {
    recursive: true,
    filter: (path) => !practice || !path.endsWith('decision.md'),
  })
  const browser = await chromium.launch({ executablePath: chrome() })
  try {
    const page = await browser.newPage({
      viewport: cfg.verify.viewports.desktop,
    })
    await page.goto(pathToFileURL(join(sources, 'desktop.svg')).href)
    mkdirSync(join(sources, 'design'), { recursive: true })
    await page.screenshot({ path: join(sources, 'design/desktop.png') })
  } finally {
    await browser.close()
  }
  if (practice) {
    console.log(
      '打开上方练习目录，读取 .harness/local/PROFILE-001 的资料，按 AGENTS.md 逐轮确认系分，取得用户最终确认后在当前分支实现编辑个人资料。',
    )
  } else {
    const load = (file) => readFileSync(join(sources, file), 'utf8')
    console.log(load('decision.md'))
    writeFileSync(
      join(folder, 'requirement.md'),
      load('prd.md') + '\n' + load('decision.md'),
    )
    writeFileSync(
      join(folder, 'api.md'),
      load('technical.md') + '\n' + load('decision.md'),
    )
    writeFileSync(
      join(folder, 'design.md'),
      '离线模拟 v1。移动端 Zeplin 390×844 单列，封面高 124px，无整屏对照。PC Figma 1440×900 分栏，封面高 300px，列间距 56px。保存按钮高 52px，圆角 14px，背景 #126756。保存反馈见 Q3。',
    )
    writeFileSync(
      join(folder, 'plan.md'),
      '按模拟决议实现表单，执行八项 Mock 验收。真实接口未接入。',
    )
    const questions = []
    const record = () =>
      writeFileSync(
        join(folder, 'questions.yaml'),
        stringify({
          sources: ['PRD', 'API', '设计'].map((name) => ({
            name,
            version: 'v1',
            status: 'offline',
          })),
          questions,
        }),
      )
    for (const [question, answer] of [
      ['昵称上限取 16 还是 20？', '20'],
      ['20 的计数单位是什么？', 'Unicode 码点，忽略首尾空白'],
      [
        '移动端保存成功，Figma 标注要求弹窗，Zeplin 标注要求行内提示，采用哪种？',
        '采用 Zeplin 行内提示，保留表单，不弹窗',
      ],
    ]) {
      const round = questions.length + 1
      const item = { id: 'Q' + round, round, question, answer: null }
      questions.push(item)
      record()
      console.log(
        '模拟澄清',
        round,
        run('spec', 'status').status,
        question,
        answer,
      )
      item.answer = answer
      record()
    }
    const { rules, cases } = parse(
      readFileSync(join(folder, 'acceptance.yaml'), 'utf8'),
    )
    const sections = [
      '支持编辑昵称和简介。',
      '脱敏离线 PRD、技术方案及设计图 v1。',
      '实现编辑、保存、回显，不接入生产 API。',
      '在已有 Vue 单页中扩展表单。移动端纵向排列，PC 分栏，跨断点保留草稿。',
      '加载个人资料，编辑后保存并展示行内提示。',
      'R1 昵称去空白后为 2 至 20 个 Unicode 码点，简介可空且不超过 100 个码点。',
      'GET 与 PATCH /api/profile，字段 name 和 bio。',
      '保存中禁止重复操作，刷新后重新读取。',
      '失败保留输入，允许重试。',
      '使用 Vue 3 和原生表单，默认中文，切换英文后保留草稿与错误状态。',
      '只影响资料页，真实接口仍待联调。',
      questions.map((q) => q.id + ' ' + q.answer).join('，'),
      '补齐表单、状态控制和请求，按 Mock 验证。',
      cases.map((c) => c.id + ' ' + c.title).join('\n'),
      '依赖资料查询和更新接口，本次使用 Mock。',
      rules.map((r) => r.id + ' ' + r.title).join('\n'),
      '加载、编辑、提交中禁用、成功回显。',
      '请求失败保留输入，检查长度边界。',
      'Vue 3，复用现有样式，无额外依赖。',
      cases.map((c) => c.id + ' → ' + c.rules.join(',')).join('\n'),
    ]
    const revision = confirmDemo(sections)
    cpSync(join(src, 'reference/App.vue'), join(cwd, 'App.vue'))
    writeFileSync(
      join(sources, 'implementation.json'),
      JSON.stringify({
        revision,
        rules: Object.fromEntries(rules.map((r) => [r.id, ['App.vue']])),
      }),
    )
    const verified = run('verify')
    console.log(verified)
    const review = {
      snapshot: verified.quality.snapshot,
      scope: ['演示用模拟自审 · 昵称校验、提交入口、失败重试'],
      improvements: ['保留单页表单，保存状态统一派生按钮、提示和错误样式'],
      findings: [],
      i18n: {
        method: 'messages[locale]',
        defaultLocale: 'zh',
        reused: [],
        added: [
          'language',
          'account',
          'heading',
          'loading',
          'reload',
          'name',
          'bio',
          'hint',
          'save',
          'saving',
          'success',
          'error',
        ],
        pending: [],
      },
    }
    recordReview(review)
    console.log('模拟自审', run('quality').review.label)
    console.log('提测建议', run('finish').suggestion)
  }
}
