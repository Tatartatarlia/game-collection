import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BOX_PRICE,
  INITIAL_COINS,
  ITEM_BY_KEY,
  SELL_RATIO,
  TIERS,
  WORK_REWARD,
  accountStats,
  bagList,
  drawBoxes,
  formatCoins,
  formatSigned,
  formatTime,
  loadAccount,
  resetAccount,
  saveAccount,
  sellAll,
  sellItem,
  sellPrice,
  workReward,
} from './logic.js'

const WORK_SECONDS = 2.2

const TIER_ORDER = Object.fromEntries(TIERS.map((tier, index) => [tier.id, index]))

function GiftBox({ shaking }) {
  return (
    <div className={`giftbox-wrap${shaking ? ' shaking' : ''}`}>
      <svg className="giftbox" viewBox="0 0 260 240" role="img" aria-label="甜点盲盒礼盒">
        <defs>
          <linearGradient id="gb-body" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff9dbb" />
            <stop offset="0.55" stopColor="#f76b97" />
            <stop offset="1" stopColor="#dc4d7d" />
          </linearGradient>
          <linearGradient id="gb-lid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffc2d4" />
            <stop offset="1" stopColor="#f77da3" />
          </linearGradient>
          <linearGradient id="gb-ribbon" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffe27a" />
            <stop offset="1" stopColor="#f5b83b" />
          </linearGradient>
        </defs>
        <ellipse cx="130" cy="226" rx="94" ry="12" fill="rgba(140,60,95,0.18)" />
        <rect x="44" y="104" width="172" height="112" rx="18" fill="url(#gb-body)" stroke="#c74371" strokeWidth="5" />
        <rect x="106" y="104" width="48" height="112" fill="url(#gb-ribbon)" stroke="#d99a22" strokeWidth="3" />
        <rect x="28" y="72" width="204" height="44" rx="14" fill="url(#gb-lid)" stroke="#c74371" strokeWidth="5" />
        <rect x="106" y="72" width="48" height="44" fill="url(#gb-ribbon)" stroke="#d99a22" strokeWidth="3" />
        <path
          d="M130 72 C110 42 76 30 66 48 C57 65 90 76 130 72 Z"
          fill="url(#gb-ribbon)"
          stroke="#d99a22"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M130 72 C150 42 184 30 194 48 C203 65 170 76 130 72 Z"
          fill="url(#gb-ribbon)"
          stroke="#d99a22"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <circle cx="130" cy="72" r="12" fill="#ffe98a" stroke="#d99a22" strokeWidth="4" />
        <g fill="#fff2b8">
          <path d="M58 150 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4 z" />
          <path d="M198 138 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z" />
          <path d="M186 186 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5 z" />
        </g>
      </svg>
    </div>
  )
}

