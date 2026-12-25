import { existsSync, readFileSync } from 'node:fs'
import {
  defaultViewports,
  local,
  save,
  type Config,
  type Target,
} from '../config/index.js'
import type { Criteria, Design } from '../traceability/index.js'
import type { Check } from './index.js'

export function isPng(png: Buffer) {
  return (
    png.length >= 45 &&
    png.subarray(0, 16).toString('hex') ===
      '89504e470d0a1a0a0000000d49484452' &&
    png.readUInt32BE(16) > 0 &&
    png.readUInt32BE(20) > 0 &&
    png.toString('ascii', png.length - 8, png.length - 4) === 'IEND'
  )
}
export function viewportFor(c: Config, target: Target) {
  return (
    c.verify.viewports?.[target] ??
    (target === 'mobile' ? c.verify.viewport : defaultViewports.desktop)
  )
}

type Evidence = Design & {
  caseId?: string
  reference?: string
  design: string
}

function evidence(
  id: string,
  out: string,
  mode: string,
  device: Target,
  options?: Design,
  caseId?: string,
): Evidence {
  const file = caseId ? device + '/' + caseId + '.png' : device + '.png'
  if (!options || options.source === 'reference') {
    const path = local('.harness/local/' + id + '/design/' + file)
    if (existsSync(path)) {
      const image = readFileSync(path)
      if (isPng(image)) {
        const reference = mode + '/design/' + file
        save(out + '/' + reference, image)
        return {
          ...options,
          source: 'reference',
          reference,
          design: '有参考图，视觉待核对',
        }
      }
    }
  }
  const source = options?.source ?? 'missing'
  const labels = {
    reference: '缺少要求的有效参考图',
    specs: '已记录规格，无整屏参考图，视觉未对照',
    inferred: '沿用项目规范推导，未验证设计还原',
    missing: '缺少设计资料，未验证设计还原',
  }
  return { ...options, source, design: labels[source] }
}

export function references(
  doc: Criteria,
  id: string,
  out: string,
  mode: string,
  c: Config,
) {
  return doc.targets?.map((target) => {
    const main = doc.designs?.[target]
    const states: Evidence[] = []
    for (const item of doc.cases) {
      if (!item.design || (item.targets && !item.targets.includes(target)))
        continue
      const override =
        'source' in item.design ? item.design : item.design[target]
      if (override)
        states.push({
          ...evidence(id, out, mode, target, override, item.id),
          caseId: item.id,
        })
    }
    // When every applicable state overrides the default, show a real state
    // instead of pairing its screenshot with an unrelated task reference.
    const inherited = doc.cases.filter(
      (item) =>
        (!item.targets || item.targets.includes(target)) &&
        !states.some((state) => state.caseId === item.id),
    )
    const primary =
      states.find((state) => state.caseId === main?.caseId) ??
      (!inherited.length ? states[0] : undefined)
    return {
      target,
      viewport: viewportFor(c, target),
      ...(primary ?? evidence(id, out, mode, target, main)),
      states,
      fallback:
        primary && inherited.length
          ? evidence(id, out, mode, target, main)
          : undefined,
      caseId: primary?.caseId ?? main?.caseId,
    }
  })
}

// A specification must have its own assertion. Another state or viewport cannot supply it.
export function designCoverage(
  main: Evidence & { states?: Evidence[]; fallback?: Evidence },
  runs: Check[],
) {
  const states = new Map(main.states?.map((item) => [item.caseId, item]))
  const gaps: string[] = []
  let warning = false
  function assess(item: Evidence, checks: Check[]) {
    const label = item.caseId ?? 'default'
    if (item.source === 'reference') {
      if (!item.reference) gaps.push(label + ' 缺少必要参考图')
      if (item.caseId && !checks.some((x) => x.image && !x.extraWidth))
        gaps.push(label + ' 缺少对应实现截图')
      return
    }
    warning = true
    if (item.source === 'missing' && (item.required ?? !!item.provider))
      gaps.push(label + ' 缺少必要设计资料')
    if (
      item.source === 'specs' &&
      !checks.some(
        (x) => x.kind === 'spec' && x.status === 'pass' && !x.extraWidth,
      )
    )
      gaps.push(label + ' 缺少通过的规格验收')
  }
  const inherited = runs.filter((x) => !states.has(x.id))
  if (main.fallback) assess({ ...main.fallback, caseId: undefined }, inherited)
  else if (!states.has(main.caseId))
    assess(
      main,
      main.caseId ? inherited.filter((x) => x.id === main.caseId) : inherited,
    )
  for (const [id, item] of states)
    assess(
      item,
      runs.filter((x) => x.id === id),
    )
  return { states, gaps, warning }
}
