# 项目初始化

示例用 holla 代指 ~/.holla-harness/bin/holla。v1.0 项目可继续使用本地 CLI。请从 Git 根目录运行。

## 直接提出开发需求

安装后在目标仓库的新会话里直接说“帮我修复登录按钮重复提交的问题”。匹配 Skill 后，Agent 先执行 `holla prepare --json`，再读取项目上下文、检查环境和工作区并开始开发。仅提问、读文档、评审或讨论方案时不执行 prepare。客户端未匹配 Skill 时可以点名 Holla Harness。

| 当前仓库 | prepare 与 start 的默认行为 |
|---|---|
| 已有 .harness/config.yaml | 复用团队模式，即使本机也有个人配置 |
| 仅有个人配置 | 沿用当前用户的配置 |
| 两者都没有 | 首次在用户目录创建个人配置，不修改业务仓库文件 |
| 配置损坏、应用或基线不明确 | 提示核对，避免覆盖已有配置或随意选择应用 |

prepare 返回 scope、root、initialized、app、base。initialized 为 true 表示本次新建配置。它不建任务、不切换分支、不运行项目脚本。后续命令显式沿用对应的 --local 或 --shared，避免跨分支改变模式。直接执行 start 也包含相同准备步骤，随后按原有分支与系分规则继续。显式 --shared 缺少配置时会停止，不能用它自动创建团队配置。

多应用可用 `holla prepare --app apps/web --base stable`，或在首次 start 时传相同参数。--base 指定项目开发基线，--local-base 仅在开发者明确选择离线创建分支时使用。只有当前功能分支且找不到可靠基线时，请先核实分支引用。没有远端时，prepare 可独立完成，start 仍遵循现有离线规则。

## 主动初始化与同步

- 个人模式执行 holla init 或 holla init --local。通过 context --local --json 的 root 获取真实配置路径，所有指南中的 .harness/ 均指该目录。不写仓库的 AGENTS.md、CLAUDE.md、配置、任务或报告。显式 start 仍按需创建 Git 分支，verify 会执行原项目脚本。移动仓库路径后需要重新初始化。
- 团队模式执行 holla init --shared。升级到 v1.5.0 时，原本使用裸 init 生成团队指引的脚本需要加 --shared。个人与团队配置独立，不自动迁移。两者共存时非 init 命令默认读取团队配置，可传 --local 切回个人模式。

- holla init --dry-run 预览应用、分支、脚本、已有规则提示和文件列表。多工作区预览默认选择第一个应用，可以明确传 --app sites/example.com 或 --app .。
- holla init 交互确认。自动化可用 holla init --yes --app . --base main --test - --preproduction beta。按需传 --no-claude、--no-figma 或 --no-playwright。--json 禁用交互。已有分支或交付规则时先手动核对，非交互再加 --accept-conflicts。
- 托管区块以 holla-harness:start 与 holla-harness:end 标记。手写内容放在区块外。已有小写 agents.md 会改为 AGENTS.md，大小写冲突时停止。CLAUDE.md 通过 @AGENTS.md 引用项目入口。
- 一次配置一个主应用。框架识别和默认分支均为建议。按项目修改 .harness/config.yaml 后运行 holla sync --dry-run 再 holla sync。重复初始化保留现有配置。禁用 Claude 后已有引用需手工移除。
- 项目脚本在 project.app 运行，verify.scripts 使用 package.json 中的脚本名。仅选择可信、可重复且不发布、不改写源码的脚本。verify.devScript 启动前端，verify.url 指向本地 HTTP 根地址。浏览器默认视口为 390 × 844。
- 团队模式下 Git 跟踪项目知识、任务摘要、测试和验收条件。原始材料只放 .harness/local/<id>/，报告放 .harness/reports/。检查 git status，避免把凭据或内部原文写入可提交目录。
