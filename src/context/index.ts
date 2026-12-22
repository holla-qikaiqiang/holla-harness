import { scope } from '../config/scope.js'
import { existsSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { config, local } from '../config/index.js'
import { branch, optionalGit } from '../git/command.js'
import { detect } from '../detector/index.js'
import { chromium } from 'playwright'
import { list } from '../skills/index.js'
export function context() {
  const c = config()
  const { config: _, ...facts } = detect(c.project.app)
  return {
    ...scope(),
    config: c,
    facts,
    branch: branch(),
    skills: list(),
    context: readdirSync(local('.harness/context')).map((x) =>
      local('.harness/context/' + x),
    ),
  }
}
export function chrome() {
  if (process.env.HOLLA_CHROME) return process.env.HOLLA_CHROME
  return [
    chromium.executablePath(),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((p) => existsSync(p))
}
export function doctor() {
  const c = config(),
    { scripts } = detect(c.project.app)
  const warnings: string[] = []
  if (!optionalGit('remote').split('\n').includes(c.git.remote))
    warnings.push('未找到 ' + c.git.remote + '，新分支需 --local-base')
  if (c.features.playwright && !chrome())
    warnings.push(
      '缺少 Chromium，请设置 HOLLA_CHROME 或安装 Playwright Chromium',
    )
  if (!existsSync('node_modules')) warnings.push('请确认项目依赖已安装')
  const missing = c.verify.scripts.filter((x) => !scripts.includes(x))
  const manager = spawnSync(c.project.manager, ['--version'], {
    encoding: 'utf8',
    timeout: 10000,
  }).stdout?.trim()
  return {
    ...scope(),
    ok: !!manager && !!branch() && !missing.length,
    node: process.version,
    manager,
    branch: branch(),
    missing,
    warnings,
    integrations:
      '在 AI 客户端确认授权。缺少 Google Docs、Confluence 或 Figma MCP 时用脱敏 Markdown 和截图。',
  }
}
