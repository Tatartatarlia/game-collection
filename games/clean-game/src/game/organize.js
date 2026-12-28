import { shuffle } from './dust.js'

export const ORGANIZE_TOTAL = 120

function addSlot(slots, x, y, z) {
  slots.push({ id: slots.length, x, y, z })
}

export function createOrganizeSlots() {
  const slots = []

  const baseRows = [
    [0, 1, 2, 3, 4, 5, 6, 7],
    [0, 1, 2, 3, 4, 5, 6, 7],
    [0, 1, 2, 5, 6, 7],
    [0, 1, 2, 3, 4, 5, 6, 7],
    [0, 1, 6, 7],
    [0, 1, 2, 5, 6, 7],
    [0, 1, 2, 3, 4, 5, 6, 7],
    [0, 1, 2, 5, 6, 7],
    [0, 1, 2, 3, 4, 5, 6, 7],
    [0, 1, 2, 3, 4, 5, 6, 7],
  ]

  baseRows.forEach((xs, y) => {
    xs.forEach((x) => addSlot(slots, x, y, 0))
  })

  const layer1 = [
    [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0],
    [1, 1], [3, 1], [4, 1], [6, 1],
    [1, 2], [6, 2],
    [1, 3], [2, 3], [5, 3], [6, 3],
    [0, 4], [7, 4],
    [1, 5], [6, 5],
    [0, 6], [1, 6], [6, 6], [7, 6],
    [1, 7], [6, 7],
    [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [6, 8],
    [2, 9], [3, 9], [4, 9], [5, 9],
  ]
  layer1.forEach(([x, y]) => addSlot(slots, x, y, 1))

  const layer2 = [
    [2, 0], [5, 0],
    [3, 1], [4, 1],
    [2, 3], [5, 3],
    [1, 6], [6, 6],
    [2, 8], [5, 8],
    [3, 8], [4, 8],
    [3, 9], [4, 9],
  ]
  layer2.forEach(([x, y]) => addSlot(slots, x, y, 2))

  return slots
}

function overlaps(a, b) {
  return Math.abs(a.x - b.x) < 0.92 && Math.abs(a.y - b.y) < 0.92
}

function sameRow(a, b) {
  return a.z === b.z && Math.abs(a.y - b.y) < 0.28
}

function neighborDelta(tile, other) {
  return other.x - tile.x
}

export function isCovered(tile, tiles) {
  return tiles.some((other) => other.id !== tile.id && other.z > tile.z && overlaps(tile, other))
}

export function hasSideNeighbor(tile, tiles, side) {
  return tiles.some((other) => {
    if (other.id === tile.id || !sameRow(tile, other)) return false
    const dx = neighborDelta(tile, other)
    if (side < 0) return dx < -0.28 && dx >= -1.2
    return dx > 0.28 && dx <= 1.2
  })
}

export function isFreeTile(tile, tiles) {
  if (isCovered(tile, tiles)) return false
  const left = hasSideNeighbor(tile, tiles, -1)
  const right = hasSideNeighbor(tile, tiles, 1)
  return !left || !right
}

export function freeTiles(tiles) {
  return tiles.filter((tile) => isFreeTile(tile, tiles))
}

export function findOrganizeHint(tiles) {
  const free = freeTiles(tiles)
  for (let i = 0; i < free.length; i += 1) {
    for (let j = i + 1; j < free.length; j += 1) {
      if (free[i].type === free[j].type) {
        return [free[i], free[j]]
      }
    }
  }
  return null
}

function pairTypes(typeIds, pairCount) {
  const bag = []
  while (bag.length < pairCount) {
    bag.push(typeIds[bag.length % typeIds.length])
  }
  return shuffle(bag)
}

function tryAssignSolvableTypes(slots, typeIds) {
  const remaining = slots.map((slot) => ({ ...slot }))
  const assignment = {}
  const pairs = pairTypes(typeIds, Math.floor(slots.length / 2))
  let pairIndex = 0

  while (remaining.length) {
    const free = remaining.filter((tile) => isFreeTile(tile, remaining))
    if (free.length < 2) return null
    const mixed = shuffle(free)
    const first = mixed[0]
    const second = mixed[1]
    const type = pairs[pairIndex]
    pairIndex += 1
    assignment[first.id] = type
    assignment[second.id] = type
    const removed = new Set([first.id, second.id])
    for (let i = remaining.length - 1; i >= 0; i -= 1) {
      if (removed.has(remaining[i].id)) remaining.splice(i, 1)
    }
  }

  return slots.map((slot) => ({ ...slot, type: assignment[slot.id] }))
}

function fallbackAssign(slots, typeIds) {
  const bag = []
  const pairCount = Math.floor(slots.length / 2)
  pairTypes(typeIds, pairCount).forEach((type) => {
    bag.push(type, type)
  })
  const mixed = shuffle(bag)
  return slots.map((slot, index) => ({ ...slot, type: mixed[index] }))
}

export function assignSolvableTypes(slots, typeIds) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const tiles = tryAssignSolvableTypes(slots, typeIds)
    if (tiles && (tiles.length < 2 || findOrganizeHint(tiles))) return tiles
  }
  return fallbackAssign(slots, typeIds)
}

export function createOrganizeTiles(typeIds) {
  const slots = createOrganizeSlots()
  if (slots.length !== ORGANIZE_TOTAL) {
    throw new Error(`理物布局数量应为 ${ORGANIZE_TOTAL}，当前为 ${slots.length}`)
  }
  return assignSolvableTypes(slots, typeIds)
}

function layoutCanOfferPair(slots) {
  if (slots.length < 2) return true
  const remaining = slots.map((slot) => ({ ...slot }))
  while (remaining.length) {
    const free = remaining.filter((tile) => isFreeTile(tile, remaining))
    if (free.length < 2) return false
    const removed = new Set([free[0].id, free[1].id])
    for (let i = remaining.length - 1; i >= 0; i -= 1) {
      if (removed.has(remaining[i].id)) remaining.splice(i, 1)
    }
  }
  return true
}

function spreadSlots(slots) {
  const count = slots.length
  const cols = Math.min(8, Math.max(2, count))
  const startX = (8 - cols) / 2
  const rows = Math.ceil(count / cols)
  const startY = Math.max(0, (10 - rows) / 2)

  return slots.map((slot, index) => ({
    ...slot,
    x: startX + (index % cols),
    y: startY + Math.floor(index / cols),
    z: 0,
  }))
}

export function refreshOrganizeTiles(tiles, typeIds) {
  if (tiles.length === 0) return tiles
  let slots = tiles.map(({ id, x, y, z }) => ({ id, x, y, z }))
  if (!layoutCanOfferPair(slots) || freeTiles(slots).length < 2) {
    slots = spreadSlots(slots)
  }
  return assignSolvableTypes(slots, typeIds)
}

export function ensureOrganizePlayable(tiles, typeIds) {
  if (tiles.length === 0) return { tiles, refreshed: false }
  if (findOrganizeHint(tiles)) return { tiles, refreshed: false }
  return { tiles: refreshOrganizeTiles(tiles, typeIds), refreshed: true }
}
