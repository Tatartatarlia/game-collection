export const MAX_JUMPS = 4
export const MAX_PENALTY = 200
export const COL_W = 64
export const PX_PER_METER = 80
export const SEGMENTS_PER_STAGE = 5
export const GRAVITY = 1900
export const JUMP_V = 700
export const SLAM_V = 1700
export const CHOP_V = 700
export const SLAM_CHOP_V = 1050
export const AIR_SPEED = 230
export const MAX_FALL = 1000
export const SPIKE_H = 26
export const START_OFFSET = 110
export const VOID_Y = -170
export const RESPAWN_DELAY = 0.7

export const SHAPES = [
  { id: 'loaf', name: '软面包', h: 30 },
  { id: 'slab', name: '方糕', h: 24 },
  { id: 'crisp', name: '薄脆饼', h: 16 },
  { id: 'round', name: '马卡龙', h: 26 },
  { id: 'bun', name: '小圆包', h: 28 },
  { id: 'jelly', name: '果冻', h: 28 },
  { id: 'cake', name: '夹心蛋糕', h: 30 },
  { id: 'roll', name: '瑞士卷', h: 30 },
]

export const COLORS = [
  '#f2706b', '#f6a04d', '#f7cf4f', '#8fcf6a', '#4fc3a1',
  '#5aaee8', '#9a83e6', '#ef8fc0', '#b9784f', '#e8c48f',
]

const STAGES = ['疏排', '错落', '层叠', '密阵', '高塔', '盛宴']

export function stageOf(index) {
  const n = Math.floor(index / SEGMENTS_PER_STAGE)
  return {
    number: n + 1,
    name: STAGES[Math.min(n, STAGES.length - 1)],
    part: (index % SEGMENTS_PER_STAGE) + 1,
  }
}

// 仅用于生成路段间距，保持数值不变以兼容旧存档
function speedOf(index) {
  return 250 + Math.min(110, index * 4)
}

function makeRng(seed, index) {
  let a = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(index + 1, 0xc2b2ae35)) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function makeSegment(seed, index, startX) {
  const rng = makeRng(seed, index)
  const between = (lo, hi) => lo + rng() * (hi - lo)
  const pick = (n) => Math.floor(rng() * n)
  const level = Math.min(1, index / 25)
  const speed = speedOf(index)

  const spikeCount = pick(3)
  const groups = 3 + pick(2)
  // 把尖刺分散插进食物组之间
  // 第一段路的开头先让玩家切到食物
  const slots = Array.from({ length: groups + 1 }, (_, i) => i).filter((i) => index > 0 || i > 0)
  const spikeSlots = new Set()
  for (let i = 0; i < spikeCount; i++) spikeSlots.add(slots.splice(pick(slots.length), 1)[0])

  const columns = []
  const spikes = []
  const counts = SHAPES.map(() => 0)
  let cursor = startX + 300

  for (let g = 0; g <= groups; g++) {
    if (spikeSlots.has(g)) {
      const w = Math.round(between(60, 90 + level * 50))
      cursor += 40
      spikes.push({ x: cursor, w })
      cursor += w + speed * 0.75
    }
    if (g === groups) break
    const n = 1 + pick(3 + Math.round(level * 2))
    const base = between(90, 190 + level * 120)
    for (let c = 0; c < n; c++) {
      const target = Math.max(60, Math.min(320, base + between(-50, 50)))
      const pieces = []
      let y = 0
      while (y < target) {
        const shape = pick(SHAPES.length)
        const color = pick(COLORS.length)
        const h = SHAPES[shape].h
        pieces.push({ shape, color, y, h, cut: false })
        counts[shape]++
        y += h
      }
      columns.push({ x: cursor + COL_W / 2, w: COL_W, pieces })
      cursor += COL_W + (c < n - 1 ? 10 : 0)
    }
    cursor += between(120 - level * 30, 190 - level * 40)
  }

  const endX = cursor + 40
  const gap = Math.round(between(110, 150 + level * 110))
  const top = counts.indexOf(Math.max(...counts))
  return {
    index,
    startX,
    endX,
    gap,
    columns,
    spikes,
    theme: `${SHAPES[top].name}拼盘`,
  }
}

export function columnTop(col) {
  for (let i = col.pieces.length - 1; i >= 0; i--) {
    if (!col.pieces[i].cut) return col.pieces[i].y + col.pieces[i].h
  }
  return 0
}

