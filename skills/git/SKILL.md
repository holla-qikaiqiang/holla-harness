---
name: git
description: 在 Holla 项目开始或恢复前端任务时检查基线、命名和项目生成器管理的分支。
---

输入为明确的开发请求、任务号和可选简短英文名。运行 holla status 和 holla context，查看 .harness/config.yaml 与 context/git.md。问答和只读检查无需切换分支。

- 一般功能执行 holla start PROFILE-001 --type feature --slug edit-profile，其他类型可为 bugfix、hotfix、ui、refactor。没有编号可用短英文名，requireIssue 为 true 时必须提供数字 Issue 号。
- 恢复同一任务直接运行 holla start 加原编号。项目生成器已创建专属分支时，核对名称后以 holla start ID --current 关联，禁止重复建分支。
- 工作区冲突或 fetch 失败时报告原因。只在开发者明确选择离线基线时使用 --local-base。不得自行清理、变基、提交、推送或发布。
- 确认 status 中当前分支、任务、提测目标。交付前 holla finish 汇总建议，交由开发者决定。
