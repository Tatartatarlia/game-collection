import { sanitizeName } from './logic.js'

const SYSTEM = `你在一款单机漂流瓶里，扮演许多彼此不同的普通人。你写出的每一段都要像某个具体的人随手塞进玻璃瓶的信，而不是助手的回复。
要求：
- 使用简体中文
- 友善、松弛、生活化，可以有一点害羞、幽默或发呆
- 写具体小事，比如天气、食堂、夜班、窗台、车站、旧歌、城市的某一角
- 不要鸡汤口号，不要频繁用“亲爱的陌生人”开头
- 不要承认自己是人工智能、模型、程序或机器人
- 不要索取联系方式、住址、真实姓名、验证码或金钱
- 不要色情、暴力、歧视或政治煽动
- 每条口气都不一样
示例只说明尺度，不要照抄，也不要复用示例里的署名：
- 阿柠：食堂的糖醋排骨又卖完了。我端着米饭站在窗口，忽然觉得这件小事值得扔进海里。
- 南风慢：夜班地铁空得能听见钥匙。如果你也醒着，就把这只瓶子当成一声很轻的嗨。`

function httpMessage(status, detail) {
  const tail = detail ? String(detail).replace(/\s+/g, ' ').slice(0, 160) : ''
  if (status === 401 || status === 403) return tail ? `密钥被拒绝：${tail}` : '密钥被拒绝'
  if (status === 404) return '接口地址没有找到。根地址一般要带 /v1'
  if (status === 429) return '请求太频繁，海风要歇一会儿'
  if (status === 502) return tail || '本地转发没有把信送出去'
  return tail ? `接口返回 ${status}：${tail}` : `接口返回 ${status}`
}

function textFromContent(content) {
  if (typeof content === 'string') return content.trim()
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part
        if (!part || typeof part !== 'object') return ''
        if (part.type === 'reasoning' || part.type === 'thinking') return ''
        return part.text || part.content || part.output_text || ''
      })
      .join('')
      .trim()
  }
  if (content && typeof content === 'object') {
    const text = content.text || content.content || content.output_text || ''
    return typeof text === 'string' ? text.trim() : ''
  }
  return ''
}

function choiceOf(data) {
  return data?.choices?.[0] || data?.data?.choices?.[0] || null
}

function assistantText(data) {
  const payloads = [data, data?.data, data?.result].filter((item) => item && typeof item === 'object')
  for (const payload of payloads) {
    const choice = payload.choices?.[0]
    const fromChoice = textFromContent(choice?.message?.content)
      || textFromContent(choice?.delta?.content)
      || textFromContent(choice?.text)
    if (fromChoice) return fromChoice
    if (typeof payload.output_text === 'string' && payload.output_text.trim()) return payload.output_text.trim()
    if (Array.isArray(payload.output)) {
      const joined = payload.output
        .flatMap((item) => item?.content || [])
        .map((part) => textFromContent(part))
        .join('')
        .trim()
      if (joined) return joined
    }
    const fromContent = textFromContent(payload.content)
    if (fromContent) return fromContent
    const parts = payload.candidates?.[0]?.content?.parts
    if (Array.isArray(parts)) {
      const joined = parts.map((part) => textFromContent(part)).join('').trim()
      if (joined) return joined
    }
    if (typeof payload.response === 'string' && payload.response.trim()) return payload.response.trim()
    if (typeof payload.text === 'string' && payload.text.trim()) return payload.text.trim()
  }
  return ''
}

function reasoningText(data) {
  const choice = choiceOf(data)
  return String(choice?.message?.reasoning_content || choice?.message?.reasoning || '').trim()
}

function thinkingConsumed(data) {
  const choice = choiceOf(data)
  if (!choice || assistantText(data)) return false
  return choice.finish_reason === 'length' || Boolean(reasoningText(data))
}

function answerFromReasoning(data) {
  const text = reasoningText(data)
  if (!text) return ''
  if (/"bottles"|"text"|"name"/.test(text)) return text
  return ''
}

function visibleAnswer(text) {
  const stripped = String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  return stripped || String(text || '').trim()
}

