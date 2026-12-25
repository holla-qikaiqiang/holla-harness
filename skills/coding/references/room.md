# 房间检测 · 资源归同一生命周期

反例每次切换角色又开一个定时器，旧房间仍在上报。

```ts
watch(role, () => setInterval(sample, 1000))
```

推荐简单提醒留在页面。持续检测确需独立维护时用一个 Composable 持有采样、计时和释放。假定采样同步，系分要求失效或退出时重置。

```ts
function useRoomActivity(roomId: Ref<string>, canReport: Ref<boolean>) {
  const inactive = ref(false)
  watch([roomId, canReport], ([id, allowed], _, onCleanup) => {
    inactive.value = false
    if (!id || !allowed) return
    const detector = createActivityDetector()
    const timer = setInterval(() => {
      inactive.value = detector.observe(readSample(id), performance.now())
    }, SAMPLE_INTERVAL_MS)
    onCleanup(() => clearInterval(timer))
  }, { immediate: true })
  return { inactive }
}
```

复用已验证的检测器处理预等待、缺失样本与阈值。同步在 setup 调用，作用域结束自动退订。异步采样需防重叠和旧结果。验证角色切换、阈值前后和离开后无回调。无需为标题、按钮、计时各建文件。
