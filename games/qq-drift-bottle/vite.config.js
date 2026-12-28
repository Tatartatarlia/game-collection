import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const stateFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '.drift-state.json')

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > 200_000) {
        reject(new Error('请求体过大'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function normalizeEndpoint(baseUrl) {
  let endpoint = String(baseUrl || '').trim()
  if (!/^https?:\/\//i.test(endpoint)) {
    throw new Error('接口地址必须以 http:// 或 https:// 开头')
  }
  endpoint = endpoint.replace(/\/+$/, '')
  if (/\/chat\/completions$/i.test(endpoint) || /\/completions$/i.test(endpoint)) {
    return endpoint
  }
  return `${endpoint}/chat/completions`
}

function parseExtraHeaders(raw) {
  const headers = {}
  if (!raw) return headers
  const text = typeof raw === 'string' ? raw : ''
  for (const line of text.split(/\r?\n/)) {
    const index = line.indexOf(':')
    if (index <= 0) continue
    const key = line.slice(0, index).trim()
    const value = line.slice(index + 1).trim()
    if (!key || !value) continue
    if (/^(host|content-length|connection|transfer-encoding)$/i.test(key)) continue
    headers[key] = value
  }
  return headers
}

function driftProxy() {
  const handle = async (req, res, next) => {
    const urlPath = req.url?.split('?')[0]
    if (urlPath === '/api/drift-state') {
      if (req.method === 'GET') {
        let text = 'null'
        try {
          text = fs.readFileSync(stateFile, 'utf8') || 'null'
        } catch {
          text = 'null'
        }
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(text)
        return
      }
      if (req.method === 'PUT') {
        try {
          const raw = await readBody(req)
          JSON.parse(raw)
          fs.writeFileSync(stateFile, raw)
          res.statusCode = 204
          res.end()
        } catch (error) {
          res.statusCode = 400
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: { message: error?.message || '存档没有写成' } }))
        }
        return
      }
    }
    if (urlPath !== '/api/drift-chat') return next()
    if (req.method !== 'POST') {
      res.statusCode = 405
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: { message: '只接受 POST' } }))
      return
    }
    try {
      const body = JSON.parse(await readBody(req))
      if (!Array.isArray(body.messages)) throw new Error('请求缺少对话内容')
      const endpoint = normalizeEndpoint(body.baseUrl)
      const payload = {
        model: String(body.model || '').trim(),
        messages: body.messages,
      }
      if (typeof body.temperature === 'number') payload.temperature = body.temperature
      if (body.max_tokens) payload.max_tokens = body.max_tokens
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${String(body.apiKey || '').trim()}`,
          ...parseExtraHeaders(body.extraHeaders),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(50_000),
      })
      const text = await upstream.text()
      res.statusCode = upstream.status
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json; charset=utf-8')
      res.end(text)
    } catch (error) {
      res.statusCode = 502
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: { message: error?.message || '转发失败' } }))
    }
  }

  return {
    name: 'drift-proxy',
    configureServer(server) {
      server.middlewares.use(handle)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handle)
    },
  }
}

export default defineConfig({
  plugins: [react(), driftProxy()],
  server: {
    host: '127.0.0.1',
    port: 5193,
    strictPort: true,
  },
})
