# PC 与移动端适配

涉及界面默认覆盖双端。先读 `{{cli}} skill show responsive`。识别状态 {{status}}，已确认依据 {{#if confirmed}}{{confirmed}}{{else}}待核实{{/if}}。
候选位置 {{evidence}}

{{#each responsiveHints}}
- {{@key}}　{{#if this.length}}{{this}}{{else}}待核实{{/if}}
{{/each}}

核对相邻双端页面、断点、设计变量、单位转换、PC 样式构建插件、容器布局、设备判断和 SSR。验收视口不等同项目断点。差异优先样式处理，结构或交互独立时再拆视图，业务状态和副作用共享。检查断点两侧、国际化、两端操作及独立证据。
