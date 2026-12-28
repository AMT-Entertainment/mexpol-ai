const test = require('node:test'),
  assert = require('node:assert/strict')
const { violations, conflicts, answer } = require('../core/agent.cjs'),
  { execute, validate } = require('../core/tools.cjs'),
  db = require('../test/legacy.cjs').seed()
const { profile } = require('../core/application.cjs'),
  { effort } = require('../core/llm.cjs')
test('validation, grounding, effort and conflict', () => {
  assert.deepEqual(violations('13.1 mm 1 rpm', '13,1 mm'), [1])
  assert.throws(() => validate(db, 'calculate', { expression: '2+2', extra: true }))
  assert.throws(() => validate(db, 'constructor', {}))
  assert(
    conflicts([
      { file: 'A', text: '1200 rpm' },
      { file: 'B', text: '1400 rpm' },
    ]),
  )
  assert.deepEqual(effort({ effortField: 'reasoning.effort' }, { effort: true }, 'low'), {
    reasoning: { effort: 'low' },
  })
  assert.deepEqual(effort({}, { effort: false }, 'high'), {})
})
test('untrusted script in isolated VM', async () => {
  const run = (code) => execute(db, 'run_code', { language: 'javascript', code })
  assert.equal(
    (await run('return [typeof fetch,typeof require,typeof process, 4*3]')).output,
    'undefined,undefined,undefined,12',
  )
  await assert.rejects(run('while(true){}'), /sandbox/)
})
test('verified precedence and expiry', async () => {
  const s = { p: profile(), db: structuredClone(db), emit() {} }
  s.db.qa.unshift({ questions: { en: 'max rpm' }, machine: 'tba', answer: 'DEMO approved' })
  const ask = () => answer(s, { question: 'TBA max rpm' })
  assert.equal((await ask()).basis, 'verified_answer')
  s.db.qa[0].until = '2000-01-01'
  assert.equal((await ask()).value, 3000)
})
test('streamed native tools, JSON fallback, numeric invention and retries', async (t) => {
  const http = require('node:http')
  const requests = [],
    responses = []
  const server = http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    requests.push(JSON.parse(body))
    const item = responses.shift()
    if (typeof item === 'number') {
      res.writeHead(item)
      return res.end()
    }
    res.setHeader('content-type', 'text/event-stream')
    for (const delta of item || []) res.write('data: ' + JSON.stringify({ choices: [{ delta }] }) + '\n\n')
    res.end('data: [DONE]\n\n')
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const p = profile(),
    s = { db: structuredClone(db), p, requests: new Set(), emit() {} }
  p.providers = [
    {
      enabled: true,
      consent: true,
      id: 'demo',
      name: 'test',
      hosting: 'local',
      url: 'http://127.0.0.1:' + server.address().port,
      models: [
        { id: 'one', tools: true, effort: true },
        { id: 'two', tools: false },
      ],
      effortField: 'reasoning_effort',
      timeout: 3,
    },
  ]
  p.roles.agent = 'demo:one'
  p.roles.agentFallback = 'demo:two'
  p.retries = 0
  responses.push([
    {
      tool_calls: [
        { index: 0, id: 'a', function: { name: 'get_machine_field', arguments: '{"machine":"TBA",' } },
      ],
    },
    { tool_calls: [{ index: 0, function: { arguments: '"field":"travel_x"}' } }] },
  ])
  const a = await answer(s, { question: 'TBA horizontal capacity' })
  assert.equal(a.value, 600)
  assert.equal(a.confidence, 'low')
  assert(requests[0].tools.length)
  assert.equal(requests[0].reasoning_effort, 'medium')
  responses.push(429, [{ content: '{"action":"final","headline":"7777 rpm"}' }], 429, [
    { content: '{"action":"final","headline":"8888 rpm"}' },
  ])
  const b = await answer(s, { question: 'TBA missing information' })
  assert.equal(b.basis, 'none')
  assert(!b.speak.includes('7777'))
  assert(!requests.at(-1).tools)
  assert(!requests.at(-1).reasoning_effort)
})
test('overlapping records are surfaced, injection is excluded', async () => {
  const s = { db: require('../eval/fixtures.cjs')(), p: profile(), emit() {} }
  const a = await answer(s, { question: 'TBA rotary adjustment' })
  assert.equal(a.confidence, 'low')
  assert.equal(a.sources.length, 2)
  const b = await answer(s, { question: 'TBA Phantom' })
  assert(!b.speak.includes('666'))
})
test('clarification resolves conflicting names without changing the saved question', async () => {
  const s = { db, p: profile(), emit() {} }
  const question = 'TBA TUB stainless steel or steel 12 mm drill rpm'
  const a = await answer(s, { question })
  assert.equal(a.clarify, 'machine')
  const b = await answer(s, { question, resolved: { machine: 'tba' } })
  assert.equal(b.clarify, 'material')
  const c = await answer(s, { question, resolved: { machine: 'tba', material: 'inox' } })
  assert.equal(c.value, 531)
})
test('prompt budgets, streamed output leakage and missing operation', async () => {
  const { tokens } = require('../core/documents.cjs'),
    { prompt } = require('../core/llm.cjs')
  assert(tokens(prompt('agent.system')).length <= 400)
  assert(tokens(prompt('agent.technical')).length <= 150)
  const s = { db, p: profile(), emit() {} }
  assert.equal((await answer(s, { question: 'TBA 1.4301 12 mm rpm' })).clarify, 'operation')
  assert.equal((await answer(s, { question: 'TBA drilling 1.4301 12 mm rpm' })).value, 531)
  assert.equal((await answer(s, { question: 'TBA drilling 1.4301 1/2 inch rpm' })).value, undefined)
})
test('failed remote language routing returns an explicit warning and no numeric answer', async () => {
  const p = profile(),
    s = { db, p, requests: new Set(), emit() {} }
  p.providers = [
    {
      enabled: true,
      consent: true,
      id: 'demo',
      name: 'test',
      hosting: 'local',
      url: 'http://127.0.0.1:1',
      models: [{ id: 'one', tools: true }],
      timeout: 3,
    },
  ]
  p.roles.agent = 'demo:one'
  p.retries = 0
  const a = await answer(s, { question: 'TBA bolt sizes' })
  assert.equal(a.request.name, 'request_document')
  assert(a.warnings.includes('offline'))
  assert.equal(a.confidence, 'low')
})
test('anonymous feedback only queues a review', async (t) => {
  const { Application } = require('../core/application.cjs'),
    fs = require('fs')
  const dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'mex-review-'))
  t.after(() => fs.rmSync(dir, { recursive: true }))
  const s = new Application(dir)
  s.touch()
  require('../test/legacy.cjs').load(s)
  s.lock()
  const turn = await s.command('ask', { question: 'TBA max rpm' })
  await s.command('rate', { id: turn.id, reason: 'wrongValue', correction: 'check' })
  assert.equal(s.db.reviews[0].correction, 'check')
  assert.equal(s.db.machines[0].fields.spindle_rpm_max.value, 3000)
  assert(!s.state().reviews)
})
