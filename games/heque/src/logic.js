export const SAVE_KEY = 'heque-save-v1'
export const TILE_W = 1
export const TILE_H = 1.32
export const HAND_LIMIT = 7
export const DISCARD_LIMIT = 7
export const ROUND_COUNTS = [45, 51, 57, 60, 63, 69]

// 牌桌坐标范围（单位：牌宽），用于界面百分比定位
export const LAYOUT_BOUNDS = { minX: 0, minY: 0, width: 6.15, height: 9.36 }

const SUITS = ['wan', 'tong', 'tiao']
const NUMERALS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']
const HONORS = [
  { kind: 'east', label: '东' },
  { kind: 'south', label: '南' },
  { kind: 'west', label: '西' },
  { kind: 'north', label: '北' },
  { kind: 'zhong', label: '中' },
  { kind: 'fa', label: '发' },
  { kind: 'bai', label: '白' },
]

const KIND_LIST = []
for (const suit of SUITS) {
  for (let rank = 1; rank <= 9; rank += 1) {
    KIND_LIST.push({
      kind: `${suit}${rank}`,
      suit,
      rank,
      num: NUMERALS[rank],
      suitLabel: suit === 'wan' ? '万' : suit === 'tong' ? '饼' : '条',
    })
  }
}
for (const h of HONORS) {
  KIND_LIST.push({ kind: h.kind, suit: 'honor', rank: 0, num: h.label, suitLabel: '' })
}

export const TILE_KINDS = KIND_LIST
export const KIND_MAP = Object.fromEntries(KIND_LIST.map((info) => [info.kind, info]))

export function cloneTile(t) {
  return { id: t.id, kind: t.kind, x: t.x, y: t.y, layer: t.layer }
}

export function cloneState(state) {
  return {
    ...state,
    initial: state.initial.map(cloneTile),
    board: state.board.map(cloneTile),
    hand: state.hand.map((t) => ({ id: t.id, kind: t.kind })),
    discard: state.discard.map((t) => ({ id: t.id, kind: t.kind })),
    items: { ...state.items },
    solution: state.solution ? state.solution.slice() : null,
  }
}

export function remainingTiles(state) {
  return state.board.length + state.hand.length + state.discard.length
}

export function isWon(state) {
  return remainingTiles(state) === 0
}

export function tileCovers(upper, lower) {
  return (
    upper.layer > lower.layer &&
    Math.abs(upper.x - lower.x) < TILE_W - 0.02 &&
    Math.abs(upper.y - lower.y) < TILE_H - 0.02
  )
}

// 只要上方有任何牌与自己重叠，就算被压住（暗牌）
export function isTileLit(board, tile) {
  return !board.some((other) => other !== tile && tileCovers(other, tile))
}

export function meldType(kinds) {
  if (!Array.isArray(kinds) || kinds.length !== 3) return null
  const infos = kinds.map((k) => KIND_MAP[k])
  if (infos.some((info) => !info)) return null
  if (kinds.every((k) => k === kinds[0])) return 'triplet'
  if (infos.some((info) => info.suit === 'honor')) return null
  if (!infos.every((info) => info.suit === infos[0].suit)) return null
  const ranks = infos.map((info) => info.rank).sort((a, b) => a - b)
  if (ranks[0] + 1 === ranks[1] && ranks[1] + 1 === ranks[2]) return 'sequence'
  return null
}

// 两张手牌再补哪张牌可以配对（顺牌或刻牌）
export function completingKinds(a, b) {
  const result = []
  if (!KIND_MAP[a] || !KIND_MAP[b]) return result
  if (a === b) result.push(a)
  const ia = KIND_MAP[a]
  const ib = KIND_MAP[b]
  if (ia.suit !== 'honor' && ia.suit === ib.suit) {
    for (let rank = 1; rank <= 9; rank += 1) {
      const k = `${ia.suit}${rank}`
      if (k !== a && k !== b && meldType([a, b, k]) === 'sequence') result.push(k)
    }
  }
  return [...new Set(result)]
}

export function findAutoMatch(hand) {
  const n = hand.length
  for (let i = 0; i < n - 2; i += 1) {
    for (let j = i + 1; j < n - 1; j += 1) {
      for (let k = j + 1; k < n; k += 1) {
        const type = meldType([hand[i].kind, hand[j].kind, hand[k].kind])
        if (type) return { indices: [i, j, k], type }
      }
    }
  }
  return null
}

