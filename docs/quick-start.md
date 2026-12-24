# 用编辑个人资料做一次试点

1. 在源码项目执行 npm ci、npm run setup、npm run demo。记下创建的 .demo/run-* 路径。查看生成的 AGENTS.md、任务分支与报告中的截图。
2. 执行 npm run practice。在新生成的 .demo/practice-* 目录开启 Codex 或 Claude Code。练习目录复用上层源码依赖，保留原目录位置。
3. 输入以下任务，观察 AI 能否发现昵称上限冲突、复用项目组件、完成本地验收。

> 读取 .harness/local/PROFILE-001 的模拟 PRD、技术说明和 design.png，在当前 PROFILE-001 任务完成个人资料编辑。请逐轮向我确认问题并展示最终系分，在我明确同意之后再写代码。保留既有验收断言，用 Mock 验证，交付本地报告。

4. 在练习目录用 npm exec -- holla verify 复查。查看 .harness/reports/PROFILE-001/index.html。练习初始页面只有标题，确认系分前会阻塞验收。完整 demo 使用两轮模拟决策和模拟批准，练习模式由本人确认。
5. 将同类真实需求交给熟悉 AI 的同事试用。对比相近任务的人工投入分钟数、干预次数、首次验收结果与一周后复用意愿。单次 Demo 仅证明流程可运行。
