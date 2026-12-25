import { conventions } from './conventions.js'
import { inferTargets } from '../git/environments.js'
import { existsSync, readdirSync, globSync, statSync } from 'node:fs'
import { basename, join, dirname } from 'node:path'
import { parse } from 'yaml'
import {
  defaultViewports,
  local,
  read,
  schema,
  type Config,
} from '../config/index.js'
import { optionalGit, branch } from '../git/command.js'

export function apps(): string[] {
  const root = JSON.parse(read('package.json') || '{}')
  const patterns: string[] =
    parse(read('pnpm-workspace.yaml'))?.packages ??
    root.workspaces?.packages ??
    root.workspaces ??
    []
  const includes = patterns.filter(
    (x) => !x.startsWith('!') && !x.includes('..') && !x.startsWith('/'),
  )
  const exclude = [
    '**/node_modules/**',
    '**/.git/**',
    ...patterns
      .filter((x) => x.startsWith('!'))
      .map((x) => x.slice(1) + '/package.json'),
  ]
  return includes.length
    ? globSync(
        includes.map((x) => join(x, 'package.json')),
        { exclude },
      )
        .map((x) => dirname(x))
        .sort()
    : []
}
function reusableLogicDirs(app: string) {
  const candidates = new Set<string>()
  for (const base of [app, '.']) {
    for (const source of ['', 'src', 'app']) {
      for (const kind of ['hooks', 'composables', 'utils']) {
        candidates.add(join(base, source, kind))
      }
    }
  }
  return [...candidates].filter((path) =>
    statSync(path, { throwIfNoEntry: false })?.isDirectory(),
  )
}

