<script setup lang="ts">
import { computed, onMounted, ref, watchEffect } from 'vue'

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
const messages = {
  zh: {
    language: '语言', account: '个人中心', heading: '编辑个人资料',
    loading: '正在加载…', reload: '重新加载', name: '昵称', bio: '个人简介',
    hint: '请输入 2 至 20 个字符', save: '保存修改', saving: '保存中…',
    success: '已保存', error: '保存失败，请重试',
  },
  en: {
    language: 'Language', account: 'Account', heading: 'Edit profile',
    loading: 'Loading…', reload: 'Reload', name: 'Nickname', bio: 'Bio',
    hint: 'Enter 2 to 20 characters', save: 'Save changes', saving: 'Saving…',
    success: 'Saved', error: 'Could not save. Please try again.',
  },
}
const languageNames = { zh: '中文', en: 'English' }
const locale = ref<keyof typeof messages>('zh')
const copy = computed(() => messages[locale.value])
const notice = computed(() => {
  const status = saveStatus.value
  return status === 'success' || status === 'error' ? copy.value[status] : ''
})
watchEffect(() => {
  document.documentElement.lang = locale.value
  document.title = copy.value.heading
})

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
    <header>
      <span>{{ copy.account }}</span>
      <select v-model="locale" :aria-label="copy.language">
        <option v-for="(label, lang) in languageNames" :key="lang" :value="lang">{{ label }}</option>
      </select>
    </header>
    <h1>{{ copy.heading }}</h1>
    <div class="cover">
      <div class="sun"></div>
      <div class="avatar">{{ [...name][0] }}</div>
    </div>
    <p v-if="loading" role="status">{{ copy.loading }}</p>
    <button v-else-if="loadFailed" @click="loadProfile">{{ copy.reload }}</button>
    <form v-else @submit.prevent="submitProfile" @input="saveStatus = 'idle'">
      <label for="name">{{ copy.name }}</label>
      <input id="name" v-model="name" :disabled="isSaving" />
      <small :class="{ error: invalidName }">{{ copy.hint }}</small>
      <label for="bio">{{ copy.bio }}</label>
      <textarea id="bio" v-model="bio" :disabled="isSaving"></textarea>
      <small class="counter" :class="{ error: bioLength > maxBioLength }">
        {{ bioLength }} / {{ maxBioLength }}
      </small>
      <button :disabled="!canSubmit">
        {{ isSaving ? copy.saving : copy.save }}
      </button>
      <p role="status" :class="{ error: saveStatus === 'error' }">{{ notice }}</p>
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
header select {
  padding: 4px 8px;
  border: 1px solid #c9d5d1;
  border-radius: 6px;
  background: white;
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
@media (min-width: 900px) {
  main {
    max-width: 960px;
    display: grid;
    grid-template-columns: 2fr 3fr;
    column-gap: 56px;
    margin-block: 6vh;
  }
  header, h1 { grid-column: 1 / -1; }
  .cover { margin: 0; height: 300px; }
  button { width: auto; min-width: 160px; margin-inline-start: auto; }
}
</style>
