export const SAVE_KEY = 'ice-crystal-save-v1'
export const BOARD_RADIUS = 4
export const PLACE_SCORE = 1
export const CLEAR_SCORE = 20
export const PAID_SKILL_LIMIT = 10
export const SHOP_PRICES = {
  doubleScore: 30000,
  doubleCoin: 30000,
  exchange: 10000,
}

export const SKILLS = {
  blizzard: { id: 'blizzard', name: '暴风雪', text: '重新抽取三组冰晶', cost: 500, start: 4 },
  melt: { id: 'melt', name: '消融', text: '消除一个已放置的冰晶', cost: 1000, start: 3 },
  snow: { id: 'snow', name: '积雪', text: '在空格中填入一个冰晶', cost: 1000, start: 3 },
}

export const COLORS = ['#7dcea0', '#5dade2', '#f5b041', '#ec7063', '#af7ac5', '#48c9b0', '#f1948a', '#76d7c4', '#f7dc6f']

const SHAPES = [
  { id: 'one', weight: 10, cells: [[0, 0]] },
  { id: 'two-a', weight: 8, cells: [[0, 0], [1, 0]] },
  { id: 'two-b', weight: 8, cells: [[0, 0], [0, 1]] },
  { id: 'two-c', weight: 8, cells: [[0, 0], [1, -1]] },
  { id: 'three-line', weight: 7, cells: [[0, 0], [1, 0], [2, 0]] },
  { id: 'three-bend', weight: 7, cells: [[0, 0], [1, 0], [1, -1]] },
  { id: 'three-tri', weight: 7, cells: [[0, 0], [1, 0], [0, 1]] },
  { id: 'four-line', weight: 5, cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { id: 'four-rhomb', weight: 6, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { id: 'four-tri', weight: 5, cells: [[0, 0], [1, 0], [0, 1], [-1, 1]] },
  { id: 'four-l', weight: 5, cells: [[0, 0], [1, 0], [2, 0], [2, -1]] },
  { id: 'four-t', weight: 5, cells: [[0, 0], [1, 0], [2, 0], [1, -1]] },
  { id: 'four-s', weight: 5, cells: [[0, 0], [1, 0], [1, -1], [2, -1]] },
  { id: 'five-line', weight: 3, cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]] },
  { id: 'five-p', weight: 3, cells: [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0]] },
  { id: 'five-v', weight: 3, cells: [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]] },
  { id: 'hex', weight: 1, cells: [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]] },
]

export function cellKey(q, r) {
  return `${q},${r}`
}

export function parseKey(key) {
  const [q, r] = key.split(',').map(Number)
  return { q, r }
}

export function inBoard(q, r, radius = BOARD_RADIUS) {
  return Math.abs(q) <= radius && Math.abs(r) <= radius && Math.abs(q + r) <= radius
}

export function boardCells(radius = BOARD_RADIUS) {
  const cells = []
  for (let q = -radius; q <= radius; q += 1) {
    for (let r = -radius; r <= radius; r += 1) {
      if (inBoard(q, r, radius)) cells.push({ q, r, key: cellKey(q, r) })
    }
  }
  return cells
}

export function hexDistance(aq, ar, bq, br) {
  return (Math.abs(aq - bq) + Math.abs(aq + ar - bq - br) + Math.abs(ar - br)) / 2
}

export function lineMultiplier(lines) {
  if (lines <= 1) return 1
  if (lines === 2) return 2
  if (lines === 3) return 4
  if (lines === 4) return 8
  return 16
}

export function createMeta() {
  return {
    coins: 0,
    highScore: 0,
    inventory: { doubleScore: 0, doubleCoin: 0, exchange: 0 },
  }
}

export function createRun(meta = createMeta(), rng = Math.random) {
  return {
    board: {},
    tray: dealTray(rng),
    score: 0,
    coinsEarned: 0,
    charges: {
      blizzard: SKILLS.blizzard.start,
      melt: SKILLS.melt.start,
      snow: SKILLS.snow.start,
    },
    cardBuys: { doubleScore: 0, doubleCoin: 0, exchange: 0 },
    doubleScore: false,
    doubleCoin: false,
    records: [],
    over: false,
    settled: false,
    message: '从待选区选择一组冰晶，拖到棋盘上。',
  }
}

