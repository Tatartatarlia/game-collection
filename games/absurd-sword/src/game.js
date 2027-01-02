import {
  BOSS_STOP_GAP,
  ELITE_STOP_GAP,
  STAGES,
  aggregateStats,
  stageBlockers,
} from './logic.js'

const TAU = Math.PI * 2
const CAM = 210
const HORIZON_RATIO = 0.32
const PLAYER_RATIO = 0.72
const Z_AHEAD = CAM * 3.8
const Z_BEHIND = CAM * 0.8
const EXHAUST_GRACE = 5.5
const LANE_COUNT = 4
const LANE_SPACING = 104
const LANE_START = 148
const SLOT_SPACING = 138
const SLOTS_PER_LANE = 8
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const rand = (a, b) => a + Math.random() * (b - a)
const lerp = (a, b, t) => a + (b - a) * t

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

class Sfx {
  constructor(enabled) {
    this.enabled = enabled
    this.ctx = null
  }
  ensure() {
    if (!this.enabled) return null
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext
        if (!Ctor) return null
        this.ctx = new Ctor()
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
      return this.ctx
    } catch {
      return null
    }
  }
  tone(freq, dur, type = 'sine', gain = 0.05, slide = 0) {
    const ctx = this.ensure()
    if (!ctx) return
    try {
      const t = ctx.currentTime
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, t)
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur)
      g.gain.setValueAtTime(gain, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      osc.connect(g).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + dur + 0.02)
    } catch {
      /* 忽略音频错误 */
    }
  }
  chop() { this.tone(rand(170, 240), 0.07, 'square', 0.028, -60) }
  hit() { this.tone(rand(360, 440), 0.05, 'triangle', 0.025, 80) }
  coin() { this.tone(880, 0.09, 'sine', 0.035, 320) }
  gem() { this.tone(1320, 0.16, 'sine', 0.04, 480) }
  sweep() { this.tone(220, 0.5, 'sawtooth', 0.055, 520) }
  clear() {
    this.tone(523, 0.16, 'triangle', 0.05)
    setTimeout(() => this.tone(659, 0.16, 'triangle', 0.05), 120)
    setTimeout(() => this.tone(784, 0.28, 'triangle', 0.05), 240)
  }
}

