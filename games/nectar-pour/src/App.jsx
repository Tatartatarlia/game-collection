import { useEffect, useRef, useState } from 'react'
import {
  canPour,
  CAPACITY,
  clearSave,
  cloneCups,
  createDeal,
  createSolver,
  DIFFICULTIES,
  DRINK_COLORS,
  isPure,
  isSolved,
  legalMoves,
  loadSave,
  pour,
  writeSave,
} from './pour.js'

const RULES = [
  '将桌上杯子内饮品调配成纯色完成饮品即挑战成功',
  '一次只能从一杯中将最上层颜色的饮品倒入另一杯中',
  '倒入另一杯时，倒入的饮品需跟目标杯最上方的饮品同一颜色。空杯可以接入任意颜色。',
  '一个杯子最多倒入四层饮品',
]

function cupLabel(index, cup) {
  if (!cup.length) return `第 ${index + 1} 杯，空杯`
  return `第 ${index + 1} 杯，${cup.length} 层`
}

export default function App() {
  const [screen, setScreen] = useState('menu')
  const [save, setSave] = useState(() => loadSave())
  const [difficulty, setDifficulty] = useState('hard')
  const [start, setStart] = useState(() => createDeal(DIFFICULTIES.hard))
  const [cups, setCups] = useState(() => cloneCups(start))
  const [history, setHistory] = useState([])
  const [moves, setMoves] = useState(0)
  const [selected, setSelected] = useState(null)
  const [hint, setHint] = useState(null)
  const [message, setMessage] = useState('')
  const [helpOpen, setHelpOpen] = useState(false)
  const [confirmNew, setConfirmNew] = useState(false)
  const [stuck, setStuck] = useState('')
  const [busy, setBusy] = useState(false)

  const cupsRef = useRef(cups)
  const startRef = useRef(start)
  const historyRef = useRef(history)
  const movesRef = useRef(moves)
  const difficultyRef = useRef(difficulty)
  const tokenRef = useRef(0)

  cupsRef.current = cups
  startRef.current = start
  historyRef.current = history
  movesRef.current = moves
  difficultyRef.current = difficulty

  const spec = DIFFICULTIES[difficulty]
  const solved = isSolved(cups)
  const pureCount = cups.filter((cup) => isPure(cup)).length

  function persist(nextCups, nextHistory, nextMoves, nextDifficulty = difficultyRef.current, nextStart = startRef.current) {
    if (isSolved(nextCups)) {
      clearSave()
      setSave(null)
      return
    }
    const payload = {
      difficulty: nextDifficulty,
      start: nextStart,
      cups: nextCups,
      history: nextHistory,
      moves: nextMoves,
    }
    writeSave(payload)
    setSave(payload)
  }

  function begin(nextDifficulty, fromSave) {
    const nextSpec = DIFFICULTIES[nextDifficulty]
    const nextStart = fromSave ? cloneCups(fromSave.start) : createDeal(nextSpec)
    const nextCups = fromSave ? cloneCups(fromSave.cups) : cloneCups(nextStart)
    const nextHistory = fromSave ? fromSave.history.map((item) => cloneCups(item)) : []
    const nextMoves = fromSave ? fromSave.moves : 0
    tokenRef.current += 1
    setDifficulty(nextDifficulty)
    setStart(nextStart)
    setCups(nextCups)
    setHistory(nextHistory)
    setMoves(nextMoves)
    setSelected(null)
    setHint(null)
    setStuck('')
    setBusy(false)
    setConfirmNew(false)
    setHelpOpen(false)
    setMessage(fromSave ? '已读取存档' : '先点一杯，再点另一杯倒入')
    setScreen('play')
    persist(nextCups, nextHistory, nextMoves, nextDifficulty, nextStart)
    inspect(nextCups, tokenRef.current)
  }

  function resetRound(reason) {
    tokenRef.current += 1
    const next = cloneCups(startRef.current)
    setCups(next)
    setHistory([])
    setMoves(0)
    setSelected(null)
    setHint(null)
    setStuck('')
    setBusy(false)
    setMessage(reason || '已重置到本局开局')
    persist(next, [], 0)
  }

  function inspect(nextCups, token) {
    if (isSolved(nextCups)) return
    if (legalMoves(nextCups).length === 0) {
      setStuck('没有还能倒的杯子。本局会回到开局。')
      return
    }
    const solver = createSolver(nextCups)
    const run = () => {
      if (token !== tokenRef.current) return
      const result = solver.step(3500)
      if (!result.done) {
        window.setTimeout(run, 0)
        return
      }
      if (result.path === null) setStuck('剩下的颜色已经不可能配成纯色。本局会回到开局。')
    }
    window.setTimeout(run, 0)
  }

  function onCupClick(index) {
    if (busy || solved || stuck) return
    setHint(null)
    if (selected === null) {
      if (!cups[index].length) {
        setMessage('这只杯子是空的')
        return
      }
      setSelected(index)
      setMessage('再点一只杯子倒入')
      return
    }
    if (selected === index) {
      setSelected(null)
      setMessage('已取消选择')
      return
    }
    if (!canPour(cups, selected, index)) {
      setMessage(cups[index].length >= CAPACITY ? '这只杯子已经满了' : '颜色不同，不能倒入')
      return
    }
    const next = pour(cups, selected, index)
    const nextHistory = [...history, cloneCups(cups)].slice(-80)
    const nextMoves = moves + 1
    tokenRef.current += 1
    const token = tokenRef.current
    setCups(next)
    setHistory(nextHistory)
    setMoves(nextMoves)
    setSelected(null)
    persist(next, nextHistory, nextMoves)
    if (isSolved(next)) {
      setMessage('全部饮品都调成了纯色，存档已清除')
      return
    }
    setMessage('继续倒')
    inspect(next, token)
  }

  function undo() {
    if (!history.length || busy || stuck) return
    tokenRef.current += 1
    const previous = cloneCups(history[history.length - 1])
    const nextHistory = history.slice(0, -1)
    const nextMoves = Math.max(0, moves - 1)
    setCups(previous)
    setHistory(nextHistory)
    setMoves(nextMoves)
    setSelected(null)
    setHint(null)
    setMessage('已撤销一步')
    persist(previous, nextHistory, nextMoves)
  }

  function showHint() {
    if (busy || solved || stuck) return
    setBusy(true)
    setMessage('正在找下一步')
    const token = tokenRef.current
    const solver = createSolver(cupsRef.current)
    const run = () => {
      if (token !== tokenRef.current) {
        setBusy(false)
        return
      }
      const result = solver.step(3500)
      if (!result.done) {
        window.setTimeout(run, 0)
        return
      }
      setBusy(false)
      if (!result.path || !result.path.length) {
        setMessage(result.path === null ? '当前局面已经没有解法' : '这局暂时算不出下一步')
        return
      }
      const [from, to] = result.path[0]
      setHint([from, to])
      setMessage(`提示：把第 ${from + 1} 杯倒入第 ${to + 1} 杯`)
    }
    window.setTimeout(run, 0)
  }

  function saveNow() {
    if (isSolved(cupsRef.current)) {
      clearSave()
      setSave(null)
      setMessage('本局已完成，存档已清除')
      return
    }
    persist(cupsRef.current, historyRef.current, movesRef.current)
    setMessage('已存档')
  }

  useEffect(() => {
    if (screen !== 'play') return undefined
    inspect(cupsRef.current, tokenRef.current)
    return undefined
  }, [screen])

  return (
    <div className="stage">
      <div className="blossoms" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="lantern left" aria-hidden="true" />
      <div className="lantern right" aria-hidden="true" />

      {screen === 'menu' && (
        <section className="panel">
          <p className="eyebrow">调饮</p>
          <h1>甘露调饮</h1>
          <p className="lead">把杯中的饮品倒成纯色。没有关卡编号，每局都是新的一盘。</p>
          <div className="actions">
            <button type="button" className="primary" disabled={!save} onClick={() => begin(save.difficulty, save)}>
              继续存档
            </button>
            <button
              type="button"
              onClick={() => {
                if (save) setConfirmNew(true)
                else setScreen('difficulty')
              }}
            >
              新开一局
            </button>
            <button type="button" onClick={() => setHelpOpen(true)}>
              帮助
            </button>
          </div>
          {save && (
            <p className="hint">
              当前存档：{DIFFICULTIES[save.difficulty].label} · 已倒 {save.moves} 步
            </p>
          )}
          {confirmNew && (
            <div className="confirm">
              <p>新开一局会覆盖当前存档。</p>
              <div className="actions">
                <button type="button" className="primary" onClick={() => setScreen('difficulty')}>
                  继续新开
                </button>
                <button type="button" onClick={() => setConfirmNew(false)}>
                  返回
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {screen === 'difficulty' && (
        <section className="panel">
          <p className="eyebrow">选择难度</p>
          <h1>杯子越多，越难</h1>
          <p className="lead">困难是 9 种颜色、11 只杯子，接近示意图的盘面。不设关卡数。</p>
          <div className="difficulty-list">
            {Object.values(DIFFICULTIES).map((item) => (
              <button key={item.id} type="button" className="difficulty" onClick={() => begin(item.id)}>
                <strong>{item.label}</strong>
                <span>
                  {item.colorCount} 种颜色 · {item.colorCount + item.emptyCount} 只杯子
                </span>
              </button>
            ))}
          </div>
          <button type="button" className="text-btn" onClick={() => setScreen('menu')}>
            返回
          </button>
        </section>
      )}

      {screen === 'play' && (
        <section className="play">
          <header className="play-bar">
            <div>
              <p className="eyebrow">{spec.label}</p>
              <h1>甘露调饮</h1>
            </div>
            <button type="button" className="help-btn" onClick={() => setHelpOpen(true)}>
              帮助
            </button>
          </header>

          <p className="goal">将杯中的饮品调配为纯色 完成饮品</p>

          <div className="host" aria-hidden="true">
            <svg viewBox="0 0 220 150">
              <ellipse cx="110" cy="138" rx="70" ry="10" fill="rgba(120,70,50,.12)" />
              <path d="M78 78c4-28 18-42 32-42s28 14 32 42c8 8 14 24 12 40H66c-2-16 4-32 12-40z" fill="#6d4ea8" />
              <path d="M86 86c6 18 18 28 24 28s18-10 24-28" fill="#f4efe4" />
              <circle cx="110" cy="52" r="24" fill="#f6d7c8" />
              <path d="M86 50c2-22 14-30 24-30s22 8 24 30c-8-8-16-10-24-10s-16 2-24 10z" fill="#3b2a28" />
              <circle cx="128" cy="34" r="8" fill="#c45c78" />
              <circle cx="102" cy="54" r="2.2" fill="#3b2a28" />
              <circle cx="118" cy="54" r="2.2" fill="#3b2a28" />
              <path d="M104 64c4 4 8 4 12 0" fill="none" stroke="#c45c78" strokeWidth="1.6" />
              <rect x="48" y="96" width="52" height="10" rx="4" fill="#8a5a32" />
              <circle cx="62" cy="92" r="7" fill="#f7f1e6" />
              <circle cx="80" cy="92" r="7" fill="#f7f1e6" />
            </svg>
          </div>

          <div className="table">
            <div className="cups">
              {cups.map((cup, index) => (
                <button
                  key={index}
                  type="button"
                  className={[
                    'cup',
                    selected === index ? 'selected' : '',
                    hint && hint[0] === index ? 'hint-from' : '',
                    hint && hint[1] === index ? 'hint-to' : '',
                    isPure(cup) ? 'done' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => onCupClick(index)}
                  aria-label={cupLabel(index, cup)}
                >
                  <span className="rim" />
                  <span className="glass">
                    {Array.from({ length: CAPACITY }, (_, layer) => {
                      const color = cup[layer]
                      return (
                        <span
                          key={layer}
                          className="layer"
                          style={{ background: color ? DRINK_COLORS[color] : 'transparent' }}
                        />
                      )
                    })}
                  </span>
                  <span className="foot" />
                  <span className="cup-no">{index + 1}</span>
                </button>
              ))}
            </div>
          </div>

          <p className="status">
            {solved ? '完成' : stuck ? '这局倒不下去了' : message}
            {!solved && !stuck ? ` · 纯色 ${pureCount}/${spec.colorCount} · ${moves} 步` : ''}
          </p>

          <div className="actions">
            <button type="button" onClick={undo} disabled={!history.length || busy || Boolean(stuck) || solved}>
              撤销
            </button>
            <button type="button" onClick={showHint} disabled={busy || Boolean(stuck) || solved}>
              提示
            </button>
            <button type="button" onClick={() => resetRound()} disabled={busy}>
              重置
            </button>
            <button type="button" onClick={saveNow} disabled={busy || solved || Boolean(stuck)}>
              存档
            </button>
            <button
              type="button"
              onClick={() => {
                tokenRef.current += 1
                setBusy(false)
                setScreen('menu')
                setSave(loadSave())
              }}
            >
              返回
            </button>
          </div>
        </section>
      )}

      {helpOpen && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="help-title">
          <div className="dialog">
            <button type="button" className="close" onClick={() => setHelpOpen(false)} aria-label="关闭帮助">
              ×
            </button>
            <h2 id="help-title">帮助</h2>
            <ul>
              {RULES.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
            <p>如果倒完之后已经无法继续，会提醒你并重置本局。</p>
            <button type="button" className="primary" onClick={() => setHelpOpen(false)}>
              知道了
            </button>
          </div>
        </div>
      )}

      {stuck && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="stuck-title">
          <div className="dialog">
            <h2 id="stuck-title">这局倒不下去了</h2>
            <p>{stuck}</p>
            <button type="button" className="primary" onClick={() => resetRound('局面无法继续，已重置到本局开局')}>
              重置本局
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
