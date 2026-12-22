# 任务与分支

先确认配置已合入基线。以下命令使用项目本地 holla。

```bash
holla doctor
holla start PROFILE-001 --type feature --slug edit-profile
holla status
holla verify
holla finish
```

- git.base 为开发基线。environments.test 和 production 为提测与正式目标，自动纳入保护列表。stable/dev 和 main/beta 都支持。只有本地保护检查，平台仍需配置仓库保护。
- git.branches 使用 {id}、{slug}。ui 默认沿用 feature，bugfix、hotfix、refactor 可单独配置。数字 Issue 规则使用 requireIssue 为 true 和模板 issue{id}，如 holla start 95。
- 本机再次 holla start PROFILE-001 复用已有分支和任务内容。新电脑提供同一类型与 slug，或切到功能分支再 holla start PROFILE-001 --current。项目专属生成器也用 --current 接管。
- 新任务先检查未提交改动，再查本地同名分支，必要时 fetch 远端并优先建立同名跟踪分支。目标分支缺少项目配置时先完成接入。离线明确指定 --local-base stable，从本地分支创建。不要用它替代远端分支恢复。
- 同任务允许有修改。其他任务切换前先自行保存和处理改动。finish 不提交，不合并，不触发部署。