export function createGame({ canvas, account, stageIndex, onHud, onEnd, getSfxEnabled }) {
  const stage = STAGES[stageIndex] || STAGES[0]
  const stats = aggregateStats(account)
  const sfx = new Sfx(getSfxEnabled ? getSfxEnabled() : true)
  const ctx = canvas.getContext('2d')
  let width = 0
  let height = 0
  let dpr = 1
  let scale = 1
  let raf = 0
  let last = 0
  let destroyed = false
  let paused = false
  let ended = false
  let endTimer = 0
  let endPayload = null

  // 玩家 / 世界
  const player = {
    distance: 0,
    stamina: stats.staminaMax,
    energy: 0,
    swordAngle: -Math.PI / 2 + 0.4,
    hitPulse: 0,
    stepPhase: 0,
    exhausted: false,
  }
  const distTarget = stage.target * 26 // 每米 26 世界像素
  const blockers = stageBlockers(stage).map((b) => ({
    ...b,
    x: 0,
    r: b.kind === 'boss' ? 68 : 46,
    hitCd: 0,
    flash: 0,
    wobble: 0,
    seed: Math.random() * 100,
    dead: false,
    boss: b.kind === 'boss',
  }))
  const BLOCKERS = blockers.length
  let progress = 0
  let kills = 0
  let totalKills = 0
  let elapsed = 0
  let collected = { coins: 0, stars: 0, gems: 0 }
  let xpGained = 0
  let shake = 0
  let flash = 0
  let sweep = null
  let sweepCooldown = 0
  let nextId = 1
  let bossDefeated = false
  let blockedNow = false
  let walkingNow = false
  let exhaustTimer = 0
  let inGrace = false
  const items = []
  const drops = []
  const particles = []
  const floaters = []
  const snow = Array.from({ length: 70 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: rand(0.8, 2.6),
    sp: rand(0.02, 0.07),
    drift: rand(-0.03, 0.03),
  }))
  const trail = []
  const pointer = { sx: 0, sy: 0, active: false, inside: false }
  let hintTimer = 0
  const usedShapes = {}

  // 画布尺寸
  function resize() {
    const rect = canvas.getBoundingClientRect()
    width = Math.max(1, rect.width)
    height = Math.max(1, rect.height)
    dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    scale = clamp(Math.min(width / 880, height / 760), 0.58, 1.28)
    if (!pointer.active) {
      pointer.sx = width * 0.5
      pointer.sy = height * 0.4
    }
  }
  resize()
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
  ro?.observe(canvas)
  window.addEventListener('resize', resize)

  const playerScreen = () => ({
    x: width * 0.5,
    y: height * PLAYER_RATIO,
  })

  const horizonY = () => height * HORIZON_RATIO

  // 透视投影：z > 0 为前方（屏幕上方远处），z < 0 为身后（屏幕下方近处）
  function project(x, y) {
    const cx = width * 0.5
    const psY = height * PLAYER_RATIO
    const hy = height * HORIZON_RATIO
    const z = y - player.distance
    const f = CAM / Math.max(CAM * 0.22, z + CAM)
    return {
      x: cx + x * scale * f,
      y: hy + (psY - hy) * f,
      k: scale * f,
      f,
    }
  }

  function toScreen(x, y) {
    return project(x, y)
  }

  function toWorld(sx, sy) {
    const cx = width * 0.5
    const psY = height * PLAYER_RATIO
    const hy = height * HORIZON_RATIO
    const f = clamp((sy - hy) / (psY - hy), 0.24, 4.4)
    return {
      x: (sx - cx) / (scale * f),
      y: player.distance + CAM / f - CAM,
    }
  }

  function pointerWorld() {
    return toWorld(pointer.sx, pointer.sy)
  }

  // 物品生成：每侧 4 列、每列 8 个循环槽位，离道路越远越需要更长的剑才能砍到
  function makeItem(y, side, column) {
    const shapes = stage.shapes
    const shape = shapes[Math.floor(rand(0, shapes.length))]
    usedShapes[shape] = (usedShapes[shape] || 0) + 1
    const sizeRoll = rand(0.86, 1.16)
    const boss = usedShapes[shape] % 5 === 0
    const radius = (boss ? 42 : 30) * sizeRoll
    // progress 为 0~100 的百分比，这里按 0~1 计算成长，避免两侧物品血量失控
    const difficulty = 1 + (progress / 100) * 0.45
    const hp = Math.round(stage.hp * difficulty * (boss ? 1.9 : 1) * rand(0.88, 1.12))
    return {
      id: nextId++,
      x: side * Math.max(126, LANE_START + column * LANE_SPACING + rand(-12, 12)),
      column,
      side,
      y,
      r: radius,
      baseR: radius,
      shape,
      seed: Math.random() * 1000,
      hp,
      maxHp: hp,
      hitCd: 0,
      flash: 0,
      wobble: rand(0, TAU),
      dead: false,
      boss,
    }
  }

  // 开局铺满两侧车道
  function initLaneItems() {
    for (const side of [-1, 1]) {
      for (let col = 0; col < LANE_COUNT; col++) {
        const phase = 4 + ((col * 31 + (side > 0 ? 17 : 0)) % 96)
        const start = player.distance - Z_BEHIND + phase
        for (let i = 0; i < SLOTS_PER_LANE; i++) {
          items.push(makeItem(start + i * SLOT_SPACING, side, col))
        }
      }
    }
  }

  // 当前车道在视野窗口内的空槽，按离玩家由近到远排序
  function laneVacantYs(item) {
    const phase = 4 + ((item.column * 31 + (item.side > 0 ? 17 : 0)) % 96)
    const base = player.distance - Z_BEHIND + phase
    const first = Math.max(0, Math.ceil((player.distance - Z_BEHIND - base) / SLOT_SPACING))
    const last = Math.floor((player.distance + Z_AHEAD - base) / SLOT_SPACING)
    const vacant = []
    for (let i = first; i <= last; i++) {
      const y = base + i * SLOT_SPACING
      const clash = items.some(
        (other) =>
          other !== item &&
          !other.dead &&
          other.side === item.side &&
          other.column === item.column &&
          Math.abs(other.y - y) < SLOT_SPACING * 0.72,
      )
      if (!clash) vacant.push(y)
    }
    return vacant.sort((a, b) => Math.abs(a - player.distance) - Math.abs(b - player.distance))
  }

  function itemReachable(it) {
    return Math.hypot(it.x, it.y - player.distance) <= stats.swordLen + it.r + 15
  }

  // 被砍掉或落到身后的物品回到车道空槽：
  // 正常前进时补到前方；被拦住 / 停下时补到离玩家最近的空槽，保证身边始终有物品可砍
  function recycleItem(item) {
    const vacant = walkingNow ? [] : laneVacantYs(item)
    let y = vacant.length ? vacant[0] : null
    if (y == null) {
      y = player.distance + Z_AHEAD - rand(0, 70)
      for (let guard = 0; guard < 24; guard++) {
        const clash = items.some(
          (other) =>
            other !== item &&
            !other.dead &&
            other.side === item.side &&
            other.column === item.column &&
            Math.abs(other.y - y) < SLOT_SPACING * 0.72,
        )
        if (!clash) break
        y += SLOT_SPACING * 0.72
      }
    }
    Object.assign(item, makeItem(y, item.side, item.column))
  }

  // 停下（被拦住 / 体力耗尽收尾）时，保证可及车道里玩家身边至少有一件可砍物品
  function ensureNearbyItems() {
    if (walkingNow) return
    const reachLimit = stats.swordLen + 50
    for (const side of [-1, 1]) {
      for (let col = 0; col < LANE_COUNT; col++) {
        const minX = Math.max(126, LANE_START + col * LANE_SPACING - 12)
        if (minX > reachLimit) continue
        const lane = items.filter((it) => !it.dead && it.side === side && it.column === col)
        if (!lane.length || lane.some(itemReachable)) continue
        // 把该车道离玩家最远的一件挪回身边的空槽
        const far = lane.reduce((a, b) =>
          Math.abs(a.y - player.distance) >= Math.abs(b.y - player.distance) ? a : b,
        )
        for (const y of laneVacantYs(far)) {
          const next = makeItem(y, side, col)
          if (!itemReachable(next)) continue
          Object.assign(far, next)
          break
        }
      }
    }
  }

  function recycleLaneItems() {
    for (const item of items) {
      if (item.dead || item.y < player.distance - Z_BEHIND) recycleItem(item)
    }
    ensureNearbyItems()
  }

  // 掉落
  function spawnDrop(kind, x, y, value, fromBoss) {
    const n = kind === 'coin' ? (fromBoss ? 5 : 2) : 1
    const spread = fromBoss ? 34 : 12
    for (let i = 0; i < n; i++) {
      drops.push({
        kind,
        x: x * 0.7 + rand(-spread, spread),
        y: y + rand(-spread, spread),
        vx: rand(-70, 70),
        vy: rand(-70, 70) + 20,
        bob: rand(0, TAU),
        value,
        spin: rand(0, TAU),
        born: 0,
        settle: 0,
        dead: false,
      })
    }
  }

  function addParticles(x, y, color, count, speed = 140, life = 0.45, size = 3) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU)
      const v = rand(speed * 0.3, speed)
      particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: rand(life * 0.6, life),
        max: life,
        color,
        size: rand(size * 0.6, size * 1.4),
      })
    }
  }

  function addFloater(text, x, y, color = '#fff7c2') {
    floaters.push({ text, x, y, life: 0.8, max: 0.8, color })
  }

  function applyDamage(item, dmg, crit, fromSweep) {
    if (item.dead) return
    const isBlocker = item.kind === 'elite' || item.kind === 'boss'
    const isBoss = item.kind === 'boss'
    // 「路障克星」等对精英 / 首领同样生效
    const finalDmg = isBlocker ? Math.round(dmg * stats.obstacleMult) : dmg
    item.hp -= finalDmg
    item.flash = 1
    item.wobble = rand(-0.14, 0.14)
    shake = Math.min(9, shake + (fromSweep ? 2 : 1.2))
    addParticles(item.x, item.y, '#ffffff', crit ? 9 : 5, 180, 0.4, 3)
    addFloater(
      `${crit ? '暴击 ' : ''}${finalDmg}`,
      item.x + rand(-10, 10),
      item.y + item.r * 0.4,
      crit ? '#ffe066' : '#ffffff',
    )
    if (crit) sfx.hit()
    if (item.hp <= 0) {
      item.dead = true
      kills += 1
      totalKills += 1
      const xp = (isBoss ? 40 : isBlocker ? 16 : 4) * stats.xpMult
      xpGained += xp
      // 被精英 / 首领拦住时砍伐不再回复体力
      if (!blockedNow) {
        player.stamina = Math.min(stats.staminaMax, player.stamina + stats.staminaPerChop)
      }
      floaters.push({ text: `+${Math.round(xp)} 经验`, x: item.x, y: item.y + item.r + 14, life: 0.7, max: 0.7, color: '#b7ffb0' })
      addParticles(item.x, item.y, isBoss ? '#ffd75e' : stage.accent, isBoss ? 34 : item.boss ? 22 : 12, 240, 0.65, 4)
      if (isBlocker) {
        addFloater(isBoss ? '首领击破！' : '精英击破！', item.x, item.y + item.r + 34, isBoss ? '#ffe066' : '#ffd0d6')
      }
      // 精英与关底 BOSS 被击败时爆出大量金币
      const coinCount = isBoss ? 18 : isBlocker ? 9 : item.boss ? 3 : 1
      for (let i = 0; i < coinCount; i++) spawnDrop('coin', item.x, item.y, stats.coinValue, isBlocker || item.boss)
      const bonusChance = isBoss ? 1 : isBlocker ? 0.45 : 0
      if (stats.starDropLevel > 0 && (Math.random() < stats.starChance || Math.random() < bonusChance * 0.5)) {
        spawnDrop('star', item.x, item.y, stats.starValue, false)
      }
      if (stats.gemDropLevel > 0 && (Math.random() < stats.gemChance || Math.random() < bonusChance * 0.3)) {
        spawnDrop('gem', item.x, item.y, stats.gemValue, false)
      }
      if (isBoss) {
        bossDefeated = true
        progress = 100
      }
      sfx.chop()
    } else {
      sfx.chop()
    }
  }

  function trySweep() {
    if (paused || ended || !stats.sweepUnlocked || player.energy < 1 || sweepCooldown > 0) {
      if (stats.sweepUnlocked && player.energy < 1) {
        hintTimer = 1.2
      }
      return
    }
    player.energy = 0
    sweepCooldown = 0.55
    const range = Math.max(260, stats.swordLen * 1.35) * stats.sweepRangeMult
    sweep = { r: 0, max: range, t: 0, dur: 0.45 }
    shake = 12
    flash = 0.35
    sfx.sweep()
    const critChance = stats.critChance
    for (const item of items) {
      if (item.dead) continue
      const d = Math.hypot(item.x, item.y - player.distance)
      if (d <= range + item.r) {
        const crit = Math.random() < critChance
        const dmg = Math.round(stats.damage * 2.3 * stats.sweepDmgMult * (crit ? 2 : 1))
        applyDamage(item, dmg, crit, true)
      }
    }
    for (const blocker of blockers) {
      if (blocker.dead) continue
      const d = Math.hypot(blocker.x, blocker.y - player.distance)
      if (d <= range + blocker.r) {
        const crit = Math.random() < critChance
        const dmg = Math.round(stats.damage * 2.3 * stats.sweepDmgMult * (crit ? 2 : 1))
        applyDamage(blocker, dmg, crit, true)
      }
    }
    addParticles(0, player.distance, '#9fe9ff', 26, range * 1.1, 0.55, 5)
    if (bossDefeated && !ended) finishRun(true)
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect()
    pointer.sx = e.clientX - rect.left
    pointer.sy = e.clientY - rect.top
    pointer.active = true
    pointer.inside = true
  }
  function onPointerLeave() {
    pointer.inside = false
  }
  function onPointerDown(e) {
    onPointerMove(e)
    if (e.button === 2) {
      e.preventDefault()
      trySweep()
    }
  }
  function onContextMenu(e) {
    e.preventDefault()
    trySweep()
  }
  function onKeyDown(e) {
    if (e.code === 'Space' || e.code === 'KeyE') {
      e.preventDefault()
      trySweep()
    }
    if (e.code === 'Escape' && onEscape) onEscape()
  }
  let onEscape = null
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('contextmenu', onContextMenu)
  window.addEventListener('keydown', onKeyDown)

  function setPointerCenter() {
    pointer.sx = width * 0.62
    pointer.sy = height * 0.62
  }

  // 更新
  function update(dt) {
    if (paused || ended) {
      if (ended && endPayload) {
        endTimer -= dt
        // 结束后仍让雪花/粒子轻微运动
        for (const s of snow) {
          s.y += s.sp * dt
          s.x += s.drift * dt
          if (s.y > 1.05) { s.y = -0.05; s.x = Math.random() }
          if (s.x > 1.05) s.x = -0.05
          if (s.x < -0.05) s.x = 1.05
        }
      }
      return
    }
    elapsed += dt
    sweepCooldown = Math.max(0, sweepCooldown - dt)
    shake = Math.max(0, shake - dt * 26)
    flash = Math.max(0, flash - dt)
    hintTimer = Math.max(0, hintTimer - dt)
    player.hitPulse = Math.max(0, player.hitPulse - dt * 4)

    // 体力与移动：被精英拦住时体力照常消耗，且不会自动回复
    const canMove = player.stamina > 0 && !inGrace
    player.exhausted = !canMove
    const speed = canMove ? stats.moveSpeed : 0

    // 前方最近的精英 / BOSS 会拦住去路
    let blockCap = Infinity
    let blocking = null
    for (const blocker of blockers) {
      if (blocker.dead) continue
      const gap = blocker.kind === 'boss' ? BOSS_STOP_GAP : ELITE_STOP_GAP
      blockCap = blocker.y - gap
      blocking = blocker
      break
    }
    let nextDistance = player.distance + speed * dt
    blockedNow = false
    if (nextDistance >= blockCap) {
      nextDistance = Math.min(nextDistance, Math.max(player.distance, blockCap))
      if (blocking) blockedNow = true
    }
    const moved = nextDistance - player.distance
    player.distance = nextDistance
    walkingNow = moved > 0.0001
    if (moved > 0.0001) player.stepPhase += dt * 9
    // 只要还有体力就照常消耗（包括被拦住时）；体力只通过砍伐回复
    if (canMove) {
      player.stamina = Math.max(0, player.stamina - stats.staminaDrain * dt)
      if (player.stamina <= 0) {
        inGrace = true
        exhaustTimer = EXHAUST_GRACE
      }
    }

    // 能量
    if (stats.sweepUnlocked) {
      player.energy = clamp(player.energy + (dt / 11) * stats.energyMult, 0, 1)
    } else {
      player.energy = 0
    }

    // 进度：只有击败关底 BOSS 才会到 100%
    if (!bossDefeated) {
      const rawProgress = clamp((player.distance / distTarget) * 100, 0, 100)
      if (rawProgress > progress) progress = rawProgress
    }

    // 循环刷新两侧物品；体力耗尽后仍会继续刷新，倒计时结束自动结算
    recycleLaneItems()
    if (inGrace) {
      exhaustTimer -= dt
      if (exhaustTimer <= 0 && !ended) {
        finishRun(false)
      }
    }

    // 剑旋转
    player.swordAngle += stats.rotSpeed * dt
    if (player.swordAngle > TAU) player.swordAngle -= TAU
    const bladeLen = stats.swordLen
    const cos = Math.cos(player.swordAngle)
    const sin = Math.sin(player.swordAngle)
    // 剑的线段：从玩家中心到剑尖（世界坐标）
    const p0 = { x: 0, y: player.distance }
    const p1 = { x: cos * bladeLen, y: player.distance + sin * bladeLen }
    trail.push({ x: p1.x, y: p1.y, life: 0.22 })
    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].life -= dt
      if (trail[i].life <= 0) trail.splice(i, 1)
    }

    // 剑与物品 / 精英 / BOSS 碰撞
    const bladeHalf = 15
    let hitSomething = false
    const dx = p1.x - p0.x
    const dy = p1.y - p0.y
    const len2 = dx * dx + dy * dy || 1
    const hitTargets = [items, blockers]
    for (const list of hitTargets) {
      for (const item of list) {
        if (item.dead) continue
        item.hitCd = Math.max(0, item.hitCd - dt)
        item.flash = Math.max(0, item.flash - dt * 5)
        item.wobble *= Math.pow(0.001, dt)
        // 线段到点的距离
        const t = clamp(((item.x - p0.x) * dx + (item.y - p0.y) * dy) / len2, 0, 1)
        const cx = p0.x + dx * t
        const cy = p0.y + dy * t
        const dist = Math.hypot(item.x - cx, item.y - cy)
        if (dist <= item.r + bladeHalf && item.hitCd <= 0) {
          item.hitCd = 0.24
          const crit = Math.random() < stats.critChance
          const dmg = Math.round(stats.damage * (crit ? 2 : 1))
          applyDamage(item, dmg, crit, false)
          player.hitPulse = 1
          hitSomething = true
        }
      }
    }
    if (hitSomething && !blockedNow) player.stamina = Math.min(stats.staminaMax, player.stamina + 0.15)
    if (bossDefeated && !ended) finishRun(true)

    // 掉落物物理与拾取
    const pw = pointerWorld()
    const target = pointer.active
      ? { x: pw.x, y: pw.y, maxDist: stats.pickupRadius }
      : { x: 0, y: player.distance, maxDist: stats.pickupRadius * 0.8 }
    for (const drop of drops) {
      if (drop.dead) continue
      drop.born += dt
      drop.spin += dt * 3
      const friction = Math.pow(0.0025, dt)
      drop.vx *= friction
      drop.vy *= friction
      drop.x += drop.vx * dt
      drop.y += drop.vy * dt
      drop.bob += dt * 5
      const isSpecial = drop.kind !== 'coin'
      const radius = isSpecial ? stats.pickupRadius + stats.specialRadius : stats.pickupRadius
      const tx = isSpecial && pointer.active ? pw.x : target.x
      const ty = isSpecial && pointer.active ? pw.y : target.y
      const dl = Math.hypot(drop.x - tx, drop.y - ty)
      if (drop.born > 0.28 && dl < radius) {
        const pull = Math.min(dl, (280 + 620 * (1 - dl / radius)) * dt)
        if (dl > 1) {
          drop.x += ((tx - drop.x) / dl) * pull
          drop.y += ((ty - drop.y) / dl) * pull
        }
        if (dl < 26) {
          // 只有指针附近或玩家附近才真正收取
          if (pointer.active) {
            collectDrop(drop)
          } else if (Math.hypot(drop.x, drop.y - player.distance) < 56) {
            collectDrop(drop)
          }
        }
      }
      // 指针直接收取
      if (!drop.dead && pointer.active && drop.born > 0.2) {
        const dp = Math.hypot(drop.x - pw.x, drop.y - pw.y)
        if (dp < 30) collectDrop(drop)
      }
      // 超时或远离清理
      if (drop.y < player.distance - Z_BEHIND * 1.2 || drop.born > 45) drop.dead = true
    }
    for (let i = drops.length - 1; i >= 0; i--) if (drops[i].dead) drops.splice(i, 1)

    // 粒子
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.life -= dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= Math.pow(0.08, dt)
      p.vy *= Math.pow(0.08, dt)
      if (p.life <= 0) particles.splice(i, 1)
    }
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i]
      f.life -= dt
      f.y += 46 * dt
      if (f.life <= 0) floaters.splice(i, 1)
    }
    if (sweep) {
      sweep.t += dt
      sweep.r = sweep.max * Math.min(1, sweep.t / sweep.dur)
      if (sweep.t >= sweep.dur) sweep = null
    }

    // 雪花
    for (const s of snow) {
      s.y += s.sp * dt
      s.x += s.drift * dt
      if (s.y > 1.05) { s.y = -0.05; s.x = Math.random() }
      if (s.x > 1.05) s.x = -0.05
      if (s.x < -0.05) s.x = 1.05
    }
  }

  function collectDrop(drop) {
    if (drop.dead) return
    drop.dead = true
    if (drop.kind === 'coin') {
      collected.coins += drop.value
      sfx.coin()
      addParticles(drop.x, drop.y, '#ffd75e', 4, 90, 0.3, 2.5)
    } else if (drop.kind === 'star') {
      collected.stars += drop.value
      sfx.gem()
      addFloater(`+${drop.value} 星星`, drop.x, drop.y + 16, '#ffe066')
      addParticles(drop.x, drop.y, '#ffe066', 8, 130, 0.45, 3)
    } else {
      collected.gems += drop.value
      sfx.gem()
      addFloater(`+${drop.value} 宝石`, drop.x, drop.y + 16, '#8be9ff')
      addParticles(drop.x, drop.y, '#7fe3ff', 10, 150, 0.5, 3)
    }
  }

  function finishRun(cleared) {
    if (ended) return
    ended = true
    if (cleared) progress = 100
    player.stamina = Math.max(player.stamina, 0)
    endPayload = {
      cleared,
      percent: cleared ? 100 : Math.floor(Math.min(99, progress)),
      kills: totalKills,
      coins: collected.coins,
      stars: collected.stars,
      gems: collected.gems,
      xp: Math.round(xpGained),
      time: elapsed,
      stageIndex,
    }
    endTimer = cleared ? 1.15 : 0
    if (cleared) sfx.clear()
    setTimeout(() => {
      if (!destroyed && onEnd) onEnd(endPayload)
    }, endTimer * 1000)
  }

  function requestEnd() {
    finishRun(progress >= 100)
  }

  // 绘制辅助
  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)
    c.beginPath()
    c.moveTo(x + rr, y)
    c.arcTo(x + w, y, x + w, y + h, rr)
    c.arcTo(x + w, y + h, x, y + h, rr)
    c.arcTo(x, y + h, x, y, rr)
    c.arcTo(x, y, x + w, y, rr)
    c.closePath()
  }

  function drawBackground(c) {
    const ps = playerScreen()
    const hy = horizonY()
    const cx = width * 0.5

    // 天空
    const sky = c.createLinearGradient(0, 0, 0, hy + 20)
    sky.addColorStop(0, '#a9baff')
    sky.addColorStop(0.5, '#cfcdff')
    sky.addColorStop(1, '#eeeaff')
    c.fillStyle = sky
    c.fillRect(0, 0, width, hy + 20)

    // 光晕
    const glow = c.createRadialGradient(width * 0.78, hy * 0.5, 10, width * 0.78, hy * 0.5, width * 0.42)
    glow.addColorStop(0, 'rgba(255,246,208,0.85)')
    glow.addColorStop(0.28, 'rgba(255,228,196,0.3)')
    glow.addColorStop(1, 'rgba(255,228,196,0)')
    c.fillStyle = glow
    c.fillRect(0, 0, width, hy + 20)

    // 远处雪山剪影，贴着地平线
    c.fillStyle = '#9b92db'
    c.beginPath()
    c.moveTo(0, hy + 2)
    for (let i = 0; i <= 14; i++) {
      const x = (width / 14) * i
      const peak = hy - (height * 0.055 + hash(i * 2.3 + stageIndex) * height * 0.1 + Math.sin(i * 1.7 + stageIndex) * height * 0.02)
      c.lineTo(x - width / 28, hy - height * 0.012)
      c.lineTo(x, Math.max(hy - height * 0.19, peak))
      c.lineTo(x + width / 28, hy - height * 0.012)
    }
    c.lineTo(width, hy + 2)
    c.closePath()
    c.fill()
    // 山顶积雪
    c.fillStyle = 'rgba(244,244,255,0.72)'
    for (let i = 0; i < 7; i++) {
      const x = (width / 7) * (i + 0.5)
      const top = hy - height * (0.09 + hash(i * 3.7 + stageIndex) * 0.075)
      c.beginPath()
      c.moveTo(x - 26 * scale, hy - height * 0.03)
      c.lineTo(x, top)
      c.lineTo(x + 26 * scale, hy - height * 0.03)
      c.lineTo(x + 8 * scale, hy - height * 0.045)
      c.lineTo(x, hy - height * 0.025)
      c.lineTo(x - 8 * scale, hy - height * 0.045)
      c.closePath()
      c.fill()
    }

    // 雪地
    const ground = c.createLinearGradient(0, hy, 0, height)
    ground.addColorStop(0, '#c3bff2')
    ground.addColorStop(0.4, '#dcdafb')
    ground.addColorStop(1, '#f5f5ff')
    c.fillStyle = ground
    c.fillRect(0, hy, width, height - hy)

    // 远景针叶林剪影
    c.fillStyle = 'rgba(112, 102, 186, 0.55)'
    for (let i = 0; i < 26; i++) {
      const x = (width / 25) * i + hash(i + 3) * 12
      const h = 12 * scale + hash(i + 9) * 20 * scale
      c.beginPath()
      c.moveTo(x, hy - h)
      c.lineTo(x + 7 * scale, hy + 3)
      c.lineTo(x - 7 * scale, hy + 3)
      c.closePath()
      c.fill()
    }

    // 透视道路
    const roadHalf = 150
    const zFar = Z_AHEAD * 2.2
    const zNear = -CAM * 0.78
    const fL = project(-roadHalf, player.distance + zFar)
    const fR = project(roadHalf, player.distance + zFar)
    const nL = project(-roadHalf, player.distance + zNear)
    const nR = project(roadHalf, player.distance + zNear)
    const roadGrad = c.createLinearGradient(cx - nL.x + cx, 0, (nR.x - cx) + cx, 0)
    c.save()
    c.beginPath()
    c.moveTo(fL.x, fL.y)
    c.lineTo(fR.x, fR.y)
    c.lineTo(nR.x, nR.y)
    c.lineTo(nL.x, nL.y)
    c.closePath()
    c.clip()
    c.fillStyle = '#b7b3ea'
    c.fillRect(0, hy, width, height - hy)
    const roadShade = c.createLinearGradient(0, hy, 0, height)
    roadShade.addColorStop(0, 'rgba(206, 203, 250, 0.95)')
    roadShade.addColorStop(0.5, 'rgba(216, 214, 255, 0.9)')
    roadShade.addColorStop(1, 'rgba(196, 193, 246, 0.95)')
    c.fillStyle = roadShade
    c.fillRect(0, hy, width, height - hy)

    const spacing = 108
    const stripeFrom = Math.floor((player.distance - CAM * 0.7) / spacing) - 1
    const stripeTo = Math.ceil((player.distance + Z_AHEAD) / spacing) + 1
    for (let i = stripeFrom; i <= stripeTo; i++) {
      const wy = i * spacing
      const z = wy - player.distance
      if (z + CAM <= CAM * 0.24) continue
      const f = CAM / (z + CAM)
      const yy = hy + (ps.y - hy) * f
      const half = roadHalf * scale * f
      const alpha = clamp(f * 0.75, 0.04, 0.42)
      c.strokeStyle = `rgba(255,255,255,${alpha})`
      c.lineWidth = Math.max(1, 3.2 * f * scale)
      c.beginPath()
      c.moveTo(cx - half, yy)
      c.lineTo(cx + half, yy)
      c.stroke()
      if (i % 2 === 0) {
        c.strokeStyle = `rgba(146, 140, 222, ${clamp(alpha * 0.6, 0.03, 0.22)})`
        c.lineWidth = Math.max(1, 1.6 * f * scale)
        c.beginPath()
        c.moveTo(cx - half * 0.72, yy + 6 * f * scale)
        c.lineTo(cx - half * 0.16, yy + 6 * f * scale)
        c.moveTo(cx + half * 0.16, yy + 6 * f * scale)
        c.lineTo(cx + half * 0.72, yy + 6 * f * scale)
        c.stroke()
      }
    }
    // 车辙
    for (const sideX of [-52, 52]) {
      c.strokeStyle = 'rgba(120, 112, 198, 0.26)'
      c.lineWidth = Math.max(1.5, 3 * scale * 0.6)
      c.beginPath()
      for (let step = 0; step <= 10; step++) {
        const z = CAM * 3 - (CAM * 3.7 * step) / 10
        const p = project(sideX, player.distance + z)
        if (step === 0) c.moveTo(p.x, p.y)
        else c.lineTo(p.x, p.y)
      }
      c.stroke()
    }
    c.restore()

    // 道路两侧雪堆
    for (let i = 0; i < 18; i++) {
      const wy = i * 140 + 40
      const z = wy - player.distance
      if (z + CAM < CAM * 0.3 || z > Z_AHEAD) continue
      for (const side of [-1, 1]) {
        const p = project(side * (roadHalf + 18), wy)
        if (p.y > height + 30 || p.y < hy) continue
        c.fillStyle = `rgba(250,250,255,${clamp(0.75 * p.f + 0.1, 0.15, 0.85)})`
        c.beginPath()
        c.ellipse(p.x, p.y, 22 * p.k, 8 * p.k, 0, 0, TAU)
        c.fill()
      }
    }

    // 路边装饰（房屋/雪松）：远到近绘制，带透视
    const decoSpacing = 205
    const decoFrom = Math.floor((player.distance - CAM * 0.7) / decoSpacing) - 1
    const decoTo = Math.ceil((player.distance + Z_AHEAD) / decoSpacing) + 1
    for (let i = decoTo; i >= decoFrom; i--) {
      const wy = i * decoSpacing + hash(i + 2) * 70
      const z = wy - player.distance
      if (z + CAM < CAM * 0.3 || z > Z_AHEAD) continue
      const side = i % 2 === 0 ? -1 : 1
      const wx = side * (roadHalf + 78 + hash(i + 5) * 46)
      const p = project(wx, wy)
      if (p.y > height + 140 || p.y < hy - 40) continue
      const ss = p.k * (0.9 + hash(i + 7) * 0.3)
      c.save()
      c.translate(p.x, p.y)
      c.scale(ss, ss)
      if (stageIndex >= 4 && i % 3 !== 0) {
        c.fillStyle = 'rgba(108,98,176,0.72)'
        c.fillRect(-34, -56, 68, 60)
        c.beginPath()
        c.moveTo(-44, -56)
        c.lineTo(0, -96)
        c.lineTo(44, -56)
        c.closePath()
        c.fill()
        c.fillStyle = 'rgba(255,236,170,0.75)'
        c.fillRect(-16, -34, 16, 20)
        c.fillRect(10, -34, 16, 20)
        c.fillStyle = 'rgba(255,255,255,0.55)'
        c.beginPath()
        c.moveTo(-44, -56)
        c.lineTo(0, -96)
        c.lineTo(20, -78)
        c.lineTo(0, -82)
        c.lineTo(-22, -74)
        c.closePath()
        c.fill()
      } else {
        c.fillStyle = 'rgba(96, 80, 168, 0.8)'
        c.fillRect(-5, -26, 10, 34)
        c.beginPath()
        c.moveTo(0, -104)
        c.lineTo(34, -58)
        c.lineTo(18, -58)
        c.lineTo(42, -22)
        c.lineTo(-42, -22)
        c.lineTo(-18, -58)
        c.lineTo(-34, -58)
        c.closePath()
        c.fill()
        c.fillStyle = 'rgba(236,238,255,0.82)'
        c.beginPath()
        c.moveTo(0, -104)
        c.lineTo(20, -76)
        c.lineTo(8, -80)
        c.lineTo(0, -68)
        c.lineTo(-8, -80)
        c.lineTo(-20, -76)
        c.closePath()
        c.fill()
      }
      c.restore()
    }
  }

  function drawItem(c, item, now) {
    const p = toScreen(item.x, item.y)
    if (p.y < -160 || p.y > height + 220 || p.f < 0.2) return
    const s = p.k * (item.baseR / 30)
    c.save()
    c.translate(p.x, p.y)
    c.rotate(item.wobble)
    c.scale(s, s)
    // 阴影
    c.fillStyle = 'rgba(74,64,140,0.28)'
    c.beginPath()
    c.ellipse(0, 30, 34, 11, 0, 0, TAU)
    c.fill()

    const flash = item.flash
    const tint = (light, base, dark) => {
      const c0 = flash > 0.05 ? '#ffffff' : base
      return { light: flash > 0.05 ? '#ffffff' : light, base: c0, dark: flash > 0.05 ? '#ffffff' : dark }
    }

    const shape = item.shape
    if (shape === 'round') {
      const col = tint('#ff9daa', '#e85a6a', '#b73a58')
      c.fillStyle = '#7a5236'
      c.fillRect(-7, -6, 14, 38)
      c.fillStyle = col.dark
      c.beginPath()
      c.arc(0, -22, 34, 0, TAU)
      c.fill()
      c.fillStyle = col.base
      c.beginPath()
      c.arc(-3, -27, 28, 0, TAU)
      c.fill()
      c.fillStyle = 'rgba(255,255,255,0.28)'
      c.beginPath()
      c.arc(-12, -36, 12, 0, TAU)
      c.fill()
      c.fillStyle = '#ffd75e'
      for (let i = 0; i < 4; i++) {
        c.beginPath()
        c.arc(Math.cos(i * 1.8 + item.seed) * 16 - 2, Math.sin(i * 1.8 + item.seed) * 14 - 24, 4.2, 0, TAU)
        c.fill()
      }
      c.fillStyle = '#59b36a'
      c.beginPath()
      c.ellipse(12, -52, 11, 6, -0.5, 0, TAU)
      c.fill()
    } else if (shape === 'bush') {
      const col = tint('#8be39a', '#4fae68', '#2f7d4f')
      c.fillStyle = col.dark
      c.beginPath()
      c.ellipse(0, -4, 38, 32, 0, 0, TAU)
      c.fill()
      c.fillStyle = col.base
      c.beginPath()
      c.ellipse(-8, -12, 26, 22, 0, 0, TAU)
      c.fill()
      c.beginPath()
      c.ellipse(14, -6, 22, 20, 0, 0, TAU)
      c.fill()
      c.fillStyle = 'rgba(255,255,255,0.35)'
      c.beginPath()
      c.ellipse(-14, -26, 10, 6, -0.3, 0, TAU)
      c.fill()
    } else if (shape === 'hay') {
      const col = tint('#ffe08a', '#e3b04a', '#a8772a')
      c.fillStyle = col.dark
      c.beginPath()
      c.ellipse(0, 6, 36, 30, 0, 0, TAU)
      c.fill()
      c.fillStyle = col.base
      c.beginPath()
      c.ellipse(0, -8, 30, 32, 0, 0, TAU)
      c.fill()
      c.strokeStyle = col.light
      c.lineWidth = 3
      for (let i = -2; i <= 2; i++) {
        c.beginPath()
        c.ellipse(i * 9, -8, 5, 28, 0, 0, TAU)
        c.stroke()
      }
      c.strokeStyle = '#8a5a2b'
      c.lineWidth = 5
      c.beginPath()
      c.moveTo(-22, 14)
      c.lineTo(22, 14)
      c.stroke()
    } else if (shape === 'pine' || shape === 'star') {
      const col = tint('#8ee0c2', '#3f9d74', '#276a52')
      if (shape === 'pine') {
        c.fillStyle = '#6b4a32'
        c.fillRect(-6, 16, 12, 20)
        c.fillStyle = col.dark
        for (let i = 0; i < 3; i++) {
          const w = 36 - i * 8
          const y = 12 - i * 24
          c.beginPath()
          c.moveTo(0, y - 34)
          c.lineTo(w, y)
          c.lineTo(-w, y)
          c.closePath()
          c.fill()
        }
        c.fillStyle = col.base
        for (let i = 0; i < 3; i++) {
          const w = 28 - i * 7
          const y = 8 - i * 24
          c.beginPath()
          c.moveTo(0, y - 28)
          c.lineTo(w, y - 2)
          c.lineTo(-w, y - 2)
          c.closePath()
          c.fill()
        }
        c.fillStyle = 'rgba(255,255,255,0.55)'
        c.beginPath()
        c.moveTo(0, -64)
        c.lineTo(15, -44)
        c.lineTo(0, -48)
        c.lineTo(-15, -44)
        c.closePath()
        c.fill()
      } else {
        c.fillStyle = col.dark
        c.beginPath()
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? 36 : 17
          const a = -Math.PI / 2 + (i * Math.PI) / 5 + item.seed
          c.lineTo(Math.cos(a) * r, Math.sin(a) * r - 14)
        }
        c.closePath()
        c.fill()
        c.fillStyle = col.base
        c.beginPath()
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? 28 : 13
          const a = -Math.PI / 2 + (i * Math.PI) / 5 + item.seed
          c.lineTo(Math.cos(a) * r, Math.sin(a) * r - 14)
        }
        c.closePath()
        c.fill()
      }
    } else if (shape === 'crate') {
      const col = tint('#ffe6b8', '#d9944e', '#9b5f2c')
      c.fillStyle = col.dark
      roundRect(c, -32, -24, 64, 56, 6)
      c.fill()
      c.fillStyle = col.base
      roundRect(c, -27, -29, 54, 52, 5)
      c.fill()
      c.strokeStyle = col.dark
      c.lineWidth = 5
      c.beginPath()
      c.moveTo(-27, -29)
      c.lineTo(27, 23)
      c.moveTo(27, -29)
      c.lineTo(-27, 23)
      c.stroke()
      c.strokeStyle = col.light
      c.lineWidth = 3
      c.strokeRect(-27, -29, 54, 52)
    } else if (shape === 'house') {
      const col = tint('#c8c4ff', '#8276dc', '#5a4fb0')
      c.fillStyle = col.dark
      c.fillRect(-30, -20, 60, 46)
      c.beginPath()
      c.moveTo(-42, -20)
      c.lineTo(0, -58)
      c.lineTo(42, -20)
      c.closePath()
      c.fill()
      c.fillStyle = col.base
      c.fillRect(-25, -45, 50, 34)
      c.beginPath()
      c.moveTo(-36, -24)
      c.lineTo(0, -56)
      c.lineTo(36, -24)
      c.closePath()
      c.fill()
      c.fillStyle = '#ffe9a8'
      c.fillRect(-14, -12, 14, 16)
      c.fillRect(6, -12, 14, 16)
      c.fillStyle = 'rgba(255,255,255,0.75)'
      c.beginPath()
      c.moveTo(0, -58)
      c.lineTo(25, -37)
      c.lineTo(8, -40)
      c.lineTo(0, -34)
      c.lineTo(-8, -40)
      c.lineTo(-25, -37)
      c.closePath()
      c.fill()
    } else if (shape === 'tower') {
      const col = tint('#e6c8a8', '#b97a4c', '#7c4c2c')
      c.fillStyle = col.dark
      c.fillRect(-20, -38, 40, 68)
      c.fillStyle = col.base
      c.fillRect(-15, -50, 30, 76)
      c.fillStyle = col.dark
      for (let i = -1; i <= 1; i++) c.fillRect(i * 13 - 5, -62, 10, 14)
      c.fillStyle = col.base
      c.fillRect(-19, -62, 10, 14)
      c.fillRect(-5, -62, 10, 14)
      c.fillRect(9, -62, 10, 14)
      c.fillStyle = '#3c2c50'
      c.fillRect(-5, -22, 10, 16)
      c.fillStyle = 'rgba(255,255,255,0.6)'
      c.beginPath()
      c.moveTo(-15, -50)
      c.lineTo(15, -50)
      c.lineTo(8, -56)
      c.lineTo(0, -50)
      c.lineTo(-8, -56)
      c.closePath()
      c.fill()
    } else if (shape === 'gate') {
      const col = tint('#c9cde8', '#7e83ad', '#565a80')
      c.fillStyle = col.dark
      c.fillRect(-42, -34, 26, 64)
      c.fillRect(16, -34, 26, 64)
      c.fillRect(-46, -44, 92, 14)
      c.fillRect(-22, -54, 14, 18)
      c.fillRect(-7, -54, 14, 18)
      c.fillRect(8, -54, 14, 18)
      c.fillStyle = col.base
      c.fillRect(-38, -30, 18, 58)
      c.fillRect(20, -30, 18, 58)
      c.fillRect(-42, -40, 84, 8)
      c.fillStyle = '#3b3660'
      c.beginPath()
      c.moveTo(-16, 30)
      c.lineTo(-16, -8)
      c.quadraticCurveTo(0, -28, 16, -8)
      c.lineTo(16, 30)
      c.closePath()
      c.fill()
      c.fillStyle = 'rgba(255,255,255,0.5)'
      c.fillRect(-42, -42, 84, 4)
    } else {
      // 默认：雪人 / 路障
      const col = tint('#e8f1ff', '#a9b8e8', '#7482b8')
      c.fillStyle = col.dark
      c.beginPath()
      c.arc(0, -6, 32, 0, TAU)
      c.fill()
      c.fillStyle = col.base
      c.beginPath()
      c.arc(0, -14, 27, 0, TAU)
      c.fill()
      c.fillStyle = '#ff9b3d'
      c.beginPath()
      c.moveTo(4, -16)
      c.lineTo(22, -11)
      c.lineTo(4, -8)
      c.closePath()
      c.fill()
      c.fillStyle = '#3d3560'
      c.beginPath()
      c.arc(-9, -22, 3.2, 0, TAU)
      c.arc(8, -22, 3.2, 0, TAU)
      c.fill()
    }

    // 雪帽
    c.fillStyle = 'rgba(255,255,255,0.75)'
    c.beginPath()
    c.ellipse(0, -item.baseR * 0.82, 18, 6, 0, 0, TAU)
    c.fill()
    c.restore()

    // 血条与血量数字（随透视缩放，最远仍保持可读）
    const ui = clamp(p.f, 0.55, 1.35)
    const topY = p.y - (item.baseR + 26) * p.k
    if (!item.dead && item.hp > 0) {
      const bw = (item.boss ? 74 : 56) * clamp(p.f, 0.7, 1.15)
      const bh = 7 * clamp(p.f, 0.75, 1.15)
      const bx = p.x - bw / 2
      c.save()
      roundRect(c, bx, topY, bw, bh, 4)
      c.fillStyle = 'rgba(40,32,80,0.65)'
      c.fill()
      const ratio = clamp(item.hp / item.maxHp, 0, 1)
      roundRect(c, bx + 1, topY + 1, (bw - 2) * ratio, bh - 2, 3)
      c.fillStyle = ratio > 0.5 ? '#7fe08a' : ratio > 0.22 ? '#ffd75e' : '#ff7676'
      c.fill()
      // 血量数字
      const fs = Math.round((item.boss ? 17 : 15) * clamp(scale, 0.8, 1.2) * ui)
      c.font = `800 ${fs}px "Segoe UI", "Microsoft YaHei", sans-serif`
      c.textAlign = 'center'
      c.textBaseline = 'bottom'
      c.lineWidth = 4
      c.strokeStyle = 'rgba(40,30,80,0.85)'
      c.strokeText(String(Math.max(0, Math.ceil(item.hp))), p.x, topY - 3)
      c.fillStyle = '#ffffff'
      c.fillText(String(Math.max(0, Math.ceil(item.hp))), p.x, topY - 3)
      if (item.boss) {
        c.font = `800 ${Math.round(11 * clamp(scale, 0.8, 1.2) * ui)}px "Segoe UI", "Microsoft YaHei", sans-serif`
        c.fillStyle = '#ffe066'
        c.fillText('精英', p.x + bw / 2 - 12, topY + 22)
      }
      c.restore()
    }
  }

  function drawDrop(c, drop) {
    const p = toScreen(drop.x, drop.y)
    if (p.f < 0.22 || p.y > height + 160) return
    const bob = Math.sin(drop.bob) * 3 * p.k
    const s = p.k
    c.save()
    c.translate(p.x, p.y - 8 * s + bob)
    // 光晕
    const color = drop.kind === 'coin' ? '#ffd75e' : drop.kind === 'star' ? '#ffe066' : '#7fe3ff'
    const glow = c.createRadialGradient(0, 0, 1, 0, 0, 26 * s)
    glow.addColorStop(0, drop.kind === 'coin' ? 'rgba(255,215,94,0.55)' : drop.kind === 'star' ? 'rgba(255,224,102,0.6)' : 'rgba(127,227,255,0.65)')
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = glow
    c.beginPath()
    c.arc(0, 0, 26 * s, 0, TAU)
    c.fill()
    c.scale(s, s)
    if (drop.kind === 'coin') {
      const squash = Math.abs(Math.cos(drop.spin))
      c.fillStyle = '#c78b1e'
      c.beginPath()
      c.ellipse(0, 0, 13, 13, 0, 0, TAU)
      c.fill()
      c.fillStyle = '#ffd75e'
      c.beginPath()
      c.ellipse(0, -1, 11 * Math.max(0.35, squash), 11, 0, 0, TAU)
      c.fill()
      c.strokeStyle = '#fff3b8'
      c.lineWidth = 2
      c.beginPath()
      c.ellipse(0, -1, 6 * Math.max(0.35, squash), 6, 0, 0, TAU)
      c.stroke()
    } else if (drop.kind === 'star') {
      c.rotate(Math.sin(drop.spin * 0.5) * 0.25)
      c.fillStyle = '#f0a91e'
      c.beginPath()
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 17 : 8
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      c.closePath()
      c.fill()
      c.fillStyle = '#ffe066'
      c.beginPath()
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 13 : 6
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      c.closePath()
      c.fill()
      c.fillStyle = '#fffbe0'
      c.beginPath()
      c.arc(-3, -4, 3, 0, TAU)
      c.fill()
    } else {
      c.rotate(Math.sin(drop.spin * 0.4) * 0.2)
      c.fillStyle = '#2596c9'
      c.beginPath()
      c.moveTo(0, -18)
      c.lineTo(15, -2)
      c.lineTo(0, 18)
      c.lineTo(-15, -2)
      c.closePath()
      c.fill()
      c.fillStyle = '#7fe3ff'
      c.beginPath()
      c.moveTo(0, -15)
      c.lineTo(11, -2)
      c.lineTo(0, 14)
      c.lineTo(-11, -2)
      c.closePath()
      c.fill()
      c.fillStyle = 'rgba(255,255,255,0.65)'
      c.beginPath()
      c.moveTo(0, -15)
      c.lineTo(-11, -2)
      c.lineTo(-2, 3)
      c.closePath()
      c.fill()
    }
    c.restore()
  }

  function drawStickman(c, t, moving) {
    const ps = playerScreen()
    const s = scale
    const x = ps.x
    const y = ps.y
    const bob = moving ? Math.sin(player.stepPhase * 2) * 2.2 * s : Math.sin(t * 2) * 0.8 * s
    c.save()
    c.translate(x, y + bob)
    c.scale(s, s)
    // 阴影
    c.fillStyle = 'rgba(70,60,140,0.3)'
    c.beginPath()
    c.ellipse(0, 10, 26, 9, 0, 0, TAU)
    c.fill()
    const step = moving ? Math.sin(player.stepPhase) : 0
    const legSwing = step * 16
    // 腿
    c.strokeStyle = '#2c2748'
    c.lineWidth = 5.5
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(0, -8)
    c.lineTo(-9 - legSwing * 0.5, 10)
    c.moveTo(0, -8)
    c.lineTo(9 + legSwing * 0.5, 10)
    c.stroke()
    // 身体
    c.beginPath()
    c.moveTo(0, -8)
    c.lineTo(0, -40)
    c.stroke()
    // 围巾
    c.strokeStyle = '#ef5d4f'
    c.lineWidth = 6
    c.beginPath()
    c.moveTo(-10, -42)
    c.lineTo(10, -42)
    c.stroke()
    c.beginPath()
    c.moveTo(8, -42)
    c.lineTo(22 + Math.sin(t * 6) * 4, -32 + Math.cos(t * 5) * 3)
    c.stroke()
    // 手臂（一只握剑）
    c.strokeStyle = '#2c2748'
    c.lineWidth = 5
    c.beginPath()
    c.moveTo(0, -34)
    c.lineTo(-14, -24 + step * 3)
    c.stroke()
    // 头
    c.fillStyle = '#fff6ea'
    c.beginPath()
    c.arc(0, -54, 13, 0, TAU)
    c.fill()
    c.strokeStyle = '#2c2748'
    c.lineWidth = 4.5
    c.stroke()
    c.fillStyle = '#2c2748'
    c.beginPath()
    c.arc(-4, -56, 2, 0, TAU)
    c.arc(4, -56, 2, 0, TAU)
    c.fill()
    // 小帽
    c.fillStyle = '#4d8df0'
    c.beginPath()
    c.arc(0, -64, 12, Math.PI, TAU)
    c.fill()
    c.fillRect(-14, -66, 28, 4)
    c.fillStyle = '#eaf2ff'
    c.beginPath()
    c.arc(0, -76, 4, 0, TAU)
    c.fill()
    c.restore()
  }

  // 剑身 / 残影的透视投影：worldZ 为相对玩家的前后距离
  function bladeScreen(worldX, worldZ) {
    const ps = playerScreen()
    const sc = scale
    const hy = horizonY()
    const handHeight = 28 * sc
    // 限制镜头后方的极端拉伸，避免剑身糊满整个屏幕
    const f = clamp(CAM / Math.max(CAM * 0.22, worldZ + CAM), 0.26, 2.2)
    return {
      x: width * 0.5 + worldX * sc * f,
      y: hy + (ps.y - hy) * f - handHeight * f,
      f,
    }
  }

  function drawSword(c, t) {
    const ps = playerScreen()
    const s = scale
    const L = stats.swordLen
    const a = player.swordAngle
    const baseX = ps.x
    const baseY = ps.y - 28 * s
    const cosA = Math.cos(a)
    const sinA = Math.sin(a)
    const tip = bladeScreen(cosA * L, sinA * L)
    const dx = tip.x - baseX
    const dy = tip.y - baseY
    const dist = Math.hypot(dx, dy)
    const ux = dist > 0.001 ? dx / dist : 0
    const uy = dist > 0.001 ? dy / dist : -1
    const nx = -uy
    const ny = ux
    const angle = Math.atan2(dy, dx)
    const ready = stats.sweepUnlocked && player.energy >= 1

    // 旋转残影（同样按透视投影）
    c.save()
    for (let i = 0; i < trail.length; i++) {
      const tr = trail[i]
      const p = bladeScreen(tr.x, tr.y - player.distance)
      const alpha = (tr.life / 0.22) * 0.35
      c.strokeStyle = ready ? `rgba(120,225,255,${alpha})` : `rgba(225,235,255,${alpha})`
      c.lineWidth = Math.max(1, 6 * s * (tr.life / 0.22) * clamp(p.f, 0.55, 1.4))
      c.beginPath()
      c.moveTo(baseX, baseY)
      c.lineTo(p.x, p.y)
      c.stroke()
    }
    c.restore()

    // 剑柄与护手（握持处，按玩家所在位置的比例绘制）
    c.save()
    c.translate(baseX, baseY)
    c.rotate(angle)
    c.fillStyle = ready ? '#48b7d8' : '#8a5a36'
    roundRect(c, -22 * s, -6 * s, 34 * s, 12 * s, 5 * s)
    c.fill()
    c.fillStyle = ready ? '#bff2ff' : '#c99b6a'
    roundRect(c, -26 * s, -7 * s, 10 * s, 14 * s, 4 * s)
    c.fill()
    c.fillStyle = ready ? '#2b8fb5' : '#d4a04a'
    roundRect(c, 10 * s, -17 * s, 12 * s, 34 * s, 5 * s)
    c.fill()
    c.fillStyle = ready ? '#e6fbff' : '#ffe08a'
    c.beginPath()
    c.arc(16 * s, 0, 5.5 * s, 0, TAU)
    c.fill()
    c.restore()

    // 剑身：从握持点延伸到透视投影后的剑尖，近大远小
    const bladeStartDist = Math.min(dist, 22 * s)
    const bx = baseX + ux * bladeStartDist
    const by = baseY + uy * bladeStartDist
    const halfW = Math.max(8, 13 - L / 220) * s
    const widthScale = clamp(tip.f, 0.32, 1.9)
    const wBase = Math.max(2, halfW * clamp((tip.f + 1) * 0.5, 0.55, 1.35))
    const wPre = Math.max(1.6, halfW * widthScale * 0.82)
    const taper = Math.min(dist * 0.16, 26 * s * widthScale)
    const preX = tip.x - ux * taper
    const preY = tip.y - uy * taper
    const midX = (bx + tip.x) * 0.5
    const midY = (by + tip.y) * 0.5
    const grad = c.createLinearGradient(midX - nx * wBase, midY - ny * wBase, midX + nx * wBase, midY + ny * wBase)
    if (ready) {
      grad.addColorStop(0, '#ffffff')
      grad.addColorStop(0.35, '#9fe9ff')
      grad.addColorStop(0.65, '#5bc9ee')
      grad.addColorStop(1, '#2f8fb8')
    } else {
      grad.addColorStop(0, '#ffffff')
      grad.addColorStop(0.4, '#dfe9ff')
      grad.addColorStop(0.7, '#a8bbf0')
      grad.addColorStop(1, '#7d90cc')
    }
    c.fillStyle = grad
    c.beginPath()
    c.moveTo(bx + nx * wBase, by + ny * wBase)
    c.lineTo(preX + nx * wPre, preY + ny * wPre)
    c.lineTo(tip.x, tip.y)
    c.lineTo(preX - nx * wPre, preY - ny * wPre)
    c.lineTo(bx - nx * wBase, by - ny * wBase)
    c.closePath()
    c.fill()
    c.strokeStyle = ready ? 'rgba(230,250,255,0.95)' : 'rgba(250,252,255,0.95)'
    c.lineWidth = Math.max(1.2, 2.4 * s * clamp(tip.f, 0.55, 1.25))
    c.stroke()
    // 中脊
    c.strokeStyle = ready ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.75)'
    c.lineWidth = Math.max(1, 3 * s * clamp(tip.f, 0.55, 1.2))
    c.beginPath()
    c.moveTo(bx + ux * 6 * s, by + uy * 6 * s)
    c.lineTo(preX - ux * 4 * s, preY - uy * 4 * s)
    c.stroke()
    // 剑尖发光
    if (ready) {
      const glowR = 42 * s * clamp(tip.f, 0.5, 1.5)
      const tipGrad = c.createRadialGradient(tip.x, tip.y, 1, tip.x, tip.y, glowR)
      tipGrad.addColorStop(0, 'rgba(190,245,255,0.9)')
      tipGrad.addColorStop(1, 'rgba(120,225,255,0)')
      c.fillStyle = tipGrad
      c.beginPath()
      c.arc(tip.x, tip.y, glowR, 0, TAU)
      c.fill()
    }

    // 玩家握剑的手臂
    c.save()
    c.strokeStyle = '#2c2748'
    c.lineWidth = 5 * s
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(ps.x, ps.y - 62 * s)
    c.lineTo(baseX + ux * 8 * s, baseY + uy * 8 * s)
    c.stroke()
    c.restore()
    void t
  }

  function drawEffects(c, now) {
    const ps = playerScreen()
    // 巨剑横扫圈
    if (sweep) {
      const k = sweep.t / sweep.dur
      const r = sweep.r * scale
      c.save()
      c.translate(ps.x, ps.y)
      c.strokeStyle = `rgba(150,235,255,${(1 - k) * 0.9})`
      c.lineWidth = (24 - 16 * k) * scale
      c.beginPath()
      c.arc(0, 0, r, 0, TAU)
      c.stroke()
      c.strokeStyle = `rgba(255,255,255,${(1 - k) * 0.8})`
      c.lineWidth = 4 * scale
      c.beginPath()
      c.arc(0, 0, r * 0.94, 0, TAU)
      c.stroke()
      c.fillStyle = `rgba(150,235,255,${(1 - k) * 0.12})`
      c.beginPath()
      c.arc(0, 0, r, 0, TAU)
      c.fill()
      c.restore()
    }
    // 拾取范围圈（指针）
    if (pointer.active && pointer.inside) {
      const r = stats.pickupRadius * scale
      c.save()
      c.strokeStyle = 'rgba(255,255,255,0.45)'
      c.lineWidth = 2
      c.setLineDash([8, 8])
      c.beginPath()
      c.arc(pointer.sx, pointer.sy, r, 0, TAU)
      c.stroke()
      c.setLineDash([])
      c.fillStyle = 'rgba(255,255,255,0.10)'
      c.beginPath()
      c.arc(pointer.sx, pointer.sy, r, 0, TAU)
      c.fill()
      c.fillStyle = 'rgba(255,255,255,0.85)'
      c.beginPath()
      c.arc(pointer.sx, pointer.sy, 5, 0, TAU)
      c.fill()
      c.restore()
    }
    // 粒子
    for (const p of particles) {
      const sp = toScreen(p.x, p.y)
      const alpha = clamp(p.life / p.max, 0, 1)
      c.globalAlpha = alpha
      c.fillStyle = p.color
      c.beginPath()
      c.arc(sp.x, sp.y, p.size * scale, 0, TAU)
      c.fill()
    }
    c.globalAlpha = 1
    // 飘字
    for (const f of floaters) {
      const sp = toScreen(f.x, f.y)
      const alpha = clamp(f.life / f.max, 0, 1)
      c.save()
      c.globalAlpha = alpha
      c.font = `800 ${Math.round(15 * clamp(scale, 0.8, 1.15))}px "Segoe UI", "Microsoft YaHei", sans-serif`
      c.textAlign = 'center'
      c.lineWidth = 4
      c.strokeStyle = 'rgba(45,35,90,0.8)'
      c.strokeText(f.text, sp.x, sp.y)
      c.fillStyle = f.color
      c.fillText(f.text, sp.x, sp.y)
      c.restore()
    }
    // 体力耗尽收尾倒计时提示
    if (inGrace && !ended) {
      const ps2 = playerScreen()
      c.save()
      c.font = `800 ${Math.round(15 * clamp(scale, 0.85, 1.15))}px "Segoe UI", "Microsoft YaHei", sans-serif`
      c.textAlign = 'center'
      c.lineWidth = 4
      c.strokeStyle = 'rgba(40, 20, 60, 0.85)'
      const pulse = 0.75 + Math.sin(now * 0.008) * 0.25
      const label = `体力耗尽 · ${Math.max(0, exhaustTimer).toFixed(1)} 秒后自动结算，快砍伐拾取！`
      c.strokeText(label, ps2.x, ps2.y + 50 * scale)
      c.fillStyle = `rgba(255,190,140,${pulse})`
      c.fillText(label, ps2.x, ps2.y + 50 * scale)
      c.restore()
    }
    // 横扫提示（能量满但未解锁）
    if (hintTimer > 0) {
      c.save()
      c.globalAlpha = Math.min(1, hintTimer)
      c.font = `700 ${Math.round(15 * scale)}px "Segoe UI", "Microsoft YaHei", sans-serif`
      c.textAlign = 'center'
      c.fillStyle = '#ffe066'
      c.fillText('能量还没蓄满，再等等…', width / 2, height - 120 * scale)
      c.restore()
    }
  }

  function drawBlocker(c, b, now) {
    if (b.dead) return
    const p = project(b.x, b.y)
    if (p.f < 0.18 || p.y < -240 || p.y > height + 260) return
    const isBoss = b.kind === 'boss'
    const baseR = 46
    const s = p.k * (isBoss ? 1.34 : 1)
    const t = now / 1000
    const bob = Math.sin(t * (isBoss ? 2.2 : 3) + b.seed) * 3
    const ui = clamp(p.f, 0.68, 1.5)

    // 地面阴影
    c.save()
    c.fillStyle = 'rgba(58, 44, 120, 0.32)'
    c.beginPath()
    c.ellipse(p.x, p.y + 6 * p.k, baseR * 1.15 * s, baseR * 0.36 * s, 0, 0, TAU)
    c.fill()
    c.restore()

    c.save()
    c.translate(p.x, p.y + bob * p.k - 20 * p.k)
    c.rotate(b.wobble + Math.sin(t * 1.6 + b.seed) * 0.025)
    c.scale(s, s)

    const flash = b.flash > 0.05
    const bodyDark = flash ? '#ffffff' : isBoss ? '#45248f' : '#8f2148'
    const bodyMain = flash ? '#ffffff' : isBoss ? '#7c4bdc' : '#e24b6c'
    const bodyLight = flash ? '#ffffff' : isBoss ? '#b28bff' : '#ff8fa3'

    // 角
    c.fillStyle = flash ? '#ffffff' : isBoss ? '#ffd75e' : '#e8f3ff'
    c.beginPath()
    c.moveTo(-34, -48)
    c.lineTo(-52, -88)
    c.lineTo(-18, -64)
    c.closePath()
    c.moveTo(34, -48)
    c.lineTo(52, -88)
    c.lineTo(18, -64)
    c.closePath()
    c.fill()

    // 身体
    c.fillStyle = bodyDark
    c.beginPath()
    c.ellipse(0, 0, 54, 52, 0, 0, TAU)
    c.fill()
    c.fillStyle = bodyMain
    c.beginPath()
    c.ellipse(-2, -5, 48, 45, 0, 0, TAU)
    c.fill()
    // 高光
    c.fillStyle = 'rgba(255,255,255,0.24)'
    c.beginPath()
    c.ellipse(-16, -24, 18, 11, -0.5, 0, TAU)
    c.fill()
    // 肚皮
    c.fillStyle = flash ? '#ffffff' : isBoss ? '#ddccff' : '#ffd0d8'
    c.beginPath()
    c.ellipse(0, 14, 30, 24, 0, 0, TAU)
    c.fill()
    // 手臂/爪子
    c.fillStyle = bodyDark
    c.beginPath()
    c.ellipse(-52, 4, 15, 24, 0.5, 0, TAU)
    c.ellipse(52, 4, 15, 24, -0.5, 0, TAU)
    c.fill()

    // 眼睛
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.ellipse(-19, -15, 13, 15, 0, 0, TAU)
    c.ellipse(19, -15, 13, 15, 0, 0, TAU)
    c.fill()
    c.fillStyle = '#2a1838'
    c.beginPath()
    c.arc(-16, -13, 6.5, 0, TAU)
    c.arc(16, -13, 6.5, 0, TAU)
    c.fill()
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.arc(-18, -16, 2.2, 0, TAU)
    c.arc(14, -16, 2.2, 0, TAU)
    c.fill()
    // 怒眉
    c.strokeStyle = '#2a1838'
    c.lineWidth = 5
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(-32, -34)
    c.lineTo(-8, -26)
    c.moveTo(32, -34)
    c.lineTo(8, -26)
    c.stroke()

    // 嘴与牙
    c.fillStyle = '#3a1030'
    c.beginPath()
    c.ellipse(0, 18, 21, 12, 0, 0, Math.PI)
    c.fill()
    c.fillStyle = '#ffffff'
    for (const tx of [-13, -2, 9]) {
      c.beginPath()
      c.moveTo(tx, 18)
      c.lineTo(tx + 5, 28)
      c.lineTo(tx + 10, 18)
      c.closePath()
      c.fill()
    }

    // BOSS 皇冠 / 精英头带
    if (isBoss) {
      c.fillStyle = '#ffd75e'
      c.beginPath()
      c.moveTo(-34, -54)
      c.lineTo(-40, -84)
      c.lineTo(-20, -68)
      c.lineTo(0, -92)
      c.lineTo(20, -68)
      c.lineTo(40, -84)
      c.lineTo(34, -54)
      c.closePath()
      c.fill()
      c.fillStyle = '#ff5d6c'
      c.beginPath()
      c.arc(0, -70, 5, 0, TAU)
      c.fill()
    } else {
      c.fillStyle = 'rgba(255, 224, 102, 0.95)'
      c.fillRect(-36, -58, 72, 8)
      c.fillStyle = '#ffffff'
      c.beginPath()
      c.arc(0, -58, 7, Math.PI, TAU)
      c.fill()
    }
    c.restore()

    // 顶部血条 + 名称 + 血量数字（屏幕空间保持可读）
    const bw = (isBoss ? 176 : 118) * ui
    const bh = (isBoss ? 13 : 10) * ui
    const topY = p.y - (baseR * (isBoss ? 1.95 : 1.7) + 20) * p.k
    const bx = p.x - bw / 2
    c.save()
    // 名称
    c.font = `900 ${Math.round((isBoss ? 15 : 12) * ui)}px "Segoe UI", "Microsoft YaHei", sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'bottom'
    c.lineWidth = 4
    c.strokeStyle = 'rgba(32, 20, 66, 0.9)'
    const label = isBoss ? `首领 ${stage.boss}` : `精英 ${b.index + 1}/4`
    c.strokeText(label, p.x, topY - 6 * ui)
    c.fillStyle = isBoss ? '#ffe066' : '#ffd0d8'
    c.fillText(label, p.x, topY - 6 * ui)
    // 血条
    roundRect(c, bx - 2, topY - 2, bw + 4, bh + 4, (bh + 4) / 2)
    c.fillStyle = 'rgba(24, 16, 52, 0.86)'
    c.fill()
    const ratio = clamp(b.hp / b.maxHp, 0, 1)
    if (ratio > 0) {
      roundRect(c, bx, topY, Math.max(2, bw * ratio), bh, bh / 2)
      c.fillStyle = isBoss ? '#ff5d6c' : '#ff8a5c'
      c.fill()
      roundRect(c, bx, topY, Math.max(2, bw * ratio), bh * 0.45, bh / 2)
      c.fillStyle = 'rgba(255,255,255,0.3)'
      c.fill()
    }
    // 血量数字
    c.font = `900 ${Math.round((isBoss ? 14 : 12) * ui)}px "Segoe UI", "Microsoft YaHei", sans-serif`
    c.textBaseline = 'middle'
    c.lineWidth = 4
    c.strokeStyle = 'rgba(28, 18, 56, 0.92)'
    const hpText = `${Math.max(0, Math.ceil(b.hp))}/${b.maxHp}`
    c.strokeText(hpText, p.x, topY + bh / 2 + 1)
    c.fillStyle = '#ffffff'
    c.fillText(hpText, p.x, topY + bh / 2 + 1)
    c.restore()
  }

  function render(now) {
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.save()
    const sh = shake > 0 ? shake * scale * 0.6 : 0
    if (sh > 0) ctx.translate(rand(-sh, sh), rand(-sh, sh))

    drawBackground(ctx)

    // 物品与精英 / BOSS 按纵深排序（远的先画，身后的最后画）
    const sorted = []
    for (const item of items) if (!item.dead) sorted.push(item)
    for (const blocker of blockers) if (!blocker.dead) sorted.push(blocker)
    sorted.sort((a, b) => b.y - a.y)
    const drawObj = (o) => {
      if (o.kind === 'elite' || o.kind === 'boss') drawBlocker(ctx, o, now)
      else drawItem(ctx, o, now)
    }
    for (const o of sorted) {
      if (o.y > player.distance) drawObj(o)
    }

    // 掉落物
    for (const drop of drops) drawDrop(ctx, drop)

    drawStickman(ctx, now / 1000, walkingNow && !ended)
    drawSword(ctx, now / 1000)
    for (const o of sorted) {
      if (o.y <= player.distance) drawObj(o)
    }
    drawEffects(ctx, now)

    // 雪花（屏幕空间）
    ctx.save()
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    for (const s of snow) {
      ctx.beginPath()
      ctx.arc(s.x * width, s.y * height, s.r * scale, 0, TAU)
      ctx.fill()
    }
    ctx.restore()

    // 通关闪光
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.5, flash)})`
      ctx.fillRect(0, 0, width, height)
    }
    ctx.restore()

    if (ended && endTimer > 0) {
      const k = clamp(1 - endTimer / 1.15, 0, 1)
      ctx.save()
      ctx.fillStyle = `rgba(24,20,56,${0.45 * k})`
      ctx.fillRect(0, 0, width, height)
      ctx.font = `900 ${Math.round(44 * clamp(scale, 0.8, 1.2))}px "Segoe UI", "Microsoft YaHei", sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 8
      ctx.strokeStyle = 'rgba(40,30,90,0.9)'
      ctx.strokeText('通关！', width / 2, height * 0.42)
      ctx.fillStyle = '#ffe066'
      ctx.fillText('通关！', width / 2, height * 0.42)
      ctx.restore()
    }
  }

  let hudAccum = 0
  function emitHud(force) {
    if (!onHud) return
    if (!force && hudAccum < 0.08) return
    hudAccum = 0
    const aliveBlockers = blockers.filter((b) => !b.dead)
    const nextBlock = aliveBlockers[0] || null
    let engaged = null
    if (nextBlock) {
      const gap = nextBlock.y - player.distance
      const stopGap = nextBlock.kind === 'boss' ? BOSS_STOP_GAP : ELITE_STOP_GAP
      if (gap <= stopGap + 150) {
        engaged = {
          kind: nextBlock.kind,
          index: nextBlock.index,
          hp: Math.max(0, Math.ceil(nextBlock.hp)),
          maxHp: nextBlock.maxHp,
          ratio: clamp(nextBlock.hp / nextBlock.maxHp, 0, 1),
          blocked: blockedNow,
          name: nextBlock.kind === 'boss' ? `首领 ${stage.boss}` : `精英 ${nextBlock.index + 1}/4`,
        }
      }
    }
    onHud({
      time: elapsed,
      percent: Math.min(100, progress),
      blockers: blockers.map((b) => ({
        kind: b.kind,
        index: b.index,
        percent: clamp((b.y / distTarget) * 100, 0, 100),
        dead: b.dead,
      })),
      engaged,
      blocked: blockedNow,
      kills: totalKills,
      stamina: player.stamina,
      staminaMax: stats.staminaMax,
      energy: player.energy,
      sweepUnlocked: stats.sweepUnlocked,
      exhausted: player.exhausted,
      exhaustIn: inGrace && !ended ? Math.max(0, exhaustTimer) : 0,
      coinValue: stats.coinValue,
      dropsReady: stats.starDropLevel > 0 || stats.gemDropLevel > 0,
      coins: collected.coins,
      stars: collected.stars,
      gems: collected.gems,
      swordMeters: stats.swordLen / 26,
      xpGained: Math.round(xpGained),
      cleared: ended && endPayload ? endPayload.cleared : false,
    })
  }

  function frame(now) {
    if (destroyed) return
    const t = now / 1000
    let dt = last ? t - last : 0.016
    last = t
    dt = Math.min(0.05, Math.max(0, dt))
    update(dt)
    render(now)
    hudAccum += dt
    emitHud(false)
    raf = requestAnimationFrame(frame)
  }

  initLaneItems()
  // 开场时把指针放到角色前方一点
  setPointerCenter()
  emitHud(true)
  raf = requestAnimationFrame(frame)

  return {
    destroy() {
      destroyed = true
      cancelAnimationFrame(raf)
      ro?.disconnect()
      window.removeEventListener('resize', resize)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('contextmenu', onContextMenu)
      window.removeEventListener('keydown', onKeyDown)
    },
    pause() {
      paused = true
    },
    resume() {
      paused = false
      last = 0
      sfx.ensure()
    },
    setSfx(enabled) {
      sfx.enabled = enabled
    },
    setEscapeHandler(fn) {
      onEscape = fn
    },
    endRun() {
      requestEnd()
    },
  }
}
