import { useEffect, useMemo, useRef, useState } from 'react'
import { generateBottles, generateContinue, generateStrangerReply, testDrift } from './ai.js'
import { drawBottle, drawIcon, glassFor, createGrain, createPaperTexture, createWaxSeal } from './draw.js'
import { SeaScene } from './SeaScene.jsx'
import {
  LIMITS,
  activityOf,
  canReply,
  dueAt,
  formatWhen,
  isUnread,
  loadState,
  mergeStates,
  makeAiBottle,
  sanitizeName,
  makeReply,
  makeUserBottle,
  needsRetry,
  otherParty,
  packState,
  phaseName,
  saveState,
  trimBottles,
  unpackState,
  validateSettings,
} from './logic.js'

const saved = loadState()

function preview(text) {
  const flat = String(text || '').replace(/\s+/g, ' ')
  return flat.length > 42 ? `${flat.slice(0, 42)}…` : flat
}

function Glyph({ type, color }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = 24 * dpr
    canvas.height = 24 * dpr
    const ctx = canvas.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawIcon(ctx, type, color)
  }, [type, color])
  return <canvas ref={ref} className="icon" aria-hidden="true" />
}

function BottleMark({ id, seal }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = 90 * dpr
    canvas.height = 120 * dpr
    const ctx = canvas.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, 90, 120)
    drawBottle(ctx, 45, 66, { scale: 0.82, rot: -0.18, glass: glassFor(id || 'x'), seal, alpha: 1 })
  }, [id, seal])
  return <canvas ref={ref} className="bottle-mark" aria-hidden="true" />
}

