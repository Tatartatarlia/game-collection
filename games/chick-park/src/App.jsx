import { useEffect, useRef, useState } from 'react'
import {
  CHICKS,
  MAGNET_TIERS,
  SAVE_KEY,
  TALENTS,
  UPGRADES,
  addFeathers,
  buyMagnetTier,
  buyTalent,
  buyUpgrade,
  createState,
  deserialize,
  featherGain,
  fieldChickCount,
  magnetStats,
  nextMagnet,
  offlineGain,
  serialize,
  slideMultiplier,
  talentCost,
  talentLevel,
  trainSpeed,
  unlockReadyChicks,
  upgradeCap,
  upgradeCost,
} from './game.js'

const WIDTH = 920
const HEIGHT = 520
const SLIDE = [
  { x: 70, y: 78 },
  { x: 820, y: 78 },
  { x: 860, y: 120 },
  { x: 860, y: 400 },
  { x: 800, y: 448 },
  { x: 620, y: 448 },
]

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    return raw ? deserialize(raw) : null
  } catch {
    return null
  }
}

function slidePoint(t) {
  const lengths = []
  let total = 0
  for (let i = 1; i < SLIDE.length; i += 1) {
    const len = Math.hypot(SLIDE[i].x - SLIDE[i - 1].x, SLIDE[i].y - SLIDE[i - 1].y)
    lengths.push(len)
    total += len
  }
  let dist = Math.max(0, Math.min(1, t)) * total
  for (let i = 0; i < lengths.length; i += 1) {
    if (dist <= lengths[i]) {
      const p = lengths[i] ? dist / lengths[i] : 0
      return {
        x: SLIDE[i].x + (SLIDE[i + 1].x - SLIDE[i].x) * p,
        y: SLIDE[i].y + (SLIDE[i + 1].y - SLIDE[i].y) * p,
      }
    }
    dist -= lengths[i]
  }
  return SLIDE[SLIDE.length - 1]
}

function spawnChick(id, type, rng = Math.random) {
  return {
    id,
    type,
    x: 90 + rng() * 700,
    y: 150 + rng() * 280,
    vx: (rng() - 0.5) * 28,
    vy: (rng() - 0.5) * 22,
    mode: 'wander',
    slideT: 0,
    dropIn: 0.45,
  }
}

function pickType(unlocked, rng = Math.random) {
  return unlocked[Math.floor(rng() * unlocked.length)] || 'normal'
}

function makeFlock(state) {
  return Array.from({ length: fieldChickCount(state) }, (_, index) => (
    spawnChick(`chick-${index}`, pickType(state.unlockedChicks))
  ))
}

