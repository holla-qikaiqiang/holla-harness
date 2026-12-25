---
name: i18n
description: 业务界面的国际化开发与验收。处理 PRD、设计稿、翻译 Key、语言资源、组件文案、格式化、回退和多语言布局时使用。
---

## 确定项目写法

前端业务展示默认要求国际化。开发、修复、精简或只读评审涉及文案、语言切换、格式化和布局时主动加载。只读任务仅分析，禁止初始化、改动分支、写记录或修改代码。

读取项目指引和 `holla context --json` 的 facts.conventions，按 root 定位 context/i18n.md。旧项目没有该文件也要继续检查。查看目标应用中一至两个相邻成熟实现，追溯真实翻译函数、默认语言、fallback、语言列表、加载时机、插件、命名空间和源语言维护入口。检查公共组件库的语言参数、Provider 或宿主注入。candidate 和 unknown 都需查证。仍不明确时集中询问，暂停受影响的文案接入，禁止临时硬编码或擅自安装框架。

## 系分与实现

1. 从 PRD、文案表、Figma、Zeplin 标注和评审结论核对文案语义与使用场景。关注按钮、标题、菜单、弹窗、通知、Toast、Placeholder、校验、错误映射、加载与空态、动态数量、倒计时、aria-label 和 alt。对照平台或产品指定 Key，冲突进入现有系分澄清。复用工程约束和验收标准章节，不增加确认轮次。
2. 查词表与实际调用，只有语义、上下文、参数和复数一致才复用。不要翻译日志、技术标识、昵称、用户输入或已本地化的服务端内容。品牌和专有名词按产品要求保留。接口错误优先按项目已有错误码映射处理。
3. 允许手动维护源语言时按原命名和目录补 Key、源文案及必要类型。平台托管时优先使用产品给定 Key，仅在项目允许时定义新 Key，列明待补项。缺 Key 且无定义权限就请求确认，不猜平台资源，不手改生成文件，不自动写平台或翻译全部语种。
4. 复用现有翻译函数。整句参数化并按语言处理复数、语序和转义，避免拼接。日期、数字和货币用项目格式化工具，保留精度、单位和时区。用业务枚举和原始数据做判断。切换语言时重新派生文案，Vue 使用 computed 或模板调用，React 检查翻译 Hook 与缓存依赖。不要为了接入翻译拆出多余文件。

```ts
const notice = computed(() =>
  localize('room.userBanned', { userName: user.value.name, minutes: durationMinutes.value }),
)
```

## 用实际验收证明

按项目测试约定、需求指定语言、实际支持列表的顺序选择默认语言和一种不同的代表性语言。需求明确指定的语言都要覆盖。存在长文案或 RTL 风险时追加对应检查。纯逻辑且不影响展示、资源或格式化时可记录不适用及理由。

在系分确认前将用例和预期写入 acceptance.yaml。每项 locales 标明实际要断言的语言，回退用例用 fallbackKeys 列出要验证的 Key。一个用例可切换多种语言。沿用现有规则关联和审批流程。

```yaml
cases:
  - {id: LANG, title: 切换语言后按钮与提示更新, rules: [R1], locales: [zh, en]}
  - {id: RETRY, title: 英文缺翻译时重试提示显示中文, rules: [R1], locales: [en], fallbackKeys: [room.retry]}
```

- 在 cases.mjs 通过真实语言选择器、项目路由或既有启动配置切换，等待语言资源就绪。对每种语言断言实际文本、参数与数量变化、弹窗、无障碍标签、空白和裸 Key。回退要断言实际目标文案。不要通过替换应用的翻译函数来制造成功。
- 检查移动端和桌面端，长文案需检查滚动宽度、裁切、换行和操作可达性。RTL 验证方向、实际列顺序、图标和切回后的恢复。不能只断言 lang 属性。
- 缺少第二种可运行语言、翻译资源、设备或服务时，保留必要用例，按 acceptance 指南用 manual 或 real 记录缺口。没有实际证据不得标为通过。区分 Mock 和真实运行。
- 查看 release-check 提醒并逐行核实。确证硬编码、裸 Key、错误插值或切换后文案不更新，按 verify-loop 修复并复验。剩余明确缺陷在质量 findings 记录 BLOCKER，疑似问题为 WARNING，复用建议为 INFO。只读评审只输出问题。

## 交付清单

按 simplify 指南在完整的 `holla quality record --json` 输入中增加可选 i18n 对象。记录 Key 名、位置与验收引用，不复制内部文案、用户数据或平台凭据。

```json
{
  "i18n": {
    "method": "useI18n / localize",
    "defaultLocale": "zh",
    "reused": ["common.save"],
    "added": ["room.retry"],
    "pending": [{"key":"room.retry","file":"src/Room.vue","locale":"en","fallback":"zh","caseId":"RETRY"}]
  }
}
```

reused、added、pending 无内容填空数组。每个待补语言单独列出。未验证回退时省略 fallback 和 caseId，明确说明缺口。纯逻辑可用 `{"i18n":{"applicable":false,"reason":"仅调整请求去重，无展示变化"}}`。不得填写通过状态。CLI 依据同一快照的语言用例计算结论，只有关联语言与 Key 的回退用例通过后才降为待补提醒。finish 时汇总语言、待补 Key、结果、未覆盖场景和证据。

分端任务的每个目标端都要独立覆盖默认语言、代表性语言及适用的回退用例，不能用另一端通过的语言结果补齐。
