export const CAPACITY = 4
export const SAVE_KEY = 'nectar-pour-save-v1'

export const DRINK_COLORS = {
  1: '#e56b86',
  2: '#8d63d6',
  3: '#4f9fe0',
  4: '#5eae6d',
  5: '#f09a3e',
  6: '#e6c15c',
  7: '#de5b4a',
  8: '#4ec4bc',
  9: '#8d6248',
}

export const DIFFICULTIES = {
  easy: { id: 'easy', label: '简单', colorCount: 4, emptyCount: 2, scramble: 28 },
  normal: { id: 'normal', label: '普通', colorCount: 7, emptyCount: 2, scramble: 56 },
  hard: { id: 'hard', label: '困难', colorCount: 9, emptyCount: 2, scramble: 90 },
}

export function cloneCups(cups) {
  return cups.map((cup) => cup.slice())
}

export function solvedCups(colorCount, emptyCount) {
  const cups = []
  for (let color = 1; color <= colorCount; color += 1) {
    cups.push(Array.from({ length: CAPACITY }, () => color))
  }
  for (let index = 0; index < emptyCount; index += 1) cups.push([])
  return cups
}

export function topInfo(cup) {
  if (!cup.length) return null
  const color = cup[cup.length - 1]
  let count = 1
  for (let index = cup.length - 2; index >= 0 && cup[index] === color; index -= 1) count += 1
  return { color, count }
}

export function isPure(cup) {
  return cup.length === CAPACITY && cup.every((color) => color === cup[0])
}

export function isSolved(cups) {
  return cups.every((cup) => cup.length === 0 || isPure(cup))
}

export function canPour(cups, from, to) {
  if (from === to || from < 0 || to < 0 || from >= cups.length || to >= cups.length) return false
  const source = cups[from]
  const target = cups[to]
  if (!source.length || target.length >= CAPACITY) return false
  if (!target.length) return true
  return target[target.length - 1] === source[source.length - 1]
}

export function pour(cups, from, to) {
  if (!canPour(cups, from, to)) return null
  const next = cloneCups(cups)
  const source = next[from]
  const target = next[to]
  const amount = Math.min(topInfo(source).count, CAPACITY - target.length)
  for (let index = 0; index < amount; index += 1) target.push(source.pop())
  return next
}

export function legalMoves(cups) {
  const moves = []
  for (let from = 0; from < cups.length; from += 1) {
    if (!cups[from].length) continue
    for (let to = 0; to < cups.length; to += 1) {
      if (canPour(cups, from, to)) moves.push([from, to])
    }
  }
  return moves
}

function isUniform(cup) {
  return cup.length > 0 && cup.every((color) => color === cup[0])
}

function solverMoves(cups) {
  const moves = []
  for (let from = 0; from < cups.length; from += 1) {
    const source = cups[from]
    if (!source.length || isPure(source)) continue
    const uniform = isUniform(source)
    for (let to = 0; to < cups.length; to += 1) {
      if (!canPour(cups, from, to)) continue
      if (uniform && cups[to].length === 0) continue
      moves.push([from, to])
    }
  }
  return moves
}

function stateKey(cups) {
  return cups.map((cup) => cup.join('.')).join('|')
}

function rebuildPath(moveOf, parent, startKey, endKey) {
  const path = []
  let cursor = endKey
  while (cursor !== startKey) {
    path.push(moveOf.get(cursor))
    cursor = parent.get(cursor)
  }
  path.reverse()
  return path
}

function heuristic(cups) {
  let segments = 0
  const colors = new Set()
  for (const cup of cups) {
    for (let index = 0; index < cup.length; index += 1) {
      colors.add(cup[index])
      if (index === 0 || cup[index] !== cup[index - 1]) segments += 1
    }
  }
  return Math.max(0, segments - colors.size)
}

function pushHeap(heap, node) {
  heap.push(node)
  let index = heap.length - 1
  while (index > 0) {
    const parent = (index - 1) >> 1
    if (heap[parent].f < heap[index].f || (heap[parent].f === heap[index].f && heap[parent].h <= heap[index].h)) break
    ;[heap[parent], heap[index]] = [heap[index], heap[parent]]
    index = parent
  }
}

function popHeap(heap) {
  const top = heap[0]
  const last = heap.pop()
  if (!heap.length) return top
  heap[0] = last
  let index = 0
  while (true) {
    let smallest = index
    const left = index * 2 + 1
    const right = left + 1
    if (left < heap.length && (heap[left].f < heap[smallest].f || (heap[left].f === heap[smallest].f && heap[left].h < heap[smallest].h))) {
      smallest = left
    }
    if (right < heap.length && (heap[right].f < heap[smallest].f || (heap[right].f === heap[smallest].f && heap[right].h < heap[smallest].h))) {
      smallest = right
    }
    if (smallest === index) break
    ;[heap[smallest], heap[index]] = [heap[index], heap[smallest]]
    index = smallest
  }
  return top
}

