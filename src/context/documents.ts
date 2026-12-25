import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pkg } from '../config/index.js'

export function documentChecks() {
  return {
    integrations:
      '用 holla skill show documents 检查 Google Docs、Confluence、Figma 和 Zeplin。先复用本人已授权的原生连接器、插件或 MCP 读取原目标。unverified 只表示 CLI 未验证会话，不能据此要求登录。',
    documents: {
      guideInstalled: existsSync(join(pkg, 'skills/documents/SKILL.md')),
      sessionAccess: 'unverified',
    },
  }
}

// Only accept categories reported by the Agent. Never ingest MCP payloads.
export const services = ['google', 'confluence', 'figma', 'zeplin'] as const
export type Service = (typeof services)[number]
const readers = {
  google: '能读取正文的 Google Docs / Drive 连接器、插件或 Workspace MCP',
  confluence: '匹配目标实例的 Atlassian 连接器、插件或 mcp-atlassian',
  figma: '可读取指定节点的 Figma 连接器、插件或 MCP',
  zeplin:
    'Zeplin 连接器、插件或官方 MCP（@zeplin/mcp-server@1.0.6），由本人在本机配置 ZEPLIN_ACCESS_TOKEN',
}
const recovery = {
  missing: (s: Service) => [
    'connect',
    '先发现并试读现有工具。确无读取能力时用 holla connect 检查本机并引导连接 ' +
      readers[s],
  ],
  unavailable: () => ['reload', '重载客户端或新开会话，再检查已配置的连接'],
  metadata: (s: Service) => [
    'require_content',
    '仅有元数据，请使用 ' + readers[s],
  ],
  partial: (s: Service) => [
    'continue_reading',
    s === 'google'
      ? '核对指定标签页、表格和评论。历史决策按需补读 include_resolved=true，缺项标为部分读取'
      : '标记部分读取，核对目标范围、分页和缺失内容',
  ],
  '401': (s: Service) =>
    s === 'confluence'
      ? [
          'check_account',
          '原生连接由本人重新登录。自托管 Basic Auth 核对个人 API 账号、凭据文件权限和启动参数',
        ]
      : ['reauthorize', '由本人在客户端重新授权当前工作账号'],
  '403': () => ['request_access', '请本人向文档所有者或空间管理员申请读取权限'],
  '404': () => ['check_target', '核对原链接、实例、目标 ID 和可见范围'],
  network: () => [
    'check_network',
    '核对 VPN、服务地址和证书信任链，保持 TLS 校验开启',
  ],
}

// The Agent keeps the original call in the session. No email, URL or OAuth
// response is passed to this process, including on a failed retry.
const googleAuth = {
  auth_required: {
    action: 'reauthorize',
    retries: 0,
    guidance:
      '暂停同账号的读取，引导本人通过当前连接授权。等用户确认后按 auth_confirmed 处理，不保存授权链接或 state',
  },
  auth_confirmed: {
    action: 'retry_same_account',
    retries: 1,
    guidance:
      '用原连接、同一账号和原文档、标签页参数重试一次。仍需登录时按 auth_retry_failed 处理',
  },
  auth_retry_failed: {
    action: 'confirm_email',
    retries: 0,
    guidance:
      '停止重试。仅工具要求明确邮箱时问用户“你刚才授权用的是哪个邮箱？”不要猜邮箱。无邮箱参数的连接直接核对客户端登录与回调',
  },
}

const zeplinRecovery = new Map([
  [
    '401',
    [
      'check_account',
      '本人重新登录原连接。Token 模式在本机核对 Zeplin Personal Access Token 有效期和环境变量，重载后重试原目标',
    ],
  ],
  [
    '403',
    [
      'request_access',
      '向 Zeplin 项目管理员申请 Project 或 Styleguide 访问权限',
    ],
  ],
  [
    '404',
    ['check_target', '核对 Zeplin Project、Screen、Component 链接和可见范围'],
  ],
  [
    'partial',
    [
      'continue_reading',
      '核对目标变体、图层及 Annotations，按需补读并记录缺失范围',
    ],
  ],
  [
    'metadata',
    ['require_content', '需通过 get_screen 或 get_component 读取实际设计规格'],
  ],
  [
    'asset_unavailable',
    ['check_asset', '核实图层和导出格式，复用现有资源或向设计师申请导出'],
  ],
])

export function diagnoseDocument(source: string, result: string) {
  if (
    source === 'google' &&
    (result === '401' || Object.hasOwn(googleAuth, result))
  ) {
    const key =
      result === '401' ? 'auth_required' : (result as keyof typeof googleAuth)
    return { source, result, ...googleAuth[key], sessionAccess: 'unverified' }
  }
  const zeplin = source === 'zeplin' && zeplinRecovery.get(result)
  if (zeplin)
    return {
      source,
      result,
      action: zeplin[0],
      guidance: zeplin[1],
      sessionAccess: 'unverified',
    }
  if (!services.some((x) => x === source) || !Object.hasOwn(recovery, result))
    throw Error('请指定支持的 MCP 来源和结果类别，详见 holla doctor --help')
  const [action, guidance] = recovery[result as keyof typeof recovery](
    source as Service,
  )
  return { source, result, action, guidance, sessionAccess: 'unverified' }
}

export const outcomes = Object.keys(recovery)
export const googleOutcomes = Object.keys(googleAuth)

// No network access, link persistence or account inference. The Agent owns MCP calls.
export function designRoute(input: string, component = false) {
  const invalid = new Error('请提供具体的 Figma 或 Zeplin 设计链接')
  if (!URL.canParse(input) || /\s/.test(input)) throw invalid
  const { protocol, hostname, username, password, port, pathname } = new URL(
    input,
  )
  if (protocol !== 'https:' || username || password || port) throw invalid
  if (
    ['figma.com', 'www.figma.com'].includes(hostname) &&
    /^\/(design|file)\/[^/]+/.test(pathname)
  )
    return { provider: 'figma', resource: 'file', action: 'read_node' }
  const provider = 'zeplin'
  if (hostname === 'zpl.io' && /^\/[^/]+\/?$/.test(pathname))
    return {
      provider,
      resource: 'shortlink',
      action: component ? 'get_component' : 'get_screen',
      retryOn: 'type_mismatch_only',
    }
  if (hostname !== 'app.zeplin.io') throw invalid
  if (/^\/project\/[^/]+\/screen\/[^/]+\/?$/.test(pathname))
    return { provider, resource: 'screen', action: 'get_screen' }
  if (
    /^\/(?:project\/[^/]+\/styleguide|styleguide\/[^/]+)\/component\/[^/]+\/?$/.test(
      pathname,
    )
  )
    return { provider, resource: 'component', action: 'get_component' }
  return {
    provider,
    action: 'request_link',
    guidance: '请提供具体 Screen、Component 或 zpl.io 分享链接',
  }
}
