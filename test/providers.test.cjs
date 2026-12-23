const test = require('node:test'),
  assert = require('node:assert/strict'),
  http = require('node:http'),
  fs = require('fs'),
  os = require('os'),
  path = require('path')
const { Application } = require('../core/application.cjs'),
  { request, endpoint } = require('../core/providers.cjs'),
  { Vault } = require('../core/vault.cjs')
test('independent encrypted providers, discovery, URL binding and local network gate', async (t) => {
  const seen = [],
    server = http.createServer((req, res) => {
      seen.push(req.headers.authorization)
      res.end(JSON.stringify({ data: [{ id: 'gpt-oss-20b' }] }))
    })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mex-'))
  t.after(() => {
    server.close()
    fs.rmSync(dir, { recursive: true })
  })
  const s = new Application(dir),
    pass = 'only-test-passphrase'
  s.touch()
  for (const key of ['first-secret', 'second-secret'])
    await s.command('provider', {
      name: 'test',
      preset: 'custom',
      url: 'http://127.0.0.1:' + server.address().port + '/v1',
      hosting: 'local',
      key,
      pass,
      consent: true,
    })
  assert.deepEqual(seen, ['Bearer first-secret', 'Bearer second-secret'])
  assert(s.p.roles.agent)
  assert(!JSON.stringify(s.state()).includes('first-secret'))
  assert(!fs.readFileSync(s.vault.file, 'utf8').includes('first-secret'))
  const v = new Vault(s.vault.file)
  assert.throws(() => v.load('bad'), /passphrase/)
  assert.equal(v.load(pass)[s.p.providers[0].secret].key, 'first-secret')
  s.settings({ local: true })
  await assert.rejects(request(s, { ...s.p.providers[0], hosting: 'eu' }, '/models'), /localBlocked/)
  await assert.rejects(
    request(s, { ...s.p.providers[0], url: 'http://localhost:9000' }, '/models'),
    /missingKey/,
  )
  assert.equal(seen.length, 2)
  assert.throws(() => endpoint('http://public.example', 'other'))
  s.lock()
  await assert.rejects(s.command('secret', { id: s.p.providers[0].id }), /locked/)
})
