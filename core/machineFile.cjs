const { randomUUID } = require('node:crypto')
const { check } = require('./store.cjs')
const { catalog } = require('./seed.cjs')
const { demos } = require('./catalog.cjs')
const { archive, unpack, merge } = require('./transfer.cjs')
function find(s, id) {
  return s.db.machines.find((m) => m.id === id) || demos(s.p.lang).find((m) => m.id === id)
}
function encode(s, id) {
  const m = find(s, id)
  check(m, 'notFound')
  if (!m.specs) return archive(s, { single: id, machines: true, sources: true, machineFile: true })
  const fields = Object.fromEntries(
    Object.entries(catalog).map(([k, unit]) => {
      const spec = m.specs.find((v) => v.key === k && typeof v.value === 'number')
      return [
        k,
        spec
          ? { unit, status: 'known', value: spec.value, source: { file: m.url }, confidence: 0.7 }
          : { unit, status: 'deferred', value: null },
      ]
    }),
  )
  const machine = {
    id: randomUUID(),
    name: m.name,
    type: m.family,
    manufacturer: '',
    fields,
    rows: [],
    aliases: [],
    sample: true,
    notes: [m.url, ...m.specs.map((f) => f.label + ' ' + f.value + ' ' + f.unit)],
  }
  return archive(
    { db: { ...s.db, machines: [machine] }, p: s.p },
    { single: machine.id, machines: true, machineFile: true },
  )
}
function decode(s, bytes) {
  const packet = unpack(bytes),
    { data, files } = packet
  check(data.machineFormat === 1 && data.machines?.length === 1, 'format')
  const [m] = data.machines
  for (const list of [m.aliases, m.notes])
    check(Array.isArray(list) && list.every((v) => typeof v === 'string'), 'format')
  check(typeof m.type === 'string' && typeof m.manufacturer === 'string', 'format')
  const old = m.id
  const ids = new Map()
  for (const f of data.files) {
    check(f.scope.length === 1 && f.scope[0] === old && !ids.has(f.id), 'format')
    ids.set(f.id, randomUUID())
  }
  for (const k of Object.keys(files))
    if (k !== 'manifest.json')
      check(
        data.files.some((f) => k === 'sources/' + f.hash),
        'format',
      )
  for (const k of ['qa', 'regressions', 'changes'])
    for (const x of data[k]) check(x.machine === old, 'format')
  check(
    Object.keys(data.sheets).every((k) => k === old) && !data.reviews.length && !data.coverage.length,
    'format',
  )
  let suffix = 2
  const original = m.name
  while (s.db.machines.some((x) => x.name.trim().toLowerCase() === m.name.trim().toLowerCase()))
    m.name = original + ' (' + suffix++ + ')'
  m.id = randomUUID()
  for (const f of data.files) {
    f.id = ids.get(f.id)
    f.scope = [m.id]
  }
  for (const f of [...Object.values(m.fields), ...m.rows])
    for (const v of [f, ...(f.conflicts || [])]) if (v.source?.id) v.source.id = ids.get(v.source.id)
  for (const k of ['qa', 'regressions', 'changes'])
    for (const x of data[k]) {
      x.machine = m.id
      x.id = randomUUID()
    }
  if (data.sheets[old]) data.sheets = { [m.id]: data.sheets[old] }
  merge(s, packet, { machines: true, action: 'skip' })
  return m.name
}
module.exports = { encode, decode, find }
