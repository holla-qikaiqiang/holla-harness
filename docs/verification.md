# 从业务规则到提测报告

开发者可直接说“按 Harness 完成系分、开发和验证，最后给我提测报告”。Agent 负责判断实现语义、运行检查和修复。CLI 核对结构、文件与执行证据，不调用模型，不自动编辑业务代码。下文的 holla 可替换为 `~/.holla-harness/bin/holla`。在 Git 根目录执行，个人模式追加 --local，所有相对路径以 context 返回的 root 为准，代码路径例外。

## 升级

发布后执行 `~/.holla-harness/bin/holla update`，重新打开 Agent 会话。无需重新初始化项目。负责人可先执行 `holla sync --shared --dry-run`，再自行决定是否同步。升级本身不写业务仓库。同步仅更新托管区块，保留手写约定、已有配置和任务。

旧系分的版本算法不变。旧任务无 rules 时保留原验收方式，coverage 为 null。主动升级时补齐规则和新版系分章节，按新 revision 重新确认。新建需系分的任务默认启用规则追踪。

## 识别工程约束

运行 `holla context --json` 查看 facts.conventions.items。init 和 sync 默认生成 context/i18n.md 和 context/styling.md。facts.conventions.responsive 提供样式、断点、设备、触摸和 SSR 线索。integrations 文档按识别结果生成。facts.conventions.i18n 提供目标应用的语言资源、默认与回退语言、支持语言、同步工具、格式化和布局方向线索。缺少证据时保留待核实项。扫描基于依赖名、脚本名、Git 文件列表及目标应用的常见源文件。最多读取约 12 MiB，单文件超过 512 KiB 只检查路径。truncated 表示扫描不完整。候选线索不能证明所有调用点都适用。

- unknown 表示未发现证据。项目不必为此引入依赖。
- candidate 需核对相邻页面、构建配置或询问项目维护者。
- confirmed 来自 config.yaml 中的明确说明。配置前先取得依据。以下均为可选示例，protectedFiles 仅用于任何情况下都禁止在任务中变更的路径，正常生成流程会改写的文件应当只做提醒。

```yaml
conventions:
  confirmed:
    i18n: 使用 src/i18n.ts 中的 useTranslation，按团队脚本生成语言包
    styling: 复用主题变量，按现有断点验证两套布局
  protectedFiles: [src/vendor/pinned.ts]
```

## 在确认前设计验收

在 tasks/<任务号>/spec.md 写清关联模块与依赖、业务规则清单、状态与触发、异常与边界、项目约束和规则对应关系。即使上游不在开发范围内，也要检查它对当前功能的限制。冲突、建议和用户决定逐轮记录在 questions.yaml。

```yaml
title: 自习室提醒
rules:
  - { id: R1, title: 进入十秒后才累计, source: 房间协议第1节, priority: critical }
  - { id: R2, title: 设备断连后停止采样, source: 设备说明第2节, priority: normal }
cases:
  - { id: AC-01, title: 准备期结束, expected: 首个有效样本时累计为零, rules: [R1] }
  - { id: AC-02, title: 拔出设备后不再采样, rules: [R2], manual: true, real: true }
```

在 acceptance.yaml 中声明规则和用例。每项 title 写明预期，或用 expected 另列。规则优先级默认 normal。每条 critical 规则必须有关联用例。全部已声明用例都参与结论。用 `holla spec check --json` 复核，展示最终摘要并获得用户明确同意后才批准该 revision 和实施。结构检查无法替代业务判断。

## 双端验收

新建 feature 和 ui 的模板默认包含两个目标。其他类型涉及界面时，Agent 在确认范围时补充 targets。纯逻辑任务可以省略。指定单端时在系分写明依据。旧任务不声明 targets 就沿用 verify.viewport 与 local/<任务号>/design.png。

