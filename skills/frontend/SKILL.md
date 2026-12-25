---
name: frontend
description: 在现有前端项目中实现新功能或重构，按本地技术栈复用组件、路由和 API。
---

输入为任务目录和项目上下文。先用 holla context 识别应用路径，检查相邻页面、组件、路由、状态管理和请求封装。Monorepo 只改目标应用与必要共享模块。

编码前读取 holla skill show coding 和项目 context/conventions.md。先读一至两个相邻成熟实现，确认请求、类型、国际化、样式和状态惯例。复用语义一致的能力，优先原文件或文件内具名函数，确有独立维护收益才拆。验证前按同一规范自查本次改动。

新功能和带 PRD 或技术文档的开发任务必须按 holla skill show spec 确认系分。检查 status.spec.allowed，未通过时暂停编码。以批准的 spec.md 为准，参考 plan.md 实现最小功能，覆盖加载、空、成功、失败、取消与重试中适用的状态。遵循设计变量与可访问标签。接口未上线时在浏览器测试层 Mock，应用保留真实请求路径。重构先固定现有行为再变更，记录等价性证据。

完成后读取 acceptance 和 verify-loop 指南，首次验证通过也要按 review、simplify 自审精简，改动后复验并记录未覆盖场景。规范或来源冲突时停在受影响步骤，说明依赖。
