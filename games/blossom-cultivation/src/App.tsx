import { useEffect, useMemo, useRef, useState } from 'react'
import { Hostess } from './components/Hostess'
import { Lotus } from './components/Lotus'
import { BOARD_HEIGHT, BOARD_WIDTH, CELLS, isBoardFull } from './game/board'
import { COLOR_META } from './game/colors'
import { createGame, placeFlower } from './game/engine'
import { loadRecords, loadSavedGame, saveGame, updateRecords } from './game/storage'
import type { Board, Flower, GamePhase, Records, SavedGame } from './game/types'
import './index.css'

type Phase = GamePhase | 'resolving'

function createSession(): SavedGame {
  return {
    game: createGame(),
    phase: 'playing',
    endReason: 'manual',
    recordFlags: { actions: false, score: false },
  }
}

function loadSession(): SavedGame {
  const saved = loadSavedGame()
  if (!saved) return createSession()
  if (saved.phase !== 'ended' && isBoardFull(saved.game.board)) {
    const records = loadRecords()
    const result = updateRecords(records, saved.game.actions, saved.game.score)
    return {
      ...saved,
      phase: 'ended',
      endReason: 'full',
      recordFlags: { actions: result.brokeActions, score: result.brokeScore },
    }
  }
  return saved
}

interface FloatText {
  id: number
  text: string
}

