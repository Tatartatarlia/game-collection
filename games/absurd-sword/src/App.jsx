import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createGame } from './game.js'
import {
  BRANCHES,
  BRANCH_ANGLES,
  SKILLS,
  SKILL_MAP,
  STAGES,
  aggregateStats,
  canUpgrade,
  createAccount,
  formatEffect,
  formatTime,
  isNewStagePending,
  isStageUnlocked,
  levelInfo,
  loadAccount,
  quickUpgrade,
  rebirth,
  recordProgress,
  saveAccount,
  skillCost,
  skillParent,
  stageStatusText,
  unlockedStageCount,
  upgradeSkill,
} from './logic.js'

const RING_RADII = [58, 104, 150, 196, 242, 288]
const CENTER = 380

function nodePos(branch, tier) {
  const angle = (BRANCH_ANGLES[branch] * Math.PI) / 180
  const r = RING_RADII[tier - 1]
  return {
    x: CENTER + Math.cos(angle) * r,
    y: CENTER + Math.sin(angle) * r,
  }
}

function skillState(account, skill) {
  const level = account.skills[skill.id] || 0
  if (level >= skill.max) return 'max'
  const parent = skillParent(skill)
  const parentOk = !parent || (account.skills[parent.id] || 0) > 0
  if (level > 0) return 'learned'
  return parentOk ? 'available' : 'locked'
}

const EFFECT_LABELS = {
  swordLen: ['剑长', 'm', 1 / 26],
  damage: ['伤害', ''],
  rot: ['旋转速度', '%', 100],
  energy: ['蓄能速度', '%', 100],
  sweepDmg: ['横扫伤害', '%', 100],
  sweepRange: ['横扫范围', '%', 100],
  move: ['前进速度', '%', 100],
  staminaMax: ['体力上限', ''],
  staminaPerChop: ['砍伐回体', ''],
  obstacle: ['路障伤害', '%', 100],
  drain: ['体力消耗降低', '%', 100],
  coinValue: ['金币价值', ''],
  starDropLevel: ['星星掉落率', '%', 3.5],
  gemDropLevel: ['宝石掉落率', '%', 1.1],
  pickupRadius: ['拾取范围', ''],
  drop: ['星宝掉落率', '%', 100],
  starValue: ['星星价值', ''],
  gemValue: ['宝石价值', ''],
  critChance: ['暴击率', '%', 100],
  specialRadius: ['星宝拾取范围', ''],
  xp: ['经验获取', '%', 100],
}

function effectChips(per) {
  return Object.entries(per || {}).map(([key, value]) => {
    const info = EFFECT_LABELS[key]
    if (!info) return { key, text: `${key} +${value}` }
    const amount = value * (info[2] ?? 1)
    const shown = Math.abs(amount) < 1 ? amount.toFixed(1) : Math.round(amount * 10) / 10
    return { key, text: `${info[0]} +${shown}${info[1]}` }
  })
}