// 自动消除手牌里所有可配对的 3 张，按手牌顺序优先
export function resolveMatches(hand) {
  let cur = hand.slice()
  const matches = []
  for (let guard = 0; guard < 12; guard += 1) {
    const found = findAutoMatch(cur)
    if (!found) break
    const tiles = found.indices.map((i) => cur[i])
    matches.push({ type: found.type, tiles })
    cur = cur.filter((_, i) => !found.indices.includes(i))
  }
  return { hand: cur, matches }
}

// 牌桌布局模板：两块错位叠放的矩形牌阵（6×7 底层 + 5×6 上层），共 72 个槽位。
// 不像金字塔那样逐层收缩，上层牌错开半个牌位压在底层牌上，底层只在边缘和缝隙中露出。
function buildTemplate() {
  const layers = [
    { cols: 6, rows: 7, ox: 0, oy: 0 },
    { cols: 5, rows: 6, ox: 0.5, oy: 0.5 },
  ]
  const slots = []
  layers.forEach((cfg, layer) => {
    for (let r = 0; r < cfg.rows; r += 1) {
      for (let c = 0; c < cfg.cols; c += 1) {
        slots.push({
          layer,
          x: (c + cfg.ox) * 1.03,
          y: (r + cfg.oy) * 1.34,
        })
      }
    }
  })
  return slots
}

function pickSlots(slots, keep, nearest, rng) {
  if (keep <= 0) return []
  if (keep >= slots.length) return slots.map((s) => ({ ...s }))
  const cx = slots.reduce((sum, s) => sum + s.x, 0) / slots.length
  const cy = slots.reduce((sum, s) => sum + s.y, 0) / slots.length
  return slots
    .map((slot) => {
      const d = (slot.x - cx) ** 2 + (slot.y - cy) ** 2
      return { slot, score: d + rng() * 0.002 }
    })
    .sort((a, b) => (nearest ? a.score - b.score : b.score - a.score))
    .slice(0, keep)
    .map((entry) => ({ ...entry.slot }))
}

// 上层尽量铺满 5×6 的完整牌阵（开局即有一片亮起的牌），
// 底层按数量从外圈往内保留，让暗牌作为边框和底垫露出，而不是金字塔式逐层收缩。
export function chooseLayout(count, rng = Math.random) {
  const all = buildTemplate()
  const target = Math.max(3, Math.min(all.length, Math.round(count / 3) * 3))
  const baseSlots = all.filter((s) => s.layer === 0)
  const upperSlots = all.filter((s) => s.layer === 1)
  const upperCount = target > upperSlots.length ? upperSlots.length : Math.max(0, target - 3)
  const baseCount = target - upperCount
  return [
    ...pickSlots(baseSlots, baseCount, false, rng),
    ...pickSlots(upperSlots, upperCount, true, rng),
  ]
}

// 计算一个合法的取牌顺序：每一步取出的牌都已无上方遮挡
export function peelOrder(slots, rng = Math.random) {
  const live = slots.slice()
  const order = []
  while (live.length) {
    const lit = live.filter((s) => !live.some((o) => o !== s && tileCovers(o, s)))
    const pool = lit.length ? lit : live
    const pick = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]
    order.push(pick)
    live.splice(live.indexOf(pick), 1)
  }
  return order
}

// 在每种牌最多 4 张的限制下随机生成一组顺牌或刻牌
export function pickMeld(used, rng = Math.random, sequenceWeight = 0.55) {
  const sequences = []
  for (const suit of SUITS) {
    for (let s = 1; s <= 7; s += 1) {
      const ks = [`${suit}${s}`, `${suit}${s + 1}`, `${suit}${s + 2}`]
      if (ks.every((k) => (used[k] || 0) < 4)) sequences.push(ks)
    }
  }
  const triplets = []
  for (const info of KIND_LIST) {
    if ((used[info.kind] || 0) <= 1) triplets.push([info.kind, info.kind, info.kind])
  }
  let pool
  if (sequences.length && triplets.length && rng() < sequenceWeight) pool = sequences
  else if (sequences.length && !triplets.length) pool = sequences
  else pool = triplets
  if (!pool.length) return null
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]
}

