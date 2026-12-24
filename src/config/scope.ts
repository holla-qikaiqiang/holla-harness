import { createHash } from 'node:crypto'
import { existsSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, basename } from 'node:path'

export const home = join(homedir(), '.holla-harness')
const cwd = realpathSync(process.cwd())
const key = createHash('sha256').update(cwd).digest('hex').slice(0, 20)
export const privateRoot = join(
  home,
  'projects',
  basename(cwd).replace(/[^a-z0-9_.-]/gi, '_') + '-' + key,
)

// Resolve once per CLI invocation, including across a task's branch switch.
export let personal = false
export function selectScope(
  command: string,
  options: { local?: boolean; shared?: boolean },
) {
  if (options.local && options.shared)
    throw Error('--local 和 --shared 不能同时使用')
  // Only an explicit init --shared may scaffold files in the repository.
  // Other commands reuse a checked-in team config before the personal one.
  personal =
    !!options.local ||
    (!options.shared &&
      (command === 'init' || !existsSync('.harness/config.yaml')))
}
export function scope() {
  return {
    scope: personal ? 'local' : 'shared',
    root: personal ? privateRoot : join(cwd, '.harness'),
  }
}