export default function App() {
  const [account, setAccount] = useState(() => loadAccount())
  const accountRef = useRef(account)
  accountRef.current = account

  const commit = useCallback((next) => {
    accountRef.current = next
    setAccount(next)
    saveAccount(next)
  }, [])

  const [screen, setScreen] = useState('start')
  const [overlay, setOverlay] = useState(null) // help | settings | achievements | rebirth
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(0)

  const showToast = useCallback((text) => {
    setToast(text)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 1900)
  }, [])
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  // 技能树
  const [selected, setSelected] = useState(null)
  const [zoom, setZoom] = useState(1)

  // 关卡
  const [activeStage, setActiveStage] = useState(0)
  const [runKey, setRunKey] = useState(0)
  const [hud, setHud] = useState(null)
  const [paused, setPaused] = useState(false)
  const [result, setResult] = useState(null)
  const pausedRef = useRef(false)
  pausedRef.current = paused
  const gameRef = useRef(null)
  const canvasRef = useRef(null)
  const screenRef = useRef(screen)
  screenRef.current = screen
  const resultRef = useRef(result)
  resultRef.current = result

  const stage = STAGES[activeStage] || STAGES[0]
  const stats = useMemo(() => aggregateStats(account), [account])
  const level = levelInfo(account.xp + (hud?.xpGained || 0))
  const unlockedCount = unlockedStageCount(account)
  const newPending = isNewStagePending(account)

  // 进入游玩：挂载引擎
  useEffect(() => {
    if (screen !== 'play') return undefined
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const engine = createGame({
      canvas,
      account: accountRef.current,
      stageIndex: activeStage,
      getSfxEnabled: () => accountRef.current.settings?.sfx !== false,
      onHud: (snapshot) => setHud(snapshot),
      onEnd: (payload) => {
        const prev = accountRef.current
        const recorded = recordProgress(prev, payload.stageIndex, payload.percent)
        const next = {
          ...recorded.account,
          started: true,
          coins: recorded.account.coins + payload.coins,
          stars: recorded.account.stars + payload.stars,
          gems: recorded.account.gems + payload.gems,
          xp: recorded.account.xp + payload.xp,
          totalChopped: recorded.account.totalChopped + payload.kills,
          runs: recorded.account.runs + 1,
        }
        commit(next)
        setResult({
          ...payload,
          newlyUnlocked: recorded.newlyUnlocked,
          unlockedStage: recorded.unlockedStage,
          best: recorded.best,
          rewards: {
            coins: payload.coins,
            stars: payload.stars,
            gems: payload.gems,
            xp: payload.xp,
          },
        })
      },
    })
    gameRef.current = engine
    setHud(null)
    return () => {
      engine.destroy()
      if (gameRef.current === engine) gameRef.current = null
    }
  }, [screen, activeStage, runKey, commit])

  // ESC 暂停 / 继续
  useEffect(() => {
    if (screen !== 'play') return undefined
    const onKey = (event) => {
      if (event.code !== 'Escape') return
      if (resultRef.current) return
      if (pausedRef.current) {
        setPaused(false)
        gameRef.current?.resume()
      } else {
        setPaused(true)
        gameRef.current?.pause()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen])

  // 暂停状态同步到引擎（切换界面等）
  useEffect(() => {
    if (screen !== 'play') return
    if (!gameRef.current) return
    if (paused) gameRef.current.pause()
    else if (!result) gameRef.current.resume()
  }, [paused, screen, result])

  const openPlay = (stageIndex) => {
    setPaused(false)
    setResult(null)
    setHud(null)
    setActiveStage(stageIndex)
    setRunKey((k) => k + 1)
    setScreen('play')
  }

  const goTree = () => {
    setOverlay(null)
    setResult(null)
    setPaused(false)
    setScreen('tree')
  }

  const startFromTree = () => {
    const next = { ...accountRef.current, started: true }
    if (!next.started || !accountRef.current.started) commit(next)
    openPlay(next.currentStage)
  }

  // 继续游戏
  const continueGame = () => {
    const next = { ...accountRef.current, started: true }
    commit(next)
    setScreen('tree')
  }

  const selectStage = (index) => {
    if (!isStageUnlocked(account, index)) {
      showToast(stageStatusText(account, index))
      return
    }
    commit({ ...account, currentStage: index })
    setScreen('tree')
  }

  // 技能操作
  const selectOrUpgrade = (skillId) => {
    if (selected === skillId) {
      doUpgrade(skillId)
    } else {
      setSelected(skillId)
    }
  }

  const doUpgrade = (skillId) => {
    const res = upgradeSkill(accountRef.current, skillId)
    if (!res.ok) {
      showToast(res.reason)
      return
    }
    commit(res.account)
    const skill = res.skill
    const lv = (res.account.skills[skillId] || 0)
    showToast(`${skill.name} 提升到 Lv.${lv}/${skill.max}`)
  }

  const doQuickUpgrade = () => {
    const res = quickUpgrade(accountRef.current)
    if (!res.ok) {
      showToast('没有可强化的技能，先去砍点资源吧')
      return
    }
    commit(res.account)
    setSelected(res.skill.id)
    showToast(`快捷强化：共提升 ${res.count} 级 · ${res.skill.name} Lv.${res.account.skills[res.skill.id]}/${res.skill.max}`)
  }

  const doFindUpgradable = () => {
    const options = SKILLS.filter((skill) => canUpgrade(accountRef.current, skill.id).ok)
    if (!options.length) {
      showToast('暂时没有能强化的技能')
      return
    }
    const idx = options.findIndex((s) => s.id === selected)
    const next = options[(idx + 1) % options.length]
    setSelected(next.id)
    setZoom(1)
    showToast(`可强化：${next.name}`)
  }

  const doRebirth = () => {
    commit(rebirth(accountRef.current))
    setSelected(null)
    setOverlay(null)
    showToast('已转生，进度重置为初始状态')
  }

  const toggleSfx = () => {
    commit({
      ...accountRef.current,
      settings: { ...accountRef.current.settings, sfx: accountRef.current.settings?.sfx === false },
    })
  }

  const togglePause = (nextPaused) => {
    setPaused(nextPaused)
    if (nextPaused) gameRef.current?.pause()
    else gameRef.current?.resume()
  }

  const endRun = () => {
    setPaused(false)
    gameRef.current?.endRun()
  }

  const replayStage = () => {
    openPlay(activeStage)
  }

  const selectedSkill = selected ? SKILL_MAP[selected] : null

  return (
    <div className={`app screen-${screen}`}>
      {screen === 'start' && (
        <StartScreen
          onContinue={continueGame}
          onHelp={() => setOverlay('help')}
          onSettings={() => setOverlay('settings')}
          onAchievements={() => setOverlay('achievements')}
        />
      )}

      {screen === 'tree' && (
        <TreeScreen
          account={account}
          stats={stats}
          selected={selected}
          selectedSkill={selectedSkill}
          zoom={zoom}
          unlockedCount={unlockedCount}
          newPending={newPending}
          onSelectOrUpgrade={selectOrUpgrade}
          onUpgrade={doUpgrade}
          onQuick={doQuickUpgrade}
          onFindUpgradable={doFindUpgradable}
          onZoom={setZoom}
          onCenter={() => { setZoom(1); setSelected(null) }}
          onSelectStageScreen={() => setScreen('select')}
          onStart={startFromTree}
          onStageCard={() => setScreen('select')}
          onRebirth={() => setOverlay('rebirth')}
          onMenu={() => { setOverlay(null); setScreen('start') }}
          onHelp={() => setOverlay('help')}
        />
      )}

      {screen === 'select' && (
        <SelectScreen
          account={account}
          onPick={selectStage}
          onBack={() => setScreen('tree')}
        />
      )}

      {screen === 'play' && (
        <div className="play-root">
          <canvas ref={canvasRef} className="play-canvas" />
          <PlayHud
            account={account}
            stage={stage}
            hud={hud}
            level={level}
            stats={stats}
            onPause={() => togglePause(true)}
            onEnd={endRun}
          />
          {paused && !result && (
            <PauseModal
              stage={stage}
              kills={hud?.kills || 0}
              onResume={() => togglePause(false)}
              onEnd={endRun}
            />
          )}
          {result && (
            <ResultModal
              result={result}
              stage={stage}
              onAgain={replayStage}
              onTree={goTree}
            />
          )}
        </div>
      )}

      {overlay === 'help' && <HelpModal onClose={() => setOverlay(null)} />}
      {overlay === 'settings' && (
        <SettingsModal
          account={account}
          onToggleSfx={toggleSfx}
          onClose={() => setOverlay(null)}
        />
      )}
      {overlay === 'achievements' && (
        <AchievementsModal account={account} onClose={() => setOverlay(null)} />
      )}
      {overlay === 'rebirth' && (
        <RebirthModal onConfirm={doRebirth} onClose={() => setOverlay(null)} />
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}

/* ---------------- 开始界面 ---------------- */

function SnowField({ count = 28 }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: `${(i * 37.3) % 100}%`,
        size: 3 + ((i * 7) % 6),
        delay: `${-((i * 1.37) % 12)}s`,
        duration: `${9 + ((i * 3) % 9)}s`,
        opacity: 0.45 + ((i * 13) % 5) * 0.1,
      })),
    [count],
  )
  return (
    <div className="snowfield" aria-hidden="true">
      {flakes.map((f, i) => (
        <span
          key={i}
          style={{
            left: f.left,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animationDelay: f.delay,
            animationDuration: f.duration,
          }}
        />
      ))}
    </div>
  )
}

