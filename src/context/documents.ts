import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pkg } from '../config/index.js'

export function documentChecks() {
  return {
    integrations:
      '用 holla skill show documents 检查 Google Docs、Confluence 和 Figma。仅当前 Agent 通过本人 MCP 读取目标后才能确认访问权限。',
    documents: {
      guideInstalled: existsSync(join(pkg, 'skills/documents/SKILL.md')),
      sessionAccess: 'unverified',
    },
  }
}

// Only accept categories reported by the Agent. Never ingest MCP payloads.
export const services = ['google', 'confluence', 'figma'] as const
type Service = (typeof services)[number]
const readers = {
  google: 'Google Docs 或支持原生文档正文的 Google Drive MCP',
  confluence: 'mcp-atlassian 的 confluence_get_page',
  figma: '可读取指定节点的 Figma MCP',
}
const recovery = {
  missing: (s: Service) => ['connect', '引导本人连接 ' + readers[s]],
  unavailable: () => ['reload', '重载客户端或新开会话，再检查已配置的 MCP'],
  metadata: (s: Service) => [
    'require_content',
    '仅有元数据，请使用 ' + readers[s],
  ],
  partial: () => [
    'continue_reading',
    '标记部分读取，核对目标范围、分页和缺失内容',
  ],
  '401': (s: Service) =>
    s === 'confluence'
      ? ['check_account', '本人核对个人 API 账号、凭据文件权限和 MCP 启动参数']
      : ['reauthorize', '由本人在客户端重新授权当前工作账号'],
  '403': () => ['request_access', '请本人向文档所有者或空间管理员申请读取权限'],
  '404': () => ['check_target', '核对原链接、实例、目标 ID 和可见范围'],
  network: () => [
    'check_network',
    '核对 VPN、服务地址和证书信任链，保持 TLS 校验开启',
  ],
}

export function diagnoseDocument(source: string, result: string) {
  if (!services.some((x) => x === source) || !Object.hasOwn(recovery, result))
    throw Error('请指定支持的 MCP 来源和结果类别，详见 holla doctor --help')
  const [action, guidance] = recovery[result as keyof typeof recovery](
    source as Service,
  )
  return { source, result, action, guidance, sessionAccess: 'unverified' }
}

export const outcomes = Object.keys(recovery)
