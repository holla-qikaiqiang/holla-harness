# 常见问题

| 现象 | 处理 |
|---|---|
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
