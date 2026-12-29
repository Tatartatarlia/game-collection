import { useEffect, useMemo, useState } from 'react'
import {
  CARD_IDS,
  CARDS,
  RULES,
  REROLL_COST,
  RULE_REROLL_COST,
  SAVE_KEY,
  SHOP_COST,
  acceptOffer,
  acceptRule,
  beginPick,
  buyLimit,
  buyUpgrade,
  cancelCard,
  cardInfo,
  chooseCup,
  chooseDoubleCup,
  continueReveal,
  createMeta,
  deserialize,
  guessSweetest,
  handLimit,
  leaveShop,
  metaForNewRun,
  newRun,
  normalizeLoadedSave,
  runFinished,
  nextAfterResult,
  playOnCup,
  rerollOffer,
  rerollRule,
  selectCard,
  serialize,
} from './game.js'
import portrait from './assets/tartaglia.jpg'

const PORTRAIT = portrait

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    const loaded = raw ? deserialize(raw) : null
    const normalized = normalizeLoadedSave(loaded)
    if (!normalized) {
      localStorage.removeItem(SAVE_KEY)
      return null
    }
    localStorage.setItem(SAVE_KEY, serialize(normalized))
    return normalized
  } catch {
    return null
  }
}

function writeSave(state) {
  if (!state || state.phase === 'menu') return
  const normalized = normalizeLoadedSave(state)
  if (!normalized) {
    localStorage.removeItem(SAVE_KEY)
    return
  }
  localStorage.setItem(SAVE_KEY, serialize(normalized))
}

function drinkTone(sweet) {
  if (sweet < 0) return '#7ec8c3'
  if (sweet >= 9) return '#f0b4d8'
  if (sweet >= 5) return '#e7a15a'
  return '#d9c27a'
}

