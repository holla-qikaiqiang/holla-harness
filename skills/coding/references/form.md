# 表单保存 · 当前页面能读完一次提交

反例把每个简单阶段包装一次，还用提示文案判断失败。

```ts
prepareSubmit()
await executeSubmit()
if (notice.value.includes('失败')) resetFlags()
```

推荐在原组件保留提交入口，沿用请求层和现有表单校验。

```ts
const isSaving = ref(false)
async function submitProfile() {
  if (isSaving.value || !canSubmit.value) return
  isSaving.value = true
  try {
    await updateProfile({ name: name.value.trim(), bio: bio.value })
    showSuccess(t('profile.saveSuccess'))
  } catch (error) {
    handleRequestError(error)
  } finally {
    isSaving.value = false
  }
}
```

保存中禁用输入，失败保留草稿。若需要持久的错误样式，用单一保存状态派生按钮和提示。连续点击和失败后重试各验证一次。