function freshKnife(x) {
  return { x, y: 0, vy: 0, grounded: true, jumps: 0, slamming: false, chop: 0, flip: 0 }
}

function ensureSegments(run) {
  let last = run.segments[run.segments.length - 1]
  while (last.index < run.seg + 2) {
    last = makeSegment(run.seed, last.index + 1, last.endX + last.gap)
    run.segments.push(last)
  }
  run.segments = run.segments.filter((s) => s.index >= run.seg - 1)
}

export function currentSegment(run) {
  return run.segments.find((s) => s.index === run.seg)
}

export function createRun(seed = Math.floor(Math.random() * 2 ** 31)) {
  const run = {
    seed,
    seg: 0,
    originX: 0,
    segments: [makeSegment(seed, 0, 0)],
    knife: freshKnife(START_OFFSET),
    score: 0,
    peakScore: 0,
    cutCount: 0,
    combo: 0,
    lastCombo: 0,
    maxCombo: 0,
    farthest: 0,
    fails: 0,
    respawn: 0,
    events: [],
  }
  ensureSegments(run)
  return run
}

export function metersOf(run) {
  return Math.max(0, Math.floor((run.knife.x - START_OFFSET) / PX_PER_METER))
}

function endCombo(run) {
  run.combo = 0
}

export function jump(run) {
  const k = run.knife
  if (run.respawn > 0 || k.jumps >= MAX_JUMPS || k.y < -40) return false
  k.vy = JUMP_V
  k.grounded = false
  k.slamming = false
  k.chop = 0
  k.jumps++
  k.flip = 1
  endCombo(run)
  run.events.push({ type: 'jump', n: k.jumps })
  return true
}

export function slam(run) {
  const k = run.knife
  if (run.respawn > 0 || k.grounded || k.slamming) return false
  k.slamming = true
  k.vy = -SLAM_V
  k.flip = 0
  run.events.push({ type: 'slam' })
  return true
}

function fail(run, reason) {
  const penalty = Math.min(MAX_PENALTY, run.score)
  run.score -= penalty
  run.fails++
  run.respawn = RESPAWN_DELAY
  endCombo(run)
  run.events.push({ type: 'fail', reason, penalty, x: run.knife.x, y: run.knife.y })
}

function toStart(run) {
  run.knife = freshKnife(currentSegment(run).startX + START_OFFSET)
  run.respawn = 0
  endCombo(run)
}

export function restartSegment(run) {
  toStart(run)
  run.events.push({ type: 'respawn' })
}

function onGround(run, x) {
  return run.segments.some((s) => x >= s.startX - 6 && x <= s.endX + 6)
}

// 刀下落时只切它下方的食物，上方的食物留在原处
function chopColumns(run, prevY) {
  const k = run.knife
  const seg = currentSegment(run)
  for (const col of seg.columns) {
    if (Math.abs(col.x - k.x) > col.w / 2 + 12) continue
    const top = columnTop(col)
    if (top <= 0 || k.y > top) continue
    for (let i = col.pieces.length - 1; i >= 0; i--) {
      const p = col.pieces[i]
      // 刀口卡在某块中间时，按这块食物的大半在刀下还是刀上判断
      if (p.cut || prevY < p.y + p.h / 2) continue
      if (p.y + p.h < k.y) break
      p.cut = true
      run.cutCount++
      run.combo++
      run.lastCombo = run.combo
      run.maxCombo = Math.max(run.maxCombo, run.combo)
      const points = 20 + Math.min(run.combo, 20) * 2
      run.score += points
      run.peakScore = Math.max(run.peakScore, run.score)
      k.jumps = 0
      k.chop = 0.12
      run.events.push({ type: 'cut', x: col.x, y: p.y + p.h / 2, w: col.w, h: p.h, color: p.color, shape: p.shape, points, combo: run.combo })
    }
  }
}

