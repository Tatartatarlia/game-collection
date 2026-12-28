import { useEffect, useMemo, useRef, useState } from 'react'
import { DUST_TYPES } from '../data/items.js'
import {
  DUST_COLS,
  DUST_ROWS,
  DUST_TIME,
  createDustBoard,
  ensurePlayable,
  findPath,
  remainingCount,
  removePair,
} from '../game/dust.js'
import { clearDustSave, saveDustProgress } from '../game/save.js'
import ItemIcon from './ItemIcon.jsx'
import PalaceScene from './PalaceScene.jsx'
import RulesModal from './RulesModal.jsx'

function createFreshBoard() {
  return createDustBoard(DUST_TYPES)
}

export default function DustGame({ onBack, savedState }) {
  const [board, setBoard] = useState(() => savedState?.board ?? createFreshBoard())
  const [selected, setSelected] = useState(null)
  const [path, setPath] = useState(null)
  const [timeLeft, setTimeLeft] = useState(() => savedState?.timeLeft ?? DUST_TIME)
  const [paused, setPaused] = useState(false)
  const [status, setStatus] = useState('playing')
  const [toast, setToast] = useState('')
  const [showRules, setShowRules] = useState(false)
  const pathTimerRef = useRef(0)
  const total = 48
  const cleared = total - remainingCount(board)

  const cells = useMemo(() => {
    const list = []
    for (let row = 0; row < DUST_ROWS; row += 1) {
      for (let col = 0; col < DUST_COLS; col += 1) {
        list.push({ row, col, type: board[row][col] })
      }
    }
    return list
  }, [board])

  useEffect(() => {
    if (paused || status !== 'playing') return undefined
    const timer = window.setInterval(() => {
      setTimeLeft((value) => {
        if (value <= 1) {
          setStatus('lose')
          return 0
        }
        return value - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [paused, status])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(''), 1600)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (status === 'playing' && timeLeft > 0 && remainingCount(board) > 0) {
      saveDustProgress(board, timeLeft)
      return
    }
    clearDustSave()
  }, [board, timeLeft, status])

  useEffect(() => () => window.clearTimeout(pathTimerRef.current), [])

  function restart() {
    window.clearTimeout(pathTimerRef.current)
    setBoard(createFreshBoard())
    setSelected(null)
    setPath(null)
    setTimeLeft(DUST_TIME)
    setPaused(false)
    setStatus('playing')
    setToast('')
  }

  function applyBoard(nextBoard) {
    const playable = ensurePlayable(nextBoard)
    setBoard(playable.board)
    if (playable.refreshed) setToast('没有可消除的物品，已刷新')
    if (remainingCount(playable.board) === 0) setStatus('win')
  }

  function handleCellClick(row, col) {
    if (status !== 'playing' || paused) return
    const type = board[row][col]
    if (!type) return

    if (!selected) {
      setSelected({ row, col })
      return
    }

    if (selected.row === row && selected.col === col) {
      setSelected(null)
      return
    }

    if (board[selected.row][selected.col] !== type) {
      setSelected({ row, col })
      return
    }

    const found = findPath(board, selected, { row, col })
    if (!found) {
      setSelected({ row, col })
      setToast('无法相连')
      return
    }

    setSelected(null)
    setPath(found)
    applyBoard(removePair(board, selected, { row, col }))
    window.clearTimeout(pathTimerRef.current)
    pathTimerRef.current = window.setTimeout(() => setPath(null), 90)
  }

  return (
    <div className="screen dust-screen">
      <PalaceScene />
      <header className="game-top">
        <button className="round-btn" onClick={onBack} aria-label="返回">‹</button>
        <div className="progress-wrap">
          <div className="progress-label">已整理: {cleared}</div>
          <div className="progress-bar">
            <span style={{ width: `${(cleared / total) * 100}%` }} />
          </div>
        </div>
        <button
          className={`timer-badge ${timeLeft <= 10 ? 'warn' : ''}`}
          onClick={() => status === 'playing' && setPaused(true)}
        >
          {timeLeft}
        </button>
      </header>

      <div className="dust-board-wrap">
        <div className="dust-board">
          {cells.map((cell) => {
            const isSelected = selected && selected.row === cell.row && selected.col === cell.col
            return (
              <button
                key={`${cell.row}-${cell.col}`}
                className={`dust-cell ${cell.type ? 'filled' : 'empty'} ${isSelected ? 'selected' : ''}`}
                onClick={() => handleCellClick(cell.row, cell.col)}
                disabled={!cell.type}
              >
                {cell.type && <ItemIcon type={cell.type} />}
              </button>
            )
          })}
        </div>
        {path && (
          <svg className="path-layer" viewBox={`0 0 ${DUST_COLS} ${DUST_ROWS}`} preserveAspectRatio="none">
            <polyline
              points={path.map(([row, col]) => `${col + 0.5},${row + 0.5}`).join(' ')}
              fill="none"
              stroke="#f0b429"
              strokeWidth="0.12"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>

      <footer className="game-bottom">
        <button className="ghost-btn" onClick={() => setPaused(true)} disabled={status !== 'playing'}>暂停</button>
        <button className="ghost-btn" onClick={() => setShowRules(true)}>玩法攻略</button>
        <button className="ghost-btn" onClick={restart}>重开</button>
      </footer>

      {toast && <div className="toast">{toast}</div>}

      {paused && status === 'playing' && (
        <div className="modal-mask">
          <div className="modal-card">
            <h2>已暂停</h2>
            <p>倒计时已停止，继续后将从 {timeLeft} 秒接着进行。</p>
            <button className="primary-btn" onClick={() => setPaused(false)}>继续除尘</button>
            <button className="ghost-btn wide" onClick={onBack}>返回首页</button>
          </div>
        </div>
      )}

      {status !== 'playing' && (
        <div className="modal-mask">
          <div className="modal-card">
            <h2>{status === 'win' ? '除尘完成' : '时间到'}</h2>
            <p>{status === 'win' ? `已整理 ${cleared} 件物品。` : `还剩 ${remainingCount(board)} 件物品未整理。`}</p>
            <button className="primary-btn" onClick={restart}>再来一局</button>
            <button className="ghost-btn wide" onClick={onBack}>返回首页</button>
          </div>
        </div>
      )}

      {showRules && <RulesModal mode="dust" onClose={() => setShowRules(false)} />}
    </div>
  )
}
