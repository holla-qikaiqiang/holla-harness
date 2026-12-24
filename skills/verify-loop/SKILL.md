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
5. 首轮失败时，若 loop.action 为 review，对明确的类型、lint、已确认规则遗漏、国际化、复用或行为错误定位后安全修复。每次先跑受影响测试，再执行 `holla verify --repair --json` 完整复查，保持相同模式和服务选项。重复核对上述步骤。保留每轮问题和原因，恢复任务时读取 local/<任务号>/verification-history.json。
6. 最多三轮修复。连续两轮无进展、limit、no_progress 或外部阻塞即停止修复。最后一次完整复查作为交付依据，不能重开循环绕过限制。涉及用户联调修改时保留原样并提醒。缺少人工或设备验证时保留缺口。禁止删除失败测试、放宽条件、跳过检查、修改阈值、硬编码结果或覆盖用户改动。需要变更验收标准时回到 spec 指南。
7. 用 `holla finish --json` 汇总交付状态、覆盖率、修复与剩余风险，附报告路径。仅 READY 或 READY_WITH_WARNINGS 且业务复核无阻塞时建议提测。Mock 与真实联调分别说明。由开发者决定提交和发布。