export default function App() {
  const [saved, setSaved] = useState(() => loadSave())
  const [state, setState] = useState(null)
  const [help, setHelp] = useState(false)
  const [menu, setMenu] = useState(false)
  const [guessing, setGuessing] = useState(false)
  const [confirmNew, setConfirmNew] = useState(false)

  useEffect(() => {
    if (state) writeSave(state)
  }, [state])

  const cardViews = useMemo(() => {
    if (!state) return []
    return state.hand.map((id, index) => ({
      key: `${id}-${index}`,
      id,
      info: cardInfo(id, state.cardLevels[id]),
    }))
  }, [state])

  function startFresh(meta) {
    const next = newRun(meta || createMeta())
    setState(next)
    setSaved(next)
    setMenu(false)
    setConfirmNew(false)
    setGuessing(false)
  }

  function continueRun() {
    const current = loadSave()
    if (!current) return
    setState(current)
    setMenu(false)
    setGuessing(false)
  }

  function update(next) {
    setState(next)
    setSaved(next)
  }

  if (!state) {
    return (
      <div className="tavern menu-screen">
        <div className="menu-card">
          <img src={PORTRAIT} alt="达达利亚" />
          <p className="eyebrow">饮料对决</p>
          <h1>与达达利亚一起喝饮料</h1>
          <p>三杯里选一杯。甜度会变成饱腹值，先到上限的一方输掉。</p>
          <div className="menu-actions">
            <button type="button" className="primary" disabled={!saved || runFinished(saved)} onClick={continueRun}>
              继续
            </button>
            <button type="button" onClick={() => (saved ? setConfirmNew(true) : startFresh())}>
              新开一局
            </button>
            <button type="button" onClick={() => setHelp(true)}>
              规则
            </button>
          </div>
          {confirmNew && (
            <div className="confirm">
              <p>
                {runFinished(saved)
                  ? saved.outcome === 'clear'
                    ? '三章已经全部赢下。只能新开一局，等级、手牌上限、摩拉和卡牌等级都会恢复为初始状态。'
                    : '上一局已经输掉。新开一局会把等级、手牌上限、摩拉和卡牌等级恢复为初始状态。'
                  : '新开一局会覆盖当前进度。等级、摩拉和已强化的手牌会保留。'}
              </p>
              <button type="button" className="primary" onClick={() => startFresh(metaForNewRun(saved))}>
                确认新开
              </button>
              <button type="button" onClick={() => setConfirmNew(false)}>
                取消
              </button>
            </div>
          )}
        </div>
        {help && <Help onClose={() => setHelp(false)} />}
      </div>
    )
  }

  const rule = state.rule ? RULES[state.rule] : null
  const pending = state.pendingRule ? RULES[state.pendingRule] : null

  return (
    <div className="tavern">
      <header className="topbar">
        <div className="wallet">
          <strong>{state.mora} 摩拉</strong>
          <span>等级 {state.level}</span>
        </div>
        <div className="progress">
          <span>
            第 {state.chapter} 章　第 {state.duel} 局
          </span>
          <span>第 {state.round} 轮</span>
        </div>
        <div className="top-actions">
          <button type="button" onClick={() => setHelp(true)} aria-label="规则">
            ?
          </button>
          <button type="button" onClick={() => setMenu(true)} aria-label="菜单">
            ☰
          </button>
        </div>
      </header>

      {rule && state.phase !== 'rule' && (
        <div className="rule-banner">
          <strong>本局规则：{rule.name}</strong>
          <span>{rule.text}</span>
        </div>
      )}

      <main className="stage">
        <section className="table">
          <img className="portrait" src={PORTRAIT} alt="达达利亚" />
          <p className="speech">{state.log}</p>

          {state.phase === 'offer' && (
            <div className="bottles">
              {state.offer.map((drink) => (
                <article key={drink.id} className="bottle">
                  <span className="liquid" style={{ background: drinkTone(drink.sweet) }} />
                  <strong>{drink.name}</strong>
                  <em>{drink.kind === 'mirror' ? '?' : drink.sweet}</em>
                </article>
              ))}
            </div>
          )}

          {state.cups.length > 0 && state.phase !== 'offer' && (
            <div className="cups">
              {state.cups.map((cup, index) => {
                const picked = state.doublePicks.includes(cup.id)
                return (
                  <button
                    key={cup.id}
                    type="button"
                    className={picked ? 'cup picked' : 'cup'}
                    onClick={() => onCup(cup.id)}
                  >
                    <span className="glass">
                      {cup.revealed ? <b>{cup.sweet}</b> : <b>?</b>}
                      {cup.spiced && <i>×料</i>}
                    </span>
                    <small>第 {index + 1} 杯</small>
                  </button>
                )
              })}
            </div>
          )}

          {state.phase === 'offer' && (
            <div className="reward">
              <span>挑战奖励</span>
              <strong>{state.rewardNote}</strong>
              <em>摩拉 +{state.reward}</em>
            </div>
          )}
        </section>

        <aside className="board">
          <h2>饱腹值</h2>
          <div className="meters">
            <Meter name="达达利亚" value={state.tartSat} limit={state.tartLimit} tone="foe" />
            <Meter name="你" value={state.playerSat} limit={state.playerLimit} tone="you" />
          </div>
          <p>手牌 {state.hand.length}/{handLimit(state.level)}</p>
        </aside>
      </main>

      <footer className="dock">
        <div className="hand">
          {cardViews.length === 0 && <p className="empty-hand">还没有手牌。喝完一杯后会抽一张。</p>}
          {cardViews.map((card) => (
            <button
              key={card.key}
              type="button"
              className={state.selectedCard === card.id ? 'card selected' : 'card'}
              onClick={() => update(selectCard(state, card.id))}
              disabled={state.phase !== 'cards'}
            >
              <strong>{card.info.name}</strong>
              <span>{card.info.levelLabel}</span>
              <em>{card.info.text}</em>
              <small>饱腹值要求 {card.info.req}</small>
            </button>
          ))}
        </div>

        <div className="actions">
          {state.phase === 'offer' && (
            <>
              <button type="button" onClick={() => update(rerollOffer(state, Math.random))}>
                更改 {state.freeReroll ? 0 : REROLL_COST}
              </button>
              <button type="button" className="primary" onClick={() => update(acceptOffer(state, Math.random))}>
                就是它了
              </button>
            </>
          )}
          {state.phase === 'cards' && !state.selectedCard && (
            <button type="button" className="primary" onClick={() => update(beginPick(state))}>
              去选杯
            </button>
          )}
          {state.selectedCard && (
            <button type="button" onClick={() => update(cancelCard(state))}>
              取消
            </button>
          )}
          {state.phase === 'pick' && (
            <button
              type="button"
              className={guessing ? 'primary' : ''}
              disabled={state.guessUsed}
              onClick={() => setGuessing((value) => !value)}
            >
              {state.guessUsed ? '已猜过' : guessing ? '取消猜甜度' : '猜甜度'}
            </button>
          )}
          {state.phase === 'reveal' && (
            <button type="button" className="primary" onClick={() => update(continueReveal(state, Math.random))}>
              继续
            </button>
          )}
          {state.phase === 'result' && (
            <button type="button" className="primary" onClick={() => update(nextAfterResult(state, Math.random))}>
              继续
            </button>
          )}
        </div>
      </footer>

      {state.phase === 'rule' && pending && (
        <div className="overlay">
          <div className="dialog">
            <p className="eyebrow">达达利亚改规则</p>
            <h2>{pending.name}</h2>
            <p>{pending.text}</p>
            <div className="menu-actions">
              <button type="button" className="primary" onClick={() => update(acceptRule(state, Math.random))}>
                接受
              </button>
              <button type="button" onClick={() => update(rerollRule(state, Math.random))}>
                更改 {RULE_REROLL_COST}
              </button>
            </div>
          </div>
        </div>
      )}

      {state.phase === 'result' && (
        <div className="overlay soft">
          <div className="dialog result">
            <p className="eyebrow">本局结果</p>
            <h2>{state.outcome === 'win' ? '你赢了' : state.outcome === 'draw' ? '平局' : '你输了'}</h2>
            <div className="meters">
              <Meter name="达达利亚" value={state.tartSat} limit={state.tartLimit} tone="foe" />
              <Meter name="你" value={state.playerSat} limit={state.playerLimit} tone="you" />
            </div>
            <p>{state.log}</p>
            <button type="button" className="primary" onClick={() => update(nextAfterResult(state, Math.random))}>
              继续
            </button>
          </div>
        </div>
      )}

      {state.phase === 'shop' && (
        <div className="overlay">
          <div className="dialog shop">
            <p className="eyebrow">局间强化</p>
            <h2>花摩拉准备下一局</h2>
            <p>当前 {state.mora} 摩拉。每项 {SHOP_COST} 摩拉。</p>
            <div className="shop-list">
              {CARD_IDS.map((id) => (
                <button key={id} type="button" onClick={() => update(buyUpgrade(state, id))}>
                  强化{CARDS[id].name}
                  <small>
                    {cardInfo(id, state.cardLevels[id]).levelLabel} →{' '}
                    {state.cardLevels[id] >= 4 ? '已满' : cardInfo(id, state.cardLevels[id] + 1).levelLabel}
                  </small>
                </button>
              ))}
              <button type="button" onClick={() => update(buyLimit(state))}>
                提高上限
                <small>饱腹上限 +3</small>
              </button>
            </div>
            <button type="button" className="primary" onClick={() => update(leaveShop(state, Math.random))}>
              下一局
            </button>
          </div>
        </div>
      )}

      {state.phase === 'ending' && (
        <div className="overlay">
          <div className="dialog">
            <p className="eyebrow">{state.outcome === 'clear' ? '通关' : '本轮结束'}</p>
            <h2>{state.outcome === 'clear' ? '达达利亚喝到认输' : '饱腹值到了上限'}</h2>
            <p>
              {runFinished(state)
                ? '只能新开一局。等级、手牌上限、摩拉和卡牌等级都会恢复为初始状态。'
                : `等级 ${state.level}，摩拉 ${state.mora}。再开一局会保留这些进度。`}
            </p>
            <button type="button" className="primary" onClick={() => startFresh(metaForNewRun(state))}>
              再来一轮
            </button>
          </div>
        </div>
      )}

      {menu && (
        <div className="overlay">
          <div className="dialog">
            <h2>菜单</h2>
            <p>进度会自动保存。回到这里可以继续。</p>
            <div className="menu-actions">
              <button type="button" className="primary" onClick={() => setMenu(false)}>
                继续喝
              </button>
              <button
                type="button"
                onClick={() => {
                  setState(null)
                  setMenu(false)
                }}
              >
                回到标题
              </button>
            </div>
          </div>
        </div>
      )}

      {help && <Help onClose={() => setHelp(false)} />}
    </div>
  )

  function onCup(cupId) {
    if (state.phase === 'cards' && state.selectedCard === 'double') {
      update(chooseDoubleCup(state, cupId, Math.random))
      return
    }
    if (state.phase === 'cards' && state.selectedCard) {
      update(playOnCup(state, cupId, Math.random))
      return
    }
    if (state.phase === 'pick' && guessing) {
      update(guessSweetest(state, cupId))
      setGuessing(false)
      return
    }
    if (state.phase === 'pick') update(chooseCup(state, cupId, Math.random))
  }
}