在项目 config.yaml 的 verify 下按需覆盖视口。下面是默认值，按项目或设计稿的 CSS 像素调整。旧配置没有 viewports.mobile 时沿用 viewport。验收尺寸与项目断点分别维护。

```yaml
verify:
  viewports:
    mobile: {width: 390, height: 844}
    desktop: {width: 1440, height: 900}
```

以下 acceptance.yaml 示例演示共享用例、两端专属交互和额外宽度。

```yaml
title: 设置面板
targets: [mobile, desktop]
designs:
  mobile: {source: reference, caseId: OPEN}
  desktop: {source: inferred, caseId: OPEN}
rules:
  - {id: R1, title: 可打开和关闭设置面板, source: 设置流程, priority: critical}
cases:
  - {id: OPEN, rules: [R1], title: 两种语言下标题完整显示, kind: layout, locales: [zh, en]}
  - {id: SHEET, rules: [R1], title: 触摸关闭底部面板, kind: interaction, targets: [mobile], widths: [320]}
  - {id: DIALOG, rules: [R1], title: Esc 关闭并恢复焦点, kind: interaction, targets: [desktop], widths: [1920]}
```

- targets 仅允许 mobile 与 desktop。用例继承任务范围或选取其子集，spec check 检查每端都有用例。kind 省略时为 functional。额外 widths 仅供自动用例，每个宽度独立执行。上例三条用例共运行六次。
- cases.mjs 接收 `{page, url, mode, target, viewport}`。每次使用新的浏览器上下文。手机模拟启用触摸和移动 UA。跨断点保留草稿等连续操作需在同一次用例内调整 page.setViewportSize，检查断点前、断点处、断点后，结束前恢复 viewport。脚本每轮运行一次。
- 在 local/<任务号>/design/ 放置脱敏 mobile.png 和 desktop.png。designs 可选，reference 表示要求有本端参考图，inferred 表示按已确认的项目规范推导，missing 表示无稿。在 design.md 写明来源与待确认项。caseId 指定对照状态，默认取本端首张主视口截图。视觉一致性需要实际核对。
- 人工项设 manual 为 true，分别登记，例如 `holla evidence --case OPEN --target mobile --file phone.png --result pass` 和 `holla evidence --case OPEN --target desktop --file pc.png --result pass`。文件先放入 local/<任务号>/evidence/。PNG 会复制到本地报告。需要真实设备或接口的项目单独列项，必要时设 real 并用 --real 登记及验证。浏览器模拟无法验证真实键盘、Safari 或 RTC。
- 在 responsive.targets 查看每端结果。报告按模式、端、用例及附加宽度存图。布局或交互显示 0/0 表示未单列该类用例。各端分别检查默认语言和代表性语言。所有目标和附加宽度通过才计为一条用例通过。缺必要截图或语言证据为 INCOMPLETE，任一端失败为 BLOCKED。缺稿或推导保留提醒，明确要求的参考图缺失为 INCOMPLETE。修改设计参考、配置或运行截图后，重新执行 report 或 finish 检查过期状态。

## 设计验收

按画面状态在 design.md 写明平台、脱敏标识、版本、单位换算及协议。来源以已确认决议为准。参考 [acceptance 示例](../skills/acceptance/SKILL.md)。例如移动端只有 Zeplin 规格，PC 有 Figma 参考，错误状态另有导出图。

```yaml
title: 资料表单
targets: [mobile, desktop]
designs:
  mobile: {provider: zeplin, source: specs, caseId: OPEN}
  desktop: {provider: figma, source: reference, caseId: OPEN}
cases:
  - {id: OPEN, title: 手机单列和 PC 分栏，按钮高 52px, kind: spec}
  - id: ERROR
    title: 失败保留输入
    kind: interaction
    design:
      desktop: {provider: offline, source: reference}
```

