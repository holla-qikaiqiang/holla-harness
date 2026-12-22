import { optionalGit } from './command.js'

export type Targets = {
  test: string | null
  preproduction?: string | null
  production: string
}

export function hasBranch(name: string, remote: string) {
  return !!optionalGit(
    'for-each-ref',
    '--format=%(refname)',
    'refs/heads/' + name,
    'refs/remotes/' + remote + '/' + name,
  )
    .split('\n')
    .some(
      (ref) =>
        ref === 'refs/heads/' + name ||
        ref === 'refs/remotes/' + remote + '/' + name,
    )
}

export function inferTargets(
  base: string,
  names: Set<string>,
  refs: string[],
): Targets {
  if (base === 'stable')
    return {
      test: 'dev',
      preproduction: refs.includes('preonline') ? 'preonline' : null,
      production: base,
    }
  if (base === 'main' && names.has('beta'))
    return { test: null, preproduction: 'beta', production: base }
  const test =
    ['dev', 'develop', 'staging'].find((x) => names.has(x) && x !== base) ??
    null
  return { test, preproduction: null, production: base }
}

// v1.2.0 used the test field for beta. Preserve custom mappings and files.
export function resolveTargets(targets: Targets, remote: string): Targets {
  const { production } = targets
  if (targets.preproduction !== undefined) return targets
  if (production === 'main' && targets.test === 'beta')
    return { production, test: null, preproduction: 'beta' }
  if (production === 'stable')
    return {
      production,
      test: targets.test ?? 'dev',
      preproduction: hasBranch('preonline', remote) ? 'preonline' : null,
    }
  return { ...targets, preproduction: null }
}

export function describeTargets(t: Targets) {
  return [
    t.test && '测试 ' + t.test,
    t.preproduction && '预发 ' + t.preproduction,
    '线上 ' + t.production,
  ]
    .filter(Boolean)
    .join('，')
}