// ---------- 互不干扰的牌组池 ----------
// 一局的牌只由下面几种“牌组”组成，不同牌组之间互不影响：
// 1. 顺子组：同花色连续的 3 个数字，每种数量相同（1~4 张）；
// 2. 刻子组：单一种类 3 张（数字牌或字牌）。
// 同一花色内，两个牌组之间必须至少隔开一个没有出现的数字，
// 这样玩家不可能跨组凑出顺子，也就不可能留下永远无法消除的散牌。

function shuffleArray(list, rng = Math.random) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)))
    const tmp = list[i]
    list[i] = list[j]
    list[j] = tmp
  }
  return list
}

// 统计某一花色在当前布局下所有合法的牌组组合
function suitLayouts(suit, fixedRanks, rng) {
  const results = []
  const walk = (pos, blocks, tiles) => {
    if (pos > 9) {
      results.push({ tiles, blocks })
      return
    }
    const choices = []
    const cur = fixedRanks[pos] || 0
    // 该数字不出现
    if (cur === 0) choices.push({ type: 'skip' })
    // 刻子组：3 张相同数字牌；后面一个数字必须空出来作为间隔
    if (cur <= 3 && (pos + 1 > 9 || (fixedRanks[pos + 1] || 0) === 0)) {
      const kind = `${suit}${pos}`
      choices.push({
        type: 'triplet',
        tiles: 3,
        next: pos + 2,
        block: { type: 'triplet', m: 3, kinds: [{ kind, count: 3 }] },
      })
    }
    // 顺子组：连续的 3 个数字，每种数量相同；后面一个数字必须空出来作为间隔
    if (pos <= 7 && (pos + 3 > 9 || (fixedRanks[pos + 3] || 0) === 0)) {
      const maxFixed = Math.max(cur, fixedRanks[pos + 1] || 0, fixedRanks[pos + 2] || 0)
      for (let m = Math.max(1, maxFixed); m <= 4; m += 1) {
        choices.push({
          type: 'sequence',
          tiles: 3 * m,
          next: pos + 4,
          block: {
            type: 'sequence',
            m,
            kinds: [0, 1, 2].map((k) => ({ kind: `${suit}${pos + k}`, count: m })),
          },
        })
      }
    }
    shuffleArray(choices, rng)
    for (const ch of choices) {
      if (ch.type === 'skip') walk(pos + 1, blocks, tiles)
      else walk(ch.next, blocks.concat(ch.block), tiles + ch.tiles)
    }
  }
  walk(1, [], 0)
  return results
}

// 为包含固定牌（手牌 / 舍牌）在内的剩余牌量寻找一组互不干扰的牌组。
// fixed 为各牌已有的张数，total 为剩余牌总数（必须能被 3 整除）。
export function planBlocks(fixed, total, rng = Math.random) {
  const units = []
  for (const suit of SUITS) {
    const ranks = {}
    for (let r = 1; r <= 9; r += 1) ranks[r] = fixed[`${suit}${r}`] || 0
    units.push(suitLayouts(suit, ranks, rng))
  }
  for (const h of HONORS) {
    const c = fixed[h.kind] || 0
    if (c > 3) {
      units.push([])
      continue
    }
    const block = { type: 'triplet', m: 3, kinds: [{ kind: h.kind, count: 3 }] }
    const opts = c > 0 ? [{ tiles: 3, blocks: [block] }] : [{ tiles: 0, blocks: [] }, { tiles: 3, blocks: [block] }]
    shuffleArray(opts, rng)
    units.push(opts)
  }
  const memo = new Set()
  const chosen = []
  const dfs = (index, remaining) => {
    if (remaining < 0) return false
    if (index === units.length) return remaining === 0
    const key = `${index}:${remaining}`
    if (memo.has(key)) return false
    for (const opt of units[index]) {
      if (opt.tiles > remaining) continue
      chosen.push(opt.blocks)
      if (dfs(index + 1, remaining - opt.tiles)) return true
      chosen.pop()
    }
    memo.add(key)
    return false
  }
  if (!dfs(0, total)) return null
  return chosen.flat()
}

// 一个牌组按三张一组拆成可依次点击消除的牌面序列
function blockMeldKinds(block) {
  if (block.type === 'triplet') {
    const k = block.kinds[0].kind
    return [k, k, k]
  }
  return block.kinds.map((item) => item.kind)
}

