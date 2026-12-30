export const SAVE_KEY = 'ridge-dragon-save-v1'
export const COLS = 7
export const VIEW_ROWS = 11
export const METERS_PER_ROW = 2
export const BOUNDARY_EVERY = 50
export const COLORS = ['#e0a04a', '#5aa0d6', '#9b6ad6', '#5cbc7a']
export const SHAKE_TIME = 1
export const DRAGON_GRAVITY = 18
export const ROCK_GRAVITY = 14
export const CAMERA_LEAD = 3.2
export const MOVE_SPEED = 7.5
export const HURT_INVINCIBLE = 1.2
export const HAZARD_METERS = 200
export const LASER_WARN = 1.25
export const LASER_FIRE = 0.55
export const SPIKE_WARN = 0.5
export const SPIKE_EXTEND = 0.75
export const SPIKE_REST = 0.85
export const SPIKE_DIRS = ['up', 'down', 'left', 'right']

export const DIFFICULTIES = {
  easy: { id: 'easy', name: '轻松', fuelDrain: 1.4, solidChance: 0.05, spikeChance: 0.045, laserRate: 0.22 },
  normal: { id: 'normal', name: '标准', fuelDrain: 2.1, solidChance: 0.1, spikeChance: 0.06, laserRate: 0.28 },
  hard: { id: 'hard', name: '挑战', fuelDrain: 2.7, solidChance: 0.14, spikeChance: 0.08, laserRate: 0.34 },
}

export function emptyRecords() {
  return {
    easy: { best: 0, bestScore: 0 },
    normal: { best: 0, bestScore: 0 },
    hard: { best: 0, bestScore: 0 },
  }
}

export function createMeta() {
  return { records: emptyRecords(), mute: false, holdDig: true, seenHelp: false }
}

export function normalizeMeta(meta = {}, run = null) {
  const records = emptyRecords()
  for (const id of Object.keys(records)) {
    const saved = meta.records?.[id] || {}
    records[id] = {
      best: saved.best || 0,
      bestScore: saved.bestScore || 0,
    }
  }
  if (!meta.records && (meta.best || meta.bestScore)) {
    const id = run?.difficulty && records[run.difficulty] ? run.difficulty : 'easy'
    records[id] = {
      best: Math.max(records[id].best, meta.best || 0),
      bestScore: Math.max(records[id].bestScore, meta.bestScore || 0),
    }
  }
  return {
    ...createMeta(),
    ...meta,
    records,
  }
}

export function recordOf(meta, difficulty = 'easy') {
  return normalizeMeta(meta).records[difficulty] || { best: 0, bestScore: 0 }
}

export function updateRecord(meta, difficulty, depth, score) {
  const next = normalizeMeta(meta)
  const current = next.records[difficulty] || { best: 0, bestScore: 0 }
  next.records = {
    ...next.records,
    [difficulty]: {
      best: Math.max(current.best, depth || 0),
      bestScore: Math.max(current.bestScore, score || 0),
    },
  }
  return next
}

export function createRun(difficulty = 'easy', rng = Math.random) {
  const run = {
    difficulty,
    rows: [],
    player: { x: 3, tx: 3, y: 2, facing: 'down', vy: 0, onGround: true, fallFrom: 2 },
    fuel: 100,
    lives: 3,
    score: 0,
    depth: 0,
    maxDepth: 0,
    combo: 0,
    comboTimer: 0,
    shield: 0,
    thunder: 0,
    invincible: 0,
    rolling: 0,
    nextLifeScore: 60000,
    pendingFalls: [],
    fallingRocks: [],
    lasers: [],
    over: false,
    paused: false,
    prompt: '',
    promptUntil: 0,
    reachedMarks: [],
    message: '先挖脚下的同色岩砖。',
  }
  for (let y = 0; y < 10; y += 1) run.rows.push(makeRow(y, difficulty, rng, true))
  ensureRows(run, 48, rng)
  return run
}

export function metersOf(row) {
  return Math.max(0, (Math.floor(row) - 2) * METERS_PER_ROW)
}

