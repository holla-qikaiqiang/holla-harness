import { createRoom } from './room.js'
const copy = {
  zh: [
    '静默',
    '活跃',
    '采样失败',
    '正在准备',
    '仅房主可检测',
    '等待有效数据',
    '连续静默',
    '请确认房间是否继续开放',
    '房主',
    '听众',
    '提醒',
  ],
  en: [
    'Quiet',
    'Active',
    'Unavailable',
    'Preparing',
    'Host only',
    'Waiting for data',
    'Quiet time',
    'Keep this room open?',
    'Host',
    'Listener',
    'Alerts',
  ],
}
const el = (selector) => document.querySelector(selector)
const members = [el('#kai'), el('#lin')]
let language = 'zh'
let messages = 0
let seq = 0
const room = createRoom(() => messages++)
function translate() {
  const text = copy[language]
  document.documentElement.lang = language
  el('#lang').textContent = language === 'zh' ? 'EN' : '中文'
  for (const member of members) {
    const value = member.value || 'quiet'
    member.replaceChildren(
      ...['quiet', 'active', 'invalid'].map((v, i) => new Option(text[i], v)),
    )
    member.value = value
  }
  el('[role=alert]').textContent = text[7]
}
function render() {
  const s = room.sample(members.map((m) => m.value))
  const text = copy[language]
  el('#status').textContent =
    text[!s.owner ? 4 : s.waiting ? 3 : !s.valid ? 5 : 6]
  el('#role').textContent = text[s.owner ? 8 : 9]
  el('#messages').textContent = text[10] + ' · ' + messages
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
el('#lang').onclick = () => {
  language = language === 'zh' ? 'en' : 'zh'
  translate()
  render()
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
translate()
render()
const timer = setInterval(render, 1000)
window.addEventListener(
  'pagehide',
  () => {
    clearInterval(timer)
    window.removeEventListener('role-message', receive)
  },
  { once: true },
)