主参考图放在 local/<任务号>/design/desktop.png，独立状态放在 design/desktop/ERROR.png。用例 design 可直接填单个来源，或按端覆盖。省略时继承。provider 可选，旧任务继续使用原始对照。source 为 missing 且指定平台时默认必要，明确非必要可填 required: false。必要资料缺失判 INCOMPLETE。inferred 保留推导提醒。

specs 要求对应端有实际通过的 kind: spec 用例，指定 caseId 时检查该用例。状态独立声明 specs 时在该用例核实。失败判 BLOCKED，通过但没有整屏对照为 READY_WITH_WARNINGS。参考图只提供视觉核对依据。responsive.targets 的 specs 按用例编号计数，designGaps 列出证据缺口。Mock 和真实验收分开。无远程轮询，重新读取后更新已确认规格、用例或本地参考图，重跑报告核实过期状态。

## 开发后按证据复查

1. 沿规则逐个定位实现，在 local/<任务号>/implementation.json 记录，revision 取 spec.revision，路径相对 Git 根目录。无对应实现写空数组。仅有关联记录不足以证明实现正确。此文件不影响系分确认，变更后验收需要重跑。
2. 在 cases.mjs 写断言。人工项先完成实际验证，再将非空脱敏文件放在 local/<任务号>/evidence/。只用英文、数字、点、下划线或连字符命名。用下方 evidence 命令记录结果，失败填 fail。文件名、摘要和时间写入结果，证据正文留本机。CLI 核对证据完整性，真实性由验收人负责。
3. 执行 verify。默认 Mock，real 标记的项在 Mock 下跳过。只在确认安全测试环境后才用 --real，人工证据也要匹配模式。每次运行独立计算全部用例，不拼接不同模式的通过记录。
4. 首次验证即使通过也按 verify-loop、review 和 simplify 自审。代码有变时更新实现关联，复跑相关测试、补齐当前快照的证据，执行同模式 verify --repair 完整复查。通过后可在新快照上精简复验。精简与修复共用三轮上限，同一系分版本和模式下普通 verify 不重置计数。达到三轮、连续两轮无进展或外部阻塞时停止自动修改。记录见 local/<任务号>/verification-history.json。
5. 复核最终变更，登记自审并用 finish 汇总。用户联调调整保留原样。需求或契约变化回到系分确认。


```json
{"revision":"替换为完整 revision","rules":{"R1":["src/room.ts"],"R2":["src/device.ts"]}}
```

```bash
holla evidence --case AC-02 --result pass --file device.png --real
holla verify --real --json
# 仅在实际修复后执行
holla verify --real --repair --json
holla release-check --json
holla report --json
holla finish --json
```

## 解读结果

verify 自动执行 release-check，检查相对任务基线的变更及 Git 未忽略的新增文件。对常见前端源码和配置的新增行做启发式检查，排除测试、依赖和构建目录。超过 1 MiB 的相关文件提示人工检查。BLOCKER 用于明确禁止变更的路径，WARNING 用于疑似联调残留、硬编码文案、可能含隐私的日志等，INFO 用于范围和性能提醒。报告只展示风险位置和类别，不判断修改者。独立扫描写入 local/<任务号>/release-check.json，命中阻塞时退出 1。业务语义、生成流程、跨文件影响仍须人工或 Agent 复核。

reports/<任务号>/index.html 与 result.json 展示当前报告。status 表示工程与用例执行情况，交付判断读取 deliveryStatus。report 与 finish 重新检查工作区和人工证据，静态 HTML 不监控磁盘。mock/ 和 real/ 各自保存该模式最近一次执行结果。

| deliveryStatus | 含义 | verify 退出码 |
|---|---|---|
| READY | 必要验证及实现关联完整 | 0 |
| READY_WITH_WARNINGS | 存在非阻塞提醒，核对后再提测 | 0 |
| INCOMPLETE | 缺用例、实现关联、人工证据或存在跳过 | 2 |
| BLOCKED | 系分未批准、检测失败或违背明确约束 | 1 |
| STALE | 代码、分支、系分、映射或证据已变更 | 1 |

