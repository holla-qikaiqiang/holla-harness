# 更新与回滚

Holla Harness v1.2.0 的用户级 CLI 在运行 doctor 或成功结束任务时检查新版本。没有常驻后台服务。仅访问指定公开仓库的 GitHub Releases，不上传项目路径或代码。

## 常用命令

下文的 holla 指 ~/.holla-harness/bin/holla。升级后重新打开 Agent 会话以加载最新入口。

| 操作 | 命令 |
|---|---|
| 查看当前 CLI、已安装版本和历史 | holla version |
| 跳过缓存检查，不安装 | holla update --check |
| 安装所选通道最新版本 | holla update |
| 安装指定带附件的 Release | holla update --version 1.2.0 |
| 离线恢复上个版本 | holla rollback |
| 查看设置 | holla config show |
| 关闭自动检查 | holla config set update.enabled false |
| 开启补丁自动更新 | holla config set update.strategy.patch auto |
| 改回只提示 | holla config set update.strategy.patch notify |
| 订阅含测试版的发布通道 | holla config set update.channel beta |
| 改回稳定通道 | holla config set update.channel stable |

v1.1.0 用户需先主动执行一次 holla update。旧版按稳定 Git 标签从源码构建，升级到 v1.2.0 后开始使用预构建安装包。回滚到 v1.1.0 后只能用旧命令重新升级。

## 默认策略

配置保存在 ~/.holla-harness/config.yaml，未配置时使用以下默认值。

```yaml
update:
  enabled: true
  channel: stable
  checkIntervalHours: 24
  retainVersions: 2
  strategy:
    patch: notify
    minor: notify
    major: manual
```

- 每 24 小时刷新一次 ~/.holla-harness/update-cache.json，失败也会缓存。手动检查可立即重试，自动检查超时或离线时不影响原任务。缓存命中时 notify 为 false。
- 默认只提醒。只有稳定版补丁允许 auto，且仅在 finish 验收通过后执行。其他版本需要明确升级。通道 beta 会选择稳定版和 beta.N 中版本较高者。切回 stable 不会自动降级。
- 安装前核对 GitHub Release 的 SHA-256 清单及可用的 GitHub 文件摘要。校验用于检查下载完整性，请只信任维护者发布的版本。安装仍需 npm 获取运行时依赖。
- 新版本在独立目录验证 CLI 和 Skill 后才切换入口，失败时恢复原链接。默认保留最近两个版本，可将 retainVersions 设置为 2 到 5。回滚后不会在下一次 finish 自动重装刚回退的版本。
- 升级不修改业务仓库。需要新版团队规则时，由项目负责人审阅 holla sync --shared --dry-run 后决定是否同步。

## 发布

确保 package.json、package-lock.json 与标签版本一致，可在 docs/releases/vX.Y.Z.md 准备本次摘要。推送 vX.Y.Z 或 vX.Y.Z-beta.N 标签后，GitHub Actions 运行测试，打包 CLI 与锁文件，生成 SHA256SUMS，创建带有说明和附件的 GitHub Release。自动检测忽略草稿和附件不全的版本。更新安装指南与入口中的固定版本链接。
