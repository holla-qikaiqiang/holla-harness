import { spawnSync } from 'node:child_process'
function run(args: string[]) {
  return spawnSync('git', args, {
    encoding: 'utf8',
    timeout: 45000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    maxBuffer: 8388608,
  })
}
export function optionalGit(...args: string[]) {
  const r = run(args)
  return r.status === 0 ? r.stdout.trim() : ''
}
export function git(...args: string[]) {
  const r = run(args)
  if (r.status !== 0)
    throw Error(
      args[0] === 'fetch'
        ? 'git fetch 失败，请检查远端和网络，或显式指定 --local-base <分支>'
        : 'git ' +
            args[0] +
            ' 失败 ' +
            (r.stderr || r.error?.message || '')
              .trim()
              .replace(/https?:\/\/\S+/g, '[remote]'),
    )
  return args.includes('-z') ? r.stdout : r.stdout.trim()
}
export function rootCheck() {
  if (git('rev-parse', '--show-prefix')) throw Error('请在 Git 根目录执行')
}
export const branch = () => optionalGit('branch', '--show-current')
export const changed = () =>
  git('status', '--porcelain', '--untracked-files=normal')
