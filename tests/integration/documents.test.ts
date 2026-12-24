import { test, expect, vi } from 'vitest'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { project } from '../fixtures/project.js'

// The Agent owns the MCP connection. Only the outcome category crosses into doctor.
test.each([
  ['google', 'missing', 'connect'],
  ['google', 'metadata', 'require_content'],
  ['google', 'partial', 'continue_reading'],
  ['google', '401', 'reauthorize'],
  ['confluence', '401', 'check_account'],
  ['confluence', '403', 'request_access'],
  ['confluence', '404', 'check_target'],
  ['confluence', 'network', 'check_network'],
  ['figma', 'unavailable', 'reload'],
])('MCP diagnosis for %s %s is read-only', (source, result, action) => {
  const { run, git } = project()
  const original = git('branch', '--show-current')
  expect(run('skill show documents')).toEqual(
    readFileSync('skills/documents/SKILL.md', 'utf8'),
  )
  expect(run(`doctor --mcp ${source} --result ${result}`)).toMatchObject({
    source,
    result,
    action,
    sessionAccess: 'unverified',
  })
  expect(git('branch', '--show-current')).toBe(original)
  expect(git('status', '--porcelain')).toBe('')
})

test('unrecognized input cannot claim success or echo a document identifier', () => {
  const { run } = project()
  for (const args of [
    'google --result success',
    'private-id --result 401',
    'google --result private-id',
    'constructor --result toString',
  ]) {
    const { error } = run('doctor --mcp ' + args, 1)
    expect(error).toBeTruthy()
    expect(error).not.toContain('private-id')
  }
})

test('Google OAuth recovery uses only status and leaves the project untouched', async () => {
  const { run, git } = project()
  const target = { documentId: 'private-doc', tabId: 't.design' }
  const read = vi
    .fn()
    .mockRejectedValueOnce({ status: 401, detail: 'private-error' })
    .mockResolvedValueOnce({ ...target, body: 'private-content' })
  const advice = await read(target).catch(({ status }: { status: number }) =>
    run('doctor --mcp google --result ' + status),
  )
  expect(advice.action).toBe('reauthorize')
  expect(JSON.stringify(advice)).not.toContain('private-')
  expect((await read(target)).body).toBe('private-content')
  expect(
    run('doctor --user', 1, {
      HOME: mkdtempSync(join(tmpdir(), 'holla-google-')),
    }).documents.sessionAccess,
  ).toBe('unverified')
  expect(git('status', '--porcelain')).toBe('')
})

test('two Agent sessions share a project without sharing MCP state', async () => {
  const { run, git, get, commit } = project()
  run('init')
  commit()
  const config = get('.harness/config.yaml')
  const session = (name: string) => {
    const HOME = mkdtempSync(join(tmpdir(), 'holla-docs-'))
    const folder = join(HOME, '.codex/mcp')
    mkdirSync(folder, { recursive: true })
    const file = join(folder, 'confluence.env')
    writeFileSync(file, name, { mode: 0o600 })
    const cli = (args: string) => run(args, 0, { HOME })
    return { cli, file }
  }
  const first = session('private-a')
  const second = session('private-b')
  const page = { title: 'Mock', body: 'private-body', version: 2 }
  const mcp = vi
    .fn()
    .mockResolvedValueOnce(page)
    .mockRejectedValueOnce({ status: 403, detail: 'private-detail' })
    .mockResolvedValueOnce(page)
  const read = async (client: ReturnType<typeof session>) => {
    const check = client.cli('doctor')
    expect(check.documents).toEqual({
      guideInstalled: true,
      sessionAccess: 'unverified',
    })
    expect(JSON.stringify(check)).not.toContain('private-')
    return mcp(client.file, 'page-1').catch(({ status }: { status: number }) =>
      client.cli('doctor --mcp confluence --result ' + status),
    )
  }
  expect(await read(first)).toEqual(page)
  const denied = await read(second)
  expect(denied.action).toBe('request_access')
  expect(JSON.stringify(denied)).not.toContain('private-')
  expect(await read(second)).toEqual(page)
  expect(mcp.mock.calls[2]).toEqual(mcp.mock.calls[1])
  expect(get('.harness/config.yaml')).toEqual(config)
  expect(git('status', '--porcelain')).toBe('')
  expect(readFileSync(first.file, 'utf8')).toBe('private-a')
  expect(readFileSync(second.file, 'utf8')).toBe('private-b')
})
