# 项目初始化

示例用 holla 代指 ~/.holla-harness/bin/holla。v1.0 项目可继续使用本地 CLI。请从 Git 根目录运行。

- 个人模式执行 holla init --local。通过 context --local --json 的 root 获取真实配置路径，所有指南中的 .harness/ 均指该目录。不写仓库的 AGENTS.md、CLAUDE.md、配置、任务或报告。显式 start 仍按需创建 Git 分支，verify 会执行原项目脚本。移动仓库路径后需要重新初始化。
- 团队模式执行 holla init --shared 或 holla init。个人与团队配置独立，不自动迁移。两者共存时非 init 命令默认读取团队配置，可传 --local 切回个人模式。

- holla init --dry-run 预览应用、分支、脚本、已有规则提示和文件列表。多工作区预览默认选择第一个应用，可以明确传 --app sites/example.com 或 --app .。
- holla init 交互确认。自动化可用 holla init --yes --app . --base main --test - --preproduction beta。按需传 --no-claude、--no-figma 或 --no-playwright。--json 禁用交互。已有分支或交付规则时先手动核对，非交互再加 --accept-conflicts。
- 托管区块以 holla-harness:start 与 holla-harness:end 标记。手写内容放在区块外。已有小写 agents.md 会改为 AGENTS.md，大小写冲突时停止。CLAUDE.md 通过 @AGENTS.md 引用项目入口。
- 一次配置一个主应用。框架识别和默认分支均为建议。按项目修改 .harness/config.yaml 后运行 holla sync --dry-run 再 holla sync。重复初始化保留现有配置。禁用 Claude 后已有引用需手工移除。
- 项目脚本在 project.app 运行，verify.scripts 使用 package.json 中的脚本名。仅选择可信、可重复且不发布、不改写源码的脚本。verify.devScript 启动前端，verify.url 指向本地 HTTP 根地址。浏览器默认视口为 390 × 844。
- Git 跟踪项目知识、任务摘要、测试和验收条件。原始材料只放 .harness/local/<id>/，报告放 .harness/reports/。检查 git status，避免把凭据或内部原文写入可提交目录。
