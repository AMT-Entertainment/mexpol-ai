const test = require('node:test'),
  assert = require('node:assert/strict')
const { apply, blank, extract } = require('../core/extract.cjs'),
  { materials } = require('../core/seed.cjs')
test('extractor ignores fabricated pages, missing evidence and flags conflicts', () => {
  const m = blank('AX'),
    f = { field: 'spindle_rpm_max', confidence: 0.95, pageId: 'p' }
  const evidence = [{ id: 'p', text: 'Max speed 2000 rpm and 2500 rpm', file: 'D.pdf', page: 1 }]
  apply(
    m,
    [
      { ...f, value: 666 },
      { ...f, pageId: 'ignored', value: 2000 },
    ],
    evidence,
    'spindle',
    materials,
  )
  assert.equal(m.fields.spindle_rpm_max.status, 'unknown')
  apply(
    m,
    [
      { ...f, value: 2000 },
      { ...f, value: 2500 },
    ],
    evidence,
    'spindle',
    materials,
  )
  assert.equal(m.fields.spindle_rpm_max.confidence, 0)
  assert.equal(m.fields.spindle_rpm_max.conflicts[0].value, 2500)
})
test('real PDF to indexed machine via schema-limited model endpoint', async (t) => {
  const fs = require('fs'),
    http = require('http'),
    { Application } = require('../core/application.cjs')
  const dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'mex-import-'))
  const events = [],
    s = new Application(dir, (e) => events.push(e.type))
  const server = http.createServer(async (req, res) => {
    let raw = ''
    for await (const part of req) raw += part
    const body = JSON.parse(raw),
      data = JSON.parse(body.messages[1].content)
    assert(!body.tools)
    assert(!body.messages[1].content.includes('9999'))
    const observations =
      data.group === 'spindle'
        ? [
            {
              field: 'spindle_rpm_max',
              value: 2200,
              confidence: 0.95,
              pageId: data.evidence.find((x) => x.text.includes('2200')).id,
            },
          ]
        : []
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ observations }) } }] }))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.close()
    fs.rmSync(dir, { recursive: true })
  })
  s.touch()
  const id = await s.command('provider', {
    name: 'fixture',
    url: 'http://127.0.0.1:' + server.address().port,
    preset: 'Ollama',
    hosting: 'local',
    skip: true,
    consent: true,
    models: [{ id: 'qwen' }],
  })
  const m = await s.command('extract', {
    allowed: [id],
    documents: [{ name: 'AX.pdf', data: fs.readFileSync('samples/DEMO-AX.pdf') }],
    name: 'AX',
  })
  assert(events.includes('field_filled'))
  assert(events.includes('question_needed'))
  await assert.rejects(s.command('commitMachine', { machine: m }))
  for (const [k, f] of Object.entries(m.fields))
    if (f.status === 'unknown') f.status = k === 'coolant_pressure' ? 'ignored' : 'deferred'
  await s.command('commitMachine', { machine: m })
  s.lock()
  assert.equal((await s.command('ask', { question: 'AX max rpm' })).answer.value, 2200)
  assert.equal((await s.command('ask', { question: 'AX coolant pressure' })).answer.status, 'ignored')
  assert.equal((await s.command('ask', { question: 'AX motor power' })).answer.value, 4)
  assert.equal((await s.command('ask', { question: 'AX Z travel' })).answer.request.field, 'travel_z')
  assert.equal(s.db.files[0].chunks.length, 2)
})
