---
name: acceptance
description: 把需求拆为带编号的浏览器检查，执行 Holla 验证，核对 HTML 与 JSON 结果。
---

开发任务先检查 status.spec。带 PRD 或技术文档时必须启用系分。需要系分时按 holla skill show spec 逐轮确认，批准前仅分析和整理验收条件，暂停业务及测试代码修改。

在 .harness/tasks/{id}/acceptance.yaml 写 title 和 cases 数组，每项含唯一 id 和 title。相邻 cases.mjs 默认导出对象，键为相同 id。每个异步函数接收 page、url、mode，使用 node:assert/strict 和 Playwright 对可观察行为断言，失败抛错。

```js
import assert from 'node:assert/strict'
export default {
  'AC-01': async ({ page, url, mode }) => {
    if (mode === 'mock') await page.route('**/api/profile', r => r.fulfill({json:{name:'林夏'}}))
    await page.goto(url)
    assert.equal(await page.getByLabel('昵称').inputValue(), '林夏')
  }
}
```

用测试数据，确保截图不含个人信息。每条用例结束时停留在证据页面。执行 holla verify，服务由人管理时加 --existing。真实接口仅在确认测试配置后显式 --real。核对退出码、明细和截图。缺失用例、阻塞和跳过都要说明。holla report 只重绘最近结果，代码变更后重新 verify。
