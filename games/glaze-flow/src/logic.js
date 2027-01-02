export const SAVE_KEY = 'glaze-flow-save-v1'
export const COLS = 8
export const ROWS = 10
export const CELL_COUNT = COLS * ROWS

// 颜色编号与参考图一致：蓝 1、红 2、黄 3、绿 4
export const COLORS = [
  { id: 1, key: 'blue', name: '蓝', hex: '#5aa9dc', dark: '#2e7db5', light: '#8ed0f3' },
  { id: 2, key: 'red', name: '红', hex: '#e56c64', dark: '#b33d38', light: '#f6a6a0' },
  { id: 3, key: 'yellow', name: '黄', hex: '#f3bd4c', dark: '#c28a1f', light: '#ffdf8f' },
  { id: 4, key: 'green', name: '绿', hex: '#7bc267', dark: '#4c8d3d', light: '#b0e39f' },
]

export const COLOR_MAP = Object.fromEntries(COLORS.map((color) => [color.id, color]))

const NEIGHBORS = (() => {
  const list = []
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const cell = row * COLS + col
      const next = []
      if (row > 0) next.push((row - 1) * COLS + col)
      if (row < ROWS - 1) next.push((row + 1) * COLS + col)
      if (col > 0) next.push(row * COLS + col - 1)
      if (col < COLS - 1) next.push(row * COLS + col + 1)
      list.push(next)
    }
  }
  return list
})()

export function cellRowCol(index) {
  return { row: Math.floor(index / COLS), col: index % COLS }
}

export function sameBoard(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== CELL_COUNT || b.length !== CELL_COUNT) {
    return false
  }
  for (let i = 0; i < CELL_COUNT; i += 1) if (a[i] !== b[i]) return false
  return true
}

export function isSolved(board, target) {
  for (let i = 0; i < CELL_COUNT; i += 1) if (board[i] !== target) return false
  return true
}

export function countByColor(board) {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0 }
  for (const color of board) counts[color] += 1
  return counts
}

function componentOf(board, index) {
  const color = board[index]
  const seen = new Uint8Array(CELL_COUNT)
  const cells = [index]
  seen[index] = 1
  for (let head = 0; head < cells.length; head += 1) {
    for (const n of NEIGHBORS[cells[head]]) {
      if (!seen[n] && board[n] === color) {
        seen[n] = 1
        cells.push(n)
      }
    }
  }
  return cells
}

// 点击一个色块：返回变色的同色连通区域
export function recolor(board, index, color) {
  if (!COLOR_MAP[color]) return { board, changed: false, affected: [] }
  if (index < 0 || index >= CELL_COUNT) return { board, changed: false, affected: [] }
  if (board[index] === color) return { board, changed: false, affected: [] }
  const affected = componentOf(board, index)
  const next = board.slice()
  for (const i of affected) next[i] = color
  return { board: next, changed: true, affected }
}

function componentsInfo(board) {
  const seen = new Uint8Array(CELL_COUNT)
  const comps = []
  const idOf = new Int16Array(CELL_COUNT).fill(-1)
  for (let i = 0; i < CELL_COUNT; i += 1) {
    if (seen[i]) continue
    const color = board[i]
    const cells = [i]
    seen[i] = 1
    idOf[i] = comps.length
    for (let head = 0; head < cells.length; head += 1) {
      for (const n of NEIGHBORS[cells[head]]) {
        if (!seen[n] && board[n] === color) {
          seen[n] = 1
          idOf[n] = comps.length
          cells.push(n)
        }
      }
    }
    comps.push({ color, cells })
  }
  for (let cid = 0; cid < comps.length; cid += 1) {
    const comp = comps[cid]
    const adj = new Set()
    for (const cell of comp.cells) {
      for (const n of NEIGHBORS[cell]) {
        const other = idOf[n]
        if (other !== cid) adj.add(other)
      }
    }
    comp.adj = [...adj]
  }
  return comps
}

// ---------------- 关卡生成 ----------------
// 从“全部为目标色”的完成状态倒推：每一步从当前某种颜色的一个连通区域里
// 拆出一块连通子区域，改成一种不与边界相邻的新颜色。
// 把倒推步骤反过来就是一条合法通关路径，因此生成的棋盘一定有解。

function pickWeighted(items, weights, rng) {
  let total = 0
  for (const w of weights) total += w
  let roll = rng() * total
  for (let i = 0; i < items.length; i += 1) {
    roll -= weights[i]
    if (roll < 0) return items[i]
  }
  return items[items.length - 1]
}