export function ensureRows(run, until, rng = Math.random) {
  while (run.rows.length <= until) {
    run.rows.push(makeRow(run.rows.length, run.difficulty, rng, false))
  }
}

function makeRow(y, difficulty, rng, opening) {
  const diff = DIFFICULTIES[difficulty] || DIFFICULTIES.easy
  if (y < 3) return Array.from({ length: COLS }, () => emptyTile())
  if (y > 2 && (y - 2) % BOUNDARY_EVERY === 0) {
    return Array.from({ length: COLS }, () => ({ type: 'boundary', hp: 1 }))
  }
  if (y <= 7) {
    return Array.from({ length: COLS }, (_, x) => {
      if (y === 3 && x === 3) return colorTile(0)
      if (rng() < 0.08) return { type: 'crystal' }
      return colorTile(Math.floor(rng() * 4))
    })
  }
  return Array.from({ length: COLS }, () => {
    const roll = rng()
    if (opening && roll < 0.12) return emptyTile()
    if (roll < 0.07) return { type: 'crystal' }
    if (roll < 0.11) return { type: 'item', item: pickItem(rng) }
    if (roll < 0.11 + diff.solidChance) return { type: 'solid', hp: 2 + Math.floor(rng() * 2) }
    if (roll < 0.15 + diff.solidChance) return { type: 'fixed' }
    if (metersOf(y) >= HAZARD_METERS && roll < 0.15 + diff.solidChance + diff.spikeChance) {
      return spikeTile(SPIKE_DIRS[Math.floor(rng() * SPIKE_DIRS.length)])
    }
    return colorTile(Math.floor(rng() * 4))
  })
}

function pickItem(rng) {
  return ['drill', 'shield', 'thunder', 'wind'][Math.floor(rng() * 4)]
}

function emptyTile() {
  return { type: 'empty' }
}

function colorTile(color) {
  return { type: 'color', color }
}

function spikeTile(dir = 'down') {
  return { type: 'spike', dir, phase: 'idle', timer: 0, armed: false }
}

export function hazardsUnlocked(run) {
  return metersOf(run.player.y) >= HAZARD_METERS || (run.maxDepth || 0) >= HAZARD_METERS
}

export function tileAt(run, x, y) {
  if (x < 0 || x >= COLS || y < 0) return { type: 'fixed' }
  ensureRows(run, y + 2)
  return run.rows[y][x]
}

export function setTile(run, x, y, tile) {
  ensureRows(run, y + 2)
  run.rows[y][x] = tile
}

export function isSolidSupport(tile) {
  return tile && tile.type !== 'empty' && tile.type !== 'crystal' && tile.type !== 'item'
}

export function connectedColors(run, x, y) {
  const start = tileAt(run, x, y)
  if (start.type !== 'color') return []
  const seen = new Set()
  const stack = [[x, y]]
  const found = []
  while (stack.length) {
    const [cx, cy] = stack.pop()
    const key = `${cx},${cy}`
    if (seen.has(key)) continue
    seen.add(key)
    const tile = tileAt(run, cx, cy)
    if (tile.type !== 'color' || tile.color !== start.color) continue
    found.push([cx, cy])
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1])
  }
  return found
}

export function facingDelta(facing) {
  if (facing === 'left') return [-1, 0]
  if (facing === 'right') return [1, 0]
  if (facing === 'up') return [0, -1]
  return [0, 1]
}

export function playerTileX(player) {
  return Math.round(player.tx ?? player.x)
}

export function digTarget(run) {
  const { y, facing } = run.player
  const [dx, dy] = facingDelta(facing)
  return { x: playerTileX(run.player) + dx, y: Math.round(y) + dy }
}

export function cloneRun(run) {
  return {
    ...run,
    rows: run.rows.map((row) => row.map((tile) => ({ ...tile }))),
    player: { ...run.player },
    pendingFalls: run.pendingFalls.map((item) => ({ ...item })),
    fallingRocks: (run.fallingRocks || []).map((rock) => ({ ...rock, tile: { ...rock.tile } })),
    lasers: run.lasers.map((laser) => ({ ...laser })),
    reachedMarks: [...run.reachedMarks],
  }
}

