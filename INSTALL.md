# Holla Harness v1.2.1 · 安装到 Agent

把这段话发给 Codex、Claude Code 或 Cursor。

> 请读取 https://raw.githubusercontent.com/holla-qikaiqiang/holla-harness/v1.2.1/INSTALL.md ，给当前 Agent 安装用户级 Holla Harness 并验证。不要改动业务仓库，也不要初始化项目。

## 已安装用户

升级 v1.1.0 时用原有 `~/.holla-harness/bin/holla update`，不要重新安装项目依赖。新版启用每日检测。只要求检查时使用 v1.2.0 的 `update --check`，需用户主动要求才执行手动升级。详见 [维护说明](docs/updates.md)。

## 安装

适用于 macOS / Linux，需要 Node.js 22.13+、npm、Git。以下示例为 Codex。Claude Code 把 codex 改为 claude，Cursor 改为 cursor。只注册用户指定的客户端，多个用逗号分隔。

在临时目录下载已发布的固定版本并校验 SHA-256。已有同名非托管目录时保留原状并报告。安装过程无需全局 npm 包，无需修改 PATH。

```bash
(
  set -eu
  work=$(mktemp -d)
  cd "$work"
  base=https://github.com/holla-qikaiqiang/holla-harness/releases/download/v1.2.1
  curl -fsSLO "$base/holla-harness.tgz"
  curl -fsSLO "$base/SHA256SUMS"
  shasum -a 256 -c SHA256SUMS
  tar -xzf holla-harness.tgz
  npm ci --ignore-scripts --omit=dev --legacy-peer-deps --no-audit --no-fund
  node dist/cli/index.js install --agent codex
)
~/.holla-harness/bin/holla doctor --user --json
~/.holla-harness/bin/holla skill list
```

检查 ok 和入口路径。CLI 位于 ~/.holla-harness/bin/holla，Codex 入口在 ~/.agents/skills/holla-harness，Claude Code 和 Cursor 入口分别在 ~/.claude/skills、~/.cursor/skills 下。入口链接指向同一个用户级运行时。若当前会话未发现新 Skill，重新打开客户端和会话。只要求安装时到此结束。

## 使用

打开前端项目，让 Agent “用 Holla Harness 以个人模式初始化当前项目，核对分支策略”。手动操作时从项目根目录执行以下命令。

```bash
~/.holla-harness/bin/holla init --local
~/.holla-harness/bin/holla context --local --json
~/.holla-harness/bin/holla doctor --local
```

用户级安装不修改业务项目依赖。个人初始化使用 ~/.holla-harness/projects 下按项目真实路径区分的目录。团队要共享指引时，在项目根目录改用 init --shared，先加 --dry-run 预览。两种模式都存在时，后续命令默认读取团队配置，个人模式加 --local。init 不带选项沿用 v1.0 的团队模式。

## 维护

- ~/.holla-harness/bin/holla install --agent claude,cursor 增加其他客户端入口。
- ~/.holla-harness/bin/holla update 获取配置通道的最新完整 Release 并更新本机运行时。
- ~/.holla-harness/bin/holla uninstall 移除所有托管的客户端入口和运行时，保留个人项目数据、团队文件与已有项目依赖。
- 已使用 v1.0 的项目仍可使用项目本地 CLI。不主动删除已有依赖或锁文件。
