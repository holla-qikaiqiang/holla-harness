---
name: git
description: 在 Holla 项目开始或恢复前端任务时检查基线、命名和项目生成器管理的分支。
---

只读问答和评审不初始化、不创建任务、不切换分支。明确的前端开发任务先在 Git 根目录运行 holla prepare --json，沿用已有团队或个人配置，首次使用自动准备个人模式。已准备过则直接复用返回的 scope 和 root。用对应模式运行 doctor、status 和 context，核对 root 下的 config.yaml 和 context/git.md。仅目标应用或基线仍不明确时才询问，分别用 --app、--base 指定。

- 业务需求用简短英文动宾短语。例如 holla start IM-42 --type feature --slug upgrade-im，分支为 feature/upgrade-im。不带编号可用 holla start upgrade-im。非技术需求不因历史 issue 分支而强制建单。
- holla start LIVE-MASK-BAN 自动生成 feature/live-mask-ban，禁止拼接编号和短名。带 PRD 或技术文档的非功能任务加 --spec。
- 旧分支保留原名。用户明确要求迁移时先用 holla branch rename --slug live-mask-ban --dry-run 核对当前任务和跟踪关系，再去掉 --dry-run 执行。保留原远端和 PR，提示重新验收。
- 技术任务先检查本项目是否已有对应 GitHub Issue。已有编号直接 holla start 123 --type technical。需要自行建单且已获授权时，核对目标仓库和对外可见内容，执行 holla start --type technical --create-issue "标题" --body "范围和验收条件"，按返回的实际编号创建 issue123。不得猜测序号。若建单后切分支失败，只复用已返回的编号，避免重复建单。
- 业务仓库从 stable 开发，dev 测试，存在 preonline 才有预发，stable 线上。组件库从 main 开发，beta 预发，main 正式。不要创建缺失的环境分支，也不在环境分支直接开发。
- 恢复同一任务直接运行 holla start 加原编号。项目生成器已创建专属分支时，核对名称后以 holla start ID --current 关联，禁止重复建分支。
- 工作区冲突或 fetch 失败时报告原因。只在开发者明确选择离线基线时使用 --local-base。不得自行清理、变基、提交、推送或发布。
- 确认 status 中当前分支、任务、提测目标。交付前 holla finish 汇总建议，交由开发者决定。