function pickWeighted(items, rng) {
  const total = items.reduce((sum, item) => sum + item.weight, 0)
  let roll = rng() * total
  for (const item of items) {
    roll -= item.weight
    if (roll <= 0) return item
  }
  return items[items.length - 1]
}

export function dealPiece(rng = Math.random, index = 0) {
  const shape = pickWeighted(SHAPES, rng)
  return {
    id: `piece-${Date.now()}-${index}-${Math.floor(rng() * 1e6)}`,
    shapeId: shape.id,
    cells: shape.cells.map(([q, r]) => [q, r]),
    color: COLORS[Math.floor(rng() * COLORS.length)],
    used: false,
  }
}

export function dealTray(rng = Math.random) {
  return [0, 1, 2].map((index) => dealPiece(rng, index))
}

export function pieceCells(piece, originQ, originR) {
  return piece.cells.map(([q, r]) => ({ q: originQ + q, r: originR + r, key: cellKey(originQ + q, originR + r) }))
}

export function canPlace(board, piece, originQ, originR) {
  return pieceCells(piece, originQ, originR).every((cell) => inBoard(cell.q, cell.r) && !board[cell.key])
}

export function canPlaceAnywhere(board, piece) {
  if (!piece || piece.used) return false
  return boardCells().some((cell) => canPlace(board, piece, cell.q, cell.r))
}

export function trayStatus(board, tray) {
  return tray.map((piece) => ({
    ...piece,
    blocked: !piece.used && !canPlaceAnywhere(board, piece),
  }))
}

export function remainingPieces(tray) {
  return tray.filter((piece) => !piece.used)
}

export function isGameOver(board, tray) {
  const left = remainingPieces(tray)
  if (!left.length) return false
  return left.every((piece) => !canPlaceAnywhere(board, piece))
}

export function findLines(board) {
  const filled = (q, r) => Boolean(board[cellKey(q, r)])
  const lines = []

  for (let r = -BOARD_RADIUS; r <= BOARD_RADIUS; r += 1) {
    const cells = []
    for (let q = -BOARD_RADIUS; q <= BOARD_RADIUS; q += 1) {
      if (inBoard(q, r)) cells.push({ q, r, key: cellKey(q, r) })
    }
    if (cells.length && cells.every((cell) => filled(cell.q, cell.r))) lines.push(cells)
  }

  for (let q = -BOARD_RADIUS; q <= BOARD_RADIUS; q += 1) {
    const cells = []
    for (let r = -BOARD_RADIUS; r <= BOARD_RADIUS; r += 1) {
      if (inBoard(q, r)) cells.push({ q, r, key: cellKey(q, r) })
    }
    if (cells.length && cells.every((cell) => filled(cell.q, cell.r))) lines.push(cells)
  }

  for (let s = -BOARD_RADIUS; s <= BOARD_RADIUS; s += 1) {
    const cells = []
    for (let q = -BOARD_RADIUS; q <= BOARD_RADIUS; q += 1) {
      const r = s - q
      if (inBoard(q, r)) cells.push({ q, r, key: cellKey(q, r) })
    }
    if (cells.length && cells.every((cell) => filled(cell.q, cell.r))) lines.push(cells)
  }

  return lines
}

function applyGain(run, meta, base, note) {
  const scoreGain = base * (run.doubleScore ? 2 : 1)
  const coinGain = base * (run.doubleCoin ? 2 : 1)
  const score = run.score + scoreGain
  const coinsEarned = run.coinsEarned + coinGain
  const coins = meta.coins + coinGain
  const highScore = Math.max(meta.highScore, score)
  const records = [...run.records, { note, scoreGain, coinGain, score }]
  return {
    run: { ...run, score, coinsEarned, records },
    meta: { ...meta, coins, highScore },
  }
}

function refillTray(run, rng) {
  if (remainingPieces(run.tray).length) return run
  return { ...run, tray: dealTray(rng), over: false, message: '新的三组冰晶已经备好。' }
}

function settleTray(run, rng) {
  return finishIfNeeded(refillTray(run, rng))
}

