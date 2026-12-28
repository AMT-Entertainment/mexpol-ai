const test = require('node:test'),
  assert = require('node:assert/strict')
const { lookup, demos } = require('../core/catalog.cjs')
const { find, handlers } = require('../core/drawings.cjs')
const { local } = require('../core/editor.cjs')
test('catalog has distinct source-backed demos and separates CNC variants', () => {
  const all = demos('en')
  assert.equal(new Set(all.map((x) => x.name)).size, 86)
  assert.ok(all.every((x) => x.url.startsWith('https://sites.google.com/view/mexpol-info/')))
  assert.equal(lookup('TUS 800 MN max rpm', 'en').value, 700)
  assert.equal(lookup('TUS 800 max rpm', 'en').value, 1000)
  assert.equal(lookup('TUB 600 C max rpm', 'en').missing, true)
  assert.equal(lookup('R550 travel Y', 'en').value, 410)
  assert.equal(
    lookup('TUB 400 max rpm', 'en', null, () => true),
    undefined,
  )
})
test('bundled drawings are scoped and render offline', async () => {
  const db = { files: [] }
  const [d] = find(db, 'Show the TUS 325 headstock drawing page 1')
  assert.equal(d.id, 'zmm-0')
  assert.equal(find(db, 'Show drawing XX').length, 0)
  assert.equal(find(db, 'Show all drawings').length, 331)
  assert.match(await handlers.renderDrawing({ db }, d), /^data:image\/png/)
})
test('editor requires explicit units, keeps names, avoids edits from questions', () => {
  assert.equal(local('Name AX-900').edits.name, 'AX-900')
  assert.equal(local('Motor power 4,5 kW and Z travel 50 mm').edits.motor_power.value, 4.5)
  for (const q of ['Motor power 4 bar', 'Motor power 4 kW?', 'Z travel -20 mm', 'Set max rpm 100'])
    assert.equal(local(q), undefined)
})
