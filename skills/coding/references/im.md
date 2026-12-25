# IM · 消息路由与权限变化

反例重连时追加监听并永久捕获入场权限。

```ts
socket.on('connect', () => socket.on('message', handleAsOwner))
```

推荐在现有连接上订阅一次。假定房间内状态快照有严格递增的版本，角色切换后从服务端恢复对应快照。

```ts
watch([roomId, role], ([id, currentRole], _, onCleanup) => {
  banner.value = null
  if (!id || !canModerate(currentRole)) return
  let latest = -1
  const stop = subscribeWithSnapshot(id, message => {
    if (message.type !== 'banner' || message.roomId !== id) return
    if (message.version <= latest) return
    latest = message.version
    banner.value = message.banner
  })
  onCleanup(stop)
}, { immediate: true, flush: 'sync' })
```

确认订阅封装支持退订后丢弃迟到消息和重连补发。增量消息需要检查缺口并补拉，不能直接跳过中间事件。验证重复、乱序、降权和重进。