function StartScreen({ onContinue, onHelp, onSettings, onAchievements }) {
  return (
    <div className="start-screen">
      <div className="start-sky" aria-hidden="true">
        <div className="aurora" />
        <div className="mountain m1" />
        <div className="mountain m2" />
        <div className="mountain m3" />
        <SnowField count={34} />
        <div className="start-trees left">
          <SnowTree />
          <SnowTree small />
        </div>
        <div className="start-trees right">
          <SnowTree small />
          <SnowTree />
        </div>
        <div className="start-sword-deco" aria-hidden="true">
          <span className="deco-blade" />
          <span className="deco-guard" />
          <span className="deco-hilt" />
        </div>
        <div className="start-ground" />
      </div>

      <a className="hub-link" href="../../">← 返回合辑</a>

      <div className="start-content">
        <p className="start-kicker">雪原上的离谱冒险</p>
        <h1 className="start-title">
          <span>长到</span>离谱的剑
        </h1>
        <p className="start-sub">剑越来越长，路越走越远</p>

        <div className="start-actions">
          <button type="button" className="btn btn-green btn-xl" onClick={onContinue}>
            继续游戏
          </button>
          <div className="start-row">
            <button type="button" className="btn btn-cream" onClick={onSettings}>设置</button>
            <button type="button" className="btn btn-cream" onClick={onHelp}>玩法</button>
            <button type="button" className="btn btn-cream" onClick={onAchievements}>成就</button>
          </div>
        </div>

        <div className="sync-tag">
          <span className="sync-dot" />
          进度已同步
        </div>
      </div>
    </div>
  )
}

function SnowTree({ small }) {
  return (
    <div className={`snow-tree ${small ? 'small' : ''}`}>
      <span className="crown c1" />
      <span className="crown c2" />
      <span className="crown c3" />
      <span className="trunk" />
    </div>
  )
}

/* ---------------- 技能树界面 ---------------- */

