import assert from 'node:assert/strict'
import {
  boardCells,
  buyCard,
  canPlace,
  canPlaceAnywhere,
  cellKey,
  createMeta,
  createRun,
  findLines,
  isGameOver,
  lineMultiplier,
  placePiece,
  resolveClears,
  trayStatus,
  useCard,
  useMelt,
  useSnow,
} from './game.js'

assert.equal(boardCells().length, 61)
assert.equal(lineMultiplier(1), 1)
assert.equal(lineMultiplier(2), 2)
assert.equal(lineMultiplier(3), 4)
assert.equal(lineMultiplier(5), 16)

const meta = createMeta()
let run = createRun(meta, () => 0.1)
assert.equal(run.tray.length, 3)
assert.equal(run.charges.blizzard, 4)

const piece = { id: 'p', cells: [[0, 0], [1, 0]], color: '#fff', used: false }
assert.equal(canPlace({}, piece, 0, 0), true)
assert.equal(canPlace({ [cellKey(0, 0)]: '#fff' }, piece, 0, 0), false)
assert.equal(canPlaceAnywhere({}, piece), true)

const fullLine = {}
for (let q = -4; q <= 4; q += 1) fullLine[cellKey(q, 0)] = '#7dcea0'
assert.equal(findLines(fullLine).length, 1)

const cleared = resolveClears({ ...run, board: fullLine, score: 0, records: [] }, { ...meta, coins: 0, highScore: 0 })
assert.equal(cleared.cleared.length, 9)
assert.equal(cleared.run.score, 9 * 20)
assert.equal(cleared.meta.coins, 9 * 20)

run = {
  ...createRun(meta, () => 0.2),
  tray: [{ id: 'one', cells: [[0, 0]], color: '#5dade2', used: false }],
}
const placed = placePiece(run, meta, 'one', 0, 0, () => 0.3)
assert.equal(placed.run.board[cellKey(0, 0)], '#5dade2')
assert.equal(placed.run.score, 1)
assert.equal(placed.meta.coins, 1)

const blockedBoard = {}
for (const cell of boardCells()) blockedBoard[cell.key] = '#7dcea0'
const blockedTray = [{ id: 'big', cells: [[0, 0], [1, 0]], color: '#ec7063', used: false }]
assert.equal(canPlaceAnywhere(blockedBoard, blockedTray[0]), false)
assert.equal(trayStatus(blockedBoard, blockedTray)[0].blocked, true)
assert.equal(isGameOver(blockedBoard, blockedTray), true)

let skillRun = { ...createRun(meta, () => 0.2), board: { [cellKey(0, 0)]: '#fff' } }
const melted = useMelt(skillRun, meta, cellKey(0, 0))
assert.equal(melted.run.board[cellKey(0, 0)], undefined)
assert.equal(melted.run.charges.melt, 2)

const snowed = useSnow(createRun(meta, () => 0.2), meta, cellKey(1, 0), () => 0.4)
assert.ok(snowed.run.board[cellKey(1, 0)])
assert.equal(snowed.run.score, 1)

const rich = { ...createMeta(), coins: 50000 }
const shopRun = createRun(rich, () => 0.2)
const bought = buyCard(rich, shopRun, 'doubleScore')
assert.equal(bought.meta.inventory.doubleScore, 1)
assert.equal(bought.meta.coins, 20000)
const boughtAgain = buyCard({ ...bought.meta, coins: 50000 }, bought.run, 'doubleScore')
assert.equal(boughtAgain.meta.inventory.doubleScore, 2)
assert.equal(boughtAgain.message, '购买成功。')
const used = useCard(boughtAgain.run, boughtAgain.meta, 'doubleScore')
assert.equal(used.run.doubleScore, true)
assert.equal(used.meta.inventory.doubleScore, 1)
assert.equal(useCard(used.run, used.meta, 'doubleScore').message, '本局已经启用双倍得分。')
const doubled = placePiece(
  { ...used.run, tray: [{ id: 'one', cells: [[0, 0]], color: '#5dade2', used: false }] },
  used.meta,
  'one',
  0,
  0,
  () => 0.3,
)
assert.equal(doubled.run.score, 2)
assert.equal(doubled.meta.coins, used.meta.coins + 1)

const mixedEmpty = new Set(['-4,1', '-4,2', '-3,0', '-3,4', '-2,-1', '-2,3', '-1,3', '-1,4', '0,-4', '1,-2', '1,0', '1,1', '1,2', '2,-1', '2,2', '3,-3', '3,-2', '3,0', '4,-4'])
const mixedBoard = {}
for (const cell of boardCells()) {
  if (!mixedEmpty.has(cell.key)) mixedBoard[cell.key] = '#7dcea0'
}
const hexCells = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]]
const mixedRun = {
  ...createRun(meta, () => 0.2),
  board: mixedBoard,
  tray: [
    { id: 'pair', cells: [[0, 0], [1, 0]], color: '#ec7063', used: false },
    { id: 'single', cells: [[0, 0]], color: '#5dade2', used: false },
    { id: 'hex', cells: hexCells, color: '#af7ac5', used: false },
  ],
}
assert.equal(trayStatus(mixedBoard, mixedRun.tray)[0].blocked, false)
assert.equal(trayStatus(mixedBoard, mixedRun.tray)[1].blocked, false)
assert.equal(trayStatus(mixedBoard, mixedRun.tray)[2].blocked, true)
const afterSingle = placePiece(mixedRun, meta, 'single', -4, 1, () => 0.01)
assert.equal(afterSingle.cleared.length, 0)
assert.equal(afterSingle.run.tray[0].id, 'pair')
assert.notEqual(afterSingle.run.tray[1].id, 'single')
assert.equal(afterSingle.run.tray[1].used, false)
assert.equal(afterSingle.run.tray[2].id, 'hex')
assert.equal(afterSingle.run.over, false)

const stuckTray = [
  { id: 'hex', cells: hexCells, color: '#af7ac5', used: false },
  { id: 'gone', cells: [[0, 0]], color: '#f5b041', used: true },
]
assert.equal(isGameOver(mixedBoard, stuckTray), true)

console.log('ice crystal tests passed')
