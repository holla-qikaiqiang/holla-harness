import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { services, type Service } from './documents.js'

const clients = {
  codex: '.codex/config.toml',
  claude: '.claude.json',
  cursor: '.cursor/mcp.json',
  grok: '.grok/config.toml',
}
type Client = keyof typeof clients
const patterns: Record<Service, RegExp> = {
  google: /google[-_ ]?(workspace|docs?|drive)|workspace[-_ ]?mcp|gdrive/i,
  confluence: /atlassian|confluence/i,
  figma: /figma/i,
  zeplin: /zeplin/i,
}
const guidance: Record<Service, string> = {
  google:
    '先打开客户端内置 Google Docs 或 Drive 连接入口。若不可用且缺少 OAuth 应用配置，请团队管理员提供接入方式。',
  confluence:
    '核实目标实例。优先使用已有 Atlassian 连接，自托管实例按 documents 指南准备个人 API 登录。',
  figma:
    '优先使用内置 Figma 连接。缺失时按 figma 指南连接官方远程 MCP，由本人完成 OAuth。',
  zeplin:
    '优先使用已有 Zeplin 连接。缺失时按 zeplin 指南准备官方 MCP，由本人在本机安全设置中填写个人 Token。',
}

// Only classify server names. Never return configuration, URLs, arbitrary names or parser errors.
function configured(client: Client): Service[] | null {
  const file = join(homedir(), clients[client])
  try {
    if (
      clients[client].includes('/') &&
      lstatSync(join(homedir(), clients[client].split('/')[0]), {
        throwIfNoEntry: false,
      })?.isSymbolicLink()
    )
      return null
    const stat = lstatSync(file, { throwIfNoEntry: false })
    if (!stat) return []
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) return null
    const raw = readFileSync(file, 'utf8')
    const names = file.endsWith('.toml')
      ? Array.from(
          raw.matchAll(/^\s*\[\s*mcp_servers\s*\.\s*["']?([\w-]+)["']?\s*\]/gm),
          (m) => m[1],
        )
      : Object.keys(JSON.parse(raw).mcpServers ?? {})
    return services.filter((service) =>
      names.some((name) => patterns[service].test(name)),
    )
  } catch {
    return null
  }
}

// Only create a blank template after approval. Never open an existing credential file.
function prepareConfluence(client: Client) {
  const base = client === 'codex' ? '.codex' : '.holla-harness'
  let dir = homedir()
  for (const part of [base, 'mcp']) {
    dir = join(dir, part)
    if (!lstatSync(dir, { throwIfNoEntry: false }))
      mkdirSync(dir, { mode: 0o700 })
    const info = lstatSync(dir)
    if (
      !info.isDirectory() ||
      info.uid !== process.getuid?.() ||
      info.mode & (part === 'mcp' ? 0o077 : 0o022)
    )
      throw Error('请核对本机私有目录所有者和权限，不跟随链接或覆盖已有目录')
  }
  const file = join(dir, 'confluence.env')
  const label = '~/' + base + '/mcp/confluence.env'
  const info = lstatSync(file, { throwIfNoEntry: false })
  if (info) {
    if (
      !info.isFile() ||
      info.uid !== process.getuid?.() ||
      info.nlink !== 1 ||
      (info.mode & 0o777) !== 0o600
    )
      throw Error(
        '请本人检查 confluence.env 的所有者、文件类型及 600 权限，已保留原文件',
      )
    return { file: label, created: false }
  }
  writeFileSync(file, 'CONFLUENCE_USERNAME=\nCONFLUENCE_API_TOKEN=\n', {
    flag: 'wx',
    mode: 0o600,
  })
  return { file: label, created: true }
}

export function connectionPlan(
  requested: string[],
  opts: { agent: string; prepare?: boolean },
) {
  if (
    !Object.hasOwn(clients, opts.agent) ||
    !requested.length ||
    requested.some((s) => !services.includes(s as Service))
  )
    throw Error('请指定支持的客户端和服务类别，勿传链接或凭据')
  const agent = opts.agent as Client
  const sources = [...new Set(requested as Service[])]
  if (opts.prepare && (sources.length !== 1 || sources[0] !== 'confluence'))
    throw Error('--prepare 仅用于本人确认后的自托管 Confluence 空白模板')
  const inventory = (Object.keys(clients) as Client[]).map((client) => ({
    client,
    found: configured(client),
  }))
  const plans = sources.map((source) => {
    const hints = inventory
      .filter((row) => row.found?.includes(source))
      .map((row) => row.client)
    const base = { source, hints }
    if (hints.includes(agent))
      return {
        ...base,
        action: 'reload',
        next: '当前客户端有配置线索。核对是否启用及目标实例，重载后重新发现工具，不重复安装。',
      }
    if (inventory.some((row) => row.client === agent && row.found === null))
      return {
        ...base,
        action: 'check_client',
        next: '当前配置无法安全识别，请先在客户端核实已有连接。',
      }
    const action = hints.length ? 'reuse_setup' : 'connect'
    const next =
      (hints.length
        ? '其他客户端有配置线索。仅参考接入方式，不复制凭据。'
        : '') + guidance[source]
    const template = opts.prepare ? prepareConfluence(agent) : undefined
    return { ...base, action, next, template }
  })
  return { agent, sessionAccess: 'unverified', plans }
}
