const { randomUUID } = require('node:crypto')
const { check } = require('./store.cjs')
const { catalog } = require('./seed.cjs')
const { demos } = require('./catalog.cjs')
const { archive, unpack, merge } = require('./transfer.cjs')
function find(s, id) {
  return s.db.machines.find((m) => m.id === id) || demos(s.p.lang).find((m) => m.id === id)
}
function catalogRecord(m) {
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
    catalogName: m.name,
    catalogSpecs: m.specs,
    notes: [m.url, ...m.specs.map((f) => f.label + ' ' + f.value + ' ' + f.unit)],
  }
  return machine
}
function encode(s, selection) {
  const ids = Array.isArray(selection) ? selection : [selection]
  check(ids.length && ids.length <= 1000 && new Set(ids).size === ids.length, 'format')
  const local = s.db.machines.filter((m) => ids.includes(m.id))
  const records = demos(s.p.lang)
    .filter((m) => ids.includes(m.id))
    .map(catalogRecord)
  check(records.length + local.length === ids.length, 'notFound')
  const db = { ...s.db, machines: [...local, ...records], coverage: [], reviews: [] }
  const keys = new Set(local.map((m) => m.id))
  db.files = s.db.files
    .filter((f) => f.scope.some((id) => keys.has(id)))
    .map((f) => ({ ...f, scope: f.scope.filter((id) => keys.has(id)) }))
  db.sheets = Object.fromEntries(Object.entries(s.db.sheets).filter(([id]) => keys.has(id)))
  for (const k of ['qa', 'changes', 'regressions']) db[k] = s.db[k].filter((x) => keys.has(x.machine))
  db.materials = s.db.materials.filter((x) => local.some((m) => m.rows.some((r) => r.material === x.id)))
  return archive(
    { db, p: s.p, file: (name) => s.file(name) },
    { machines: true, sources: true, machineFile: true },
  )
}
function decode(s, bytes) {
  const packet = unpack(bytes),
    { data, files } = packet
  check(
    [1, 2].includes(data.machineFormat) && data.machines?.length > 0 && data.machines.length <= 1000,
    'format',
  )
  const map = new Map(),
    names = new Set(s.db.machines.map((x) => x.name.trim().toLowerCase()))
  for (const m of data.machines) {
    check(!map.has(m.id) && !require('./retired.cjs').legacy(m), 'format')
    for (const list of [m.aliases, m.notes])
      check(Array.isArray(list) && list.every((v) => typeof v === 'string'), 'format')
    check(typeof m.type === 'string' && typeof m.manufacturer === 'string', 'format')
    map.set(m.id, randomUUID())
    let suffix = 2
    const original = m.name
    while (names.has(m.name.trim().toLowerCase())) m.name = original + ' (' + suffix++ + ')'
    names.add(m.name.trim().toLowerCase())
    m.id = map.get(m.id)
  }
  const ids = new Map()
  for (const f of data.files) {
    check(f.scope.length && f.scope.every((id) => map.has(id)) && !ids.has(f.id), 'format')
    ids.set(f.id, randomUUID())
    f.id = ids.get(f.id)
    f.scope = f.scope.map((id) => map.get(id))
  }
  for (const k of Object.keys(files))
    if (k !== 'manifest.json')
      check(
        data.files.some((f) => k === 'sources/' + f.hash),
        'format',
      )
  for (const m of data.machines)
    for (const f of [...Object.values(m.fields), ...m.rows])
      for (const v of [f, ...(f.conflicts || [])]) if (v.source?.id) v.source.id = ids.get(v.source.id)
  for (const k of ['qa', 'regressions', 'changes'])
    for (const x of data[k]) {
      check(map.has(x.machine), 'format')
      x.machine = map.get(x.machine)
      x.id = randomUUID()
    }
  check(
    Object.keys(data.sheets).every((k) => map.has(k)) && !data.reviews.length && !data.coverage.length,
    'format',
  )
  data.sheets = Object.fromEntries(Object.entries(data.sheets).map(([k, v]) => [map.get(k), v]))
  merge(s, packet, { machines: true, action: 'skip' })
  return data.machines.length === 1 ? data.machines[0].name : data.machines.length
}
module.exports = { encode, decode, find }