export default function App() {
  const loaded = loadState()
  const offline = loaded ? offlineGain(loaded) : { state: createState(), gained: 0 }
  const unlocked = unlockReadyChicks(offline.state)
  const [state, setState] = useState(unlocked.state)
  const [panel, setPanel] = useState('upgrade')
  const [toast, setToast] = useState(
    offline.gained ? `离开期间收集了 ${offline.gained} 根羽毛。` : unlocked.state.message,
  )
  const [unlockPopup, setUnlockPopup] = useState(unlocked.newly[0] || null)
  const [confirmReset, setConfirmReset] = useState(false)
  const canvasRef = useRef(null)
  const stateRef = useRef(state)
  const chicksRef = useRef(makeFlock(unlocked.state))
  const magnetRef = useRef({ x: 280, y: 220, active: false })
  const feathersRef = useRef([])
  const trainRef = useRef({ t: 0, carrying: null })
  const seenUnlocks = useRef(new Set(unlocked.state.unlockedChicks))

  stateRef.current = state

  useEffect(() => {
    localStorage.setItem(SAVE_KEY, serialize(state))
  }, [state])

  useEffect(() => {
    const save = () => localStorage.setItem(SAVE_KEY, serialize(stateRef.current))
    const onHide = () => {
      if (document.visibilityState === 'hidden') save()
    }
    window.addEventListener('beforeunload', save)
    document.addEventListener('visibilitychange', onHide)
    const timer = window.setInterval(save, 1500)
    return () => {
      save()
      window.removeEventListener('beforeunload', save)
      document.removeEventListener('visibilitychange', onHide)
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(''), 2200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    let frame = 0
    let last = performance.now()

    const loop = (now) => {
      const dt = Math.min(0.033, (now - last) / 1000)
      last = now
      stepWorld(dt)
      drawWorld(ctx)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [])

  function note(message) {
    setToast(message)
  }

  function resetPark() {
    const fresh = createState()
    stateRef.current = fresh
    setState(fresh)
    setPanel('upgrade')
    setUnlockPopup(null)
    setConfirmReset(false)
    chicksRef.current = makeFlock(fresh)
    magnetRef.current = { x: 280, y: 220, active: false }
    feathersRef.current = []
    trainRef.current = { t: 0, carrying: null }
    seenUnlocks.current = new Set(['normal'])
    localStorage.setItem(SAVE_KEY, serialize(fresh))
    note('乐园已经回到初始状态。')
  }

  function applyState(next, message) {
    const unlockedNow = unlockReadyChicks(next)
    setState(unlockedNow.state)
    if (message) note(message)
    const fresh = unlockedNow.newly.find((chick) => !seenUnlocks.current.has(chick.id))
    if (fresh) {
      seenUnlocks.current.add(fresh.id)
      setUnlockPopup(fresh)
      chicksRef.current = makeFlock(unlockedNow.state)
    } else if (fieldChickCount(unlockedNow.state) !== chicksRef.current.length) {
      chicksRef.current = makeFlock(unlockedNow.state)
    }
  }

  function canvasPoint(event) {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
    }
  }

  function onPointer(event) {
    const point = canvasPoint(event)
    magnetRef.current = { x: point.x, y: point.y, active: true }
  }

  function stepWorld(dt) {
    const current = stateRef.current
    const stats = magnetStats(current)
    const rangePx = 70 + stats.range * 160
    const pull = 70 + stats.suction * 38
    const magnet = magnetRef.current
    const chicks = chicksRef.current
    let gained = 0

    for (const chick of chicks) {
      const info = CHICKS[chick.type] || CHICKS.normal
      if (chick.mode === 'wander') {
        chick.x += chick.vx * dt
        chick.y += chick.vy * dt
        if (chick.x < 50 || chick.x > 800) chick.vx *= -1
        if (chick.y < 140 || chick.y > 470) chick.vy *= -1
        chick.x = Math.max(50, Math.min(800, chick.x))
        chick.y = Math.max(140, Math.min(470, chick.y))
        if (Math.random() < 0.02) {
          chick.vx += (Math.random() - 0.5) * 18
          chick.vy += (Math.random() - 0.5) * 14
        }
        if (magnet.active) {
          const dx = magnet.x - chick.x
          const dy = magnet.y - chick.y
          const dist = Math.hypot(dx, dy)
          if (dist < rangePx) {
            chick.mode = 'pulled'
          }
        }
      } else if (chick.mode === 'pulled') {
        const dx = magnet.x - chick.x
        const dy = magnet.y - chick.y
        const dist = Math.hypot(dx, dy) || 1
        chick.x += (dx / dist) * pull * dt
        chick.y += (dy / dist) * pull * dt
        if (dist < 22) {
          chick.mode = 'slide'
          chick.slideT = 0
          chick.dropIn = 0.28
        } else if (!magnet.active || dist > rangePx * 1.35) {
          chick.mode = 'wander'
        }
      } else if (chick.mode === 'slide') {
        const slideSpeed = (0.22 + stats.suction * 0.012) * info.speed * slideMultiplier(current)
        chick.slideT += slideSpeed * dt
        const point = slidePoint(chick.slideT)
        chick.x = point.x
        chick.y = point.y
        chick.dropIn -= dt
        if (chick.dropIn <= 0) {
          const amount = featherGain(current, chick.type)
          gained += amount
          feathersRef.current.push({
            x: chick.x,
            y: chick.y,
            vy: 28 + Math.random() * 20,
            life: 0.9,
            text: `+${amount}`,
          })
          chick.dropIn = 0.55
        }
        if (chick.slideT >= 1) {
          Object.assign(chick, spawnChick(chick.id, pickType(current.unlockedChicks)), { mode: 'wander' })
        }
      }
    }

    if (talentLevel(current, 'train')) {
      const train = trainRef.current
      train.t = (train.t + dt * trainSpeed(current)) % 1
      if (!train.carrying) {
        const ready = chicks.find((chick) => chick.mode === 'wander')
        if (ready && train.t < 0.08) {
          ready.mode = 'riding'
          train.carrying = ready.id
        }
      } else {
        const rider = chicks.find((chick) => chick.id === train.carrying)
        const point = slidePoint(Math.min(0.18, train.t))
        if (rider) {
          rider.x = point.x
          rider.y = point.y - 10
          if (train.t > 0.16) {
            rider.mode = 'slide'
            rider.slideT = 0.18
            rider.dropIn = 0.2
            train.carrying = null
          }
        } else {
          train.carrying = null
        }
      }
    }

    feathersRef.current = feathersRef.current
      .map((item) => ({ ...item, y: item.y + item.vy * dt, life: item.life - dt }))
      .filter((item) => item.life > 0)

    if (gained) {
      const next = addFeathers(stateRef.current, gained)
      applyState(next)
    }
  }

  function drawWorld(ctx) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT)
    ctx.fillStyle = '#f3d7a2'
    roundRect(ctx, 18, 18, WIDTH - 36, HEIGHT - 36, 28)
    ctx.fill()

    ctx.strokeStyle = '#f4a0c0'
    ctx.lineWidth = 28
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(SLIDE[0].x, SLIDE[0].y)
    for (const point of SLIDE.slice(1)) ctx.lineTo(point.x, point.y)
    ctx.stroke()
    ctx.strokeStyle = '#ffe0ee'
    ctx.lineWidth = 10
    ctx.stroke()

    const stats = magnetStats(stateRef.current)
    const magnet = magnetRef.current
    const rangePx = 70 + stats.range * 160
    if (magnet.active) {
      ctx.strokeStyle = 'rgba(70, 190, 90, 0.9)'
      ctx.setLineDash([8, 6])
      ctx.lineWidth = 3
      ctx.strokeRect(magnet.x - rangePx * 0.55, magnet.y - rangePx * 0.55, rangePx * 1.1, rangePx * 1.1)
      ctx.setLineDash([])
    }

    for (const chick of chicksRef.current) drawChick(ctx, chick)
    if (talentLevel(stateRef.current, 'train')) drawTrain(ctx, trainRef.current)
    drawMagnet(ctx, magnet.x, magnet.y)

    for (const feather of feathersRef.current) {
      ctx.globalAlpha = Math.max(0, feather.life)
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.ellipse(feather.x + 10, feather.y, 5, 9, 0.6, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#c9842a'
      ctx.font = 'bold 14px sans-serif'
      ctx.fillText(feather.text, feather.x + 16, feather.y - 8)
      ctx.globalAlpha = 1
    }
  }

  const stats = magnetStats(state)
  const next = nextMagnet(state)
  const cap = upgradeCap(state)

  return (
    <div className="park">
      <a className="back-hub" href="../../">返回合辑</a>
      <header className="hero">
        <div>
          <p className="eyebrow">增量乐园</p>
          <h1>小黄鸡乐园</h1>
        </div>
        <div className="hero-actions">
          <div className="wallet">羽毛 {state.feathers}</div>
          <button type="button" className="reset" onClick={() => setConfirmReset(true)}>重置乐园</button>
        </div>
      </header>

      <main className="layout">
        <section className="stage">
          <canvas
            ref={canvasRef}
            width={WIDTH}
            height={HEIGHT}
            onPointerMove={onPointer}
            onPointerDown={onPointer}
            onPointerLeave={() => {
              magnetRef.current.active = false
            }}
          />
          <p className="hint">{state.message}</p>
        </section>

        <aside className="panel">
          <div className="tabs">
            <button type="button" className={panel === 'upgrade' ? 'active' : ''} onClick={() => setPanel('upgrade')}>磁铁</button>
            <button type="button" className={panel === 'chick' ? 'active' : ''} onClick={() => setPanel('chick')}>小鸡</button>
            <button type="button" className={panel === 'talent' ? 'active' : ''} onClick={() => setPanel('talent')}>天赋</button>
            <button type="button" className={panel === 'rules' ? 'active' : ''} onClick={() => setPanel('rules')}>规则</button>
          </div>

          {panel === 'upgrade' && (
            <div className="stack">
              <article className="card">
                <strong>{MAGNET_TIERS[state.magnetTier].name}</strong>
                <p>吸力 {stats.suction} · 双倍 {(stats.doubleChance * 100).toFixed(1)}% · 范围 {stats.range}</p>
                <p>本阶属性上限 {cap} 级</p>
                {next ? (
                  <>
                    <p>下一阶 · {next.name}</p>
                    <p>费用：{next.cost} 羽毛</p>
                    <button type="button" onClick={() => {
                      const result = buyMagnetTier(state)
                      applyState(result.state, result.message)
                    }}>{state.feathers < next.cost ? '羽毛不足' : '升级磁铁'}</button>
                  </>
                ) : (
                  <p>磁铁已经升到最高阶。</p>
                )}
              </article>
              {Object.values(UPGRADES).map((upgrade) => {
                const level = state.upgrades[upgrade.id]
                const maxed = level >= cap
                const cost = upgradeCost(state, upgrade.id)
                const currentValue = upgrade.id === 'double'
                  ? `${(stats.doubleChance * 100).toFixed(1)}%`
                  : stats[upgrade.id]
                const nextValue = upgrade.id === 'double'
                  ? `${((stats.doubleChance + upgrade.step) * 100).toFixed(1)}%`
                  : Math.round((stats[upgrade.id] + upgrade.step) * 10) / 10
                return (
                  <article className="card" key={upgrade.id}>
                    <strong>{upgrade.name}</strong>
                    <p>等级 {level}/{cap}</p>
                    <p>{maxed ? `${currentValue} · 本阶已满` : `${currentValue} → ${nextValue}`}</p>
                    <button type="button" disabled={maxed} onClick={() => {
                      const result = buyUpgrade(state, upgrade.id)
                      applyState(result.state, result.message)
                    }}>{maxed ? '本阶已满' : state.feathers < cost ? `羽毛不足 · ${cost}` : `升级 · ${cost}`}</button>
                  </article>
                )
              })}
            </div>
          )}

          {panel === 'chick' && (
            <div className="stack">
              {Object.values(CHICKS).map((chick) => {
                const open = state.unlockedChicks.includes(chick.id)
                return (
                  <article className={`card${open ? '' : ' locked'}`} key={chick.id}>
                    <strong>{chick.name}</strong>
                    <p>{chick.text}</p>
                    <p>{open ? '已经加入乐园' : `累计 ${chick.unlock} 羽毛后解锁`}</p>
                  </article>
                )
              })}
            </div>
          )}

          {panel === 'talent' && (
            <div className="stack">
              {Object.values(TALENTS).map((talent) => {
                const level = talentLevel(state, talent.id)
                const maxed = level >= talent.max
                const cost = talentCost(state, talent.id)
                return (
                  <article className="card" key={talent.id}>
                    <strong>{talent.name}</strong>
                    <p>{talent.text}</p>
                    <p>等级 {level}/{talent.max}</p>
                    <button
                      type="button"
                      disabled={maxed}
                      onClick={() => {
                        const result = buyTalent(state, talent.id)
                        applyState(result.state, result.message)
                      }}
                    >
                      {maxed ? '已经升满' : state.feathers < cost ? `羽毛不足 · ${cost}` : `${level ? '升级' : '解锁'} · ${cost}`}
                    </button>
                  </article>
                )
              })}
            </div>
          )}

          {panel === 'rules' && (
            <div className="card rules">
              <p>用磁铁吸引小黄鸡，让它们冲上巨型滑梯。滑行时会掉落羽毛。</p>
              <p>磁铁吸力、双倍概率和吸引范围都有本阶上限。升到上限后，需要先升级磁铁，才能继续强化。</p>
              <p>羽毛用来强化磁铁、解锁新小鸡和天赋。天赋可以反复升级，小鸡也会陆续加入。</p>
              <p>进度会自动保存，随时可以返回合辑。离开后再回来，也会结算一小段离线收益。</p>
              <p>重置乐园会清空羽毛、磁铁、小鸡和天赋，回到刚开始的状态。</p>
            </div>
          )}
        </aside>
      </main>

      {toast && <div className="toast">{toast}</div>}

      {unlockPopup && (
        <div className="overlay">
          <div className="dialog">
            <p className="eyebrow">新小鸡解锁！</p>
            <h2>{unlockPopup.name}</h2>
            <p>{unlockPopup.text}</p>
            <button type="button" onClick={() => setUnlockPopup(null)}>太棒了！</button>
          </div>
        </div>
      )}

      {confirmReset && (
        <div className="overlay">
          <div className="dialog">
            <h2>重置乐园？</h2>
            <p>羽毛、磁铁、小鸡和天赋都会回到初始状态，当前进度不会保留。</p>
            <div className="dialog-actions">
              <button type="button" onClick={() => setConfirmReset(false)}>取消</button>
              <button type="button" className="danger" onClick={resetPark}>确认重置</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function drawChick(ctx, chick) {
  const gold = chick.type === 'gold'
  const chubby = chick.type === 'chubby'
  ctx.fillStyle = gold ? '#f6d34b' : '#ffe56a'
  ctx.beginPath()
  ctx.ellipse(chick.x, chick.y, chubby ? 16 : 13, chubby ? 14 : 12, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#2b2b2b'
  ctx.beginPath()
  ctx.arc(chick.x - 4, chick.y - 2, 1.6, 0, Math.PI * 2)
  ctx.arc(chick.x + 4, chick.y - 2, 1.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f0a03a'
  ctx.beginPath()
  ctx.moveTo(chick.x, chick.y + 1)
  ctx.lineTo(chick.x + 6, chick.y + 3)
  ctx.lineTo(chick.x, chick.y + 5)
  ctx.fill()
}

function drawMagnet(ctx, x, y) {
  ctx.save()
  ctx.translate(x, y)
  ctx.lineWidth = 10
  ctx.strokeStyle = '#d94b6a'
  ctx.beginPath()
  ctx.arc(0, 4, 16, Math.PI, 0)
  ctx.stroke()
  ctx.fillStyle = '#f2f2f2'
  ctx.fillRect(-21, 2, 10, 12)
  ctx.fillRect(11, 2, 10, 12)
  ctx.restore()
}

function drawTrain(ctx, train) {
  const point = slidePoint(train.t)
  ctx.fillStyle = '#5aa0d6'
  ctx.fillRect(point.x - 16, point.y - 18, 28, 16)
  ctx.fillStyle = '#f2c14b'
  ctx.fillRect(point.x + 14, point.y - 16, 18, 14)
}
