import type { ChordDefinition, KeyAction, ProjectConfig } from './types'

/** Group name → single keys used by `(chord <group> <key>)` actions. */
export type ChordRefs = Map<string, Set<string>>

const CHORD_REF = /\(chord\s+([^\s()]+)\s+([^\s()]+)/g

export function collectChordRefs(
  action: KeyAction | undefined,
  into: ChordRefs,
): void {
  if (!action) return
  switch (action.type) {
    case 'raw':
      for (const match of action.expr.matchAll(CHORD_REF)) {
        const keys = into.get(match[1]) ?? new Set<string>()
        keys.add(match[2])
        into.set(match[1], keys)
      }
      break
    case 'tap-hold':
      collectChordRefs(action.tap, into)
      collectChordRefs(action.hold, into)
      break
    case 'multi':
      action.actions.forEach((part) => collectChordRefs(part, into))
      break
    default:
      break
  }
}

export function referencedChordGroups(config: ProjectConfig): ChordRefs {
  const refs: ChordRefs = new Map()
  for (const layer of config.layers) {
    Object.values(layer.bindings).forEach((action) =>
      collectChordRefs(action, refs),
    )
  }
  for (const chord of config.chords ?? []) {
    chord.entries.forEach((entry) => collectChordRefs(entry.action, refs))
  }
  return refs
}

export function coversGroup(
  chord: ChordDefinition,
  keys: Set<string>,
): boolean {
  return [...keys].every((key) =>
    chord.entries.some((entry) => entry.keys.includes(key)),
  )
}

/**
 * Kanata rejects chord entries whose keys are never bound by a `(chord …)`
 * action, so drop entries (and whole groups) that are no longer referenced.
 */
export function pruneChords(
  chords: ChordDefinition[] | undefined,
  refs: ChordRefs,
): ChordDefinition[] {
  if (!chords?.length) return []
  return chords.flatMap((chord) => {
    const keys = refs.get(chord.name)
    if (!keys?.size) return []
    const entries = chord.entries.filter((entry) =>
      entry.keys.every((key) => keys.has(key)),
    )
    return entries.length ? [{ ...chord, entries }] : []
  })
}