function refreshPlacedSlot(run, pieceId, rng, hadBlocked) {
  if (!hadBlocked) return run
  return {
    ...run,
    tray: run.tray.map((piece, index) => (piece.id === pieceId ? dealPiece(rng, index) : piece)),
    message: '放入的位置已经刷新出新的冰晶。',
  }
}

function finishIfNeeded(run) {
  if (!isGameOver(run.board, run.tray)) return { ...run, over: false }
  return { ...run, over: true, message: '待选冰晶都无法放入。可以结算本局，或使用道具。' }
}

export function resolveClears(run, meta) {
  const lines = findLines(run.board)
  if (!lines.length) return { run, meta, cleared: [] }
  const keys = [...new Set(lines.flatMap((line) => line.map((cell) => cell.key)))]
  const board = { ...run.board }
  for (const key of keys) delete board[key]
  const mult = lineMultiplier(lines.length)
  const base = keys.length * CLEAR_SCORE * mult
  const gained = applyGain(
    { ...run, board },
    meta,
    base,
    `消除 ${lines.length} 行共 ${keys.length} 格，倍率 ×${mult}，基础 ${base}`,
  )
  return {
    run: {
      ...gained.run,
      message: `消除 ${lines.length} 行，得分 +${gained.run.score - run.score}。`,
    },
    meta: gained.meta,
    cleared: keys,
    lines: lines.length,
  }
}

export function placePiece(run, meta, pieceId, originQ, originR, rng = Math.random) {
  if (run.over || run.settled) return { run, meta, cleared: [] }
  const piece = run.tray.find((item) => item.id === pieceId)
  if (!piece || piece.used) return { run, meta, cleared: [] }
  if (!canPlace(run.board, piece, originQ, originR)) {
    return { run: { ...run, message: '这里放不下这组冰晶。' }, meta, cleared: [] }
  }
  const hadBlocked = run.tray.some((item) => item.id !== pieceId && !item.used && !canPlaceAnywhere(run.board, item))
  const board = { ...run.board }
  for (const cell of pieceCells(piece, originQ, originR)) {
    board[cell.key] = piece.color
  }
  const tray = run.tray.map((item) => (item.id === pieceId ? { ...item, used: true } : item))
  const placed = applyGain(
    { ...run, board, tray, message: `放入 ${piece.cells.length} 枚冰晶。` },
    meta,
    piece.cells.length * PLACE_SCORE,
    `填充 ${piece.cells.length} 格，基础 ${piece.cells.length * PLACE_SCORE}`,
  )
  const cleared = resolveClears(placed.run, placed.meta)
  const refreshed = refreshPlacedSlot(cleared.run, pieceId, rng, hadBlocked)
  const nextRun = settleTray(refreshed, rng)
  return { run: nextRun, meta: cleared.meta, cleared: cleared.cleared, boardBeforeClear: placed.run.board }
}

export function paySkill(run, meta, skillId) {
  const skill = SKILLS[skillId]
  if (!skill) return { ok: false, run, meta, reason: '没有这个道具。' }
  if (run.charges[skillId] > 0) {
    return {
      ok: true,
      run: {
        ...run,
        charges: { ...run.charges, [skillId]: run.charges[skillId] - 1 },
      },
      meta,
    }
  }
  if (meta.coins >= skill.cost) {
    return {
      ok: true,
      run,
      meta: { ...meta, coins: meta.coins - skill.cost },
    }
  }
  if (meta.inventory.exchange > 0) {
    return {
      ok: true,
      run: { ...run, message: '道具兑换卡已自动抵扣。' },
      meta: {
        ...meta,
        inventory: { ...meta.inventory, exchange: meta.inventory.exchange - 1 },
      },
    }
  }
  return { ok: false, run, meta, reason: '金币或次数不足。' }
}

export function useBlizzard(run, meta, rng = Math.random) {
  if (run.settled) return { run, meta }
  const paid = paySkill(run, meta, 'blizzard')
  if (!paid.ok) return { run: { ...run, message: paid.reason }, meta }
  const next = finishIfNeeded({
    ...paid.run,
    tray: dealTray(rng),
    over: false,
    message: '暴风雪重新抽取了三组冰晶。',
  })
  return { run: next, meta: paid.meta }
}

