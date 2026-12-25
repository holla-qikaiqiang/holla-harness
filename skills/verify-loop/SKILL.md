---
name: verify-loop
description: 前端开发结束后主动核对规则、实现、测试和证据，安全修复后复查，汇总交付结论。适用于验收、回归和恢复未通过的任务。
---

1. 先读 `holla status --json` 和当前任务的验收条件。spec.allowed 为 false 或有新的业务歧义时回到 spec 指南，记录冲突并等用户确认，不继续编码。个人模式按 context 返回的 root 定位所有文件。
2. 沿每条规则查调用路径，特别是上游限制、状态失效和边界。对照 coding、context 和相邻实现核查国际化、组件复用、请求与样式。按 review 指南查回归风险。无法证明实现时报告缺口，不能随意关联一个文件。
3. 有 rules 时在 root 下的 local/<任务号>/implementation.json 写入实际关联，使用 spec.revision 的完整值，文件路径相对 Git 根目录。保留已有有效映射，缺失用空数组。不要将进度写回已批准文档。

```json
{"revision":"完整版本","rules":{"R1":["src/hooks/useForm.ts","src/Form.vue"],"R2":[]}}
```

4. 按 acceptance 指南检查可信脚本与断言，运行 `holla verify --json`。读 checks 明细所在的 result.json、tracking.rows、findings 和 loop。实现文件存在仅证明关联。用例需要验证真实可观察结果。按 release-check 指南核对变更。
5. **即使首次验证全部通过，也必须执行一次代码质量自审。** 运行 `holla quality --json`，加载 `holla skill show review` 和 `holla skill show simplify`。检查正确性、可读性、可维护性和健壮性。loop.action 为 done 只表示验收已通过。只读评审只报告，不能修改或写记录。
6. 检查历史剩余预算。对明确的类型、lint、已确认规则遗漏、国际化或行为缺陷安全修复，同时精简有实际收益的改动。只整理本次新增、修改的函数与直接相关逻辑。保留用户改动。无需调整就停止修改。业务歧义、规则或接口变化回到 spec。外部阻塞、缺少人工或设备验证时保留缺口。
7. 每次改动更新 implementation.json，重跑受影响测试、按新快照补齐必要证据，执行同模式同服务选项的 `holla verify --repair --json` 完整复查，核对回归。READY 后修改也使用 --repair。精简与修复共用最多三轮。已用三轮、limit、no_progress、连续两轮无进展时停止修改，汇总剩余问题。恢复时读取 local/<任务号>/verification-history.json，禁止用普通 verify、切模式或重开循环绕过限制。禁止删除失败测试、放宽验收、跳过检查、修改业务阈值或硬编码结果。
8. 复核最终 diff，按 simplify 的格式执行 `holla quality record --json`，记录实际范围、主动优化及未解决的问题。按 release-check 核对提醒，联调改动单列。无新改动时无需重跑有效验证。
9. 用 `holla finish --json` 汇总交付状态、覆盖率、修复与剩余风险，附报告路径。仅 READY 或 READY_WITH_WARNINGS 且业务复核无阻塞时建议提测。Mock 与真实联调分别说明。由开发者决定提交和发布。

涉及界面、文案或格式化时，主动执行 `holla skill show i18n` 的多语言验证与记录流程。核实硬编码、裸 Key、回退和语言切换。完成后查看 finish 的 lastRun.i18n，报告待补翻译清单及未验证场景。

涉及界面时分别核对 responsive.targets 的用例、语言、截图、设计来源和真机缺口。用例问题按端定位，修复后完整复验两端，计入同一轮预算。

按 responsive.targets 的 designGaps、specs 和 cases 核实设计缺口。修复已确认的规格失败后完整复验。未决跨平台冲突回到系分，保留未验证的视觉范围。
