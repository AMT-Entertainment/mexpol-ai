const test = require('node:test')
const assert = require('node:assert/strict')
const { select, validate } = require('../core/reader.cjs')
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
test('retrieve a sentence from a long PDF without table fields', async (t) => {
  const s = session()
  const fs = require('node:fs'),
    path = require('node:path')
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'mxpdf-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  s.file = (name) => path.join(dir, name)
  const pdf = await PDFDocument.create()
  for (let i = 1; i <= 80; i++)
    pdf
      .addPage()
      .drawText(
        i === 63
          ? 'Replace the intake cartridge after 450 hours of service.'
          : 'Inspection notes for assembly ' + i + '. Check the surface finish.',
        { x: 20, y: 600, size: 12 },
      )
  const file = await ingest(s, { name: 'PR999.pdf', data: await pdf.save(), scope: ['m1'], local: true })
  const rows = select([file, { ...file, archived: true, name: 'old' }], ['intake cartridge'])
  assert(rows.some((x) => x.page === 63 && x.text.includes('450')))
  assert(rows.every((x) => x.file === 'PR999.pdf'))
})
test('require evidence and check units, components and operands', () => {
  const rows = [{ text: 'Długość mm 410' }, { text: 'Skok 150 mm' }, { text: 'Przelot wrzeciona 90 mm' }]
  const check = (item, q = '') => validate(item, rows, 'pl', q)
  assert.equal(
    check({ refs: [1, 2], op: 'difference', values: [410, 150], unit: 'mm' }, 'Oblicz różnicę').text,
    '260 mm',
  )
  assert.equal(
    check({ refs: [1, 2], op: 'sum', values: [410, 200], unit: 'mm' }, 'Oblicz sumę').reason,
    'unit',
  )
  assert.equal(check({ refs: [3], text: '90 mm' }, 'Średnica tulei konika?').reason, 'component')
  assert.equal(check({ refs: [1], text: '410 kg' }).reason, 'unit')
  assert.equal(check({ refs: [1], text: '411 mm' }).reason, 'unsupported')
  assert.equal(check({ refs: [4], text: '10' }).reason, 'invalid')
  assert.equal(check({ refs: [], text: 'OK' }).reason, 'missing')
})