function TierBadge({ tier, name }) {
  return (
    <span className="tier-badge" data-tier={tier}>
      {name}
    </span>
  )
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

  const [toast, setToast] = useState(null)
  const toastTimer = useRef(0)
  const showToast = useCallback((text) => {
    setToast(text)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 1900)
  }, [])

  // 拆盒
  const [opening, setOpening] = useState(false)
  const [shaking, setShaking] = useState(false)
  const [reveal, setReveal] = useState(null)
  const drawTimer = useRef(0)

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current)
      window.clearTimeout(drawTimer.current)
    },
    [],
  )

  const stats = useMemo(() => accountStats(account), [account])
  const bag = useMemo(() => bagList(account), [account])

  const handleDraw = useCallback(
    (count) => {
      if (opening) return
      const current = accountRef.current
      const res = drawBoxes(current, count)
      if (!res.ok) {
        if (res.reason === 'insufficient') {
          const need = BOX_PRICE * count - current.coins
          showToast(`资金不足，还差 ${formatCoins(need)} 币，去工作赚钱吧`)
        } else {
          showToast('现在无法拆盒')
        }
        return
      }
      commit(res.account)
      setOpening(true)
      setShaking(true)
      window.clearTimeout(drawTimer.current)
      drawTimer.current = window.setTimeout(() => {
        setShaking(false)
        setOpening(false)
        const sellTotal = res.results.reduce((sum, item) => sum + sellPrice(item), 0)
        const priceTotal = res.results.reduce((sum, item) => sum + item.price, 0)
        setReveal({ count, cost: res.cost, results: res.results, sellTotal, priceTotal })
      }, 420)
    },
    [commit, opening, showToast],
  )

  const closeReveal = useCallback(() => setReveal(null), [])

  // 工作（长按蓄力）
  const [workProgress, setWorkProgress] = useState(0)
  const [holding, setHolding] = useState(false)
  const holdingRef = useRef(false)
  const progressRef = useRef(0)
  const rafRef = useRef(0)
  const lastTsRef = useRef(0)

  const stopWork = useCallback(() => {
    if (!holdingRef.current) return
    holdingRef.current = false
    setHolding(false)
    cancelAnimationFrame(rafRef.current)
    progressRef.current = 0
    setWorkProgress(0)
  }, [])

  const startWork = useCallback(() => {
    if (holdingRef.current) return
    holdingRef.current = true
    setHolding(true)
    lastTsRef.current = performance.now()

    const tick = (ts) => {
      if (!holdingRef.current) return
      const dt = Math.min(0.1, Math.max(0, (ts - lastTsRef.current) / 1000))
      lastTsRef.current = ts
      let next = progressRef.current + dt / WORK_SECONDS
      if (next >= 1) {
        next -= 1
        commit(workReward(accountRef.current, WORK_REWARD))
        showToast(`工作完成！+${formatCoins(WORK_REWARD)} 币`)
      }
      progressRef.current = next
      setWorkProgress(next)
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }, [commit, showToast])

  useEffect(() => {
    const release = () => stopWork()
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.removeEventListener('blur', release)
      cancelAnimationFrame(rafRef.current)
    }
  }, [stopWork])

  // 玩法攻略
  const [guideOpen, setGuideOpen] = useState(false)
  const [guideTab, setGuideTab] = useState('rules')

  // 出售 / 重置
  const [confirm, setConfirm] = useState(null)
  const [selling, setSelling] = useState(false)

  const sellOne = useCallback(
    (key) => {
      const item = ITEM_BY_KEY[key]
      const res = sellItem(accountRef.current, key, 1)
      if (!res.ok || !item) return
      commit(res.account)
      showToast(`售出 ${item.name} ×1，获得 ${formatCoins(res.income)} 币`)
    },
    [commit, showToast],
  )

  const sellStack = useCallback(
    (key) => {
      const item = ITEM_BY_KEY[key]
      const qty = accountRef.current.bag[key] || 0
      if (!item || qty <= 0) return
      const res = sellItem(accountRef.current, key, qty)
      if (!res.ok) return
      commit(res.account)
      showToast(`售出 ${item.name} ×${res.sold}，获得 ${formatCoins(res.income)} 币`)
    },
    [commit, showToast],
  )

  const confirmSellAll = useCallback(() => {
    const res = sellAll(accountRef.current)
    if (res.ok) {
      commit(res.account)
      showToast(`全部售出 ${res.sold} 件，获得 ${formatCoins(res.income)} 币`)
    }
    setConfirm(null)
    setSelling(false)
  }, [commit, showToast])

  const confirmReset = useCallback(() => {
    commit(resetAccount())
    setReveal(null)
    setConfirm(null)
    setSelling(false)
    showToast(`已重置为 ${formatCoins(10000)} 币初始资金`)
  }, [commit, showToast])

  const openConfirm = (value) => {
    setSelling(false)
    setConfirm(value)
  }

  const profitClass = stats.profit > 0 ? 'positive' : stats.profit < 0 ? 'negative' : ''

  return (
    <div className="app">
      <header className="topbar">
        <a className="hub-link" href="../../">
          ← 返回合辑
        </a>
        <div className="title-block">
          <h1>拆盲盒</h1>
          <span className="tag-pill">经营</span>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="guide-btn"
            onClick={() => {
              setGuideTab('rules')
              setGuideOpen(true)
            }}
          >
            玩法攻略
          </button>
          <button type="button" className="reset-btn" onClick={() => openConfirm({ type: 'reset' })}>
            重置
          </button>
        </div>
      </header>

      <main className="content">
        <section className="stats" aria-label="数据统计">
          <div className="stat-card stat-coins">
            <span className="stat-label">当前资金</span>
            <strong className="stat-value">{formatCoins(account.coins)}</strong>
            <span className="stat-unit">币</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">总花费</span>
            <strong className="stat-value">{formatCoins(account.totalSpent)}</strong>
            <span className="stat-unit">币</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">
              背包估值
              <em>含 {stats.itemCount} 件</em>
            </span>
            <strong className="stat-value">{formatCoins(stats.bagValue)}</strong>
            <span className="stat-unit">币</span>
          </div>
          <div className={`stat-card stat-profit ${profitClass}`}>
            <span className="stat-label">
              总体盈亏
              <em>含背包估值</em>
            </span>
            <strong className="stat-value">{formatSigned(stats.profit)}</strong>
            <span className="stat-unit">币</span>
          </div>
        </section>

        <section className="main-grid">
          <div className="panel box-panel">
            <div className="box-stage">
              <GiftBox shaking={shaking} />
              <div className="price-tag">
                每盒 <strong>{BOX_PRICE}</strong> 币
              </div>
            </div>
            <div className="draw-actions">
              <button
                type="button"
                className="btn btn-primary"
                data-action="draw-one"
                disabled={opening}
                onClick={() => handleDraw(1)}
              >
                单拆 {BOX_PRICE} 币
              </button>
              <button
                type="button"
                className="btn btn-gold"
                data-action="draw-ten"
                disabled={opening}
                onClick={() => handleDraw(10)}
              >
                十连拆 {BOX_PRICE * 10} 币
              </button>
            </div>
            <p className="hint">五档甜点随机掉落 · 无保底 · 出售按原价 70% 回收</p>
          </div>

          <div className="panel work-panel">
            <h2>工作赚钱</h2>
            <p className="work-desc">
              长按按钮蓄满进度条，即可获得 <strong>{formatCoins(WORK_REWARD)}</strong> 币。
            </p>
            <div className="work-meter">
              <div className="work-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(workProgress * 100)}>
                <div className="work-fill" style={{ width: `${Math.round(workProgress * 100)}%` }} />
              </div>
              <span className="work-percent">{Math.round(workProgress * 100)}%</span>
            </div>
            <button
              type="button"
              className={`work-btn${holding ? ' holding' : ''}`}
              data-action="work"
              onPointerDown={(event) => {
                event.preventDefault()
                try {
                  event.currentTarget.setPointerCapture?.(event.pointerId)
                } catch {
                  /* 忽略合成事件没有真实指针的情况 */
                }
                startWork()
              }}
              onPointerUp={stopWork}
              onPointerCancel={stopWork}
              onPointerLeave={stopWork}
              onContextMenu={(event) => event.preventDefault()}
              onKeyDown={(event) => {
                if (event.repeat) return
                if (event.key === ' ' || event.key === 'Enter') {
                  event.preventDefault()
                  startWork()
                }
              }}
              onKeyUp={(event) => {
                if (event.key === ' ' || event.key === 'Enter') stopWork()
              }}
              onBlur={stopWork}
            >
              {holding ? '蓄力中…别松手' : '长按工作'}
            </button>
            <p className="hint">松手会清空进度，坚持按住直到蓄满。</p>
          </div>
        </section>

        <section className="lower-grid">
          <div className="panel bag-panel">
            <div className="panel-head">
              <h2>
                背包
                <span className="panel-sub">
                  {stats.itemCount} 件 · 可卖 {formatCoins(stats.bagValue)} 币
                </span>
              </h2>
              <button
                type="button"
                className="small-btn danger"
                disabled={!bag.length}
                onClick={() => openConfirm({ type: 'sellAll', count: stats.itemCount, value: stats.bagValue })}
              >
                一键出售
              </button>
            </div>
            {bag.length === 0 ? (
              <p className="empty">背包空空的，先拆几个盲盒吧。</p>
            ) : (
              <div className="bag-grid">
                {bag.map(({ key, item, count, unitSell, subtotal }) => (
                  <div className="bag-item" key={key} data-tier={item.tier}>
                    <div className="item-icon" aria-hidden="true">
                      {item.icon}
                    </div>
                    <div className="item-main">
                      <div className="item-name-row">
                        <strong>{item.name}</strong>
                        <TierBadge tier={item.tier} name={item.tierName} />
                      </div>
                      <div className="item-prices">
                        原价 {formatCoins(item.price)} · 回收 {formatCoins(unitSell)}
                      </div>
                    </div>
                    <div className="item-side">
                      <span className="item-count">×{count}</span>
                      <div className="item-buttons">
                        <button
                          type="button"
                          className="small-btn"
                          data-action="sell-one"
                          onClick={() => sellOne(key)}
                        >
                          卖 1 个 +{formatCoins(unitSell)}
                        </button>
                        {count > 1 && (
                          <button
                            type="button"
                            className="small-btn"
                            data-action="sell-stack"
                            onClick={() => sellStack(key)}
                          >
                            全卖 +{formatCoins(subtotal)}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel history-panel">
            <div className="panel-head">
              <h2>
                历史记录
                <span className="panel-sub">
                  共 {account.history.length} 条 · 累计 {formatCoins(account.totalDraws)} 盒
                </span>
              </h2>
            </div>
            {account.history.length === 0 ? (
              <p className="empty">还没有拆盒记录，拆一盒试试手气。</p>
            ) : (
              <div className="history-list">
                {account.history.map((entry) => {
                  const items = entry.items.map((key) => ITEM_BY_KEY[key]).filter(Boolean)
                  const priceTotal = items.reduce((sum, item) => sum + item.price, 0)
                  const sellTotal = items.reduce((sum, item) => sum + sellPrice(item), 0)
                  return (
                    <div className="history-item" key={entry.id}>
                      <div className="history-top">
                        <span className={`draw-badge${entry.count > 1 ? ' ten' : ''}`}>
                          {entry.count > 1 ? `十连拆 ×${entry.count}` : '单拆'}
                        </span>
                        <span className="history-time">{formatTime(entry.time)}</span>
                        <span className="history-cost">花费 {formatCoins(entry.cost)} 币</span>
                      </div>
                      <div className="history-items">
                        {items.map((item, index) => (
                          <span
                            className="history-chip"
                            key={`${entry.id}-${index}`}
                            data-tier={item.tier}
                          >
                            <span aria-hidden="true">{item.icon}</span>
                            {item.name}
                          </span>
                        ))}
                      </div>
                      <div className="history-foot">
                        原价合计 {formatCoins(priceTotal)} 币 · 回收合计 {formatCoins(sellTotal)} 币
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}

      {reveal && (
        <div className="modal-backdrop">
          <div className="reveal-modal" role="dialog" aria-modal="true" aria-label="拆盒结果">
            <div className="reveal-head">
              <h2>{reveal.count > 1 ? `十连拆结果` : '拆盒结果'}</h2>
              <div className="reveal-summary">
                <span>
                  花费 <b>{formatCoins(reveal.cost)}</b>
                </span>
                <span>
                  原价 <b>{formatCoins(reveal.priceTotal)}</b>
                </span>
                <span>
                  回收 <b>{formatCoins(reveal.sellTotal)}</b>
                </span>
                <span className={reveal.sellTotal - reveal.cost >= 0 ? 'positive' : 'negative'}>
                  本次盈亏 <b>{formatSigned(reveal.sellTotal - reveal.cost)}</b>
                </span>
              </div>
            </div>
            <div className={`reveal-grid${reveal.count > 1 ? ' ten' : ' single'}`}>
              {reveal.results.map((item, index) => (
                <div
                  className="reveal-card"
                  key={`${item.tier}-${item.id}-${index}`}
                  data-tier={item.tier}
                  style={{ animationDelay: `${index * 55}ms` }}
                >
                  <div className="reveal-icon" aria-hidden="true">
                    {item.icon}
                  </div>
                  <TierBadge tier={item.tier} name={item.tierName} />
                  <strong className="reveal-name">{item.name}</strong>
                  <div className="reveal-prices">
                    <span>原价 {formatCoins(item.price)}</span>
                    <span>回收 {formatCoins(sellPrice(item))}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="reveal-actions">
              <button type="button" className="btn btn-primary" onClick={closeReveal}>
                收下
              </button>
              {account.coins >= reveal.cost && (
                <button
                  type="button"
                  className="btn btn-cream"
                  onClick={() => {
                    closeReveal()
                    handleDraw(reveal.count)
                  }}
                >
                  再拆一次
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {guideOpen && (
        <div className="modal-backdrop">
          <div className="modal guide-modal" role="dialog" aria-modal="true" aria-label="玩法攻略">
            <div className="guide-head">
              <h2>玩法攻略</h2>
              <button
                type="button"
                className="modal-close"
                aria-label="关闭攻略"
                onClick={() => setGuideOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="guide-tabs" role="tablist" aria-label="攻略栏目">
              <button
                type="button"
                role="tab"
                aria-selected={guideTab === 'rules'}
                className={`guide-tab${guideTab === 'rules' ? ' active' : ''}`}
                onClick={() => setGuideTab('rules')}
              >
                游戏规则
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={guideTab === 'items'}
                className={`guide-tab${guideTab === 'items' ? ' active' : ''}`}
                onClick={() => setGuideTab('items')}
              >
                物品图鉴
              </button>
            </div>

            {guideTab === 'rules' ? (
              <div className="guide-rules">
                <ul>
                  <li>
                    <b>初始资金</b>：{formatCoins(INITIAL_COINS)} 币；每盒 {BOX_PRICE} 币，十连拆{' '}
                    {BOX_PRICE * 10} 币（不打折、无保底）。
                  </li>
                  <li>
                    <b>工作赚钱</b>：长按「长按工作」按钮，进度条蓄满即可获得{' '}
                    {formatCoins(WORK_REWARD)} 币；松手会清空进度。
                  </li>
                  <li>
                    <b>甜点盲盒</b>：共 5 档{' '}
                    {TIERS.reduce((sum, tier) => sum + tier.items.length, 0)} 种甜点，档位概率为{' '}
                    {TIERS.map((tier) => `${tier.name} ${tier.weight}%`).join('、')}。
                  </li>
                  <li>
                    <b>背包出售</b>：拆出的物品自动进入背包，可按原价的{' '}
                    {Math.round(SELL_RATIO * 100)}% 回收，支持单个、整组或一键出售。
                  </li>
                  <li>
                    <b>总体盈亏</b>：总体盈亏 = 已出售收入 + 背包估值（按回收价计算）− 总花费，未出售的背包物品也会计入。
                  </li>
                  <li>
                    <b>历史与重置</b>：历史记录最多保留最近 200 条拆盒结果；重置会恢复{' '}
                    {formatCoins(INITIAL_COINS)} 币，并清空背包、历史和总花费。
                  </li>
                </ul>
              </div>
            ) : (
              <div className="guide-items">
                <p className="guide-tip">
                  出售价按原价的 {Math.round(SELL_RATIO * 100)}% 四舍五入；同一档位内的物品等概率抽取。
                </p>
                {TIERS.map((tier) => (
                  <section className="guide-tier" key={tier.id} data-tier={tier.id}>
                    <header className="guide-tier-head">
                      <TierBadge tier={tier.id} name={tier.name} />
                      <span className="guide-prob">概率 {tier.weight}%</span>
                      <span className="guide-count">{tier.items.length} 种</span>
                    </header>
                    <div className="guide-item-grid">
                      {tier.items.map((item) => (
                        <div className="guide-item" key={item.id}>
                          <span className="guide-item-icon" aria-hidden="true">
                            {item.icon}
                          </span>
                          <span className="guide-item-name">{item.name}</span>
                          <span className="guide-item-price">
                            原价 {formatCoins(item.price)} · 回收 {formatCoins(sellPrice(item))}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {confirm && (
        <div className="modal-backdrop">
          <div className="modal confirm-modal" role="dialog" aria-modal="true" aria-label="确认操作">
            {confirm.type === 'reset' ? (
              <>
                <h2>重置存档</h2>
                <p>
                  将恢复 <strong>10000</strong> 初始资金，并清空背包、历史记录和总花费。此操作无法撤销，确定继续吗？
                </p>
                <div className="modal-actions">
                  <button type="button" className="btn btn-cream" onClick={() => setConfirm(null)}>
                    取消
                  </button>
                  <button type="button" className="btn btn-danger" onClick={confirmReset}>
                    确认重置
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2>全部出售</h2>
                <p>
                  将出售背包中全部 <strong>{confirm.count}</strong> 件物品，共获得{' '}
                  <strong>{formatCoins(confirm.value)}</strong> 币，确定吗？
                </p>
                <div className="modal-actions">
                  <button type="button" className="btn btn-cream" onClick={() => setConfirm(null)}>
                    取消
                  </button>
                  <button
                    type="button"
                    className="btn btn-gold"
                    disabled={selling}
                    onClick={confirmSellAll}
                  >
                    确认出售
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
