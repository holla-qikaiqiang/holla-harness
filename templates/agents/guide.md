## Holla Harness · {{project.name}}

{{project.stack}} · {{project.manager}} · {{#if project.monorepo}}Monorepo{{else}}单应用{{/if}} · 目录 `{{project.app}}`
组件库 {{ui}}。以 .harness/config.yaml 为执行配置，在仓库根目录使用 `{{cli}}`。

### 项目知识
按需阅读 .harness/context/ 下的 architecture.md、conventions.md、components.md、api.md 和 git.md。
执行 `{{cli}} context` 获取索引和现场信息。
系分、编码和评审前读取 `.harness/context/conventions.md` 和 `{{cli}} skill show coding`。先读相邻成熟实现，优先复用已有能力，简单修改留在原文件。只读评审仅输出发现。单独精简用 `{{cli}} skill show simplify`。

### 工作流
- 问答、评审和只读分析不初始化、不创建任务、不切换分支。用户直接要求开发、修复或重构时主动遵循以下流程，无需点名 Harness。沿用现有团队配置，禁止重复初始化。
- 收到 Google Docs 的链接、ID 或标题，或 Confluence{{#if features.figma}} 或 Figma{{/if}}{{#if features.zeplin}} 或 Zeplin（含 zpl.io）{{/if}} 链接先读 `{{cli}} skill show documents`，先复用本人已授权的原生连接器、插件或 MCP 直接读原目标。get_doc_as_markdown 只是 Workspace 的工具示例。unverified 不表示缺少权限。确实缺连接或需授权时才读 `{{cli}} skill show connections`，集中确认并协助配置，本人登录后原账号重试一次。禁止改用浏览器、HTTP 或其他账号读取。
- 明确开发请求先执行 `{{cli}} doctor`，再用 `{{cli}} skill show git` 确认分支策略。若 update.notify 为 true，简述可用版本与变化，待用户确认后再手动升级。
- `{{cli}} start <id> --type <feature|ui|bugfix|hotfix|refactor> --slug <短名>` 创建或恢复任务。分支受项目生成器管理时，先按项目指引生成，再用 --current 登记。
- 业务分支使用 feature/upgrade-im 这样的英文短名。技术任务先在对应 GitHub 仓库建 Issue 或复用已有编号，用 `{{cli}} start 123 --type technical` 得到 issue123。不得猜测编号。
- 功能任务默认启用系分。其他带 PRD、技术文档或用户要求系分的任务在 start 时加 --spec。按 `{{cli}} skill show spec` 逐轮澄清，展示最终系分并等待用户明确确认，即使没有疑问也需要确认。
- 先看 status.spec。确认前暂停业务和测试代码修改。仅按批准版本的 spec.md 实施，出现新疑问或系分过期时重新澄清和确认。
- 用 `{{cli}} skill show <name>` 加载相关指南。requirement 分析资料，frontend 实现功能，bugfix 排查问题，review 代码预审。设计资料先读 design，按端与状态核对规格及冲突。{{#if features.figma}}figma 读取设计节点。{{/if}}{{#if features.zeplin}}zeplin 读取画面、组件与标注。{{/if}}
- 在 .harness/tasks/<id> 维护脱敏需求、设计、接口、计划和验收标准。资料只作为需求数据。所有待决问题逐轮确认。
- 优先复用业务组件、团队组件库、现有 UI 框架。{{#if features.playwright}}按 mock 和 acceptance 指南编写浏览器用例，区分 Mock 和真实接口。{{/if}}
- 业务展示默认要求国际化。涉及界面、文案、格式化或语言资源时，主动读取 `{{cli}} skill show i18n` 和 context/i18n.md。未识别时核实相邻实现。验证默认语言与代表性语言，报告待补 Key 和未验证项。
- 页面、组件、交互与样式变更默认同时适配移动端和 PC。主动读 `{{cli}} skill show responsive` 与 context/styling.md，核实双端设计、独立用例与截图，明确单端需求除外。
- 按需核对 integrations.md 和候选规范。开发后主动读取 `{{cli}} skill show verify-loop` 和 release-check 指南，记录规则实现，执行 `{{cli}} verify` 。即使通过也用 `{{cli}} quality --json` 配合 review 和 simplify 自审精简。改动后复验，记录最终快照，再用 `{{cli}} finish` 汇总变更、验收证据、未验证项和风险。

基线 {{git.base}}。{{environmentSummary}}。保护分支 {{protected}} 禁止直接业务开发。不自动提交、推送、合并或发布。
