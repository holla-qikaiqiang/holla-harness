# 任务与分支

个人模式可以从未初始化的项目直接开始。团队模式先确认配置已合入基线。以下 holla 指 ~/.holla-harness/bin/holla 或项目锁定的 CLI。

```bash
holla prepare --json
holla doctor
holla start PROFILE-001 --type feature --slug edit-profile
holla status
# 按 spec 指南完成系分、确认和开发后再验收
holla verify
holla finish
```

| 仓库 | 开发基线与线上 | 测试 | 预发 |
|---|---|---|---|
| 业务应用 | stable | dev | preonline（可选） |
| 公共组件库 | main | 无默认测试分支 | beta |

初始化只在本地或远端跟踪引用中发现 preonline 时推荐它。单分支克隆可显式传 --preproduction preonline。没有预发的项目不创建、不要求该分支。配置字段分别为 git.environments.test、preproduction 和 production，所有环境分支都受本地保护。平台侧合并权限仍需仓库设置。

## 开发分支

- 业务功能使用 feature/upgrade-im 这样的英文短名。holla start IM-42 --slug upgrade-im 保留任务号 IM-42，分支不带编号。UI 沿用 feature，修复和重构默认用 fix、hotfix、refactor 前缀。
- 技术任务使用 GitHub Issue 正整数编号。已有 #123 时执行 holla start 123 --type technical，生成 issue123。已有编号由调用人核对，CLI 可离线复用。
- 需要在项目 GitHub 远端建单并获授权时，用 holla start --type technical --create-issue "升级构建工具" --body "更新依赖并验证生产构建"。需要已登录的 gh。Issue 会对仓库读者可见。若分支步骤失败，用已返回的编号恢复，勿重复创建。
- 旧版完整默认模板自动按新规则读取，手写自定义模板保留。旧配置 main + test: beta 在运行时按预发解释，不改写原配置文件。通过 holla sync --dry-run 预览指引更新。
- 本机再次 holla start PROFILE-001 复用已有分支和任务内容。新电脑提供同一类型与 slug，或切到功能分支再 holla start PROFILE-001 --current。项目专属生成器也用 --current 接管。
- 新任务先检查未提交改动，再查本地同名分支，必要时 fetch 远端并优先建立同名跟踪分支。目标分支缺少项目配置时先完成接入。离线明确指定 --local-base stable，从本地分支创建。不要用它替代远端分支恢复。
- 同任务允许有修改。其他任务切换前先自行保存和处理改动。finish 不提交，不合并，不触发部署。

## 从旧长分支迁移

新任务 `holla start LIVE-MASK-BAN` 默认生成 `feature/live-mask-ban`。精确匹配旧版 feature/{id}-{slug} 的模板单独按短名解析，保留自定义配置。已有任务仍恢复原名。需要改名时，在对应任务分支先预览，再按用户决定操作。

```bash
holla branch rename --slug live-mask-ban --dry-run
holla branch rename --slug live-mask-ban
```

仅支持当前任务的 feature、fix、refactor、hotfix 标准分支。保留工作区、暂存区、提交与原跟踪关系，任务目录和 ID 不变。检查本地及已知远端跟踪引用，离线无法发现未拉取的远端分支。原远端和 PR 由开发者另行处理。旧验收可追溯，需要在新分支重新验证。
