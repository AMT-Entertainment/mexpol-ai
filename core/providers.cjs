const { check } = require('./store.cjs'),
  { Vault } = require('./vault.cjs'),
  { roles, list, model, localPresets, recommended } = require('./models.cjs')
const { randomUUID } = require('node:crypto')
function endpoint(url, hosting) {
  let u
  try {
    u = new URL(url)
  } catch {
    throw Error('url')
  }
  check(
    !u.username &&
      !u.password &&
      !u.search &&
      !u.hash &&
      (u.protocol === 'https:' || (hosting === 'local' && u.protocol === 'http:')),
    'url',
  )
  return u.href.replace(/\/+$/, '')
}
function cleanModel(m) {
  check(typeof m.id === 'string' && m.id.trim() && m.id.length <= 256)
  const obj = model(m.id.trim())
  for (const k of ['tools', 'vision', 'effort', 'json', 'favorite', 'custom'])
    if (typeof m[k] === 'boolean') obj[k] = m[k]
  if (typeof m.label === 'string') obj.label = m.label.slice(0, 100)
  if (+m.context > 0) obj.context = +m.context
  return obj
}
function provider(d, old) {
  check(typeof d.name === 'string' && d.name.trim() && ['local', 'eu', 'other'].includes(d.hosting))
  const { hosting, preset, effortField } = d
  const url = endpoint(d.url, hosting)
  check(!effortField || /^[a-zA-Z][\w.]{0,80}$/.test(effortField))
  return {
    id: old?.id || randomUUID(),
    name: d.name.trim().slice(0, 100),
    hosting,
    url,
    preset: String(preset),
    enabled: d.enabled !== false,
    timeout: Math.max(3, Math.min(+d.timeout || 60, 600)),
    effortField: effortField || 'reasoning_effort',
    models: (d.models || []).map(cleanModel),
    consent: d.consent === true,
    refreshed: old?.url === url ? old.refreshed : 0,
  }
}
function validSecret(d, p) {
  const key = d.key?.trim() || '',
    headers = JSON.parse(d.headers || '{}')
  check(key || localPresets.includes(p.preset), 'missingKey')
  check(headers && typeof headers === 'object' && !Array.isArray(headers))
  for (const [k, v] of Object.entries(headers))
    check(
      /^[a-zA-Z][\w-]*$/.test(k) &&
        !/^(host|content-length|authorization|connection|transfer-encoding|cookie)$/i.test(k) &&
        typeof v === 'string' &&
        !/[\r\n]/.test(v),
    )
  return { key, headers, url: p.url }
}
async function request(s, p, path, body, signal, secret) {
  check(p?.enabled, 'chooseModel')
  check(!s.p.local || p.hosting === 'local', 'localBlocked')
  check(p.consent, 'consent')
  const token = secret ?? (p.secret ? s.vault.load()[p.secret] : null)
  if (p.secret && !secret) check(token && token.url === p.url, 'missingKey')
  const headers = { ...token?.headers }
  if (token?.key) headers.authorization = 'Bearer ' + token.key
  const form = body instanceof FormData
  if (body && !form) headers['content-type'] = 'application/json'
  const abort = AbortSignal.timeout(p.timeout * 1000)
  const controller = new AbortController()
  s.requests.add(controller)
  s.emit({ type: 'network', name: p.name, active: true, remote: p.hosting !== 'local' })
  try {
    const r = await fetch(endpoint(p.url, p.hosting) + path, {
      method: body ? 'POST' : 'GET',
      headers,
      body: form ? body : body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.any([signal, abort.signal ?? abort, controller.signal].filter(Boolean)),
    })
    if (r.status === 429)
      throw Object.assign(Error('rate'), {
        retryAfter: Math.min(60, Number(r.headers.get('retry-after')) || 0),
      })
    if (!r.ok)
      throw Error(
        { 401: 'unauthorized', 403: 'unauthorized', 429: 'rate', 404: 'noModels', 400: 'unsupported' }[
          r.status
        ] || 'offline',
      )
    if (body?.stream && r.headers.get('content-type')?.includes('text/event-stream'))
      return await stream(r, s)
    return await r.json()
  } catch (e) {
    if (signal?.aborted || controller.signal.aborted) throw Error('cancelled')
    if (['unauthorized', 'rate', 'noModels', 'unsupported'].includes(e.message)) throw e
    throw Error('offline')
  } finally {
    s.requests.delete(controller)
    s.emit({ type: 'network', name: p.name, active: false })
  }
}
async function stream(r, s) {
  const decoder = new TextDecoder(),
    out = { content: '', tool_calls: [] }
  let buffer = '',
    usage
  for await (const part of r.body) {
    buffer += decoder.decode(part, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data:') || line.includes('[DONE]')) continue
      const item = JSON.parse(line.slice(5))
      usage = item.usage || usage
      const delta = item.choices?.[0]?.delta
      if (!delta) continue
      if (delta.content) {
        out.content += delta.content
        s.emit({ type: 'token', length: out.content.length })
      }
      for (const a of delta.tool_calls || []) {
        const t = (out.tool_calls[a.index] ??= {
          id: a.id,
          type: 'function',
          function: { name: '', arguments: '' },
        })
        t.function.name += a.function?.name || ''
        t.function.arguments += a.function?.arguments || ''
      }
      check(out.content.length < 1000000)
    }
  }
  return { choices: [{ message: { ...out, role: 'assistant' } }], usage }
}
function assign(p) {
  const models = list(p)
  for (const role of roles) {
    if (models.some((m) => m.key === p.roles[role])) continue
    const pick =
      models.find((m) => recommended(m, role)) || (['agent', 'extractor'].includes(role) ? models[0] : null)
    p.roles[role] = pick?.key || ''
  }
}
async function discover(s, p, secret) {
  const data = await request(s, p, '/models', null, null, secret)
  check(Array.isArray(data.data), 'noModels')
  const ids = new Map(p.models.map((m) => [m.id, m]))
  for (const row of data.data)
    if (typeof row.id === 'string' && !ids.has(row.id))
      ids.set(row.id, cleanModel({ id: row.id, context: row.context_length }))
  p.models = [...ids.values()]
  p.refreshed = Date.now()
  return p.models
}
const handlers = {
  async provider(s, d) {
    const all = s.p.providers,
      idx = all.findIndex((x) => x.id === d.id),
      old = all[idx]
    const p = provider(d, old),
      secret = validSecret(d, p)
    check(p.consent || d.skip, 'consent')
    if (secret.key || Object.keys(secret.headers).length) {
      p.secret = randomUUID()
      s.vault.update({ [p.secret]: secret }, d.pass)
    }
    if (old?.secret && !s.references?.(old.secret)) s.vault.update({ [old.secret]: undefined })
    if (old) all[idx] = p
    else all.push(p)
    assign(s.p)
    s.save()
    if (!d.skip && p.enabled) {
      await discover(s, p, secret)
      assign(s.p)
      s.save()
    }
    if (p.preset === 'Groq' && !s.p.presets.length) {
      for (const [suffix, effort] of [
        ['20b', 'low'],
        ['120b', 'high'],
      ]) {
        const m = p.models.find((x) => x.id === 'openai/gpt-oss-' + suffix)
        if (m) {
          const key = p.id + ':' + m.id
          s.p.presets.push({ name: 'GPT-OSS ' + suffix.toUpperCase(), model: key, effort })
          s.p.efforts[key] = effort
        }
      }
      s.save()
    }
    return p.id
  },
  async test(s, d) {
    const p = provider(d),
      start = Date.now()
    return { models: await discover(s, p, validSecret(d, p)), ms: Date.now() - start }
  },
  secret(s, d) {
    const p = s.p.providers.find((x) => x.id === d.id)
    check(p)
    return p.secret ? s.vault.load(d.pass)[p.secret] : {}
  },
  vault(s, d) {
    s.vault.load(d.pass)
  },
  async manage(s, d) {
    const a = s.p.providers,
      i = a.findIndex((p) => p.id === d.id),
      p = a[i]
    check(p)
    if (d.action === 'delete') {
      if (p.secret && !s.references?.(p.secret)) s.vault.update({ [p.secret]: undefined })
      a.splice(i, 1)
    } else if (d.action === 'up' && i) a.splice(i - 1, 0, ...a.splice(i, 1))
    else if (d.action === 'toggle') p.enabled = !p.enabled
    else if (d.action === 'refresh') {
      p.consent = true
      await discover(s, p)
    } else if (d.action === 'model') {
      const m = cleanModel(d.model),
        index = p.models.findIndex((v) => v.id === m.id)
      if (index < 0) p.models.push(m)
      else p.models[index] = m
    }
    assign(s.p)
    s.save()
  },
  async probe(s, d) {
    const m = list(s.p).find((x) => x.key === d.key)
    check(m)
    const p = s.p.providers.find((x) => x.id === m.pid),
      results = {}
    for (const [k, extra] of Object.entries({
      tools: {
        tools: [
          {
            type: 'function',
            function: {
              name: 'ok',
              description: 'Return success',
              parameters: { type: 'object', properties: {} },
            },
          },
        ],
        tool_choice: 'required',
      },
      effort: { [p.effortField]: 'low' },
      json: { response_format: { type: 'json_object' } },
      vision: {
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Name color' },
              {
                type: 'image_url',
                image_url: {
                  url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
                },
              },
            ],
          },
        ],
      },
    })) {
      s.guard()
      try {
        const r = await request(s, p, '/chat/completions', {
          model: m.id,
          messages: [{ role: 'user', content: 'Call ok if possible or return JSON {}' }],
          max_tokens: 32,
          ...extra,
        })
        results[k] = k === 'tools' ? !!r.choices[0].message.tool_calls?.length : !!r.choices?.length
      } catch (e) {
        if (e.message !== 'unsupported') throw e
        results[k] = false
      }
    }
    return results
  },
  settings(s, d) {
    s.settings(d)
    s.save()
  },
  homeModel(s, d) {
    check(!s.p.restricted)
    s.homeModel(d)
    s.save()
  },
}
module.exports = { handlers, request, assign, discover, endpoint, provider, cleanModel }