function blockToMelds(block) {
  const meld = blockMeldKinds(block)
  const times = block.type === 'sequence' ? block.m : 1
  const melds = []
  for (let i = 0; i < times; i += 1) melds.push(meld)
  return melds
}

// 生成新的一局：保证不使用道具也能全部消除
export function createNewGame({ count = 60, rng = Math.random } = {}) {
  const layout = chooseLayout(count, rng)
  const order = peelOrder(layout, rng)
  const blocks = planBlocks({}, order.length, rng)
  if (!blocks) throw new Error('无法生成可解的牌局')
  const groups = shuffleArray(blocks.map((b) => blockToMelds(b)), rng)
  const kindsByOrder = []
  for (const group of groups) {
    for (const meld of group) kindsByOrder.push(...meld)
  }
  const orderSet = new Map()
  order.forEach((slot, i) => orderSet.set(slot, i))
  const idBySlot = new Map()
  let nextId = 1
  const board = layout.map((slot, i) => {
    const tile = {
      id: `t${nextId++}`,
      kind: kindsByOrder[orderSet.get(slot)],
      x: slot.x,
      y: slot.y,
      layer: slot.layer,
    }
    idBySlot.set(slot, tile.id)
    return tile
  })
  return {
    version: 1,
    total: board.length,
    initial: board.map(cloneTile),
    board,
    hand: [],
    discard: [],
    items: { discard: true, shuffle: true, draw: true },
    solution: order.map((slot) => idBySlot.get(slot)),
  }
}

export function resetSameLayout(state) {
  const next = cloneState(state)
  next.board = next.initial.map(cloneTile)
  next.hand = []
  next.discard = []
  next.items = { discard: true, shuffle: true, draw: true }
  next.total = next.initial.length
  next.solution = state.initial.length === state.total && state.solution ? state.solution.slice() : null
  return next
}

export function pickRoundCount(rng = Math.random, exclude = null) {
  const pool = ROUND_COUNTS.filter((n) => n !== exclude)
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]
}

export function clickTile(state, source, tileId) {
  if (state.hand.length >= HAND_LIMIT) {
    return { ok: false, error: '手牌区已满', state }
  }
  const next = cloneState(state)
  let tile
  if (source === 'board') {
    const index = next.board.findIndex((t) => t.id === tileId)
    if (index < 0) return { ok: false, error: '这张牌不存在', state }
    tile = next.board[index]
    if (!isTileLit(next.board, tile)) return { ok: false, error: '这张牌还被压着', state }
    next.board.splice(index, 1)
  } else if (source === 'discard') {
    const index = next.discard.findIndex((t) => t.id === tileId)
    if (index < 0) return { ok: false, error: '这张牌不存在', state }
    tile = next.discard.splice(index, 1)[0]
  } else {
    return { ok: false, error: '来源无效', state }
  }
  next.hand.push({ id: tile.id, kind: tile.kind })
  const resolved = resolveMatches(next.hand)
  next.hand = resolved.hand
  return { ok: true, state: next, matches: resolved.matches, won: isWon(next) }
}

export function useDiscard(state) {
  if (!state.items.discard) return { ok: false, error: '舍牌已用完', state }
  if (!state.hand.length) return { ok: false, error: '手牌区没有牌', state }
  const next = cloneState(state)
  const moved = next.hand.map((t) => ({ id: t.id, kind: t.kind }))
  next.discard.push(...moved)
  next.hand = []
  next.items.discard = false
  return { ok: true, state: next, movedCount: moved.length }
}

export function findDrawMove(state) {
  const { hand, board } = state
  for (let i = 0; i < hand.length - 1; i += 1) {
    for (let j = i + 1; j < hand.length; j += 1) {
      for (const kind of completingKinds(hand[i].kind, hand[j].kind)) {
        let best = null
        for (const t of board) {
          if (t.kind !== kind) continue
          if (!best || t.layer > best.layer) best = t
        }
        if (best) return { pairIndices: [i, j], kind, tileId: best.id }
      }
    }
  }
  return null
}

export function useDraw(state) {
  if (!state.items.draw) return { ok: false, error: '摸牌已用完', state }
  const move = findDrawMove(state)
  if (!move) return { ok: false, error: '手牌里没有两张能补成顺牌或刻牌的牌', state }
  const next = cloneState(state)
  const index = next.board.findIndex((t) => t.id === move.tileId)
  const drawn = next.board.splice(index, 1)[0]
  next.hand.push({ id: drawn.id, kind: drawn.kind })
  const resolved = resolveMatches(next.hand)
  next.hand = resolved.hand
  next.items.draw = false
  return { ok: true, state: next, matches: resolved.matches, drawn, won: isWon(next) }
}

