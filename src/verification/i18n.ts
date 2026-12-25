import { z } from 'zod'
import { idSchema } from '../config/index.js'
import type { Check } from './index.js'

export const locale = z
  .string()
  .regex(/^[a-zA-Z]{2,3}(?:[-_][a-zA-Z0-9]{2,8})*$/)
  .transform((value) => value.replaceAll('_', '-'))
const short = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[^\r\n]+$/)
const keys = z
  .array(short)
  .refine((values) => new Set(values).size === values.length)
export const localeReview = z.union([
  z.strictObject({ applicable: z.literal(false), reason: short }),
  z
    .strictObject({
      method: short,
      defaultLocale: locale,
      reused: keys,
      added: keys,
      pending: z.array(
        z.strictObject({
          key: short,
          file: short,
          locale,
          fallback: locale.optional(),
          caseId: idSchema.optional(),
        }),
      ),
    })
    .refine(({ reused, added }) => !added.some((key) => reused.includes(key))),
])

type Review = z.infer<typeof localeReview>
const normalize = (language: string) => language.toLowerCase()

// The approved cases own the locale association. A review cannot supply test outcomes.
export function internationalization(
  checks: Check[],
  record?: Review,
  stale = false,
) {
  const cases = checks
    .filter((item) => item.locales?.length)
    .map(({ id, title, locales, status, fallbackKeys, target }) => ({
      target,
      id,
      title,
      locales: locales!,
      status,
      fallbackKeys,
    }))
  const details = record && 'method' in record ? record : undefined
  if (!details && !cases.length) {
    if (record && 'reason' in record)
      return {
        status: 'not_applicable',
        label: '不适用',
        reason: record.reason,
      }
    return { status: 'untracked', label: '未统计' }
  }

  if (stale) return { status: 'stale', label: '已过期' }
  const passed = cases.filter((item) => item.status === 'pass')
  const verifiedLocales = [...new Set(passed.flatMap((item) => item.locales))]
  const languages = new Set(verifiedLocales.map(normalize))
  const pending = (details?.pending ?? []).map((item) => ({
    ...item,
    verified:
      !!item.fallback &&
      normalize(item.fallback) !== normalize(item.locale) &&
      passed.some(
        (test) =>
          test.id === item.caseId &&
          test.fallbackKeys?.includes(item.key) &&
          test.locales.some(
            (language) => normalize(language) === normalize(item.locale),
          ),
      ),
  }))
  const summary = { ...details, cases, verifiedLocales, pending }
  if (cases.some((item) => item.status === 'blocked' || item.status === 'fail'))
    return { ...summary, status: 'blocked', label: '语言验收失败或阻塞' }
  if (
    passed.length !== cases.length ||
    languages.size < 2 ||
    (details && !languages.has(normalize(details.defaultLocale)))
  )
    return {
      ...summary,
      status: 'incomplete',
      label: '缺少默认语言或代表性语言的验收证据',
    }
  if (pending.some((item) => !item.verified))
    return { ...summary, status: 'incomplete', label: '缺少翻译回退证据' }
  if (pending.length)
    return { ...summary, status: 'warning', label: '回退验证通过，翻译待补' }
  return { ...summary, status: 'pass', label: '语言用例通过' }
}
