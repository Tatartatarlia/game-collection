export const SAVE_KEY = 'hanoi-tower-save-v1'
export const MIN_DISKS = 4
export const MAX_DISKS = 10
export const DEFAULT_DISKS = 6

export const DIFFICULTIES = {
  easy: { id: 'easy', label: '简单', pegCount: 5 },
  normal: { id: 'normal', label: '普通', pegCount: 4 },
  hard: { id: 'hard', label: '困难', pegCount: 3 },
}

export function initialPegs(pegCount, diskCount = DEFAULT_DISKS) {
  const pegs = Array.from({ length: pegCount }, () => [])
  for (let disk = diskCount; disk >= 1; disk -= 1) pegs[0].push(disk)
  return pegs
}

export function clonePegs(pegs) {
  return pegs.map((peg) => peg.slice())
}

export function topDisk(peg) {
  return peg.length ? peg[peg.length - 1] : 0
}

export function canMove(pegs, from, to) {
  if (from === to) return false
  if (from < 0 || to < 0 || from >= pegs.length || to >= pegs.length) return false
  const disk = topDisk(pegs[from])
  if (!disk) return false
  const dest = topDisk(pegs[to])
  return dest === 0 || dest > disk
}

export function applyMove(pegs, from, to) {
  const next = clonePegs(pegs)
  next[to].push(next[from].pop())
  return next
}

export function isSolved(pegs) {
  const total = pegs.reduce((sum, peg) => sum + peg.length, 0)
  return total > 0 && pegs[pegs.length - 1].length === total
}

function locate(pegs, diskCount) {
  const where = Array(diskCount + 1).fill(0)
  pegs.forEach((peg, pegIndex) => {
    peg.forEach((disk) => {
      where[disk] = pegIndex
    })
  })
  return where
}

function solveBySearch(pegs) {
  const pegCount = pegs.length
  const diskCount = pegs.reduce((sum, peg) => sum + peg.length, 0)
  const size = pegCount ** diskCount
  const parent = new Int32Array(size).fill(-1)
  const moveFrom = new Uint8Array(size)
  const moveTo = new Uint8Array(size)
  const queue = new Int32Array(size)
  const powers = Array.from({ length: diskCount + 1 }, (_, disk) => pegCount ** (disk - 1))
  const startWhere = locate(pegs, diskCount)

  function encode(where) {
    let code = 0
    for (let disk = 1; disk <= diskCount; disk += 1) code += where[disk] * powers[disk]
    return code
  }

  const start = encode(startWhere)
  let goal = 0
  for (let disk = 1; disk <= diskCount; disk += 1) goal += (pegCount - 1) * powers[disk]

  parent[start] = start
  let head = 0
  let tail = 0
  queue[tail] = start
  tail += 1

  const where = new Uint8Array(diskCount + 1)
  const top = new Int16Array(pegCount)

  while (head < tail) {
    const code = queue[head]
    head += 1
    if (code === goal) break

    let rest = code
    for (let disk = 1; disk <= diskCount; disk += 1) {
      where[disk] = rest % pegCount
      rest = Math.floor(rest / pegCount)
    }
    top.fill(0)
    for (let disk = 1; disk <= diskCount; disk += 1) {
      const peg = where[disk]
      if (top[peg] === 0) top[peg] = disk
    }

    for (let from = 0; from < pegCount; from += 1) {
      const disk = top[from]
      if (!disk) continue
      for (let to = 0; to < pegCount; to += 1) {
        if (to === from) continue
        if (top[to] !== 0 && top[to] < disk) continue
        const next = code + (to - from) * powers[disk]
        if (parent[next] !== -1) continue
        parent[next] = code
        moveFrom[next] = from
        moveTo[next] = to
        queue[tail] = next
        tail += 1
      }
    }
  }

  if (parent[goal] === -1) return null
  const moves = []
  let cursor = goal
  while (cursor !== start) {
    moves.push([moveFrom[cursor], moveTo[cursor]])
    cursor = parent[cursor]
  }
  moves.reverse()
  return moves
}

export function solve(pegs) {
  const diskCount = pegs.reduce((sum, peg) => sum + peg.length, 0)
  if (diskCount === 0 || isSolved(pegs)) return []
  return solveBySearch(pegs)
}

const optimalCache = new Map()

export function openingMinimum(pegCount, diskCount) {
  const key = `${pegCount}:${diskCount}`
  if (optimalCache.has(key)) return optimalCache.get(key)
  const moves = solve(initialPegs(pegCount, diskCount))?.length ?? 0
  optimalCache.set(key, moves)
  return moves
}

export function isValidSave(data) {
  if (!data || !DIFFICULTIES[data.difficulty]) return false
  const spec = DIFFICULTIES[data.difficulty]
  if (data.pegCount !== spec.pegCount) return false
  if (!Number.isInteger(data.diskCount) || data.diskCount < MIN_DISKS || data.diskCount > MAX_DISKS) return false
  if (!Array.isArray(data.pegs) || data.pegs.length !== spec.pegCount) return false
  if (!Number.isInteger(data.moves) || data.moves < 0) return false

  const seen = new Set()
  for (const peg of data.pegs) {
    if (!Array.isArray(peg)) return false
    for (let index = 0; index < peg.length; index += 1) {
      const disk = peg[index]
      if (!Number.isInteger(disk) || disk < 1 || disk > data.diskCount || seen.has(disk)) return false
      if (index > 0 && peg[index] >= peg[index - 1]) return false
      seen.add(disk)
    }
  }
  return seen.size === data.diskCount
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!isValidSave(data)) return null
    if (isSolved(data.pegs)) {
      clearSave()
      return null
    }
    return data
  } catch {
    return null
  }
}

export function writeSave(data) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(data))
}

export function clearSave() {
  localStorage.removeItem(SAVE_KEY)
}
