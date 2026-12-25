---
name: figma
description: 根据 Figma 节点或导出参考图还原 UI，并提供相同视口的对照证据。
---

开发任务先检查 status.spec。带 PRD 或技术文档时必须启用系分。需要系分时按 holla skill show spec 逐轮确认，批准前仅分析和整理验收条件，暂停业务及测试代码修改。

输入为目标节点链接或授权导出的图。读取项目组件清单和样式变量。收到链接时先按 holla skill show documents 核对本人连接和授权。先复用本人已授权的原生连接器、插件或 MCP。按文件和 node-id 请求设计上下文、截图和相关变量，按需获取资源。缺少连接或 OAuth 失效时按 connections 引导本人授权并重试原节点，仅在用户主动提供时使用脱敏截图和尺寸标注，不能推测已确认的交互。

在 design.md 记下视口、状态、字体、间距、颜色和资源来源。写代码前按 holla skill show coding 查找可复用组件和交互逻辑。依次查找业务组件、团队库、项目 UI 框架，再新增。保留真实布局和可访问交互，避免将整页图片作为实现。

默认读 `holla skill show responsive`。先识别链接对应端，在同文件相关页面、Section 与相邻 Frame 查找另一端。依据功能名、页面状态、组件层级、标注和尺寸交叉匹配，禁止只凭宽度配对。分别读取布局、资源、字体、间距与交互说明。将双端差异写入 design.md 与系分。

单端缺稿时沿用相邻双端实现并标明推导来源。两端规则冲突或无法确定的交互交给现有系分确认。无稿记录实际布局与未核实部分。按端保存已授权脱敏参考图到 root/local/<id>/design/mobile.png 和 desktop.png。用 designs 中的 caseId 对齐设计状态与实际截图，按项目视口核对换行、布局与偏差。旧单视口任务沿用 design.png 和 verify.viewport。截图本身不能证明像素一致。

遵循 design 的统一流程。支持 figma.com/design/ 和 figma.com/file/。混合任务按端和状态标明 Figma 的适用范围。只读分析不落盘，不下载资源。
