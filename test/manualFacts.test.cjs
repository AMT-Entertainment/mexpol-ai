const test = require('node:test')
const assert = require('node:assert/strict')
const { converse } = require('../core/conversation.cjs')
const { PDFDocument } = require('pdf-lib')
const { ingest } = require('../core/documents.cjs')
function session(files = []) {
  return {
    p: { lang: 'pl', providers: [], roles: {}, local: true },
    guard() {},
    emit() {},
    db: { files, machines: [{ id: 'm1', name: 'MX 9', fields: {}, rows: [] }], materials: [] },
  }
}
test('real imported PDF supplies power across pages in W and kW without using demo values', async (t) => {
  const s = session()
  const fs = require('node:fs'),
    path = require('node:path')
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'mxpdf-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  s.file = (name) => path.join(dir, name)
  const pdf = await PDFDocument.create()
  for (const lines of [['Main motor 8 kW'], ['Rapid traverse motor 400 W', 'Coolant pump 120 W']]) {
    const page = pdf.addPage()
    lines.forEach((text, i) => page.drawText(text, { x: 40, y: 640 - i * 30, size: 14 }))
  }
  const file = await ingest(s, { name: 'MX9.pdf', local: true, data: await pdf.save(), scope: ['m1'] })
  s.db.files.push(file)
  const a = await converse(s, { machine: 'm1', question: 'Oblicz łączną moc silników.' })
  assert.match(a.headline, /8,52 kW/)
  assert.deepEqual(
    a.sources.map((x) => x.page),
    [1, 2],
  )
  assert.equal(a.trace.at(-1).name, 'calculate')
})
test('new dimensions, scoped files, missing rows, no interpolation', async () => {
  const doc = {
    scope: ['m1'],
    name: 'Parametry',
    chunks: [{ page: 4, text: 'Rozstaw kłów 1200 mm masa 1835 kg\nRozstaw kłów 1800 mm masa 2190 kg' }],
  }
  const s = session([
    doc,
    ...[{ archived: true }, { until: '2001-01-01' }, { scope: ['m2'] }].map((x) => ({
      ...doc,
      ...x,
      chunks: [{ page: 1, text: 'SW 1200 kg 50' }],
    })),
  ])
  const ask = (question) => converse(s, { question, machine: 'm1' })
  assert.match((await ask('O ile cięższa jest wersja 1,8 m od 1 200 mm?')).headline, /355 kg/)
  assert.match((await ask('Ile waży maszyna 1,4 m?')).headline, /Brak danych/)
})
test('never fill missing motor values from a different configuration', async () => {
  const s = session([
    { scope: ['m1'], name: 'A', chunks: [{ page: 1, text: 'Silnik główny 4 kW\nPompa chłodziwa 60 W' }] },
  ])
  const a = await converse(s, { machine: 'm1', question: 'Oblicz moc całkowitą.' })
  assert.doesNotMatch(a.headline, /kW/)
  assert.equal(a.sources.length, 1)
})
test('explicit conflicting mass, unsupported power, and multiple drive variants', async () => {
  const s = session()
  const ask = (question) => converse(s, { question })
  const a = await ask('Ile waży TUB 600 przy rozstawie kłów 2 m?')
  assert.match(a.headline, /rozbieżność.*3100 kg.*3110 kg/)
  assert.equal(a.sources.length, 2)
  assert.doesNotMatch((await ask('TUB 600 moc całkowita z napędem 18 kW')).headline, /11,64/)
  assert.match((await ask('Oblicz całkowitą moc TUB 600')).headline, /11,64 kW.*15,64 kW.*poboru/)
})
