import { createRoom } from './room.js'
const copy = {
  zh: {
    language: '语言',
    quiet: '静默',
    active: '活跃',
    invalid: '采样失败',
    preparing: '正在准备',
    hostOnly: '仅房主可检测',
    waiting: '等待有效数据',
    duration: '连续静默',
    prompt: '请确认房间是否继续开放',
    host: '房主',
    listener: '听众',
    alerts: '提醒 · {count}',
    retry: '请检查麦克风连接',
  },
  en: {
    language: 'Language',
    quiet: 'Quiet',
    active: 'Active',
    invalid: 'Unavailable',
    preparing: 'Preparing',
    hostOnly: 'Host only',
    waiting: 'Waiting for data',
    duration: 'Quiet time',
    prompt:
      'Is everyone still here? Please confirm whether the room should stay open.',
    host: 'Host',
    listener: 'Listener',
    alerts: 'Alerts · {count}',
  },
  ar: {
    language: 'اللغة',
    quiet: 'هادئ',
    active: 'نشط',
    invalid: 'غير متاح',
    preparing: 'جار التحضير',
    hostOnly: 'للمضيف فقط',
    waiting: 'في انتظار البيانات',
    duration: 'مدة الصمت',
    prompt: 'هل تريد إبقاء الغرفة مفتوحة؟',
    host: 'المضيف',
    listener: 'مستمع',
    alerts: 'التنبيهات · {count}',
    retry: 'تحقق من الميكروفون',
  },
}
const languages = ['zh', 'en', 'ar']
const languageNames = { zh: '中文', en: 'English', ar: 'العربية' }
const el = (selector) => document.querySelector(selector)
const members = [el('#kai'), el('#lin')]
let language = 'zh'
let messages = 0
let seq = 0
const room = createRoom(() => messages++)
function translate(key) {
  return copy[language][key] ?? copy.zh[key]
}
function updateLanguage() {
  document.documentElement.lang = language
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
  el('#lang-label').textContent = translate('language')
  el('#lang').value = language
  for (const member of members) {
    const value = member.value || 'quiet'
    member.replaceChildren(
      ...['quiet', 'active', 'invalid'].map(
        (key) => new Option(translate(key), key),
      ),
    )
    member.value = value
  }
  el('[role=alert]').textContent = translate('prompt')
  render()
}
function statusKey(state) {
  if (!state.owner) return 'hostOnly'
  if (state.waiting) return 'preparing'
  if (!state.valid) return 'waiting'
  return 'duration'
}
function render() {
  const s = room.sample(members.map((m) => m.value))
  el('#status').textContent = translate(statusKey(s))
  el('#retry').textContent = s.valid ? '' : translate('retry')
  el('#role').textContent = translate(s.owner ? 'host' : 'listener')
  el('#messages').textContent = translate('alerts').replace(
    '{count}',
    new Intl.NumberFormat(language).format(messages),
  )
  el('[role=alert]').hidden = !s.alerted
  el('progress').value = s.elapsed
  el('output').textContent = [
    Math.floor(s.elapsed / 60000),
    Math.floor(s.elapsed / 1000) % 60,
  ]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  return s
}
const picker = el('#lang')
picker.replaceChildren(
  ...languages.map((lang) => new Option(languageNames[lang], lang)),
)
picker.onchange = () => {
  language = picker.value
  updateLanguage()
}
el('#role').onclick = () =>
  window.dispatchEvent(
    new CustomEvent('role-message', {
      detail: { sequence: seq + 1, owner: !render().owner },
    }),
  )
function receive(event) {
  seq = Math.max(seq, event.detail.sequence)
  room.role(event.detail)
  render()
}
window.addEventListener('role-message', receive)
for (const member of members) member.onchange = render
updateLanguage()
const timer = setInterval(render, 1000)
window.addEventListener(
  'pagehide',
  () => {
    clearInterval(timer)
    window.removeEventListener('role-message', receive)
  },
  { once: true },
)
