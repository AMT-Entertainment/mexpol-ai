const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('fs'),
  os = require('os'),
  path = require('path')
const { Application } = require('../core/application.cjs')
test('protected fill, continuation, stale card and ignored field', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mex-card-'))
  t.after(() => fs.rmSync(dir, { recursive: true }))
  const s = new Application(dir)
  s.touch()
  require('../test/legacy.cjs').load(s)
  s.lock()
  const turn = await s.command('ask', { question: 'TBA Z travel' })
  const d = { id: turn.id, value: 123, status: 'known' }
  await assert.rejects(s.command('fill', d), /locked/)
  s.touch()
  const request = await s.command('fill', d)
  assert.equal((await s.command('ask', request)).answer.value, 123)
  await assert.rejects(s.command('fill', d), /exists/)
  const second = await s.command('ask', { question: 'TUB Z travel' })
  await s.command('fill', { id: second.id, status: 'ignored' })
  const result = await s.command('ask', { question: 'TUB Z travel' })
  assert.equal(result.answer.status, 'ignored')
  assert(!result.answer.request)
})