function TreeScreen({
  account,
  stats,
  selected,
  selectedSkill,
  zoom,
  unlockedCount,
  newPending,
  onSelectOrUpgrade,
  onUpgrade,
  onQuick,
  onFindUpgradable,
  onZoom,
  onCenter,
  onSelectStageScreen,
  onStart,
  onStageCard,
  onRebirth,
  onMenu,
  onHelp,
}) {
  const level = levelInfo(account.xp)
  const stageIndex = account.currentStage
  const stage = STAGES[stageIndex]
  const stagePercent = Math.min(100, Math.floor(account.stageBest?.[stageIndex] || 0))
  const check = selectedSkill ? canUpgrade(account, selectedSkill.id) : null
  const cost = selectedSkill ? skillCost(selectedSkill, account.skills[selectedSkill.id] || 0) : null

  return (
    <div className="tree-screen">
      <div className="screen-bg" aria-hidden="true">
        <SnowField count={18} />
      </div>

      <header className="hud-bar">
        <div className="hud-left">
          <div className="hud-level">
            <span className="hud-badge">Lv.{level.level}</span>
            <div className="hud-xp">
              <div className="hud-xp-fill" style={{ width: `${level.percent}%` }} />
            </div>
            <span className="hud-xp-text">{level.percent}/100</span>
          </div>
          <div className="hud-res">
            <span className="res coin"><i>💰</i>{account.coins}</span>
            <span className="res star"><i>⭐</i>{account.stars}</span>
            <span className="res gem"><i>💎</i>{account.gems}</span>
          </div>
        </div>
        <div className="hud-right">
          <button type="button" className="pill-btn" onClick={onRebirth}>
            转生 <b>{account.rebirths || 0}</b>
          </button>
          <button type="button" className="pill-btn" onClick={onMenu}>主菜单</button>
        </div>
      </header>

      <div className="tree-layout">
        <div className="tree-stage">
          <div className="ring-scene">
            <div
              className="ring-scale"
              style={{ transform: `scale(${zoom})` }}
            >
              <svg viewBox="0 0 760 760" className="tree-svg" role="group" aria-label="技能树">
                <defs>
                  <radialGradient id="ringGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#b9c8ff" stopOpacity="0.55" />
                    <stop offset="65%" stopColor="#8d9cf0" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#8d9cf0" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <circle cx={CENTER} cy={CENTER} r={330} fill="url(#ringGlow)" />
                {RING_RADII.map((r, i) => (
                  <circle
                    key={r}
                    cx={CENTER}
                    cy={CENTER}
                    r={r}
                    className={`ring-line ${i === 5 ? 'outer' : ''}`}
                  />
                ))}
                {/* 分支径向线 */}
                {BRANCHES.map((branch, b) => {
                  const p = nodePos(b, 6)
                  const learned = (account.skills[`b${b}t6`] || 0) > 0
                  return (
                    <line
                      key={b}
                      x1={CENTER}
                      y1={CENTER}
                      x2={p.x}
                      y2={p.y}
                      stroke={learned ? branch.color : 'rgba(150,160,205,0.32)'}
                      strokeWidth={learned ? 5 : 3}
                      strokeDasharray={learned ? undefined : '4 8'}
                      strokeLinecap="round"
                    />
                  )
                })}
                {/* 连线 */}
                {BRANCHES.map((branch, b) =>
                  [1, 2, 3, 4, 5].map((t) => {
                    const a = nodePos(b, t)
                    const c = nodePos(b, t + 1)
                    const learned = (account.skills[`b${b}t${t + 1}`] || 0) > 0
                    return (
                      <line
                        key={`${b}-${t}`}
                        x1={a.x}
                        y1={a.y}
                        x2={c.x}
                        y2={c.y}
                        stroke={learned ? branch.color : 'rgba(160,170,215,0.35)'}
                        strokeWidth={learned ? 6 : 3}
                        strokeLinecap="round"
                        opacity={learned ? 0.95 : 0.8}
                      />
                    )
                  }),
                )}

                {/* 中心圆：出发 */}
                <g
                  className="center-node"
                  role="button"
                  tabIndex={0}
                  aria-label="出发"
                  onClick={onStart}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onStart() }}
                >
                  <circle cx={CENTER} cy={CENTER} r={46} className="center-circle" />
                  <circle cx={CENTER} cy={CENTER} r={38} className="center-circle-inner" />
                  <text x={CENTER} y={CENTER - 4} textAnchor="middle" className="center-icon">⚔</text>
                  <text x={CENTER} y={CENTER + 22} textAnchor="middle" className="center-label">出发</text>
                </g>

                {/* 节点 */}
                {SKILLS.map((skill) => {
                  const pos = nodePos(skill.branch, skill.tier)
                  const lv = account.skills[skill.id] || 0
                  const state = skillState(account, skill)
                  const isSel = selected === skill.id
                  const color = BRANCHES[skill.branch].color
                  const fill = state === 'locked' ? '#5c6382' : state === 'max' ? '#f4c53b' : color
                  return (
                    <g
                      key={skill.id}
                      className={`skill-node state-${state} ${isSel ? 'selected' : ''}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`${skill.name} ${lv}/${skill.max}`}
                      onClick={() => onSelectOrUpgrade(skill.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onSelectOrUpgrade(skill.id)
                        }
                      }}
                    >
                      {isSel && (
                        <circle cx={pos.x} cy={pos.y} r={27} fill="none" stroke="#ffffff" strokeWidth={3} strokeDasharray="5 5" />
                      )}
                      {state !== 'locked' && lv < skill.max && (
                        <circle cx={pos.x} cy={pos.y} r={23} fill="none" stroke={color} strokeOpacity={0.35} strokeWidth={2} />
                      )}
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={20}
                        fill={state === 'locked' ? '#4d5472' : fill}
                        fillOpacity={state === 'locked' ? 0.82 : state === 'available' ? 0.72 : 1}
                        stroke={state === 'locked' ? '#3a4060' : '#ffffff'}
                        strokeWidth={state === 'locked' ? 2 : 2.6}
                        className="node-disc"
                      />
                      <text x={pos.x} y={pos.y + 5.5} textAnchor="middle" className="node-icon">
                        {state === 'locked' ? '🔒' : skill.icon}
                      </text>
                      {lv > 0 && (
                        <>
                          <circle cx={pos.x + 17} cy={pos.y - 16} r={9.5} fill="#1f2747" stroke="#fff" strokeWidth={1.5} />
                          <text x={pos.x + 17} y={pos.y - 12.4} textAnchor="middle" className="node-lv">
                            {lv}
                          </text>
                        </>
                      )}
                    </g>
                  )
                })}
              </svg>
            </div>

            <div className="tree-hint">点选看详情，再点同一节点或强化升级</div>
          </div>

          <div className="tree-bottom">
            <div className="zoom-group">
              <button type="button" className="ctl" aria-label="缩小" onClick={() => onZoom(Math.max(0.72, +(zoom - 0.1).toFixed(2)))}>−</button>
              <button type="button" className="ctl" aria-label="放大" onClick={() => onZoom(Math.min(1.5, +(zoom + 0.1).toFixed(2)))}>＋</button>
              <button type="button" className="ctl wide" onClick={onCenter}>居中</button>
            </div>
            <div className="tree-actions">
              <button type="button" className="ctl wide" onClick={onFindUpgradable}>能强化的</button>
              <button type="button" className="ctl wide gold" onClick={onQuick}>快捷强化</button>
              <button type="button" className="ctl wide" onClick={onSelectStageScreen}>选关</button>
              <button type="button" className="btn btn-green start-btn" onClick={onStart}>
                {newPending ? '出发' : '再来一次当前关'}
              </button>
            </div>
          </div>
        </div>

        <aside className="tree-side">
          <div className="detail-card">
            {selectedSkill ? (
              <SkillDetail
                account={account}
                skill={selectedSkill}
                check={check}
                cost={cost}
                onUpgrade={() => onUpgrade(selectedSkill.id)}
              />
            ) : (
              <div className="detail-empty">
                <h3>技能树</h3>
                <p>六条分支，六层同心圆。学习技能让剑更长、更强。</p>
                <div className="legend">
                  {BRANCHES.map((b) => (
                    <span key={b.name} className="legend-item" style={{ '--c': b.color }}>
                      <i>{b.icon}</i>{b.name}
                    </span>
                  ))}
                </div>
                <button type="button" className="link-btn" onClick={onHelp}>查看玩法说明</button>
              </div>
            )}
          </div>

          <button type="button" className="stage-card" onClick={onStageCard} title="点击选择关卡">
            <div className="stage-card-head">
              <span className="stage-icon">{stage.icon}</span>
              <div>
                <strong>{stage.name}</strong>
                <small>首领 {stage.boss}</small>
              </div>
              <span className="stage-go">›</span>
            </div>
            <div className="stage-progress-row">
              <span>进度</span>
              <b>{stagePercent}%</b>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${stagePercent}%`, background: stage.accent }} />
            </div>
            <div className="stage-card-foot">
              已解锁 {unlockedCount}/{STAGES.length} 关 · 剑长 {((stats.swordLen) / 26).toFixed(1)} 米
            </div>
          </button>
        </aside>
      </div>
    </div>
  )
}

function SkillDetail({ account, skill, check, cost, onUpgrade }) {
  const level = account.skills[skill.id] || 0
  const maxed = level >= skill.max
  const parent = skillParent(skill)
  const parentLearned = !parent || (account.skills[parent.id] || 0) > 0
  const chips = effectChips(skill.per)
  const color = BRANCHES[skill.branch].color
  const statusText = maxed
    ? '已满级'
    : !parentLearned
      ? `需先学会「${parent.name}」`
      : check?.ok
        ? '可以强化'
        : check?.reason || '资源不足'

  return (
    <div className="skill-detail">
      <div className="detail-head">
        <span className="detail-icon" style={{ background: color }}>{skill.icon}</span>
        <div>
          <h3>{skill.name}</h3>
          <p className="detail-branch">{BRANCHES[skill.branch].icon} {BRANCHES[skill.branch].name} · 第 {skill.tier} 层</p>
        </div>
      </div>
      <div className="detail-lv-row">
        <span className="detail-lv">Lv.{level}/{skill.max}</span>
        <span className={`detail-status ${maxed ? 'done' : parentLearned ? 'ok' : 'locked'}`}>{statusText}</span>
      </div>
      <div className="detail-section">
        <span className="detail-label">{maxed ? '效果' : level > 0 ? '下一级效果' : '学会效果'}</span>
        <p className="detail-effect">{skill.id === 'b1t2' ? '蓄满能量后按鼠标右键，释放巨剑回旋横扫' : effectChips(skill.per).map((c) => c.text).join('、')}</p>
        {level > 0 && !maxed && (
          <p className="detail-current">当前：{chips.map((c) => c.text).join('、')}</p>
        )}
      </div>
      {!maxed && (
        <div className="detail-cost">
          <span className="detail-label">强化消耗</span>
          <div className="cost-list">
            <span className={`cost-item ${account.coins < cost.coins ? 'lack' : ''}`}>💰 金币 <b>{account.coins}/{cost.coins}</b></span>
            {cost.stars > 0 && (
              <span className={`cost-item ${account.stars < cost.stars ? 'lack' : ''}`}>⭐ 星星 <b>{account.stars}/{cost.stars}</b></span>
            )}
            {cost.gems > 0 && (
              <span className={`cost-item ${account.gems < cost.gems ? 'lack' : ''}`}>💎 宝石 <b>{account.gems}/{cost.gems}</b></span>
            )}
          </div>
        </div>
      )}
      <button
        type="button"
        className={`btn ${check?.ok ? 'btn-green' : 'btn-disabled'}`}
        disabled={!check?.ok}
        onClick={onUpgrade}
      >
        {maxed ? '已满级' : '强化'}
      </button>
      <p className="detail-tip">点选看详情，再点同一节点或强化升级</p>
    </div>
  )
}

/* ---------------- 选关界面 ---------------- */

function SelectScreen({ account, onPick, onBack }) {
  const current = account.currentStage
  return (
    <div className="select-screen">
      <div className="screen-bg" aria-hidden="true">
        <SnowField count={16} />
      </div>
      <header className="sub-header">
        <button type="button" className="round-back" aria-label="返回" onClick={onBack}>‹</button>
        <h2>选择关卡</h2>
        <span className="header-spacer" />
      </header>

      <div className="stage-grid">
        {STAGES.map((stage, index) => {
          const unlocked = isStageUnlocked(account, index)
          const status = stageStatusText(account, index)
          const percent = unlocked ? Math.min(100, Math.floor(account.stageBest?.[index] || 0)) : 0
          const completed = percent >= 100
          return (
            <button
              key={stage.id}
              type="button"
              className={`stage-tile ${unlocked ? '' : 'locked'} ${completed ? 'done' : ''} ${index === current ? 'current' : ''}`}
              onClick={() => onPick(index)}
              aria-label={`${stage.name} ${status}`}
            >
              <span className="slime-badge" aria-hidden="true">
                <span className="slime-body" />
              </span>
              <span className="tile-icon" style={{ background: `${stage.accent}22`, borderColor: `${stage.accent}88` }}>
                {unlocked ? stage.icon : '🔒'}
              </span>
              <strong className="tile-name">{stage.name}</strong>
              <span className="tile-boss">首领 {stage.boss}</span>
              <span className={`tile-status ${completed ? 'done' : unlocked ? 'open' : 'lock'}`}>{status}</span>
              <span className="tile-progress">
                <span className="progress-track">
                  <span className="progress-fill" style={{ width: `${percent}%`, background: stage.accent }} />
                </span>
                <em>{unlocked ? `${percent}%` : '—'}</em>
              </span>
            </button>
          )
        })}
      </div>

      <footer className="select-footer">
        <button type="button" className="btn btn-cream btn-wide" onClick={onBack}>返回</button>
      </footer>
    </div>
  )
}

/* ---------------- 游玩 HUD ---------------- */

function PlayHud({ account, stage, hud, level, stats, onPause, onEnd }) {
  const stamina = hud?.stamina ?? stats.staminaMax
  const staminaMax = hud?.staminaMax ?? stats.staminaMax
  const staminaPct = Math.max(0, Math.min(100, (stamina / staminaMax) * 100))
  const percent = Math.floor(hud?.percent || 0)
  const energy = hud?.energy || 0
  const sweepUnlocked = stats.sweepUnlocked
  const coins = account.coins + (hud?.coins || 0)
  const stars = account.stars + (hud?.stars || 0)
  const gems = account.gems + (hud?.gems || 0)
  const blockers = hud?.blockers || []
  const engaged = hud?.engaged || null
  const blocked = !!hud?.blocked

  return (
    <>
      <div className="play-top-left">
        <div className="vital">
          <span className="vital-icon">❤️</span>
          <div className="vital-bar stamina">
            <div className="vital-fill" style={{ width: `${staminaPct}%` }} />
            <span className="vital-label">
              {hud?.exhaustIn > 0
                ? `体力耗尽 · ${hud.exhaustIn.toFixed(1)} 秒后结算`
                : `体力 ${Math.ceil(stamina)}/${Math.round(staminaMax)}`}
            </span>
          </div>
        </div>
        <div className="vital">
          <span className="vital-icon badge">Lv.{level.level}</span>
          <div className="vital-bar xp">
            <div className="vital-fill" style={{ width: `${level.percent}%` }} />
          </div>
          <span className="vital-small">{level.percent}%</span>
        </div>
        <div className="play-res">
          <span className="res coin"><i>💰</i>{coins}</span>
          <span className="res star"><i>⭐</i>{stars}</span>
          <span className="res gem"><i>💎</i>{gems}</span>
        </div>
      </div>

      <div className="play-top-center">
        <div className="stage-progress-box">
          <div className="sp-head">
            <span className="sp-stage">{stage.icon} {stage.name}</span>
            <span className="sp-boss">首领 {stage.boss}</span>
            <span className="sp-percent">{percent}%</span>
          </div>
          <div className="sp-track">
            <div className="sp-fill" style={{ width: `${percent}%`, background: `linear-gradient(90deg, ${stage.accent}, #ffe066)` }} />
            <span className="sp-crown" style={{ left: `${Math.min(97, Math.max(2, percent))}%` }} title="关卡进度">👑</span>
            {blockers.map((b) => (
              <span
                key={`${b.kind}-${b.index}`}
                className={`sp-blocker ${b.kind} ${b.dead ? 'dead' : ''}`}
                style={{ left: `${Math.min(98, Math.max(2, b.percent))}%` }}
                title={b.kind === 'boss' ? `首领 ${stage.boss}` : `精英 ${b.index + 1}/4`}
                aria-hidden="true"
              >
                {b.kind === 'boss' ? '👹' : '💀'}
              </span>
            ))}
            <span className="sp-flag" aria-hidden="true">🏁</span>
            <span className="sp-slime" style={{ left: `${Math.min(97, Math.max(2, percent))}%` }} aria-hidden="true">
              <span className="slime-body" />
            </span>
          </div>
          {engaged && !engaged.blocked && (
            <div className="sp-engage">
              {engaged.name} 挡在前方 · 血量 {engaged.hp}/{engaged.maxHp}
            </div>
          )}
          {engaged && engaged.blocked && (
            <div className="sp-engage blocking">
              {engaged.kind === 'boss'
                ? `${engaged.name} 拦住了去路！击败首领才能通关 · 砍伐不再回复体力`
                : `${engaged.name} 拦住了去路！击败精英才能继续前进 · 砍伐不再回复体力`}
              <span className="sp-engage-bar">
                <span style={{ width: `${Math.round(engaged.ratio * 100)}%` }} />
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="play-top-right">
        <span className="play-timer">⏱ {formatTime(hud?.time || 0)}</span>
        <button type="button" className="btn btn-green btn-small" onClick={onEnd}>结算</button>
        <button type="button" className="pause-btn" aria-label="暂停" onClick={onPause}>
          <span /><span />
        </button>
      </div>

      <div className="play-bottom-left">
        <span className="sword-len">剑长 <b>{((hud?.swordMeters ?? stats.swordLen / 26)).toFixed(1)}</b> 米</span>
        <span className="chop-count">砍断 {hud?.kills || 0} 个</span>
      </div>

      <div className="play-bottom-center">
        <div className={`energy-box ${sweepUnlocked ? '' : 'locked'} ${energy >= 1 && sweepUnlocked ? 'ready' : ''}`}>
          <div className="energy-bar">
            <div className="energy-fill" style={{ width: `${Math.round(energy * 100)}%` }} />
          </div>
          <span className="energy-label">
            {sweepUnlocked ? (energy >= 1 ? '能量已满 · 右键释放巨剑横扫' : '能量 · 蓄满后右键释放巨剑横扫') : '在技能树学会「巨剑横扫」后解锁'}
          </span>
        </div>
      </div>
    </>
  )
}

/* ---------------- 弹窗 ---------------- */

function Modal({ title, subtitle, children, onClose, wide }) {
  return (
    <div className="modal-mask" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => { if (e.target === e.currentTarget && onClose) onClose() }}>
      <div className={`modal ${wide ? 'wide' : ''}`}>
        <h2 className="modal-title">{title}</h2>
        {subtitle && <p className="modal-subtitle">{subtitle}</p>}
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

function HelpModal({ onClose }) {
  const rules = [
    { n: 1, icon: '🚶', text: '角色自动前进，体力值随时间减少；砍伐回复体力并掉落金币。' },
    { n: 2, icon: '🖱️', text: '大剑自动旋转，移动鼠标吸附并拾取金币、星星与宝石。' },
    { n: 3, icon: '🌀', text: '学会「巨剑横扫」后，能量蓄满按右键或空格释放范围斩击。' },
    { n: 4, icon: '🏁', text: '每关有 4 个精英拦住去路，击败它们才能前进；被拦住时两侧仍会刷新物品，但砍伐不再回复体力。再打败关底首领即可通关并解锁下一关。' },
  ]
  return (
    <Modal title="玩法" onClose={onClose}>
      <ol className="rules">
        {rules.map((r) => (
          <li key={r.n}>
            <span className="rule-n">{r.n}</span>
            <span className="rule-icon">{r.icon}</span>
            <span className="rule-text">{r.text}</span>
          </li>
        ))}
      </ol>
      <div className="modal-actions">
        <button type="button" className="btn btn-cream btn-wide" onClick={onClose}>返回</button>
      </div>
    </Modal>
  )
}

function SettingsModal({ account, onToggleSfx, onClose }) {
  return (
    <Modal title="设置" onClose={onClose}>
      <div className="setting-row">
        <div>
          <strong>音效</strong>
          <small>砍伐、拾取和技能音效</small>
        </div>
        <button
          type="button"
          className={`switch ${account.settings?.sfx !== false ? 'on' : ''}`}
          aria-pressed={account.settings?.sfx !== false}
          onClick={onToggleSfx}
        >
          <span />
        </button>
      </div>
      <p className="setting-note">进度会自动保存到本机，每次强化、选关和结束本局都会同步。</p>
      <div className="modal-actions">
        <button type="button" className="btn btn-cream btn-wide" onClick={onClose}>返回</button>
      </div>
    </Modal>
  )
}

function AchievementsModal({ account, onClose }) {
  const badges = [
    { name: '初次出征', desc: '完成 1 局游戏', got: account.runs >= 1, icon: '🌱' },
    { name: '伐木达人', desc: '累计砍断 100 个路障', got: account.totalChopped >= 100, icon: '🔨' },
    { name: '小有积蓄', desc: '累计拥有 500 金币', got: account.coins >= 500, icon: '💰' },
    { name: '转生者', desc: '完成 1 次转生', got: account.rebirths >= 1, icon: '🔥' },
  ]
  return (
    <Modal title="成就" onClose={onClose}>
      <div className="achievement-list">
        {badges.map((b) => (
          <div key={b.name} className={`achievement ${b.got ? 'got' : ''}`}>
            <span className="ach-icon">{b.got ? b.icon : '🔒'}</span>
            <div>
              <strong>{b.name}</strong>
              <small>{b.desc}</small>
            </div>
            <span className="ach-state">{b.got ? '已达成' : '未达成'}</span>
          </div>
        ))}
      </div>
      <p className="setting-note">累计砍断 {account.totalChopped} 个 · 游玩 {account.runs} 局</p>
      <div className="modal-actions">
        <button type="button" className="btn btn-cream btn-wide" onClick={onClose}>返回</button>
      </div>
    </Modal>
  )
}

function RebirthModal({ onConfirm, onClose }) {
  return (
    <Modal title="转生" subtitle="确定要转生吗？" onClose={onClose}>
      <p className="rebirth-text">
        转生会把金币、星星、宝石、等级、技能和关卡进度全部重置为初始状态，
        但会保留转生次数，之后可以重新挑战并开启城堡与无限关卡。
      </p>
      <div className="modal-actions two">
        <button type="button" className="btn btn-cream" onClick={onClose}>再想想</button>
        <button type="button" className="btn btn-green" onClick={onConfirm}>确认转生</button>
      </div>
    </Modal>
  )
}

function PauseModal({ stage, kills, onResume, onEnd }) {
  return (
    <div className="modal-mask pause-mask" role="dialog" aria-modal="true" aria-label="暂停">
      <div className="modal pause-modal">
        <h2 className="modal-title">暂停</h2>
        <p className="modal-subtitle">{stage.name} 砍断 {kills} 个</p>
        <div className="modal-body">
          <div className="pause-actions">
            <button type="button" className="btn btn-green btn-wide" onClick={onResume}>继续</button>
            <button type="button" className="btn btn-cream btn-wide" onClick={onEnd}>结束本局</button>
          </div>
          <p className="pause-note">结束后会结算本局带出的金币、星星和宝石。</p>
        </div>
      </div>
    </div>
  )
}

function ResultModal({ result, stage, onAgain, onTree }) {
  const unlockedStage = result.newlyUnlocked && result.unlockedStage >= 0 ? STAGES[result.unlockedStage] : null
  return (
    <div className="modal-mask result-mask" role="dialog" aria-modal="true" aria-label="本局结算">
      <div className="modal result-modal">
        <h2 className="modal-title">{result.cleared ? '通关！' : '本局结算'}</h2>
        <p className="modal-subtitle">
          {stage.name} · 进度 {result.percent}%{result.cleared ? ' · 已通关' : ''}
        </p>
        {unlockedStage && (
          <div className="unlock-banner">🎉 解锁新关卡：{unlockedStage.icon} {unlockedStage.name}（首领 {unlockedStage.boss}）</div>
        )}
        <div className="result-grid">
          <div><span>用时</span><b>{formatTime(result.time)}</b></div>
          <div><span>砍断</span><b>{result.kills}</b></div>
          <div><span>金币</span><b>+{result.rewards.coins}</b></div>
          <div><span>星星</span><b>+{result.rewards.stars}</b></div>
          <div><span>宝石</span><b>+{result.rewards.gems}</b></div>
          <div><span>经验</span><b>+{result.rewards.xp}</b></div>
        </div>
        {!result.cleared && result.percent < 100 && (
          <p className="result-note">当前关卡进度 {result.percent}%，达到 100% 才能解锁下一关。</p>
        )}
        <div className="modal-actions two">
          <button type="button" className="btn btn-cream" onClick={onTree}>返回技能树</button>
          <button type="button" className="btn btn-green" onClick={onAgain}>再来一次</button>
        </div>
      </div>
    </div>
  )
}
