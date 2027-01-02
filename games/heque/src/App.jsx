import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import TileFace from './TileFace.jsx'
import {
  DISCARD_LIMIT,
  HAND_LIMIT,
  KIND_MAP,
  LAYOUT_BOUNDS,
  SAVE_KEY,
  TILE_H,
  TILE_W,
  clickTile,
  createNewGame,
  findDrawMove,
  isTileLit,
  isWon,
  parseSavedState,
  pickRoundCount,
  remainingTiles,
  resetSameLayout,
  serializeState,
  useDiscard,
  useDraw,
  useShuffle,
} from './logic.js'

const FLY_MS = 300
const MELT_MS = 460
const BANNER_MS = 760

let fxSeq = 0

function loadSavedGame() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY)
    const parsed = parseSavedState(raw)
    if (parsed && remainingTiles(parsed) > 0) return parsed
  } catch {
    /* 忽略存储读取失败 */
  }
  return null
}

function saveGame(state) {
  try {
    window.localStorage.setItem(SAVE_KEY, serializeState(state))
  } catch {
    /* 忽略存储写入失败 */
  }
}

function makeNewGame() {
  return createNewGame({ count: pickRoundCount() })
}

// 配对提示里展示的三张牌；顺牌按数字从小到大排列
function meldBannerKinds(match) {
  const kinds = (match.tiles || []).map((t) => t.kind)
  if (match.type === 'sequence') {
    return kinds.slice().sort((a, b) => (KIND_MAP[a]?.rank || 0) - (KIND_MAP[b]?.rank || 0))
  }
  return kinds
}

function BoardTile({ tile, lit, onClick }) {
  const { minX, minY, width, height } = LAYOUT_BOUNDS
  const style = {
    left: `${((tile.x - minX) / width) * 100}%`,
    top: `${((tile.y - minY) / height) * 100}%`,
    width: `${(TILE_W / width) * 100}%`,
    height: `${(TILE_H / height) * 100}%`,
    zIndex: 10 + tile.layer * 100,
  }
  return (
    <button
      type="button"
      className={`tile board-tile${lit ? ' lit' : ' dim'}`}
      style={style}
      data-board-id={tile.id}
      data-layer={tile.layer}
      data-lit={lit ? '1' : '0'}
      disabled={!lit}
      onClick={(event) => onClick(event, tile)}
      aria-label={lit ? '取走这张麻将' : '这张麻将还被压着'}
    >
      <TileFace kind={tile.kind} />
    </button>
  )
}

function FlyingTile({ item }) {
  if (item.mode === 'melt') {
    return (
      <div
        className="tile flying-tile melt-tile"
        style={{
          left: item.rect.left,
          top: item.rect.top,
          width: item.rect.width,
          height: item.rect.height,
        }}
      >
        <TileFace kind={item.kind} />
      </div>
    )
  }
  return (
    <div
      className="tile flying-tile"
      style={{
        left: item.rect.left,
        top: item.rect.top,
        width: item.rect.width,
        height: item.rect.height,
        '--dx': `${item.dx}px`,
        '--dy': `${item.dy}px`,
        '--sc': item.scale,
      }}
    >
      <TileFace kind={item.kind} />
    </div>
  )
}

