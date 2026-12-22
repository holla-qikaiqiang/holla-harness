# Holla Harness

将 CLI 与共享 Skills 安装在开发者用户目录，跨项目使用。个人初始化不往业务仓库写 Harness 文件。团队模式可以提交公共指引和工程规则。支持 macOS 与 Linux。

## 直接让 Agent 安装

> 阅读 https://raw.githubusercontent.com/holla-qikaiqiang/holla-harness/v1.2.1/INSTALL.md ，给当前 Agent 安装用户级 Holla Harness 并验证。不要修改业务仓库。

[安装与升级](INSTALL.md) · [Agent 入口](bootstrap/holla-harness/SKILL.md)

## 更新已安装的 Agent

v1.1.0 用户执行一次 `~/.holla-harness/bin/holla update` 并重新打开会话。v1.2.0 起，用户级 doctor 和验收通过后的 finish 会检查 GitHub Release，默认每 24 小时一次，有新版时提示。可随时用 `~/.holla-harness/bin/holla update --check` 查询。详见 [更新与回滚](docs/updates.md)。

## 先跑一个完整示例

源码仓库使用 Node.js 22.13 以上、npm 和 Git，面向 macOS / Linux。

```bash
npm ci
npm run setup
npm run demo
```

打开最后打印的 index.html。示例在 .demo/ 下新建独立 Git 项目，运行 Vue 参考实现、Vite 构建和八条 Playwright Mock 用例。设计参考为本地原创 SVG。运行 npm run practice 获得留空的页面、同一套资料和验收测试，使用自己的 AI 工具完成练习。两种模式都不会推送代码。

## 在自己的项目接入

安装后新开会话，输入“用 Holla Harness 在当前项目做个人初始化”。需要将团队指引提交给同事时，明确选择团队模式。两种方式都不修改业务项目依赖。

```bash
~/.holla-harness/bin/holla init --local
# 或预览团队共享模式
~/.holla-harness/bin/holla init --shared --dry-run
```

> 开发 PROFILE-001 编辑个人资料。PRD、Confluence 技术文档和 Figma 见下方链接。按项目规则创建分支，优先用 Mock 验收，给我报告和待确认项。

## 工程维护

- npm test 执行单元与临时仓库集成测试。HOLLA_E2E=1 npm test 加跑真实浏览器演示。
- npm pack 自动构建，包内含 CLI、Skill、模板及使用文档。私有发布目标为 GitHub Packages，交由有权限的维护者发布。
- npm 10 安装开发依赖时使用仓库 .npmrc 的兼容模式，避开 Vitest 可选 peer 依赖解析错误。业务项目无须此设置。

[快速体验](docs/quick-start.md) · [初始化](docs/project-init.md) · [Git](docs/git-workflow.md) · [开发与验收](docs/skills.md) · [排错](docs/troubleshooting.md)
