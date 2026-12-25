# 筛选与分页 · 只接受最新查询

反例中旧请求最后返回会覆盖新结果，另外维护的空状态也可能失步。

```ts
rows.value = await search(query.value, page.value)
empty.value = !rows.value.length
```

推荐用一次显式查询处理筛选和翻页。React 示例将筛选与页码一起更新，依赖变化或卸载时让旧响应失效。

```tsx
const [filter, setFilter] = useState({ query: '', page: 1 })
function applyQuery(query: string) {
  setFilter({ query: query.trim(), page: 1 })
}
useEffect(() => {
  let active = true
  setResult({ status: 'loading' })
  search(filter).then(
    rows => { if (active) setResult({ status: 'success', rows }) },
    error => { if (active) setResult({ status: 'error', error }) },
  )
  return () => { active = false }
}, [filter])
const empty = result.status === 'success' && result.rows.length === 0
```

翻页用 setFilter 更新 page。已有请求层支持取消时一并取消。按第二页先返回、第一页后返回的顺序验证。