验收设计、实现关联、业务验证均以规则总数为分母，分别统计有关联用例、所有映射文件存在、关联用例非空且全通过的规则数。STALE 的覆盖率仅代表历史运行。报告中的 Mock 通过只覆盖模拟范围。缺少设计对照、真实服务和设备联调时另行说明，必须完成的项目应显式声明为用例。

## 国际化验收

业务项目默认检查本次改动中的可见文案。即使项目使用自定义国际化封装，release-check 也会提示疑似硬编码。逐行扫描无法判断完整渲染语义，跨行模板、变量来源及翻译动态拼接仍需 Agent 复核。确认存在硬编码、裸 Key、参数错误或切换后未更新时，通过失败用例或质量 BLOCKER 阻塞交付。

在 acceptance.yaml 为语言用例声明实际断言的 locales。默认语言加一种代表性语言，按项目追加长文案或 RTL。需要回退的用例同时声明 fallbackKeys。下面的 R5 指任务中已定义的展示规则。

```yaml
cases:
  - {id: LANG, title: 中英文动态计数和长提示均可见, rules: [R5], locales: [zh, en]}
  - {id: FALLBACK, title: 英文缺失重试文案时回退中文, rules: [R5], locales: [en], fallbackKeys: [retry]}
```

通过项目入口切换语言，在 cases.mjs 中逐项断言。浏览器执行器复用现有用例，声明 locales 本身不会改变浏览器语言。人工验收沿用 manual 和 evidence。项目环境无法切换第二种语言时保留必要用例和缺口。

