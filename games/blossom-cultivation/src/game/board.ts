import type { Board, Cell } from './types'

export const ROW_LENGTHS = [3, 5, 7, 7, 7, 5, 3] as const
export const MAX_COLS = 7
export const BOARD_WIDTH = MAX_COLS + 1
export const BOARD_HEIGHT = ROW_LENGTHS.length + 1

const AXIAL_DIRS = [
  [1, 0],
  [0, 1],
] as const

function rowStart(row: number): number {
  const length = ROW_LENGTHS[row] ?? 0
  return (MAX_COLS - length) / 2
}

function buildCells(): Cell[] {
  const cells: Cell[] = []
  for (let row = 0; row < ROW_LENGTHS.length; row += 1) {
    const length = ROW_LENGTHS[row] ?? 0
    const start = rowStart(row)
    for (let col = 0; col < length; col += 1) {
      const fullCol = start + col
      cells.push({
        id: `${row}-${col}`,
        row,
        col,
        fullCol,
        q: fullCol,
        r: row,
        x: fullCol + 1,
        y: row + 1,
      })
    }
  }
  return cells
}

export const CELLS: Cell[] = buildCells()

export const CELL_BY_ID: Record<string, Cell> = Object.fromEntries(
  CELLS.map((cell) => [cell.id, cell]),
)

const CELL_BY_AXIAL = new Map<string, Cell>(
  CELLS.map((cell) => [`${cell.q},${cell.r}`, cell]),
)

export function axialKey(q: number, r: number): string {
  return `${q},${r}`
}

export function cellAtAxial(q: number, r: number): Cell | undefined {
  return CELL_BY_AXIAL.get(axialKey(q, r))
}

export function neighborsOf(cell: Cell): Cell[] {
  const result: Cell[] = []
  for (const [dq, dr] of AXIAL_DIRS) {
    const a = cellAtAxial(cell.q + dq, cell.r + dr)
    const b = cellAtAxial(cell.q - dq, cell.r - dr)
    if (a) result.push(a)
    if (b) result.push(b)
  }
  return result
}

export function createEmptyBoard(): Board {
  return Object.fromEntries(CELLS.map((cell) => [cell.id, null]))
}

export function isBoardFull(board: Board): boolean {
  return CELLS.every((cell) => board[cell.id] != null)
}

export function countFlowers(board: Board): number {
  return CELLS.reduce((sum, cell) => sum + (board[cell.id] ? 1 : 0), 0)
}

export { AXIAL_DIRS }