function growSubset(cells, size, rng) {
  const allowed = new Set(cells)
  const chosen = new Set()
  const frontier = new Set()
  const seed = cells[Math.min(cells.length - 1, Math.floor(rng() * cells.length))]
  chosen.add(seed)
  for (const n of NEIGHBORS[seed]) if (allowed.has(n) && !chosen.has(n)) frontier.add(n)
  while (chosen.size < size && frontier.size) {
    const list = [...frontier]
    const pick = list[Math.min(list.length - 1, Math.floor(rng() * list.length))]
    frontier.delete(pick)
    if (chosen.has(pick)) continue
    chosen.add(pick)
    for (const n of NEIGHBORS[pick]) {
      if (allowed.has(n) && !chosen.has(n)) frontier.add(n)
    }
  }
  return [...chosen]
}

function reverseStep(board, rng) {
  const comps = componentsInfo(board)
  if (!comps.length) return null
  // 大区域更常被选中，容易形成“主色打底 + 零散色块”的构图
  const comp = pickWeighted(
    comps,
    comps.map((item) => item.cells.length + 2),
    rng,
  )
  const cells = comp.cells
  if (!cells.length) return null
  const big = rng() < 0.56
  let size
  if (cells.length === 1) size = 1
  else if (big) size = Math.max(1, Math.floor(cells.length * (0.32 + rng() * 0.56)))
  else size = Math.max(1, Math.min(cells.length, 1 + Math.floor(rng() * Math.min(14, cells.length))))
  const subset = growSubset(cells, size, rng)
  const subsetSet = new Set(subset)
  const boundaryColors = new Set()
  for (const cell of subset) {
    for (const n of NEIGHBORS[cell]) {
      if (!subsetSet.has(n)) boundaryColors.add(board[n])
    }
  }
  const candidates = []
  for (const color of COLORS) {
    if (color.id === comp.color) continue
    if (!boundaryColors.has(color.id)) candidates.push(color.id)
  }
  if (!candidates.length) return null
  const newColor = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))]
  const next = board.slice()
  for (const cell of subset) next[cell] = newColor
  return {
    board: next,
    reverseMove: { index: subset[0], color: comp.color },
  }
}

function randomRound(target, rng, maxDepth = 5) {
  let board = new Array(CELL_COUNT).fill(target)
  const reverseMoves = []
  const depth = 4 + Math.floor(rng() * 2)
  for (let step = 0; step < depth; step += 1) {
    let result = null
    for (let attempt = 0; attempt < 60 && !result; attempt += 1) {
      result = reverseStep(board, rng)
    }
    if (!result) return null
    board = result.board
    reverseMoves.push(result.reverseMove)
  }
  const present = new Set(board)
  if (present.size < 4) return null
  if (!present.has(target)) return null
  // 倒推路径反过来就是一条保证存在的解法
  const solution = reverseMoves.slice().reverse()
  if (solution.length > maxDepth) return null
  return { board, solution, depth }
}

export const STEP_VALUES = [4, 5]

export function createRound({ rng = Math.random } = {}) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const target = COLORS[Math.min(COLORS.length - 1, Math.floor(rng() * COLORS.length))].id
    const candidate = randomRound(target, rng)
    if (!candidate) continue
    const steps = candidate.depth
    return {
      version: 1,
      target,
      steps,
      initial: candidate.board.slice(),
      board: candidate.board.slice(),
      selected: 1,
      showNumbers: false,
      solution: null,
    }
  }
  throw new Error('无法生成可解的关卡')
}

export function resetRound(state) {
  return {
    ...state,
    board: state.initial.slice(),
    steps: state.initialSteps ?? state.steps,
    solution: null,
  }
}

// ---------------- 走法 / 提示求解 ----------------
function nonTargetColorCount(board, target) {
  let mask = 0
  for (let i = 0; i < CELL_COUNT; i += 1) {
    const c = board[i]
    if (c !== target) mask |= 1 << c
  }
  let count = 0
  while (mask) {
    mask &= mask - 1
    count += 1
  }
  return count
}

function solveMoves(board, target) {
  const comps = componentsInfo(board)
  const colorCompCount = { 1: 0, 2: 0, 3: 0, 4: 0 }
  for (const comp of comps) colorCompCount[comp.color] += 1
  const h = nonTargetColorCount(board, target)
  const moves = []
  for (const comp of comps) {
    const c = comp.color
    const boundaryColors = new Set()
    const adjCountByColor = { 1: 0, 2: 0, 3: 0, 4: 0 }
    for (const otherId of comp.adj) {
      const other = comps[otherId]
      boundaryColors.add(other.color)
      adjCountByColor[other.color] += 1
    }
    const candidates = new Set(boundaryColors)
    candidates.add(target)
    candidates.delete(c)
    for (const d of candidates) {
      const h2 = h - (c !== target && colorCompCount[c] === 1 ? 1 : 0)
      const compAfter = comps.length - adjCountByColor[d]
      moves.push({
        index: comp.cells[0],
        color: d,
        cells: comp.cells,
        score: h2 * 1000 + compAfter,
        h: h2,
        compAfter,
      })
    }
  }
  moves.sort((a, b) => a.score - b.score)
  return moves
}

