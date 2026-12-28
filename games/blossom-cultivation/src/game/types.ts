export const COLOR_IDS = [
  'red',
  'yellow',
  'pink',
  'green',
  'lightBlue',
  'darkBlue',
  'purple',
] as const

export type ColorId = (typeof COLOR_IDS)[number]

export interface Flower {
  petal: ColorId
  bud: ColorId
}

export interface Cell {
  id: string
  row: number
  col: number
  fullCol: number
  q: number
  r: number
  x: number
  y: number
}

export type Board = Record<string, Flower | null>

export interface HarvestStep {
  harvestedIds: string[]
  grown: { id: string; flower: Flower }[]
}

export interface ResolveResult {
  board: Board
  steps: HarvestStep[]
  harvestedCount: number
}

export interface Records {
  bestActions: number
  bestScore: number
}

export interface GameSnapshot {
  board: Board
  queue: Flower[]
  actions: number
  score: number
  harvestedTotal: number
}

export type GamePhase = 'playing' | 'ended'

export interface SavedGame {
  game: GameSnapshot
  phase: GamePhase
  endReason: 'full' | 'manual'
  recordFlags: { actions: boolean; score: boolean }
}
