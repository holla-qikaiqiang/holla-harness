import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync, spawnSync } from 'node:child_process'
import { expect } from 'vitest'

export function project(base = 'stable') {
  const cli = resolve('dist/cli/index.js')
  const cwd = mkdtempSync(join(tmpdir(), 'holla-test-'))
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
  }
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim()
  function run(
    args: string,
    code = 0,
    overrides: NodeJS.ProcessEnv = {},
    input?: string,
  ) {
    const r = spawnSync(process.execPath, [cli, ...args.split(' '), '--json'], {
      cwd,
      input,
      env: { ...env, ...overrides },
      encoding: 'utf8',
    })
    expect(r.status, r.stdout + r.stderr).toBe(code)
    return JSON.parse(r.stdout)
  }
  function put(name: string, content: string) {
    mkdirSync(dirname(join(cwd, name)), { recursive: true })
    writeFileSync(join(cwd, name), content)
  }
  const get = (name: string) => readFileSync(join(cwd, name), 'utf8')
  function commit() {
    git('add', '.')
    git('commit', '-qm', 'test')
  }
  git('init', '-q', '-b', base)
  put(
    'package.json',
    JSON.stringify({ name: 'test-app', dependencies: { vue: '^3.5.0' } }),
  )
  commit()
  return { cwd, git, run, put, get, commit }
}