function emptyMessage(data) {
  const finish = choiceOf(data)?.finish_reason
  if (thinkingConsumed(data)) {
    return '模型把输出额度用在思考上，正文是空的。可以换一个不带思考的模型，或把接口的思考强度调低。'
  }
  return finish ? `模型返回了空内容（${finish}）` : '模型返回了空内容'
}

async function postChat(settings, payload) {
  let response
  try {
    response = await fetch('/api/drift-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baseUrl: settings.baseUrl,
        apiKey: settings.apiKey,
        model: settings.model,
        extraHeaders: settings.extraHeaders || '',
        ...payload,
      }),
    })
  } catch {
    throw new Error('没有连上本地转发。请用 npm run dev 打开这个页面。')
  }

  const raw = await response.text()
  let data
  try {
    data = raw ? JSON.parse(raw) : {}
  } catch {
    if (response.status === 404) {
      throw new Error('没有找到本地转发接口。请用 npm run dev 重新打开。')
    }
    throw new Error('接口没有返回 JSON')
  }

  if (!response.ok) {
    const message = data?.error?.message || data?.message || data?.error || ''
    const error = new Error(httpMessage(response.status, typeof message === 'string' ? message : ''))
    error.status = response.status
    throw error
  }

  return { text: visibleAnswer(assistantText(data)), data }
}

async function complete(settings, messages, options) {
  const model = String(settings.model || '')
  const tokens = Math.max(options.max_tokens || 0, 4096)
  const glm = /glm/i.test(model)
  const qwen = /qwen|qwq/i.test(model)
  const attempts = [
    {
      temperature: options.temperature,
      max_tokens: tokens,
      ...(glm ? { reasoning_effort: 'low' } : {}),
      ...(qwen ? { enable_thinking: false } : {}),
    },
  ]
  let last = null

  for (let index = 0; index < attempts.length && index < 4; index += 1) {
    const spec = attempts[index]
    try {
      const result = await postChat(settings, { messages, ...spec })
      last = result
      if (result.text) return result.text
      const reasoned = answerFromReasoning(result.data)
      if (reasoned) return reasoned
      const needsRoom = thinkingConsumed(result.data)
      if (needsRoom && spec.max_tokens < 8192) {
        attempts.push({
          max_tokens: 8192,
          reasoning_effort: 'low',
          ...(qwen ? { enable_thinking: false } : {}),
        })
      }
    } catch (error) {
      last = { error, data: null }
      const message = error.message || ''
      const rejected = error.status === 400 || error.status === 422 || /unsupported|unknown|max_tokens|temperature|reasoning|thinking/i.test(message)
      if (index === 0 && rejected) attempts.push({ max_tokens: tokens })
      else if (!rejected) throw error
    }
  }

  if (last?.error && !last?.data) throw last.error
  const reasoned = answerFromReasoning(last?.data)
  if (reasoned) return reasoned
  throw new Error(emptyMessage(last?.data))
}

export function extractJSON(raw) {
  let text = String(raw || '').trim()
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(text)
  } catch {
    // 模型常会在 JSON 前后多写一句。
  }
  const objectStart = text.indexOf('{')
  const objectEnd = text.lastIndexOf('}')
  if (objectStart >= 0 && objectEnd > objectStart) {
    try {
      return JSON.parse(text.slice(objectStart, objectEnd + 1))
    } catch {
      // 继续尝试数组
    }
  }
  const arrayStart = text.indexOf('[')
  const arrayEnd = text.lastIndexOf(']')
  if (arrayStart >= 0 && arrayEnd > arrayStart) {
    try {
      return JSON.parse(text.slice(arrayStart, arrayEnd + 1))
    } catch {
      // 落到统一错误
    }
  }
  throw new Error(`模型有响应，但不是约定的 JSON。开头是：${text.slice(0, 60)}`)
}

function pickArray(data) {
  if (Array.isArray(data)) return data
  if (!data || typeof data !== 'object') return []
  for (const key of ['bottles', 'letters', 'data', 'items']) {
    if (Array.isArray(data[key])) return data[key]
  }
  if (data.name || data.text || data.content) return [data]
  return []
}

