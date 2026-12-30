import { COLORS, SHAPES, SPIKE_H, START_OFFSET, columnTop } from './game.js'

const INK = '#1f2433'
const DEPTH_X = 16
const DEPTH_Y = -11
const VIEW_H = 620

const shadeCache = new Map()
function shade(hex, amt) {
  const key = hex + amt
  if (shadeCache.has(key)) return shadeCache.get(key)
  const n = parseInt(hex.slice(1), 16)
  const f = (c) => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)
  const out = `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`
  shadeCache.set(key, out)
  return out
}

function poly(ctx, pts, fill, stroke, lw = 2) {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
  if (fill) { ctx.fillStyle = fill; ctx.fill() }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke() }
}

function rrect(ctx, x, y, w, h, r, fill, stroke, lw = 1.5) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  if (fill) { ctx.fillStyle = fill; ctx.fill() }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke() }
}

function dot(ctx, x, y, r, fill) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
}

function box(ctx, x, y, w, h, c, r = 3) {
  const edge = shade(c, -0.45)
  poly(ctx, [[x + 2, y + 1], [x + DEPTH_X, y + DEPTH_Y], [x + w + DEPTH_X - 2, y + DEPTH_Y], [x + w - 1, y + 1]], shade(c, 0.28), edge, 1.5)
  poly(ctx, [[x + w - 1, y + 1], [x + w + DEPTH_X - 2, y + DEPTH_Y], [x + w + DEPTH_X - 2, y + h + DEPTH_Y], [x + w - 1, y + h]], shade(c, -0.25), edge, 1.5)
  rrect(ctx, x, y, w, h, r, c, edge)
  return edge
}

// x, y 为正面左上角
function drawFood(ctx, p, x, y, w) {
  const c = COLORS[p.color]
  const h = p.h
  const light = shade(c, 0.55)
  const dark = shade(c, -0.3)
  const id = SHAPES[p.shape].id
  if (id === 'loaf') {
    const edge = box(ctx, x, y + 2, w, h - 2, c, [12, 12, 4, 4])
    ctx.strokeStyle = light; ctx.lineWidth = 4; ctx.lineCap = 'round'
    for (let i = 0; i < 3; i++) {
      const sx = x + 14 + i * 17
      ctx.beginPath(); ctx.moveTo(sx, y + 15); ctx.lineTo(sx + 7, y + 8); ctx.stroke()
    }
    ctx.fillStyle = edge
    rrect(ctx, x + 3, y + h - 6, w - 6, 3, 1.5, dark)
  } else if (id === 'slab') {
    box(ctx, x, y, w, h, c, 2)
    for (let i = 0; i < 3; i++) {
      rrect(ctx, x + 5 + i * 19, y + 5, 16, h - 10, 2, dark)
      rrect(ctx, x + 7 + i * 19, y + 7, 12, h - 14, 1.5, shade(c, 0.12))
    }
  } else if (id === 'crisp') {
    box(ctx, x, y, w, h, c, 2)
    ctx.fillStyle = '#fff3d6'
    ctx.fillRect(x + 1, y + h / 2 - 2, w - 2, 4)
    for (let i = 0; i < 5; i++) dot(ctx, x + 8 + i * 12, y + 3.5, 1.3, dark)
  } else if (id === 'round') {
    const edge = shade(c, -0.45)
    rrect(ctx, x + 6, y - 5, w - 2, h, h / 2, dark, edge)
    rrect(ctx, x, y, w, h, h / 2, c, edge)
    rrect(ctx, x + 3, y + h / 2 - 4, w - 6, 8, 4, '#fff6e6', edge, 1)
    rrect(ctx, x + 14, y + 3, 18, 3, 1.5, light)
  } else if (id === 'bun') {
    const edge = shade(c, -0.45)
    rrect(ctx, x + 8, y - 6, w - 4, h, [h, h, 6, 6], dark, edge)
    rrect(ctx, x, y, w, h, [h, h, 6, 6], c, edge)
    ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.lineCap = 'round'
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(x + w / 2, y + 5); ctx.quadraticCurveTo(x + w / 2 + i * 10, y + 8, x + w / 2 + i * 13, y + 15); ctx.stroke()
    }
    dot(ctx, x + w / 2, y + 5, 3, light)
  } else if (id === 'jelly') {
    const edge = shade(c, -0.4)
    poly(ctx, [[x + 10, y + 2], [x + 22, y - 7], [x + w + 6, y - 7], [x + w + 10, y + h - 9], [x + w, y + h]], dark, edge, 1.5)
    poly(ctx, [[x + 10, y], [x + w - 10, y], [x + w, y + h], [x, y + h]], c, edge, 1.5)
    poly(ctx, [[x + 14, y + 5], [x + 20, y + 5], [x + 14, y + h - 5], [x + 8, y + h - 5]], light)
    dot(ctx, x + w / 2 + 4, y + h * 0.6, 4, light)
    dot(ctx, x + w / 2 + 14, y + h * 0.4, 2.5, light)
  } else if (id === 'cake') {
    const edge = box(ctx, x, y, w, h, '#fbe7c0', 3)
    ctx.fillStyle = c
    ctx.fillRect(x + 1, y + 15, w - 2, 6)
    ctx.beginPath()
    ctx.moveTo(x, y + 10); ctx.lineTo(x, y + 3); ctx.quadraticCurveTo(x, y, x + 3, y)
    ctx.lineTo(x + w - 3, y); ctx.quadraticCurveTo(x + w, y, x + w, y + 3); ctx.lineTo(x + w, y + 10)
    for (let i = 3; i >= 0; i--) ctx.quadraticCurveTo(x + i * 16 + 8, y + 17, x + i * 16, y + 10)
    ctx.closePath(); ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = 1.5; ctx.stroke()
    poly(ctx, [[x + 2, y], [x + DEPTH_X, y + DEPTH_Y], [x + w + DEPTH_X - 2, y + DEPTH_Y], [x + w - 1, y]], shade(c, 0.25), edge, 1.5)
  } else {
    box(ctx, x, y, w, h, c, 8)
    ctx.strokeStyle = '#fff6e6'; ctx.lineWidth = 3; ctx.lineCap = 'round'
    for (const cx of [x + 18, x + w - 18]) {
      ctx.beginPath()
      for (let a = 0; a < Math.PI * 4; a += 0.4) {
        const r = 1 + a * 0.75
        ctx.lineTo(cx + Math.cos(a) * r, y + h / 2 + Math.sin(a) * r)
      }
      ctx.stroke()
    }
  }
}

