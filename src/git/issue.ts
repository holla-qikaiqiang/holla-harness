import { spawnSync } from 'node:child_process'
import { config } from '../config/index.js'
import { branch, changed, git, rootCheck } from './command.js'

export function createIssue(title: string, body: string) {
  rootCheck()
  const { git: g } = config()
  if (!title.trim() || !body?.trim())
    throw Error('请提供技术任务标题和 --body 说明')
  if (!branch() || changed() || !g.autoCreate)
    throw Error('请先检查当前分支、未提交修改和自动建分支设置，再创建 Issue')
  const url = git('remote', 'get-url', g.remote)
  const match =
    /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?$/i.exec(
      url,
    )
  if (!match)
    throw Error('无法从配置的远端确定 GitHub 仓库，请自行创建 Issue 后传入编号')
  const repo = match[1]
  const result = spawnSync(
    'gh',
    [
      'issue',
      'create',
      '--repo',
      'github.com/' + repo,
      '--title',
      title,
      '--body',
      body,
    ],
    {
      encoding: 'utf8',
      timeout: 45000,
      env: { ...process.env, GH_PROMPT_DISABLED: '1' },
    },
  )
  const link = result.stdout?.trim() ?? ''
  const prefix = 'https://github.com/' + repo + '/issues/'
  const number = link.slice(prefix.length)
  if (
    result.status !== 0 ||
    !link.toLowerCase().startsWith(prefix.toLowerCase()) ||
    !/^[1-9]\d*$/.test(number)
  ) {
    throw Error(
      '未确认 GitHub Issue 编号，请检查 gh 登录及 ' +
        repo +
        ' 的 Issues，避免重复创建',
    )
  }
  return { number, link }
}
