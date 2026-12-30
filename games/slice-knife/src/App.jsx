import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MAX_JUMPS, MAX_PENALTY, SEGMENTS_PER_STAGE,
  createRun, currentSegment, deserialize, jump, metersOf, restartSegment,
  serialize, slam, stageOf, step, updateMeta,
} from './game.js'
import { createFx, render, spawnFx, updateFx } from './render.js'
import { createAudio } from './audio.js'

const SAVE_KEY = 'slice-knife-save-v1'
const HUB = '../../'

function loadSave() {
  try {
    return deserialize(localStorage.getItem(SAVE_KEY))
  } catch {
    return deserialize(null)
  }
}

function hudOf(run, meta) {
  const seg = currentSegment(run)
  return {
    score: run.score,
    cut: run.cutCount,
    combo: run.lastCombo,
    seg: run.seg + 1,
    meters: metersOf(run),
    best: Math.max(meta.bestMeters, run.farthest),
    stage: stageOf(run.seg),
    theme: seg.theme,
    jumpsLeft: MAX_JUMPS - run.knife.jumps,
  }
}

const Icon = ({ d, fill }) => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
)
const ICONS = {
  exit: 'M13 4H5v16h8M10 12h10M16 8l4 4-4 4',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9.5l5 5M22 9.5l-5 5',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4l13 8-13 8z',
  redo: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5',
  home: 'M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6',
  flag: 'M5 21V4M5 4h13l-3 4.5 3 4.5H5',
}

function Btn({ kind = '', icon, fill, hotkey, onClick, children }) {
  return (
    <button type="button" className={`btn ${kind}`} onClick={onClick}>
      <span className="btn-face">
        {icon && <Icon d={ICONS[icon]} fill={fill} />}
        <span>{children}</span>
        {hotkey && <kbd>{hotkey}</kbd>}
      </span>
    </button>
  )
}

