# 用 Agent 接入 Holla Harness v1.0.0

在目标前端仓库里打开 Codex 或 Claude Code，发送下面的指令。

> 阅读 https://raw.githubusercontent.com/holla-qikaiqiang/holla-harness/v1.0.0/INSTALL.md ，为当前项目安装并初始化 Holla Harness。保留现有规则，核对分支和验证命令，最后运行 doctor，告诉我变更和未确认项。不要提交或推送。

## 1. 先检查目标项目

以下操作由 Agent 在用户指定的项目内执行。要求 macOS 或 Linux，Node.js 22.13+、Git 和 npm。确认当前目录是业务仓库根目录，包含 package.json。先检查 git status、已有 AI 指引、packageManager 与锁文件。不要改变分支、清理现有改动、修改全局设置或上传项目内容。

如果项目已声明 @holla-world/harness，沿用锁定的版本和项目包管理器恢复依赖，跳到第 3 步。已初始化项目只检查环境，用户要求升级或重新初始化时才更新配置。

## 2. 初次安装

使用固定标签在临时目录构建。把生成的 tgz 放在项目内，让同事和 CI 通过相对路径安装。无需 GitHub Packages 权限。以下命令从业务仓库根目录执行。

```bash
(
  set -eu
  work=$(mktemp -d)
  git clone --depth 1 --branch v1.0.0 https://github.com/holla-qikaiqiang/holla-harness.git "$work/source"
  (cd "$work/source" && npm ci --ignore-scripts --no-audit --no-fund && npm pack)
  mkdir -p .harness/vendor
  file=holla-world-harness-1.0.0.tgz
  if test -e ".harness/vendor/$file"; then
    cmp "$work/source/$file" ".harness/vendor/$file"
  else
    cp "$work/source/$file" ".harness/vendor/$file"
  fi
)
```

如果同名文件内容不同，请先核对来源，不要覆盖。按项目现有包管理器只执行一行安装命令。

```bash
npm install -D --save-exact ./.harness/vendor/holla-world-harness-1.0.0.tgz
pnpm add -D -E ./.harness/vendor/holla-world-harness-1.0.0.tgz
yarn add -D file:./.harness/vendor/holla-world-harness-1.0.0.tgz
```

pnpm workspace 根目录使用 pnpm add -Dw -E。保留项目现有锁文件格式。不要将本机绝对路径或临时路径写入依赖。

## 3. 预览、初始化并验证

下文的 holla 使用本地 CLI，即 npm exec -- holla、pnpm exec holla 或 yarn holla。先确认本地依赖已安装。

1. 执行 holla init --dry-run --json。用 README、工作区和 CI 配置核对主应用、开发基线、提测分支、正式分支和命名。多个候选应用时明确指定 --app，无法判断再问用户。
2. 首次接入执行 holla init --yes，按需加 --app、--base、--test。存在分支指引冲突时先核对，确认相容后才加 --accept-conflicts。保留手写区块。
3. 检查 .harness/config.yaml 的应用路径、端口、验证脚本、受保护分支和分支模板。避免发布、自动修复或修改源码的脚本。修改配置后先 holla sync --dry-run 再 holla sync。
4. 用 holla context 检查项目结构。按已有页面和请求封装补充 .harness/context 中可核实的组件、路由和接口约定，写在托管区块外，标注代码路径。不要复制密钥或用户数据。
5. 执行 holla doctor --json 和 holla skill list。检查 git diff、git status --short，确认 .harness/vendor 的压缩包没有被忽略。将实际变更、缺失依赖和待确认项交给用户，停止于本地。

项目负责人评审后将 tgz、package.json、锁文件、项目指引和 .harness 配置一起提交至开发基线。其他同事拉取后只需正常安装依赖，在新会话读取 AGENTS.md。无需全局安装。