export function applyDig(run, rng = Math.random) {
  run = cloneRun(run)
  if (run.over || run.paused || run.rolling > 0) return run
  const airborne = !run.player.onGround && (run.player.y - (run.player.fallFrom ?? run.player.y) >= 0.8)
  if (airborne && run.player.facing === 'down') return diveDig(run, rng)
  const target = digTarget(run)
  const tile = tileAt(run, target.x, target.y)
  if (tile.type === 'empty' || tile.type === 'crystal' || tile.type === 'item') {
    return { ...run, message: '这边没有可挖的岩砖。' }
  }
  if (tile.type === 'fixed') return { ...run, message: '固定岩挖不破，从侧面绕过去。' }
  if (tile.type === 'spike') return { ...run, message: '针刺靠近会伸出，等它收回再通过。' }
  if (tile.type === 'solid' && run.thunder <= 0) {
    const hp = tile.hp - 1
    setTile(run, target.x, target.y, hp > 0 ? { ...tile, hp } : emptyTile())
    return checkBoundary({
      ...settleBoard(run, rng),
      score: run.score + 8,
      message: hp > 0 ? '坚固砖还要再挖一次。' : '坚固砖被挖开了。',
    })
  }
  if (tile.type === 'boundary' || tile.type === 'solid') {
    setTile(run, target.x, target.y, emptyTile())
    return checkBoundary(settleBoard(run, rng))
  }
  const group = connectedColors(run, target.x, target.y)
  for (const [gx, gy] of group) setTile(run, gx, gy, emptyTile())
  const combo = run.comboTimer > 0 ? run.combo + 1 : 1
  const gained = group.length * 10 * combo
  return checkBoundary(settleBoard({
    ...run,
    combo,
    comboTimer: 1,
    score: run.score + gained,
    message: `清除 ${group.length} 块同色岩砖，连击 ${combo}，得分 +${gained}。`,
  }, rng))
}

function diveDig(run, rng) {
  const drop = Math.max(0, run.player.y - (run.player.fallFrom ?? run.player.y))
  if (drop < 3) return { ...run, message: '落差还不够，再跳得高一些才能俯冲。' }
  let smashed = 0
  let y = Math.round(run.player.y) + 1
  const x = playerTileX(run.player)
  while (smashed < 3) {
    const tile = tileAt(run, x, y)
    if (tile.type === 'fixed' || tile.type === 'boundary' || tile.type === 'spike' || tile.type === 'empty') break
    if (tile.type === 'color' || tile.type === 'solid' || tile.type === 'crystal' || tile.type === 'item') {
      setTile(run, x, y, emptyTile())
      smashed += 1
      y += 1
      continue
    }
    break
  }
  return checkBoundary(settleBoard({
    ...run,
    player: { ...run.player, y: run.player.y + Math.min(3, smashed || 1), vy: 4, onGround: false },
    score: run.score + smashed * 12,
    message: smashed ? `俯冲砸开 ${smashed} 块岩砖。` : '俯冲没有砸到岩砖。',
  }, rng))
}

export function isSupportTile(tile) {
  return isSolidSupport(tile) || tile?.type === 'crystal' || tile?.type === 'item' || tile?.type === 'boundary'
}

export function isPlayerSupport(tile) {
  return isSolidSupport(tile) || tile?.type === 'boundary'
}

export function canFallTile(tile) {
  return Boolean(tile) && isSolidSupport(tile) && tile.type !== 'fixed' && tile.type !== 'boundary' && tile.type !== 'spike'
}