export default function App() {
  const [profile, setProfile] = useState(saved?.profile || { name: '旅人' })
  const [settings, setSettings] = useState(
    saved?.settings || { baseUrl: '', apiKey: '', model: '', extraHeaders: '' },
  )
  const [bottles, setBottles] = useState(saved?.bottles || [])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [composeOpen, setComposeOpen] = useState(false)
  const [mailOpen, setMailOpen] = useState(false)
  const [openId, setOpenId] = useState(null)
  const [letterFromMail, setLetterFromMail] = useState(false)
  const [animating, setAnimating] = useState(false)
  const [seaBusy, setSeaBusy] = useState(false)
  const [seaError, setSeaError] = useState('')
  const [seaTick, setSeaTick] = useState(0)
  const [replyTick, setReplyTick] = useState(0)
  const [toastMsg, setToastMsg] = useState('')
  const [notices, setNotices] = useState([])
  const [uiNow, setUiNow] = useState(Date.now())
  const [hydrated, setHydrated] = useState(false)

  const bottlesRef = useRef(bottles)
  const settingsRef = useRef(settings)
  const profileRef = useRef(profile)
  const openIdRef = useRef(openId)
  const seaRef = useRef(null)
  const animatingRef = useRef(false)
  const seaFlight = useRef(false)
  const seaRetry = useRef(0)
  const replying = useRef(new Set())
  const mounted = useRef(true)
  const toastTimer = useRef(0)
  bottlesRef.current = bottles
  settingsRef.current = settings
  profileRef.current = profile
  openIdRef.current = openId

  const textures = useMemo(() => ({
    paper: createPaperTexture(),
    seal: createWaxSeal(),
    grain: createGrain(),
  }), [])

  const floating = useMemo(() => bottles.filter((bottle) => bottle.status === 'floating'), [bottles])
  const aiFloating = floating.filter((bottle) => bottle.authorType === 'ai').length
  const unread = bottles.filter(isUnread).length
  const openBottle = bottles.find((bottle) => bottle.id === openId) || null
  const pendingKey = bottles
    .filter((bottle) => bottle.authorType === 'user' && bottle.awaitReply && bottle.status === 'floating' && bottle.replies.length === 0)
    .map((bottle) => bottle.id)
    .join('|')

  const toast = (message) => {
    setToastMsg(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastMsg(''), 4200)
  }
  const toastRef = useRef(toast)
  toastRef.current = toast

  const remindReply = (bottleId, name, content) => {
    if (openIdRef.current === bottleId) {
      toast(`${name} 回信了`)
      return
    }
    const snippet = preview(content)
    setNotices((prev) => {
      const rest = prev.filter((item) => item.bottleId !== bottleId)
      return [{ id: `${bottleId}:${Date.now()}`, bottleId, name, text: snippet }, ...rest].slice(0, 3)
    })
  }
  const remindRef = useRef(remindReply)
  remindRef.current = remindReply

  useEffect(() => {
    let cancel = false
    ;(async () => {
      const local = loadState()
      let remote = null
      try {
        const response = await fetch('/api/drift-state')
        if (response.ok) remote = unpackState(await response.json())
      } catch {
        remote = null
      }
      if (cancel) return
      const next = mergeStates(remote, local)
      if (next) {
        setProfile(next.profile)
        setSettings(next.settings)
        setBottles(next.bottles)
        saveState(next)
        await fetch('/api/drift-state', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(packState(next)),
        }).catch(() => {})
      }
      if (!cancel) setHydrated(true)
    })()
    return () => {
      cancel = true
    }
  }, [])

  useEffect(() => {
    if (!hydrated) return
    const next = { profile, settings, bottles }
    saveState(next)
    fetch('/api/drift-state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(packState(next)),
    }).catch(() => {})
  }, [hydrated, profile, settings, bottles])

  useEffect(() => () => {
    mounted.current = false
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setUiNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const onVis = () => {
      if (!document.hidden) setSeaTick((value) => value + 1)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    if (!openId) return
    setNotices((prev) => prev.filter((item) => item.bottleId !== openId))
    setBottles((prev) => prev.map((bottle) => (
      bottle.id === openId ? { ...bottle, readAt: Date.now() } : bottle
    )))
  }, [openId])

  const panelRef = useRef({})
  panelRef.current = { settingsOpen, composeOpen, openId, mailOpen, letterFromMail }
  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      const panel = panelRef.current
      if (panel.settingsOpen) setSettingsOpen(false)
      else if (panel.composeOpen) setComposeOpen(false)
      else if (panel.openId) {
        setOpenId(null)
        if (panel.letterFromMail) {
          setLetterFromMail(false)
          setMailOpen(true)
        }
      } else if (panel.mailOpen) setMailOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const current = settings
    if (!hydrated) return
    if (!current.apiKey.trim() || !current.baseUrl.trim() || !current.model.trim()) return
    if (aiFloating >= 4 || document.hidden) return
    if (seaFlight.current) return
    if (Date.now() < seaRetry.current) {
      const wait = seaRetry.current - Date.now()
      const timer = window.setTimeout(() => setSeaTick((value) => value + 1), wait)
      return () => window.clearTimeout(timer)
    }

    let ignore = false
    seaFlight.current = true
    setSeaBusy(true)
    const avoid = bottlesRef.current.filter((bottle) => bottle.authorType === 'ai').slice(-20).map((bottle) => bottle.authorName)
    ;(async () => {
      try {
        const made = await generateBottles(current, 4 - aiFloating, avoid)
        if (ignore || !mounted.current) return
        const exists = new Set(bottlesRef.current.map((bottle) => bottle.content))
        const add = made.filter((item) => !exists.has(item.text)).map((item) => makeAiBottle(item))
        if (!add.length) {
          setSeaError('模型这次没有写出新的瓶子')
          seaRetry.current = Date.now() + 25_000
          window.setTimeout(() => {
            if (mounted.current) setSeaTick((value) => value + 1)
          }, 25_000)
          return
        }
        setBottles((prev) => trimBottles([...prev, ...add]))
        setSeaError('')
      } catch (error) {
        if (ignore || !mounted.current) return
        setSeaError(error.message || '远处的瓶子没有送来')
        seaRetry.current = Date.now() + 25_000
        window.setTimeout(() => {
          if (mounted.current) setSeaTick((value) => value + 1)
        }, 25_000)
      } finally {
        seaFlight.current = false
        if (mounted.current) setSeaBusy(false)
        if (ignore && mounted.current) setSeaTick((value) => value + 1)
      }
    })()

    return () => {
      ignore = true
    }
  }, [hydrated, aiFloating, settings, seaTick])

  useEffect(() => {
    const current = settings
    if (!hydrated) return
    if (!current.apiKey.trim() || !current.baseUrl.trim() || !current.model.trim()) return
    const waiting = bottlesRef.current.filter((bottle) => (
      bottle.authorType === 'user'
      && bottle.awaitReply
      && bottle.status === 'floating'
      && bottle.replies.length === 0
      && !bottle.replyPending
      && !replying.current.has(bottle.id)
    ))
    if (!waiting.length) return
    const due = waiting.filter((bottle) => Date.now() >= dueAt(bottle))
    if (!due.length) {
      const next = Math.min(...waiting.map((bottle) => dueAt(bottle) - Date.now()))
      const timer = window.setTimeout(() => setReplyTick((value) => value + 1), Math.max(300, next))
      return () => window.clearTimeout(timer)
    }

    const bottle = due[0]
    replying.current.add(bottle.id)
    setBottles((prev) => prev.map((item) => (item.id === bottle.id ? { ...item, replyPending: true } : item)))
    ;(async () => {
      try {
        const reply = await generateStrangerReply(current, bottle)
        if (!mounted.current) return
        const now = Date.now()
        const ai = makeReply({ authorType: 'ai', authorName: reply.name, content: reply.text })
        ai.createdAt = now
        setBottles((prev) => prev.map((item) => {
          if (item.id !== bottle.id) return item
          if (item.replies.some((entry) => entry.authorType === 'ai')) {
            return { ...item, replyPending: false, awaitReply: false }
          }
          return {
            ...item,
            replyPending: false,
            awaitReply: false,
            status: 'kept',
            replies: [...item.replies, ai],
            readAt: openIdRef.current === item.id ? now : item.readAt,
          }
        }))
        remindRef.current(bottle.id, reply.name, reply.text)
      } catch (error) {
        if (!mounted.current) return
        setBottles((prev) => prev.map((item) => (
          item.id === bottle.id ? { ...item, replyPending: false, awaitReply: false } : item
        )))
        toastRef.current(error.message || '回信没有送到')
      } finally {
        replying.current.delete(bottle.id)
      }
    })()
  }, [hydrated, pendingKey, replyTick, settings])

  function closePanels() {
    setSettingsOpen(false)
    setComposeOpen(false)
    setMailOpen(false)
    setOpenId(null)
    setLetterFromMail(false)
  }

  function openFromNotice(id) {
    setNotices((prev) => prev.filter((item) => item.bottleId !== id))
    setSettingsOpen(false)
    setComposeOpen(false)
    setMailOpen(false)
    setLetterFromMail(false)
    setOpenId(id)
  }

  function closeLetter() {
    setOpenId(null)
    if (letterFromMail) {
      setLetterFromMail(false)
      setMailOpen(true)
    }
  }

  function saveSettings(next) {
    seaRetry.current = 0
    setSeaError('')
    setSettings({
      baseUrl: next.baseUrl.trim(),
      apiKey: next.apiKey.trim(),
      model: next.model.trim(),
      extraHeaders: next.extraHeaders.trim(),
    })
    setProfile({ name: sanitizeName(next.name) || '旅人' })
    setSeaTick((value) => value + 1)
  }

  function throwBottle(text) {
    if (animatingRef.current) return
    const bottle = makeUserBottle({ name: profile.name, content: text })
    seaRef.current?.expectThrow(bottle.id)
    setComposeOpen(false)
    setBottles((prev) => trimBottles([...prev, bottle]))
    toast('瓶子已经落入海里')
  }

  async function scoop(id) {
    if (animatingRef.current) return
    const bottle = bottlesRef.current.find((item) => item.id === id && item.status === 'floating')
    if (!bottle) return
    animatingRef.current = true
    setAnimating(true)
    try {
      await seaRef.current?.playLift(id)
      const now = Date.now()
      setBottles((prev) => prev.map((item) => {
        if (item.id !== id) return item
        const cancelWatch = item.authorType === 'user' && item.replies.length === 0 && !item.replyPending
        return {
          ...item,
          status: 'kept',
          awaitReply: cancelWatch ? false : item.awaitReply,
          readAt: now,
        }
      }))
      setLetterFromMail(false)
      setMailOpen(false)
      setOpenId(id)
    } finally {
      animatingRef.current = false
      setAnimating(false)
    }
  }

  function scoopRandom() {
    if (animating) return
    const pool = bottlesRef.current.filter((bottle) => bottle.status === 'floating')
    if (!pool.length) {
      if (!settings.apiKey.trim()) toast('海里还没有瓶子。可以先投一封，或在设置里接通模型。')
      else if (seaBusy) toast('别人的瓶子还在路上。')
      else toast(seaError || '这会儿海面是空的。')
      return
    }
    const others = pool.filter((bottle) => bottle.authorType !== 'user')
    const mine = pool.filter((bottle) => bottle.authorType === 'user')
    const group = others.length && mine.length ? (Math.random() < 0.82 ? others : mine) : pool
    const choice = group[Math.floor(Math.random() * group.length)]
    scoop(choice.id)
  }

  function putBack(id) {
    setBottles((prev) => prev.map((bottle) => {
      if (bottle.id !== id) return bottle
      const fresh = bottle.authorType === 'user' && bottle.replies.length === 0
      return {
        ...bottle,
        status: 'floating',
        awaitReply: fresh ? Math.random() < 0.72 : bottle.awaitReply,
        replyAfter: fresh ? Date.now() + 8000 + Math.random() * 7000 : bottle.replyAfter,
      }
    }))
    closeLetter()
    toast('瓶子又回到海里了')
  }

  async function sendReply(text) {
    const bottle = bottlesRef.current.find((item) => item.id === openIdRef.current)
    if (!bottle || !canReply(bottle)) return { committed: false }
    const party = otherParty(bottle)
    if (!party) return { committed: false }
    const invalid = validateSettings(settingsRef.current)
    if (invalid) return { committed: false, error: '先在设置里接通模型，才有人接得住回信' }
    const mine = makeReply({
      authorType: 'user',
      authorName: profileRef.current.name || '旅人',
      content: text,
    })
    const next = { ...bottle, replies: [...bottle.replies, mine], replyPending: true, status: 'kept' }
    setBottles((prev) => prev.map((item) => (item.id === bottle.id ? next : item)))
    try {
      const ai = await generateContinue(settingsRef.current, next, party)
      const now = Date.now()
      const back = makeReply({ authorType: 'ai', authorName: ai.name, content: ai.text })
      back.createdAt = now
      setBottles((prev) => prev.map((item) => (
        item.id === bottle.id
          ? {
            ...item,
            replyPending: false,
            readAt: openIdRef.current === bottle.id ? now : item.readAt,
            replies: [...item.replies, back],
          }
          : item
      )))
      remindRef.current(bottle.id, ai.name, ai.text)
      return { committed: true }
    } catch (error) {
      setBottles((prev) => prev.map((item) => (
        item.id === bottle.id ? { ...item, replyPending: false } : item
      )))
      return { committed: true, error: error.message || '回信没有送到' }
    }
  }

  async function retryReply() {
    const bottle = bottlesRef.current.find((item) => item.id === openIdRef.current)
    if (!bottle || !needsRetry(bottle)) return ''
    const party = otherParty(bottle)
    setBottles((prev) => prev.map((item) => (item.id === bottle.id ? { ...item, replyPending: true } : item)))
    try {
      const ai = await generateContinue(settingsRef.current, bottle, party)
      const now = Date.now()
      const back = makeReply({ authorType: 'ai', authorName: ai.name, content: ai.text })
      back.createdAt = now
      setBottles((prev) => prev.map((item) => (
        item.id === bottle.id
          ? {
            ...item,
            replyPending: false,
            readAt: openIdRef.current === bottle.id ? now : item.readAt,
            replies: [...item.replies, back],
          }
          : item
      )))
      remindRef.current(bottle.id, ai.name, ai.text)
      return ''
    } catch (error) {
      setBottles((prev) => prev.map((item) => (
        item.id === bottle.id ? { ...item, replyPending: false } : item
      )))
      return error.message || '回信没有送到'
    }
  }

  let statusText = `海里漂着 ${floating.length} 只瓶子`
  if (!settings.apiKey.trim()) {
    statusText = floating.length
      ? `海里漂着 ${floating.length} 只瓶子，还没有接通远处的海`
      : '这片海还只有你。接通模型后，才会漂来别人的瓶子'
  } else if (seaError && aiFloating === 0) statusText = seaError
  else if (seaBusy && aiFloating < 4) statusText = '海风正把远处的瓶子送过来'

  const mail = bottles
    .filter((bottle) => bottle.status === 'kept' || bottle.authorType === 'user')
    .slice()
    .sort((a, b) => activityOf(b) - activityOf(a))

  return (
    <div className="app">
      <SeaScene ref={seaRef} bottles={floating} onPick={scoop} />
      <div className="grain" style={{ backgroundImage: `url(${textures.grain})` }} />
      <header className="top">
        <div className="brand">
          <p className="eyebrow">{phaseName(new Date(uiNow))}</p>
          <h1>漂流瓶</h1>
          <p className="tagline">红蜡封是你写下的</p>
        </div>
        <button className="icon-btn" type="button" aria-label="设置" onClick={() => { closePanels(); setSettingsOpen(true) }}>设</button>
      </header>
      <div className="status-wrap">
        <div className="status-pill">
          <p title={statusText}>{statusText}</p>
          {!settings.apiKey.trim() && (
            <button className="text-btn" type="button" onClick={() => { closePanels(); setSettingsOpen(true) }}>设置</button>
          )}
        </div>
      </div>
      <footer className="dock">
        <button className="btn" type="button" disabled={animating} onClick={() => { closePanels(); setComposeOpen(true) }}>
          <Glyph type="throw" color="#241c16" />
          投递
        </button>
        <button className="btn btn-wax" type="button" disabled={animating} onClick={scoopRandom}>
          <Glyph type="scoop" color="#fff8ef" />
          捞起
        </button>
        <button className="btn" type="button" onClick={() => { closePanels(); setMailOpen(true) }}>
          <Glyph type="mail" color="#241c16" />
          信箱
          {unread > 0 && <span className="badge">{unread}</span>}
        </button>
      </footer>
      {notices.length > 0 && (
        <div className="notices">
          {notices.map((notice) => (
            <div key={notice.id} className="notice" role="status">
              <div className="notice-top">
                <strong>{notice.name} 回信了</strong>
                <button className="text-btn" type="button" onClick={() => setNotices((prev) => prev.filter((item) => item.id !== notice.id))}>稍后</button>
              </div>
              <button className="notice-open" type="button" onClick={() => openFromNotice(notice.bottleId)}>{notice.text}</button>
            </div>
          ))}
        </div>
      )}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
      {composeOpen && (
        <ComposeSheet
          name={profile.name}
          paper={textures.paper}
          onClose={() => setComposeOpen(false)}
          onSubmit={throwBottle}
        />
      )}
      {settingsOpen && (
        <SettingsSheet
          settings={settings}
          name={profile.name}
          paper={textures.paper}
          onClose={() => setSettingsOpen(false)}
          onSave={saveSettings}
        />
      )}
      {mailOpen && (
        <MailSheet
          bottles={mail}
          paper={textures.paper}
          now={uiNow}
          onClose={() => setMailOpen(false)}
          onOpen={(id) => {
            setMailOpen(false)
            setLetterFromMail(true)
            setOpenId(id)
          }}
        />
      )}
      {openBottle && (
        <LetterSheet
          key={openBottle.id}
          bottle={openBottle}
          paper={textures.paper}
          seal={textures.seal}
          now={uiNow}
          fromMail={letterFromMail}
          onClose={closeLetter}
          onPutBack={() => putBack(openBottle.id)}
          onSend={sendReply}
          onRetry={retryReply}
        />
      )}
    </div>
  )
}

