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
  ['zeplin', '401', 'check_account'],
  ['zeplin', '403', 'request_access'],
  ['zeplin', '404', 'check_target'],
  ['zeplin', 'asset_unavailable', 'check_asset'],
  ['zeplin', 'missing', 'connect'],
  ['zeplin', 'partial', 'continue_reading'],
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
  expect(advice.retries).toBe(0)
  const retry = run('doctor --mcp google --result auth_confirmed')
  expect(retry.action).toBe('retry_same_account')
  for (let i = 0; i < retry.retries; i++)
    expect((await read(target)).body).toBe('private-content')
  expect(read.mock.calls).toEqual([[target], [target]])
  expect(
    run('doctor --user', 1, {
      HOME: mkdtempSync(join(tmpdir(), 'holla-google-')),
    }).documents.sessionAccess,
  ).toBe('unverified')
  expect(git('status', '--porcelain')).toBe('')
})

test('two Agent sessions share a project without sharing MCP state', async () => {
  const { run, git, get, commit } = project()
  run('init --shared')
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

test('Workspace guide ships a usable Markdown request with tab, inline comments and private file output', () => {
  const { run, git, get } = project()
  const guide = run('skill show documents')
  const example = JSON.parse(guide.split('```json\n')[1].split('```')[0])
  expect(example).toEqual({
    user_google_email: expect.stringContaining('邮箱'),
    document_id: expect.stringContaining('?tab=<TAB_ID>'),
    include_comments: true,
    comment_mode: 'inline',
    include_resolved: false,
    suggestions_view_mode: 'DEFAULT_FOR_CURRENT_ACCESS',
    write_to_file: true,
  })
  for (const keyword of [
    'GetDynamicTools',
    'user-google-workspace',
    'schema',
    'search_drive_files',
    'inspect_doc_structure',
    'tab_id',
    'include_resolved=true',
    'ACTION REQUIRED: Google Authentication Needed',
    '部分读取',
  ])
    expect(guide).toContain(keyword)
  expect(git('status', '--porcelain')).toBe('')
  run('init --shared')
  expect(get('AGENTS.md')).toContain('get_doc_as_markdown')
  expect(get('AGENTS.md')).toContain('标题')
  expect(run('sync').changes).toEqual([])
})
test('Workspace OAuth recovery advises only one retry and then requires email confirmation', () => {
  const { run, git } = project()
  const diagnose = (event: string) =>
    run('doctor --mcp google --result ' + event)
  const pause = diagnose('auth_required')
  expect(pause).toMatchObject({ action: 'reauthorize', retries: 0 })
  expect(diagnose('401')).toEqual({ ...pause, result: '401' })
  expect(diagnose('auth_confirmed')).toMatchObject({
    action: 'retry_same_account',
    retries: 1,
  })
  const stop = diagnose('auth_retry_failed')
  expect(stop).toMatchObject({
    action: 'confirm_email',
    retries: 0,
    sessionAccess: 'unverified',
  })
  expect(stop.guidance).toContain('你刚才授权用的是哪个邮箱')
  expect(
    run('doctor --mcp confluence --result auth_confirmed', 1).error,
  ).toBeTruthy()
  expect(diagnose('403').action).toBe('request_access')
  expect(git('status', '--porcelain')).toBe('')
}, 15000)