function cloud(ctx, x, y, s, fill, line) {
  const puffs = [[0, 0, 60], [70, -30, 80], [160, -10, 65], [230, 15, 50], [110, 30, 70], [30, 35, 50]]
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.fillStyle = line
  for (const [a, b, r] of puffs) { ctx.beginPath(); ctx.arc(a, b, r + 4, 0, 7); ctx.fill() }
  ctx.fillStyle = fill
  for (const [a, b, r] of puffs) { ctx.beginPath(); ctx.arc(a, b, r, 0, 7); ctx.fill() }
  ctx.fillStyle = shade(fill, 0.3)
  ctx.beginPath()
  for (const [a, b, r] of puffs.slice(0, 4)) { ctx.moveTo(a + r * 0.6, b - r * 0.2); ctx.arc(a - r * 0.12, b - r * 0.2, r * 0.72, 0, 7) }
  ctx.fill()
  ctx.strokeStyle = line; ctx.lineWidth = 4; ctx.lineCap = 'round'
  ctx.beginPath()
  for (let t = 0; t < 9; t += 0.3) ctx.lineTo(150 + Math.cos(t) * t * 3.5, 10 + Math.sin(t) * t * 3.5)
  ctx.stroke()
  ctx.restore()
}

function drawBackground(ctx, W, H, camX, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#f7a07c')
  g.addColorStop(0.6, '#f9b48a')
  g.addColorStop(1, '#fbd49a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  const layer = (spacing, factor, draw) => {
    const off = camX * factor + time * 6
    const first = Math.floor(off / spacing) - 1
    for (let i = first; i * spacing - off < W + spacing; i++) draw(i * spacing - off, i)
  }
  layer(520, 0.08, (x, i) => cloud(ctx, x, 150 + ((i * 97) & 127), 0.55, '#fbc29c', '#ee9a7c'))
  layer(760, 0.18, (x, i) => cloud(ctx, x + 200, 110 + ((i * 61) & 63) * 3, 0.9, '#f8b08a', '#d9695a'))
  layer(300, 0.3, (x, i) => cloud(ctx, x, H + 10 - ((i * 37) & 31), 1.1, '#f59a7c', '#c9504f'))
}

