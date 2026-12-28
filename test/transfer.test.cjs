const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('fs'),
  path = require('path'),
  os = require('os')
const { Application } = require('../core/application.cjs'),
  { archive, unpack, merge, migrate } = require('../core/transfer.cjs')
const { location, move, erase } = require('../core/paths.cjs')
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mex-transfer-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const s = new Application(dir)
  s.enroll('3987')
  return s
}
test('versioned profiles, scope, keys and chat round trip on clean device', async (t) => {
  const s = setup(t),
    b = setup(t)
  const pass = 'only-test-passphrase'
  await s.command('provider', {
    name: 'Groq',
    preset: 'Groq',
    url: 'https://api.groq.com/openai/v1',
    key: 'example-only',
    models: [{ id: 'openai/gpt-oss-20b' }],
    pass,
    hosting: 'other',
    consent: true,
    skip: true,
  })
  require('../test/legacy.cjs').load(s)
  await s.command('settings', { lang: 'pl', theme: 'dark' })
  await s.command('ask', { question: 'TBA max rpm' })
  const d = {
    settings: true,
    providers: true,
    machines: true,
    chats: true,
    presets: true,
    sources: true,
    action: 'both',
  }
  const packet = unpack(archive(s, d))
  assert(!packet.data.secrets && !packet.data.providers[0].secret && !packet.data.auth)
  assert(!JSON.stringify(packet.data).includes('example-only'))
  const opt = { ...d, pass, includeKeys: true, vaultPass: pass }
  const pack = unpack(archive(s, opt))
  assert.throws(() => merge(b, pack, { ...opt, pass: 'wrong' }))
  assert.equal(merge(b, pack, { ...opt, dry: true }).machines, 2)
  assert.equal(b.db.machines.length, 0)
  const pin = b.auth.pin.key
  merge(b, pack, opt)
  assert.equal(b.auth.pin.key, pin)
  assert.equal(b.p.lang, 'pl')
  assert.equal(b.p.theme, 'dark')
  assert.equal(b.db.chats[0].turns[0].answer.value, 3000)
  assert.equal(b.vault.load()[b.p.providers[0].secret].key, 'example-only')
  assert.equal(b.p.providers[0].consent, false)
  assert.deepEqual(b.db.machines, s.db.machines)
  const backup = b.state().backups[0]
  await b.command('restore', { id: backup })
  assert.equal(b.db.machines.length, 0)
  assert.equal(migrate({ version: 1, settings: { name: 'older' } }).profile.name, 'older')
  assert.throws(() => migrate({ version: 9 }))
})
test('folder migration and wipe leave unrelated files alone', async (t) => {
  const s = setup(t),
    other = setup(t)
  const loc = location(s.dir, other.dir)
  require('../test/legacy.cjs').load(s)
  move(s, loc, other.dir, true)
  assert.equal(new Application(loc.dir).db.machines.length, 2)
  fs.writeFileSync(s.file('unrelated'), 'ok')
  erase(s)
  assert(!fs.existsSync(s.file('state.json')))
  assert(fs.existsSync(s.file('unrelated')))
})
