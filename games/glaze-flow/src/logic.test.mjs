import assert from 'node:assert/strict'
import {
  CELL_COUNT,
  COLORS,
  COLOR_MAP,
  COLS,
  ROWS,
  SAVE_KEY,
  componentAt,
  countByColor,
  createRound,
  findHint,
  findSolution,
  isSolved,
  makeInitialState,
  parseSavedState,
  performMove,
  recolor,
  resetRound,
  sameBoard,
  serializeState,
} from './logic.js'

function seeded(seed) {
  let s = seed >>> 0
  return () => {
    s += 0x6d2b79f5
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function check(cond, message) {
  if (!cond) throw new Error(message || 'assertion failed')
}

// 颜色与编号
assert.equal(SAVE_KEY, 'glaze-flow-save-v1')
assert.equal(COLS, 8)
assert.equal(ROWS, 10)
assert.equal(CELL_COUNT, 80)
assert.deepEqual(
  COLORS.map((c) => [c.id, c.name]),
  [
    [1, '蓝'],
    [2, '红'],
    [3, '黄'],
    [4, '绿'],
  ],
)

// 基础棋盘：全部为蓝色
const allBlue = new Array(CELL_COUNT).fill(1)
check(isSolved(allBlue, 1))
check(!isSolved(allBlue, 2))
assert.deepEqual(countByColor(allBlue), { 1: 80, 2: 0, 3: 0, 4: 0 })

// 四方向连通：中心 (2,2) 与上下左右同色才一起变，斜角不变
{
  const board = allBlue.slice()
  board[2 * COLS + 2] = 2
  board[1 * COLS + 2] = 3
  board[2 * COLS + 1] = 2
  board[2 * COLS + 3] = 3
  board[1 * COLS + 3] = 2 // 斜角同色，不应被带上
  const result = recolor(board, 2 * COLS + 2, 4)
  check(result.changed)
  assert.deepEqual(
    result.affected.map((i) => [Math.floor(i / COLS), i % COLS]).sort().map(String).sort(),
    [
      [2, 1],
      [2, 2],
    ]
      .map(String)
      .sort(),
  )
  assert.equal(result.board[1 * COLS + 3], 2)
  assert.equal(result.board[2 * COLS + 3], 3)
  assert.equal(result.board[2 * COLS + 2], 4)
  // 原棋盘不被修改
  assert.equal(board[2 * COLS + 2], 2)

  // 同色或非法输入不产生变化
  assert.equal(recolor(board, 2 * COLS + 2, 2).changed, false)
  assert.equal(recolor(board, -1, 2).changed, false)
  assert.equal(recolor(board, 2 * COLS + 2, 9).changed, false)
}

// 走法：扣步数、同色不扣、完成/失败判定
{
  const board = allBlue.slice()
  board[0] = 2
  board[79] = 3
  let state = makeInitialState({ target: 1, steps: 3, initial: board.slice(), board: board.slice() }, 1)
  assert.equal(state.level, 1)
  assert.equal(state.initialSteps, 3)

  // 同色不合法
  const same = performMove(state, 0, 2)
  assert.equal(same.ok, false)
  assert.equal(same.state.steps, 3)

  // 有效变色扣 1 步
  const move1 = performMove(state, 0, 1)
  assert.equal(move1.ok, true)
  assert.equal(move1.state.steps, 2)
  assert.equal(move1.won, false)
  assert.equal(move1.failed, false)
  state = move1.state

  // 两片异色相距很远，3 步内可完成
  const move2 = performMove(state, 79, 1)
  assert.equal(move2.won, true)
  assert.equal(move2.state.steps, 1)
  check(isSolved(move2.state.board, 1))
}

// 步数用尽且未完成 → 失败
{
  const board = allBlue.slice()
  board[0] = 2
  board[79] = 3
  let state = makeInitialState({ target: 1, steps: 1, initial: board.slice(), board: board.slice() }, 2)
  const move = performMove(state, 0, 1)
  assert.equal(move.ok, true)
  assert.equal(move.won, false)
  assert.equal(move.failed, true)
  assert.equal(move.state.steps, 0)
  // 步数用尽后不能再操作
  const blocked = performMove(move.state, 79, 1)
  assert.equal(blocked.ok, false)
}

// 重置：恢复初始棋盘与初始步数，保留关数/编号开关/所选颜色
{
  const board = allBlue.slice()
  board[0] = 2
  const initial = board.slice()
  let state = makeInitialState({ target: 1, steps: 4, initial, board: board.slice() }, 5, 3, true)
  state = performMove(state, 0, 1).state
  state = { ...state, showNumbers: true }
  const reset = resetRound(state)
  check(sameBoard(reset.board, initial))
  assert.equal(reset.steps, 4)
  assert.equal(reset.initialSteps, 4)
  assert.equal(reset.level, 5)
  assert.equal(reset.selected, 3)
  assert.equal(reset.showNumbers, true)
}

// 生成关卡：80 格、四色齐全含目标色、步数 4 或 5、给定步数内可解
const rounds = []
let genMs = 0
for (let seed = 1; seed <= 40; seed += 1) {
  const t0 = performance.now()
  const round = createRound({ rng: seeded(seed) })
  genMs += performance.now() - t0
  assert.equal(round.board.length, CELL_COUNT)
  assert.equal(round.initial.length, CELL_COUNT)
  check(sameBoard(round.initial, round.board), 'initial 应等于初始 board')
  check(COLOR_MAP[round.target], '目标颜色有效')
  const counts = countByColor(round.board)
  for (const color of COLORS) check(counts[color.id] > 0, '四色都应出现')
  check(counts[round.target] > 0, '应有目标色')
  check(round.steps >= 4 && round.steps <= 5, '步数应在 4~5 之间')
  const solution = findSolution(round.board, round.target, round.steps)
  check(Array.isArray(solution) && solution.length > 0, '生成的关卡应可解')
  check(solution.length <= round.steps)
  assert.equal(round.solution, null)
  rounds.push(round)
}
check(genMs / 40 < 50, `生成平均耗时应很低，实际 ${genMs / 40}ms`)

// 按提示逐步操作，40 关都应能通关
let hintMs = 0
for (const round of rounds) {
  let state = makeInitialState(round, 1)
  let used = 0
  while (!isSolved(state.board, state.target) && state.steps > 0) {
    const t0 = performance.now()
    const hint = findHint(state)
    hintMs += performance.now() - t0
    check(hint, '有解局面应能给出提示')
    const cellColor = state.board[hint.index]
    assert.notEqual(cellColor, hint.color, '提示不能是原地同色')
    const move = performMove(state, hint.index, hint.color)
    assert.equal(move.ok, true, '提示走法应合法')
    // 提示应作用于整片连通区域
    const comp = componentAt(state.board, hint.index)
    check(move.affected.length >= comp.length)
    check(move.affected.every((i) => comp.includes(i)))
    state = move.state
    used += 1
    check(used <= round.steps)
  }
  check(isSolved(state.board, state.target), '按提示应能通关')
  // 通关后不再给提示
  assert.equal(findHint(state), null)
}
check(hintMs / 40 < 80, `提示平均耗时应很低，实际 ${hintMs / 40}ms`)

// 无解时提示返回 null
{
  const board = allBlue.slice()
  board[0] = 2
  board[79] = 3
  const state = makeInitialState({ target: 1, steps: 1, initial: board.slice(), board: board.slice() }, 3)
  assert.equal(findHint(state), null)
  // 已经完成的棋盘不需要提示
  assert.equal(findHint(makeInitialState({ target: 1, steps: 2, initial: allBlue.slice(), board: allBlue.slice() }, 1)), null)
}

// 存档序列化 / 解析
{
  const round = rounds[0]
  let state = makeInitialState(round, 7, 3, true)
  const hint = findHint(state)
  check(hint)
  state = performMove(state, hint.index, hint.color).state
  const parsed = parseSavedState(serializeState(state))
  check(parsed, '应能解析合法存档')
  assert.equal(parsed.level, 7)
  assert.equal(parsed.target, state.target)
  assert.equal(parsed.steps, state.steps)
  assert.equal(parsed.initialSteps, state.initialSteps)
  assert.equal(parsed.selected, 3)
  assert.equal(parsed.showNumbers, true)
  check(sameBoard(parsed.initial, state.initial))
  check(sameBoard(parsed.board, state.board))

  assert.equal(parseSavedState(null), null)
  assert.equal(parseSavedState('not-json'), null)
  assert.equal(parseSavedState(JSON.stringify({ version: 2 })), null)
  const bad = JSON.parse(serializeState(state))
  bad.board = bad.board.slice(0, 10)
  assert.equal(parseSavedState(JSON.stringify(bad)), null)
  const badColor = JSON.parse(serializeState(state))
  badColor.board[0] = 9
  assert.equal(parseSavedState(JSON.stringify(badColor)), null)
  const badLevel = JSON.parse(serializeState(state))
  badLevel.level = 0
  assert.equal(parseSavedState(JSON.stringify(badLevel)), null)
}

console.log('glaze-flow logic tests passed')