export default function App() {
  const [game, setGame] = useState(() => loadSavedGame())
  const [screen, setScreen] = useState('home')
  const [modal, setModal] = useState(null)
  const [toast, setToast] = useState(null)
  const [banner, setBanner] = useState(null)
  const [flying, setFlying] = useState([])
  const [shuffling, setShuffling] = useState(false)
  const [winInfo, setWinInfo] = useState(null)

  const gameRef = useRef(game)
  const modalRef = useRef(modal)
  const flyingRef = useRef(flying)
  modalRef.current = modal
  flyingRef.current = flying

  const handZoneRef = useRef(null)
  const discardZoneRef = useRef(null)
  const toastTimer = useRef(0)
  const bannerTimer = useRef(0)
  const shimmerTimer = useRef(0)
  const bannerQueue = useRef([])
  const bannerBusy = useRef(false)
  const timers = useRef(new Set())

  const later = useCallback((fn, ms) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id)
      fn()
    }, ms)
    timers.current.add(id)
    return id
  }, [])

  useEffect(
    () => () => {
      for (const id of timers.current) window.clearTimeout(id)
      timers.current.clear()
      window.clearTimeout(toastTimer.current)
      window.clearTimeout(bannerTimer.current)
      window.clearTimeout(shimmerTimer.current)
    },
    [],
  )

  const commit = useCallback((next) => {
    gameRef.current = next
    setGame(next)
    saveGame(next)
  }, [])

  const showToast = useCallback(
    (text) => {
      setToast(text)
      window.clearTimeout(toastTimer.current)
      toastTimer.current = window.setTimeout(() => setToast(null), 1700)
    },
    [],
  )

  const pumpBanner = useCallback(() => {
    if (bannerBusy.current) return
    const next = bannerQueue.current.shift()
    if (!next) {
      setBanner(null)
      return
    }
    bannerBusy.current = true
    setBanner({ type: next.type, kinds: next.kinds, key: ++fxSeq })
    bannerTimer.current = window.setTimeout(() => {
      bannerBusy.current = false
      pumpBanner()
    }, BANNER_MS)
  }, [])

  const showMelds = useCallback(
    (matches) => {
      if (!matches || !matches.length) return
      for (const match of matches) {
        bannerQueue.current.push({ type: match.type, kinds: meldBannerKinds(match) })
      }
      pumpBanner()
    },
    [pumpBanner],
  )

  const pushFlying = useCallback(
    (items) => {
      if (!items.length) return
      const withKeys = items.map((item) => ({ ...item, key: ++fxSeq }))
      setFlying((prev) => [...prev, ...withKeys])
      const duration = items.some((item) => item.mode === 'melt') ? MELT_MS : FLY_MS
      later(() => {
        setFlying((prev) => prev.filter((f) => !withKeys.some((n) => n.key === f.key)))
      }, duration + 80)
    },
    [later],
  )

  const zoneRect = (zone) => {
    const el = zone?.current
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { left: r.left, top: r.top, width: r.width, height: r.height }
  }

  const flyToHand = useCallback(
    (fromRect, kind, targetIndex = null) => {
      const zone = zoneRect(handZoneRef)
      if (!zone || !fromRect) return
      // 目标位置：手牌区里这张牌将要放入的那个格子，而不是整个手牌区的中点
      let target = null
      if (targetIndex != null) {
        const slot = handZoneRef.current?.querySelector(`[data-hand-slot="${targetIndex}"]`)
        if (slot) {
          const r = slot.getBoundingClientRect()
          target = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, width: r.width }
        }
      }
      if (!target) {
        const targetW = Math.min(zone.height * 0.72, 54)
        target = {
          cx: zone.left + zone.width / 2,
          cy: zone.top + zone.height / 2,
          width: targetW,
        }
      }
      const dx = target.cx - (fromRect.left + fromRect.width / 2)
      const dy = target.cy - (fromRect.top + fromRect.height / 2)
      pushFlying([
        {
          mode: 'fly',
          kind,
          rect: fromRect,
          dx,
          dy,
          scale: target.width / fromRect.width,
        },
      ])
    },
    [pushFlying],
  )

  const collectMeltRects = (matches) => {
    const items = []
    for (const match of matches || []) {
      for (const tile of match.tiles) {
        const el = handZoneRef.current?.querySelector(`[data-hand-id="${tile.id}"]`)
        if (!el) continue
        const r = el.getBoundingClientRect()
        items.push({
          mode: 'melt',
          kind: tile.kind,
          rect: { left: r.left, top: r.top, width: r.width, height: r.height },
        })
      }
    }
    return items
  }

  const finishIfWon = useCallback(
    (nextState, matches) => {
      if (!isWon(nextState)) {
        commit(nextState)
        showMelds(matches)
        return
      }
      const total = nextState.total
      const fresh = makeNewGame()
      commit(fresh)
      setWinInfo({ total })
      setModal('win')
      showMelds(matches)
    },
    [commit, showMelds],
  )

  const handleBoardClick = useCallback(
    (event, tile) => {
      if (modalRef.current) return
      const current = gameRef.current
      if (!current) return
      const rect = event.currentTarget.getBoundingClientRect()
      const targetIndex = current.hand.length
      const res = clickTile(current, 'board', tile.id)
      if (!res.ok) {
        showToast(res.error)
        return
      }
      const melts = collectMeltRects(res.matches)
      flyToHand(
        { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        tile.kind,
        targetIndex,
      )
      if (melts.length) pushFlying(melts)
      finishIfWon(res.state, res.matches)
    },
    [finishIfWon, flyToHand, pushFlying, showToast],
  )

  const handleDiscardTileClick = useCallback(
    (event, tile) => {
      if (modalRef.current) return
      const current = gameRef.current
      if (!current) return
      const rect = event.currentTarget.getBoundingClientRect()
      const targetIndex = current.hand.length
      const res = clickTile(current, 'discard', tile.id)
      if (!res.ok) {
        showToast(res.error)
        return
      }
      const melts = collectMeltRects(res.matches)
      flyToHand(
        { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        tile.kind,
        targetIndex,
      )
      if (melts.length) pushFlying(melts)
      finishIfWon(res.state, res.matches)
    },
    [finishIfWon, flyToHand, pushFlying, showToast],
  )

  const handleDiscardItem = useCallback(() => {
    if (modalRef.current) return
    const current = gameRef.current
    if (!current) return
    if (!current.items.discard) {
      showToast('本局舍牌已用过')
      return
    }
    if (!current.hand.length) {
      showToast('手牌区没有牌')
      return
    }
    const handEls = [...(handZoneRef.current?.querySelectorAll('[data-hand-id]') || [])]
    const discardSlots = [...(discardZoneRef.current?.querySelectorAll('[data-discard-slot]') || [])]
    const items = current.hand.map((tile, index) => {
      const from = handEls[index]?.getBoundingClientRect()
      const slot = discardSlots[index]?.getBoundingClientRect()
      if (!from || !slot) return null
      const target = {
        left: slot.left + (slot.width - from.width) / 2,
        top: slot.top + (slot.height - from.height) / 2,
        width: from.width,
        height: from.height,
      }
      return {
        mode: 'fly',
        kind: tile.kind,
        rect: { left: from.left, top: from.top, width: from.width, height: from.height },
        dx: target.left - from.left,
        dy: target.top - from.top,
        scale: 1,
      }
    }).filter(Boolean)
    const res = useDiscard(current)
    if (!res.ok) {
      showToast(res.error)
      return
    }
    pushFlying(items)
    commit(res.state)
  }, [commit, pushFlying, showToast])

  const handleShuffle = useCallback(() => {
    if (modalRef.current) return
    const current = gameRef.current
    if (!current) return
    if (!current.items.shuffle) {
      showToast('本局洗牌已用过')
      return
    }
    if (!current.board.length) {
      showToast('牌桌上没有可洗的牌')
      return
    }
    const res = useShuffle(current)
    if (!res.ok) {
      showToast(res.error)
      return
    }
    commit(res.state)
    setShuffling(true)
    window.clearTimeout(shimmerTimer.current)
    shimmerTimer.current = window.setTimeout(() => setShuffling(false), 520)
    showToast('已重新洗牌')
  }, [commit, showToast])

  const drawMove = useMemo(
    () => (game && game.items.draw ? findDrawMove(game) : null),
    [game],
  )

  const handleDraw = useCallback(() => {
    if (modalRef.current) return
    const current = gameRef.current
    if (!current) return
    if (!current.items.draw) {
      showToast('本局摸牌已用过')
      return
    }
    const move = findDrawMove(current)
    if (!move) {
      showToast('手牌里没有两张能补成顺牌或刻牌的牌')
      return
    }
    const el = document.querySelector(`[data-board-id="${move.tileId}"]`)
    const rect = el?.getBoundingClientRect()
    const res = useDraw(current)
    if (!res.ok) {
      showToast(res.error)
      return
    }
    const melts = collectMeltRects(res.matches)
    if (rect) {
      const targetIndex = Math.min(current.hand.length, HAND_LIMIT - 1)
      flyToHand(
        { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        res.drawn.kind,
        targetIndex,
      )
    }
    if (melts.length) pushFlying(melts)
    finishIfWon(res.state, res.matches)
  }, [finishIfWon, flyToHand, pushFlying, showToast])

  const handleStart = useCallback(() => {
    const current = gameRef.current
    if (current && remainingTiles(current) > 0) {
      setScreen('game')
      return
    }
    const fresh = makeNewGame()
    commit(fresh)
    setScreen('game')
  }, [commit])

  const handleResetSame = useCallback(() => {
    const current = gameRef.current
    if (!current) return
    commit(resetSameLayout(current))
    setModal(null)
    showToast('已恢复初始布局')
  }, [commit, showToast])

  const handleResetRandom = useCallback(() => {
    commit(makeNewGame())
    setModal(null)
    showToast('已重新随机生成')
  }, [commit, showToast])

  const handleSettleNewRound = useCallback(() => {
    commit(makeNewGame())
    setModal(null)
    setWinInfo(null)
  }, [commit])

  const handleWinNext = useCallback(() => {
    setModal(null)
    setWinInfo(null)
  }, [])

  const handleBackHome = useCallback(() => {
    setModal(null)
    setWinInfo(null)
    setScreen('home')
  }, [])

  const remaining = game ? remainingTiles(game) : 0
  const cleared = game ? Math.max(0, game.total - remaining) : 0
  const handFull = game ? game.hand.length >= HAND_LIMIT : false
  const canDiscard = Boolean(game && game.items.discard && game.hand.length > 0)
  const canShuffle = Boolean(game && game.items.shuffle && game.board.length > 0)
  const canDraw = Boolean(game && game.items.draw && drawMove)
  const hasSaved = Boolean(game && remaining > 0)

  const onBoardClick = handleBoardClick
  const onDiscardClick = handleDiscardTileClick

  return (
    <div className="app">
      {screen === 'home' && (
        <main className="home">
          <div className="home-panel">
            <div className="home-emblem" aria-hidden="true">
              <span className="emblem-tile">雀</span>
            </div>
            <h1 className="home-title">合雀牌</h1>
            <p className="home-sub">点击亮起的麻将，凑成顺牌或刻牌，三张一组消除，清空全部雀牌即通关。</p>
            <div className="home-actions">
              <button type="button" className="primary-btn" onClick={handleStart}>
                开始游戏
              </button>
              <button type="button" className="ghost-btn" onClick={() => setModal('rules')}>
                玩法规则
              </button>
            </div>
            {hasSaved && (
              <p className="home-save-hint">已自动保存进度，点击“开始游戏”继续上一局。</p>
            )}
            <a className="home-back" href="../../">
              ← 返回合辑
            </a>
          </div>
        </main>
      )}

      {screen === 'game' && game && (
        <main className="game">
          <header className="topbar">
            <button type="button" className="tool-link" onClick={() => setModal('rules')}>
              玩法规则
            </button>
            <div className="remain-pill" data-remaining={remaining}>
              剩余雀牌数量：<strong>{remaining}</strong>
            </div>
            <div className="top-actions">
              <button type="button" className="tool-link" onClick={() => setModal('settle')}>
                结算
              </button>
              <button type="button" className="tool-link" onClick={() => setModal('reset')}>
                重置
              </button>
            </div>
          </header>

          <section className={`board-wrap${shuffling ? ' shuffling' : ''}`} aria-label="牌桌">
            <div className="board">
              {game.board.map((tile) => (
                <BoardTile
                  key={tile.id}
                  tile={tile}
                  lit={isTileLit(game.board, tile)}
                  onClick={onBoardClick}
                />
              ))}
            </div>
          </section>

          <section className="tray">
            <div className="tray-row">
              <span className="tray-label">舍牌区</span>
              <div className="slots discard-slots" ref={discardZoneRef}>
                {Array.from({ length: DISCARD_LIMIT }).map((_, i) => {
                  const tile = game.discard[i]
                  return (
                    <div className="slot" key={i} data-discard-slot={i}>
                      {tile && (
                        <button
                          type="button"
                          className="tile slot-tile discard-tile"
                          data-discard-id={tile.id}
                          onClick={(event) => onDiscardClick(event, tile)}
                          disabled={handFull}
                          aria-label="取回这张舍牌"
                        >
                          <TileFace kind={tile.kind} />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
            <div className="tray-row">
              <span className="tray-label">手牌区</span>
              <div
                className={`slots hand-slots${handFull ? ' full' : ''}`}
                ref={handZoneRef}
              >
                {Array.from({ length: HAND_LIMIT }).map((_, i) => {
                  const tile = game.hand[i]
                  return (
                    <div className="slot" key={i} data-hand-slot={i}>
                      {tile && (
                        <div
                          className="tile slot-tile hand-tile"
                          data-hand-id={tile.id}
                          style={{ width: '100%', height: '100%' }}
                        >
                          <TileFace kind={tile.kind} />
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </section>

          <section className="tools" aria-label="道具">
            <button
              type="button"
              className={`prop-btn${canDiscard ? '' : ' used'}`}
              onClick={handleDiscardItem}
              aria-disabled={!canDiscard}
            >
              <span className="prop-icon">舍</span>
              <span className="prop-name">舍牌</span>
              <span className="prop-count">{game.items.discard ? 1 : 0}</span>
            </button>
            <button
              type="button"
              className={`prop-btn${canShuffle ? '' : ' used'}`}
              onClick={handleShuffle}
              aria-disabled={!canShuffle}
            >
              <span className="prop-icon">洗</span>
              <span className="prop-name">洗牌</span>
              <span className="prop-count">{game.items.shuffle ? 1 : 0}</span>
            </button>
            <button
              type="button"
              className={`prop-btn${canDraw ? '' : ' used'}`}
              onClick={handleDraw}
              aria-disabled={!canDraw}
              data-draw-ready={canDraw ? '1' : '0'}
            >
              <span className="prop-icon">摸</span>
              <span className="prop-name">摸牌</span>
              <span className="prop-count">{game.items.draw ? 1 : 0}</span>
            </button>
          </section>
        </main>
      )}

      {banner && (
        <div className="meld-banner" key={banner.key} role="status" aria-live="polite">
          <div className={`meld-pill ${banner.type}`}>
            <span className={`meld-word ${banner.type}`}>
              {banner.type === 'sequence' ? '顺牌' : '刻牌'}
            </span>
            {banner.kinds && banner.kinds.length > 0 && (
              <span className="meld-tiles" aria-hidden="true">
                {banner.kinds.map((kind, index) => (
                  <span className="meld-tile" key={index}>
                    <TileFace kind={kind} />
                  </span>
                ))}
              </span>
            )}
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}

      <div className="fly-layer" aria-hidden="true">
        {flying.map((item) => (
          <FlyingTile key={item.key} item={item} />
        ))}
      </div>

      {modal === 'rules' && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal rules-modal" onClick={(e) => e.stopPropagation()}>
            <h2>玩法规则</h2>
            <ul>
              <li>牌桌是多层堆叠的麻将，只有上方没有任何麻将压着的牌才会亮起；点击亮起的麻将，它会飞入下方手牌区。</li>
              <li>手牌区和舍牌区各有 7 个位置，手牌满 7 张时不能再取牌。</li>
              <li>手牌里凑成 3 张可以配对的牌会自动消除：同花色数字连续的 3 张是「顺牌」；完全相同的 3 张是「刻牌」。字牌没有数字，只能按刻牌配对。</li>
              <li>剩余雀牌数量统计牌桌、手牌区和舍牌区里所有还没消除的麻将；全部消除即通关，并自动开始新的一局。</li>
              <li>舍牌：把当前手牌区的牌全部移入舍牌区；舍牌区里的牌和亮起的牌一样，可以点击回到手牌区。</li>
              <li>洗牌：重新分配牌桌上剩余麻将的牌面，保持原本的堆叠结构和手牌、舍牌不变，并保证仍有解。</li>
              <li>摸牌：手牌里必须已有两张可以补成一组顺牌或刻牌的牌；使用后从牌桌取来所需的那张，无视明暗直接完成配对消除。</li>
              <li>舍牌、洗牌、摸牌每局各限一次。手牌 7 张且没有可配对时不能再点牌，但可以使用道具、重置或结算。</li>
              <li>重置次数不限，可选择恢复同一初始布局或重新随机生成，三种道具都会恢复为各 1 次。进度会自动保存。</li>
            </ul>
            <div className="modal-actions">
              <button type="button" className="primary-btn" onClick={() => setModal(null)}>
                知道了
              </button>
            </div>
          </div>
        </div>
      )}

      {modal === 'reset' && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>重置本局</h2>
            <p className="modal-desc">重置后手牌区、舍牌区清空，舍牌 / 洗牌 / 摸牌恢复为各 1 次。</p>
            <div className="modal-actions column">
              <button type="button" className="primary-btn" onClick={handleResetSame}>
                恢复初始布局
              </button>
              <button type="button" className="ghost-btn" onClick={handleResetRandom}>
                重新随机生成
              </button>
              <button type="button" className="text-btn" onClick={() => setModal(null)}>
                取消
              </button>
            </div>
          </div>
        </div>
      )}

      {modal === 'settle' && game && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>本局结算</h2>
            <div className="settle-stats">
              <div>
                <span>已消除</span>
                <strong>
                  {cleared} / {game.total}
                </strong>
              </div>
              <div>
                <span>剩余雀牌</span>
                <strong>{remaining}</strong>
              </div>
            </div>
            <p className="modal-desc">
              {remaining === 0 ? '全部消除，已通关！' : '本局尚未通关，可以再来一局或返回开始界面。'}
            </p>
            <div className="modal-actions column">
              <button type="button" className="primary-btn" onClick={handleSettleNewRound}>
                再来一局
              </button>
              <button type="button" className="ghost-btn" onClick={handleBackHome}>
                返回开始界面
              </button>
              <button type="button" className="text-btn" onClick={() => setModal(null)}>
                继续本局
              </button>
            </div>
          </div>
        </div>
      )}

      {modal === 'win' && (
        <div className="modal-backdrop win-backdrop">
          <div className="modal win-modal">
            <div className="win-emblem" aria-hidden="true">
              胜
            </div>
            <h2>通关！</h2>
            <p className="modal-desc">
              {winInfo ? `已消除全部 ${winInfo.total} 张雀牌，` : '已消除全部雀牌，'}
              已为你随机生成了新的一局。
            </p>
            <div className="modal-actions column">
              <button type="button" className="primary-btn" onClick={handleWinNext}>
                再来一局
              </button>
              <button type="button" className="ghost-btn" onClick={handleBackHome}>
                返回开始界面
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