function wait(ms: number) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export default function App() {
  const [session] = useState(() => loadSession())
  const [game, setGame] = useState(() => session.game)
  const [displayBoard, setDisplayBoard] = useState<Board>(() => session.game.board)
  const [phase, setPhase] = useState<Phase>(() => session.phase)
  const [records, setRecords] = useState<Records>(() => loadRecords())
  const [helpOpen, setHelpOpen] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [blooming, setBlooming] = useState<string[]>([])
  const [growing, setGrowing] = useState<string[]>([])
  const [floats, setFloats] = useState<FloatText[]>([])
  const [endReason, setEndReason] = useState<'full' | 'manual'>(() => session.endReason)
  const [recordFlags, setRecordFlags] = useState(() => session.recordFlags)
  const floatId = useRef(0)
  const runId = useRef(0)

  useEffect(() => {
    if (phase === 'resolving') return
    saveGame({ game, phase, endReason, recordFlags })
  }, [game, phase, endReason, recordFlags])

  const current = game.queue[0]
  const occupied = useMemo(
    () => CELLS.filter((cell) => displayBoard[cell.id]).length,
    [displayBoard],
  )

  function pushFloat(text: string) {
    const id = floatId.current + 1
    floatId.current = id
    setFloats((items) => [...items, { id, text }])
    window.setTimeout(() => {
      setFloats((items) => items.filter((item) => item.id !== id))
    }, 1100)
  }

  function finishGame(nextActions: number, nextScore: number, reason: 'full' | 'manual') {
    const result = updateRecords(records, nextActions, nextScore)
    setRecords(result.records)
    setRecordFlags({ actions: result.brokeActions, score: result.brokeScore })
    setEndReason(reason)
    setPhase('ended')
    setConfirmEnd(false)
  }

  async function handlePlace(cellId: string) {
    if (phase !== 'playing' || displayBoard[cellId] || !current) return

    const before = game
    const placedBoard = { ...before.board, [cellId]: current }
    setDisplayBoard(placedBoard)
    setPhase('resolving')

    const outcome = placeFlower(before, cellId)
    if (!outcome) {
      setPhase('playing')
      return
    }

    saveGame({
      game: outcome.game,
      phase: 'playing',
      endReason: 'manual',
      recordFlags: { actions: false, score: false },
    })

    setGame({
      ...before,
      board: placedBoard,
      queue: outcome.game.queue,
      actions: before.actions + 1,
      score: before.score + 10,
    })

    const token = runId.current
    pushFloat('+10')
    await wait(280)
    if (token !== runId.current) return

    let boardAfterPlace = placedBoard
    for (const step of outcome.steps) {
      setBlooming(step.harvestedIds)
      setGame((currentGame) => ({
        ...currentGame,
        score: currentGame.score + step.harvestedIds.length * 5,
        harvestedTotal: currentGame.harvestedTotal + step.harvestedIds.length,
      }))
      pushFloat(`收获 +${step.harvestedIds.length * 5}`)
      await wait(520)
      if (token !== runId.current) return

      const nextBoard = { ...boardAfterPlace }
      for (const id of step.harvestedIds) nextBoard[id] = null
      for (const grown of step.grown) nextBoard[grown.id] = grown.flower
      boardAfterPlace = nextBoard
      setDisplayBoard(nextBoard)
      setBlooming([])
      setGrowing(step.grown.map((item) => item.id))
      await wait(step.grown.length > 0 ? 420 : 180)
      if (token !== runId.current) return
      setGrowing([])
    }

    setGame(outcome.game)
    setDisplayBoard(outcome.game.board)

    if (isBoardFull(outcome.game.board)) {
      finishGame(outcome.game.actions, outcome.game.score, 'full')
      return
    }

    setPhase('playing')
  }

  function restart() {
    runId.current += 1
    const next = createSession()
    saveGame(next)
    setGame(next.game)
    setDisplayBoard(next.game.board)
    setPhase('playing')
    setBlooming([])
    setGrowing([])
    setFloats([])
    setConfirmEnd(false)
    setEndReason('manual')
    setRecordFlags({ actions: false, score: false })
  }

  return (
    <div className="page">
      <div className="snow" aria-hidden="true" />
      <main className="stage">
        <header className="topbar">
          <button className="icon-btn" type="button" onClick={() => setHelpOpen(true)} aria-label="玩法攻略">
            ?
          </button>
          <div className="title-block">
            <p className="eyebrow">雪池培育</p>
            <h1>培育雪莲花</h1>
          </div>
          <div className="record-chip" title="历史最高培育度">
            <span>最高</span>
            <strong>{records.bestScore}</strong>
          </div>
        </header>

        <section className="score-row">
          <div>
            <p>总培育度</p>
            <strong>{game.score}</strong>
          </div>
          <div>
            <p>行动次数</p>
            <strong>{game.actions}</strong>
          </div>
          <div>
            <p>水池</p>
            <strong>
              {occupied}/{CELLS.length}
            </strong>
          </div>
        </section>

        <section className="hero-row">
          <Hostess />
          <div className="queue-card">
            <div className="queue-head">
              <span>接下来的雪莲</span>
              <small>供应无限</small>
            </div>
            <div className="queue-list">
              {game.queue.map((flower, index) => (
                <QueueItem key={`${flower.petal}-${flower.bud}-${index}`} flower={flower} current={index === 0} />
              ))}
            </div>
            <p className="queue-tip">
              当前花瓣 {current ? COLOR_META[current.petal].name : ''}
              ，花苞 {current ? COLOR_META[current.bud].name : ''}
            </p>
          </div>
        </section>

        <section className="pond" aria-label="雪莲水池">
          <div
            className="pond-grid"
            style={{
              aspectRatio: `${BOARD_WIDTH} / ${BOARD_HEIGHT}`,
              ['--board-w' as string]: BOARD_WIDTH,
              ['--board-h' as string]: BOARD_HEIGHT,
            }}
          >
            {CELLS.map((cell) => {
              const flower = displayBoard[cell.id]
              const left = (cell.x / BOARD_WIDTH) * 100
              const top = (cell.y / BOARD_HEIGHT) * 100
              return (
                <button
                  key={cell.id}
                  type="button"
                  className={`pool ${flower ? 'filled' : 'empty'} ${blooming.includes(cell.id) ? 'blooming' : ''}`}
                  style={{ left: `${left}%`, top: `${top}%` }}
                  onClick={() => handlePlace(cell.id)}
                  disabled={phase !== 'playing' || Boolean(flower)}
                  aria-label={
                    flower
                      ? `${COLOR_META[flower.petal].name}瓣${COLOR_META[flower.bud].name}苞`
                      : '空水池，点击培育雪莲'
                  }
                >
                  {flower ? (
                    <Lotus
                      flower={flower}
                      blooming={blooming.includes(cell.id)}
                      growing={growing.includes(cell.id)}
                    />
                  ) : (
                    <span className="ripple" />
                  )}
                </button>
              )
            })}
          </div>
          <div className="float-layer" aria-live="polite">
            {floats.map((item) => (
              <span key={item.id}>{item.text}</span>
            ))}
          </div>
        </section>

        <footer className="bottom-bar">
          <button className="ghost-btn" type="button" onClick={() => setHelpOpen(true)}>
            玩法攻略
          </button>
          <p>每次培育消耗 1 点行动</p>
          <button
            className="end-btn"
            type="button"
            onClick={() => setConfirmEnd(true)}
            disabled={phase !== 'playing'}
          >
            结束本局
          </button>
        </footer>
      </main>

      {helpOpen && (
        <div className="modal-backdrop" onClick={() => setHelpOpen(false)}>
          <div className="modal" role="dialog" aria-labelledby="help-title" onClick={(event) => event.stopPropagation()}>
            <button className="close-btn" type="button" onClick={() => setHelpOpen(false)} aria-label="关闭">
              ×
            </button>
            <h2 id="help-title">玩法攻略</h2>
            <section>
              <h3>游戏目标</h3>
              <p>在雪池空位培育雪莲，规划花瓣与花苞颜色，收获更多雪莲花。</p>
            </section>
            <section>
              <h3>培育与积分</h3>
              <p>每放置一朵花记 1 次行动，获得 10 培育度。若因此收获雪莲，每收获一朵再加 5 培育度。连锁收获同样计数。</p>
            </section>
            <section>
              <h3>收获规则</h3>
              <p>同一直线上连续 3 朵及以上花瓣颜色相同，雪莲绽放并收获。水池按列竖直对齐，直线只包括横向和竖向。花瓣与花苞同色时，仍按花瓣颜色参与收获。</p>
              <p>收获时以外层花瓣颜色为准。若花苞与花瓣颜色不同，花瓣脱落后花苞会在原位长成新的雪莲，且新花的花苞与花瓣同色。因此一朵花最终最多变成两朵。</p>
              <p>若花苞与花瓣颜色相同，收获后不会留下新花。</p>
            </section>
            <section>
              <h3>花色与预告</h3>
              <p>花色共七种：红、黄、粉、绿、浅蓝、深蓝、紫。花朵供应无限，右侧会预告接下来的 4 朵。</p>
            </section>
            <section>
              <h3>结算</h3>
              <p>水池放满，或你主动结束本局时，结算行动次数和培育度，并分别记录历史最高行动次数与历史最高培育度。</p>
            </section>
            <button className="primary-btn" type="button" onClick={() => setHelpOpen(false)}>
              开始培育
            </button>
          </div>
        </div>
      )}

      {confirmEnd && (
        <div className="modal-backdrop">
          <div className="modal compact" role="dialog" aria-labelledby="end-title">
            <h2 id="end-title">结束本局？</h2>
            <p>
              当前已行动 {game.actions} 次，培育度 {game.score}。结束后会写入历史记录。
            </p>
            <div className="modal-actions">
              <button className="ghost-btn" type="button" onClick={() => setConfirmEnd(false)}>
                继续培育
              </button>
              <button
                className="primary-btn"
                type="button"
                onClick={() => finishGame(game.actions, game.score, 'manual')}
              >
                确认结束
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === 'ended' && (
        <div className="modal-backdrop">
          <div className="modal compact" role="dialog" aria-labelledby="settle-title">
            <h2 id="settle-title">{endReason === 'full' ? '水池已满' : '本局结算'}</h2>
            <dl className="settle-grid">
              <div>
                <dt>行动次数</dt>
                <dd>{game.actions}</dd>
              </div>
              <div>
                <dt>培育度</dt>
                <dd>{game.score}</dd>
              </div>
              <div>
                <dt>历史最高行动</dt>
                <dd>
                  {records.bestActions}
                  {recordFlags.actions ? ' · 新纪录' : ''}
                </dd>
              </div>
              <div>
                <dt>历史最高培育度</dt>
                <dd>
                  {records.bestScore}
                  {recordFlags.score ? ' · 新纪录' : ''}
                </dd>
              </div>
            </dl>
            <p className="settle-note">本局共收获 {game.harvestedTotal} 朵雪莲。</p>
            <button className="primary-btn" type="button" onClick={restart}>
              再来一局
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function QueueItem({ flower, current }: { flower: Flower; current: boolean }) {
  return (
    <div className={`queue-item ${current ? 'current' : ''}`}>
      <Lotus flower={flower} size={current ? 52 : 44} />
      <span>{current ? '当前' : COLOR_META[flower.petal].name}</span>
    </div>
  )
}
