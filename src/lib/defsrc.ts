import type { ProjectConfig } from './types'

const BACKSLASH_ARTIFACT = '\\n'

/**
 * Kanata spells the backslash key with a single `\`. Some editors and
 * serializers turn a trailing `\` into the literal token `\n`, which `kanata
 * --check` rejects as an unknown key.
 */
export function normalizeDefsrcKey(token: string): string {
  return token === BACKSLASH_ARTIFACT ? '\\' : token
}

/**
 * Saved boards bypass import parsing, so heal the same artifact when a config
 * is restored from localStorage, not just when a .kbd file is imported.
 */
export function repairDefsrcKeys(config: ProjectConfig): ProjectConfig {
  const layout = config.customLayout
  if (!layout) return config

  const keys = layout.keys.map((key) => {
    const defsrc = normalizeDefsrcKey(key.defsrc)
    const label = key.label === BACKSLASH_ARTIFACT ? '\\' : key.label
    return defsrc === key.defsrc && label === key.label
      ? key
      : { ...key, defsrc, label }
  })

  return keys.every((key, i) => key === layout.keys[i])
    ? config
    : { ...config, customLayout: { ...layout, keys } }
}
