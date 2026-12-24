---
name: mock
description: 用 Playwright 在测试层模拟前端接口的正常、空、异常、延迟与重复提交。
---

开发任务先检查 status.spec。带 PRD 或技术文档时必须启用系分。需要系分时按 holla skill show spec 逐轮确认，批准前仅分析和整理验收条件，暂停业务及测试代码修改。

输入为任务 api.md 及 cases.mjs 中的 page 和 mode。仅在 mode 为 mock 时，于页面导航之前注册 page.route，按路径及 method 匹配。项目存在代理时必须覆盖所有可能写入的路径，使用本地隔离配置。

用 route.fulfill({json: ...}) 返回脱敏正常数据、空数组或业务失败码，用 route.abort() 模拟断网。延迟返回时检查 loading，统计 PATCH 次数验证重复点击。保存后更新用例内的模拟对象，再刷新验证读取。每条用例创建独立状态。

真实模式使用经确认的测试环境，不注册路由替身，不连接生产。无法获得测试账号或可用响应时报告阻塞。Mock 代码只放测试目录，不改生产构建入口。
