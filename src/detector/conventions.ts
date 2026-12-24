import { lstatSync, readFileSync } from 'node:fs'
import { optionalGit } from '../git/command.js'
import { local, type Config } from '../config/index.js'

const signals = {
  i18n: /useI18n|useTranslation|\blocalize\b|\bi18n(?:ext)?\b|\$t\(|\bt\(|\bintl\.formatMessage|vue-i18n|react-intl|next-intl|\/_?locales?\/|\/_localize\//,
  styling:
    /\.s?css\b|lang=['"](?:scss|sass|less|stylus)['"]|\.pc\.less\b|\.less\b|\.styl\b|@media|--[\w-]+:|wrapPcLessInMediaQuery|tailwindcss|sass|postcss/,
  components: /\b(?:Toast|Dialog|Modal|Popup|MessageBox)\b|\/components\//i,
  api: /\b(?:axios|fetch|useRequest|Authorization|interceptors|statusCode|errorCode)\b|\/(?:api|services)\//,
  hooks: /\/(?:hooks|composables|utils)\//,
  state: /pinia|redux|zustand|vuex|defineStore|createStore|\/stores?\//,
  integrations:
    /WebSocket|RTCPeerConnection|socket\.io|EventSource|addEventListener|\b(?:RTC|IM)\b|\.subscribe\(|agora|trtc/i,
  constants:
    /\/(?:enums?|constants?)\b|\benum\s+\w+|\b(?:USER_ROLE|MESSAGE_TYPE|EVENT_TYPE)\b/,
  logging:
    /\blogger\b|console\.(?:debug|log|warn|error)|import\.meta\.env|process\.env/,
  generated:
    /@generated|auto[ -]generated|do not edit|\/generated\/|\.generated\.|自动生成|codegen/i,
}
type Key = keyof typeof signals
export function conventions(
  app: string,
  dependencies: string[],
  scripts: string[],
  settings?: Config['conventions'],
) {
  const keys = Object.keys(signals) as Key[]
  const found = new Map<Key, Set<string>>(keys.map((k) => [k, new Set()]))
  function scan(path: string, body: string) {
    for (const key of keys) {
      const hits = found.get(key)!
      if (hits.size >= 8) continue
      const pattern = new RegExp(signals[key], signals[key].flags + 'g')
      for (const match of ('/' + path + '\n' + body).matchAll(pattern)) {
        hits.add(path + ' · ' + match[0].trim())
        if (hits.size >= 8 || match.index > 65536) break
      }
    }
  }
  for (const name of dependencies) scan('package.json', name)
  for (const name of scripts)
    if (/codegen|generate|gen:|i18n:build/i.test(name))
      found.get('generated')!.add('package.json · ' + name)
  const paths = optionalGit(
    'ls-files',
    '--cached',
    '--others',
    '--exclude-standard',
    '-z',
    '--',
    app,
  ).split('\0')
  let remaining = 12 * 1024 * 1024
  let truncated = false
  for (const path of paths) {
    if (
      !path ||
      /(^|\/)(\.|node_modules\/|dist\/|coverage\/|vendor\/|tests?\/|__tests__\/)/.test(
        path,
      ) ||
      !/\.(?:[cm]?[jt]sx?|vue|svelte|s?css|less|styl|json)$/.test(path) ||
      /(?:lock|package)\.json$/.test(path)
    )
      continue
    if (remaining <= 0) {
      truncated = true
      break
    }
    try {
      const file = local(path)
      const stat = lstatSync(file, { throwIfNoEntry: false })
      if (!stat?.isFile()) continue
      if (stat.size > 512 * 1024) {
        truncated = true
        scan(path, '')
        continue
      }
      remaining -= stat.size
      scan(path, readFileSync(file, 'utf8'))
    } catch {
      truncated = true
    }
  }
  const entries = keys.map((key) => {
    const evidence = Array.from(found.get(key)!)
    const confirmed = settings?.confirmed?.[key]
    const status = confirmed
      ? 'confirmed'
      : evidence.length
        ? 'candidate'
        : 'unknown'
    return [key, { status, evidence, confirmed }] as const
  })
  return { truncated, items: Object.fromEntries(entries) }
}
