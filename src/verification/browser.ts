import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium, type Page } from 'playwright'
import { chrome } from '../context/index.js'
import { local, save, type Config } from '../config/index.js'
import type { Check } from './index.js'

async function ready(url: string) {
  try {
    return (
      await fetch(url, { signal: AbortSignal.timeout(700), redirect: 'manual' })
    ).ok
  } catch {
    return false
  }
}
async function serve(c: Config, existing: boolean) {
  const { url, devScript } = c.verify
  if (existing) {
    if (!(await ready(url))) throw Error('本地服务不可用 ' + url)
    return () => {}
  }
  if (await ready(url)) throw Error('端口已使用，确认本地服务后使用 --existing')
  if (!devScript) throw Error('缺少 devScript，手动启动后使用 --existing')
  const proc = spawn(c.project.manager, ['run', devScript], {
    cwd: local(c.project.app),
    stdio: 'ignore',
    detached: true,
  })
  let failed = false
  proc.on('error', () => (failed = true))
  const stop = () => {
    if (proc.pid)
      try {
        process.kill(-proc.pid, 'SIGTERM')
      } catch {}
  }
  for (let n = 0; n < 120; n++) {
    if (failed || proc.exitCode !== null || proc.signalCode) break
    if (await ready(url)) return stop
    await wait(250)
  }
  stop()
  throw Error('启动失败，请检查 ' + devScript + ' 和 ' + url)
}
type CaseFn = (p: {
  page: Page
  url: string
  mode: 'mock' | 'real'
}) => Promise<void>
export async function browser(
  c: Config,
  taskDir: string,
  out: string,
  checks: Check[],
  mode: 'mock' | 'real',
  existing: boolean,
) {
  const file = local(taskDir + '/cases.mjs')
  if (!c.features.playwright || !existsSync(file) || !checks.length) return
  const cases: Record<string, CaseFn> = (await import(pathToFileURL(file).href))
    .default
  if (!checks.some((item) => Object.hasOwn(cases, item.id))) return
  const stop = await serve(c, existing)
  try {
    const b = await chromium.launch({ executablePath: chrome() })
    try {
      for (const check of checks) {
        const run = cases[check.id]
        if (typeof run !== 'function' || !Object.hasOwn(cases, check.id))
          continue
        const page = await b.newPage({
          viewport: c.verify.viewport,
          serviceWorkers: 'block',
        })
        page.setDefaultTimeout(6000)
        if (mode === 'mock')
          await page
            .context()
            .route('**/*', (r) =>
              new URL(r.request().url()).origin === new URL(c.verify.url).origin
                ? r.continue()
                : r.abort(),
            )
        try {
          let timer: NodeJS.Timeout | undefined
          try {
            await Promise.race([
              run({ page, url: c.verify.url, mode }),
              new Promise((_, reject) => {
                timer = setTimeout(() => reject(Error('case timeout')), 30000)
              }),
            ])
          } finally {
            clearTimeout(timer)
          }
          check.status = 'pass'
          check.detail = '浏览器用例执行通过'
        } catch (e) {
          check.status = 'fail'
          check.detail =
            '用例失败 · ' +
            (e instanceof Error ? e.name : 'Error') +
            '，检查 cases.mjs 中的 ' +
            check.id
          console.error(
            check.id,
            e instanceof Error ? e.message.slice(0, 220) : '失败',
          )
        }
        try {
          const image = check.id + '.png'
          save(
            out + '/' + image,
            await page.screenshot({ animations: 'disabled', timeout: 4000 }),
          )
          check.image = image
        } catch {
          check.detail += '，截图不可用'
        }
        await page.close()
      }
    } finally {
      await b.close()
    }
  } finally {
    stop()
  }
}
