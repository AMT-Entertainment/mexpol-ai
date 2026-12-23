const { check } = require('./store.cjs'),
  { saveMachine } = require('./data.cjs'),
  { approve } = require('./knowledge.cjs')
async function fill(s, d) {
  const turn = s.last?.id === d.id ? s.last : s.db.chats.flatMap((c) => c.turns).find((t) => t.id === d.id)
  const request = turn?.answer.request
  check(request?.name === 'request_data_addition')
  const { machine, field } = request
  const db = structuredClone(s.db),
    m = structuredClone(db.machines.find((x) => x.id === machine))
  check(m && ['unknown', 'deferred'].includes(m.fields[field]?.status), 'exists')
  check(['known', 'deferred', 'ignored'].includes(d.status))
  if (d.status === 'known') check(Number.isFinite(d.value) && d.value >= 0)
  m.fields[field] = {
    status: d.status,
    unit: m.fields[field].unit,
    value: d.status === 'known' ? d.value : null,
    ...(d.status === 'known' ? { confidence: 1, source: { file: 'manual' } } : {}),
  }
  saveMachine({ db, guard: () => s.guard(), save() {} }, m, true)
  await approve(s, {}, db)
  return { question: turn.question, machine, chat: turn.chat }
}
module.exports = { handlers: { fill } }
