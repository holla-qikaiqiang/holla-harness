---
name: zeplin
description: 使用本人 Zeplin 连接器、插件或 MCP 读取 Screen、Component、标注、变体和设计变量，处理 zpl.io 分享链接、授权与图层资源。
---

## 读取

遵循 documents 个人授权及 design 的只读边界。只调用当前会话实际暴露的对应工具，先检查 schema。优先用本人已授权的原生连接器、插件或 MCP 直接读取，不重复登录。下方工具名适用于官方 MCP，其他连接按实际能力匹配。禁止浏览器、直连 API、Cookie 或其他账号绕过权限。

- app.zeplin.io/project/{projectId}/screen/{screenId} 用 get_screen，传 url。先聚焦指定画面，复杂页面先设 includeVariants=false，再按需设 true 读取相关状态。根据精确图层名用 targetLayerName 缩小范围，核实返回确实包含目标。先看结构和 Annotations，再分区整理图层位置、样式、交互、状态和缺失项。
- app.zeplin.io/project/{projectId}/styleguide/component/{componentId} 或 app.zeplin.io/styleguide/{styleguideId}/component/{componentId} 用 get_component，传 url，核对属性、变体和复用边界。
- zpl.io 短链原样交给 MCP。用户指明组件时优先 get_component，其余先 get_screen。仅在明确返回资源类型不匹配时换另一工具一次。401、403、404、网络失败均停止切换。项目首页或未定位画面时请补具体链接。
- 复用已返回的设计变量，不足时用 get_design_tokens 的 resourceId 指定 Project 或 Styleguide。不要把原生端 pt、dp 或倍率值直接当作 CSS px。
- 只读请求禁用 download_layer_asset。开发时按 design 的资源规则核实后，使用对应图层 layerSourceId、隔离临时目录绝对路径 localPath 和支持的 assetType。工具可能写入文件，使用新的空目录。切换画面会重置映射，下载前核对来源，失效时重读原画面再下载。不可导出时复用已有资源或请设计师提供。

图层切图不能证明整屏还原。仅有规格设 source 为 specs 并编写 kind 为 spec 的断言。整屏参考图只用实际可用的 MCP 能力或用户主动提供的脱敏导出，分开记录视觉核对情况。

## 首次连接

先读 connections，核实客户端是否已配置。已配置但会话不可用时提示重载并复查。确实缺失时，经用户同意协助检查 Node.js 22.13+ 和 npx，按需添加官方 @zeplin/mcp-server@1.0.6。保留已有配置，不安装到业务仓库。

本人到 Zeplin Profile → Developer → Personal access tokens 生成个人凭据。在本机私有环境或客户端安全设置中注入 ZEPLIN_ACCESS_TOKEN，确保启动客户端的进程可读取，绝不在聊天、命令参数、项目或报告中填写真实值。每位开发者独立配置。以下配置只引用变量名。

Codex 用户级 ~/.codex/config.toml 可添加：

```toml
[mcp_servers.zeplin]
command = "npx"
args = ["-y", "@zeplin/mcp-server@1.0.6"]
env_vars = ["ZEPLIN_ACCESS_TOKEN"]
```

Claude Code 使用可继承该私有变量的终端执行用户级配置：

```bash
claude mcp add --scope user --transport stdio zeplin -- npx -y @zeplin/mcp-server@1.0.6
```

Cursor 使用用户级 ~/.cursor/mcp.json 合并 mcpServers，保留其余服务。在支持环境变量引用的客户端中使用：

```json
{"mcpServers":{"zeplin":{"command":"npx","args":["-y","@zeplin/mcp-server@1.0.6"],"env":{"ZEPLIN_ACCESS_TOKEN":"${env:ZEPLIN_ACCESS_TOKEN}"}}}}
```

重开会话后用原目标只读验证。401 核对个人凭据及客户端环境，403 申请项目或样式库访问，404 核对目标链接和可见性，网络异常核对 VPN 和证书。保留已读取结论。可用 `holla doctor --mcp zeplin --result 403 --json` 排错，只传类别，资源不可用传 asset_unavailable。
