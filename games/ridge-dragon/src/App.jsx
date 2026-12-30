import { useEffect, useRef, useState } from 'react'
import {
  COLORS,
  COLS,
  DIFFICULTIES,
  SAVE_KEY,
  VIEW_ROWS,
  applyDig,
  createMeta,
  createRun,
  deserialize,
  recordOf,
  updateRecord,
  cameraY,
  jumpPlayer,
  movePlayer,
  serialize,
  stepRun,
  tileAt,
} from './game.js'

const TILE = 56

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    return raw ? deserialize(raw) : null
  } catch {
    return null
  }
}

export default function App() {
  const saved = loadSave()
  const [meta, setMeta] = useState(() => saved?.meta || createMeta())
  const [run, setRun] = useState(() => saved?.run || null)
  const [difficulty, setDifficulty] = useState(saved?.run?.difficulty || 'easy')
  const [screen, setScreen] = useState('title')
  const [help, setHelp] = useState(!saved?.meta?.seenHelp)
  const [helpTab, setHelpTab] = useState('play')
  const runRef = useRef(run)
  const keysRef = useRef({})
  const canvasRef = useRef(null)
  const holdRef = useRef(false)
  const metaRef = useRef(meta)

  runRef.current = run
  metaRef.current = meta

  function commitRun(next) {
    runRef.current = next
    setRun(next)
  }

  useEffect(() => {
    localStorage.setItem(SAVE_KEY, serialize({ meta, run }))
  }, [meta, run])

  useEffect(() => {
    const save = () => localStorage.setItem(SAVE_KEY, serialize({ meta: metaRef.current, run: runRef.current }))
    window.addEventListener('beforeunload', save)
    const timer = window.setInterval(save, 1200)
    return () => {
      save()
      window.removeEventListener('beforeunload', save)
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    const down = (event) => {
      const key = event.key.toLowerCase()
      keysRef.current[key] = true
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'k', 'j'].includes(key) || event.key === ']') {
        event.preventDefault()
      }
      if (key === 'p' && runRef.current && !runRef.current.over) {
        setRun((current) => {
          if (!current || current.over) return current
          const next = { ...current, paused: !current.paused }
          runRef.current = next
          return next
        })
      }
    }
    const up = (event) => {
      keysRef.current[event.key.toLowerCase()] = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  useEffect(() => {
    if (screen !== 'play') return undefined
    let frame = 0
    let last = performance.now()
    let digWait = 0
    let moveWait = 0
    let jumpWait = 0
    const loop = (now) => {
      const dt = Math.min(0.033, (now - last) / 1000)
      last = now
      const current = runRef.current
      if (current && !current.paused && !current.over) {
        let next = handleInput(current, dt, digWait, moveWait, jumpWait)
        digWait = next.digWait
        moveWait = next.moveWait
        jumpWait = next.jumpWait
        next = stepRun(next.run, dt)
        const currentBest = recordOf(metaRef.current, next.difficulty)
        if (next.maxDepth > currentBest.best || next.score > currentBest.bestScore) {
          setMeta((prev) => updateRecord(prev, next.difficulty, next.maxDepth, next.score))
        }
        if (runRef.current === current) commitRun(next)
      }
      draw()
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [screen])

  function handleInput(current, dt, digWait, moveWait, jumpWait) {
    const keys = keysRef.current
    let next = current
    let move = moveWait - dt
    let jump = jumpWait - dt
    if (move <= 0) {
      if (keys.a || keys.arrowleft) next = movePlayer(next, 'left')
      else if (keys.d || keys.arrowright) next = movePlayer(next, 'right')
      else if (keys.w || keys.arrowup) next = movePlayer(next, 'up')
      else if (keys.s || keys.arrowdown) next = movePlayer(next, 'down')
      if (keys.a || keys.arrowleft || keys.d || keys.arrowright || keys.w || keys.arrowup || keys.s || keys.arrowdown) move = 0.14
    }
    if ((keys.k || keys[' ']) && jump <= 0) {
      next = jumpPlayer(next)
      jump = 0.28
    }
    const holdDig = metaRef.current.holdDig
    const digging = holdRef.current || ((keys[']'] || keys.j) && holdDig)
    const tapDig = (keys[']'] || keys.j) && !holdDig
    let wait = digWait - dt
    if ((digging || tapDig) && wait <= 0) {
      next = applyDig(next)
      wait = holdDig || holdRef.current ? 0.16 : 0.45
    }
    return { run: next, digWait: wait, moveWait: move, jumpWait: jump }
  }

  function draw() {
    const canvas = canvasRef.current
    const current = runRef.current
    if (!canvas || !current) return
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height)
    sky.addColorStop(0, '#3a241c')
    sky.addColorStop(1, '#241410')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    const camY = cameraY(current)
    for (let row = 0; row < VIEW_ROWS + 2; row += 1) {
      const y = Math.floor(camY) + row
      for (let x = 0; x < COLS; x += 1) drawTile(ctx, tileAt(current, x, y), x, y - camY, y, current)
    }
    for (const rock of current.fallingRocks || []) {
      drawTile(ctx, rock.tile, rock.x, rock.y - camY, rock.y, current, false)
    }
    for (const laser of current.lasers || []) {
      const warning = laser.phase !== 'fire'
      ctx.save()
      ctx.strokeStyle = warning ? 'rgba(255, 214, 92, 0.95)' : '#ff4a3a'
      ctx.lineWidth = warning ? 2 : 7
      ctx.setLineDash(warning ? [8, 6] : [])
      if (!warning) {
        ctx.shadowColor = '#ff4a3a'
        ctx.shadowBlur = 10
      }
      ctx.beginPath()
      if (laser.dir === 'v') {
        ctx.moveTo(laser.x * TILE + TILE / 2, 0)
        ctx.lineTo(laser.x * TILE + TILE / 2, canvas.height)
      } else {
        const ly = (laser.y - camY) * TILE + TILE / 2
        ctx.moveTo(0, ly)
        ctx.lineTo(canvas.width, ly)
      }
      ctx.stroke()
      ctx.restore()
    }
    drawDragon(ctx, current.player, camY, current.invincible)
  }

  function startRun() {
    const next = createRun(difficulty)
    commitRun(next)
    setScreen('play')
    setHelp(false)
    setMeta((prev) => ({ ...prev, seenHelp: true }))
  }

  function continueRun() {
    if (!run || run.over) return
    setDifficulty(run.difficulty)
    setScreen('play')
    setHelp(false)
  }

  function togglePause() {
    setRun((current) => {
      if (!current || current.over) return current
      const next = { ...current, paused: !current.paused }
      runRef.current = next
      return next
    })
  }

  function openHelp() {
    if (screen === 'play' && run && !run.over && !run.paused) {
      setRun((current) => {
        if (!current) return current
        const next = { ...current, paused: true }
        runRef.current = next
        return next
      })
    }
    setHelp(true)
  }

  function leaveToTitle() {
    if (run) {
      setMeta((prev) => updateRecord(prev, run.difficulty, run.maxDepth || 0, run.score || 0))
    }
    if (run?.over) setRun(null)
    else if (run) setRun({ ...run, paused: true })
    setScreen('title')
    setHelp(false)
  }

  function cycleDifficulty(step) {
    const ids = ['easy', 'normal', 'hard']
    const index = ids.indexOf(difficulty)
    setDifficulty(ids[(index + step + ids.length) % ids.length])
  }

  const diff = DIFFICULTIES[difficulty]
  const titleRecord = recordOf(meta, difficulty)
  const playRecord = run ? recordOf(meta, run.difficulty) : titleRecord
  const canContinue = Boolean(run && !run.over)

  return (
    <div className="mine">
      <a className="back-hub" href="../../">返回合辑</a>
      <div className="top-actions">
        <button type="button" onClick={leaveToTitle}>结算退出</button>
        <button type="button" onClick={openHelp}>规则说明</button>
      </div>

      {screen === 'title' && (
        <section className="title-card">
          <div className="title-copy">
            <p className="kicker">纳塔 / 回声之子训练场</p>
            <h1>嵴锋龙<br /><span>试炼</span></h1>
            <p className="lead">挖穿相连的同色岩块，留意头顶的落石。沿途拾取燃素，突破百米分界。</p>
            <div className="title-meta">
              <div className="diff-switch">
                <button type="button" onClick={() => cycleDifficulty(-1)} aria-label="上一档难度">‹</button>
                <strong>落块 · {diff.name}</strong>
                <button type="button" onClick={() => cycleDifficulty(1)} aria-label="下一档难度">›</button>
              </div>
              <div className="best-box">
                <span>最佳记录</span>
                <b>{titleRecord.best} m</b>
                <small>最高分 {titleRecord.bestScore || 0}</small>
              </div>
            </div>
            <button type="button" className="start" onClick={startRun}>开始训练</button>
            {canContinue && <button type="button" className="continue" onClick={continueRun}>继续上次</button>}
          </div>
          <div className="title-art" aria-hidden="true">
            <DragonArt />
          </div>
        </section>
      )}

      {screen === 'play' && run && (
        <section className="play">
          <aside className="left">
            <div className="mode-banner">嵴锋龙试炼</div>
            <button
              type="button"
              className="hold-dig"
              onPointerDown={() => { holdRef.current = true }}
              onPointerUp={() => { holdRef.current = false }}
              onPointerLeave={() => { holdRef.current = false }}
            >
              按住挖掘 ] /
            </button>
            <div className="pad">
              <button type="button" onClick={() => commitRun(movePlayer(runRef.current, 'up'))}>▲</button>
              <div>
                <button type="button" onClick={() => commitRun(movePlayer(runRef.current, 'left'))}>◀</button>
                <button type="button" className="dig-core" onClick={() => commitRun(applyDig(runRef.current))}>挖</button>
                <button type="button" onClick={() => commitRun(movePlayer(runRef.current, 'right'))}>▶</button>
              </div>
              <button type="button" onClick={() => commitRun(movePlayer(runRef.current, 'down'))}>▼</button>
            </div>
          </aside>
          <div className="board-wrap">
            <canvas ref={canvasRef} width={COLS * TILE} height={VIEW_ROWS * TILE} />
            {run.prompt && <div className="depth-prompt">{run.prompt}</div>}
            {run.paused && !help && (
              <div className="pause-card">
                <p>已暂停</p>
                <button type="button" onClick={togglePause}>继续</button>
                <button type="button" onClick={openHelp}>规则说明</button>
                <button type="button" onClick={leaveToTitle}>结算退出</button>
              </div>
            )}
            {run.over && <div className="pause-banner">试炼结束</div>}
          </div>
          <aside className="right">
            <div className="stat fuel-card">
              <span>燃素</span>
              <b>{Math.round(run.fuel)}</b>
              <i style={{ width: `${Math.max(0, run.fuel)}%` }} />
            </div>
            <p className="lives">♥ × {run.lives}</p>
            <div className="stat"><span>下落距离</span><b>{run.depth} m</b></div>
            <div className="stat"><span>得分</span><b>{run.score}</b></div>
            <div className="stat hint-card">挖开脚下的砖，同色一起碎</div>
            <div className="stat"><span>最佳成绩</span><b>{Math.max(playRecord.best, run.maxDepth)} m</b><small>最高分 {Math.max(playRecord.bestScore || 0, run.score)}</small></div>
            <p className="hint">{run.message}</p>
          </aside>
          <aside className="tools">
            <button type="button" onClick={togglePause}>{run.paused ? '继续' : '暂停 P'}</button>
            <button type="button" onClick={startRun}>重新开始</button>
            <button type="button" onClick={() => setMeta((prev) => ({ ...prev, holdDig: !prev.holdDig }))}>
              长按连挖：{meta.holdDig ? '开' : '关'}
            </button>
            <button type="button" onClick={() => setMeta((prev) => ({ ...prev, mute: !prev.mute }))}>
              {meta.mute ? '静音' : '音效开'}
            </button>
            <button type="button" className="jump-btn" onClick={() => commitRun(jumpPlayer(runRef.current))}>跳跃 K / Space</button>
            <button
              type="button"
              className="dig-btn"
              onPointerDown={() => { holdRef.current = true }}
              onPointerUp={() => { holdRef.current = false }}
              onClick={() => commitRun(applyDig(runRef.current))}
            >
              挖掘 ]
            </button>
          </aside>
        </section>
      )}

      {help && (
        <Handbook
          tab={helpTab}
          onTab={setHelpTab}
          onClose={() => {
            setHelp(false)
            setMeta((prev) => ({ ...prev, seenHelp: true }))
          }}
        />
      )}
    </div>
  )
}

function drawTile(ctx, tile, x, y, worldY, run, shake = true) {
  const px = x * TILE
  const py = y * TILE
  if (tile.type === 'empty') return
  const shaking = shake && run.pendingFalls.some((item) => item.x === x && item.y === Math.round(worldY))
  const ox = shaking ? Math.sin(performance.now() / 40) * 2 : 0
  ctx.save()
  ctx.translate(ox, 0)
  if (tile.type === 'color') {
    ctx.fillStyle = COLORS[tile.color]
    roundRect(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    roundRect(ctx, px + 8, py + 8, TILE - 22, 10, 4)
    ctx.fill()
  } else if (tile.type === 'solid') {
    ctx.fillStyle = '#8a5a3a'
    roundRect(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8)
    ctx.fill()
    ctx.fillStyle = '#c9a0e8'
    drawCrystal(ctx, px + TILE / 2, py + TILE / 2)
    ctx.fillStyle = '#f3e2c4'
    ctx.font = 'bold 14px sans-serif'
    ctx.fillText(String(tile.hp), px + 8, py + 16)
  } else if (tile.type === 'fixed') {
    ctx.fillStyle = '#4d4038'
    roundRect(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8)
    ctx.fill()
    ctx.strokeStyle = '#8d7a68'
    ctx.strokeRect(px + 12, py + 12, TILE - 24, TILE - 24)
  } else if (tile.type === 'boundary') {
    ctx.fillStyle = '#d9c7a2'
    roundRect(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8)
    ctx.fill()
  } else if (tile.type === 'crystal') {
    ctx.fillStyle = '#f0c14b'
    drawCrystal(ctx, px + TILE / 2, py + TILE / 2)
  } else if (tile.type === 'item') {
    drawItem(ctx, tile.item, px, py)
  } else if (tile.type === 'spike') {
    drawSpike(ctx, tile, px, py)
  }
  ctx.restore()
}

function drawSpike(ctx, tile, px, py) {
  const dir = tile.dir || 'down'
  const warning = tile.phase === 'warn'
  const extended = tile.phase === 'extend' || tile.armed
  ctx.fillStyle = warning ? '#b4332c' : '#8d2424'
  roundRect(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8)
  ctx.fill()
  ctx.fillStyle = '#f3e2c4'
  ctx.beginPath()
  ctx.ellipse(px + TILE / 2, py + TILE / 2 - 1, 13, 15, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#8d2424'
  ctx.beginPath()
  ctx.ellipse(px + TILE / 2 - 5, py + TILE / 2 - 3, 2.4, 3.2, 0, 0, Math.PI * 2)
  ctx.ellipse(px + TILE / 2 + 5, py + TILE / 2 - 3, 2.4, 3.2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillRect(px + TILE / 2 - 4, py + TILE / 2 + 6, 8, 3)
  const reach = extended ? 18 : warning ? 10 : 7
  ctx.fillStyle = extended ? '#ff6a5a' : '#f0d0c4'
  const cx = px + TILE / 2
  const cy = py + TILE / 2
  const spikes = dir === 'up'
    ? [[cx - 10, py + 8], [cx, py + 4], [cx + 10, py + 8]]
    : dir === 'down'
      ? [[cx - 10, py + TILE - 8], [cx, py + TILE - 4], [cx + 10, py + TILE - 8]]
      : dir === 'left'
        ? [[px + 8, cy - 10], [px + 4, cy], [px + 8, cy + 10]]
        : [[px + TILE - 8, cy - 10], [px + TILE - 4, cy], [px + TILE - 8, cy + 10]]
  for (const [sx, sy] of spikes) {
    ctx.beginPath()
    if (dir === 'up') {
      ctx.moveTo(sx - 4, sy + 6)
      ctx.lineTo(sx, sy + 6 - reach)
      ctx.lineTo(sx + 4, sy + 6)
    } else if (dir === 'down') {
      ctx.moveTo(sx - 4, sy - 6)
      ctx.lineTo(sx, sy - 6 + reach)
      ctx.lineTo(sx + 4, sy - 6)
    } else if (dir === 'left') {
      ctx.moveTo(sx + 6, sy - 4)
      ctx.lineTo(sx + 6 - reach, sy)
      ctx.lineTo(sx + 6, sy + 4)
    } else {
      ctx.moveTo(sx - 6, sy - 4)
      ctx.lineTo(sx - 6 + reach, sy)
      ctx.lineTo(sx - 6, sy + 4)
    }
    ctx.closePath()
    ctx.fill()
  }
}

function drawItem(ctx, item, px, py) {
  if (item === 'drill') {
    ctx.fillStyle = '#f08a2a'
    ctx.beginPath()
    ctx.moveTo(px + TILE / 2, py + TILE - 12)
    ctx.lineTo(px + TILE - 14, py + 22)
    ctx.lineTo(px + TILE / 2 + 6, py + 22)
    ctx.lineTo(px + TILE / 2 + 6, py + 12)
    ctx.lineTo(px + TILE / 2 - 6, py + 12)
    ctx.lineTo(px + TILE / 2 - 6, py + 22)
    ctx.lineTo(px + 14, py + 22)
    ctx.closePath()
    ctx.fill()
    return
  }
  ctx.fillStyle = item === 'shield' ? '#f0d24a' : item === 'thunder' ? '#9b6ad6' : '#8fe0b0'
  roundRect(ctx, px + 14, py + 14, TILE - 28, TILE - 28, 6)
  ctx.fill()
}

function drawCrystal(ctx, x, y) {
  ctx.beginPath()
  ctx.moveTo(x, y - 14)
  ctx.lineTo(x + 10, y)
  ctx.lineTo(x, y + 14)
  ctx.lineTo(x - 10, y)
  ctx.closePath()
  ctx.fill()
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

function drawDragon(ctx, player, camY, invincible = 0) {
  const moving = Math.abs((player.tx ?? player.x) - player.x) > 0.02
  const bob = moving ? Math.sin(performance.now() / 70) * 2 : 0
  const x = player.x * TILE + 8
  const y = (player.y - camY) * TILE + 4 + bob
  if (invincible > 0 && Math.floor(performance.now() / 90) % 2 === 0) ctx.globalAlpha = 0.28
  else ctx.globalAlpha = 1
  ctx.fillStyle = '#d8b48a'
  ctx.beginPath()
  ctx.ellipse(x + 20, y + 28, 16, 14, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f0c14b'
  ctx.beginPath()
  ctx.ellipse(x + 20, y + 32, 9, 8, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#5a4038'
  ctx.beginPath()
  ctx.moveTo(x + 8, y + 18)
  ctx.lineTo(x + 20, y + 4)
  ctx.lineTo(x + 32, y + 18)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#f0a04a'
  ctx.beginPath()
  ctx.arc(x + 16, y + 16, 2.4, 0, Math.PI * 2)
  ctx.arc(x + 24, y + 16, 2.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
}

function DragonArt() {
  return (
    <svg viewBox="0 0 360 280" className="dragon-svg">
      <circle cx="250" cy="78" r="46" fill="#f3d7a0" />
      <path d="M0 210 L70 150 L120 188 L180 132 L250 186 L360 140 L360 280 L0 280 Z" fill="#c9844a" />
      <path d="M0 236 L90 196 L160 230 L240 188 L360 220 L360 280 L0 280 Z" fill="#8a4e2c" />
      <ellipse cx="168" cy="188" rx="62" ry="48" fill="#e2c39a" />
      <ellipse cx="168" cy="204" rx="30" ry="22" fill="#f0c14b" />
      <path d="M118 150 L168 92 L218 150 Z" fill="#5a4038" />
      <path d="M150 108 L168 78 L186 108 Z" fill="#d64545" />
      <circle cx="150" cy="142" r="7" fill="#f0a04a" />
      <circle cx="186" cy="142" r="7" fill="#f0a04a" />
      <circle cx="128" cy="176" r="12" fill="#f0c14b" />
      <path d="M214 176 L248 198 L214 214 Z" fill="#c45c32" />
    </svg>
  )
}

function Handbook({ tab, onTab, onClose }) {
  const tabs = [
    ['play', '玩法'],
    ['brick', '岩砖'],
    ['item', '道具'],
    ['trap', '机关'],
  ]
  return (
    <div className="overlay">
      <div className="handbook">
        <header>
          <h2>矿场手册</h2>
          <p>回声之子 / 挖掘训练</p>
        </header>
        <div className="tabs">
          {tabs.map(([id, name]) => (
            <button key={id} type="button" className={tab === id ? 'active' : ''} onClick={() => onTab(id)}>{name}</button>
          ))}
        </div>
        {tab === 'play' && (
          <div className="help-grid">
            <article><b>先挖脚下</b><p>按住挖掘键或 ] 连挖，松手停爪。想逐块挖，可关闭右侧的长按连挖。</p></article>
            <article><b>转向与跳跃</b><p>方向键或 WASD 移动、转向。朝侧面或上方按 ] 挖砖，按 K 或空格跳跃。</p></article>
            <article><b>连挖与俯冲</b><p>连挖时松开方向键，继续下挖。空中下挖可俯冲，落差满三格可砸开最多三块砖。</p></article>
            <article><b>燃素结晶与生命</b><p>结晶逐步补充 25 点燃素。耗尽或被砸会掉命。六万分首次加命。</p></article>
          </div>
        )}
        {tab === 'brick' && (
          <div className="help-grid">
            <article><b>彩色岩砖</b><p>相连的同色砖一起消失。一秒内再碎彩砖，连击数累加。小心头顶落砖。</p></article>
            <article><b>坚固砖</b><p>中央晶纹表示硬度。普通挖掘需要多次，雷强化期间一次即可击碎。</p></article>
            <article><b>固定岩</b><p>岩框无法破坏。沿边寻找缺口，从侧面挖通或绕过去。</p></article>
            <article><b>百米分界</b><p>击穿整行分界砖后会自动翻滚下落。落地前方向键暂时失效。</p></article>
          </div>
        )}
        {tab === 'item' && (
          <div className="help-grid">
            <article><b>焰钻</b><p>立即钻开脚下最多六行岩砖，短暂抵挡落石。遇到固定岩、机关或分界砖会停下。</p></article>
            <article><b>岩盾</b><p>抵挡一次伤害。擦边不消耗，正中时白盾托住落砖，可向侧面脱身。</p></article>
            <article><b>雷强化</b><p>持续 9 秒，移动加快、免疫机关和落砖伤害，也能一击击碎坚固砖。</p></article>
            <article><b>风道具</b><p>将整排普通砖染成同色。普通风覆盖上下 5 行，强化风各 10 行。</p></article>
          </div>
        )}
        {tab === 'trap' && (
          <div className="help-grid">
            <article><b>落砖</b><p>挖掉支撑后，悬空岩砖会先震动再落下，及时从它的落点移开。</p></article>
            <article><b>针刺机关</b><p>认准红色面具和刺尖朝向。靠近会触发预警，趁针刺收回时通过。</p></article>
            <article><b>纵向激光</b><p>看到竖直预警线时横移，避开即将贯穿这一列的光束。</p></article>
            <article><b>横向激光</b><p>更深处也有横向光束。留意预警线，挖到下一行或跳离射线。</p></article>
          </div>
        )}
        <button type="button" className="start" onClick={onClose}>读完，进入训练场</button>
      </div>
    </div>
  )
}
