const test = require('node:test')
const assert = require('node:assert/strict')
const { converse } = require('../core/conversation.cjs')
const { plates } = require('../core/workshop.json')
const session = () => ({
  p: { lang: 'en', providers: [], roles: {}, local: true },
  emit() {},
  db: { machines: [], materials: [], files: [], verified: [], sheets: {} },
})
const ask = (question, answer) =>
  converse({ ...session(), last: { id: 'test', answer } }, { question, parent: answer ? 'test' : '' })
test('every plate entry is reachable with its exact multiplier and coordinate', async () => {
  assert.equal(plates.length, 576)
  for (const [i, [, v, , gears, m, , r, c]] of plates.entries()) {
    const query = [
      'metric thread',
      'inch thread',
      'longitudinal feed',
      'module thread',
      'DP thread',
      'cross feed',
    ][Math.floor(i / 96)]
    const result = await ask('TUB 660 ' + query + ' ' + v)
    assert.ok(result.headline.includes(m + ' ' + r + c + ' · ' + gears), i + ' ' + result.headline)
  }
})
test('preserve tool, operation and machine across follow ups', async () => {
  const a = await ask('C45 rough turning TUB 660 RPM')
  assert.match(a.headline, /diameter/)
  const b = await ask('Ø50 mm', a)
  assert.match(b.headline, /954.93 rpm/)
  const c = await ask('HSS', b)
  assert.match(c.headline, /159.15 rpm/)
  assert.doesNotMatch(c.headline, /CNMG/)
  assert.match((await ask('Ø1 mm', c)).headline, /OUT OF RANGE/)
  assert.match((await ask('Ø0 mm', c)).headline, /positive/)
})
test('no plate transfer across variants or approximate pitch', async () => {
  for (const model of ['760', '860', '660C'])
    assert.doesNotMatch((await ask('TUB ' + model + ' metric thread 1.5 mm')).headline, /1x B5/)
  assert.match((await ask('TUB 660 19 TPI')).headline, /No exact/)
  const a = await ask('TUB 660 metric thread')
  assert.match((await ask('1.5', a)).headline, /1x B5/)
})
test('isolated calculation over like units, mixed units rejected', async () => {
  const chain = require('../core/chain.cjs')
  const run = (question) => chain.run(session(), { question }, null, require('../locales/en.json'), {})
  const result = await run('mean of 5 mm and 7 mm')
  assert.equal(result.headline, '6 mm')
  assert.ok(result.trace.some((t) => t.name === 'run_code'))
  assert.equal((await run('mean of 5 mm and 7 rpm')).headline, require('../locales/en.json').unit)
})
test('time uses unrounded feed and explicit metric travel', async () => {
  const result = await ask('C45 rough turning CNMG Ø50 mm length 100 mm TUB 660')
  assert.match(result.headline, /0.419 min/)
  assert.deepEqual(
    result.trace.map((x) => x.name),
    ['cutting_cards', 'rpmFormula', 'feedFormula', 'timeFormula', 'spindle_ranges'],
  )
})