export function settleBoard(run) {
  const previous = new Map((run.pendingFalls || []).map((item) => [`${item.x},${item.y}`, item]))
  const pending = []
  const top = Math.max(0, Math.floor(run.player.y) - 14)
  const bottom = Math.min(run.rows.length - 2, Math.floor(run.player.y) + 22)
  for (let y = bottom; y >= top; y -= 1) {
    for (let x = 0; x < COLS; x += 1) {
      const tile = run.rows[y]?.[x]
      if (!canFallTile(tile)) continue
      if (!hasSupport(run, x, y)) {
        const old = previous.get(`${x},${y}`)
        pending.push(old ? { ...old } : { x, y, wait: SHAKE_TIME })
      }
    }
  }
  return { ...run, pendingFalls: pending, fallingRocks: run.fallingRocks || [] }
}

function hasSupport(run, x, y) {
  if (tileAt(run, x, y).type === 'fixed') return true
  const below = tileAt(run, x, y + 1)
  if (isSupportTile(below)) return true
  const left = tileAt(run, x - 1, y)
  const right = tileAt(run, x + 1, y)
  return left.type === 'fixed' || right.type === 'fixed'
}

export function cameraY(run) {
  return Math.max(0, run.player.y - CAMERA_LEAD)
}

export function tickFalls(run, dt) {
  let next = run
  const fallingRocks = [...(next.fallingRocks || [])]
  const pending = []
  for (const item of next.pendingFalls || []) {
    const wait = item.wait - dt
    if (wait > 0) {
      pending.push({ ...item, wait })
      continue
    }
    const tile = tileAt(next, item.x, item.y)
    if (!canFallTile(tile)) continue
    if (hasSupport(next, item.x, item.y)) continue
    setTile(next, item.x, item.y, emptyTile())
    fallingRocks.push({
      x: item.x,
      y: item.y,
      vy: 0,
      tile: { ...tile },
      struck: false,
    })
  }
  return settleBoard({ ...next, pendingFalls: pending, fallingRocks })
}

export function tickFallingRocks(run, dt) {
  const camY = cameraY(run)
  const kept = []
  let next = run
  for (const rock of run.fallingRocks || []) {
    const current = { ...rock, tile: { ...rock.tile } }
    current.vy += ROCK_GRAVITY * dt
    current.y += current.vy * dt
    if (current.y + 1 < camY) continue
    const hit = rockHitsDragon(next, current)
    if (hit && !current.struck) {
      next = crushByRock(next)
      continue
    }
    const landY = landingRow(next, current)
    if (landY != null) {
      setTile(next, current.x, landY, current.tile)
      continue
    }
    kept.push(current)
  }
  return settleBoard({ ...next, fallingRocks: kept })
}

function rockHitsDragon(run, rock) {
  if (Math.round(run.player.x) !== rock.x) return false
  const headTop = run.player.y + 0.02
  const headBottom = run.player.y + 0.4
  const rockBottom = rock.y + 1
  return rockBottom >= headTop && rock.y <= headBottom
}

function crushByRock(run) {
  if (run.invincible > 0 || run.rolling > 0 || run.thunder > 0) return run
  return hurt(run, '被落石砸中。')
}

function landingRow(run, rock) {
  const probe = Math.floor(rock.y + 1)
  const below = tileAt(run, rock.x, probe)
  if (!isSupportTile(below)) return null
  if (rock.y + 1 < probe) return null
  const landY = probe - 1
  if (landY < 0) return 0
  const occupant = tileAt(run, rock.x, landY)
  if (occupant.type !== 'empty' && occupant.type !== 'crystal' && occupant.type !== 'item') return null
  if (Math.round(run.player.x) === rock.x && Math.round(run.player.y) === landY) {
    const above = landY - 1
    if (above >= 0 && tileAt(run, rock.x, above).type === 'empty') return above
    return null
  }
  return landY
}

export function checkBoundary(run) {
  const mark = Math.floor(metersOf(run.player.y) / 100)
  let next = run
  if (mark > 0 && !run.reachedMarks.includes(mark)) {
    next = {
      ...next,
      reachedMarks: [...run.reachedMarks, mark],
      prompt: `已向下 ${mark * 100} 米`,
      promptUntil: 2.2,
    }
  }
  const boundaryY = 2 + Math.ceil((Math.floor(run.player.y) - 1) / BOUNDARY_EVERY) * BOUNDARY_EVERY
  if (boundaryY > 0 && run.rows[boundaryY] && run.rows[boundaryY].every((tile) => tile.type === 'empty')) {
    next = {
      ...next,
      rolling: 1.1,
      invincible: 1.4,
      player: { ...next.player, y: boundaryY + 1, vy: 0, onGround: false },
      message: '分界层已击穿，翻滚冲向下层。',
    }
  }
  return updateDepth(next)
}

