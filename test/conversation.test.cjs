const test = require('node:test'),
  assert = require('node:assert/strict')
const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { converse, explicitInputs } = require('../core/conversation.cjs')
const { solve, formulas } = require('../core/formulas.cjs')
const { Application, profile } = require('../core/application.cjs')
const { seed, materials } = require('../test/legacy.cjs')
const { find, layout } = require('../core/drawings.cjs')
const { confidenceLimit, observations } = require('../core/manuals.cjs')
function app(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mex-chat-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const events = [],
    s = new Application(dir, (event) => events.push(event))
  s.touch()
  return { s, dir, events }
}
test('tests, acknowledgements and direct math avoid all machine data even with an active machine', async () => {
  const p = profile(),
    s = {
      p,
      get db() {
        throw Error('unexpected database use')
      },
      emit() {},
    }
  for (const question of ['test', 'Thank you!', 'danke schön', 'Dziękuję bardzo', 'Good morning']) {
    const a = await converse(s, { machine: 'tba', question })
    assert.equal(a.basis, 'chat')
    assert.equal(a.trace.length, 0)
    assert(!a.sample)
  }
  const a = await converse(s, { machine: 'tba', question: 'What is (3+4)*6?' })
  assert.equal(a.value, 42)
  assert.equal(a.trace[0].name, 'calculate')
})
test('model can answer ordinary requests mentioning machines with no database access and announces technical lookup first', async (t) => {
  const events = [],
    p = profile(),
    db = seed(),
    queries = []
  const server = http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const input = JSON.parse(JSON.parse(body).messages[1].content)
    queries.push(input)
    const out = input.question.startsWith('Rewrite')
      ? { intent: 'chat', reply: 'The machine is ready for its photo.' }
      : { intent: 'machine', query: 'spindle speed' }
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) } }] }))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  p.providers = [
    {
      id: 'dev',
      name: 'test',
      enabled: true,
      consent: true,
      hosting: 'local',
      url: 'http://127.0.0.1:' + server.address().port,
      models: [{ id: 'one' }],
      timeout: 3,
    },
  ]
  p.roles.agent = 'dev:one'
  const s = {
    p,
    emit: (e) => events.push(e.type),
    requests: new Set(),
    get db() {
      assert(events.includes('plan'))
      return db
    },
  }
  const chat = await converse(s, { question: 'Rewrite a sentence about the machine.', machine: 'tba' })
  assert.equal(chat.basis, 'chat')
  assert(!events.includes('plan'))
  assert(!JSON.stringify(queries).includes('DEMO'))
  const tech = await converse(s, { question: 'What is its max RPM?', machine: 'tba' })
  assert.equal(tech.value, 3000)
  assert(events.indexOf('plan') < events.indexOf('tool_start'))
  assert.equal(queries.length, 2)
})
test('technical followups keep context across a thank you and recalculate with the new diameter', async (t) => {
  const { s } = app(t)
  require('../test/legacy.cjs').load(s)
  const ask = (question, chat) => s.command('ask', { question, chat })
  const { chat, answer } = await ask('TBA stainless steel drill 12 mm rpm')
  assert.equal(answer.value, 531)
  await ask('thank you', chat)
  assert.equal((await ask('and 10 mm?', chat)).answer.value, 637)
  assert.equal((await ask('and the minimum?', chat)).answer.value, 40)
})
test('all eight formulas are independently checked and reject invalid inputs', () => {
  for (const id of Object.keys(formulas)) {
    const values = Object.fromEntries(Object.keys(formulas[id].inputs).map((x) => [x, 4]))
    const a = solve(id, values)
    assert(Number.isFinite(a.checked))
    assert(Math.abs(a.value - a.checked) < 1e-8)
    assert.throws(() => solve(id, {}))
  }
  assert.equal(solve('millFormula', { fz: 0.1, z: 4, n: 2000 }).value, 800)
  assert.throws(() => solve('millFormula', { fz: 0.1, z: 4.5, n: 2000 }))
  assert.equal(explicitInputs('0,1 mm/U 1000 rpm').id, 'feedFormula')
})
test('drawings support scoped aliases, page filtering, validated inline placement, and removal', async (t) => {
  const { s } = app(t)
  require('../test/legacy.cjs').load(s)
  const id = await s.command('addDrawing', {
    data: fs.readFileSync('samples/DEMO-AX.pdf'),
    name: 'drawing.pdf',
    title: 'AX-102',
    tags: 'left panel, XY',
    scope: ['tba'],
  })
  const docs = find(s.db, 'show drawing XY', 'tba')
  assert.equal(docs.length, 2)
  assert.equal(find(s.db, 'drawing XY page 2', 'tba')[0].page, 2)
  assert.equal(find(s.db, 'drawing XY', 'tub').length, 0)
  assert(layout([{ text: 'First' }, { drawing: 0 }, { text: 'Next' }, { drawing: 1 }], docs))
  assert.equal(layout([{ drawing: 0 }, { text: '3000 rpm' }, { drawing: 1 }], docs), null)
  s.lock()
  assert.match(await s.command('renderDrawing', { id, page: 2 }), /^data:image\/png/)
  await assert.rejects(s.command('deleteFile', { id }), /locked/)
  s.touch()
  await s.command('deleteFile', { id })
  await assert.rejects(s.command('renderDrawing', { id }), /notFound/)
  assert.equal((await s.command('listDrafts')).loose.length, 0)
})
test('draft survives restart and recovers a previously copied manual without cloud access', async (t) => {
  const { s, dir } = app(t),
    data = fs.readFileSync('samples/DEMO-AX.pdf')
  const hash = require('node:crypto').createHash('sha256').update(data).digest('hex')
  fs.mkdirSync(s.file('files'))
  fs.writeFileSync(s.file('files/' + hash), data)
  assert.equal((await s.command('listDrafts')).loose.length, 1)
  const m = await s.command('extract', { name: 'AX', documents: [{ hash }], local: true })
  assert.equal(m.fields.spindle_rpm_max.value, 2200)
  const next = new Application(dir)
  await assert.rejects(next.command('listDrafts'), /locked/)
  next.touch()
  const result = await next.command('listDrafts')
  assert.equal(result.drafts[0].files.length, 1)
  assert.equal(result.loose.length, 0)
  assert.equal(result.drafts[0].machine.rows[0].vc, 22)
})
test('placeholders, range endpoints and unrelated pressure cannot fill machine fields', () => {
  const page = {
    text: '[Min. RPM] [Max. RPM]\nSpray nozzle pressure 2 bar\nMaximum spindle speed 1000–2000 rpm',
  }
  assert.equal(observations(page, materials).length, 0)
  assert.equal(confidenceLimit(page, { field: 'coolant_pressure', value: 2 }, materials), 0)
  assert.equal(confidenceLimit(page, { field: 'spindle_rpm_max', value: 2000 }, materials), 0)
  assert.equal(
    confidenceLimit(
      { text: 'Maximum spindle speed [rpm]\n2200' },
      { field: 'spindle_rpm_max', value: 2200 },
      materials,
    ),
    0,
  )
})
test('a request with a machine speed limit and feed per revolution looks it up before calculating', async (t) => {
  const { s, events } = app(t)
  require('../test/legacy.cjs').load(s)
  const { answer } = await s.command('ask', { question: 'TBA feed at max rpm with 0.1 mm/rev' })
  assert.equal(answer.value, 300)
  assert.equal(answer.unit, 'mm/min')
  assert.deepEqual(
    answer.trace.map((x) => x.name),
    ['find_verified_answer', 'get_machine_field', 'calculate_formula'],
  )
  assert(events.findIndex((e) => e.type === 'plan') < events.findIndex((e) => e.type === 'tool_start'))
})
test('multilingual document search requires a verbatim quote and supported numbers', async (t) => {
  const { s } = app(t),
    responses = [],
    seen = []
  const server = http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    seen.push(JSON.parse(JSON.parse(body).messages[1].content))
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(responses.shift()) } }] }))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  s.p.providers = [
    {
      id: 'dev',
      name: 'test',
      enabled: true,
      consent: true,
      hosting: 'local',
      url: 'http://127.0.0.1:' + server.address().port,
      models: [{ id: 'one' }],
      timeout: 3,
    },
  ]
  s.p.roles.agent = 'dev:one'
  s.p.lang = 'de'
  require('../test/legacy.cjs').load(s)
  const quote = 'Wait 30 minutes between two coats of primer.'
  await s.command('ingest', {
    name: 'manual.txt',
    data: Buffer.from(quote),
    scope: ['tba'],
    trust: 'official',
  })
  const route = { intent: 'machine', query: 'coating primer minutes' }
  responses.push(route, { index: 0, quote, answer: 'Warte 30 Minuten zwischen den Schichten.' })
  const ask = async () => s.command('ask', { question: 'Wie lange zwischen den Anstrichen?', machine: 'tba' })
  const first = (await ask()).answer
  assert.match(first.headline, /30 Minuten/)
  assert.equal(first.sources[0].page, 1)
  assert.equal(first.details[0].text, quote)
  assert(!JSON.stringify(seen[0]).includes('primer'))
  responses.push(route, { index: 0, quote, answer: 'Warte 75 Minuten.' })
  assert(!(await ask()).answer.headline.includes('75'))
})
test('Mexpol identity is available without retrieval and in the agent prompts', async () => {
  for (const [lang, question] of [
    ['en', 'Who are you?'],
    ['de', 'Wer bist du?'],
    ['pl', 'Kim jesteś?'],
  ]) {
    const a = await converse({ p: { ...profile(), lang }, emit() {} }, { question, machine: 'tba' })
    assert.equal(a.basis, 'chat')
    assert.match(a.headline, /Mexpol AI/)
    assert.equal(a.trace.length, 0)
  }
  for (const name of ['intent', 'agent.system', 'document.answer', 'drawings'])
    assert.match(require('../core/llm.cjs').prompt(name), /Mexpol AI software by Mexpol/)
})
test('catalog models do not borrow fictional TUB values or silently select a motor option', async (t) => {
  const { s } = app(t)
  require('../test/legacy.cjs').load(s)
  const first = await s.command('ask', { question: 'TUB 600 motor power' })
  assert.equal(first.answer.catalog.display, '11 / 15')
  const follow = await s.command('ask', { question: 'And the spindle bore?', chat: first.chat })
  assert.equal(follow.answer.catalog.value, 80)
  const unknown = await s.command('ask', { question: 'TUB 999 max rpm' })
  assert.equal(unknown.answer.basis, 'none')
  assert(!unknown.answer.sample)
})
test('photo follow-ups use the same approved vision destination without storing image bytes', async (t) => {
  const { s } = app(t),
    requests = []
  const server = http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    requests.push(JSON.parse(body))
    res.end(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ text: 'The tower looks brown.', findings: [] }) } }],
      }),
    )
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  s.p.providers = [
    {
      id: 'dev',
      name: 'test',
      enabled: true,
      consent: true,
      hosting: 'local',
      url: 'http://127.0.0.1:' + server.address().port,
      models: [{ id: 'one', vision: true }],
      timeout: 3,
    },
  ]
  s.p.roles.vision = 'dev:one'
  const photo = {
    image: 'data:image/jpeg;base64,AAAA',
    allowed: ['dev'],
    context: [['Describe this', 'A windmill']],
  }
  const answer = (await s.command('ask', { photo, question: 'What color is it?' })).answer
  assert.equal(answer.basis, 'photo')
  assert.equal(requests[0].messages[1].content[0].image_url.url, photo.image)
  assert(!fs.readFileSync(s.file('state.json'), 'utf8').includes(photo.image))
  await s.command('ask', { photo, question: 'Thank you' })
  await assert.rejects(
    s.command('ask', { photo: { ...photo, allowed: [] }, question: 'Welche Farbe hat die Mühle?' }),
  )
  assert.equal(requests.length, 1)
})
