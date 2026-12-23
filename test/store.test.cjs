const test = require('node:test'),
  assert = require('node:assert/strict'),
  os = require('node:os'),
  fs = require('node:fs'),
  path = require('node:path')
const { Store } = require('../core/store.cjs')
test('device lock, persisted throttle and recovery', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mex-'))
  t.after(() => fs.rmSync(dir, { recursive: true }))
  let s = new Store(dir),
    op = (x, d) => s.command(x, d)
  for (const x of [
    'step',
    'settings',
    'delete',
    'provider',
    'saveMachine',
    'knowledge',
    'change',
    'export',
    'confirm',
  ])
    await assert.rejects(op(x), /locked/)
  let code = await op('enroll', { pin: '837192' })
  await assert.rejects(op('step', { step: 13 }))
  await op('confirm')
  await op('lock')
  for (let i = 0; i < 5; i++) await assert.rejects(op('unlock', { pin: '1212' }))
  s = new Store(dir)
  await assert.rejects(op('unlock', { pin: '837192' }), /blocked/)
  s.auth.wait = 0
  await op('recover', { code, pin: '1763' })
  await assert.rejects(op('recover', { code, pin: '1111' }))
  await op('lock')
  await op('unlock', { pin: '1763' })
  assert(s.open)
  s.until = 0
  assert(!s.open)
  assert(!fs.readFileSync(s.file('auth.json'), 'utf8').includes(code))
})
test('translation parity', () => {
  for (const lang of ['pl', 'de'])
    assert.deepEqual(
      Object.keys(require('../locales/' + lang + '.json')).sort(),
      Object.keys(require('../locales/en.json')).sort(),
    )
})
