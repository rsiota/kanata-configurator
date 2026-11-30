import {
  coversGroup,
  referencedChordGroups,
  type ChordRefs,
} from './chords'
import { repairDefsrcKeys } from './defsrc'
import type { ChordDefinition, ProjectConfig, SavedBoard } from './types'

const STORAGE_KEY = 'layr.boards.v1'
const ACTIVE_KEY = 'layr.active.v1'

function chordsCover(
  chords: ChordDefinition[] | undefined,
  refs: ChordRefs,
): boolean {
  return [...refs].every(([name, keys]) =>
    chords?.some((chord) => chord.name === name && coversGroup(chord, keys)),
  )
}

/**
 * Configs saved before chord support kept (chord ...) actions but dropped the
 * matching (defchords ...) groups. Borrow definitions from a saved board that
 * still has them so the generated config validates.
 */
export function repairChordGroups(
  config: ProjectConfig,
  boards: SavedBoard[],
): ProjectConfig {
  const refs = referencedChordGroups(config)
  if (!refs.size || chordsCover(config.chords, refs)) return config

  const candidates = boards
    .map((board) => board.config)
    .filter((candidate) => chordsCover(candidate.chords, refs))
  if (!candidates.length) return config

  const source =
    candidates.find((candidate) => candidate.layoutId === config.layoutId) ??
    candidates[0]
  let chords = [...(config.chords ?? [])]
  let changed = false
  for (const [name, keys] of refs) {
    if (chords.some((chord) => chord.name === name && coversGroup(chord, keys))) {
      continue
    }
    const replacement = source.chords?.find(
      (chord) => chord.name === name && coversGroup(chord, keys),
    )
    if (!replacement) continue
    chords = chords.filter((chord) => chord.name !== name)
    chords.push(replacement)
    changed = true
  }
  return changed ? { ...config, chords } : config
}

function isSavedBoard(value: unknown): value is SavedBoard {
  if (!value || typeof value !== 'object') return false
  const board = value as Partial<SavedBoard>
  const config = board.config
  return (
    typeof board.id === 'string' &&
    typeof board.name === 'string' &&
    !!config &&
    typeof config.layoutId === 'string' &&
    Array.isArray(config.layers) &&
    !!config.customLayout &&
    config.customLayout.id === config.layoutId &&
    Array.isArray(config.customLayout.keys)
  )
}

export function loadBoards(): SavedBoard[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const valid = parsed.filter(isSavedBoard)
    return valid.map((board) => ({
      ...board,
      config: repairDefsrcKeys(repairChordGroups(board.config, valid)),
    }))
  } catch {
    return []
  }
}

export function saveBoards(boards: SavedBoard[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(boards))
  } catch {
    // Storage may be unavailable (private mode, quota); keep the session usable.
  }
}

export interface ActiveState {
  config: ProjectConfig
  boardId: string | null
}

export function loadActive(boards: SavedBoard[]): ActiveState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const active = parsed as Partial<ActiveState>
    if (!active.config || !Array.isArray(active.config.layers)) return null
    return {
      config: repairDefsrcKeys(repairChordGroups(active.config, boards)),
      boardId: typeof active.boardId === 'string' ? active.boardId : null,
    }
  } catch {
    return null
  }
}

export function saveActive(state: ActiveState): void {
  try {
    localStorage.setItem(ACTIVE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage failures; the in-memory session still works.
  }
}