export function step(run, dt) {
  if (run.respawn > 0) {
    run.respawn -= dt
    if (run.respawn <= 0) restartSegment(run)
    return
  }
  const k = run.knife
  const prevY = k.y
  // 只有跳跃在空中时才前进；站在地上、主动下落或切食物时不横移
  if (!k.grounded && !k.slamming && k.chop <= 0) k.x += AIR_SPEED * dt
  k.chop = Math.max(0, k.chop - dt)
  k.flip = Math.max(0, k.flip - dt * 2.6)

  let seg = currentSegment(run)
  const next = run.segments.find((s) => s.index === run.seg + 1)
  if (next && k.x >= next.startX && k.y >= -12) {
    run.seg = next.index
    ensureSegments(run)
    seg = next
    run.events.push({ type: 'segment', index: seg.index })
  }
  run.farthest = Math.max(run.farthest, metersOf(run))

  if (k.grounded) {
    if (!onGround(run, k.x)) {
      k.grounded = false
      k.vy = 0
      k.jumps = 1 // 走出边缘算用掉第一段跳
    }
  }

  if (!k.grounded) {
    if (k.chop > 0) k.vy = -(k.slamming ? SLAM_CHOP_V : CHOP_V)
    else if (k.slamming) k.vy = -SLAM_V
    else k.vy = Math.max(-MAX_FALL, k.vy - GRAVITY * dt)
    k.y += k.vy * dt
    if (k.vy < 0 && prevY >= 0) chopColumns(run, prevY)

    if (k.y <= 0 && prevY >= -12 && onGround(run, k.x)) {
      k.y = 0
      k.vy = 0
      k.grounded = true
      k.jumps = 0
      k.chop = 0
      k.flip = 0
      run.events.push({ type: 'land', slam: k.slamming, x: k.x })
      k.slamming = false
      endCombo(run)
    } else if (k.y < VOID_Y) {
      fail(run, 'void')
      return
    }
  }

  if (k.y < SPIKE_H - 6) {
    for (const s of seg.spikes) {
      if (k.x > s.x + 4 && k.x < s.x + s.w - 4) {
        fail(run, 'spike')
        return
      }
    }
  }
}

export function createMeta() {
  return { bestMeters: 0, bestScore: 0, sfx: true, music: true }
}

export function updateMeta(meta, run) {
  if (!run) return meta
  return {
    ...meta,
    bestMeters: Math.max(meta.bestMeters, run.farthest),
    bestScore: Math.max(meta.bestScore, run.peakScore, run.score),
  }
}

export function serialize({ meta, run }) {
  let saved = null
  if (run) {
    const seg = currentSegment(run)
    saved = {
      seed: run.seed,
      seg: run.seg,
      startX: seg.startX,
      x: run.respawn > 0 ? seg.startX + START_OFFSET : run.knife.x,
      score: run.score,
      cutCount: run.cutCount,
      lastCombo: run.lastCombo,
      maxCombo: run.maxCombo,
      farthest: run.farthest,
      fails: run.fails,
      cut: seg.columns.map((c) => c.pieces.map((p) => (p.cut ? '1' : '0')).join('')),
    }
  }
  return JSON.stringify({ v: 1, meta: updateMeta(meta, run), run: saved })
}

const num = (v, d = 0) => (Number.isFinite(v) && v >= 0 ? v : d)

export function deserialize(raw) {
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    return { meta: createMeta(), run: null }
  }
  const m = data?.meta || {}
  const meta = {
    bestMeters: num(m.bestMeters),
    bestScore: num(m.bestScore),
    sfx: m.sfx !== false,
    music: m.music !== false,
  }
  const r = data?.run
  if (!r || !Number.isInteger(r.seg) || r.seg < 0 || !Number.isFinite(r.seed) || !Number.isFinite(r.startX)) {
    return { meta, run: null }
  }
  const seg = makeSegment(r.seed, r.seg, r.startX)
  seg.columns.forEach((c, i) => {
    const saved = r.cut?.[i]
    if (typeof saved === 'string') {
      c.pieces.forEach((p, j) => { p.cut = saved[j] === '1' })
      return
    }
    // 旧存档只记录从顶部切掉的块数
    const n = Math.min(c.pieces.length, num(saved))
    for (let j = 0; j < n; j++) c.pieces[c.pieces.length - 1 - j].cut = true
  })
  let x = num(r.x, seg.startX + START_OFFSET)
  const unsafe = x < seg.startX + START_OFFSET || x > seg.endX - 150 ||
    seg.spikes.some((s) => x > s.x - 160 && x < s.x + s.w + 20)
  if (unsafe) x = seg.startX + START_OFFSET
  const run = {
    seed: r.seed,
    seg: r.seg,
    segments: [seg],
    knife: freshKnife(x),
    score: num(r.score),
    peakScore: num(r.score),
    cutCount: num(r.cutCount),
    combo: 0,
    lastCombo: num(r.lastCombo),
    maxCombo: num(r.maxCombo),
    farthest: num(r.farthest),
    fails: num(r.fails),
    respawn: 0,
    events: [],
  }
  ensureSegments(run)
  return { meta: updateMeta(meta, run), run }
}