export function detect(
  app = '.',
  baseOverride?: string,
  settings?: Config['conventions'],
) {
  const root = JSON.parse(read('package.json') || '{}')
  const manifest = read(local(join(app, 'package.json')))
  if (!manifest) throw Error('应用缺少 package.json，请检查 --app')
  const p = JSON.parse(manifest)
  const deps = {
    ...root.dependencies,
    ...root.devDependencies,
    ...p.dependencies,
    ...p.devDependencies,
  }
  const manager =
    root.packageManager?.split('@')[0] ||
    (existsSync('pnpm-lock.yaml') || existsSync('pnpm-workspace.yaml')
      ? 'pnpm'
      : existsSync('yarn.lock')
        ? 'yarn'
        : 'npm')
  const has = (...list: string[]) => list.filter((n) => n in deps)
  const files = (...names: string[]) =>
    names.filter((f) => existsSync(join(app, f)) || existsSync(f))
  const stack =
    has('nuxt', 'vue', 'next', 'react', 'vite', 'typescript')
      .map((x) => x + ' ' + deps[x])
      .join(' / ') || 'JavaScript'
  const ui = has(
    'vant',
    '@vant/nuxt',
    'element-plus',
    'antd',
    'ant-design-vue',
    '@mui/material',
  )
  const state = has(
    'pinia',
    '@pinia/nuxt',
    'redux',
    '@reduxjs/toolkit',
    'zustand',
    'vuex',
  )
  const routes = [
    ...has('vue-router', 'react-router', 'react-router-dom'),
    ...has('nuxt', 'next').map((n) => n + ' 文件路由'),
  ]
  const components = files(
    'components',
    'src/components',
    'app/components',
    'packages/ui',
  )
  const api = files(
    ...['', 'src/', 'app/'].flatMap((d) =>
      [
        'api',
        'services',
        'utils/request',
        'utils/http',
        'composables/useRequest',
        'plugins/api',
        'lib/api',
      ].flatMap((n) => ['', '.ts', '.js'].map((ext) => d + n + ext)),
    ),
  )
  const lint = files(
    'tsconfig.json',
    'eslint.config.js',
    'eslint.config.mjs',
    'eslint.config.ts',
    '.eslintrc',
    '.eslintrc.js',
    '.eslintrc.json',
    '.eslintrc.cjs',
    '.prettierrc',
    '.prettierrc.json',
    'prettier.config.js',
    ...has('prettier', 'eslint'),
  )
  const ai = files(
    'AGENTS.md',
    'CLAUDE.md',
    '.agents/skills',
    '.claude/skills',
    '.codex/skills',
    'skills',
  )
  const workflows: Record<string, string[]> = {}
  if (existsSync('.github/workflows'))
    for (const f of readdirSync('.github/workflows').filter((x) =>
      /\.ya?ml$/.test(x),
    )) {
      try {
        const on = parse(read('.github/workflows/' + f))?.on
        workflows[f] = ['push', 'pull_request'].flatMap((k) =>
          (on?.[k]?.branches ?? []).map((b: string) => k + ' ' + b),
        )
      } catch {
        workflows[f] = ['需手动检查']
      }
    }
  const refs = optionalGit(
    'for-each-ref',
    '--format=%(refname:short)',
    'refs/heads',
    'refs/remotes/origin',
  )
    .split('\n')
    .map((r) => r.replace(/^origin\//, ''))
    .filter(Boolean)
  const defaultRemote = optionalGit(
    'symbolic-ref',
    '--short',
    'refs/remotes/origin/HEAD',
  ).replace(/^origin\//, '')
  const names = new Set([
    ...refs,
    ...Object.values(workflows)
      .flat()
      .map((x) => x.split(' ')[1]),
  ])
  const business = names.has('stable') && names.has('dev')
  const library = names.has('main') && names.has('beta')
  const candidates = ['stable', 'main', 'master'].filter((x) =>
    refs.includes(x),
  )
  // A fallback to the current branch is useful for interactive previews but
  // should never silently pin the first developer's working branch.
  let inferredBase = defaultRemote
  if (business && library) {
    if (!['main', 'stable'].includes(defaultRemote)) inferredBase = ''
  } else if (business) inferredBase = 'stable'
  else if (library) inferredBase = 'main'
  else if (!defaultRemote && candidates.length === 1)
    inferredBase = candidates[0]
  const base =
    baseOverride || inferredBase || candidates[0] || branch() || 'main'
  const environments = inferTargets(base, names, refs)
  const scripts = Object.keys(p.scripts ?? {})
  const config = schema.parse({
    version: 1,
    project: {
      name: p.name || basename(local(app)),
      app,
      manager,
      stack,
      monorepo: !!root.workspaces || existsSync('pnpm-workspace.yaml'),
    },
    features: { figma: true, zeplin: true, playwright: true, claude: true },
    git: {
      remote: 'origin',
      base,
      environments,
      protectedBranches: Object.values(environments).filter(Boolean),
      requireIssue: false,
      branches: {
        feature: 'feature/{slug}',
        technical: 'issue{id}',
        bugfix: 'fix/{slug}',
        hotfix: 'hotfix/{slug}',
        refactor: 'refactor/{slug}',
      },
      autoCreate: true,
      autoCommit: false,
      autoPush: false,
    },
    verify: {
      scripts: ['typecheck', 'type-check', 'lint', 'test', 'build'].filter(
        (s) =>
          scripts.includes(s) &&
          !/(--fix|--write|no test specified)/.test(p.scripts[s]),
      ),
      devScript: scripts.includes('dev') ? 'dev' : null,
      url:
        'http://127.0.0.1:' +
        (deps.nuxt || deps.next || !deps.vite ? 3000 : 5173),
      viewport: defaultViewports.mobile,
      viewports: defaultViewports,
    },
  })
  return {
    config,
    ui,
    state,
    routes,
    api,
    components,
    conventions: conventions(app, Object.keys(deps), scripts, settings),
    logicDirs: reusableLogicDirs(app),
    lint: [...lint, ...has('prettier', 'eslint')],
    workflows,
    ai,
    scripts,
    defaultRemote,
    baseResolved: !!(baseOverride || inferredBase) && refs.includes(base),
    refs: [...new Set(refs)].slice(0, 50),
  }
}
