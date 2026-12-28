export const LIMITS = { bottle: 180, reply: 180, thread: 8 }
const KEY = 'qq-drift-bottle.v1'

export function makeId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

export function sanitizeName(name) {
  return String(name || '')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/["\\]/g, '')
    .replace(/\s+/g, '')
    .slice(0, 12)
}

export function validateSettings(settings) {
  const baseUrl = String(settings?.baseUrl || '').trim()
  const model = String(settings?.model || '').trim()
  const apiKey = String(settings?.apiKey || '').trim()
  if (!baseUrl) return '请填写接口根地址'
  let url
  try {
    url = new URL(baseUrl)
  } catch {
    return '接口地址需要是完整网址，例如 https://api.deepseek.com/v1'
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return '接口地址需要以 http:// 或 https:// 开头'
  }
  if (!model) return '请填写模型名称'
  if (!apiKey) return '请填写密钥'
  return ''
}

export function dueAt(bottle) {
  return bottle.replyAfter || bottle.createdAt + 8000
}

export function otherParty(bottle) {
  if (!bottle) return null
  if (bottle.authorType === 'ai') return { mode: 'author', name: bottle.authorName }
  const stranger = bottle.replies.find((reply) => reply.authorType === 'ai')
  if (!stranger) return null
  return { mode: 'stranger', name: stranger.authorName }
}

export function canReply(bottle) {
  if (!bottle || bottle.replyPending) return false
  if (bottle.replies.length >= LIMITS.thread) return false
  const last = bottle.replies[bottle.replies.length - 1]
  const lastType = last ? last.authorType : bottle.authorType
  if (lastType === 'user') return false
  if (bottle.authorType === 'user') return bottle.replies.some((reply) => reply.authorType === 'ai')
  return true
}

export function needsRetry(bottle) {
  if (!bottle || bottle.replyPending) return false
  if (bottle.replies.length >= LIMITS.thread) return false
  const last = bottle.replies[bottle.replies.length - 1]
  if (!last || last.authorType !== 'user') return false
  return Boolean(otherParty(bottle))
}

export function isUnread(bottle) {
  const last = bottle.replies[bottle.replies.length - 1]
  if (!last || last.authorType !== 'ai') return false
  return last.createdAt > (bottle.readAt || 0)
}

export function activityOf(bottle) {
  const last = bottle.replies[bottle.replies.length - 1]
  return Math.max(bottle.createdAt, last ? last.createdAt : 0)
}

export function phaseName(date = new Date()) {
  const hour = date.getHours()
  if (hour < 5) return '夜里的海'
  if (hour < 8) return '清晨的海'
  if (hour < 11) return '上午的海'
  if (hour < 14) return '正午的海'
  if (hour < 17) return '下午的海'
  if (hour < 19) return '黄昏的海'
  return '夜里的海'
}

export function formatWhen(ts, now = Date.now()) {
  const time = Number(ts) || now
  const diff = now - time
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff >= 0 && diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  const date = new Date(time)
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

function padReply(raw) {
  if (!raw || typeof raw.content !== 'string') return null
  if (raw.authorType !== 'user' && raw.authorType !== 'ai') return null
  return {
    id: String(raw.id || makeId('r')),
    authorType: raw.authorType,
    authorName: sanitizeName(raw.authorName) || '佚名',
    content: raw.content.slice(0, 400),
    createdAt: Number(raw.createdAt) || Date.now(),
  }
}

function padBottle(raw) {
  if (!raw || typeof raw.content !== 'string') return null
  if (raw.authorType !== 'user' && raw.authorType !== 'ai') return null
  return {
    id: String(raw.id || makeId('b')),
    authorType: raw.authorType,
    authorName: sanitizeName(raw.authorName) || '佚名',
    content: raw.content.slice(0, 400),
    createdAt: Number(raw.createdAt) || Date.now(),
    status: raw.status === 'kept' ? 'kept' : 'floating',
    replies: Array.isArray(raw.replies) ? raw.replies.map(padReply).filter(Boolean).slice(0, 12) : [],
    awaitReply: Boolean(raw.awaitReply),
    replyAfter: Number(raw.replyAfter) || 0,
    replyPending: false,
    readAt: Number(raw.readAt) || 0,
  }
}

export function unpackState(data) {
  if (!data || data.version !== 1 || !Array.isArray(data.bottles)) return null
  return {
    profile: { name: sanitizeName(data.profile?.name) || '旅人' },
    settings: {
      baseUrl: String(data.settings?.baseUrl || ''),
      apiKey: String(data.settings?.apiKey || ''),
      model: String(data.settings?.model || ''),
      extraHeaders: String(data.settings?.extraHeaders || ''),
    },
    bottles: data.bottles.map(padBottle).filter(Boolean),
  }
}

export function packState(state) {
  return {
    version: 1,
    profile: state.profile,
    settings: state.settings,
    bottles: state.bottles,
  }
}

export function loadState() {
  try {
    return unpackState(JSON.parse(localStorage.getItem(KEY) || 'null'))
  } catch {
    return null
  }
}

export function saveState(state) {
  localStorage.setItem(KEY, JSON.stringify(packState(state)))
}

function configured(state) {
  return Boolean(state?.settings?.apiKey || state?.settings?.baseUrl || state?.settings?.model)
}

export function mergeStates(fileState, localState) {
  if (!fileState) return localState
  if (!localState) return fileState
  const byId = new Map()
  for (const bottle of [...fileState.bottles, ...localState.bottles]) {
    const previous = byId.get(bottle.id)
    if (!previous || activityOf(bottle) >= activityOf(previous)) byId.set(bottle.id, bottle)
  }
  const fileScore = fileState.bottles.reduce((max, bottle) => Math.max(max, activityOf(bottle)), 0)
  const localScore = localState.bottles.reduce((max, bottle) => Math.max(max, activityOf(bottle)), 0)
  let settings = fileState.settings
  if (!configured(fileState) && configured(localState)) settings = localState.settings
  else if (configured(fileState) && configured(localState) && localScore > fileScore) settings = localState.settings
  const profile = fileState.profile.name !== '旅人' ? fileState.profile : localState.profile
  return {
    profile,
    settings,
    bottles: trimBottles([...byId.values()]),
  }
}

export function trimBottles(list) {
  const next = list.slice()
  while (next.length > 80) {
    const index = next.findIndex((bottle) => bottle.authorType === 'ai' && bottle.status === 'floating')
    if (index < 0) break
    next.splice(index, 1)
  }
  return next
}

export function makeUserBottle({ name, content }) {
  const now = Date.now()
  return {
    id: makeId('b'),
    authorType: 'user',
    authorName: sanitizeName(name) || '旅人',
    content: content.trim().slice(0, LIMITS.bottle),
    createdAt: now,
    status: 'floating',
    replies: [],
    awaitReply: Math.random() < 0.72,
    replyAfter: now + 8000 + Math.random() * 7000,
    replyPending: false,
    readAt: now,
  }
}

export function makeAiBottle({ name, text }) {
  const age = 5 * 60_000 + Math.floor(Math.random() * 16 * 3_600_000)
  return {
    id: makeId('b'),
    authorType: 'ai',
    authorName: sanitizeName(name) || '过路人',
    content: String(text || '').trim().slice(0, 200),
    createdAt: Date.now() - age,
    status: 'floating',
    replies: [],
    awaitReply: false,
    replyAfter: 0,
    replyPending: false,
    readAt: 0,
  }
}

export function makeReply({ authorType, authorName, content }) {
  return {
    id: makeId('r'),
    authorType,
    authorName: sanitizeName(authorName) || '佚名',
    content: String(content || '').trim().slice(0, LIMITS.reply),
    createdAt: Date.now(),
  }
}