// 洗牌：保留牌桌堆叠结构与手牌区 / 舍牌区，重新分配牌桌剩余牌面，
// 仍然使用互不干扰的牌组池，保证洗牌后不会留下无法消除的散牌。
export function useShuffle(state, rng = Math.random) {
  if (!state.items.shuffle) return { ok: false, error: '洗牌已用完', state }
  if (!state.board.length) return { ok: false, error: '牌桌上没有可洗的牌', state }
  const next = cloneState(state)
  const orderTiles = peelOrder(next.board, rng)
  const fixedKinds = [...next.hand, ...next.discard].map((t) => t.kind)
  const fixed = {}
  for (const k of fixedKinds) fixed[k] = (fixed[k] || 0) + 1
  const total = remainingTiles(state)
  const blocks = planBlocks(fixed, total, rng)
  if (!blocks) return { ok: false, error: '当前状态无法洗牌', state }

  const handCounts = {}
  for (const t of next.hand) handCounts[t.kind] = (handCounts[t.kind] || 0) + 1
  const discardCounts = {}
  for (const t of next.discard) discardCounts[t.kind] = (discardCounts[t.kind] || 0) + 1
  const priority = (block) => {
    let p = 0
    for (const item of block.kinds) {
      if (handCounts[item.kind]) p = Math.max(p, 2)
      else if (discardCounts[item.kind]) p = Math.max(p, 1)
    }
    return p
  }
  const orderedBlocks = shuffleArray(blocks.slice(), rng)
  orderedBlocks.sort((a, b) => priority(b) - priority(a))

  // 从每个牌组的三张序列里把已经存在于手牌 / 舍牌区的牌扣掉，
  // 剩下的牌面按依次可消除的顺序分配给牌桌。
  const removeLeft = { ...fixed }
  const kindList = []
  for (const block of orderedBlocks) {
    for (const meld of blockToMelds(block)) {
      for (const k of meld) {
        if (removeLeft[k] > 0) {
          removeLeft[k] -= 1
          continue
        }
        kindList.push(k)
      }
    }
  }
  if (kindList.length !== orderTiles.length) {
    return { ok: false, error: '当前状态无法洗牌', state }
  }
  orderTiles.forEach((tile, i) => {
    tile.kind = kindList[i]
  })
  next.items.shuffle = false
  next.solution = fixedKinds.length === 0 ? orderTiles.map((t) => t.id) : null
  return { ok: true, state: next }
}

export function serializeState(state) {
  return JSON.stringify({
    version: 1,
    total: state.total,
    initial: state.initial,
    board: state.board,
    hand: state.hand,
    discard: state.discard,
    items: state.items,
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
  const validFull = (t) =>
    t &&
    typeof t.id === 'string' &&
    KIND_MAP[t.kind] &&
    Number.isFinite(t.x) &&
    Number.isFinite(t.y) &&
    Number.isFinite(t.layer)
  const validSimple = (t) => t && typeof t.id === 'string' && KIND_MAP[t.kind]
  if (!Array.isArray(data.initial) || !data.initial.length || !data.initial.every(validFull)) return null
  if (!Array.isArray(data.board) || !data.board.every(validFull)) return null
  if (!Array.isArray(data.hand) || data.hand.length > HAND_LIMIT || !data.hand.every(validSimple)) return null
  if (!Array.isArray(data.discard) || data.discard.length > DISCARD_LIMIT || !data.discard.every(validSimple)) return null
  if (!data.items || typeof data.items !== 'object') return null
  const items = {
    discard: Boolean(data.items.discard),
    shuffle: Boolean(data.items.shuffle),
    draw: Boolean(data.items.draw),
  }
  return {
    version: 1,
    total: data.initial.length,
    initial: data.initial.map(cloneTile),
    board: data.board.map(cloneTile),
    hand: data.hand.map((t) => ({ id: t.id, kind: t.kind })),
    discard: data.discard.map((t) => ({ id: t.id, kind: t.kind })),
    items,
    solution: null,
  }
}
