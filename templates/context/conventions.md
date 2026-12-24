# 工程规范

包管理器 {{project.manager}}。工具与配置 {{lint}}。
已发现脚本 {{scripts}}。验收脚本以 config.yaml 为准。

系分、编码和评审时读取 `{{cli}} skill show coding`。项目明确约定优先。先查已有实现，保持主流程清晰。可缺失字段优先用可选链，复杂状态逻辑按职责提取 Hook 或组合式函数。
{{#if logicDirs}}先从 {{logicDirs}} 查找可复用逻辑，核对实际调用。路径相对仓库根目录。{{/if}}