export function useMelt(run, meta, key) {
  if (run.settled) return { run, meta }
  if (!run.board[key]) return { run: { ...run, message: '请选择一个已放置的冰晶。' }, meta }
  const paid = paySkill(run, meta, 'melt')
  if (!paid.ok) return { run: { ...run, message: paid.reason }, meta }
  const board = { ...paid.run.board }
  delete board[key]
  const next = settleTray({ ...paid.run, board, message: '消融掉了一枚冰晶。' }, Math.random)
  return { run: next, meta: paid.meta }
}

export function useSnow(run, meta, key, rng = Math.random) {
  if (run.settled) return { run, meta }
  const { q, r } = parseKey(key)
  if (!inBoard(q, r) || run.board[key]) return { run: { ...run, message: '请选择一个空格。' }, meta }
  const paid = paySkill(run, meta, 'snow')
  if (!paid.ok) return { run: { ...run, message: paid.reason }, meta }
  const board = { ...paid.run.board, [key]: COLORS[Math.floor(rng() * COLORS.length)] }
  const gained = applyGain({ ...paid.run, board }, paid.meta, PLACE_SCORE, '积雪填入 1 格，基础 1')
  const cleared = resolveClears(gained.run, gained.meta)
  const nextRun = settleTray(cleared.run, rng)
  return {
    run: { ...nextRun, message: cleared.cleared.length ? nextRun.message : '积雪填入了一枚冰晶。' },
    meta: cleared.meta,
    cleared: cleared.cleared,
    boardBeforeClear: gained.run.board,
  }
}

export function buyCard(meta, run, cardId) {
  const price = SHOP_PRICES[cardId]
  if (!price) return { meta, run, message: '没有这张卡。' }
  const buys = run.cardBuys || { doubleScore: 0, doubleCoin: 0, exchange: 0 }
  if (cardId === 'exchange' && buys.exchange >= PAID_SKILL_LIMIT) {
    return { meta, run, message: '道具兑换卡本局购买次数已满。' }
  }
  if (meta.coins < price) return { meta, run, message: '金币不够。' }
  return {
    meta: {
      ...meta,
      coins: meta.coins - price,
      inventory: { ...meta.inventory, [cardId]: meta.inventory[cardId] + 1 },
    },
    run: {
      ...run,
      cardBuys: { ...buys, [cardId]: (buys[cardId] || 0) + 1 },
    },
    message: '购买成功。',
  }
}

export function useCard(run, meta, cardId) {
  if (run.settled) return { run, meta, message: '本局已经结算。' }
  if (cardId === 'exchange') return { run, meta, message: '道具兑换卡会在金币或次数不足时自动抵扣。' }
  if (meta.inventory[cardId] <= 0) return { run, meta, message: '库存不足。' }
  if (cardId === 'doubleScore' && run.doubleScore) return { run, meta, message: '本局已经启用双倍得分。' }
  if (cardId === 'doubleCoin' && run.doubleCoin) return { run, meta, message: '本局已经启用双倍金币。' }
  return {
    run: {
      ...run,
      doubleScore: cardId === 'doubleScore' ? true : run.doubleScore,
      doubleCoin: cardId === 'doubleCoin' ? true : run.doubleCoin,
      message: cardId === 'doubleScore' ? '本局得分翻倍。' : '本局获得金币翻倍。',
    },
    meta: {
      ...meta,
      inventory: { ...meta.inventory, [cardId]: meta.inventory[cardId] - 1 },
    },
    message: '已使用。',
  }
}

export function settleRun(run, meta) {
  return {
    run: { ...run, settled: true, over: true, message: `本局结算：得分 ${run.score}，获得金币 ${run.coinsEarned}。` },
    meta: { ...meta, highScore: Math.max(meta.highScore, run.score) },
  }
}

export function serialize(save) {
  return JSON.stringify({ version: 1, save })
}

export function deserialize(raw) {
  const data = JSON.parse(raw)
  if (!data || data.version !== 1 || !data.save) return null
  const save = data.save
  if (save.run && !save.run.cardBuys) {
    save.run = {
      ...save.run,
      cardBuys: { doubleScore: 0, doubleCoin: 0, exchange: 0 },
    }
  }
  return save
}