export function createSolver(cups, limit = 250000) {
  if (isSolved(cups)) return { step: () => ({ done: true, path: [] }) }
  const startKey = stateKey(cups)
  const parent = new Map([[startKey, '']])
  const moveOf = new Map()
  const best = new Map([[startKey, 0]])
  const heap = []
  const startH = heuristic(cups)
  pushHeap(heap, { cups, key: startKey, g: 0, h: startH, f: startH })
  let scanned = 0

  return {
    step(budget = 2500) {
      const end = scanned + budget
      while (heap.length && scanned < end && scanned < limit) {
        const current = popHeap(heap)
        if (current.g !== best.get(current.key)) continue
        scanned += 1
        if (isSolved(current.cups)) {
          return { done: true, path: rebuildPath(moveOf, parent, startKey, current.key), scanned }
        }
        const moves = solverMoves(current.cups).sort((left, right) => {
          const leftEmpty = current.cups[left[1]].length === 0 ? 1 : 0
          const rightEmpty = current.cups[right[1]].length === 0 ? 1 : 0
          return leftEmpty - rightEmpty
        })
        for (const move of moves) {
          const next = pour(current.cups, move[0], move[1])
          const key = stateKey(next)
          const nextG = current.g + 1
          if (best.has(key) && best.get(key) <= nextG) continue
          best.set(key, nextG)
          parent.set(key, current.key)
          moveOf.set(key, move)
          const h = heuristic(next)
          pushHeap(heap, { cups: next, key, g: nextG, h, f: nextG + h })
        }
      }
      if (!heap.length) return { done: true, path: null, scanned }
      if (scanned >= limit) return { done: true, path: undefined, scanned }
      return { done: false, scanned }
    },
  }
}

export function solve(cups, limit = 200000) {
  const solver = createSolver(cups, limit)
  let result = { done: false }
  while (!result.done) result = solver.step(8000)
  return result.path
}

function reverseMoves(cups) {
  const moves = []
  for (let from = 0; from < cups.length; from += 1) {
    const source = cups[from]
    if (!source.length) continue
    const top = topInfo(source)
    for (let amount = 1; amount <= top.count; amount += 1) {
      if (amount === top.count && source.length !== amount) continue
      for (let to = 0; to < cups.length; to += 1) {
        if (to === from || CAPACITY - cups[to].length < amount) continue
        if (cups[to].length && cups[to][cups[to].length - 1] === top.color) continue
        moves.push([from, to, amount])
      }
    }
  }
  return moves
}

function reversePour(cups, from, to, amount) {
  const next = cloneCups(cups)
  for (let index = 0; index < amount; index += 1) next[to].push(next[from].pop())
  return next
}

export function createDeal(spec, random = Math.random) {
  let cups = solvedCups(spec.colorCount, spec.emptyCount)
  let last = null
  for (let step = 0; step < spec.scramble; step += 1) {
    const moves = reverseMoves(cups).filter(([from, to]) => !last || from !== last[1] || to !== last[0])
    const pool = moves.length ? moves : reverseMoves(cups)
    if (!pool.length) break
    const move = pool[Math.floor(random() * pool.length)]
    cups = reversePour(cups, move[0], move[1], move[2])
    last = move
  }
  if (isSolved(cups)) {
    const moves = reverseMoves(cups)
    if (moves.length) {
      const move = moves[0]
      cups = reversePour(cups, move[0], move[1], move[2])
    }
  }
  return cloneCups(cups)
}

function countsOk(cups, colorCount) {
  const counts = Array(colorCount + 1).fill(0)
  for (const cup of cups) {
    for (const color of cup) counts[color] += 1
  }
  for (let color = 1; color <= colorCount; color += 1) {
    if (counts[color] !== CAPACITY) return false
  }
  return counts[0] === 0
}

export function validPosition(cups, spec) {
  if (!Array.isArray(cups) || cups.length !== spec.colorCount + spec.emptyCount) return false
  for (const cup of cups) {
    if (!Array.isArray(cup) || cup.length > CAPACITY) return false
    for (const color of cup) {
      if (!Number.isInteger(color) || color < 1 || color > spec.colorCount) return false
    }
  }
  return countsOk(cups, spec.colorCount)
}

export function isValidSave(data) {
  if (!data || !DIFFICULTIES[data.difficulty]) return false
  const spec = DIFFICULTIES[data.difficulty]
  if (!validPosition(data.start, spec) || !validPosition(data.cups, spec)) return false
  if (!Number.isInteger(data.moves) || data.moves < 0) return false
  if (!Array.isArray(data.history) || data.history.length > 80) return false
  return data.history.every((cups) => validPosition(cups, spec))
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!isValidSave(data)) return null
    if (isSolved(data.cups)) {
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
