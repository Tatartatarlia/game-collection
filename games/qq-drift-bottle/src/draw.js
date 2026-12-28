const GLASS = [
  [186, 214, 206],
  [142, 196, 214],
  [196, 206, 170],
  [214, 196, 168],
  [168, 186, 214],
]

const PALETTES = {
  night: {
    top: [7, 12, 32],
    mid: [16, 32, 68],
    horizon: [32, 48, 86],
    sea: [10, 36, 64],
    seaDeep: [4, 16, 36],
    foam: [186, 206, 224],
  },
  dawn: {
    top: [86, 92, 150],
    mid: [232, 146, 122],
    horizon: [255, 196, 150],
    sea: [36, 96, 128],
    seaDeep: [14, 58, 96],
    foam: [255, 230, 210],
  },
  day: {
    top: [78, 158, 214],
    mid: [126, 196, 224],
    horizon: [198, 228, 232],
    sea: [18, 114, 160],
    seaDeep: [8, 72, 116],
    foam: [232, 248, 250],
  },
  dusk: {
    top: [58, 36, 92],
    mid: [196, 78, 86],
    horizon: [244, 140, 90],
    sea: [28, 58, 104],
    seaDeep: [12, 28, 62],
    foam: [255, 210, 190],
  },
}

const STOPS = [
  { h: 0, name: 'night' },
  { h: 4.8, name: 'night' },
  { h: 6.3, name: 'dawn' },
  { h: 8.8, name: 'day' },
  { h: 16.2, name: 'day' },
  { h: 17.8, name: 'dusk' },
  { h: 19.6, name: 'night' },
  { h: 24, name: 'night' },
]

function mix(a, b, t) {
  return a.map((value, index) => value + (b[index] - value) * t)
}

function css(color, alpha = 1) {
  const body = color.map((value) => Math.round(value)).join(',')
  return alpha === 1 ? `rgb(${body})` : `rgba(${body},${alpha})`
}