export function updateDepth(run) {
  const depth = metersOf(run.player.y)
  const mark = Math.floor(depth / 100)
  let next = {
    ...run,
    depth,
    maxDepth: Math.max(run.maxDepth, depth),
  }
  if (mark > 0 && !next.reachedMarks.includes(mark)) {
    next = {
      ...next,
      reachedMarks: [...next.reachedMarks, mark],
      prompt: `已向下 ${mark * 100} 米`,
      promptUntil: 2.2,
    }
  }
  return next
}

export function movePlayer(run, dir) {
  run = cloneRun(run)
  if (run.over || run.paused || run.rolling > 0) return run
  const player = { ...run.player }
  if (player.tx == null) player.tx = player.x
  if (dir === 'left' || dir === 'right') {
    player.facing = dir
    const nx = playerTileX(player) + (dir === 'left' ? -1 : 1)
    if (canOccupy(run, nx, Math.round(player.y))) player.tx = nx
  } else if (dir === 'up') {
    player.facing = 'up'
  } else if (dir === 'down') {
    player.facing = 'down'
  }
  return pickup({ ...run, player })
}

export function jumpPlayer(run) {
  run = cloneRun(run)
  if (run.over || run.paused || run.rolling > 0 || !run.player.onGround) return run
  return {
    ...run,
    player: {
      ...run.player,
      y: run.player.y - 1.4,
      vy: -6,
      onGround: false,
      facing: 'up',
      fallFrom: run.player.y,
    },
  }
}

export function canOccupy(run, x, y) {
  if (x < 0 || x >= COLS || y < 0) return false
  const tile = tileAt(run, x, Math.round(y))
  return tile.type === 'empty' || tile.type === 'crystal' || tile.type === 'item' || (tile.type === 'spike' && tile.phase !== 'extend' && !tile.armed)
}

export function pickup(run) {
  const x = playerTileX(run.player)
  const y = Math.round(run.player.y)
  const tile = tileAt(run, x, y)
  if (tile.type === 'crystal') {
    setTile(run, x, y, emptyTile())
    return { ...run, fuel: Math.min(100, run.fuel + 25), score: run.score + 40, message: '捡到燃素结晶，燃料 +25。' }
  }
  if (tile.type === 'item') {
    setTile(run, x, y, emptyTile())
    return applyItem(run, tile.item)
  }
  return run
}

export function applyItem(run, item) {
  if (item === 'shield') return { ...run, shield: run.shield + 1, message: '获得岩盾，可挡住一次伤害。' }
  if (item === 'thunder') return { ...run, thunder: 9, message: '雷强化发动，九秒内更快也更安全。' }
  if (item === 'drill') {
    let y = Math.round(run.player.y) + 1
    for (let i = 0; i < 6; i += 1) {
      const tile = tileAt(run, playerTileX(run.player), y)
      if (tile.type === 'fixed' || tile.type === 'boundary' || tile.type === 'spike') break
      setTile(run, playerTileX(run.player), y, emptyTile())
      y += 1
    }
    return settleBoard({ ...run, invincible: Math.max(run.invincible, 0.8), message: '焰钻向下钻开一条通路。' })
  }
  if (item === 'wind') {
    const reach = run.thunder > 0 ? 10 : 5
    const color = Math.floor(Math.random() * 4)
    const py = Math.round(run.player.y)
    for (let y = py - reach; y <= py + reach; y += 1) {
      if (y < 0) continue
      for (let x = 0; x < COLS; x += 1) {
        if (tileAt(run, x, y).type === 'color') setTile(run, x, y, colorTile(color))
      }
    }
    return { ...run, message: '风道具把附近普通砖换成了同色。' }
  }
  return run
}