function SheetFrame({ title, wide, paper, onClose, children }) {
  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <section
        className={wide ? 'sheet wide' : 'sheet'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ backgroundImage: `url(${paper})` }}
      >
        {children}
      </section>
    </>
  )
}

function ComposeSheet({ name, paper, onClose, onSubmit }) {
  const [text, setText] = useState('')
  const ref = useRef(null)
  useEffect(() => { ref.current?.focus() }, [])
  const submit = () => {
    const value = text.trim()
    if (!value) return
    onSubmit(value)
  }
  return (
    <SheetFrame title="投递漂流瓶" paper={paper} onClose={onClose}>
      <div className="sheet-head">
        <h2>投进海里</h2>
        <button className="text-btn" type="button" onClick={onClose}>取消</button>
      </div>
      <div className="compose">
        <div className="compose-mark"><BottleMark id="compose" seal /></div>
        <div>
          <p className="sign">署名 {name || '旅人'}</p>
          <textarea
            ref={ref}
            rows={6}
            maxLength={LIMITS.bottle}
            placeholder="写下今天没说出口的小事"
            value={text}
            onChange={(event) => setText(event.target.value.slice(0, LIMITS.bottle))}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault()
                submit()
              }
            }}
          />
          <p className="counter">{text.trim().length}/{LIMITS.bottle} · Ctrl + Enter 投出</p>
        </div>
      </div>
      <div className="actions">
        <button className="btn btn-wax" type="button" disabled={!text.trim()} onClick={submit}>投入海里</button>
      </div>
    </SheetFrame>
  )
}

