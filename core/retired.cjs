const legacy = (m) =>
  m.sample === true && (['tba', 'tub'].includes(m.id) || /^(tba|tub)( \(\d+\))?$/i.test(m.name))
function remove(db) {
  const ids = new Set(db.machines.filter(legacy).map((m) => m.id))
  if (!ids.size) return false
  db.machines = db.machines.filter((m) => !ids.has(m.id))
  for (const id of ids) delete db.sheets[id]
  for (const key of ['qa', 'changes', 'regressions', 'reviews'])
    db[key] = db[key].filter((x) => !ids.has(x.machine))
  db.files = db.files.filter((f) => !f.sample || !f.scope.some((id) => ids.has(id)))
  db.hiddenMachines = (db.hiddenMachines || []).filter((id) => !ids.has(id))
  return true
}
module.exports = { legacy, remove }