export default function App() {
  const [initial] = useState(loadSave)
  const runRef = useRef(initial.run)
  const metaRef = useRef(initial.meta)
  const screenRef = useRef('title')
  const canvasRef = useRef(null)
  const fxRef = useRef(createFx())
  const audioRef = useRef(null)
  const demoRef = useRef(null)
  if (!demoRef.current) demoRef.current = createRun(11)

  const [screen, setScreenState] = useState('title')
  const [meta, setMeta] = useState(initial.meta)
  const [hud, setHud] = useState(null)
  const [toast, setToast] = useState(null)
  const [result, setResult] = useState(null)

  const save = useCallback(() => {
    metaRef.current = updateMeta(metaRef.current, runRef.current)
    try {
      localStorage.setItem(SAVE_KEY, serialize({ meta: metaRef.current, run: runRef.current }))
    } catch { /* 存储不可用时继续游戏 */ }
  }, [])

  const go = useCallback((next) => {
    screenRef.current = next
    setScreenState(next)
    if (runRef.current) setHud(hudOf(runRef.current, metaRef.current))
    save()
    setMeta(metaRef.current)
    audioRef.current?.set({ playing: next === 'play' })
    if (next === 'play') document.activeElement?.blur?.()
  }, [save])

  const start = useCallback((fresh) => {
    audioRef.current?.unlock()
    if (fresh || !runRef.current) runRef.current = createRun()
    fxRef.current = createFx()
    setToast(null)
    go('play')
  }, [go])

  const pause = useCallback(() => { if (screenRef.current === 'play') go('pause') }, [go])
  const resume = useCallback(() => { audioRef.current?.unlock(); go('play') }, [go])
  const redo = useCallback(() => {
    restartSegment(runRef.current)
    setToast({ id: Date.now(), text: '回到本段起点' })
    go('play')
  }, [go])
  const settle = useCallback(() => {
    const run = runRef.current
    setResult({ score: run.score, meters: run.farthest, cut: run.cutCount, combo: run.maxCombo, seg: run.seg + 1 })
    metaRef.current = updateMeta(metaRef.current, run)
    runRef.current = null
    fxRef.current = createFx()
    go('result')
  }, [go])

  const toggle = (key) => {
    metaRef.current = { ...metaRef.current, [key]: !metaRef.current[key] }
    audioRef.current?.unlock()
    audioRef.current?.set({ [key]: metaRef.current[key] })
    setMeta(metaRef.current)
    save()
  }

  useEffect(() => {
    const audio = createAudio()
    audio.set({ sfx: metaRef.current.sfx, music: metaRef.current.music })
    audioRef.current = audio
    return () => audio.dispose()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(window.innerWidth * dpr)
      canvas.height = Math.round(window.innerHeight * dpr)
    }
    resize()
    window.addEventListener('resize', resize)

    let raf
    let last = performance.now()
    let hudClock = 0
    let saveClock = 0
    const frame = (now) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      const fx = fxRef.current
      const mode = screenRef.current
      const run = mode === 'play' || mode === 'pause' ? runRef.current : demoRef.current
      if (mode === 'play') {
        const n = Math.ceil(dt / (1 / 120)) || 1
        for (let i = 0; i < n; i++) step(run, dt / n)
        let dirty = false
        for (const e of run.events) {
          spawnFx(fx, e)
          audioRef.current?.play(e)
          dirty = true
          if (e.type === 'fail') {
            const why = e.reason === 'spike' ? '碰到尖刺' : '掉下去了'
            setToast({ id: now, text: `${why}${e.penalty ? `，-${e.penalty} 分` : ''}，回到本段起点` })
            save()
          } else if (e.type === 'segment') {
            setToast({ id: now, text: `第 ${e.index + 1} 段 · 已保存` })
            save()
          }
        }
        run.events.length = 0
        updateFx(fx, dt)
        hudClock += dt
        saveClock += dt
        if (dirty || hudClock > 0.1) { hudClock = 0; setHud(hudOf(run, metaRef.current)) }
        if (saveClock > 1) { saveClock = 0; save() }
      } else if (mode !== 'pause') {
        updateFx(fx, dt)
      }
      render(ctx, canvas.width, canvas.height, run, fx, mode === 'pause' ? 0 : dt)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize) }
  }, [save])

  useEffect(() => {
    const onKey = (e) => {
      const mode = screenRef.current
      if (mode !== 'play' && mode !== 'pause') return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const code = e.code
      if (code === 'Space') {
        e.preventDefault()
        if (mode === 'play' && !e.repeat) jump(runRef.current)
        return
      }
      if (e.repeat) return
      if (code === 'KeyP' || code === 'Escape') mode === 'play' ? pause() : resume()
      else if (code === 'KeyR') redo()
      else if (code === 'KeyE' && mode === 'pause') settle()
    }
    const onHide = () => { if (document.hidden) { pause(); save() } }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pagehide', save)
    window.addEventListener('beforeunload', save)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pagehide', save)
      window.removeEventListener('beforeunload', save)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [pause, resume, redo, settle, save])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 1600)
    return () => clearTimeout(t)
  }, [toast])

  // 按住一个鼠标键时再按另一个键，浏览器会发 pointermove
  const onPointerDown = (e) => {
    if (e.type === 'pointermove' && e.button < 0) return
    if (screenRef.current !== 'play') return
    e.preventDefault()
    if (e.button === 0 && !(e.type === 'pointermove' && !(e.buttons & 1))) jump(runRef.current)
    else if (e.button === 2) slam(runRef.current)
  }

  const inGame = (screen === 'play' || screen === 'pause') && hud

  return (
    <div className="game" onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={canvasRef} onPointerDown={onPointerDown} onPointerMove={onPointerDown} aria-label="游戏画面" />

      {inGame && (
        <div className="hud">
          <div className="hud-left">
            <a className="exit" href={HUB} onClick={save} aria-label="保存并返回合辑" title="保存并返回合辑"><Icon d={ICONS.exit} /></a>
            <div className="score-card">
              <div className="score-head"><span>无尽挑战</span><em>SCORE</em></div>
              <strong data-testid="score">{hud.score}</strong>
              <div className="score-foot"><span>已切 {hud.cut} 件</span><span>一刀 <b>×{hud.combo}</b></span></div>
            </div>
          </div>

          <div className="hud-mid">
            <div className="dist">
              <span className="dist-in">
                <span className="seg"><Icon d={ICONS.flag} />第 {hud.seg} 段</span>
                <strong>{hud.meters} 米</strong>
                <small>最远 {hud.best} 米</small>
              </span>
            </div>
            <div className="pill">{hud.theme}</div>
            {toast && <div key={toast.id} className="toast" role="status">{toast.text}</div>}
          </div>

          <div className="hud-right">
            <div className="stage">
              <span className="stage-in">
                <span>第 {hud.stage.number} 阶段　{hud.stage.name}</span>
                <span>小段 {hud.stage.part} / {SEGMENTS_PER_STAGE}</span>
              </span>
            </div>
            <div className="tools">
              <button type="button" onClick={() => toggle('sfx')} aria-label={meta.sfx ? '关闭音效' : '开启音效'} aria-pressed={meta.sfx}><Icon d={meta.sfx ? ICONS.sound : ICONS.mute} /></button>
              <button type="button" className={meta.music ? '' : 'off'} onClick={() => toggle('music')} aria-label={meta.music ? '关闭音乐' : '开启音乐'} aria-pressed={meta.music}><Icon d={ICONS.music} /></button>
              <button type="button" className="pause-btn" onClick={pause} aria-label="暂停"><Icon d={ICONS.pause} /></button>
            </div>
          </div>

          <div className="hint">
            <span className="pips" aria-label={`剩余 ${hud.jumpsLeft} 段跳`}>
              {Array.from({ length: MAX_JUMPS }, (_, i) => <i key={i} className={i < hud.jumpsLeft ? 'on' : ''} />)}
            </span>
            <span className="keys"><kbd>空格</kbd>/<kbd>左键</kbd> 向前跳　<kbd>右键</kbd> 下落　<kbd>P</kbd> 暂停</span>
          </div>
          <button type="button" className="drop" onPointerDown={(e) => { e.preventDefault(); if (screenRef.current === 'play') slam(runRef.current) }}>下落</button>
        </div>
      )}

      {screen === 'title' && (
        <div className="overlay">
          <section className="panel">
            <h1 className="title"><span>解压</span><span className="mint">切一刀</span></h1>
            <p className="lead">向前跳起，落在食物顶上，一刀切到底！</p>
            <ul className="rules">
              <li><span><kbd>空格</kbd> <kbd>左键</kbd></span>向前跳跃，最多四段跳，切到食物后重新计数</li>
              <li><span><kbd>右键</kbd></span>立刻下落</li>
              <li><span><kbd>R</kbd></span>重新出发，回到本段起点</li>
              <li><span><kbd>P</kbd></span>暂停</li>
            </ul>
            <p className="note">跳过尖刺和路段之间的空隙。掉落或碰刺会回到本段起点，最多扣 {MAX_PENALTY} 分。进度自动保存。</p>
            <p className="records">最远 <b>{meta.bestMeters}</b> 米　最高 <b>{meta.bestScore}</b> 分</p>
            {runRef.current ? (
              <>
                <Btn kind="primary" icon="play" fill onClick={() => start(false)}>继续游戏（第 {runRef.current.seg + 1} 段）</Btn>
                <Btn icon="redo" onClick={() => start(true)}>新开一趟</Btn>
              </>
            ) : (
              <Btn kind="primary" icon="play" fill onClick={() => start(true)}>开始游戏</Btn>
            )}
            <a className="btn" href={HUB}><span className="btn-face"><Icon d={ICONS.home} /><span>返回合辑</span></span></a>
          </section>
        </div>
      )}

      {screen === 'pause' && (
        <div className="overlay">
          <section className="panel" role="dialog" aria-label="游戏暂停">
            <div className="title-row">
              <h1 className="title"><span>游戏</span><span className="mint">暂停</span></h1>
              <span className="bars" aria-hidden="true"><i /><i /></span>
            </div>
            <p className="lead">掉落或碰刺回到本段，最多扣 {MAX_PENALTY} 分。</p>
            <div className="controls">
              <span><kbd>空格</kbd><kbd>左键</kbd>跳跃</span>
              <span><kbd>右键</kbd>下落</span>
              <span><kbd>R</kbd>重新出发</span>
            </div>
            <Btn kind="primary" icon="play" fill hotkey="P" onClick={resume}>继续游戏</Btn>
            <div className="row">
              <Btn icon="redo" hotkey="R" onClick={redo}>重新出发</Btn>
              <Btn kind="violet" hotkey="E" onClick={settle}><span aria-hidden="true">🏅 </span>本趟结算</Btn>
            </div>
            <Btn icon="home" onClick={() => go('title')}>保存并离开</Btn>
          </section>
        </div>
      )}

      {screen === 'result' && result && (
        <div className="overlay">
          <section className="panel">
            <h1 className="title"><span>本趟</span><span className="mint">结算</span></h1>
            <div className="final">{result.score}<small> 分</small></div>
            <dl className="stats">
              <div><dt>最远距离</dt><dd>{result.meters} 米</dd></div>
              <div><dt>到达路段</dt><dd>第 {result.seg} 段</dd></div>
              <div><dt>切碎食物</dt><dd>{result.cut} 件</dd></div>
              <div><dt>最多一刀</dt><dd>×{result.combo}</dd></div>
            </dl>
            <p className="records">历史最远 <b>{meta.bestMeters}</b> 米　最高 <b>{meta.bestScore}</b> 分</p>
            <Btn kind="primary" icon="play" fill onClick={() => start(true)}>再来一趟</Btn>
            <a className="btn" href={HUB}><span className="btn-face"><Icon d={ICONS.home} /><span>返回合辑</span></span></a>
          </section>
        </div>
      )}
    </div>
  )
}
