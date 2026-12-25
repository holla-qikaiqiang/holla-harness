<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

type SaveStatus = 'idle' | 'saving' | 'success' | 'error'
const maxBioLength = 100
const name = ref('')
const bio = ref('')
const loading = ref(true)
const loadFailed = ref(false)
const saveStatus = ref<SaveStatus>('idle')

// 接口按 Unicode 码点计数，昵称首尾空白不计入长度。
const normalizedName = computed(() => name.value.trim())
const nameLength = computed(() => [...normalizedName.value].length)
const bioLength = computed(() => [...bio.value].length)
const invalidName = computed(() => nameLength.value < 2 || nameLength.value > 20)
const isSaving = computed(() => saveStatus.value === 'saving')
const canSubmit = computed(
  () => !isSaving.value && !invalidName.value && bioLength.value <= maxBioLength,
)
const notices: Record<SaveStatus, string> = {
  idle: '',
  saving: '',
  success: '已保存',
  error: '保存失败，请重试',
}

async function loadProfile() {
  loading.value = true
  loadFailed.value = false
  try {
    const response = await fetch('/api/profile')
    if (!response.ok) throw Error('无法读取资料')
    const profile = await response.json()
    if (typeof profile?.name !== 'string' || typeof (profile.bio ?? '') !== 'string')
      throw Error('资料格式错误')
    name.value = profile.name
    bio.value = profile.bio ?? ''
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(loadProfile)

async function submitProfile() {
  if (!canSubmit.value) return
  saveStatus.value = 'saving'
  try {
    const response = await fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: normalizedName.value, bio: bio.value }),
    })
    if (!response.ok) throw Error('保存请求失败')
    name.value = normalizedName.value
    saveStatus.value = 'success'
  } catch {
    saveStatus.value = 'error'
  }
}
</script>
<template>
  <main>
    <header><span>个人中心</span><b>✳</b></header>
    <h1>编辑个人资料</h1>
    <div class="cover">
      <div class="sun"></div>
      <div class="avatar">林</div>
    </div>
    <p v-if="loading" role="status">正在加载…</p>
    <button v-else-if="loadFailed" @click="loadProfile">重新加载</button>
    <form v-else @submit.prevent="submitProfile" @input="saveStatus = 'idle'">
      <label for="name">昵称</label>
      <input id="name" v-model="name" :disabled="isSaving" />
      <small :class="{ error: invalidName }">请输入 2 至 20 个字符</small>
      <label for="bio">个人简介</label>
      <textarea id="bio" v-model="bio" :disabled="isSaving"></textarea>
      <small class="counter" :class="{ error: bioLength > maxBioLength }">
        {{ bioLength }} / {{ maxBioLength }}
      </small>
      <button :disabled="!canSubmit">
        {{ isSaving ? '保存中…' : '保存修改' }}
      </button>
      <p role="status" :class="{ error: saveStatus === 'error' }">{{ notices[saveStatus] }}</p>
    </form>
  </main>
</template>
<style>
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  background: #faf9f6;
  color: #192c2b;
  font:
    15px/1.5 -apple-system,
    'PingFang SC',
    sans-serif;
}
main {
  padding: 28px 24px;
  max-width: 480px;
  margin: auto;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  letter-spacing: 1px;
  color: #50685f;
}
header b {
  font-size: 24px;
  line-height: 24px;
  color: #187766;
}
h1 {
  font-size: 28px;
  letter-spacing: -1px;
  margin: 12px 0 22px;
}
.cover {
  position: relative;
  background: #bce3d3;
  height: 124px;
  border-radius: 22px;
  overflow: hidden;
  isolation: isolate;
  margin-bottom: 28px;
}
.cover:before,
.cover:after {
  content: '';
  position: absolute;
  width: 85%;
  height: 145px;
  border-radius: 50%;
  background: #67b49c;
  bottom: -63px;
  right: -14%;
  transform: rotate(-15deg);
  z-index: -1;
}
.cover:after {
  background: #23796b;
  left: -15%;
  bottom: -85px;
  transform: rotate(13deg);
}
.sun {
  background: #ffe492;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  position: absolute;
  top: 15px;
  right: 50px;
  z-index: -2;
}
.avatar {
  background: #ffdfbc;
  margin: 26px 24px;
  width: 72px;
  height: 72px;
  font:
    bold 26px/64px 'PingFang SC',
    sans-serif;
  border: 4px solid white;
  text-align: center;
  border-radius: 50%;
  color: #663b23;
}
label {
  display: block;
  font-weight: 600;
  margin-bottom: 9px;
}
input,
textarea,
button {
  display: block;
  width: 100%;
  font: inherit;
  border: 1px solid #d9dfda;
  background: white;
  border-radius: 14px;
  color: inherit;
  padding: 13px 15px;
  outline-color: #187766;
}
input {
  height: 50px;
}
textarea {
  resize: none;
  height: 112px;
}
small {
  display: block;
  margin: 6px 0 22px;
  font-size: 12px;
  color: #61726e;
}
.counter {
  text-align: right;
}
button {
  background: #126756;
  color: white;
  font-weight: 600;
  border: 0;
  cursor: pointer;
  height: 52px;
  margin-top: 32px;
}
button:disabled {
  opacity: 0.5;
}
p {
  text-align: center;
  color: #126756;
}
.error {
  color: #b43230;
}
</style>
