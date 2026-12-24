# 常见问题

| 现象 | 处理 |
|---|---|
| 首次开发时提醒缺少项目配置 | 在 Git 根目录运行 holla prepare --json。若 Agent 没有自动匹配，明确说“用 Holla Harness 继续”。只读请求无需运行 prepare。 |
| doctor 提示缺少浏览器 | 安装 Chrome 或设置 HOLLA_CHROME 指向本机浏览器可执行文件。源码项目也可以 npm run setup。 |
| 找不到命令 | 在项目根目录安装开发依赖，确认包管理器与项目一致。 |
| 初始化规则冲突 | 先比较项目原规则和 dry-run 输出，保留人工说明，修正分支配置。 |
| 切分支被阻止 | 查看 git status，确认当前任务、基线和目标分支都已接入，避免覆盖修改。 |
| 启动失败 | 单独运行项目 dev 脚本，检查端口、环境和 verify.url。已运行的本地服务加 --existing。 |
| 缺少截图或检查被跳过 | 检查 Playwright 开关、用例 id、cases.mjs 默认导出和首个页面状态。 |
| 缺少真实接口 | 保留 Mock 结论并标明待联调。真实模式需要业务方提供测试地址和授权。 |
| 无法读取三方文档 | 执行 `holla skill show documents` 检查对应 MCP 和个人授权，恢复后重读原目标。 |

## 文档 MCP 排错

项目和用户级 doctor 只核对本机状态。需要根据当前会话的失败结果获取处理建议时，可在任意目录运行 `holla doctor --mcp confluence --result 403 --json`。命令只解释给定类别，无需传入地址、账号、文档或报错正文。退出码 0 表示成功给出建议，读取权限仍由 Agent 验证。

来源支持 google、confluence 和 figma。未连接用 missing，已配置但会话不可用用 unavailable，仅有元数据用 metadata，截断用 partial，网络或证书问题用 network。401、403、404 分别核对登录、访问权限和目标地址。详见[个人授权和恢复指南](../skills/documents/SKILL.md)。

### Google Workspace MCP 读取 PRD

直接发“用 Holla Harness 读取这个 Google Docs，核对文案表和评审结论”，附文档链接、ID 或标题。已连接且账号明确时无需再提供邮箱。多个标签页可直接复制带 `?tab=t.0` 的链接。完整规则见 [documents 指南](../skills/documents/SKILL.md)。

| 情况 | Agent 处理 |
|---|---|
| 只找到搜索结果或纯文本 | 发现当前客户端的 Google Workspace 工具，核对 get_doc_as_markdown 的参数。缺少表格或评论时标明读取范围。 |
| 需要 Google 授权 | 用 auth_required 获取提示，暂停读取。本人通过 MCP 提供的授权入口登录，等待本地回调完成。 |
| 用户确认授权 | 用 auth_confirmed 获取提示，原邮箱、原文档、原标签页仅重试一次。 |
| 重试仍要求登录 | 用 auth_retry_failed 获取提示，停止重试并核对实际授权邮箱。若一致，检查 MCP 连接和本地回调服务，部分部署使用 localhost:8000，以实际配置为准。 |
| 能读其他文档但这份报 403 | 核对目标文档的共享权限和 MCP 所需的授权范围，不尝试其他账号。 |

`holla doctor --mcp google --result auth_retry_failed --json` 仅提供诊断建议。重试次数由当前 Agent 跟踪，CLI 不保存登录状态。排错时不传邮箱、文档内容、授权链接、state 或验证码。
