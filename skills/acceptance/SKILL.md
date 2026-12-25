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

有规则时执行 spec 指南中的关联流程。超时验证阈值前、当时和之后，连续状态覆盖中断、缺失、重新累计。角色权限要切换，多人场景要覆盖任一人与全部成员。消息检查乱序、重复和延迟，请求检查取消、失败、并发及旧响应覆盖，页面检查退出、重进、刷新和重连。时间模拟见 mock 指南。

人工用例声明 manual: true。真实设备或后端专属用例声明 real: true，Mock 下保留未验。实际核实后将脱敏证据放在 root/local/<任务号>/evidence/，运行 `holla evidence --case AC-01 --result pass --file check.png`，失败填 fail。真实测试环境的 evidence 和 verify 均加 --real。禁止代填或复用其他版本的结论。代码和实现关联稳定后再收集证据。缺失证据保持未完成。最后按 verify-loop 指南复查。

业务展示按 `holla skill show i18n` 在用例中注明 locales 和适用的 fallbackKeys。实际验证默认及代表性语言，按风险覆盖长文案和 RTL，无法执行的必要语言用例保留未完成状态。

新界面任务按 `holla skill show responsive` 声明 targets，按端分别运行和留图。同一编号可在 cases.mjs 读取 target 与 viewport。分端人工证据使用 --target mobile 或 --target desktop。

## 设计规格和视觉证据

按 design 的结论填写 designs，例如：

```yaml
targets: [mobile, desktop]
designs:
  mobile: {provider: zeplin, source: specs, caseId: OPEN}
  desktop: {provider: figma, source: reference, caseId: OPEN}
cases:
  - {id: OPEN, kind: spec, title: 手机表单单列且桌面分栏，按钮高度为 52px}
  - id: ERROR
    title: 保存失败后保留草稿
    kind: interaction
    design:
      desktop: {provider: offline, source: reference}
```

provider 可填 figma、zeplin、offline。design 可直接填单个来源或按用例范围分端覆盖，其他端继承。主参考图为 root/local/<任务号>/design/<端>.png，用例独立参考图为 design/<端>/<用例编号>.png。reference 缺图为未完成。inferred 注明已接受的推导依据。missing 表示缺资料，必要资料标 required: true，指定平台的 missing 默认必要。

specs 仅有规格，必须以 kind: spec 在对应端核对计算样式、尺寸、间距、布局等，指定 caseId 时由该编号承担。用例级 specs 由该用例自己核对。交互另用 kind: interaction。仅通过规格仍提示未对照视觉。规格用例计数按原编号汇总，不等同于断言数量。核对报告的来源、designGaps、规格结果、实现截图及视觉对照范围。
