import { CELLS, createEmptyBoard } from './board'
import { QUEUE_SIZE } from './engine'
import { COLOR_IDS, type Board, type Flower, type GameSnapshot, type Records, type SavedGame } from './types'

const STORAGE_KEY = 'cultivate-snow-lotus-records'
const GAME_KEY = 'cultivate-snow-lotus-progress'

const EMPTY_RECORDS: Records = {
  bestActions: 0,
  bestScore: 0,
}

function isColorId(value: unknown): value is Flower['petal'] {
  return typeof value === 'string' && (COLOR_IDS as readonly string[]).includes(value)
}

function isFlower(value: unknown): value is Flower {
  if (!value || typeof value !== 'object') return false
  const flower = value as Partial<Flower>
  return isColorId(flower.petal) && isColorId(flower.bud)
}

function parseBoard(value: unknown): Board | null {
  if (!value || typeof value !== 'object') return null
  const source = value as Record<string, unknown>
  const board = createEmptyBoard()
  for (const cell of CELLS) {
    const flower = source[cell.id]
    if (flower == null) {
      board[cell.id] = null
      continue
    }
    if (!isFlower(flower)) return null
    board[cell.id] = flower
  }
  return board
}

function parseGame(value: unknown): GameSnapshot | null {
  if (!value || typeof value !== 'object') return null
  const source = value as Partial<GameSnapshot>
  const board = parseBoard(source.board)
  if (!board) return null
  if (!Array.isArray(source.queue) || source.queue.length !== QUEUE_SIZE || !source.queue.every(isFlower)) {
    return null
  }
  if (![source.actions, source.score, source.harvestedTotal].every((item) => Number.isFinite(item) && Number(item) >= 0)) {
    return null
  }
  return {
    board,
    queue: source.queue,
    actions: Number(source.actions),
    score: Number(source.score),
    harvestedTotal: Number(source.harvestedTotal),
  }
}

export function parseSavedGame(value: unknown): SavedGame | null {
  if (!value || typeof value !== 'object') return null
  const source = value as Partial<SavedGame>
  const game = parseGame(source.game)
  if (!game) return null
  const phase = source.phase === 'ended' ? 'ended' : 'playing'
  const endReason = source.endReason === 'full' ? 'full' : 'manual'
  return {
    game,
    phase,
    endReason,
    recordFlags: {
      actions: Boolean(source.recordFlags?.actions),
      score: Boolean(source.recordFlags?.score),
    },
  }
}

export function loadRecords(): Records {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...EMPTY_RECORDS }
    const parsed = JSON.parse(raw) as Partial<Records>
    return {
      bestActions: Number.isFinite(parsed.bestActions) ? Number(parsed.bestActions) : 0,
      bestScore: Number.isFinite(parsed.bestScore) ? Number(parsed.bestScore) : 0,
    }
  } catch {
    return { ...EMPTY_RECORDS }
  }
}

export function saveRecords(records: Records): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
}

export function updateRecords(
  current: Records,
  actions: number,
  score: number,
): { records: Records; brokeActions: boolean; brokeScore: boolean } {
  const brokeActions = actions > current.bestActions
  const brokeScore = score > current.bestScore
  const records = {
    bestActions: Math.max(current.bestActions, actions),
    bestScore: Math.max(current.bestScore, score),
  }
  if (brokeActions || brokeScore) saveRecords(records)
  return { records, brokeActions, brokeScore }
}

export function loadSavedGame(): SavedGame | null {
  try {
    const raw = localStorage.getItem(GAME_KEY)
    if (!raw) return null
    return parseSavedGame(JSON.parse(raw))
  } catch {
    return null
  }
}

export function saveGame(saved: SavedGame): void {
  localStorage.setItem(GAME_KEY, JSON.stringify(saved))
}