export function stepRun(run, dt, rng = Math.random) {
  run = cloneRun(run)
  if (run.over || run.paused) return run
  ensureRows(run, Math.round(run.player.y) + 24, rng)
  let next = {
    ...run,
    thunder: Math.max(0, run.thunder - dt),
    invincible: Math.max(0, run.invincible - dt),
    rolling: Math.max(0, run.rolling - dt),
    promptUntil: Math.max(0, run.promptUntil - dt),
    comboTimer: Math.max(0, run.comboTimer - dt),
    fuel: Math.max(0, run.fuel - (DIFFICULTIES[run.difficulty] || DIFFICULTIES.easy).fuelDrain * dt * (run.thunder > 0 ? 0.6 : 1)),
  }
  if (next.comboTimer <= 0) next.combo = 0
  next = tickFalls(next, dt)
  next = stepPlayer(next, dt)
  next = tickFallingRocks(next, dt)
  next = pickup(next)
  next = hazardCheck(next)
  next = updateDepth(next)
  if (next.score >= next.nextLifeScore) {
    next = { ...next, lives: next.lives + 1, nextLifeScore: next.nextLifeScore + 60000, message: '得分达到奖励，生命 +1。' }
  }
  if (next.fuel <= 0) next = hurt(next, '燃料耗尽。')
  if (next.lives <= 0) next = { ...next, over: true, message: '试炼结束。可以重新开始，或返回合辑。' }
  if (next.promptUntil <= 0) next = { ...next, prompt: '' }
  tickSpikes(next, dt)
  tickLasers(next, dt, rng)
  return next
}

function stepPlayer(run, dt) {
  const player = { ...run.player }
  const speed = run.thunder > 0 ? 1.25 : 1
  if (player.tx == null) player.tx = player.x
  const dx = player.tx - player.x
  if (Math.abs(dx) > 0.001) {
    const step = Math.sign(dx) * Math.min(Math.abs(dx), MOVE_SPEED * dt * speed)
    player.x += step
  } else {
    player.x = player.tx
  }
  if (player.onGround) player.fallFrom = player.y
  player.vy += DRAGON_GRAVITY * dt
  player.y += player.vy * dt * speed
  const x = playerTileX(player)
  const standY = Math.floor(player.y + 0.001)
  const below = tileAt(run, x, standY + 1)
  if (player.vy >= 0 && isPlayerSupport(below) && player.y >= standY - 0.02) {
    player.y = standY
    player.vy = 0
    player.onGround = true
    player.fallFrom = player.y
  } else {
    player.onGround = false
  }
  if (player.y < 0) player.y = 0
  return { ...run, player }
}

function hazardCheck(run) {
  if (run.invincible > 0 || run.rolling > 0) return run
  const x = playerTileX(run.player)
  const y = Math.round(run.player.y)
  if (spikeHits(run, x, y)) return hurt(run, '踩到了针刺。')
  if (run.lasers.some((laser) => laser.phase === 'fire' && ((laser.dir === 'v' && laser.x === x) || (laser.dir === 'h' && laser.y === y)))) {
    return hurt(run, '被激光击中。')
  }
  return run
}

function hurt(run, reason) {
  if (run.shield > 0) return { ...run, shield: run.shield - 1, invincible: 0.8, message: '岩盾挡住了伤害。' }
  if (run.thunder > 0) return run
  return { ...run, lives: run.lives - 1, fuel: Math.max(30, run.fuel), invincible: HURT_INVINCIBLE, message: `${reason}生命 -1。` }
}

function spikeHits(run, x, y) {
  const here = tileAt(run, x, y)
  if (here.type === 'spike' && (here.phase === 'extend' || here.armed)) return true
  const checks = [
    [x, y + 1, 'up'],
    [x, y - 1, 'down'],
    [x + 1, y, 'left'],
    [x - 1, y, 'right'],
  ]
  return checks.some(([sx, sy, dir]) => {
    const tile = tileAt(run, sx, sy)
    return tile.type === 'spike' && (tile.phase === 'extend' || tile.armed) && (tile.dir || 'down') === dir
  })
}

