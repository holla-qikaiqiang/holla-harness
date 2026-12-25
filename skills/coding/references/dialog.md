# 弹窗 · 事件边界

反例为一次简单提醒创建组件和 Hook，再层层转发。

```vue
<ReminderWrapper :visible="visible" @close="forwardClose" />
```

推荐在页面使用项目已有弹窗，由触发事件直接更新显示状态。

```vue
<script setup lang="ts">
const showReminder = ref(false)
</script>
<template>
  <button @click="showReminder = true">{{ t('room.help') }}</button>
  <AppDialog v-model:open="showReminder" :title="t('room.help')">
    {{ t('room.helpContent') }}
  </AppDialog>
</template>
```

核对项目的关闭、焦点恢复和键盘约定。若弹窗有独立表单、校验和提交状态，再把交互整体下沉，页面只接收完成事件。
