import { expect, test } from 'vitest'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { project } from '../fixtures/project.js'

function isolated() {
  const HOME = mkdtempSync(join(tmpdir(), 'holla-connect-'))
  const { run, git } = project()
  const path = (name: string) => join(HOME, name)
  const connect = (args: string, code = 0) =>
    run('connect ' + args, code, { HOME })
  return { connect, git, path }
}

test('local hints are scoped to the client and contain no settings or user data', () => {
  const { connect, git, path } = isolated()
  mkdirSync(path('.codex'))
  mkdirSync(path('.cursor'))
  mkdirSync(path('.grok'))
  writeFileSync(
    path('.codex/config.toml'),
    '[mcp_servers.mcp-atlassian]\nargs=["private-url"]\n',
  )
  writeFileSync(
    path('.cursor/mcp.json'),
    JSON.stringify({
      mcpServers: {
        'private-google-workspace': { env: { TOKEN: 'private-secret' } },
        figma: {},
        unrelated: { args: ['zeplin'] },
      },
    }),
  )
  writeFileSync(path('.grok/config.toml'), '[mcp_servers."figma"]\n')
  writeFileSync(
    path('.claude.json'),
    JSON.stringify({ mcpServers: { gdrive: {} } }),
  )
  const result = connect('google confluence figma zeplin google --agent codex')
  expect(result.sessionAccess).toBe('unverified')
  expect(result.plans).toMatchObject([
    { source: 'google', action: 'reuse_setup', hints: ['claude', 'cursor'] },
    { source: 'confluence', action: 'reload', hints: ['codex'] },
    { source: 'figma', action: 'reuse_setup', hints: ['cursor', 'grok'] },
    { source: 'zeplin', action: 'connect', hints: [] },
  ])
  expect(JSON.stringify(result)).not.toContain('private-')
  expect(connect('google --agent cursor').plans[0].action).toBe('reload')
  expect(
    connect('confluence --agent codex --prepare').plans[0].template,
  ).toBeUndefined()
  expect(existsSync(path('.codex/mcp'))).toBe(false)
  expect(git('status', '--porcelain')).toBe('')
  expect(git('branch', '--show-current')).toBe('stable')
}, 15000)

test('new developers are directed to built-in sign-in or the team admin, without installing anything', () => {
  const { connect, path } = isolated()
  const result = connect('google figma zeplin confluence --agent claude')
  expect(result.plans[0].next).toMatch(/内置.*管理员/)
  expect(result.plans[1].next).toContain('OAuth')
  expect(result.plans[2].next).toContain('本人')
  expect(existsSync(path('.holla-harness'))).toBe(false)
  expect(existsSync(path('.claude.json'))).toBe(false)
  expect(connect('private-url --agent cursor', 1).error).not.toContain(
    'private-url',
  )
  expect(connect('google --agent codex --prepare', 1).error).toContain(
    'Confluence',
  )
  writeFileSync(path('.claude.json'), '{ "secret": "private-invalid" ')
  const invalid = connect('confluence --agent claude --prepare')
  expect(invalid.plans[0].action).toBe('check_client')
  expect(JSON.stringify(invalid)).not.toContain('private-invalid')
  expect(existsSync(path('.holla-harness'))).toBe(false)
}, 15000)

test('private template is explicit, blank, owner-only and never overwrites a prior file', () => {
  const { connect, path, git } = isolated()
  const args = 'confluence --agent codex'
  const file = path('.codex/mcp/confluence.env')
  connect(args)
  expect(existsSync(file)).toBe(false)
  const first = connect(args + ' --prepare')
  expect(first.plans[0].template.created).toBe(true)
  expect(statSync(path('.codex/mcp')).mode & 0o777).toBe(0o700)
  expect(statSync(file).mode & 0o777).toBe(0o600)
  expect(readFileSync(file, 'utf8')).toBe(
    'CONFLUENCE_USERNAME=\nCONFLUENCE_API_TOKEN=\n',
  )
  writeFileSync(file, 'private-value')
  const next = connect(args + ' --prepare')
  expect(next.plans[0].template.created).toBe(false)
  expect(JSON.stringify(next)).not.toContain('private-value')
  expect(readFileSync(file, 'utf8')).toBe('private-value')
  expect(git('status', '--porcelain')).toBe('')
}, 15000)

test('template creation refuses symlink redirection', () => {
  const { connect, path } = isolated()
  mkdirSync(path('outside'))
  mkdirSync(path('.codex'))
  symlinkSync(path('outside'), path('.codex/mcp'))
  expect(connect('confluence --agent codex --prepare', 1).error).toContain(
    '权限',
  )
  expect(existsSync(path('outside/confluence.env'))).toBe(false)
})

test('bootstrap and task instructions do not require a particular MCP for an existing reader', () => {
  const { run, get } = project()
  run('init --shared')
  for (const guide of [
    readFileSync('bootstrap/holla-harness/SKILL.md', 'utf8'),
    get('AGENTS.md'),
    run('skill show documents'),
  ]) {
    expect(guide).toContain('原生连接器、插件')
    expect(guide).toContain('unverified')
    expect(guide).toContain('connections')
  }
  expect(run('skill show connections')).toContain('重读一个原目标一次')
}, 15000)
