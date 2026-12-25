# Holla Harness v1.10.0 · 安装到 Agent

把这段话发给 Codex、Claude Code 或 Cursor。

> 请读取 https://raw.githubusercontent.com/holla-qikaiqiang/holla-harness/v1.10.0/INSTALL.md ，给当前 Agent 安装用户级 Holla Harness 并验证。不要改动业务仓库，也不要初始化项目。

## 已安装用户

已安装用户级 CLI 时用 `~/.holla-harness/bin/holla update`，升级后新开会话加载入口。v1.2.0 起支持 `update --check`，只要求检查时不安装。详见 [维护说明](docs/updates.md)。

## 安装

适用于 macOS / Linux，需要 Node.js 22.13+、npm、Git。以下示例为 Codex。Claude Code 把 codex 改为 claude，Cursor 改为 cursor。只注册用户指定的客户端，多个用逗号分隔。

在临时目录下载已发布的固定版本并校验 SHA-256。已有同名非托管目录时保留原状并报告。安装过程无需全局 npm 包，无需修改 PATH。

```bash
(
  set -eu
  work=$(mktemp -d)
  cd "$work"
  base=https://github.com/holla-qikaiqiang/holla-harness/releases/download/v1.10.0
  curl -fsSLO "$base/holla-harness.tgz"
  curl -fsSLO "$base/SHA256SUMS"
  shasum -a 256 -c SHA256SUMS
  tar -xzf holla-harness.tgz
  npm ci --ignore-scripts --omit=dev --legacy-peer-deps --no-audit --no-fund
  node dist/cli/index.js install --agent codex
)
~/.holla-harness/bin/holla doctor --user --json
~/.holla-harness/bin/holla skill list
```

检查 ok 和入口路径。CLI 位于 ~/.holla-harness/bin/holla，Codex 入口在 ~/.agents/skills/holla-harness，Claude Code 和 Cursor 入口分别在 ~/.claude/skills、~/.cursor/skills 下。入口链接指向同一个用户级运行时。若当前会话未发现新 Skill，重新打开客户端和会话。只要求安装时到此结束。

## 首次读取文档

安装 Harness 后，按需在当前 Agent 连接文档服务。可直接说“用 Holla Harness 只读分析下面的 PRD 和技术方案”，附上目标链接。已有本人连接时直接使用。

直接把文档或设计链接发给 Agent。已能读取时无需安装、重新授权或先报邮箱。本人已授权的原生连接器、插件、MCP 均可用。仅缺评论或标注时先补读，其他资料继续处理。

确需配置时，Agent 按 [connections 指南](skills/connections/SKILL.md) 集中确认一次，准备用户级配置并打开授权入口。由本人完成以下必要操作，完成后在原会话继续。凭据只在本机私有设置中填写，不发给 Agent。

- Google Docs 优先通过客户端内置 Docs 或 Drive 连接登录工作账号。已有 Workspace MCP 直接复用。没有内置服务且缺少 OAuth 应用配置时联系团队管理员。
- Confluence 复用匹配目标实例的连接。自托管 6.10.1 由本人填写运维提供的个人 API 凭据。
- Figma 使用当前连接登录，或使用官方远程 MCP 的 OAuth 授权入口。
- Zeplin 在 Profile → Developer → Personal access tokens 生成个人 Token，仅在本机安全设置中填写。参见 [客户端配置](skills/zeplin/SKILL.md)。

排错时可执行 `holla connect google confluence figma zeplin --agent codex --json`。仅列出缺失的来源即可。支持 codex、claude、cursor、grok 四种客户端的常见用户级 MCP 服务名线索。只在本机识别配置，不输出服务原名、参数或凭据，不读取凭据文件。自定义名称、原生应用和工作区连接仍由 Agent 在会话中核实。其他客户端的配置不代表本会话已授权。默认无写入，明确同意后自托管 Confluence 可用 --prepare 准备私有空白模板，已有文件保留。

每位同事单独授权。Harness 升级不修改已有 MCP 配置。`doctor --user` 中的 `documents.guideInstalled` 表示指南已安装，`sessionAccess: unverified` 表示需由当前会话实际读取来核实权限。

## 使用

打开前端 Git 项目，新开会话后可以直接说“帮我开发编辑个人资料功能，先确认系分”。Agent 加载 Skill 后自动准备项目、核对分支并开始任务。若客户端未自动匹配，明确说“用 Holla Harness 继续”。无需手动初始化。只读提问、文档阅读和代码评审不会触发准备流程。

如需手动验证首次接入，在项目根目录执行下方命令。prepare 只在缺少配置时创建个人资料，不切换分支。

```bash
~/.holla-harness/bin/holla prepare --json
~/.holla-harness/bin/holla context --json
~/.holla-harness/bin/holla doctor --local
```

用户级安装不修改业务项目依赖。个人初始化使用 ~/.holla-harness/projects 下按项目真实路径区分的目录。团队要共享指引时，在项目根目录改用 init --shared，先加 --dry-run 预览。两种模式都存在时，后续命令默认读取团队配置，个人模式加 --local。从 v1.5.0 起，单独运行 init 默认个人模式，团队初始化脚本应显式添加 --shared。

## 维护

- ~/.holla-harness/bin/holla install --agent claude,cursor 增加其他客户端入口。
- ~/.holla-harness/bin/holla update 获取配置通道的最新完整 Release 并更新本机运行时。
- ~/.holla-harness/bin/holla uninstall 移除所有托管的客户端入口和运行时，保留个人项目数据、团队文件与已有项目依赖。
- 已使用 v1.0 的项目仍可使用项目本地 CLI。不主动删除已有依赖或锁文件。
