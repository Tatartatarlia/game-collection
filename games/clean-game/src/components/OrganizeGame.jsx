import { useEffect, useMemo, useState } from 'react'
import { ORGANIZE_TYPES } from '../data/items.js'
import {
  ORGANIZE_TOTAL,
  createOrganizeTiles,
  ensureOrganizePlayable,
  isFreeTile,
} from '../game/organize.js'
import { clearOrganizeSave, saveOrganizeProgress } from '../game/save.js'
import ItemIcon from './ItemIcon.jsx'
import RulesModal from './RulesModal.jsx'

function createFreshTiles() {
  return createOrganizeTiles(ORGANIZE_TYPES)
}

export default function OrganizeGame({ onBack, savedState }) {
  const [tiles, setTiles] = useState(() => {
    const initial = savedState?.tiles ?? createFreshTiles()
    return ensureOrganizePlayable(initial, ORGANIZE_TYPES).tiles
  })
  const [selectedId, setSelectedId] = useState(null)
  const [paused, setPaused] = useState(false)
  const [status, setStatus] = useState('playing')
  const [toast, setToast] = useState('')
  const [showRules, setShowRules] = useState(false)

  const remaining = tiles.length
  const freeMap = useMemo(() => {
    const map = new Map()
    tiles.forEach((tile) => map.set(tile.id, isFreeTile(tile, tiles)))
    return map
  }, [tiles])

  const sortedTiles = useMemo(
    () => [...tiles].sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x),
    [tiles],
  )

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(''), 1600)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (status === 'playing' && tiles.length > 0) {
      saveOrganizeProgress(tiles)
      return
    }
    clearOrganizeSave()
  }, [tiles, status])

  function restart() {
    setTiles(createFreshTiles())
    setSelectedId(null)
    setPaused(false)
    setStatus('playing')
    setToast('')
  }

  function applyTiles(nextTiles) {
    const playable = ensureOrganizePlayable(nextTiles, ORGANIZE_TYPES)
    setTiles(playable.tiles)
    if (playable.refreshed) setToast('没有可消除的物品，已刷新')
    if (playable.tiles.length === 0) setStatus('win')
  }

  function handleTileClick(tile) {
    if (status !== 'playing' || paused) return
    if (!freeMap.get(tile.id)) return

    if (selectedId == null) {
      setSelectedId(tile.id)
      return
    }

    if (selectedId === tile.id) {
      setSelectedId(null)
      return
    }

    const first = tiles.find((item) => item.id === selectedId)
    if (!first || first.type !== tile.type) {
      setSelectedId(tile.id)
      return
    }

    const nextTiles = tiles.filter((item) => item.id !== first.id && item.id !== tile.id)
    setSelectedId(null)
    applyTiles(nextTiles)
  }

  return (
    <div className="screen organize-screen">
      <header className="game-top organize-top">
        <button className="round-btn" onClick={onBack} aria-label="返回">‹</button>
        <div className="remain-banner">剩余待整理物品: {remaining}</div>
        <button className="round-btn" onClick={() => setPaused(true)} aria-label="暂停">Ⅱ</button>
      </header>

      <div className="organize-board">
        {sortedTiles.map((tile) => {
          const free = freeMap.get(tile.id)
          const selected = selectedId === tile.id
          return (
            <button
              key={tile.id}
              className={`org-tile ${free ? 'free' : 'locked'} ${selected ? 'selected' : ''}`}
              style={{
                left: `${tile.x * 12.2 + 1.2}%`,
                top: `${tile.y * 9.4 + 1}%`,
                zIndex: 10 + tile.z * 20 + Math.round(tile.y),
                transform: `translate(${tile.z * -2}px, ${tile.z * -3}px)`,
              }}
              onClick={() => handleTileClick(tile)}
              disabled={!free}
            >
              <span className="org-face">
                <ItemIcon type={tile.type} />
              </span>
            </button>
          )
        })}
      </div>

      <footer className="game-bottom">
        <button className="ghost-btn" onClick={() => setShowRules(true)}>玩法攻略</button>
        <button className="ghost-btn" onClick={restart}>重开</button>
        <span className="bottom-note">共 {ORGANIZE_TOTAL} 件</span>
      </footer>

      {toast && <div className="toast">{toast}</div>}

      {paused && status === 'playing' && (
        <div className="modal-mask">
          <div className="modal-card">
            <h2>已暂停</h2>
            <p>当前进度已保留，可继续整理剩余物品。</p>
            <button className="primary-btn" onClick={() => setPaused(false)}>继续理物</button>
            <button className="ghost-btn wide" onClick={onBack}>返回首页</button>
          </div>
        </div>
      )}

      {status === 'win' && (
        <div className="modal-mask">
          <div className="modal-card">
            <h2>理物完成</h2>
            <p>120 件物品都已整理完毕。</p>
            <button className="primary-btn" onClick={restart}>再来一局</button>
            <button className="ghost-btn wide" onClick={onBack}>返回首页</button>
          </div>
        </div>
      )}

      {showRules && <RulesModal mode="organize" onClose={() => setShowRules(false)} />}
    </div>
  )
}