function hash(text) {
  let value = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

export function glassFor(id) {
  return GLASS[hash(String(id)) % GLASS.length]
}

function paletteAt(hour) {
  let index = 0
  while (index < STOPS.length - 2 && hour > STOPS[index + 1].h) index += 1
  const from = STOPS[index]
  const to = STOPS[index + 1]
  const t = to.h === from.h ? 0 : Math.min(1, Math.max(0, (hour - from.h) / (to.h - from.h)))
  const a = PALETTES[from.name]
  const b = PALETTES[to.name]
  return {
    top: mix(a.top, b.top, t),
    mid: mix(a.mid, b.mid, t),
    horizon: mix(a.horizon, b.horizon, t),
    sea: mix(a.sea, b.sea, t),
    seaDeep: mix(a.seaDeep, b.seaDeep, t),
    foam: mix(a.foam, b.foam, t),
  }
}

function nightAmount(hour) {
  if (hour >= 20.5 || hour < 4.5) return 1
  if (hour < 6.6) return 1 - (hour - 4.5) / 2.1
  if (hour >= 18) return (hour - 18) / 2.5
  return 0
}

function roundPath(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export function drawBottle(ctx, x, y, opt = {}) {
  const scale = opt.scale ?? 1
  const rot = opt.rot ?? 0
  const alpha = opt.alpha ?? 1
  const glass = opt.glass || GLASS[0]
  const [r, g, b] = glass
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(scale, scale)
  ctx.globalAlpha *= alpha
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  ctx.fillStyle = 'rgba(0,0,0,0.16)'
  ctx.beginPath()
  ctx.ellipse(0, 48, 18, 4.5, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.save()
  ctx.translate(1, 2)
  ctx.rotate(-0.12)
  ctx.fillStyle = '#f6e6c8'
  ctx.fillRect(-9, -14, 18, 26)
  ctx.strokeStyle = 'rgba(120,80,40,0.28)'
  ctx.lineWidth = 0.8
  ctx.strokeRect(-9, -14, 18, 26)
  ctx.beginPath()
  for (let line = 0; line < 3; line += 1) {
    ctx.moveTo(-6, -6 + line * 6)
    ctx.lineTo(6, -6 + line * 6)
  }
  ctx.stroke()
  ctx.restore()

  const body = new Path2D()
  body.moveTo(-8, -32)
  body.bezierCurveTo(-14, -16, -27, -6, -24, 12)
  body.bezierCurveTo(-21, 32, -12, 42, 0, 42)
  body.bezierCurveTo(12, 42, 21, 32, 24, 12)
  body.bezierCurveTo(27, -6, 14, -16, 8, -32)
  body.closePath()

  const grad = ctx.createLinearGradient(-26, -20, 24, 36)
  grad.addColorStop(0, `rgba(${r},${g},${b},0.42)`)
  grad.addColorStop(0.45, `rgba(${r},${g},${b},0.62)`)
  grad.addColorStop(1, `rgba(${Math.max(r - 50, 0)},${Math.max(g - 40, 0)},${Math.max(b - 30, 0)},0.78)`)
  ctx.fillStyle = grad
  ctx.fill(body)
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'
  ctx.lineWidth = 1.4
  ctx.stroke(body)

  ctx.beginPath()
  ctx.moveTo(-7, -30)
  ctx.lineTo(-5.5, -50)
  ctx.lineTo(5.5, -50)
  ctx.lineTo(7, -30)
  ctx.closePath()
  ctx.fillStyle = `rgba(${r},${g},${b},0.5)`
  ctx.fill()
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(0, -50, 8, 3.1, 0, 0, Math.PI * 2)
  ctx.fillStyle = `rgba(${r},${g},${b},0.55)`
  ctx.fill()
  ctx.stroke()

  roundPath(ctx, -5, -66, 10, 16, 2)
  ctx.fillStyle = '#b67945'
  ctx.fill()
  ctx.fillStyle = '#d7a36e'
  ctx.fillRect(-5, -64, 3, 13)

  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(-15, -8)
  ctx.quadraticCurveTo(-18, 16, -8, 32)
  ctx.stroke()

  if (opt.seal) {
    ctx.fillStyle = '#b4332a'
    ctx.beginPath()
    ctx.arc(13, -18, 5.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,220,200,0.75)'
    ctx.beginPath()
    ctx.arc(12, -19.2, 1.4, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

export function drawIcon(ctx, type, color) {
  ctx.clearRect(0, 0, 24, 24)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = 1.6
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (type === 'mail') {
    ctx.strokeRect(3.5, 6, 17, 12)
    ctx.beginPath()
    ctx.moveTo(3.5, 6)
    ctx.lineTo(12, 13)
    ctx.lineTo(20.5, 6)
    ctx.stroke()
    return
  }
  if (type === 'scoop') {
    ctx.beginPath()
    ctx.moveTo(5, 20)
    ctx.lineTo(12, 11)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(16, 8, 4.2, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(13.2, 5.2)
    ctx.lineTo(18.8, 10.8)
    ctx.moveTo(13.2, 10.8)
    ctx.lineTo(18.8, 5.2)
    ctx.stroke()
    return
  }
  ctx.beginPath()
  ctx.moveTo(9, 5.5)
  ctx.lineTo(9, 9)
  ctx.bezierCurveTo(5, 11, 5.2, 19.5, 12, 19.5)
  ctx.bezierCurveTo(18.8, 19.5, 19, 11, 15, 9)
  ctx.lineTo(15, 5.5)
  ctx.closePath()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(9.4, 5.5)
  ctx.quadraticCurveTo(12, 3.4, 14.6, 5.5)
  ctx.stroke()
}

function drawIsland(ctx, x, y, scale, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x - 70 * scale, y)
  ctx.quadraticCurveTo(x - 24 * scale, y - 34 * scale, x + 6 * scale, y - 16 * scale)
  ctx.quadraticCurveTo(x + 48 * scale, y - 52 * scale, x + 92 * scale, y)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(214, 184, 132, 0.85)'
  ctx.beginPath()
  ctx.ellipse(x + 8 * scale, y + 1, 70 * scale, 7 * scale, 0, 0, Math.PI)
  ctx.fill()
}

function drawLighthouse(ctx, x, base, night) {
  ctx.fillStyle = '#e6dfd2'
  ctx.beginPath()
  ctx.moveTo(x - 11, base)
  ctx.lineTo(x + 11, base)
  ctx.lineTo(x + 6, base - 52)
  ctx.lineTo(x - 6, base - 52)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#b4332a'
  ctx.fillRect(x - 9, base - 18, 18, 5)
  ctx.fillRect(x - 7, base - 34, 14, 5)
  ctx.fillStyle = '#243044'
  ctx.fillRect(x - 8, base - 64, 16, 14)
  ctx.fillStyle = night > 0.35 ? '#ffe1a3' : '#f4e7c4'
  ctx.fillRect(x - 5, base - 60, 10, 7)
  ctx.fillStyle = '#8e2d28'
  ctx.beginPath()
  ctx.moveTo(x - 10, base - 64)
  ctx.lineTo(x, base - 76)
  ctx.lineTo(x + 10, base - 64)
  ctx.closePath()
  ctx.fill()
}

function drawSailboat(ctx, x, y) {
  ctx.fillStyle = '#243044'
  ctx.beginPath()
  ctx.moveTo(x - 16, y)
  ctx.lineTo(x + 18, y)
  ctx.lineTo(x + 11, y + 6)
  ctx.lineTo(x - 9, y + 6)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = 'rgba(36,48,68,0.7)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(x + 1, y)
  ctx.lineTo(x + 1, y - 24)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,248,236,0.92)'
  ctx.beginPath()
  ctx.moveTo(x + 1, y - 22)
  ctx.lineTo(x + 1, y - 2)
  ctx.lineTo(x + 14, y - 3)
  ctx.closePath()
  ctx.fill()
}

function drawGull(ctx, x, y, scale, flap) {
  const wing = Math.sin(flap) * 5 * scale
  ctx.strokeStyle = 'rgba(255,255,255,0.88)'
  ctx.lineWidth = 1.6
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x - 14 * scale, y + wing)
  ctx.quadraticCurveTo(x - 6 * scale, y - 4 * scale, x, y)
  ctx.quadraticCurveTo(x + 6 * scale, y - 4 * scale, x + 14 * scale, y + wing)
  ctx.stroke()
}

function drawCloud(ctx, x, y, scale, alpha) {
  ctx.fillStyle = `rgba(255,255,255,${alpha})`
  ctx.beginPath()
  ctx.ellipse(x, y, 28 * scale, 14 * scale, 0, 0, Math.PI * 2)
  ctx.ellipse(x + 24 * scale, y + 4, 22 * scale, 12 * scale, 0, 0, Math.PI * 2)
  ctx.ellipse(x - 22 * scale, y + 6, 18 * scale, 11 * scale, 0, 0, Math.PI * 2)
  ctx.fill()
}

function drawShell(ctx, x, y) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = '#f3d7b0'
  ctx.beginPath()
  ctx.moveTo(0, 10)
  ctx.bezierCurveTo(-16, 8, -14, -12, 0, -12)
  ctx.bezierCurveTo(14, -12, 16, 8, 0, 10)
  ctx.fill()
  ctx.strokeStyle = 'rgba(120,80,40,0.4)'
  ctx.lineWidth = 1
  for (let rib = -2; rib <= 2; rib += 1) {
    ctx.beginPath()
    ctx.moveTo(0, 8)
    ctx.quadraticCurveTo(rib * 3, 0, rib * 4.5, -10)
    ctx.stroke()
  }
  ctx.restore()
}

function drawStarfish(ctx, x, y) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = '#d06a42'
  ctx.beginPath()
  for (let point = 0; point < 10; point += 1) {
    const angle = -Math.PI / 2 + (point * Math.PI) / 5
    const radius = point % 2 === 0 ? 12 : 5
    const px = Math.cos(angle) * radius
    const py = Math.sin(angle) * radius
    if (point === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function traceWave(ctx, w, y, amp, len, speed, time, phase) {
  ctx.beginPath()
  let first = y
  for (let x = 0; x <= w; x += 6) {
    const dy =
      Math.sin(x / len + time * speed + phase) * amp +
      Math.sin(x / (len * 0.41) - time * speed * 0.65 + phase * 1.7) * amp * 0.38
    if (x === 0) {
      first = y + dy
      ctx.moveTo(0, first)
    } else {
      ctx.lineTo(x, y + dy)
    }
  }
  return first
}

function ensureSlots(scene, bottles) {
  const alive = new Set(bottles.map((bottle) => bottle.id))
  for (const id of scene.slots.keys()) {
    if (!alive.has(id)) scene.slots.delete(id)
  }
  for (const bottle of bottles) {
    if (scene.slots.has(bottle.id)) continue
    const taken = [...scene.slots.values()]
    const hs = hash(bottle.id)
    let best = 0.2 + (hs % 60) / 100
    if (taken.length) {
      let bestDist = -1
      const samples = Math.max(16, bottles.length * 5)
      for (let sample = 0; sample < samples; sample += 1) {
        const xNorm = 0.08 + (sample / (samples - 1)) * 0.84
        const dist = Math.min(...taken.map((slot) => Math.abs(slot - xNorm)))
        if (dist > bestDist) {
          bestDist = dist
          best = xNorm
        }
      }
    }
    scene.slots.set(bottle.id, best)
  }
}

function layoutBottles(scene, bottles, w, h, time, horizon) {
  ensureSlots(scene, bottles)
  const top = horizon + 28
  const bottom = Math.max(top + 36, h - 176)
  return bottles.map((bottle) => {
    const hs = hash(bottle.id)
    const yNorm = (hs % 1000) / 999
    const phase = (hs % 628) / 100
    const yBase = top + yNorm * (bottom - top)
    const x = Math.min(w - 42, Math.max(42, scene.slots.get(bottle.id) * w + Math.sin(time * 0.65 + phase) * 7))
    const y = yBase + Math.sin(time * 1.25 + phase) * 5
    return {
      id: bottle.id,
      authorName: bottle.authorName,
      authorType: bottle.authorType,
      x,
      y,
      rot: Math.sin(time * 0.85 + phase) * 0.12,
      scale: 0.68 + yNorm * 0.34,
      glass: glassFor(bottle.id),
      seal: bottle.authorType === 'user',
    }
  })
}

function burst(scene, x, y) {
  for (let index = 0; index < 14; index += 1) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2
    const speed = 30 + Math.random() * 90
    scene.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.65 + Math.random() * 0.35,
      age: 0,
      r: 1.2 + Math.random() * 1.6,
    })
  }
  scene.ripples.push({ x, y: y + 8, r: 4, a: 0.5 })
  if (scene.particles.length > 90) scene.particles.splice(0, scene.particles.length - 90)
}

function drawTag(ctx, item, w, h) {
  ctx.save()
  ctx.font = '13px "KaiTi","SimSun",serif'
  const text = item.authorName || '佚名'
  const width = ctx.measureText(text).width + 16
  let x = item.x - width / 2
  x = Math.max(8, Math.min(w - width - 8, x))
  let y = item.y + 50 * item.scale
  if (y > h - 136) y = item.y - 78 * item.scale
  roundPath(ctx, x, y, width, 22, 11)
  ctx.fillStyle = 'rgba(255,248,236,0.94)'
  ctx.fill()
  ctx.fillStyle = '#243044'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + width / 2, y + 12)
  ctx.restore()
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function quad(p0, p1, p2, t) {
  const u = 1 - t
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  }
}

function finishLift(scene) {
  const resolve = scene.liftResolve
  scene.lift = null
  scene.liftResolve = null
  resolve?.()
}

export function createScene() {
  return {
    w: 1,
    h: 1,
    dpr: 1,
    slots: new Map(),
    layout: [],
    particles: [],
    ripples: [],
    incomingId: null,
    incomingT: 0,
    lift: null,
    liftResolve: null,
    holdHiddenId: null,
    hoverId: null,
    horizon: 0,
    reduced: false,
    stars: Array.from({ length: 72 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.4,
      s: Math.random() < 0.86 ? 1.2 : 2.1,
      p: Math.random() * Math.PI * 2,
    })),
    gulls: [
      { x0: 0.12, y: 0.1, speed: 16, scale: 0.75, phase: 0.4 },
      { x0: 0.48, y: 0.16, speed: 24, scale: 1, phase: 1.6 },
      { x0: 0.74, y: 0.08, speed: 13, scale: 0.68, phase: 2.4 },
    ],
    clouds: [
      { x0: 0.08, y: 0.1, s: 1.05, speed: 6 },
      { x0: 0.42, y: 0.16, s: 0.78, speed: 4 },
      { x0: 0.7, y: 0.07, s: 1.25, speed: 5 },
    ],
  }
}

