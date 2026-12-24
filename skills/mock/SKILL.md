---
name: mock
description: 用 Playwright 在测试层模拟前端接口的正常、空、异常、延迟与重复提交。
---

开发任务先检查 status.spec。带 PRD 或技术文档时必须启用系分。需要系分时按 holla skill show spec 逐轮确认，批准前仅分析和整理验收条件，暂停业务及测试代码修改。

输入为任务 api.md 及 cases.mjs 中的 page 和 mode。仅在 mode 为 mock 时，于页面导航之前注册 page.route，按路径及 method 匹配。项目存在代理时必须覆盖所有可能写入的路径，使用本地隔离配置。

用 route.fulfill({json: ...}) 返回脱敏正常数据、空数组或业务失败码，用 route.abort() 模拟断网。延迟返回时检查 loading，统计 PATCH 次数验证重复点击。保存后更新用例内的模拟对象，再刷新验证读取。每条用例创建独立状态。

真实模式使用经确认的测试环境，不注册路由替身，不连接生产。无法获得测试账号或可用响应时报告阻塞。Mock 代码只放测试目录，不改生产构建入口。

计时任务不要缩短正式参数。先在导航前安装 Playwright Clock，冻结时间，完成初始化和准备期，确认首个有效样本后按采样周期推进。示例假设每秒采样，首样本恰好位于第十秒。

```js
const time = new Date('2026-01-01T00:00:00Z')
await page.clock.install({ time })
await page.clock.pauseAt(new Date(+time + 60000))
await page.goto(url)
await page.clock.runFor(10000)
await page.clock.runFor(299000)
assert.equal(await page.getByRole('alert').isVisible(), false)
await page.clock.runFor(1000)
assert.equal(await page.getByRole('alert').isVisible(), true)
```

Vitest 中先 vi.useFakeTimers()，再创建业务实例，用 vi.advanceTimersByTimeAsync(ms) 覆盖采样和异步回调，finally 中清理定时器并 vi.useRealTimers()。分别验证前置等待、中途失效和重新累计。浏览器时钟不控制真实设备、RTC 或后端时钟，按实际证据单列联调范围。