function drawRoad(ctx, x0, x1, gy) {
  const dx = 46, dy = -34, th = 34
  poly(ctx, [[x1, gy], [x1 + dx, gy + dy], [x1 + dx, gy + dy + th], [x1, gy + th]], '#2c3a4a', INK, 3)
  poly(ctx, [[x0, gy], [x0 + dx, gy + dy], [x1 + dx, gy + dy], [x1, gy]], '#fbf1dc', INK, 3)
  for (const sx of [x0 + 18, x1 - 30]) {
    poly(ctx, [[sx, gy - 2], [sx + dx - 4, gy + dy + 2], [sx + dx + 8, gy + dy + 2], [sx + 12, gy - 2]], '#f6cf3c')
  }
  poly(ctx, [[x0, gy], [x1, gy], [x1, gy + th], [x0, gy + th]], '#f4a56c', INK, 3)
  dot(ctx, x0 + 16, gy + th / 2, 4, INK)
  dot(ctx, x1 - 16, gy + th / 2, 4, INK)
  let i = 0
  for (let x = x0 + 80; x < x1 - 70; x += 150, i++) {
    const cy = gy + th / 2
    if (i % 2 === 0) {
      poly(ctx, [[x + 6, cy - 9], [x + 44, cy - 9], [x + 38, cy + 9], [x, cy + 9]], '#fffaf0', INK, 1.5)
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x + 14 + k * 7, cy - 5); ctx.lineTo(x + 10 + k * 7, cy + 5); ctx.stroke() }
    } else {
      const cx = x + 20
      poly(ctx, [[cx, cy - 9], [cx + 2.5, cy - 2.5], [cx + 9, cy], [cx + 2.5, cy + 2.5], [cx, cy + 9], [cx - 2.5, cy + 2.5], [cx - 9, cy], [cx - 2.5, cy - 2.5]], '#ffe066', INK, 1.2)
    }
  }
}

function drawFlag(ctx, x, y, time, active) {
  rrect(ctx, x - 8, y - 5, 16, 7, 3, '#7fd8b4', INK, 2)
  ctx.strokeStyle = INK; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 110); ctx.stroke()
  const wave = Math.sin(time * 5) * 3
  ctx.beginPath()
  ctx.moveTo(x, y - 100)
  ctx.quadraticCurveTo(x + 22, y - 108 + wave, x + 46, y - 96 + wave)
  ctx.lineTo(x + 36, y - 84 + wave)
  ctx.lineTo(x + 46, y - 72 + wave)
  ctx.quadraticCurveTo(x + 22, y - 82, x, y - 74)
  ctx.closePath()
  ctx.fillStyle = active ? '#86e0bd' : '#f4efe4'
  ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke()
  if (active) {
    ctx.beginPath(); ctx.moveTo(x + 12, y - 88); ctx.lineTo(x + 18, y - 83); ctx.lineTo(x + 27, y - 94); ctx.stroke()
  }
  ctx.beginPath(); ctx.arc(x, y - 112, 5, 0, 7); ctx.fillStyle = '#f08a4b'; ctx.fill(); ctx.stroke()
}

function drawSpikes(ctx, x, y, w) {
  poly(ctx, [[x - 4, y + 6], [x + 10, y - 14], [x + w + 14, y - 14], [x + w, y + 6]], '#c9655a', INK, 2)
  const n = Math.max(2, Math.round(w / 20))
  const sw = w / n
  for (const [ox, oy] of [[9, -10], [0, 3]]) {
    for (let i = 0; i < n; i++) {
      const bx = x + ox + i * sw
      poly(ctx, [[bx, y + oy], [bx + sw / 2, y + oy - SPIKE_H], [bx + sw, y + oy]], '#a8324a', INK, 1.8)
      poly(ctx, [[bx + sw / 2, y + oy - SPIKE_H + 3], [bx + sw / 2, y + oy - 2], [bx + 4, y + oy - 2]], '#e0566a')
    }
  }
}

