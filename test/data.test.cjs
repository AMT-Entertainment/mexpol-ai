const test = require('node:test'),
  assert = require('node:assert/strict')
const { rpm, convert, calculate } = require('../core/math.cjs'),
  { seed } = require('../test/legacy.cjs'),
  { validate } = require('../core/data.cjs'),
  { search, resolve, verified, rank } = require('../core/search.cjs'),
  { pdf, office } = require('../core/documents.cjs')
const db = seed(),
  [a, b] = db.machines
test('parser and dimensional safety', () => {
  assert.equal(calculate('2*(3+sqrt(16))^2').value, 98)
  assert.equal(calculate('1 inch to mm').value, 25.4)
  assert.equal(convert(100, 'ft/min', 'm/min').value, 30.48)
  for (const x of ['1/0', '1 foo', 'process.exit()', '2 rpm to mm', 'constructor', '5+'])
    assert.throws(() => calculate(x))
})
test('sample calculations and limits', () => {
  validate(a)
  validate(b)
  assert.equal(rpm(a, a.rows[0], 12).value, 531)
  assert.equal(rpm(b, b.rows[0], 12).value, 663)
  assert.deepEqual(rpm(a, a.rows[0], 0.1).warnings, ['clamped'])
  assert(rpm(a, a.rows[0], 400).warnings.includes('oversize'))
  assert.throws(() => rpm(a, a.rows[0], 0))
})
test('aliases, scope and hybrid retrieval', () => {
  for (const q of ['stal nierdzewna', 'Edelsthal', 'stainless steel', 'inox'])
    assert.deepEqual(resolve(q, db.materials), ['inox'])
  assert.equal(search(db, 'Filterpatrone', 'tba')[0].file, 'DEMO-TBA-service.txt')
  assert.equal(search(db, 'Filterpatrone', 'none').length, 0)
  assert(verified(db, 'TBA Which fixture?', 'tba')[0].exact)
  assert.equal(rank([{ text: 'xyz', vector: [0, 1] }], 'none', [0, 1]).length, 1)
})
test('real PDF text and rasterization, docx and xlsx zip structures', async () => {
  const doc = await require('pdf-lib').PDFDocument.create()
  doc.addPage().drawText('DEMO TBA 123')
  const bytes = await doc.save()
  assert.match((await pdf(bytes))[0], /TBA 123/)
  assert.match(await pdf(bytes, null, 1), /^data:image\/png/)
  const { zipSync, strToU8 } = require('fflate')
  assert.equal(
    office(zipSync({ 'word/document.xml': strToU8('<w:p><w:t>abc</w:t></w:p>') }), 'docx')[0].trim(),
    'abc',
  )
  assert.equal(
    office(zipSync({ 'xl/worksheets/sheet1.xml': strToU8('<row><c><v>12</v></c></row>') }), 'xlsx')[0].trim(),
    '12',
  )
})
test('decimal cross-check catches cancellation error', () => {
  const { crossCheck } = require('../core/math.cjs')
  for (const expr of ['2*(3+sqrt(16))^2', '1 inch to mm', '100 ft/min to m/min', '-2^2', '(pi*3)/12', '4^-2'])
    assert(crossCheck(calculate(expr)), expr)
  assert(!crossCheck(calculate('10000000000000000+1-10000000000000000')))
})
