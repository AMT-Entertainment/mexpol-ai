const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('fs'),
  path = require('path'),
  os = require('os')
const { Application } = require('../core/application.cjs')
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mex-kb-'))
  t.after(() => fs.rmSync(dir, { recursive: true }))
  const s = new Application(dir)
  s.touch()
  return s
}
test('correction approval creates permanent regression and guards deletion', async (t) => {
  const s = setup(t)
  require('../test/legacy.cjs').load(s)
  const turn = await s.command('ask', { question: 'TBA service contact name?' })
  await s.command('rate', { id: turn.id, reason: 'otherReason', correction: 'DEMO service' })
  const q = {
    machine: 'tba',
    questions: { en: turn.question },
    answer: 'DEMO service',
    approver: 'DEMO admin',
    review: turn.id,
  }
  await s.command('qa', q)
  assert.equal(s.db.reviews.length, 0)
  assert.equal(s.db.regressions.length, 1)
  assert.equal((await s.command('ask', { question: turn.question })).answer.headline, 'DEMO service')
  await assert.rejects(s.command('removeQa', { id: s.db.qa.at(-1).id }), /regression/)
  assert.equal((await s.command('regress')).failures.length, 0)
  assert(fs.existsSync(s.file('eval/regressions.jsonl')))
})
test('sheet limits and file revision retrieval', async (t) => {
  const s = setup(t)
  await assert.rejects(s.command('sheet', { text: 'word '.repeat(1000) }))
  await s.command('sheet', { text: 'Test 1' })
  await s.command('sheet', { text: 'Test 2' })
  assert.equal(s.db.sheets.global.history[0].text, 'Test 1')
  const d = { name: 'info.txt', scope: [], trust: 'internal', lang: 'en', data: Buffer.from('blue rollers') }
  const id = await s.command('addFile', d)
  await s.command('addFile', { ...d, id, data: Buffer.from('red rollers') })
  const hits = await s.command('search', { query: 'rollers' })
  assert.equal(hits.length, 1)
  assert.equal(hits[0].text, 'red rollers')
})
