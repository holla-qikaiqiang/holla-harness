import { existsSync, readFileSync } from 'node:fs'
import {
  defaultViewports,
  local,
  save,
  type Config,
  type Target,
} from '../config/index.js'
import type { Criteria } from '../traceability/index.js'
import type { Check } from './index.js'
import { internationalization } from './i18n.js'
import type { Quality } from '../quality/index.js'

function viewportFor(c: Config, target: Target) {
  return (
    c.verify.viewports?.[target] ??
    (target === 'mobile' ? c.verify.viewport : defaultViewports.desktop)
  )
}

export function expandCases(doc: Criteria, c: Config): Check[] {
  const detail = c.features.playwright
    ? '缺少对应 cases.mjs 用例'
    : '浏览器验收未启用'
  const checks: Check[] = []
  for (const item of doc.cases) {
    const base: Check = { ...item, status: 'skipped', detail }
    const targets = item.targets ?? doc.targets
    if (!targets) {
      checks.push(base)
      continue
    }
    for (const target of targets) {
      const viewport = viewportFor(c, target)
      checks.push({ ...base, target, viewport })
      for (const width of new Set(item.widths)) {
        if (width !== viewport.width)
          checks.push({
            ...base,
            target,
            viewport: { ...viewport, width },
            extraWidth: width,
          })
      }
    }
  }
  return checks
}

export function countCases(items: Check[]) {
  const ids = new Set(items.map((x) => x.id))
  const failed = new Set(
    items.filter((x) => x.status !== 'pass').map((x) => x.id),
  )
  return ids.size - failed.size + '/' + ids.size
}

export function references(
  doc: Criteria,
  id: string,
  out: string,
  mode: string,
  c: Config,
) {
  return doc.targets?.map((target) => {
    const options = doc.designs?.[target]
    const source = local('.harness/local/' + id + '/design/' + target + '.png')
    const reference = mode + '/design/' + target + '.png'
    const base = {
      target,
      viewport: viewportFor(c, target),
      caseId: options?.caseId,
    }
    if (existsSync(source) && (!options || options.source === 'reference')) {
      save(out + '/' + reference, readFileSync(source))
      return {
        ...base,
        reference,
        source: 'reference',
        design: '有参考图，视觉待核对',
      }
    }
    return {
      ...base,
      reference: undefined,
      source: options?.source ?? 'missing',
      design:
        options?.source === 'inferred'
          ? '沿用项目规范推导，未验证设计还原'
          : '缺少参考图，未验证设计还原',
    }
  })
}

type LocaleReview = Quality['review']['i18n']
export function summarizeTargets(
  checks: Check[],
  designs: ReturnType<typeof references>,
  review?: LocaleReview,
  stale = false,
) {
  const i18n = internationalization(checks, review, stale)
  if (!designs) return { i18n, responsive: null }
  const localized = checks.some((x) => x.locales?.length)
  const targets = designs.map((design) => {
    const runs = checks.filter((x) => x.target === design.target)
    const primary = runs.filter((x) => !x.extraWidth)
    const sample = design.caseId
      ? primary.find((x) => x.id === design.caseId)
      : primary.find((x) => x.image)
    const scopedReview =
      review && 'pending' in review
        ? {
            ...review,
            pending: review.pending.filter((item) => {
              const selected = checks.find((x) => x.id === item.caseId)?.targets
              return !selected || selected.includes(design.target)
            }),
          }
        : review
    const language = internationalization(runs, scopedReview, stale)
    const missingLanguage = localized && !runs.some((x) => x.locales?.length)
    if (missingLanguage && !stale) {
      language.status = 'incomplete'
      language.label = '缺少本端语言用例'
    }
    const failed = runs.some(
      (x) => x.status === 'fail' || x.status === 'blocked',
    )
    const missing =
      !sample?.image ||
      runs.some((x) => x.status === 'skipped') ||
      (design.source === 'reference' && !design.reference)
    const incomplete =
      missing || missingLanguage || language.status === 'incomplete'
    const status = stale
      ? 'stale'
      : failed
        ? 'blocked'
        : incomplete
          ? 'incomplete'
          : !design.reference || language.status === 'warning'
            ? 'warning'
            : 'pass'
    return {
      ...design,
      name: design.target === 'mobile' ? '移动端' : 'PC',
      status,
      checks: countCases(runs),
      image: sample?.image,
      layout: countCases(runs.filter((x) => x.kind === 'layout')),
      interaction: countCases(runs.filter((x) => x.kind === 'interaction')),
      missingScreenshot: !sample?.image,
      i18n: language,
      cases: runs.map(
        ({
          id,
          kind,
          viewport,
          status,
          image,
          extraWidth,
          detail,
          targets,
        }) => ({
          id,
          kind: kind ?? 'functional',
          viewport,
          status,
          image,
          extraWidth,
          detail,
          shared: (targets ?? designs).length > 1,
        }),
      ),
    }
  })
  const status = ['stale', 'blocked', 'incomplete', 'warning', 'pass'].find(
    (s) => targets.some((t) => t.status === s),
  )!
  // Never count a translation fallback witnessed only on the other device.
  if (
    !stale &&
    i18n.status !== 'blocked' &&
    targets.some((t) => t.i18n.status === 'incomplete')
  ) {
    i18n.status = 'incomplete'
    i18n.label = '部分端缺少语言或回退证据'
  }
  if ('pending' in i18n)
    for (const item of i18n.pending) {
      const relevant = targets
        .flatMap((t) => ('pending' in t.i18n ? t.i18n.pending : []))
        .filter(
          (p) =>
            p.key === item.key &&
            p.locale === item.locale &&
            p.caseId === item.caseId,
        )
      item.verified = relevant.length > 0 && relevant.every((p) => p.verified)
    }
  return { i18n, responsive: { status, targets } }
}
