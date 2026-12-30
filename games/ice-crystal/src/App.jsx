import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  PAID_SKILL_LIMIT,
  SAVE_KEY,
  SHOP_PRICES,
  SKILLS,
  boardCells,
  buyCard,
  canPlace,
  createMeta,
  createRun,
  deserialize,
  pieceCells,
  placePiece,
  serialize,
  settleRun,
  trayStatus,
  useBlizzard,
  useCard,
  useMelt,
  useSnow,
} from './game.js'

const HEX = 22
const CELLS = boardCells()

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    return raw ? deserialize(raw) : null
  } catch {
    return null
  }
}

function writeSave(save) {
  localStorage.setItem(SAVE_KEY, serialize(save))
}

function hexCorner(cx, cy, size, index) {
  const angle = (Math.PI / 180) * (60 * index)
  return [cx + size * Math.cos(angle), cy + size * Math.sin(angle)]
}

function hexPoints(cx, cy, size) {
  return Array.from({ length: 6 }, (_, index) => hexCorner(cx, cy, size, index).join(',')).join(' ')
}

function axialToPixel(q, r, size = HEX) {
  return {
    x: size * 1.5 * q,
    y: size * Math.sqrt(3) * (r + q / 2),
  }
}

export default function App() {
  const saved = loadSave()
  const [meta, setMeta] = useState(() => saved?.meta || createMeta())
  const [run, setRun] = useState(() => saved?.run || createRun(saved?.meta || createMeta()))
  const [tab, setTab] = useState('rules')
  const [shop, setShop] = useState(false)
  const [settings, setSettings] = useState(false)
  const [skillMode, setSkillMode] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [drag, setDrag] = useState(null)
  const [hover, setHover] = useState(null)
  const [clearing, setClearing] = useState([])
  const [toast, setToast] = useState('')
  const boardRef = useRef(null)
  const dragRef = useRef(null)
  const recordsRef = useRef(null)

  const tray = useMemo(() => trayStatus(run.board, run.tray), [run.board, run.tray])

  useEffect(() => {
    writeSave({ meta, run })
  }, [meta, run])

  // 打开记录或新增记录时，滚动到最新的一条
  useLayoutEffect(() => {
    const list = recordsRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [tab, run.records])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(''), 1800)
    return () => window.clearTimeout(timer)
  }, [toast])

  function applyResult(result) {
    if (result.meta) setMeta(result.meta)
    if (result.cleared?.length && result.boardBeforeClear && result.run) {
      setRun({ ...result.run, board: result.boardBeforeClear })
      setClearing(result.cleared)
      window.setTimeout(() => {
        setRun(result.run)
        setClearing([])
      }, 480)
    } else if (result.run) {
      setRun(result.run)
    }
    if (result.run?.message) setToast(result.run.message)
    if (result.message) setToast(result.message)
  }

  function restart() {
    const next = createRun(meta)
    setRun(next)
    setSkillMode(null)
    setToast('新的一局开始了。金币、库存和历史最高分会保留。')
  }

  function settle() {
    applyResult(settleRun(run, meta))
  }

  function onSkill(id) {
    if (run.settled) return
    if (id === 'blizzard') {
      applyResult(useBlizzard(run, meta))
      setSkillMode(null)
      return
    }
    setSkillMode((current) => (current === id ? null : id))
    setToast(id === 'melt' ? '点选一个已放置的冰晶。' : '点选一个空格填入冰晶。')
  }

  function onCell(key) {
    if (skillMode === 'melt') {
      applyResult(useMelt(run, meta, key))
      setSkillMode(null)
      return
    }
    if (skillMode === 'snow') {
      applyResult(useSnow(run, meta, key))
      setSkillMode(null)
      return
    }
    if (!selectedId || run.settled) return
    const [q, r] = key.split(',').map(Number)
    applyResult(placePiece(run, meta, selectedId, q, r))
    setSelectedId(null)
  }

  function svgPoint(event) {
    const svg = boardRef.current
    if (!svg) return null
    const point = svg.createSVGPoint()
    point.x = event.clientX
    point.y = event.clientY
    const matrix = svg.getScreenCTM()
    if (!matrix) return null
    return point.matrixTransform(matrix.inverse())
  }

  function nearestCell(x, y) {
    let best = null
    let bestDist = Infinity
    for (const cell of CELLS) {
      const pixel = axialToPixel(cell.q, cell.r)
      const dist = Math.hypot(pixel.x - x, pixel.y - y)
      if (dist < bestDist) {
        best = cell
        bestDist = dist
      }
    }
    return bestDist <= HEX * 1.15 ? best : null
  }

  function pieceCenter(piece) {
    const pixels = piece.cells.map(([q, r]) => axialToPixel(q, r))
    const xs = pixels.map((item) => item.x)
    const ys = pixels.map((item) => item.y)
    return {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
    }
  }

  function boardPoint(event, piece) {
    const local = svgPoint(event)
    if (!local) return null
    if (!piece) return nearestCell(local.x, local.y)
    const center = pieceCenter(piece)
    return nearestCell(local.x - center.x, local.y - center.y)
  }

  function startDrag(event, piece) {
    if (piece.used || piece.blocked || run.settled) return
    event.preventDefault()
    setSelectedId(piece.id)
    const next = { piece, x: event.clientX, y: event.clientY }
    dragRef.current = next
    setDrag(next)
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {
      // 合成指针事件没有捕获目标时，仍继续拖放。
    }
  }

  function moveDrag(event) {
    if (!dragRef.current) return
    const next = { ...dragRef.current, x: event.clientX, y: event.clientY }
    dragRef.current = next
    setDrag(next)
    setHover(boardPoint(event, dragRef.current.piece))
  }

  function endDrag(event) {
    const current = dragRef.current
    dragRef.current = null
    setDrag(null)
    const cell = boardPoint(event, current?.piece) || hover
    setHover(null)
    if (!current || !cell) return
    applyResult(placePiece(run, meta, current.piece.id, cell.q, cell.r))
    setSelectedId(null)
  }

  const ghost = drag && hover && canPlace(run.board, drag.piece, hover.q, hover.r)
    ? pieceCells(drag.piece, hover.q, hover.r)
    : []

  return (
    <div className="snowfield" onPointerMove={moveDrag} onPointerUp={endDrag}>
      <a className="back-hub" href="../../">返回合辑</a>
      <header className="topbar">
        <button type="button" onClick={() => setSettings(true)}>设置</button>
        <button type="button" onClick={() => setShop(true)}>商店</button>
        <h1>冰晶消除</h1>
        <div className="coins"><i />{meta.coins}</div>
      </header>

      <main className="layout">
        <aside className="left">
          <p className="score">{run.score}</p>
          <p className="best">历史最高 {meta.highScore}</p>
          <div className="buffs">
            {run.doubleScore && <span>得分 ×2</span>}
            {run.doubleCoin && <span>金币 ×2</span>}
          </div>
          <div className="tabs">
            <button type="button" className={tab === 'rules' ? 'active' : ''} onClick={() => setTab('rules')}>规则</button>
            <button type="button" className={tab === 'records' ? 'active' : ''} onClick={() => setTab('records')}>记录</button>
          </div>
          <section className="panel">
            {tab === 'rules' ? (
              <>
                <p>从待选区选择一组冰晶，拖到棋盘上。填满任意方向的一行即可消除。</p>
                <table>
                  <thead>
                    <tr><th>得分</th><th>倍率</th></tr>
                  </thead>
                  <tbody>
                    <tr><td>填充 1 格 1 分</td><td>1 行 ×1</td></tr>
                    <tr><td>消除 1 格 20 分</td><td>2 行 ×2</td></tr>
                    <tr><td></td><td>3 行 ×4</td></tr>
                    <tr><td></td><td>4 行 ×8</td></tr>
                    <tr><td></td><td>5 行 ×16</td></tr>
                  </tbody>
                </table>
              </>
            ) : (
              <ol className="records" ref={recordsRef}>
                {run.records.length === 0 && <li>还没有得分记录。</li>}
                {run.records.map((item, index) => (
                  <li key={`${item.note}-${index}`}>
                    {item.note}，得分 +{item.scoreGain}，金币 +{item.coinGain}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>

        <section className="board-wrap">
          <svg ref={boardRef} className="board" viewBox="-260 -260 520 520" aria-label="冰晶棋盘">
            <circle cx="0" cy="0" r="248" className="board-disk" />
            {CELLS.map((cell) => {
              const pixel = axialToPixel(cell.q, cell.r)
              const fill = run.board[cell.key]
              const ghosted = ghost.some((item) => item.key === cell.key)
              const fading = clearing.includes(cell.key)
              return (
                <polygon
                  key={cell.key}
                  points={hexPoints(pixel.x, pixel.y, HEX - 1.5)}
                  className={`cell${fill ? ' filled' : ''}${ghosted ? ' ghost' : ''}${fading ? ' clearing' : ''}`}
                  style={{ fill: fading ? '#fff7d6' : ghosted ? drag.piece.color : fill || '#ffffff' }}
                  onClick={() => onCell(cell.key)}
                />
              )
            })}
          </svg>
          <p className="hint">{run.message}</p>
        </section>

        <aside className="right">
          {Object.values(SKILLS).map((skill) => (
            <button
              key={skill.id}
              type="button"
              className={skillMode === skill.id ? 'skill active' : 'skill'}
              onClick={() => onSkill(skill.id)}
            >
              <b>{run.charges[skill.id]}</b>
              <strong>{skill.name}</strong>
              <em>{skill.text}</em>
              <small>{run.charges[skill.id] > 0 ? '剩余次数' : `${skill.cost} 金币`}</small>
            </button>
          ))}
          <button type="button" className="restart" onClick={restart}>重新开始</button>
          <button type="button" className="settle" onClick={settle}>结算</button>
        </aside>
      </main>

      <footer className="tray">
        {tray.map((piece) => (
          <button
            key={piece.id}
            type="button"
            className={`slot${piece.used ? ' used' : ''}${piece.blocked ? ' blocked' : ''}${selectedId === piece.id ? ' selected' : ''}`}
            onPointerDown={(event) => startDrag(event, piece)}
            disabled={piece.used || piece.blocked}
          >
            <PieceIcon piece={piece} />
            {piece.blocked && <em>无法放入</em>}
          </button>
        ))}
      </footer>

      {drag && (
        <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
          <PieceIcon piece={drag.piece} />
        </div>
      )}

      {shop && (
        <Shop
          meta={meta}
          run={run}
          onClose={() => setShop(false)}
          onBuy={(cardId) => applyResult(buyCard(meta, run, cardId))}
          onUse={(cardId) => applyResult(useCard(run, meta, cardId))}
        />
      )}

      {settings && (
        <div className="overlay">
          <div className="dialog">
            <h2>设置</h2>
            <p>进度会自动保存。重新开始会保留金币、库存和历史最高分。</p>
            <button type="button" onClick={() => setSettings(false)}>关闭</button>
          </div>
        </div>
      )}

      {run.over && !run.settled && (
        <div className="stuck">
          <strong>待选冰晶都无法放入</strong>
          <span>可以结算本局，或使用道具继续。</span>
          <button type="button" onClick={settle}>结算</button>
        </div>
      )}

      {run.settled && (
        <div className="overlay soft">
          <div className="dialog">
            <h2>本局已结算</h2>
            <p>得分 {run.score}，本局金币 {run.coinsEarned}，历史最高 {meta.highScore}。</p>
            <div className="dialog-actions">
              <button type="button" className="primary" onClick={restart}>再来一局</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

function PieceIcon({ piece }) {
  const pixels = piece.cells.map(([q, r]) => axialToPixel(q, r, 12))
  const xs = pixels.map((item) => item.x)
  const ys = pixels.map((item) => item.y)
  const minX = Math.min(...xs) - 16
  const minY = Math.min(...ys) - 16
  const width = Math.max(...xs) - minX + 16
  const height = Math.max(...ys) - minY + 16
  return (
    <svg viewBox={`${minX} ${minY} ${width} ${height}`} aria-hidden="true">
      {pixels.map((pixel, index) => (
        <polygon key={index} points={hexPoints(pixel.x, pixel.y, 11)} fill={piece.color} stroke="#ffffff" strokeWidth="1.5" />
      ))}
    </svg>
  )
}

function Shop({ meta, run, onClose, onBuy, onUse }) {
  const cards = [
    { id: 'doubleScore', name: '双倍得分卡', text: '使用后本局得分翻倍' },
    { id: 'doubleCoin', name: '双倍金币卡', text: '使用后本局获得金币翻倍' },
    { id: 'exchange', name: '道具兑换卡', text: '金币或次数不足时自动抵扣' },
  ]
  return (
    <div className="overlay">
      <div className="dialog shop">
        <h2>商店</h2>
        <p>当前金币 {meta.coins}</p>
        <div className="shop-grid">
          {cards.map((card) => {
            const buys = run.cardBuys || { doubleScore: 0, doubleCoin: 0, exchange: 0 }
            const soldOut = card.id === 'exchange' && buys.exchange >= PAID_SKILL_LIMIT
            const usedThisRound = card.id === 'doubleScore' ? run.doubleScore : card.id === 'doubleCoin' ? run.doubleCoin : false
            return (
              <article key={card.id}>
                <strong>{card.name}</strong>
                <p>{card.text}</p>
                <div className="shop-meta">
                  <span>价格 {SHOP_PRICES[card.id]} 金币</span>
                  <span>库存 ×{meta.inventory[card.id]}</span>
                </div>
                {card.id === 'exchange' ? (
                  <p className="note">金币或次数不足时自动抵扣 · 本局已购 {buys.exchange}/{PAID_SKILL_LIMIT}</p>
                ) : (
                  <p className="note">每局限用一张{usedThisRound ? '，本局已使用' : ''}</p>
                )}
                <button type="button" disabled={soldOut} onClick={() => onBuy(card.id)}>购买</button>
                {card.id !== 'exchange' && (
                  <button type="button" disabled={usedThisRound} onClick={() => onUse(card.id)}>使用</button>
                )}
              </article>
            )
          })}
        </div>
        <button type="button" onClick={onClose}>关闭</button>
      </div>
    </div>
  )
}