function Meter({ name, value, limit, tone }) {
  const ratio = Math.max(0, Math.min(1, value / limit))
  return (
    <div className={`meter ${tone}`}>
      <span>{name}</span>
      <strong>{value}</strong>
      <i style={{ width: `${ratio * 100}%` }} />
      <small>上限 {limit}</small>
    </div>
  )
}

function Help({ onClose }) {
  return (
    <div className="overlay">
      <div className="dialog help">
        <h2>规则</h2>
        <p>每轮三瓶饮料先亮出甜度，再倒进杯子打乱。点「去选杯」，点哪杯就喝哪杯，剩下的由达达利亚选一杯。喝了甜度几，饱腹值就加几。谁先到上限，谁就输了。</p>
        <p>达达利亚每喝三杯会改一次规则：甜度×2、甜度×3，甚至端出镜像瓶。每轮第一次更改免费，之后要花摩拉。</p>
        <p>喝完获得一张手牌。查杯翻开一杯，加料让一杯甜度翻倍，双份让你喝两杯，推腹把你这轮涨的饱腹值推给达达利亚。饱腹值达到要求才能出牌。每局之间可以花摩拉强化。</p>
        <p>打完一轮自动保存，标题页可以继续。</p>
        <button type="button" className="primary" onClick={onClose}>
          知道了
        </button>
      </div>
    </div>
  )
}
