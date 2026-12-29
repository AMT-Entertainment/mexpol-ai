const fs = require('node:fs'),
  path = require('node:path')
const { check } = require('./store.cjs'),
  { request } = require('./providers.cjs'),
  { list } = require('./models.cjs'),
  { tokens } = require('./documents.cjs')
const readPrompt = (name) =>
  fs.readFileSync(path.join(__dirname, '..', 'prompts', name + '.md'), 'utf8').trim()
const prompt = (name) =>
  ['intent', 'agent.system', 'document.answer', 'drawings'].includes(name)
    ? readPrompt('identity') + '\n' + readPrompt(name)
    : readPrompt(name)
function parse(text) {
  const raw = String(text)
    .replace(/^\s*```(?:json)?/, '')
    .replace(/```\s*$/, '')
    .trim()
  try {
    return JSON.parse(raw)
  } catch {
    return JSON.parse(require('jsonrepair').jsonrepair(raw))
  }
}
function effort(p, m, value) {
  if (!m.effort) return {}
  const fields = p.effortField.split('.')
  check(
    fields.every(
      (k) => !['__proto__', 'constructor', 'prototype', 'model', 'messages', 'tools', 'stream'].includes(k),
    ),
  )
  return fields.reduceRight((obj, k) => ({ [k]: obj }), value || 'medium')
}
async function llm(
  s,
  role,
  messages,
  {
    key,
    tools,
    schema,
    routing = false,
    stream = true,
    allowed,
    max = 700,
    signal = s.controller?.signal,
  } = {},
) {
  let failure
  for (const choice of new Set([key || s.p.roles[role], s.p.roles[role + 'Fallback']])) {
    const m = list(s.p).find((x) => x.key === choice)
    if (!m || (allowed && !allowed.includes(m.pid))) continue
    if (failure) s.emit({ type: 'fallbackModel', model: m.id })
    const p = s.p.providers.find((x) => x.id === m.pid)
    const body = {
      model: m.id,
      messages,
      stream,
      max_tokens: max,
      ...effort(p, m, routing && p.preset === 'Groq' && /gpt-oss/.test(m.id) ? 'low' : s.p.efforts[m.key]),
    }
    if (role === 'vision' && p.preset === 'Groq' && /qwen/i.test(m.id)) body.temperature = 0.1
    if (m.tools && tools) body.tools = tools
    else if (m.json)
      body.response_format = schema
        ? { type: 'json_schema', json_schema: { name: 'extraction', strict: true, schema } }
        : { type: 'json_object' }
    const count = tokens(
      JSON.stringify([messages, body.tools, body.response_format], (k, v) =>
        k === 'image_url' ? 'image' : v,
      ),
    ).length
    check(count <= Math.min(m.context || 5000, 5000), 'contextFull')
    for (let n = 0; n <= s.p.retries; n++) {
      const start = Date.now()
      try {
        const out = await request(s, p, '/chat/completions', body, signal)
        check(out.choices?.[0]?.message, 'unsupported')
        const metrics = {
          ms: Date.now() - start,
          tokens: out.usage?.total_tokens ?? count + tokens(out.choices[0].message.content || '').length,
          model: m.id,
        }
        s.emit({ type: 'metrics', ...metrics })
        return { message: out.choices[0].message, metrics }
      } catch (e) {
        if (signal?.aborted) throw Error('cancelled')
        failure = e
        if (e.message === 'unsupported' && (body.response_format || body.tools || body.stream)) {
          delete body.response_format
          delete body.tools
          body.stream = false
          n--
          continue
        }
        if (!['rate', 'offline'].includes(e.message) || n === s.p.retries) break
        if (e.message === 'rate' && s.p.roles[role + 'Fallback'] && choice !== s.p.roles[role + 'Fallback'])
          break
        // Groq may enforce request and token windows consecutively. Leave room for
        // the next planning prompt when a browser call consumed the token budget.
        const margin = e.message === 'rate' && p.preset === 'Groq' && routing ? 3 : 0
        for (let sec = Math.ceil(e.retryAfter || 2 ** n) + margin; sec > 0; sec--) {
          s.emit({ type: 'retry', reason: e.message, sec })
          await require('node:timers/promises').setTimeout(1000, null, { signal })
        }
      }
    }
  }
  throw failure || Error('chooseModel')
}
module.exports = { llm, prompt, parse, effort }
