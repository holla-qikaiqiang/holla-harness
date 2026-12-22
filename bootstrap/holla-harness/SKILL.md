---
name: holla-harness
description: 用户明确要求在前端项目安装、初始化或检查 Holla Harness 时使用。普通开发任务遵循目标项目已有的 AGENTS.md。
---

确认目标业务仓库与操作范围。已接入的项目优先复用项目锁定版本。只要求检查时，运行已安装的本地 holla doctor --json 和 holla skill list，不改动依赖和配置。

首次安装时读取 https://raw.githubusercontent.com/holla-qikaiqiang/holla-harness/v1.0.0/INSTALL.md 并按对应包管理器步骤执行。链接不可用时，从 https://github.com/holla-qikaiqiang/holla-harness.git 的 v1.0.0 标签读取 INSTALL.md。无法核实来源时报告阻塞。

在目标仓库预览变化，确认多应用选择和已有 Git 规则，保留手写指引。输出版本、变更文件、诊断结果和需人工确认项。结束于本地，不自动提交、推送、发布或设置全局凭据。
