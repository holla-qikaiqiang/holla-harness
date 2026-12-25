---
name: responsive
description: 前端页面、弹窗、组件、交互和样式变更的移动端与 PC 设计分析、实现、评审和分端验收。适用于双端设计不同、单端缺稿、跨断点与触摸问题。
---

## 确认两端范围

涉及界面默认同时覆盖 mobile 和 desktop。用户明确指定单端时记录依据，纯逻辑沿用原验证。只读请求只分析，不初始化、切分支或写文件。已有任务先看已批准系分，不擅自修改历史验收范围。

1. 读项目指引、context/styling.md 和 `holla context --json` 的 facts.conventions.responsive。缺少文件或未识别时仍查样式入口、构建配置和相邻的一至两个成熟页面。确认实际断点、容器、单位转换、设备工具、SSR 逻辑及 PC 样式注入条件。例如 .pc.less 已由插件包装时沿用原流程，避免重复媒体查询。
2. 按 design 指南分别读取 Figma 与 Zeplin，匹配同一功能与状态的两端节点。在 design.md 记录各端来源、尺寸、状态、资源和差异。单端缺稿先参考同项目双端页面，能推导的标注依据。涉及新的交互、布局决策或业务冲突时在 Spec Loop 集中澄清。无稿沿用现有组件和规范，不冒充已对照。
3. 在现有页面结构、工程约束和验收标准中明确入口、权限、状态、适配差异、共享能力、断点切换后保留的数据。不增加单独确认环节。审批前不改业务和测试代码。

## 按差异实现

- 字号、颜色、间距和显隐优先原组件与现有 CSS。布局变化用 Flex、Grid 或项目断点。避免等比放大手机稿、简单缩小 PC 页面或为样式新增 JS 监听。
- PC 居中弹窗与手机底部弹层可复用内容与容器。桌面表格和手机卡片共享数据和操作。只在结构和交互独立时分视图。独立生命周期才值得提取 Hook 或 Composable。
- 单一入口负责数据请求、校验、权限、状态、计时、IM、RTC、埋点和翻译。核对隐藏视图是否仍挂载、重复请求或订阅。跨断点保留草稿、选中项和进度。不要混用视口宽度、触摸能力和 UA，SSR 检查首屏与水合一致性。

## 准备验收

按 context 返回的 root 和固定模式工作。新建界面任务在 acceptance.yaml 声明目标，修复或重构涉及界面也要补上。范围调整按原审批规则处理。下面为片段，启用规则追踪时每项还要关联 rules。

```yaml
targets: [mobile, desktop]
designs:
  mobile: {source: reference, caseId: OPEN}
  desktop: {source: inferred}
cases:
  - {id: OPEN, title: 提醒和计数正确, locales: [zh, en]}
  - {id: SHEET, title: 触摸关闭底部弹层, kind: interaction, targets: [mobile], widths: [320]}
  - {id: DIALOG, title: 宽屏弹窗保持居中, kind: layout, targets: [desktop], widths: [1920]}
```

用例默认继承任务目标。designs 可选，source 为 reference、inferred 或 missing，caseId 用于匹配同一状态。参考图放在 root/local/<id>/design/mobile.png 和 desktop.png。不要跨端复用设计图。verify.viewports 中各端尺寸使用项目或已确认设计的 CSS 像素，默认 390×844 和 1440×900，不能据此推断业务断点。

在 cases.mjs 用 `async ({page,url,mode,target,viewport})`，共享同一验收编号，分别断言目标端行为。自动用例在每个视口独立运行。widths 为附加宽度，每个宽度单独执行和留图。涉及跨断点状态时，在同一用例内用 page.setViewportSize 查断点前、断点处、断点后，并在结束前恢复 viewport 与目标截图状态。检查实际元素位置和操作结果，不能只看屏幕宽度。

- PC 检查最大宽度、侧栏、低窗与缩放、Hover、鼠标、Tab 顺序、键盘关闭、焦点恢复、滚动条及固定区域。
- 手机检查项目最小宽度或 320px、触摸与手势、横竖屏、滚动穿透、动态高度、安全区域与键盘遮挡。宽屏场景按需补 1920px。
- 涉及文案时按 i18n 指南在每端分别测试默认及代表性语言、参数、回退、长文案和 RTL。核对换行、裁切、按钮可达性、非预期横向滚动。
- Chromium 模拟无法证明真机 Safari、软键盘、媒体设备兼容。需要真机时声明 manual，用脱敏 PNG 分别执行 `holla evidence --case ID --target mobile --result pass --file mobile.png` 和对应的 desktop 命令。按实际结果登记，真实接口另加 --real。不得复用另一端的证据。
- 运行 verify，核对 responsive.targets、截图与设计差异。缺必要证据保持未完成，确证缺陷按 verify-loop 修复并同模式完整复验，共用三轮预算。报告未核实的设计和真机范围。