function SettingsSheet({ settings, name, paper, onClose, onSave }) {
  const [draft, setDraft] = useState({ ...settings, name })
  const [showKey, setShowKey] = useState(false)
  const [message, setMessage] = useState('')
  const [testing, setTesting] = useState(false)
  const patch = (key) => (event) => setDraft((prev) => ({ ...prev, [key]: event.target.value }))
  const save = () => {
    const error = validateSettings(draft)
    if (error) {
      setMessage(error)
      return false
    }
    onSave(draft)
    return true
  }
  const test = async () => {
    if (!save()) return
    setTesting(true)
    setMessage('正在试航…')
    try {
      const letter = await testDrift({
        baseUrl: draft.baseUrl.trim(),
        apiKey: draft.apiKey.trim(),
        model: draft.model.trim(),
        extraHeaders: draft.extraHeaders.trim(),
      })
      setMessage(`试航成功。${letter.name}：${letter.text}`)
    } catch (error) {
      setMessage(error.message || '试航失败')
    } finally {
      setTesting(false)
    }
  }
  return (
    <SheetFrame title="设置" paper={paper} onClose={onClose}>
      <div className="sheet-head">
        <h2>接通远处</h2>
        <button className="text-btn" type="button" onClick={onClose}>关闭</button>
      </div>
      <p className="help">
        使用兼容 OpenAI 的 Chat Completions 接口。根地址一般以 /v1 结尾，例如 https://api.deepseek.com/v1 。
        密钥只留在这台浏览器里。页面先把请求交给本机开发服务，再由它转发给模型，以免被跨域拦住。请用 npm run dev 打开。
      </p>
      <form onSubmit={(event) => { event.preventDefault(); if (save()) setMessage('已经记下了') }}>
        <label htmlFor="baseUrl">接口根地址</label>
        <input id="baseUrl" value={draft.baseUrl} onChange={patch('baseUrl')} placeholder="https://api.deepseek.com/v1" autoComplete="off" spellCheck={false} />
        <label htmlFor="model">模型名称</label>
        <input id="model" value={draft.model} onChange={patch('model')} placeholder="deepseek-chat" autoComplete="off" spellCheck={false} />
        <label htmlFor="apiKey">密钥</label>
        <input id="apiKey" type={showKey ? 'text' : 'password'} value={draft.apiKey} onChange={patch('apiKey')} autoComplete="off" spellCheck={false} />
        <label className="check"><input type="checkbox" checked={showKey} onChange={(event) => setShowKey(event.target.checked)} />显示密钥</label>
        <label htmlFor="headers">额外请求头（可选）</label>
        <textarea id="headers" rows={3} value={draft.extraHeaders} onChange={patch('extraHeaders')} placeholder={'一行一个，例如\nX-Title: drift-bottle'} spellCheck={false} />
        <label htmlFor="penName">我的署名</label>
        <input id="penName" value={draft.name} maxLength={12} onChange={patch('name')} placeholder="旅人" />
        {message && <p className="test-result" role="status">{message}</p>}
        <div className="actions">
          <button className="btn" type="submit">保存</button>
          <button className="btn btn-wax" type="button" disabled={testing} onClick={test}>{testing ? '试航中' : '保存并试航'}</button>
        </div>
      </form>
    </SheetFrame>
  )
}