function drawKnife(ctx, x, y, k) {
  ctx.save()
  ctx.translate(x, y - 22)
  let angle = 0
  if (!k.grounded && !k.slamming) {
    if (k.flip > 0) angle = (1 - k.flip) * Math.PI * 2
    else angle = Math.max(-0.25, Math.min(0.35, -k.vy / 2500))
  }
  if (k.slamming) {
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.lineCap = 'round'
    for (const sx of [-10, 8, 26]) { ctx.beginPath(); ctx.moveTo(sx, -30); ctx.lineTo(sx, -80 - (sx & 7) * 3); ctx.stroke() }
  }
  ctx.rotate(angle)
  // 刀柄
  rrect(ctx, -62, -16, 44, 13, 5, '#2f5fb3', INK, 2.5)
  dot(ctx, -52, -9.5, 2, '#e8eef5'); dot(ctx, -40, -9.5, 2, '#e8eef5'); dot(ctx, -28, -9.5, 2, '#e8eef5')
  // 刀身
  const g = ctx.createLinearGradient(0, -20, 0, 22)
  g.addColorStop(0, '#dfe7ef'); g.addColorStop(1, '#9fb0c2')
  ctx.beginPath()
  ctx.moveTo(-20, -20); ctx.lineTo(44, -20); ctx.lineTo(44, 14); ctx.quadraticCurveTo(44, 22, 34, 22); ctx.lineTo(-20, 22); ctx.closePath()
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke()
  ctx.fillStyle = '#f7fbff'; ctx.fillRect(-18, 15, 58, 5)
  poly(ctx, [[-6, -16], [6, -16], [-6, 10], [-14, 10]], 'rgba(255,255,255,.55)')
  dot(ctx, 34, -11, 3.5, INK)
  ctx.restore()
}

export function createFx() {
  return { parts: [], texts: [], shake: 0, camX: null, camLift: 0, time: 0 }
}

export function spawnFx(fx, e) {
  if (e.type === 'cut') {
    const c = COLORS[e.color]
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1
      fx.parts.push({
        x: e.x + (Math.random() - 0.5) * e.w * 0.8,
        y: e.y + (Math.random() - 0.5) * e.h,
        vx: side * (80 + Math.random() * 260),
        vy: 120 + Math.random() * 320,
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 18,
        s: 6 + Math.random() * 9,
        c: i % 3 === 0 ? shade(c, 0.4) : c,
        edge: shade(c, -0.45),
        life: 0.55 + Math.random() * 0.35,
        max: 0.9,
      })
    }
    fx.parts.push({ flash: true, x: e.x, y: e.y, s: e.w, life: 0.14, max: 0.14 })
    const last = fx.texts[fx.texts.length - 1]
    if (last && last.kind === 'score' && last.life > 0.5) {
      last.points += e.points; last.life = 0.8; last.x = e.x; last.y = Math.max(last.y, e.y + 40)
    } else fx.texts.push({ kind: 'score', points: e.points, x: e.x, y: e.y + 40, life: 0.8 })
    fx.shake = Math.max(fx.shake, 2)
  } else if (e.type === 'fail') {
    fx.shake = 10
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      fx.parts.push({ x: e.x, y: Math.max(e.y, -60) + 20, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260 + 150, rot: a, vr: 8, s: 8, c: '#ffe066', edge: INK, life: 0.6, max: 0.6 })
    }
  } else if (e.type === 'land' && e.slam) {
    fx.shake = Math.max(fx.shake, 5)
    for (let i = 0; i < 8; i++) {
      fx.parts.push({ x: e.x, y: 4, vx: (i - 3.5) * 70, vy: 60 + Math.random() * 80, rot: 0, vr: 4, s: 6, c: '#fff6e6', edge: '#d9a07c', life: 0.35, max: 0.35 })
    }
  }
}

