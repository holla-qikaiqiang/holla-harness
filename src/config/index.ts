import { resolveTargets } from '../git/environments.js'
import {
  existsSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
  lstatSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { personal, privateRoot } from './scope.js'
import { resolve, relative, dirname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { z } from 'zod'
import Handlebars from 'handlebars'

export const configFile = '.harness/config.yaml'
export const pkg = fileURLToPath(new URL('../../', import.meta.url))
export function local(p: string) {
  const external = personal && (p === '.harness' || p.startsWith('.harness/'))
  const root = external ? privateRoot : process.cwd()
  const file = external ? resolve(root, p.slice(9)) : resolve(p)
  const rel = relative(root, file)
  if (rel === '..' || rel.startsWith('..' + sep))
    throw Error('路径超出项目 ' + p)
  let dir = external ? homedir() : process.cwd()
  for (const part of relative(dir, file).split(sep)) {
    dir = resolve(dir, part)
    if (lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink())
      throw Error('请使用项目内的实际路径 ' + p)
  }
  return file
}
export const read = (file: string) =>
  existsSync(file) ? readFileSync(file, 'utf8') : ''
export function save(p: string, data: string | Buffer) {
  const file = local(p)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, data)
}
export function template(name: string, values: unknown, html = false) {
  return Handlebars.compile(
    readFileSync(resolve(pkg, 'templates', name), 'utf8'),
    { noEscape: !html },
  )(values)
}
export const idSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/)
export const taskType = z.enum([
  'feature',
  'technical',
  'bugfix',
  'hotfix',
  'ui',
  'refactor',
])
const ref = z
  .string()
  .regex(/^[\w][\w./-]*$/)
  .refine((x) => !x.includes('..'))
export const target = z.enum(['mobile', 'desktop'])
export type Target = z.infer<typeof target>
const viewport = z.object({
  width: z.int().positive(),
  height: z.int().positive(),
})
export type Viewport = z.infer<typeof viewport>
export const defaultViewports = {
  mobile: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
}
export const schema = z.object({
  version: z.literal(1),
  conventions: z
    .object({
      confirmed: z.record(z.string(), z.string().trim().min(1)).optional(),
      protectedFiles: z.array(z.string().min(1)).optional(),
    })
    .optional(),
  project: z.object({
    name: z.string(),
    app: z.string(),
    manager: z.enum(['pnpm', 'npm', 'yarn']),
    stack: z.string(),
    monorepo: z.boolean(),
  }),
  features: z.object({
    claude: z.boolean(),
    figma: z.boolean(),
    zeplin: z.boolean().default(true),
    playwright: z.boolean(),
  }),
  git: z.object({
    remote: z.string().regex(/^[\w][\w.-]*$/),
    base: ref,
    environments: z
      .object({
        test: ref.nullable(),
        preproduction: ref.nullable().optional(),
        production: ref,
      })
      .refine((t) => {
        const branches = Object.values(t).filter(Boolean)
        return branches.length === new Set(branches).size
      }, '测试、预发与线上分支不能重复'),
    protectedBranches: z.array(ref),
    branches: z.record(z.string(), z.string()),
    requireIssue: z.boolean().default(false),
    autoCreate: z.boolean(),
    autoCommit: z.literal(false),
    autoPush: z.literal(false),
  }),
  verify: z.object({
    scripts: z.array(z.string().regex(/^[\w][\w:.-]*$/)),
    url: z
      .url()
      .refine(
        (s) => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(s),
        '请使用本地 HTTP 地址',
      ),
    devScript: z
      .string()
      .regex(/^[\w][\w:.-]*$/)
      .nullable(),
    viewport: viewport.default(defaultViewports.mobile),
    viewports: z.partialRecord(target, viewport).optional(),
  }),
})
export type Config = z.infer<typeof schema>
export function config() {
  const raw = read(local(configFile))
  if (!raw) throw Error('请先在项目根目录运行 holla init')
  const c = schema.parse(parse(raw))
  // Migrate exact legacy defaults independently, without rewriting the project.
  const { branches, environments } = c.git
  const prefixes = {
    feature: 'feature',
    bugfix: 'fix',
    hotfix: 'hotfix',
    refactor: 'refactor',
  }
  const entries = Object.entries(prefixes)
  const legacyIssues =
    environments.preproduction === undefined &&
    Object.keys(branches).length === 4 &&
    c.git.requireIssue &&
    entries.every(([key]) => branches[key] === 'issue{id}')
  for (const [key, prefix] of entries) {
    if (legacyIssues || branches[key] === prefix + '/{id}-{slug}')
      branches[key] = prefix + '/{slug}'
  }
  if (legacyIssues) c.git.requireIssue = false
  c.git.branches.technical = 'issue{id}'
  c.git.environments = resolveTargets(c.git.environments, c.git.remote)
  c.git.protectedBranches = protectedRefs(c)
  local(c.project.app)
  return c
}
export function protectedRefs(c: Config) {
  const { base, environments, protectedBranches } = c.git
  return Array.from(
    new Set([
      base,
      ...protectedBranches,
      environments.production,
      ...(environments.test ? [environments.test] : []),
      ...(environments.preproduction ? [environments.preproduction] : []),
    ]),
  )
}
export function invocation(c: Config) {
  const root = JSON.parse(read('package.json') || '{}')
  if (
    !personal &&
    (root.devDependencies?.['@holla-world/harness'] ||
      root.dependencies?.['@holla-world/harness'] ||
      existsSync('node_modules/.bin/holla'))
  )
    return cliPrefix[c.project.manager]
  return '~/.holla-harness/bin/holla' + (personal ? ' --local' : '')
}
export const cliPrefix = {
  npm: 'npm exec -- holla',
  pnpm: 'pnpm exec holla',
  yarn: 'yarn holla',
}
