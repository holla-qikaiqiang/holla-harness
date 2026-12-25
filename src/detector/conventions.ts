import { lstatSync, readFileSync } from 'node:fs'
import { optionalGit } from '../git/command.js'
import { local, type Config } from '../config/index.js'

// Keep hints separate so a frequent translation call cannot crowd out configuration.
const localeHints = {
  resources: /\/(?:_localize|_?locales?|messages|translations|i18n)\//i,
  defaults:
    /\b(?:defaultLocale|fallbackLocale|fallbackLng|defaultLanguage|locale|lng)['"]?\s*[:=]\s*['"][a-z]{2,3}(?:[-_][a-z0-9]{2,8})*['"]/i,
  supported:
    /\b(?:supportedLocales|supportedLngs|locales|languages)['"]?\s*[:=]\s*\[\s*(?:['"][a-z]{2,3}(?:[-_][a-z0-9]{2,8})*['"]\s*(?:,\s*)?){1,40}\]/i,
  maintenance:
    /\b(?:crowdin|lokalise|phraseapp|locize|transifex|i18n:(?:pull|push|sync|build|generate|extract))\b/i,
  formatting:
    /Intl\.(?:NumberFormat|DateTimeFormat|PluralRules|RelativeTimeFormat)|\b(?:formatCurrency|formatNumber|formatDate|formatTime)\b/,
  direction:
    /\b(?:isRTL|dir\s*=\s*['"](?:rtl|ltr)['"]|direction:\s*(?:rtl|ltr))|\[dir=rtl\]/i,
}
const responsiveHints = {
  breakpoints:
    /(?:min-|max-)?(?:width|inline-size)\s*(?::|[<>]=?)\s*\d+(?:\.\d+)?(?:px|em|rem)|@container|@media|\b(?:breakpoints?|screens)\b/i,
  styles:
    /\.(?:mobile\.|pc\.|desktop\.)?(?:less|s[ac]ss|styl|css)\b|\b(?:tailwindcss|postcss|wrapPcLessInMediaQuery|pxToRem|pxToViewport)\b/i,
  units: /\b\d+(?:\.\d+)?(?:rem|vw|px|vh|dvh)\b/i,
  device:
    /\b(?:isMobile|isPC|isDesktop|useDevice|useBreakpoint|matchMedia|userAgent|ResizeObserver)\b/i,
  components:
    /(?:Mobile|Desktop|PC)(?:\w+)?\.(?:vue|[jt]sx)|\/(?:mobile|pc|desktop|shared|components)\//i,
  layout:
    /\b(?:max-width|margin-inline|sidebar|fullScreen|grid-template-columns|display:\s*flex)\b/i,
  touch:
    /safe-area-inset-\w+|visualViewport|virtualKeyboard|touchstart|touch-action|ontouchstart/i,
  ssr: /\b(?:nuxt|next|useRequestHeaders|useSSRContext|onMounted|hydrateRoot|import\.meta\.client|process\.client)\b/,
}
const signals = {
  i18n: /useI18n|useTranslations?\b|useIntl|defineI18nConfig|createI18n|Trans\b|\blocalize\b|\bi18n(?:ext)?\b|\$t\(|\bt\(|\bintl\.formatMessage|vue-i18n|react-intl|next-intl|\/_?locales?\/|\/(?:_localize|messages|translations)\/|\btranslate\(/,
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
  const hints = Object.entries({ ...localeHints, ...responsiveHints }).map(
    ([name, pattern]) => ({
      name,
      pattern,
      evidence: new Set<string>(),
    }),
  )
  function scan(path: string, body: string) {
    const source = '/' + path + '\n' + body
    for (const { name, pattern, evidence } of hints) {
      if (evidence.size >= 6) continue
      for (const match of source.matchAll(
        new RegExp(pattern, pattern.flags + 'g'),
      )) {
        evidence.add(
          name === 'resources'
            ? path
            : path + ' · ' + match[0].replace(/\s+/g, ' '),
        )
        if (name === 'resources' || evidence.size >= 6) break
      }
    }
    for (const key of keys) {
      const hits = found.get(key)!
      if (hits.size >= 8) continue
      const pattern = new RegExp(signals[key], signals[key].flags + 'g')
      for (const match of source.matchAll(pattern)) {
        hits.add(path + ' · ' + match[0].trim())
        if (hits.size >= 8 || match.index > 65536) break
      }
    }
  }
  for (const name of dependencies) scan('package.json', name)
  for (const name of scripts) {
    if (/i18n|locales?|translations?|crowdin|lokalise/i.test(name))
      scan('package.json', name)
    if (/codegen|generate|gen:|i18n:build/i.test(name))
      found.get('generated')!.add('package.json · ' + name)
  }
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
      !/\.(?:[cm]?[jt]sx?|vue|svelte|s?css|less|styl|json|ya?ml|html)$/.test(
        path,
      ) ||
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
    if (key === 'i18n' && !evidence.length) {
      for (const item of hints) {
        if (
          ['defaults', 'supported', 'maintenance', 'resources'].includes(
            item.name,
          )
        )
          evidence.push(...item.evidence)
      }
    }
    if (key === 'styling' && !evidence.length) {
      for (const item of hints)
        if (Object.hasOwn(responsiveHints, item.name) && item.name !== 'ssr')
          evidence.push(...item.evidence)
    }
    const status = confirmed
      ? 'confirmed'
      : evidence.length
        ? 'candidate'
        : 'unknown'
    return [key, { status, evidence, confirmed }] as const
  })
  const group = (patterns: Record<string, RegExp>) =>
    Object.fromEntries(
      hints
        .filter((item) => Object.hasOwn(patterns, item.name))
        .map(({ name, evidence }) => [name, [...evidence]]),
    )
  return {
    truncated,
    items: Object.fromEntries(entries),
    i18n: group(localeHints),
    responsive: group(responsiveHints),
  }
}