export function updateFx(fx, dt) {
  fx.time += dt
  fx.shake = Math.max(0, fx.shake - dt * 30)
  for (const p of fx.parts) {
    p.life -= dt
    if (p.flash) continue
    p.vy -= 1300 * dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.rot += p.vr * dt
  }
  fx.parts = fx.parts.filter((p) => p.life > 0)
  for (const t of fx.texts) { t.life -= dt; t.y += 50 * dt }
  fx.texts = fx.texts.filter((t) => t.life > 0)
}

export function render(ctx, cw, ch, run, fx, dt) {
  // 竖屏时保证横向能看到足够远
  const scale = Math.min(ch / VIEW_H, cw / 540)
  const W = cw / scale
  const H = ch / scale
  const k = run.knife
  const target = k.x - W * 0.3
  if (fx.camX === null || Math.abs(target - fx.camX) > 900) fx.camX = target
  else fx.camX += (target - fx.camX) * Math.min(1, dt * 10)
  const groundBase = H * (H > W ? 0.66 : 0.74)
  const lift = Math.max(0, k.y - (groundBase - 170))
  fx.camLift += (lift - fx.camLift) * Math.min(1, dt * 8)

  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.lineJoin = 'round'
  drawBackground(ctx, W, H, fx.camX, fx.time)
  ctx.save()
  if (fx.shake > 0) ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake)

  const gy = groundBase + fx.camLift
  const lane = gy - 14
  const sx = (x) => x - fx.camX
  const visible = (a, b) => sx(b) > -120 && sx(a) < W + 120

  for (const seg of run.segments) {
    if (!visible(seg.startX, seg.endX)) continue
    drawRoad(ctx, sx(seg.startX), sx(seg.endX), gy)
    drawFlag(ctx, sx(seg.startX + START_OFFSET - 50), lane - 10, fx.time, seg.index <= run.seg)
    for (const s of seg.spikes) if (visible(s.x, s.x + s.w)) drawSpikes(ctx, sx(s.x), lane, s.w)
    for (const col of seg.columns) {
      if (!visible(col.x - 40, col.x + 40) || columnTop(col) <= 0) continue
      const left = sx(col.x) - col.w / 2
      ctx.fillStyle = 'rgba(120,70,50,.18)'
      ctx.beginPath(); ctx.ellipse(left + col.w / 2 + 8, lane + 2, col.w / 2 + 8, 6, 0, 0, 7); ctx.fill()
      for (const p of col.pieces) if (!p.cut) drawFood(ctx, p, left, lane - p.y - p.h, col.w)
    }
  }

  if (run.respawn <= 0) {
    if (run.segments.some((s) => k.x > s.startX && k.x < s.endX)) {
      ctx.fillStyle = 'rgba(90,60,50,.25)'
      ctx.beginPath(); ctx.ellipse(sx(k.x) + 8, lane + 2, Math.max(14, 36 - k.y / 15), 5, 0, 0, 7); ctx.fill()
    }
    drawKnife(ctx, sx(k.x) - 10, lane - k.y, k)
  }

  for (const p of fx.parts) {
    const px = sx(p.x), py = lane - p.y
    if (p.flash) {
      ctx.globalAlpha = p.life / p.max
      ctx.fillStyle = '#fff'
      ctx.fillRect(px - p.s * 0.7, py - 2, p.s * 1.4, 4)
      continue
    }
    ctx.globalAlpha = Math.min(1, p.life / 0.3)
    ctx.save(); ctx.translate(px, py); ctx.rotate(p.rot)
    poly(ctx, [[-p.s / 2, -p.s / 2], [p.s / 2, -p.s / 3], [p.s / 3, p.s / 2], [-p.s / 2, p.s / 3]], p.c, p.edge, 1.5)
    ctx.restore()
  }
  ctx.globalAlpha = 1
  ctx.font = '900 24px "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  for (const t of fx.texts) {
    ctx.globalAlpha = Math.min(1, t.life / 0.3)
    ctx.lineWidth = 5; ctx.strokeStyle = INK
    ctx.strokeText(`+${t.points}`, sx(t.x), lane - t.y)
    ctx.fillStyle = '#ffe066'
    ctx.fillText(`+${t.points}`, sx(t.x), lane - t.y)
  }
  ctx.globalAlpha = 1
  ctx.restore()
}
