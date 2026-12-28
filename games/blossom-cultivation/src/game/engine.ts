import { AXIAL_DIRS, CELLS, cellAtAxial, createEmptyBoard, isBoardFull } from './board'
import { randomColor } from './colors'
import type {
  Board,
  Flower,
  GameSnapshot,
  HarvestStep,
  ResolveResult,
} from './types'

export const QUEUE_SIZE = 4
export const PLACE_SCORE = 10
export const HARVEST_SCORE = 5

export function createFlower(rng: () => number = Math.random): Flower {
  return {
    petal: randomColor(rng),
    bud: randomColor(rng),
  }
}

export function createQueue(
  size = QUEUE_SIZE,
  rng: () => number = Math.random,
): Flower[] {
  return Array.from({ length: size }, () => createFlower(rng))
}

export function createGame(rng: () => number = Math.random): GameSnapshot {
  return {
    board: createEmptyBoard(),
    queue: createQueue(QUEUE_SIZE, rng),
    actions: 0,
    score: 0,
    harvestedTotal: 0,
  }
}

function petalAt(board: Board, q: number, r: number) {
  const cell = cellAtAxial(q, r)
  if (!cell) return null
  return board[cell.id]?.petal ?? null
}

export function findMatchIds(board: Board): string[] {
  const matched = new Set<string>()

  for (const cell of CELLS) {
    const flower = board[cell.id]
    if (!flower) continue

    for (const [dq, dr] of AXIAL_DIRS) {
      const line = [cell.id]
      let q = cell.q + dq
      let r = cell.r + dr
      while (petalAt(board, q, r) === flower.petal) {
        const next = cellAtAxial(q, r)
        if (!next) break
        line.push(next.id)
        q += dq
        r += dr
      }

      q = cell.q - dq
      r = cell.r - dr
      while (petalAt(board, q, r) === flower.petal) {
        const next = cellAtAxial(q, r)
        if (!next) break
        line.push(next.id)
        q -= dq
        r -= dr
      }

      if (line.length >= 3) {
        for (const id of line) matched.add(id)
      }
    }
  }

  return [...matched]
}

export function resolveBoard(board: Board): ResolveResult {
  let current: Board = { ...board }
  const steps: HarvestStep[] = []
  let harvestedCount = 0

  while (true) {
    const harvestedIds = findMatchIds(current)
    if (harvestedIds.length === 0) break

    const grown: HarvestStep['grown'] = []
    const nextBoard: Board = { ...current }

    for (const id of harvestedIds) {
      const flower = nextBoard[id]
      if (!flower) continue
      harvestedCount += 1
      if (flower.bud !== flower.petal) {
        const grownFlower = { petal: flower.bud, bud: flower.bud }
        nextBoard[id] = grownFlower
        grown.push({ id, flower: grownFlower })
      } else {
        nextBoard[id] = null
      }
    }

    steps.push({ harvestedIds, grown })
    current = nextBoard
  }

  return { board: current, steps, harvestedCount }
}

export function placeFlower(
  game: GameSnapshot,
  cellId: string,
  rng: () => number = Math.random,
): { game: GameSnapshot; steps: HarvestStep[]; placed: Flower } | null {
  if (game.board[cellId]) return null
  const placed = game.queue[0]
  if (!placed) return null

  const board: Board = { ...game.board, [cellId]: placed }
  const resolved = resolveBoard(board)
  const queue = [...game.queue.slice(1), createFlower(rng)]
  const harvestedTotal = game.harvestedTotal + resolved.harvestedCount

  return {
    placed,
    steps: resolved.steps,
    game: {
      board: resolved.board,
      queue,
      actions: game.actions + 1,
      score: game.score + PLACE_SCORE + resolved.harvestedCount * HARVEST_SCORE,
      harvestedTotal,
    },
  }
}

export function settleScore(actions: number, harvestedCount: number): number {
  return actions * PLACE_SCORE + harvestedCount * HARVEST_SCORE
}

export { isBoardFull }
