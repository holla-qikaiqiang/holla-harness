# 任务、资料与验收

用 holla skill list 查看随包分发的指南。用 holla skill show requirement 读取单个指南。按需选择 git、frontend、figma、mock、acceptance、bugfix 或 review。用户无需在全局目录额外安装。

Google Docs 由当前 AI 工具用已授权的文档连接器或浏览器读取。Confluence 用 Atlassian MCP，Figma 用 MCP 的节点上下文、变量、资源和截图。CLI 不负责登录。无访问权限时提供脱敏 Markdown、截图和尺寸说明，标记缺失项。

## 编写验收用例

任务目录 .harness/tasks/<id> 中的 acceptance.yaml 定义检查。每个 id 唯一，使用英文字母、数字、下划线和连字符。

```yaml
title: 编辑个人资料
cases:
  - { id: AC-01, title: 首屏展示昵称 }
```

同目录 cases.mjs 使用默认导出。每个键对应一个异步断言函数，拿到新的 Playwright page、本地 url 和 mode。通过抛出异常报告失败。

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
- 已有本地开发服务可用 verify --existing。每个测试最多 30 秒。首张截图与 .harness/local/<id>/design.png 对照，视觉结果需人工确认。仅使用脱敏图像。
- verify 退出码 0 表示已声明的所有脚本和浏览器用例通过，1 表示失败、阻塞或代码已变化，2 表示未定义检查或有跳过项。原始报错留在终端，报告仅含检查摘要和截图。
- .harness/reports/<id>/index.html 和 result.json 是最近一次结果。mock/、real/ 分开保留各模式最近一次数据，mock.html 和 real.html 可单独查看。report 重绘最近报告，finish 汇总代码变更。工作区变化会标为过期，修改后重新运行 verify。
