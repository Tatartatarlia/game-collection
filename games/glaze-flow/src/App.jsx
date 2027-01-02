import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  COLORS,
  COLOR_MAP,
  COLS,
  ROWS,
  SAVE_KEY,
  cellRowCol,
  componentAt,
  createRound,
  findHint,
  isSolved,
  makeInitialState,
  parseSavedState,
  performMove,
  resetRound,
  serializeState,
} from './logic.js'

const WAVE_CELL_MS = 320
const WAVE_DELAY_MS = 52
const WAVE_SETTLE_MS = 260

let waveSeq = 0

function loadSavedGame() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY)
    return parseSavedState(raw)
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

function makeNewRound(level, carry = {}) {
  const round = createRound()
  return makeInitialState(round, level, carry.selected ?? 1, Boolean(carry.showNumbers))
}

function colorName(id) {
  return COLOR_MAP[id] ? `${COLOR_MAP[id].name}色` : ''
}

export default function App() {
  const [game, setGame] = useState(() => loadSavedGame())
  const [screen, setScreen] = useState('home')
  const [modal, setModal] = useState(null)
  const [toast, setToast] = useState(null)
  const [wave, setWave] = useState(null)
  const [hint, setHint] = useState(null)
  const [note, setNote] = useState('')
  const [winInfo, setWinInfo] = useState(null)

  const gameRef = useRef(game)
  const modalRef = useRef(modal)
  const resolvingRef = useRef(false)
  modalRef.current = modal

  const toastTimer = useRef(0)
  const waveTimer = useRef(0)
  const resultTimer = useRef(0)

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current)
      window.clearTimeout(waveTimer.current)
      window.clearTimeout(resultTimer.current)
    },
    [],
  )

  const showToast = useCallback((text) => {
    setToast(text)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 1700)
  }, [])

  const commit = useCallback((next) => {
    gameRef.current = next
    setGame(next)
    saveGame(next)
  }, [])

  // 以被点击色块为中心，按几何距离向四周依次扩散变色
  const startWave = useCallback((affected, prevBoard, originIndex, color) => {
    window.clearTimeout(waveTimer.current)
    if (!affected || !affected.length) {
      setWave(null)
      return 0
    }
    const origin = cellRowCol(originIndex)
    const cells = affected.map((index) => {
      const pos = cellRowCol(index)
      const dist = Math.hypot(pos.row - origin.row, pos.col - origin.col)
      return {
        index,
        from: prevBoard[index],
        to: color,
        delay: Math.min(dist, 9) * WAVE_DELAY_MS,
      }
    })
    const maxDelay = Math.max(...cells.map((cell) => cell.delay))
    const duration = maxDelay + WAVE_CELL_MS
    setWave({ key: ++waveSeq, originIndex, color, cells, duration })
    waveTimer.current = window.setTimeout(() => setWave(null), duration + 60)
    return duration
  }, [])

  const clearTransient = useCallback(() => {
    window.clearTimeout(waveTimer.current)
    setWave(null)
    setHint(null)
    setNote('')
  }, [])

  const handleCellClick = useCallback(
    (index) => {
      if (modalRef.current || resolvingRef.current) return
      const current = gameRef.current
      if (!current) return
      if (isSolved(current.board, current.target)) return
      if (current.steps <= 0) {
        showToast('步数已用完，请重玩本关或返回')
        return
      }
      const color = current.selected
      if (current.board[index] === color) {
        showToast(`这块已经是${colorName(color)}了，换一种颜色试试`)
        return
      }
      const prevBoard = current.board
      const res = performMove(current, index, color)
      if (!res.ok) {
        if (res.reason === '步数已用完') showToast('步数已用完，请重玩本关或返回')
        return
      }
      setHint(null)
      setNote('')
      const duration = startWave(res.affected, prevBoard, index, color)

      if (res.won) {
        resolvingRef.current = true
        commit(res.state)
        const completed = current
        const stepsUsed = completed.initialSteps - res.state.steps
        window.clearTimeout(resultTimer.current)
        resultTimer.current = window.setTimeout(() => {
          window.clearTimeout(waveTimer.current)
          setWave(null)
          const next = makeNewRound(completed.level + 1, completed)
          commit(next)
          setWinInfo({ level: completed.level, stepsUsed })
          setModal('win')
          resolvingRef.current = false
        }, duration + WAVE_SETTLE_MS)
        return
      }

      commit(res.state)

      if (res.failed) {
        resolvingRef.current = true
        window.clearTimeout(resultTimer.current)
        resultTimer.current = window.setTimeout(() => {
          setModal('fail')
          resolvingRef.current = false
        }, duration + WAVE_SETTLE_MS)
      }
    },
    [commit, showToast, startWave],
  )

  const handleSelectColor = useCallback(
    (id) => {
      if (modalRef.current || resolvingRef.current) return
      const current = gameRef.current
      if (!current || current.selected === id) return
      commit({ ...current, selected: id })
      setHint((prev) => (prev && prev.color !== id ? null : prev))
    },
    [commit],
  )

  const handleToggleNumbers = useCallback(() => {
    if (modalRef.current || resolvingRef.current) return
    const current = gameRef.current
    if (!current) return
    commit({ ...current, showNumbers: !current.showNumbers })
  }, [commit])

  const handleHint = useCallback(() => {
    if (modalRef.current || resolvingRef.current) return
    const current = gameRef.current
    if (!current) return
    if (isSolved(current.board, current.target)) return
    if (current.steps <= 0) {
      setHint(null)
      setNote('本局已无法在剩余步数内完成，可点击重置')
      return
    }
    const move = findHint(current)
    if (!move) {
      setHint(null)
      setNote('本局已无法在剩余步数内完成，可点击重置')
      showToast('本局已无法在剩余步数内完成，可点击重置')
      return
    }
    setNote('')
    setHint({
      index: move.index,
      color: move.color,
      cells: componentAt(current.board, move.index),
    })
  }, [showToast])

  const handleReset = useCallback(() => {
    if (modalRef.current || resolvingRef.current) return
    const current = gameRef.current
    if (!current) return
    clearTransient()
    commit(resetRound(current))
    showToast('已重置本关')
  }, [clearTransient, commit, showToast])

  const handleStart = useCallback(() => {
    const current = gameRef.current
    clearTransient()
    setModal(null)
    setWinInfo(null)
    if (current) {
      if (isSolved(current.board, current.target)) {
        commit(makeNewRound(current.level + 1, current))
      } else if (current.steps <= 0) {
        setModal('fail')
      }
      setScreen('game')
      return
    }
    commit(makeNewRound(1))
    setScreen('game')
  }, [clearTransient, commit])

  const handleWinAgain = useCallback(() => {
    setModal(null)
    setWinInfo(null)
  }, [])

  const handleRetry = useCallback(() => {
    const current = gameRef.current
    if (!current) return
    clearTransient()
    setModal(null)
    commit(resetRound(current))
    showToast('已重玩本关')
  }, [clearTransient, commit, showToast])

  const handleBackHome = useCallback(() => {
    if (resolvingRef.current) return
    window.clearTimeout(resultTimer.current)
    resolvingRef.current = false
    clearTransient()
    setModal(null)
    setWinInfo(null)
    setScreen('home')
  }, [clearTransient])

  const waveMap = useMemo(() => {
    const map = new Map()
    if (wave) {
      for (const cell of wave.cells) map.set(cell.index, cell)
    }
    return map
  }, [wave])

  const hintCells = useMemo(() => new Set(hint ? hint.cells : []), [hint])

  const hintLine = useMemo(() => {
    if (note) return note
    if (!hint || !game) return ''
    if (game.selected === hint.color) return '提示：点击高亮的色块'
    return `提示：选择「${colorName(hint.color)}」，点击高亮的色块`
  }, [game, hint, note])

  const hasSaved = Boolean(game)
  const showNumbers = Boolean(game && game.showNumbers)
  const selected = game ? game.selected : 1
  const target = game ? COLOR_MAP[game.target] : null
  const originPos = wave ? cellRowCol(wave.originIndex) : null

  return (
    <div className="app" data-screen={screen} data-modal={modal || ''}>
      {screen === 'home' && (
        <main className="home">
          <div className="home-panel">
            <div className="home-emblem" aria-hidden="true">
              <div className="emblem-glaze">
                <span>釉</span>
              </div>
            </div>
            <h1 className="home-title">釉色流转</h1>
            <p className="home-sub">
              选择颜色，点击色块，让相连的同色区域一起流转成新颜色，在步数用尽前把整块棋盘调成目标颜色。
            </p>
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

      {screen === 'game' && game && target && (
        <main className="game">
          <header className="topbar">
            <button type="button" className="icon-btn" onClick={handleBackHome} aria-label="返回开始界面">
              ‹
            </button>
            <h1>釉色流转</h1>
            <button
              type="button"
              className="icon-btn help-btn"
              onClick={() => setModal('rules')}
              aria-label="玩法规则"
            >
              ?
            </button>
          </header>

          <section className="game-head">
            <div className="level-row">
              <span className="level-name" data-level={game.level}>
                第 {game.level} 关
              </span>
            </div>
            <p className="target-line">
              将所有颜色调配成【
              <strong style={{ color: target.dark }} data-target={game.target}>
                {target.name}色{showNumbers ? ` · 编号${game.target}` : ''}
              </strong>
              】
            </p>
            <p className={`hint-line${note ? ' warn' : ''}`} data-hint-line>
              {hintLine}
            </p>
          </section>

          <section className="board-wrap" aria-label="釉色棋盘">
            <div className={`board${wave ? ' waving' : ''}`}>
              {game.board.map((actual, index) => {
                const pos = cellRowCol(index)
                const moved = waveMap.get(index)
                const colorId = moved ? moved.from : actual
                const color = COLOR_MAP[colorId]
                const isHint = hintCells.has(index)
                return (
                  <button
                    type="button"
                    key={index}
                    className={`cell${isHint ? ' hint-cell' : ''}`}
                    style={{
                      '--base': color.hex,
                      '--light': color.light,
                      '--dark': color.dark,
                    }}
                    data-cell={index}
                    data-row={pos.row}
                    data-col={pos.col}
                    data-color={colorId}
                    onClick={() => handleCellClick(index)}
                    aria-label={`第${pos.row + 1}行第${pos.col + 1}列，${colorName(colorId)}${
                      isHint ? '，建议点击' : ''
                    }`}
                  >
                    {moved && (
                      <span
                        className="cell-wave"
                        style={{
                          '--wl': COLOR_MAP[moved.to].light,
                          '--wb': COLOR_MAP[moved.to].hex,
                          '--wd': COLOR_MAP[moved.to].dark,
                          '--delay': `${moved.delay}ms`,
                          '--dur': `${WAVE_CELL_MS}ms`,
                        }}
                      />
                    )}
                    <span className="cell-gloss" aria-hidden="true" />
                    {showNumbers && (
                      <span className="cell-num" aria-hidden="true">
                        {colorId}
                      </span>
                    )}
                    {isHint && <span className="cell-hint" aria-hidden="true" />}
                  </button>
                )
              })}
              {wave && originPos && (
                <span
                  key={wave.key}
                  className="wave-ring"
                  aria-hidden="true"
                  style={{
                    left: `${((originPos.col + 0.5) / COLS) * 100}%`,
                    top: `${((originPos.row + 0.5) / ROWS) * 100}%`,
                    '--ring-dur': `${wave.duration}ms`,
                    '--ring-color': COLOR_MAP[wave.color]?.light || '#fff',
                  }}
                />
              )}
            </div>
          </section>

          <section className="controls">
            <span className="steps">
              剩余步数：<strong data-steps>{game.steps}</strong>
            </span>
            <div className="ctrl-btns">
              <button
                type="button"
                id="hint-btn"
                className={`ctrl-btn${hint ? ' active' : ''}`}
                onClick={handleHint}
              >
                提示
              </button>
              <button
                type="button"
                id="numbers-btn"
                className={`ctrl-btn${showNumbers ? ' active' : ''}`}
                onClick={handleToggleNumbers}
              >
                {showNumbers ? '隐藏颜色编号' : '显示颜色编号'}
              </button>
              <button type="button" id="reset-btn" className="ctrl-btn" onClick={handleReset}>
                重置
              </button>
            </div>
          </section>

          <section className="palette" aria-label="调色盘">
            {COLORS.map((color) => (
              <button
                type="button"
                key={color.id}
                className={`palette-btn${selected === color.id ? ' selected' : ''}${
                  hint && hint.color === color.id ? ' hint' : ''
                }`}
                style={{
                  '--base': color.hex,
                  '--light': color.light,
                  '--dark': color.dark,
                }}
                data-palette={color.id}
                onClick={() => handleSelectColor(color.id)}
                aria-label={`选择${color.name}色`}
                aria-pressed={selected === color.id}
              >
                {selected === color.id && <span className="palette-mark" aria-hidden="true" />}
                <span className="palette-orb" aria-hidden="true">
                  {showNumbers ? color.id : ''}
                </span>
                <span className="palette-name">{color.name}</span>
              </button>
            ))}
          </section>
        </main>
      )}

      {toast && <div className="toast">{toast}</div>}

      {modal === 'rules' && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal rules-modal" onClick={(event) => event.stopPropagation()}>
            <h2>玩法规则</h2>
            <ul>
              <li>先在底部选择一个颜色，再点击棋盘上的色块，把它转化为所选颜色。</li>
              <li>被点击色块周围上下左右相连的同色色块会一起变色；斜角不相连。</li>
              <li>每次有效变色消耗 1 步；选择与色块相同的颜色不会变色，也不扣步数。</li>
              <li>在剩余步数用尽前，把全部色块变成目标颜色即通关。</li>
              <li>颜色编号：显示或隐藏色块和色盘上的编号（蓝 1、红 2、黄 3、绿 4），方便辨认颜色，不影响游戏。</li>
              <li>提示：给出当前一步的建议，不消耗步数，也不会自动替你操作。若剩余步数内已无法完成，会提醒你重置。</li>
              <li>重置：恢复本关初始棋盘和初始步数，次数不限。</li>
              <li>进度会自动保存，关闭页面后再打开可以继续。</li>
            </ul>
            <div className="modal-actions">
              <button type="button" className="primary-btn" onClick={() => setModal(null)}>
                知道了
              </button>
            </div>
          </div>
        </div>
      )}

      {modal === 'win' && (
        <div className="modal-backdrop win-backdrop">
          <div className="modal win-modal">
            <div className="win-emblem" aria-hidden="true">
              <span>成</span>
            </div>
            <h2>{winInfo ? `第 ${winInfo.level} 关完成` : '调配完成'}</h2>
            <p className="modal-desc">
              {winInfo
                ? `用了 ${winInfo.stepsUsed} 步，已将全部色块调配成目标颜色。已为你准备了新的一局。`
                : '已将全部色块调配成目标颜色。'}
            </p>
            <div className="modal-actions column">
              <button type="button" className="primary-btn" onClick={handleWinAgain}>
                再来一局
              </button>
              <button type="button" className="ghost-btn" onClick={handleBackHome}>
                返回
              </button>
            </div>
          </div>
        </div>
      )}

      {modal === 'fail' && (
        <div className="modal-backdrop win-backdrop">
          <div className="modal win-modal fail-modal">
            <div className="win-emblem fail" aria-hidden="true">
              <span>尽</span>
            </div>
            <h2>步数用尽</h2>
            <p className="modal-desc">未能在步数内把全部色块调配成目标颜色，再试一次吧。</p>
            <div className="modal-actions column">
              <button type="button" className="primary-btn" onClick={handleRetry}>
                重玩
              </button>
              <button type="button" className="ghost-btn" onClick={handleBackHome}>
                返回
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