export function renderFrame(ctx, scene, bottles, time, dt) {
  const { w, h, dpr } = scene
  if (w < 2 || h < 2) return
  if (scene.holdHiddenId && !bottles.some((bottle) => bottle.id === scene.holdHiddenId)) {
    scene.holdHiddenId = null
  }

  const date = new Date()
  const hour = date.getHours() + date.getMinutes() / 60
  const palette = paletteAt(hour)
  const night = nightAmount(hour)
  const horizon = h * 0.36
  scene.horizon = horizon
  const dockTop = h - 112

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  ctx.globalAlpha = 1
  ctx.shadowBlur = 0

  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 20)
  sky.addColorStop(0, css(palette.top))
  sky.addColorStop(0.62, css(palette.mid))
  sky.addColorStop(1, css(palette.horizon))
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)

  ctx.save()
  for (const star of scene.stars) {
    const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2.2 + star.p))
    ctx.globalAlpha = night * twinkle
    ctx.fillStyle = '#fffaf0'
    ctx.fillRect(star.x * w, star.y * h, star.s, star.s)
  }
  ctx.restore()

  if (night > 0.2) {
    const moonX = w * (hour < 12 ? 0.8 : 0.2)
    const glow = ctx.createRadialGradient(moonX, h * 0.13, 4, moonX, h * 0.13, 42)
    glow.addColorStop(0, `rgba(255,244,214,${0.85 * night})`)
    glow.addColorStop(1, 'rgba(255,244,214,0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(moonX, h * 0.13, 42, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = Math.min(1, night + 0.15)
    ctx.fillStyle = '#f7edd4'
    ctx.beginPath()
    ctx.arc(moonX, h * 0.13, 12, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  }

  let sunAlpha = 0
  if (hour > 5.5 && hour < 19.3) {
    sunAlpha = 1
    if (hour < 6.4) sunAlpha = (hour - 5.5) / 0.9
    if (hour > 18.4) sunAlpha = Math.max(0, (19.3 - hour) / 0.9)
  }
  const sunU = Math.min(1, Math.max(0, (hour - 5.8) / 13.2))
  const sunX = w * (0.12 + sunU * 0.76)
  const sunY = h * (0.33 - Math.sin(Math.PI * sunU) * 0.22)
  if (sunAlpha > 0.02) {
    ctx.save()
    ctx.globalAlpha = sunAlpha
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 70)
    glow.addColorStop(0, 'rgba(255,236,196,0.95)')
    glow.addColorStop(1, 'rgba(255,236,196,0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(sunX, sunY, 70, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff4d2'
    ctx.beginPath()
    ctx.arc(sunX, sunY, 18, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  const cloudAlpha = 0.78 * (1 - night * 0.85)
  if (cloudAlpha > 0.05) {
    for (const cloud of scene.clouds) {
      const x = ((cloud.x0 * w + time * cloud.speed) % (w + 220)) - 110
      drawCloud(ctx, x, h * cloud.y, cloud.s, cloudAlpha)
    }
  }

  for (const gull of scene.gulls) {
    const x = ((gull.x0 * w + time * gull.speed) % (w + 140)) - 70
    const y = h * gull.y + Math.sin(time * 0.8 + gull.phase) * 8
    drawGull(ctx, x, y, gull.scale, time * 6 + gull.phase)
  }

  ctx.save()
  ctx.globalAlpha = 0.45
  drawIsland(ctx, w * 0.16, horizon + 2, 0.55, '#1c3d45')
  ctx.restore()
  const sailX = ((time * 12) % (w + 180)) - 90
  drawSailboat(ctx, sailX, horizon - 2)
  drawIsland(ctx, w * 0.74, horizon + 6, 1, '#1a3c38')
  const lightX = w * 0.74 + 18
  const lightBase = horizon - 8
  if (night > 0.4) {
    ctx.save()
    ctx.translate(lightX, lightBase - 58)
    ctx.rotate(Math.sin(time * 0.35) * 0.9)
    const beam = ctx.createLinearGradient(0, 0, 210, 0)
    beam.addColorStop(0, `rgba(255,226,170,${0.22 * night})`)
    beam.addColorStop(1, 'rgba(255,226,170,0)')
    ctx.fillStyle = beam
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(220, -26)
    ctx.lineTo(220, 26)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  drawLighthouse(ctx, lightX, lightBase, night)

  ctx.strokeStyle = css(palette.foam, 0.45)
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, horizon)
  ctx.lineTo(w, horizon)
  ctx.stroke()

  ctx.fillStyle = css(palette.seaDeep)
  ctx.fillRect(0, horizon, w, h - horizon)

  if (sunAlpha > 0.05) {
    ctx.save()
    ctx.globalAlpha = 0.45 * sunAlpha
    ctx.strokeStyle = 'rgba(255,248,230,0.85)'
    ctx.lineWidth = 1.6
    ctx.lineCap = 'round'
    for (let band = 0; band < 5; band += 1) {
      const y = horizon + 22 + band * 18
      const wobble = Math.sin(time * 1.6 + band) * 10
      const half = 8 + band * 4
      ctx.beginPath()
      ctx.moveTo(sunX + wobble - half, y)
      ctx.lineTo(sunX + wobble + half, y)
      ctx.stroke()
    }
    ctx.restore()
  }

  const mid = mix(palette.sea, [220, 238, 236], 0.2)
  traceWave(ctx, w, horizon + 16, 7, 90, 0.55, time, 0.2)
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fillStyle = css(palette.sea)
  ctx.fill()

  traceWave(ctx, w, horizon + (h - horizon) * 0.22, 10, 70, 0.7, time, 1.4)
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fillStyle = css(mid)
  ctx.fill()

  const layoutAll = layoutBottles(scene, bottles, w, h, time, horizon)
  let flying = null
  if (scene.incomingId) {
    const item = layoutAll.find((bottle) => bottle.id === scene.incomingId)
    if (item) {
      const duration = scene.reduced ? 0.25 : 1.12
      const t = Math.min(1, scene.incomingT / duration)
      const from = { x: w / 2, y: h - 58 }
      const to = { x: item.x, y: item.y }
      const control = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 150 }
      const point = quad(from, control, to, easeInOut(t))
      flying = { ...item, x: point.x, y: point.y, rot: -0.9 + easeInOut(t) * 1.05, alpha: 1 }
      if (scene.incomingT >= duration) {
        burst(scene, to.x, to.y + 12)
        scene.incomingId = null
        scene.incomingT = 0
        flying = null
      } else {
        scene.incomingT += dt
      }
    }
  }

  let lifting = null
  if (scene.lift) {
    const item = layoutAll.find((bottle) => bottle.id === scene.lift.id)
    if (!item) {
      scene.lift.miss += dt
      if (scene.lift.miss > 0.6) finishLift(scene)
    } else {
      const t = Math.min(1, scene.lift.t / scene.lift.dur)
      const eased = easeInOut(t)
      lifting = {
        ...item,
        x: lerp(item.x, w / 2, eased),
        y: lerp(item.y, h * 0.46, eased),
        scale: item.scale * (1 + eased * 0.65),
        rot: lerp(item.rot, -0.18, eased),
        alpha: t > 0.82 ? 1 - (t - 0.82) / 0.18 : 1,
        fromX: item.x,
        fromY: item.y,
      }
      if (!scene.lift.splashed) {
        burst(scene, item.x, item.y + 8)
        scene.lift.splashed = true
      }
      if (scene.lift.t >= scene.lift.dur) {
        scene.holdHiddenId = scene.lift.id
        lifting = null
        finishLift(scene)
      } else {
        scene.lift.t += dt
      }
    }
  }

  const hidden = new Set([scene.incomingId, scene.lift?.id, scene.holdHiddenId].filter(Boolean))
  const visible = layoutAll
    .filter((item) => !hidden.has(item.id))
    .slice()
    .sort((a, b) => a.y - b.y)
  scene.layout = visible

  const frontY = Math.min(dockTop - 6, horizon + (h - horizon) * 0.56)
  traceWave(ctx, w, frontY, 12, 58, 0.9, time, 2.2)
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fillStyle = css(mix(palette.seaDeep, [4, 28, 48], 0.25), 0.92)
  ctx.fill()
  traceWave(ctx, w, frontY, 12, 58, 0.9, time, 2.2)
  ctx.strokeStyle = css(palette.foam, 0.55)
  ctx.lineWidth = 2
  ctx.stroke()

  for (const item of visible) drawBottle(ctx, item.x, item.y, item)
  if (flying) drawBottle(ctx, flying.x, flying.y, flying)
  if (lifting) {
    ctx.strokeStyle = 'rgba(255,248,236,0.75)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(w / 2, dockTop + 8)
    ctx.lineTo(lifting.x, lifting.y - 20)
    ctx.stroke()
    drawBottle(ctx, lifting.x, lifting.y, lifting)
  }

  for (const drop of scene.particles) {
    drop.age += dt
    drop.x += drop.vx * dt
    drop.y += drop.vy * dt
    drop.vy += 160 * dt
  }
  scene.particles = scene.particles.filter((drop) => drop.age < drop.life)
  for (const ripple of scene.ripples) {
    ripple.r += dt * 42
    ripple.a -= dt * 0.5
  }
  scene.ripples = scene.ripples.filter((ripple) => ripple.a > 0)

  ctx.save()
  for (const ripple of scene.ripples) {
    ctx.globalAlpha = Math.max(0, ripple.a)
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.ellipse(ripple.x, ripple.y, ripple.r, ripple.r * 0.36, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  for (const drop of scene.particles) {
    ctx.globalAlpha = Math.max(0, 1 - drop.age / drop.life)
    ctx.beginPath()
    ctx.arc(drop.x, drop.y, drop.r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  const vignette = ctx.createRadialGradient(w / 2, h * 0.42, h * 0.2, w / 2, h * 0.42, h * 0.78)
  vignette.addColorStop(0, 'rgba(0,0,0,0)')
  vignette.addColorStop(1, 'rgba(0,0,0,0.28)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, w, dockTop)

  for (let y = dockTop, plank = 0; y < h; y += 16, plank += 1) {
    ctx.fillStyle = plank % 2 ? '#7a4e2c' : '#8d5d38'
    ctx.fillRect(0, y, w, 16)
    ctx.strokeStyle = 'rgba(48,22,8,0.28)'
    ctx.strokeRect(0, y + 0.5, w, 16)
  }
  ctx.strokeStyle = 'rgba(255,220,180,0.16)'
  ctx.beginPath()
  ctx.moveTo(0, dockTop + 1)
  ctx.lineTo(w, dockTop + 1)
  ctx.stroke()
  ctx.fillStyle = '#5c3a22'
  ctx.fillRect(26, dockTop - 26, 12, 46)
  ctx.fillRect(w - 38, dockTop - 26, 12, 46)

  if (w > 900) {
    drawShell(ctx, 78, h - 42)
    drawStarfish(ctx, w - 78, h - 40)
    drawBottle(ctx, 148, h - 74, {
      scale: 0.62,
      rot: 1.15,
      glass: [186, 214, 206],
      seal: false,
      alpha: 1,
    })
  }

  if (scene.hoverId) {
    const hovered = visible.find((item) => item.id === scene.hoverId)
    if (hovered) drawTag(ctx, hovered, w, h)
  }
}

export function hitTest(layout, x, y) {
  for (let index = layout.length - 1; index >= 0; index -= 1) {
    const item = layout[index]
    const dx = x - item.x
    const dy = y - item.y
    const reach = 46 * item.scale
    if (dx * dx + dy * dy < reach * reach) return item
  }
  return null
}

export function createPaperTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 220
  canvas.height = 220
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#f3ebdd'
  ctx.fillRect(0, 0, 220, 220)
  for (let speck = 0; speck < 900; speck += 1) {
    ctx.fillStyle = `rgba(120,90,50,${Math.random() * 0.045})`
    ctx.fillRect(Math.random() * 220, Math.random() * 220, Math.random() * 2, 1)
  }
  ctx.strokeStyle = 'rgba(90,70,40,0.035)'
  for (let y = 22; y < 220; y += 22) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(220, y)
    ctx.stroke()
  }
  return canvas.toDataURL('image/png')
}

export function createWaxSeal() {
  const canvas = document.createElement('canvas')
  canvas.width = 200
  canvas.height = 200
  const ctx = canvas.getContext('2d')
  ctx.translate(100, 100)
  ctx.beginPath()
  for (let step = 0; step <= 90; step += 1) {
    const angle = (step / 90) * Math.PI * 2
    const radius = 76 + Math.sin(angle * 7) * 3.2 + Math.sin(angle * 13) * 1.8
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (step === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  const wax = ctx.createRadialGradient(-18, -22, 8, 0, 0, 78)
  wax.addColorStop(0, '#e15c4e')
  wax.addColorStop(0.55, '#a4332c')
  wax.addColorStop(1, '#6d1c1c')
  ctx.fillStyle = wax
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,220,190,0.35)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(0, 0, 46, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(92,24,18,0.55)'
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-8, -4)
  ctx.lineTo(-8, 8)
  ctx.quadraticCurveTo(-16, 12, -14, 24)
  ctx.quadraticCurveTo(0, 32, 14, 24)
  ctx.quadraticCurveTo(16, 12, 8, 8)
  ctx.lineTo(8, -4)
  ctx.closePath()
  ctx.stroke()
  return canvas.toDataURL('image/png')
}

export function createGrain() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(128, 128)
  for (let index = 0; index < image.data.length; index += 4) {
    const tone = 210 + Math.random() * 45
    image.data[index] = tone
    image.data[index + 1] = tone
    image.data[index + 2] = tone
    image.data[index + 3] = Math.random() * 46
  }
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL('image/png')
}