在最终快照的完整 quality record 输入中增加 [i18n 摘要](../skills/i18n/SKILL.md#交付清单)。方法、默认语言、复用和新增 Key 由 Agent 核实。待补项按语言填写 key、file、locale，已验证回退时附 fallback 和 caseId。不得手填测试状态。纯逻辑无展示影响时可注明不适用及理由。

HTML 和 result.json 的 i18n 汇总同一快照的语言用例和待补清单。每条待补项需有实际通过的同语言、同 Key 回退用例。合法回退保留 WARNING，缺少必要语言或回退证据为 INCOMPLETE，已运行的语言用例失败则 BLOCKED。旧任务未声明语言用例且没有国际化摘要时显示未统计，过期时不沿用旧结论。其他交付约束仍然生效。

## 示例和试点

源码仓库中运行 `npm run setup` 后执行 `npm run demo:room`。脚本在临时项目故意引入两个时序缺陷、裸 Key 回归和仅在 PC 视口触发的分栏缺陷，再恢复参考实现并复查。回退通过后仍有待补英文翻译，最终应显示 READY_WITH_WARNINGS。它打印修复前后两份报告，使用 Playwright Clock 模拟时间和本地事件，不接入设备或真实服务。Vitest Fake Timers 示例在 tests/unit/room.test.ts。演示中的批准仅用于合成资料。

试点选择实时通信、普通业务页、公共组件库各一项。每项从相同提交复制三份隔离工作区，固定模型、客户端、需求资料和用户决策，分别用原生 Agent、v1.3.0、v1.4.0 完成。由独立评审者按同一份隐藏回归清单核对。单独记录环境阻塞和开发者联调改动。内部记录表每种组合填一行，未经脱敏不得公开。

| 任务类型 | 版本 | 关键规则关联数/总数 | 未验证误通过 | 规范遗漏 | 擅改验收 | 提测遗漏 | 重复提醒 | 升级意外修改 |
|---|---|---|---|---|---|---|---|---|
| 待试点 | 待填 | — | — | — | — | — | — | — |

重复提醒只计已给出信息仍需重述的次数，排除新增决策。目标为关键规则全部关联，误通过、国际化遗漏、擅改验收、意外修改均为零。提测遗漏与重复提醒相对 v1.3.0 的目标降幅分别为 50% 和 30%。基线为零时列绝对数。未收集试点数据前不据此宣称收益。

## 代码质量自审

Agent 负责阅读代码并做判断。单独运行 CLI 不会启动模型、修改源码或自动得出“已评审”。用户只要求 Review 时，读取变更，直接报告发现，跳过记录和精简。

1. 在任务分支运行 `holla quality --json`。files 按任务 revision 到当前工作区的净变化统计，含已提交、暂存、未暂存和未忽略的新文件，排除 .harness。移动按删除和新增计，staged 另列暂存路径。二进制或无法计数的文件行数为 null，参见 totals.uncounted。按 module、type 定位相邻实现。checks 复用当前快照已有的工程脚本结果，缺少结果显示 unverified，不运行脚本。rules 列出规则与实现文件。统计只用于定位，不能作为质量得分。
2. 对照项目硬规则、配置、相邻实现和批准的需求，核对主流程、状态更新、错误恢复与清理。只在有实际维护收益时精简。没有变化无需重新验收。
3. 用 `holla skill show simplify` 查看输入约定。通过标准输入向 `holla quality record --json` 写入最终快照的完整摘要。以下 JSON 仅示意，snapshot 取自实际审查时的 quality 输出。scope 至少一项，improvements 和 findings 可为空。每条发现都要定位到变更文件及行号。

```json
{
  "snapshot": "<被审查的快照>",
  "scope": ["编辑入口、提交防重和异常恢复"],
  "improvements": ["使用同一保存状态派生按钮和提示"],
  "findings": [
    {
      "level": "INFO",
      "file": "src/Profile.vue",
      "line": 27,
      "problem": "简介长度计算使用数组展开",
      "impact": "超长粘贴时可能增加分配，尚未实测",
      "suggestion": "在目标设备测量输入延迟后再决定是否优化"
    }
  ]
}
```

记录存放于 context 返回的 root 下的 local/<任务号>/quality.json。个人模式位于用户目录，团队模式使用 Git 忽略的本地目录。只记录脱敏摘要，禁止源码、内部文档原文与个人凭据。记录不改变系分版本。写入后刷新当前验收报告，同一轮自审不占用修复次数。

HTML 与 result.json 的 quality.review 会显示未评审、已评审或已过期。旧版任务可以继续使用。缺少自审不增加阻塞条件。当前快照上有明确缺陷或违反项目硬规则时记录 BLOCKER，交付变为 BLOCKED。WARNING 使原本可交付的结果显示 READY_WITH_WARNINGS。INFO 不改变交付结论。工程 status 独立保留。代码变化后用 report 刷新过期状态，重新验收和复审后再判断。

## 前端盲评试点

在三个独立场景分别比较 v1.5.0 和 v1.6.0。简单页面添加提示按钮，表单支持失败重试与并发防护，实时房间处理角色变化、重连与定时器清理。每对从相同 Git 提交开始，固定模型、推理设置、需求材料、业务决策、测试环境和验收脚本，使用独立会话。保存生成的原始 diff 和验证证据，去掉版本标识后随机安排 A/B 阅读顺序。由熟悉项目的前端同事独立评审，再揭示版本。

| 场景 / 样本 | 有效 Review 分钟 | 拆分与抽象意见 | 命名与可读性意见 | 无关改动 | 需求偏离 | 精简漏检回归 | 具体返工位置 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 简单页面 A/B | 待测 | | | | | | |
| 异步表单 A/B | 待测 | | | | | | |
| 实时状态 A/B | 待测 | | | | | | |

有效时间排除排队和等待构建。同一根因按一次返工计，记录触发条件及影响。按场景报告样本量与配对差异，基线非零时计算相对降幅。目标为耗时降低 30%、拆分与抽象意见降低 50%、命名与可读性意见降低 40%，后三类风险各为零。自动化测试与示例只能验证机制，真实收益待盲评。
