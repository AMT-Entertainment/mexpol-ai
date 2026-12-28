const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { Application } = require('../core/application.cjs')
const { encode, decode } = require('../core/machineFile.cjs')
const { converse } = require('../core/conversation.cjs')
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mx-one-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const s = new Application(dir)
  s.until = Date.now() + 60000
  require('./legacy.cjs').load(s)
  return s
}
test('dropdown demos resolve without falling through to fictional machines', async (t) => {
  const s = fixture(t)
  const machine = 'demo:TUS 325'
  assert.match(
    (await converse(s, { machine, question: 'What is the maximum spindle speed?' })).headline,
    /2200/,
  )
  assert.equal((await converse(s, { machine, question: 'Show headstock drawings' })).drawings[0].id, 'zmm-0')
  s.run('visibility', { id: machine, visible: false })
  assert.deepEqual(new Application(s.dir).extra().hiddenMachines, [machine])
  s.run('visibility', { id: machine, visible: true })
  assert.deepEqual(s.extra().hiddenMachines, [])
})
test('individual export imports as separate copy with scoped attachments', async (t) => {
  const s = fixture(t)
  s.db.machines[1].sample = false
  await s.run('ingest', { name: 'example.txt', data: Buffer.from('Example manual'), scope: ['tub'] })
  const bytes = encode(s, 'tub')
  assert.equal(decode(s, bytes), 'TUB (2)')
  const m = s.db.machines.at(-1)
  assert.ok(s.db.files.find((f) => f.name === 'example.txt' && f.scope.includes(m.id)))
  assert.equal(decode(s, encode(s, 'demo:TUS 325')), 'TUS 325')
  assert.equal(s.db.machines.at(-1).fields.spindle_rpm_max.value, 2200)
  assert.throws(() => decode(s, Buffer.from('invalid')))
})
test('retire only the fictional pair and transfer the entire catalog', (t) => {
  const s = fixture(t)
  const { remove } = require('../core/retired.cjs')
  assert.ok(remove(s.db))
  assert.equal(s.db.machines.length + s.db.files.length + s.db.qa.length, 0)
  const ids = s.extra().demos.map((x) => x.id)
  assert.equal(ids.length, 86)
  assert(!ids.includes('demo:TBA'))
  const data = encode(s, ids)
  assert.equal(decode(s, data), 86)
  assert.equal(s.db.machines.find((m) => m.name === 'TUB 400').fields.motor_power.value, 7.5)
  assert.equal(remove(s.db), false)
})
test('selected group shares one copy of each attachment', async (t) => {
  const s = fixture(t)
  s.db.machines.forEach((m) => (m.sample = false))
  await s.run('ingest', { name: 'both.txt', data: Buffer.from('shared manual'), scope: ['tba', 'tub'] })
  assert.equal(decode(s, encode(s, ['tba', 'tub'])), 2)
  assert.deepEqual(
    s.db.files.findLast((f) => f.name === 'both.txt').scope,
    s.db.machines.slice(-2).map((m) => m.id),
  )
})
