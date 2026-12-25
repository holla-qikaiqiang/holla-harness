# 工程规范

包管理器 {{project.manager}}。工具与配置 {{lint}}。
已发现脚本 {{scripts}}。验收脚本以 config.yaml 为准。

系分、编码和评审时读取 `{{cli}} skill show coding`。项目明确约定优先。先查已有实现，保持主流程清晰。可缺失字段优先用可选链，优先在原文件组织入口、派生状态和清理逻辑。有独立生命周期和维护收益时考虑 Hook 或组合式函数。
{{#if logicDirs}}先从 {{logicDirs}} 查找可复用逻辑，核对实际调用。路径相对仓库根目录。{{/if}}

业务展示默认需要国际化。涉及文案、语言资源或格式化时先读 `{{cli}} skill show i18n` 和 context/i18n.md。

## 能力线索
candidate 仅供查找。核实实际调用或用户决策后再在配置 conventions.confirmed 中记录依据。unknown 表示尚无证据。
{{#each capabilities}}
{{#unless confirmed}}{{#if evidence.length}}- {{@key}} · {{status}} · {{evidence}}{{/if}}{{else}}- {{@key}} · confirmed · {{confirmed}}{{/unless}}
{{/each}}
