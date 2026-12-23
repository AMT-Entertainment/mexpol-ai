const { check } = require('./store.cjs'),
  { seed, materials, catalog } = require('./seed.cjs')
const { search, embed } = require('./search.cjs')
const { ingest } = require('./documents.cjs')
function init(s) {
  for (const k of ['machines', 'files', 'qa', 'changes', 'reviews', 'coverage', 'regressions']) s.db[k] ??= []
  s.db.sheets ??= {}
  s.db.materials ??= structuredClone(materials)
}
function validate(m) {
  check(
    m &&
      typeof m.id === 'string' &&
      /^[a-z0-9-]{1,80}$/.test(m.id) &&
      typeof m.name === 'string' &&
      m.name.trim(),
  )
  for (const [k, u] of Object.entries(catalog)) {
    const f = m.fields[k]
    check(f && f.unit === u && ['known', 'deferred', 'ignored'].includes(f.status))
    if (f.status === 'known')
      check(
        Number.isFinite(f.value) && f.value >= 0 && f.source?.file && f.confidence >= 0 && f.confidence <= 1,
      )
    else check(f.value === null)
  }
  check(
    Array.isArray(m.rows) &&
      m.rows.every(
        (r) =>
          Number.isFinite(r.vc) &&
          r.vc > 0 &&
          ['m/min', 'ft/min'].includes(r.unit) &&
          r.material &&
          r.operation &&
          r.source?.file,
      ),
  )
  const a = m.fields.spindle_rpm_min.value,
    b = m.fields.spindle_rpm_max.value
  check(a === null || b === null || a <= b, 'unit')
}
function saveMachine(s, m, overwrite) {
  validate(m)
  s.guard()
  const db = s.db,
    i = db.machines.findIndex((x) => x.id === m.id),
    old = db.machines[i]
  check(!old || overwrite, 'exists')
  for (const k of Object.keys(m.fields))
    if (JSON.stringify(old?.fields[k]) !== JSON.stringify(m.fields[k]))
      db.changes.push({
        machine: m.id,
        field: k,
        old: old?.fields[k],
        next: m.fields[k],
        at: new Date().toISOString(),
        actor: 'admin',
      })
  if (old) db.machines[i] = m
  else db.machines.push(m)
  s.save()
}
function state(s) {
  const { machines, materials, files, qa, sheets, reviews, coverage, changes } = s.db
  return {
    machines,
    hiddenMachines: s.db.hiddenMachines || [],
    demos: require('./catalog.cjs').demos(s.p.lang),
    materials,
    ...(s.open
      ? {
          files: files.map(({ chunks, ...f }) => ({
            ...f,
            count: chunks.length,
            embedded: !!chunks[0]?.vector,
          })),
          qa: qa.map(({ vector, ...q }) => q),
          sheets,
          reviews,
          coverage,
          changes,
        }
      : {}),
  }
}
const handlers = {
  visibility(s, { id, visible }) {
    check(require('./machineFile.cjs').find(s, id) && typeof visible === 'boolean')
    const hidden = new Set(s.db.hiddenMachines || [])
    if (visible) hidden.delete(id)
    else hidden.add(id)
    s.db.hiddenMachines = [...hidden]
    s.save()
  },
  sample(s) {
    const data = seed()
    check(!s.db.machines.some((m) => ['tba', 'tub'].includes(m.id)), 'exists')
    for (const k of ['machines', 'files', 'qa']) s.db[k].push(...data[k])
    Object.assign(s.db.sheets, data.sheets)
    s.save()
  },
  saveMachine(s, d) {
    saveMachine(s, d.machine, d.overwrite)
  },
  async ingest(s, d) {
    const f = await ingest(s, d, s.ocr)
    s.guard()
    s.db.files.push(f)
    s.save()
    return f.id
  },
  async search(s, d) {
    return search(s.db, d.query, d.machine, (await embed(s, [d.query]))[0])
  },
}
module.exports = { init, state, handlers, validate, saveMachine }
