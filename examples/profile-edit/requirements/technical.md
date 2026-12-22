# 模拟 Confluence · Profile v1

GET /api/profile 返回 {"name":"林夏","bio":"周末去海边散步。"}。PATCH 同路径，JSON 请求包含 name 和 bio，成功 200，非法输入 422。旧文档要求昵称上限 16，需与产品确认。
