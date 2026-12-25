# 任务、资料与验收

用 holla skill list 查看随包分发的指南。用 holla skill show requirement 读取单个指南。按需选择 git、frontend、design、figma、zeplin、mock、acceptance、bugfix 或 review。用户无需在全局目录额外安装。

收到链接、Google Docs ID 或标题先用 `holla skill show documents`。先复用当前会话已授权的原生连接器、插件或 MCP。缺少工具或需要登录时再加载 [connections](../skills/connections/SKILL.md)。使用 Google Workspace MCP 时优先用 get_doc_as_markdown 读取目标标签页、表格与评论，按需追溯已解决讨论。只有标题时先用 search_drive_files 定位。也支持当前用户可读正文的 Docs 或 Drive MCP，Confluence 核对目标实例，Figma 和 Zeplin 核对指定设计与状态。登录和授权在个人客户端完成。缺少权限时引导本人处理，Google 授权后用同一邮箱重试一次，仍需登录时先核对授权邮箱，禁止切换到浏览器或直连 HTTP 读取。用户主动提供的脱敏导出单列为离线来源。参见[连接步骤](../INSTALL.md#首次读取文档)。

只读分析直接返回各来源的读取范围和缺失项。开发任务将脱敏摘要和核实结果写到 requirement.md。团队共享任务中的历史记录不能证明本次会话有权限。

## 团队前端编码规范

系分、开发、修复和评审共用 [coding 指南](../skills/coding/SKILL.md)。通过 `holla skill show coding` 查看。Agent 根据当前应用的项目规则与工具配置执行，优先复用已有实现。系分写明复用路径和拆分依据，编码关注可读性、空值语义和副作用，评审按实际影响区分缺陷与建议。

简单改动优先保留在原文件。表单、列表、弹窗、房间检测、IM 和国际化六组示例随包安装，执行 `holla skill show coding --example form`，也可将 form 换成 list、dialog、room、im、i18n。

功能测试通过后仍需阅读 [review](../skills/review/SKILL.md) 和 [simplify](../skills/simplify/SKILL.md)。只读 Review 仅报告。精简限定在本次修改和直接相关逻辑，改动后复验。参阅[记录格式与状态](verification.md#代码质量自审)。

初始化和同步会把检测到的 hooks、composables、utils 候选目录写入 context/conventions.md。仓库特有约定可写在托管区块外。同步保留这些约定。已有 lint 和类型检查按项目配置运行，复用和可读性由 Agent 结合上下文检查。

## 国际化开发

界面、文案、格式化和语言资源变更自动加载 [i18n 指南](../skills/i18n/SKILL.md)。也可以直接说“帮我核对当前需求的多语言适配和待补翻译”。只读检查不初始化项目。工具识别不完整时先追查业务调用。真实项目保留已有翻译框架、命名方式和语言包维护流程。通过 `holla skill show i18n` 查看[验收与记录方式](verification.md#国际化验收)。

## 混合设计资料

设计任务使用 `holla skill show design`。具体画面或组件链接分别走 figma、zeplin，短链由 Zeplin MCP 解析。仅给项目列表时请补具体链接。可用 `holla design route --json` 从标准输入离线识别单条链接，组件短链加 --component。不会请求网络、存储原链接或检查登录。按需加载 [Zeplin 配置说明](../skills/zeplin/SKILL.md)。初始化时 --no-figma 和 --no-zeplin 可独立关闭对应项目指引。

## 双端适配

涉及页面、弹窗、样式或交互时自动加载 [responsive 指南](../skills/responsive/SKILL.md)。查阅 context/styling.md 和相邻页面，按两端设计差异安排样式、布局和交互。请求和状态由同一处维护。参见[双端验收](verification.md#双端验收)。

## 编写验收用例

新系分任务请先读[规则追踪与验证指南](verification.md)。完成开发后加载 verify-loop 与 release-check 指南。

任务目录 .harness/tasks/<id> 中的 acceptance.yaml 定义检查。每个 id 唯一，使用英文字母、数字、下划线和连字符。

```yaml
title: 编辑个人资料
targets: [mobile, desktop]
rules:
  - { id: R1, title: 首屏回显资料, source: 需求第1条, priority: critical }
cases:
  - { id: AC-01, title: 首屏展示昵称, rules: [R1] }
```

同目录 cases.mjs 使用默认导出。每个键对应一个异步断言函数，拿到新的 Playwright page、本地 url、mode、target 和 viewport。通过抛出异常报告失败。

```js
import assert from 'node:assert/strict'
export default {
  'AC-01': async ({page, url, mode}) => {
    if (mode === 'mock') await page.route('**/api/profile', r => r.fulfill({json:{name:'林夏'}}))
    await page.goto(url)
    assert.equal(await page.getByLabel('昵称').inputValue(), '林夏')
  }
}
```

- 运行前检查项目脚本和 cases.mjs。用隔离数据配置本地前端，避免开发代理转发生产请求。默认 Mock 模式阻止浏览器跨域网络请求，用例负责拦截同源业务接口。真实联调在已配置测试服务的项目中用 verify --real，脚本须遵循 mode，CLI 不修改项目环境变量。
- 已有本地开发服务可用 verify --existing。每个测试最多 30 秒。分端截图分别与 local/<id>/design/mobile.png、desktop.png 对照。历史单视口任务沿用 design.png，视觉结果需人工确认。仅使用脱敏图像。
- verify 退出码 0 表示交付状态 READY 或 READY_WITH_WARNINGS，1 表示失败、阻塞或代码已变化，2 表示未定义检查、缺少关联或有跳过项。原始报错留在终端，报告仅含检查摘要和截图。
- .harness/reports/<id>/index.html 和 result.json 是最近一次结果。mock/、real/ 分开保留各模式最近一次数据，mock.html 和 real.html 可单独查看。report 重绘最近报告，finish 汇总代码变更。工作区变化会标为过期，修改后重新运行 verify。

## 开发前确认系分

新功能自动生成 spec.md 和 questions.yaml。带 PRD 或技术文档的其他开发任务由 Agent 在 start 时传 --spec。已有任务运行 holla spec init 可开启，重复运行只补缺失模板。只读问答无需启动。详见 [Spec 指南](../skills/spec/SKILL.md)。

1. Agent 读取资料和相关代码，逐轮记录来源、问题与决议。按问题编号回答即可，已经明确的事项不用再回答。
2. 每轮用 `holla spec check --json` 复核，退出码 2 表示有问题或材料不完整。字段 ready 表示可展示最终版本，只有 allowed 为 true 才允许实施。
3. 即使没有疑问也要展示最终摘要。用户明确同意该版本后，Agent 用 `holla spec approve --revision <完整版本摘要>` 记录确认。用户调整内容时重新展示并确认。
4. 在 `holla status` 或 `holla spec status` 查看状态。draft 为草稿，clarifying 有未决问题，pending_approval 等待最终确认，approved 已确认，stale 需要重审，not_required 无需系分。
5. spec.md、questions.yaml、requirement.md、design.md、api.md、plan.md、acceptance.yaml 共同决定版本。远端资料变化需由 Agent 重新读取并同步来源版本。草稿和决策随任务保存，本机确认记录位于 local/<任务号>/approval.json，不会提交。换电脑后核对版本并重新确认。

系分未确认或过期时，verify 和 finish 返回 blocked 和非零退出码，保留历史验收证据。报告中的版本和时间对应当次验收。CLI 校验文件结构和版本，由 Agent 负责识别对话中的明确授权、判定内容是否完整和暂停编辑。外部编辑器仍能直接修改文件。
