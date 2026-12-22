# Holla Harness

前端项目安装一次，之后从 Codex 或 Claude Code 发起需求。CLI 管理项目配置、Git 分支和浏览器验收。AI 客户端读取已授权的需求资料、编写代码和测试，不需要单独配置模型 Key。

## 直接让 Agent 安装

在业务项目里打开 Codex 或 Claude Code，复制下面的指令。

> 阅读 https://raw.githubusercontent.com/holla-qikaiqiang/holla-harness/v1.0.0/INSTALL.md ，为当前项目安装并初始化 Holla Harness。保留已有规则，检查 Git 分支和验证命令，最后运行 doctor。不要提交或推送。

[安装指南](INSTALL.md) · [可选安装 Skill](bootstrap/holla-harness/SKILL.md)

## 先跑一个完整示例

源码仓库使用 Node.js 22.13 以上、npm 和 Git，面向 macOS / Linux。

```bash
npm ci
npm run setup
npm run demo
```

打开最后打印的 index.html。示例在 .demo/ 下新建独立 Git 项目，运行 Vue 参考实现、Vite 构建和八条 Playwright Mock 用例。设计参考为本地原创 SVG。运行 npm run practice 获得留空的页面、同一套资料和验收测试，使用自己的 AI 工具完成练习。两种模式都不会推送代码。

## 在自己的项目接入

v1.0.0 从 Git 标签构建安装包，作为项目本地依赖使用。安装过程见 [INSTALL.md](INSTALL.md)。项目负责人将 .harness/vendor 下的 tgz、依赖清单、锁文件、AGENTS.md、可选 CLAUDE.md 和 .harness 配置一起纳入版本控制。后续成员正常安装依赖后即可使用。

> 开发 PROFILE-001 编辑个人资料。PRD、Confluence 技术文档和 Figma 见下方链接。按项目规则创建分支，优先用 Mock 验收，给我报告和待确认项。

## 工程维护

- npm test 执行单元与临时仓库集成测试。HOLLA_E2E=1 npm test 加跑真实浏览器演示。
- npm pack 自动构建，包内含 CLI、Skill、模板及使用文档。私有发布目标为 GitHub Packages，交由有权限的维护者发布。
- npm 10 安装开发依赖时使用仓库 .npmrc 的兼容模式，避开 Vitest 可选 peer 依赖解析错误。业务项目无须此设置。

[快速体验](docs/quick-start.md) · [初始化](docs/project-init.md) · [Git](docs/git-workflow.md) · [开发与验收](docs/skills.md) · [排错](docs/troubleshooting.md)
