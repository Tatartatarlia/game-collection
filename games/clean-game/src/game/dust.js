export const DUST_ROWS = 10
export const DUST_COLS = 8
export const DUST_TIME = 45

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]

export function shuffle(list) {
  const arr = [...list]
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function isInnerCell(row, col) {
  return row >= 1 && row <= 8 && col >= 1 && col <= 6
}

function emptyBoard() {
  return Array.from({ length: DUST_ROWS }, () => Array(DUST_COLS).fill(null))
}

function innerPositions() {
  const cells = []
  for (let row = 1; row <= 8; row += 1) {
    for (let col = 1; col <= 6; col += 1) {
      cells.push([row, col])
    }
  }
  return cells
}

function fillBoard(typesBag) {
  const board = emptyBoard()
  innerPositions().forEach(([row, col], index) => {
    board[row][col] = typesBag[index]
  })
  return board
}

export function createDustBoard(typeIds) {
  const bag = []
  typeIds.forEach((type) => {
    for (let i = 0; i < 4; i += 1) bag.push(type)
  })

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const board = fillBoard(shuffle(bag))
    if (findHint(board)) return board
  }
  return fillBoard(shuffle(bag))
}

function inBoard(row, col) {
  return row >= 0 && row < DUST_ROWS && col >= 0 && col < DUST_COLS
}

function walkable(board, row, col, endRow, endCol) {
  if (!inBoard(row, col)) return false
  if (row === endRow && col === endCol) return true
  return board[row][col] == null
}

function simplifyPath(path) {
  if (path.length <= 2) return path
  const points = [path[0]]
  for (let i = 1; i < path.length - 1; i += 1) {
    const [pr, pc] = path[i - 1]
    const [cr, cc] = path[i]
    const [nr, nc] = path[i + 1]
    if (pr !== nr && pc !== nc) points.push(path[i])
    else if (pr === nr && pc === nc) points.push(path[i])
    else if ((pr === cr && cr === nr) || (pc === cc && cc === nc)) continue
    else points.push(path[i])
  }
  points.push(path[path.length - 1])
  return points
}

export function findPath(board, start, end) {
  if (start.row === end.row && start.col === end.col) return null
  const startType = board[start.row][start.col]
  const endType = board[end.row][end.col]
  if (!startType || startType !== endType) return null

  const queue = []
  const seen = new Set()

  for (let dir = 0; dir < 4; dir += 1) {
    const row = start.row + DIRS[dir][0]
    const col = start.col + DIRS[dir][1]
    if (!walkable(board, row, col, end.row, end.col)) continue
    queue.push({
      row,
      col,
      dir,
      turns: 0,
      path: [
        [start.row, start.col],
        [row, col],
      ],
    })
  }

  while (queue.length) {
    const current = queue.shift()
    if (current.row === end.row && current.col === end.col) {
      return simplifyPath(current.path)
    }

    const key = `${current.row},${current.col},${current.dir},${current.turns}`
    if (seen.has(key)) continue
    seen.add(key)

    for (let dir = 0; dir < 4; dir += 1) {
      const turns = current.turns + (dir === current.dir ? 0 : 1)
      if (turns > 2) continue
      const row = current.row + DIRS[dir][0]
      const col = current.col + DIRS[dir][1]
      if (row === start.row && col === start.col) continue
      if (!walkable(board, row, col, end.row, end.col)) continue
      queue.push({
        row,
        col,
        dir,
        turns,
        path: [...current.path, [row, col]],
      })
    }
  }

  return null
}

export function collectTiles(board) {
  const groups = new Map()
  for (let row = 0; row < DUST_ROWS; row += 1) {
    for (let col = 0; col < DUST_COLS; col += 1) {
      const type = board[row][col]
      if (!type) continue
      if (!groups.has(type)) groups.set(type, [])
      groups.get(type).push({ row, col })
    }
  }
  return groups
}

export function findHint(board) {
  const groups = collectTiles(board)
  for (const tiles of groups.values()) {
    for (let i = 0; i < tiles.length; i += 1) {
      for (let j = i + 1; j < tiles.length; j += 1) {
        const path = findPath(board, tiles[i], tiles[j])
        if (path) return { a: tiles[i], b: tiles[j], path }
      }
    }
  }
  return null
}

export function remainingCount(board) {
  let count = 0
  for (let row = 0; row < DUST_ROWS; row += 1) {
    for (let col = 0; col < DUST_COLS; col += 1) {
      if (board[row][col]) count += 1
    }
  }
  return count
}

export function removePair(board, a, b) {
  const next = board.map((row) => [...row])
  next[a.row][a.col] = null
  next[b.row][b.col] = null
  return next
}

export function shuffleRemaining(board) {
  const positions = []
  const types = []
  for (let row = 0; row < DUST_ROWS; row += 1) {
    for (let col = 0; col < DUST_COLS; col += 1) {
      if (!board[row][col]) continue
      positions.push([row, col])
      types.push(board[row][col])
    }
  }

  if (types.length === 0) return board.map((row) => [...row])

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const next = emptyBoard()
    const mixed = shuffle(types)
    positions.forEach(([row, col], index) => {
      next[row][col] = mixed[index]
    })
    if (findHint(next) || types.length < 2) return next
  }

  const fallback = emptyBoard()
  positions.forEach(([row, col], index) => {
    fallback[row][col] = types[index]
  })
  return fallback
}

function hasIdenticalPair(board) {
  const groups = collectTiles(board)
  for (const tiles of groups.values()) {
    if (tiles.length >= 2) return true
  }
  return false
}

export function ensurePlayable(board) {
  if (remainingCount(board) === 0) return { board, refreshed: false }
  if (findHint(board)) return { board, refreshed: false }
  if (!hasIdenticalPair(board)) return { board, refreshed: false }
  return { board: shuffleRemaining(board), refreshed: true }
}