function MailSheet({ bottles, paper, now, onClose, onOpen }) {
  const [filter, setFilter] = useState('all')
  const shown = bottles.filter((bottle) => {
    if (filter === 'unread') return isUnread(bottle)
    if (filter === 'mine') return bottle.authorType === 'user'
    return true
  })
  return (
    <SheetFrame title="信箱" wide paper={paper} onClose={onClose}>
      <div className="sheet-head">
        <h2>信箱</h2>
        <button className="text-btn" type="button" onClick={onClose}>关闭</button>
      </div>
      <p className="help">别人写下的瓶子，捞起来之后可以回信。你自己的瓶子要等有人先回，才能继续写。</p>
      <div className="filters">
        {[
          ['all', '全部'],
          ['unread', '未读'],
          ['mine', '我投的'],
        ].map(([id, label]) => (
          <button key={id} className={filter === id ? 'filter on' : 'filter'} type="button" onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>
      <div className="mail-list">
        {shown.length === 0 && <p className="note">这里还是空的。</p>}
        {shown.map((bottle) => (
          <button key={bottle.id} className="mail-item" type="button" onClick={() => onOpen(bottle.id)}>
            <div className="mail-top">
              <strong>{bottle.authorName}</strong>
              <span className="meta">
                {isUnread(bottle) ? '未读 · ' : ''}
                {bottle.authorType === 'user' ? '我投的' : '捞到的'}
                {bottle.status === 'floating' ? ' · 还在海里' : ''}
              </span>
            </div>
            <p>{preview(bottle.content)}</p>
            <p className="meta">{formatWhen(activityOf(bottle), now)}{bottle.replies.length ? ` · ${bottle.replies.length} 封回信` : ''}</p>
          </button>
        ))}
      </div>
    </SheetFrame>
  )
}

function LetterSheet({ bottle, paper, seal, now, fromMail, onClose, onPutBack, onSend, onRetry }) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const ref = useRef(null)
  useEffect(() => { ref.current?.focus() }, [])
  const replyable = canReply(bottle)
  const retry = needsRetry(bottle)
  const full = bottle.replies.length >= LIMITS.thread

  const submit = async () => {
    const value = draft.trim()
    if (!value || sending) return
    setSending(true)
    setError('')
    try {
      const result = await onSend(value)
      if (result?.committed) setDraft('')
      if (result?.error) setError(result.error)
    } finally {
      setSending(false)
    }
  }

  return (
    <SheetFrame title={`${bottle.authorName}的漂流瓶`} paper={paper} onClose={onClose}>
      <div className="sheet-head">
        <h2>漂流瓶</h2>
        <button className="text-btn" type="button" onClick={onClose}>{fromMail ? '返回信箱' : '关闭'}</button>
      </div>
      <img className="seal" src={seal} alt="" />
      <p className="who">{bottle.authorType === 'user' ? '你写下的' : `来自 ${bottle.authorName}`}</p>
      <p className="meta">{formatWhen(bottle.createdAt, now)}</p>
      <p className="body-text">{bottle.content}</p>
      {bottle.authorType === 'user' && bottle.replies.length === 0 && (
        <p className="note">这是你投入海里的瓶子。别人写的瓶子才可以回复；若有人先回了你，就可以继续写。</p>
      )}
      {bottle.authorType === 'ai' && <p className="note">你捞起了 {bottle.authorName} 的瓶子。</p>}
      {bottle.replies.map((reply) => (
        <article key={reply.id} className={reply.authorType === 'user' ? 'reply mine' : 'reply'}>
          <p className="who">{reply.authorType === 'user' ? '你' : reply.authorName}</p>
          <p className="meta">{formatWhen(reply.createdAt, now)}</p>
          <p className="body-text">{reply.content}</p>
        </article>
      ))}
      {bottle.replyPending && <p className="note">对方正在写信…</p>}
      {full && <p className="note">这只瓶子已经写得很满，先让它歇一歇。</p>}
      {replyable && (
        <div className="reply-box">
          <textarea
            ref={ref}
            rows={3}
            maxLength={LIMITS.reply}
            placeholder="回一封短信"
            value={draft}
            disabled={sending || bottle.replyPending}
            onChange={(event) => setDraft(event.target.value.slice(0, LIMITS.reply))}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault()
                submit()
              }
            }}
          />
          <p className="counter">{draft.trim().length}/{LIMITS.reply}</p>
          {error && <p className="test-result">{error}</p>}
          <div className="actions">
            <button className="btn btn-wax" type="button" disabled={sending || !draft.trim()} onClick={submit}>寄出回信</button>
          </div>
        </div>
      )}
      {retry && (
        <div className="actions">
          <button
            className="btn"
            type="button"
            disabled={sending}
            onClick={async () => {
              setSending(true)
              setError('')
              const message = await onRetry()
              if (message) setError(message)
              setSending(false)
            }}
          >
            再寄一次
          </button>
        </div>
      )}
      {retry && error && <p className="test-result">{error}</p>}
      {bottle.status === 'kept' && (
        <div className="actions">
          <button className="btn" type="button" onClick={onPutBack}>放回海里</button>
        </div>
      )}
    </SheetFrame>
  )
}