function applyCellsMove(board, cells, color) {
  const next = board.slice()
  for (const cell of cells) next[cell] = color
  return next
}

function searchSolution(board, target, limit, failed, path) {
  const h = nonTargetColorCount(board, target)
  if (h === 0) return true
  if (limit <= 0 || h > limit) return false
  const key = board.join('')
  const cached = failed.get(key)
  if (cached !== undefined && cached >= limit) return false
  const moves = solveMoves(board, target)
  for (const move of moves) {
    const next = applyCellsMove(board, move.cells, move.color)
    path.push({ index: move.index, color: move.color })
    if (searchSolution(next, target, limit - 1, failed, path)) return true
    path.pop()
  }
  const prev = failed.get(key)
  if (prev === undefined || limit > prev) failed.set(key, limit)
  return false
}

// 在 limit 步内寻找一条通关路径；找不到返回 null
export function findSolution(board, target, limit) {
  if (isSolved(board, target)) return []
  const h = nonTargetColorCount(board, target)
  if (h > limit) return null
  for (let depth = h; depth <= limit; depth += 1) {
    const failed = new Map()
    const path = []
    if (searchSolution(board, target, depth, failed, path)) return path.slice()
  }
  return null
}

// 提示：返回当前局面在剩余步数内可行的一步
export function findHint(state) {
  if (!state || state.steps <= 0) return null
  if (isSolved(state.board, state.target)) return null
  const solution = findSolution(state.board, state.target, state.steps)
  if (!solution || !solution.length) return null
  return solution[0]
}

// 棋盘上高亮的同色连通区域（用于提示时展示整片可点区域）
export function componentAt(board, index) {
  if (index < 0 || index >= CELL_COUNT) return []
  return componentOf(board, index)
}

export function performMove(state, index, color) {
  if (!state || state.steps <= 0) return { ok: false, reason: '步数已用完', state }
  if (!COLOR_MAP[color]) return { ok: false, reason: '颜色无效', state }
  if (isSolved(state.board, state.target)) return { ok: false, reason: '已完成', state }
  if (state.board[index] === color) {
    return { ok: false, reason: '同色', state }
  }
  const result = recolor(state.board, index, color)
  if (!result.changed) return { ok: false, reason: '同色', state }
  const next = {
    ...state,
    board: result.board,
    steps: state.steps - 1,
    solution: null,
  }
  const won = isSolved(next.board, next.target)
  const failed = !won && next.steps <= 0
  return { ok: true, state: next, affected: result.affected, won, failed }
}

// ---------------- 存档 ----------------
function validBoard(board) {
  return (
    Array.isArray(board) &&
    board.length === CELL_COUNT &&
    board.every((c) => Number.isInteger(c) && COLOR_MAP[c])
  )
}

export function serializeState(state) {
  return JSON.stringify({
    version: 1,
    level: state.level,
    target: state.target,
    steps: state.steps,
    initialSteps: state.initialSteps,
    selected: state.selected,
    showNumbers: state.showNumbers,
    initial: state.initial,
    board: state.board,
  })
}

export function parseSavedState(raw) {
  if (!raw) return null
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!data || data.version !== 1) return null
  if (!Number.isInteger(data.level) || data.level < 1) return null
  if (!COLOR_MAP[data.target]) return null
  if (!Number.isInteger(data.steps) || data.steps < 0) return null
  if (!Number.isInteger(data.initialSteps) || data.initialSteps < 1) return null
  if (!COLOR_MAP[data.selected]) return null
  if (!validBoard(data.initial) || !validBoard(data.board)) return null
  return {
    version: 1,
    level: data.level,
    target: data.target,
    steps: data.steps,
    initialSteps: data.initialSteps,
    selected: data.selected,
    showNumbers: Boolean(data.showNumbers),
    initial: data.initial.slice(),
    board: data.board.slice(),
  }
}

export function makeInitialState(round, level, selected = 1, showNumbers = false) {
  return {
    version: 1,
    level,
    target: round.target,
    steps: round.steps,
    initialSteps: round.steps,
    selected,
    showNumbers,
    initial: round.initial.slice(),
    board: round.board.slice(),
    solution: null,
  }
}
