# Holla Harness 维护指引

运行 npm run setup，修改后 npm test，涉及验收或 Demo 时追加 npm run demo。CLI 入口为 src/cli/index.ts。更新团队指引时维护 skills 和 templates，执行 npm pack 验证交付物。

- 业务项目初始化只管理有标记的区块，保留开发者的文字与配置。
- 使用独立临时 Git 仓库测试分支。日常命令不自动提交、推送、合并、发布或清理用户改动。
- AI 客户端读取资料，包内不保存文档服务凭据。浏览器测试使用脱敏数据。
- 失败、跳过、未验证和 Mock 范围必须可从 JSON 与 HTML 核实。