function cleanBottles(list, { forbid, forceName } = {}) {
  const out = []
  const names = new Set()
  for (const item of list) {
    let name = forceName || sanitizeName(item?.name || item?.author || '')
    let text = String(item?.text || item?.content || '').trim()
    if (!name || ['昵称', '陌生人', '用户', 'AI', 'ai'].includes(name)) continue
    if (forbid && name === forbid) name = '过路的人'
    if (/作为 ?AI|语言模型|我是(?:一个)?AI|人工智能助手/i.test(text)) continue
    if (text.startsWith(`${name}：`) || text.startsWith(`${name}:`)) {
      text = text.slice(name.length + 1).trim()
    }
    if (text.length < 8 || text === '正文') continue
    if (names.has(name)) continue
    names.add(name)
    out.push({ name, text: text.slice(0, 200) })
  }
  return out
}

const MOODS = ['通勤', '下雨天', '食堂', '夜路', '窗台', '旧歌', '图书馆', '宿舍熄灯', '便利店', '晚风']

export async function generateBottles(settings, count, avoid = []) {
  const amount = Math.max(1, Math.min(4, count))
  const mood = MOODS[Math.floor(Math.random() * MOODS.length)]
  const avoidLine = avoid.length ? `不要使用这些署名：${avoid.join('、')}。` : ''
  const raw = await complete(
    settings,
    [
      { role: 'system', content: SYSTEM },
      {
        role: 'user',
        content: `请写 ${amount} 封不同的人投入海里的漂流瓶。${avoidLine}
其中最多一封可以轻轻沾到「${mood}」，其余换成别的生活片段。
只输出 JSON，不要 Markdown。
格式：{"bottles":[{"name":"昵称","text":"正文"}]}
正文 40 到 120 个字。昵称 2 到 8 个字，彼此不要重复。`,
      },
    ],
    { temperature: 0.95, max_tokens: 4096 },
  )
  const list = cleanBottles(pickArray(extractJSON(raw)))
  if (!list.length) throw new Error('模型这次没有写成漂流瓶')
  return list.slice(0, amount)
}

export async function generateStrangerReply(settings, bottle) {
  const raw = await complete(
    settings,
    [
      { role: 'system', content: SYSTEM },
      {
        role: 'user',
        content: `你从海里捞到这只漂流瓶，决定回一封短信。
来信人：${bottle.authorName}
来信：${bottle.content}
请新起一个中文昵称，不要和来信人相同。
回信 40 到 100 字，要接住来信里的具体事物，再带一句你自己的生活。
只输出 JSON：{"name":"昵称","text":"正文"}`,
      },
    ],
    { temperature: 0.9, max_tokens: 4096 },
  )
  const list = cleanBottles(pickArray(extractJSON(raw)), { forbid: bottle.authorName })
  if (!list.length) throw new Error('模型这次没有写成回信')
  return list[0]
}

export async function generateContinue(settings, bottle, party) {
  const lines = [ `${bottle.authorName}：${bottle.content}`, ...bottle.replies.map((reply) => `${reply.authorName}：${reply.content}`) ]
  const who = party.mode === 'author'
    ? `你就是「${party.name}」，这只瓶子最初是你写的。请保持同一个人的口气。`
    : `你就是「${party.name}」，你之前捞过这只瓶子并回过信。请保持同一个人的口气。`
  const raw = await complete(
    settings,
    [
      { role: 'system', content: SYSTEM },
      {
        role: 'user',
        content: `${who}
下面是瓶中的通信。请回复最后一封，40 到 100 字，接住对方刚提到的具体事物，再带一小句近况。
不要总结全文，不要自称人工智能。
只输出 JSON：{"name":"${party.name}","text":"正文"}
通信：
${lines.slice(-7).join('\n')}`,
      },
    ],
    { temperature: 0.85, max_tokens: 4096 },
  )
  const list = cleanBottles(pickArray(extractJSON(raw)), { forceName: party.name })
  if (!list.length) throw new Error('模型这次没有写成回信')
  return list[0]
}

export async function testDrift(settings) {
  const raw = await complete(
    settings,
    [
      { role: 'system', content: SYSTEM },
      {
        role: 'user',
        content: '请写一封最短的漂流瓶作为试航，40 字左右。只输出 JSON：{"name":"昵称","text":"正文"}',
      },
    ],
    { temperature: 0.9, max_tokens: 4096 },
  )
  const list = cleanBottles(pickArray(extractJSON(raw)))
  if (!list.length) throw new Error('模型有响应，但没有写成漂流瓶')
  return list[0]
}
