import { lstatSync, readFileSync } from 'node:fs'
import { relative } from 'node:path'
import { config, local, save } from '../config/index.js'
import { git } from '../git/command.js'
import { current, snapshot } from '../task/index.js'

export type Finding = {
  file: string
  line?: number
  level: 'BLOCKER' | 'WARNING' | 'INFO'
  category: string
}
const checks: [string, RegExp][] = [
  ['调试日志或断点', /\bdebugger\b|\bconsole\.(?:log|debug|trace)\s*\(/],
  [
    '日志可能包含隐私数据',
    /(?:console|logger)\.\w+\s*\(.*(?:user|token|phone|cookie|password|response|email)/i,
  ],
  [
    '联调参数或临时开关',
    /\b(?:debug|mock|test|temp|fake|devOnly)\w*\s*[:=]|(?:timeout|duration|threshold|interval)\w*\s*[:=]\s*\d|联调|临时|上线前/i,
  ],
  [
    '固定返回值或测试数据',
    /\breturn\s+(?:true|false|null|\d+|['"][^'"]*['"])\s*;?\s*$|\b(?:userId|uid|volume|mockData)\s*[:=]\s*['"\d]/i,
  ],
  [
    '注释代码或待办',
    /^\s*\/\/\s*(?:const|let|return|await|if|function)\b|TODO|FIXME/,
  ],
  [
    '本机或测试地址',
    /https?:\/\/(?:localhost|127\.0\.0\.1|(?:test|staging|dev)[.-])/i,
  ],
]
// Only match probable display strings. Code review decides whether they need translation.
const displayText =
  /<[\w.-]+(?:\s[^<>]*)?>[^<>{}]{0,100}\p{L}[^<>{}]{0,500}<|\{\s*['"`][^'"`]{0,100}\p{L}[^'"`]{0,500}['"`]\s*\}/u
const displayProp =
  /(?<![\w:-])(?:placeholder|aria-label|aria-description|alt|title|label|message|text|description|confirmButtonText|cancelButtonText|errorMessage|textContent|innerText)\s*[:=]\s*\{?\s*['"`][^'"`]{0,80}\p{L}/iu
const displayCall =
  /\b(?:show(?:Success|Fail|Loading)?Toast|toast|alert|confirm|prompt|showDialog|showConfirmDialog|message|notify|notification|modal|dialog|ElMessage|ElMessageBox|showSuccess|showError)(?:\.(?:success|error|warning|info|warn|fail|confirm|alert|open))?\s*\(\s*['"`][^'"`]*\p{L}/iu
export function visibleCopy(code: string) {
  if (/^\s*(?:\/\/|\/\*|\*|<!--|console\.|logger\.|enum\b|import\b)/.test(code))
    return false
  return (
    displayText.test(code) || displayProp.test(code) || displayCall.test(code)
  )
}
function isDisplaySource(file: string) {
  if (/\.(?:vue|svelte|[cm]?[jt]sx|html)$/i.test(file)) return true
  if (!/\.(?:[cm]?[jt]s|json)$/i.test(file)) return false
  if (
    /(?:^|\/)(?:package\.json|_?locales?\/|_localize\/|translations\/|languages?\/|lang\/|i18n\/)/i.test(
      file,
    )
  )
    return false
  // A messages route can contain application code as well as translation dictionaries.
  return !/(?:^|\/)messages(?:\.[cm]?[jt]s|\.json|\/(?:.*\.json|[a-z]{2,3}(?:[-_][a-z0-9]{2,8})*\.[cm]?[jt]s))$/i.test(
    file,
  )
}

function addedLines(
  path: string,
  revision: string,
  untracked: boolean,
): [number, string][] {
  if (untracked)
    return readFileSync(local(path), 'utf8')
      .split('\n')
      .map((s, i) => [i + 1, s])
  const patch = git(
    '--literal-pathspecs',
    'diff',
    '--no-color',
    '--no-textconv',
    '--no-ext-diff',
    '-U0',
    revision,
    '--',
    path,
  )
  const lines: [number, string][] = []
  let next = 0
  for (const line of patch.split('\n')) {
    const header = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(line)
    if (header) next = Number(header[1])
    else if (next && line.startsWith('+')) lines.push([next++, line.slice(1)])
    else if (next && line.startsWith(' ')) next++
  }
  return lines
}
export function releaseCheck() {
  const t = current(),
    c = config()
  const tracked = git(
    'diff',
    '--no-renames',
    '--name-only',
    '-z',
    t.revision,
    '--',
  ).split('\0')
  const untracked = new Set(
    git('ls-files', '--others', '--exclude-standard', '-z').split('\0'),
  )
  const findings: Finding[] = []
  for (const file of new Set([...tracked, ...untracked])) {
    if (!file || file.startsWith('.harness/')) continue
    if (c.conventions?.protectedFiles?.includes(file))
      findings.push({
        file,
        level: 'BLOCKER',
        category: '违反项目明确禁止修改的文件约束',
      })
    if (relative(c.project.app, file).startsWith('../'))
      findings.push({
        file,
        level: 'INFO',
        category: '请核对目标应用之外的变更范围',
      })
    if (
      !/\.(?:vue|svelte|[cm]?[jt]sx?|html|json|less|s?css|ya?ml)$/.test(file) ||
      /(?:^|\/)(?:tests?|fixtures|__tests__|node_modules|dist)\//.test(file) ||
      /\.(spec|test)\.[^.]+$|(?:^|[-.])lock\./.test(file)
    )
      continue
    try {
      const info = lstatSync(local(file), { throwIfNoEntry: false })
      if (!info) continue
      if (!info.isFile() || info.size > 1024 * 1024) throw Error()
      const generated =
        /(?:^|\/)(?:__mocks__|mocks?|generated)\/|(?:\.generated|\.mock)\./i.test(
          file,
        ) ||
        /@generated|do not edit|自动生成/i.test(
          readFileSync(local(file), 'utf8').slice(0, 2048),
        )
      if (generated)
        findings.push({
          file,
          level: 'WARNING',
          category: '请核对生成文件维护方式或 Mock 是否进入构建',
        })
      const scanCopy = !generated && isDisplaySource(file)
      for (const [line, code] of addedLines(
        file,
        t.revision,
        untracked.has(file),
      )) {
        for (const [category, pattern] of checks)
          if (pattern.test(code))
            findings.push({ file, line, category, level: 'WARNING' })
        if (
          scanCopy &&
          /navigator\.userAgent|addEventListener\(\s*['"]resize['"]/.test(code)
        )
          findings.push({
            file,
            line,
            category: '核对设备判断、断点切换和监听清理',
            level: 'INFO',
          })
        if (scanCopy && visibleCopy(code))
          findings.push({
            file,
            line,
            category: '请核对用户文案是否已接入国际化',
            level: 'WARNING',
          })
        if (/new\s+(?:ImageData|Worker)|createElement\(['"]canvas/.test(code))
          findings.push({
            file,
            line,
            category: '核对高频资源创建与释放',
            level: 'INFO',
          })
      }
    } catch {
      findings.push({
        file,
        level: 'WARNING',
        category: '未扫描此文件，请人工核对',
      })
    }
  }
  const result = {
    at: new Date().toISOString(),
    snapshot: snapshot(),
    findings,
    blocked: findings.some((f) => f.level === 'BLOCKER'),
  }
  save(
    '.harness/local/' + t.id + '/release-check.json',
    JSON.stringify(result, null, 2),
  )
  return result
}
