# Holla Harness

将 CLI 与共享 Skills 安装在开发者用户目录，跨项目使用。个人初始化不往业务仓库写 Harness 文件。团队模式可以提交公共指引和工程规则。支持 macOS 与 Linux。

## 直接让 Agent 安装

> 阅读 https://raw.githubusercontent.com/holla-qikaiqiang/holla-harness/v1.10.0/INSTALL.md ，给当前 Agent 安装用户级 Holla Harness 并验证。不要修改业务仓库。

[安装与升级](INSTALL.md) · [Agent 入口](bootstrap/holla-harness/SKILL.md)

## 更新已安装的 Agent

v1.1.0 用户执行一次 `~/.holla-harness/bin/holla update` 并重新打开会话。v1.2.0 起，用户级 doctor 和验收通过后的 finish 会检查 GitHub Release，默认每 24 小时一次，有新版时提示。可随时用 `~/.holla-harness/bin/holla update --check` 查询。详见 [更新与回滚](docs/updates.md)。

## 先跑一个完整示例

源码仓库使用 Node.js 22.13 以上、npm 和 Git，面向 macOS / Linux。

```bash
npm ci
npm run setup
npm run demo
```

打开最后打印的 index.html。示例在 .demo/ 下新建独立 Git 项目，运行 Vue 参考实现、Vite 构建和八条 Playwright Mock 用例。每条用例分别在手机和 PC 执行。移动端用模拟 Zeplin 规格检查计算样式，PC 端用原创 SVG 模拟 Figma 参考图。运行 npm run practice 获得留空的页面、同一套资料和验收测试，使用自己的 AI 工具完成练习。两种模式都不会推送代码。

运行 `npm run demo:room`，查看时序、翻译回退和 PC 分栏缺陷导致的失败报告，以及恢复参考实现后的复查报告。

## 在自己的项目接入

安装后在前端项目中打开新会话，直接说“帮我开发编辑个人资料功能，PRD 和设计稿见下方链接”。Agent 加载 Skill 后先复用团队配置，其次复用个人配置。新项目自动完成个人初始化，再按项目约定开始任务。目标应用或基线有歧义时先核实。新功能仍需确认最终系分。只读提问和文档阅读不会触发初始化。

客户端未自动匹配 Skill 时可补一句“用 Holla Harness 继续”。需要自己检查项目接入状态或为团队生成指引时，可在 Git 根目录操作。

```bash
# 准备开发，缺少配置时自动创建个人配置
~/.holla-harness/bin/holla prepare --json
# 或预览团队共享模式
~/.holla-harness/bin/holla init --shared --dry-run
```

> 开发 PROFILE-001 编辑个人资料。PRD、Confluence 技术文档和 Figma 见下方链接。按项目规则创建分支，优先用 Mock 验收，给我报告和待确认项。

也可直接让 Agent 只读分析资料，无需建分支。v1.3.0 起，Agent 按[文档指南](skills/documents/SKILL.md)通过本人已授权的原生连接器、插件或 MCP 读取 Google Docs / Drive、Confluence、Figma 或 Zeplin。首次连接请按[个人授权说明](INSTALL.md#首次读取文档)操作。团队共享规则由负责人审阅 `holla sync --shared --dry-run` 后同步。

v1.5.0 起，单独的 `holla init` 默认个人模式。原先用裸命令生成团队文件的脚本请改为 `holla init --shared`。已有团队配置无需重新初始化。

### 开发前先确认系分

功能开发默认使用[系分确认流程](docs/skills.md#开发前确认系分)。Agent 结合资料和代码逐轮澄清，展示最终系分并等待你明确确认，再写业务和测试代码。通过 `holla status` 查看未决问题与版本。带 PRD 或技术文档的其他开发任务同样适用。

`holla start LIVE-MASK-BAN` 默认生成 `feature/live-mask-ban`。已有分支保持原名，可按[迁移指南](docs/git-workflow.md#从旧长分支迁移)预览本地改名。

### 团队编码规范

v1.10.0 优先使用当前 Agent 已能读取资料的个人连接。只有缺少连接或登录失效时才进入[首次接入与授权](skills/connections/SKILL.md)。无需提前配置所有平台。

v1.9.0 支持混合设计来源。例如移动端提供 Zeplin Screen 分享链接，PC 提供 Figma 节点链接。按端与状态核对规格、交互和视觉证据。查看[设计分析](skills/design/SKILL.md)、[Zeplin 个人授权](skills/zeplin/SKILL.md)及[设计验收](docs/verification.md#设计验收)。

v1.8.0 的[双端适配指南](skills/responsive/SKILL.md)默认覆盖 PC 和手机。两端可以采用不同布局和交互，共享业务逻辑。报告分别列出两端截图、语言验证和未验证项。查看[双端验收示例](docs/verification.md#双端验收)。

v1.7.0 将[业务国际化](skills/i18n/SKILL.md)作为默认开发要求。沿用项目现有翻译方式，验证默认与代表性语言，按需要覆盖长文案和 RTL。验收报告列出待补 Key、使用位置和回退证据。查看[国际化验收示例](docs/verification.md#国际化验收)。

v1.6.0 在首次功能验证后加入[自审与精简](docs/verification.md#代码质量自审)。直接说“用 Harness 精简当前需求代码，保持功能行为不变”即可单独使用。只想看建议时说“只读 Review，不要修改”。`holla quality --json` 可只读查看任务变更、已有工程检查和自审状态。

系分、实现和评审共用[前端编码规范](skills/coding/SKILL.md)。通过 `holla skill show coding` 可查看复用顺序、可选链和空值处理、可读性、Hook 与组合式函数的拆分示例。项目特有约定保留在 context/conventions.md 的托管区块外。

### 开发后验证与修复

v1.4.0 将需求来源、规则、代码位置与验收用例关联起来。Agent 按 [Verify Loop](skills/verify-loop/SKILL.md) 最多修复三轮。查看 [交付报告与试点指南](docs/verification.md) 了解人工证据、提测前检查、覆盖率和兼容策略。

## 工程维护

- npm test 执行单元与临时仓库集成测试。HOLLA_E2E=1 npm test 加跑真实浏览器演示。
- npm pack 自动构建，包内含 CLI、Skill、模板及使用文档。私有发布目标为 GitHub Packages，交由有权限的维护者发布。
- npm 10 安装开发依赖时使用仓库 .npmrc 的兼容模式，避开 Vitest 可选 peer 依赖解析错误。业务项目无须此设置。

[快速体验](docs/quick-start.md) · [初始化](docs/project-init.md) · [Git](docs/git-workflow.md) · [开发与验收](docs/skills.md) · [排错](docs/troubleshooting.md)
