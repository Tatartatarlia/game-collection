import { useEffect, useRef, useState } from 'react'
import {
  applyMove,
  canMove,
  clearSave,
  DEFAULT_DISKS,
  DIFFICULTIES,
  initialPegs,
  isSolved,
  loadSave,
  MAX_DISKS,
  MIN_DISKS,
  openingMinimum,
  solve,
  writeSave,
} from './hanoi.js'

const DISK_COLORS = ['#e7f6ef', '#c9eadc', '#a6dcc8', '#7fc7b0', '#d7efe4', '#e0b15a', '#e09a55', '#d07a62', '#c45c4a', '#9e3f45']

function wait(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function diskWidth(disk, diskCount) {
  const min = 34
  const max = 92
  return min + ((disk - 1) / Math.max(1, diskCount - 1)) * (max - min)
}

export default function App() {
  const [screen, setScreen] = useState('menu')
  const [save, setSave] = useState(() => loadSave())
  const [difficulty, setDifficulty] = useState('normal')
  const [diskCount, setDiskCount] = useState(DEFAULT_DISKS)
  const [diskChoice, setDiskChoice] = useState(DEFAULT_DISKS)
  const [pegs, setPegs] = useState(() => initialPegs(4, DEFAULT_DISKS))
  const [optimal, setOptimal] = useState(0)
  const [moves, setMoves] = useState(0)
  const [selected, setSelected] = useState(null)
  const [message, setMessage] = useState('')
  const [playing, setPlaying] = useState(false)
  const [demo, setDemo] = useState(null)
  const [flight, setFlight] = useState(null)
  const [confirmNew, setConfirmNew] = useState(false)

  const pegsRef = useRef(pegs)
  const movesRef = useRef(moves)
  const difficultyRef = useRef(difficulty)
  const diskCountRef = useRef(diskCount)
  const stopRef = useRef(false)
  const runIdRef = useRef(0)
  const boardRef = useRef(null)
  const pegRefs = useRef([])

  pegsRef.current = pegs
  movesRef.current = moves
  difficultyRef.current = difficulty
  diskCountRef.current = diskCount

  const spec = DIFFICULTIES[difficulty]
  const solved = isSolved(pegs)

  useEffect(() => {
    if (screen !== 'play') return undefined
    setOptimal(0)
    const timer = window.setTimeout(() => {
      setOptimal(openingMinimum(spec.pegCount, diskCount))
    }, 0)
    return () => window.clearTimeout(timer)
  }, [screen, spec.pegCount, diskCount])

  function persist(nextPegs, nextMoves, nextDifficulty = difficultyRef.current, nextDisks = diskCountRef.current) {
    if (isSolved(nextPegs)) {
      clearSave()
      setSave(null)
      return
    }
    const nextSpec = DIFFICULTIES[nextDifficulty]
    const payload = {
      difficulty: nextDifficulty,
      pegCount: nextSpec.pegCount,
      diskCount: nextDisks,
      pegs: nextPegs,
      moves: nextMoves,
    }
    writeSave(payload)
    setSave(payload)
  }

  function startGame(nextDifficulty, nextDisks, fromSave) {
    const nextSpec = DIFFICULTIES[nextDifficulty]
    const chosenDisks = fromSave ? fromSave.diskCount : nextDisks
    const nextPegs = fromSave ? fromSave.pegs : initialPegs(nextSpec.pegCount, chosenDisks)
    const nextMoves = fromSave ? fromSave.moves : 0
    setDifficulty(nextDifficulty)
    setDiskCount(chosenDisks)
    setPegs(nextPegs)
    setMoves(nextMoves)
    setSelected(null)
    setMessage(fromSave ? '已读取存档' : '把全部圆盘移到最右边的柱子')
    setPlaying(false)
    setDemo(null)
    setFlight(null)
    setConfirmNew(false)
    setScreen('play')
    persist(nextPegs, nextMoves, nextDifficulty, chosenDisks)
  }

  function resetGame() {
    runIdRef.current += 1
    stopRef.current = true
    const nextPegs = initialPegs(spec.pegCount, diskCount)
    setPegs(nextPegs)
    setMoves(0)
    setSelected(null)
    setFlight(null)
    setDemo(null)
    setPlaying(false)
    setMessage('已重置到开局')
    persist(nextPegs, 0)
  }

  function saveNow() {
    if (isSolved(pegsRef.current)) {
      clearSave()
      setSave(null)
      setMessage('本局已完成，存档已清除')
      return
    }
    persist(pegsRef.current, movesRef.current)
    setMessage('已存档')
  }

  function pegPoint(index, stackIndex, disk) {
    const board = boardRef.current.getBoundingClientRect()
    const peg = pegRefs.current[index].getBoundingClientRect()
    const width = (diskWidth(disk, diskCount) / 100) * peg.width
    return {
      x: peg.left - board.left + peg.width / 2,
      y: peg.bottom - board.top - 18 - stackIndex * 22 - 10,
      width,
    }
  }

  async function animateMove(from, to, fast = false) {
    const runId = runIdRef.current
    const current = pegsRef.current
    const disk = current[from][current[from].length - 1]
    const fromIndex = current[from].length - 1
    const toIndex = current[to].length
    const start = pegPoint(from, fromIndex, disk)
    const end = pegPoint(to, toIndex, disk)
    const liftY = 28
    const liftMs = fast ? 40 : 160
    const slideMs = fast ? 50 : 220
    const dropMs = fast ? 40 : 160

    setFlight({ disk, x: start.x, y: start.y, width: start.width, duration: 0 })
    setPegs((prev) => {
      const next = prev.map((peg) => peg.slice())
      next[from] = next[from].slice(0, -1)
      return next
    })
    await wait(20)
    if (runId !== runIdRef.current) {
      setFlight(null)
      return pegsRef.current
    }
    setFlight({ disk, x: start.x, y: liftY, width: start.width, duration: liftMs })
    await wait(liftMs + 10)
    if (runId !== runIdRef.current) {
      setFlight(null)
      return pegsRef.current
    }
    setFlight({ disk, x: end.x, y: liftY, width: end.width, duration: slideMs })
    await wait(slideMs + 10)
    if (runId !== runIdRef.current) {
      setFlight(null)
      return pegsRef.current
    }
    setFlight({ disk, x: end.x, y: end.y, width: end.width, duration: dropMs })
    await wait(dropMs + 10)
    if (runId !== runIdRef.current) {
      setFlight(null)
      return pegsRef.current
    }
    const nextPegs = applyMove(current, from, to)
    const nextMoves = movesRef.current + 1
    pegsRef.current = nextPegs
    movesRef.current = nextMoves
    setPegs(nextPegs)
    setMoves(nextMoves)
    setFlight(null)
    persist(nextPegs, nextMoves)
    return nextPegs
  }

  async function onPegClick(index) {
    if (playing || flight || solved) return
    if (selected === null) {
      if (!pegs[index].length) {
        setMessage('这根柱子是空的')
        return
      }
      setSelected(index)
      setMessage('再点一根柱子放下圆盘')
      return
    }
    if (selected === index) {
      setSelected(null)
      setMessage('已取消选择')
      return
    }
    if (!canMove(pegs, selected, index)) {
      setMessage('大盘不能放在小盘上')
      return
    }
    setSelected(null)
    setPlaying(true)
    const next = await animateMove(selected, index)
    setPlaying(false)
    setMessage(isSolved(next) ? '全部圆盘已经移到最右边，存档已清除' : '继续移动')
  }

  async function autoComplete() {
    if (playing || solved) return
    stopRef.current = false
    setSelected(null)
    setPlaying(true)
    setMessage('正在计算从当前局面到完成的步骤')
    await wait(30)
    const path = solve(pegsRef.current)
    if (!path) {
      setPlaying(false)
      setMessage('当前局面找不到解法')
      return
    }
    const fast = path.length > 36
    setDemo({ step: 0, total: path.length })
    setMessage('正在演示到完成局面')

    for (let index = 0; index < path.length; index += 1) {
      if (stopRef.current) break
      const [from, to] = path[index]
      setDemo({ step: index + 1, total: path.length })
      await animateMove(from, to, fast)
    }

    const finished = isSolved(pegsRef.current)
    setPlaying(false)
    setDemo(null)
    setMessage(finished ? '演示完成，圆盘已到最右边，存档已清除' : '已停止演示，当前局面已保留')
  }

  function stopDemo() {
    stopRef.current = true
  }

  useEffect(() => {
    if (screen !== 'play' || playing) return undefined
    persist(pegs, moves)
    return undefined
  }, [screen])

  return (
    <div className="shell">
      {screen === 'menu' && (
        <section className="panel">
          <p className="eyebrow">解谜</p>
          <h1>汉诺塔</h1>
          <p className="lead">把圆盘移到最右边的柱子。一次只能移动一个，大盘不能压在小盘上。</p>
          <div className="actions">
            <button type="button" className="primary" disabled={!save} onClick={() => startGame(save.difficulty, save.diskCount, save)}>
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
          </div>
          {save && (
            <p className="hint">
              当前存档：{DIFFICULTIES[save.difficulty].label} · {save.pegCount} 根柱子 · {save.diskCount} 个圆盘 · 已走 {save.moves} 步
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
          <h1>柱子越多，越容易</h1>
          <p className="lead">难度仍按柱子数量区分。开局可以改圆盘数量，最少 4 个，最多 10 个。</p>
          <div className="disk-picker">
            <span>圆盘数量</span>
            <button type="button" disabled={diskChoice <= MIN_DISKS} onClick={() => setDiskChoice((count) => count - 1)}>
              减少
            </button>
            <strong>{diskChoice}</strong>
            <button type="button" disabled={diskChoice >= MAX_DISKS} onClick={() => setDiskChoice((count) => count + 1)}>
              增加
            </button>
          </div>
          <div className="difficulty-list">
            {Object.values(DIFFICULTIES).map((item) => (
              <button key={item.id} type="button" className="difficulty" onClick={() => startGame(item.id, diskChoice)}>
                <strong>{item.label}</strong>
                <span>{item.pegCount} 根柱子</span>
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
              <p className="eyebrow">{spec.label} · {spec.pegCount} 根柱子 · {diskCount} 个圆盘</p>
              <h1>汉诺塔</h1>
            </div>
            <dl className="stats">
              <div>
                <dt>步数</dt>
                <dd>{moves}</dd>
              </div>
              <div>
                <dt>开局最少</dt>
                <dd>{optimal || '…'}</dd>
              </div>
            </dl>
          </header>

          <div className="board" ref={boardRef} style={{ '--pegs': spec.pegCount }}>
            {pegs.map((peg, index) => (
              <button
                key={index}
                type="button"
                className={selected === index ? 'peg selected' : 'peg'}
                ref={(node) => {
                  pegRefs.current[index] = node
                }}
                onClick={() => onPegClick(index)}
                disabled={playing}
              >
                <span className="rod" />
                <span className="base" />
                {peg.map((disk, stackIndex) => (
                  <span
                    key={disk}
                    className="disk"
                    style={{
                      width: `${diskWidth(disk, diskCount)}%`,
                      bottom: 18 + stackIndex * 22,
                      background: DISK_COLORS[disk - 1],
                    }}
                  >
                    {disk}
                  </span>
                ))}
                <span className="peg-name">{index === pegs.length - 1 ? '目标' : `柱 ${index + 1}`}</span>
              </button>
            ))}
            {flight && (
              <span
                className="disk flying"
                style={{
                  width: flight.width,
                  background: DISK_COLORS[flight.disk - 1],
                  transform: `translate(${flight.x}px, ${flight.y}px) translate(-50%, -50%)`,
                  transitionDuration: `${flight.duration}ms`,
                }}
              >
                {flight.disk}
              </span>
            )}
          </div>

          <p className="status">
            {demo ? `演示 ${demo.step} / ${demo.total}` : solved ? '完成' : message}
          </p>

          <div className="actions">
            <button type="button" onClick={saveNow} disabled={playing || solved}>
              存档
            </button>
            <button type="button" onClick={resetGame}>
              重置
            </button>
            {demo ? (
              <button type="button" className="primary" onClick={stopDemo}>
                停止演示
              </button>
            ) : (
              <button type="button" className="primary" onClick={autoComplete} disabled={playing || solved}>
                自动完成
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                runIdRef.current += 1
                stopRef.current = true
                setPlaying(false)
                setFlight(null)
                setScreen('menu')
                setSave(loadSave())
              }}
            >
              返回
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