export function tickSpikes(run, dt) {
  const px = playerTileX(run.player)
  const py = Math.round(run.player.y)
  const top = Math.max(0, py - 10)
  const bottom = Math.min(run.rows.length - 1, py + 14)
  for (let y = top; y <= bottom; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const tile = run.rows[y]?.[x]
      if (!tile || tile.type !== 'spike') continue
      if (!tile.dir) tile.dir = 'down'
      if (!tile.phase) tile.phase = tile.armed ? 'extend' : 'idle'
      const nearby = Math.abs(x - px) + Math.abs(y - py) <= 2
      tile.timer = Math.max(0, (tile.timer || 0) - dt)
      if (tile.phase === 'idle' && nearby) {
        tile.phase = 'warn'
        tile.timer = SPIKE_WARN
      } else if (tile.phase === 'warn' && tile.timer <= 0) {
        tile.phase = 'extend'
        tile.timer = SPIKE_EXTEND
      } else if (tile.phase === 'extend' && tile.timer <= 0) {
        tile.phase = 'rest'
        tile.timer = SPIKE_REST
      } else if (tile.phase === 'rest' && tile.timer <= 0) {
        tile.phase = nearby ? 'warn' : 'idle'
        tile.timer = nearby ? SPIKE_WARN : 0
      }
      tile.armed = tile.phase === 'extend'
    }
  }
}

export function tickLasers(run, dt, rng = Math.random) {
  if (!hazardsUnlocked(run)) {
    run.lasers = []
    return
  }
  run.lasers = (run.lasers || [])
    .map((laser) => {
      const next = normalizeLaser(laser)
      next.timer -= dt
      if (next.phase === 'warn' && next.timer <= 0) {
        next.phase = 'fire'
        next.timer = LASER_FIRE
      }
      return next
    })
    .filter((laser) => !(laser.phase === 'fire' && laser.timer <= 0))
  const diff = DIFFICULTIES[run.difficulty] || DIFFICULTIES.easy
  if (run.lasers.length < 2 && rng() < dt * diff.laserRate) {
    const vertical = rng() < 0.5
    run.lasers.push({
      dir: vertical ? 'v' : 'h',
      x: Math.floor(rng() * COLS),
      y: Math.max(0, Math.round(run.player.y) + Math.floor(rng() * 5) - 1),
      phase: 'warn',
      timer: LASER_WARN,
    })
  }
}

function normalizeLaser(laser) {
  if (laser.phase) return { ...laser, timer: laser.timer ?? LASER_WARN }
  if ((laser.warn || 0) > 0) return { dir: laser.dir, x: laser.x, y: laser.y, phase: 'warn', timer: laser.warn }
  return { dir: laser.dir, x: laser.x, y: laser.y, phase: 'fire', timer: Math.max(0.05, laser.fire || LASER_FIRE) }
}

export function serialize(save) {
  return JSON.stringify({ version: 1, save })
}

export function deserialize(raw) {
  const data = JSON.parse(raw)
  if (!data || data.version !== 1 || !data.save) return null
  return {
    meta: normalizeMeta(data.save.meta || {}, data.save.run),
    run: data.save.run
      ? {
        ...data.save.run,
        fallingRocks: data.save.run.fallingRocks || [],
        pendingFalls: data.save.run.pendingFalls || [],
        lasers: data.save.run.lasers || [],
        rows: (data.save.run.rows || []).map((row) => row.map((tile) => (
          tile?.type === 'spike'
            ? { ...spikeTile(tile.dir || 'down'), ...tile, dir: tile.dir || 'down', phase: tile.phase || (tile.armed ? 'extend' : 'idle') }
            : tile
        ))),
        player: data.save.run.player
          ? { ...data.save.run.player, tx: data.save.run.player.tx ?? data.save.run.player.x }
          : data.save.run.player,
      }
      : null,
  }
}
