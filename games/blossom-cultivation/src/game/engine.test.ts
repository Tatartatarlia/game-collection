import { BOARD_WIDTH, CELLS, createEmptyBoard, neighborsOf } from './board.ts'
import { findMatchIds, placeFlower, resolveBoard, settleScore } from './engine.ts'
import { parseSavedGame } from './storage.ts'
import type { Board, Flower, GameSnapshot } from './types.ts'

function flower(petal: Flower['petal'], bud: Flower['bud'] = petal): Flower {
  return { petal, bud }
}

function assert(condition: unknown, message: string): void {
  if (!condition) throw new Error(message)
}

function boardWith(entries: Record<string, Flower>): Board {
  return { ...createEmptyBoard(), ...entries }
}

function rowCells(row: number) {
  return CELLS.filter((cell) => cell.row === row)
}

const row0 = rowCells(0)
const row1 = rowCells(1)
assert(row0.length === 3 && row1.length === 5, 'top rows should have 3 and 5 cells')
assert(
  row0[0]?.x === row1[1]?.x && row0[1]?.x === row1[2]?.x && row0[2]?.x === row1[3]?.x,
  'first row must align with the middle 3 cells of the second row',
)

const axis = BOARD_WIDTH / 2
for (let row = 0; row < 7; row += 1) {
  const cells = rowCells(row)
  const first = cells[0]
  const last = cells[cells.length - 1]
  assert(first && last, `row ${row} missing cells`)
  const mid = (first!.x + last!.x) / 2
  assert(Math.abs(mid - axis) < 1e-9, `row ${row} should be centered on the vertical axis`)
  for (let i = 0; i < cells.length; i += 1) {
    const left = cells[i]
    const right = cells[cells.length - 1 - i]
    assert(left && right, `row ${row} symmetry pair missing`)
    assert(Math.abs(left!.x + right!.x - BOARD_WIDTH) < 1e-9, `row ${row} should be axisymmetric`)
  }
}

for (const cell of CELLS) {
  const mirror = CELLS.find((other) => other.row === cell.row && Math.abs(other.x + cell.x - BOARD_WIDTH) < 1e-9)
  assert(mirror, `cell ${cell.id} should have a vertical-axis mirror`)
}

const center = CELLS.find((cell) => cell.row === 3 && cell.col === 3)
assert(center, 'center cell missing')
const centerNeighbors = neighborsOf(center!)
assert(centerNeighbors.length === 4, `center should have 4 neighbors, got ${centerNeighbors.length}`)

const horizontal = boardWith({
  '3-2': flower('red'),
  '3-3': flower('red'),
  '3-4': flower('red'),
})
assert(findMatchIds(horizontal).length === 3, 'horizontal line of 3 should match')

const shortLine = boardWith({
  '3-2': flower('red'),
  '3-3': flower('red'),
})
assert(findMatchIds(shortLine).length === 0, 'two flowers should not match')

const vertical = boardWith({
  '1-2': flower('red', 'yellow'),
  '2-3': flower('red', 'red'),
  '3-3': flower('red', 'pink'),
})
assert(findMatchIds(vertical).length === 3, 'vertical line of 3 should match even when one flower has same petal and bud')

const sameColorLine = boardWith({
  '3-2': flower('darkBlue'),
  '3-3': flower('darkBlue'),
  '3-4': flower('darkBlue'),
})
assert(findMatchIds(sameColorLine).length === 3, 'same petal and bud flowers should still match by petal color')

const diagonal = boardWith({
  '2-2': flower('purple'),
  '3-3': flower('purple'),
  '4-4': flower('purple'),
})
assert(findMatchIds(diagonal).length === 0, 'diagonal line of 3 should not match')

const mixed = resolveBoard(
  boardWith({
    '3-2': flower('pink', 'green'),
    '3-3': flower('pink', 'pink'),
    '3-4': flower('pink', 'yellow'),
  }),
)
assert(mixed.harvestedCount === 3, 'three mixed flowers should harvest')
assert(mixed.board['3-2']?.petal === 'green' && mixed.board['3-2']?.bud === 'green', 'bud should regrow')
assert(mixed.board['3-3'] == null, 'same-color bud should leave empty cell')
assert(mixed.board['3-4']?.petal === 'yellow', 'second bud should regrow')

const chainBoard = resolveBoard(
  boardWith({
    '3-0': flower('green'),
    '3-1': flower('green'),
    '3-2': flower('red', 'green'),
    '3-3': flower('red'),
    '3-4': flower('red'),
  }),
)
assert(chainBoard.steps.length >= 2, 'regrown flower should be able to chain')
assert(chainBoard.harvestedCount === 6, `chain should harvest 6, got ${chainBoard.harvestedCount}`)
assert(chainBoard.board['3-2'] == null, 'chained green should clear')

const game: GameSnapshot = {
  board: createEmptyBoard(),
  queue: [flower('yellow', 'pink'), flower('red'), flower('darkBlue'), flower('purple')],
  actions: 0,
  score: 0,
  harvestedTotal: 0,
}
const placed = placeFlower(game, '0-0', () => 0)
assert(placed, 'placement should succeed')
assert(placed!.game.actions === 1, 'placement costs one action')
assert(placed!.game.score === 10, 'placement without harvest scores 10')
assert(settleScore(4, 3) === 55, 'score formula should be actions*10 + harvested*5')

const occupied = placeFlower(placed!.game, '0-0')
assert(occupied == null, 'occupied cell cannot be placed again')

const saved = parseSavedGame({
  game: placed!.game,
  phase: 'playing',
  endReason: 'manual',
  recordFlags: { actions: false, score: false },
})
assert(saved?.game.actions === 1, 'saved progress should keep action count')
assert(saved?.game.board['0-0']?.petal === 'yellow', 'saved progress should keep placed flowers')
assert(parseSavedGame({ game: { board: {} } }) == null, 'invalid saved progress should be rejected')

console.log('engine tests passed')
console.log(
  'row lengths',
  [0, 1, 2, 3, 4, 5, 6].map((row) => CELLS.filter((cell) => cell.row === row).length).join(','),
)
console.log('cell count', CELLS.length)
console.log(
  'sample positions',
  CELLS.filter((cell) => cell.row <= 2)
    .map((cell) => `${cell.id}@${cell.x.toFixed(1)},${cell.y.toFixed(1)} q${cell.q} r${cell.r}`)
    .join(' | '),
)
