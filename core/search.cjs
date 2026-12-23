const { list } = require('./models.cjs'),
  { request } = require('./providers.cjs')
const norm = (text) =>
  String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('ł', 'l')
    .replaceAll('ß', 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const words = (text) =>
  norm(text)
    .split(' ')
    .filter(
      (x) =>
        x.length > 1 &&
        !/^(the|and|for|auf|fur|die|der|das|wie|jest|what|how|this|with|dla|czy|which|ile|was|are|is|of|to|on|in|na|do)$/.test(
          x,
        ),
    )
function near(x, y) {
  if (x === y) return true
  if (x.length < 6 || Math.abs(x.length - y.length) > 1) return false
  let i = 0
  while (x[i] === y[i] && i < x.length) i++
  return (
    x.slice(i + 1) === y.slice(i) ||
    x.slice(i) === y.slice(i + 1) ||
    x.slice(i + 1) === y.slice(i + 1) ||
    (x[i] === y[i + 1] && y[i] === x[i + 1] && x.slice(i + 2) === y.slice(i + 2))
  )
}
function resolve(text, entries) {
  const parts = norm(text).split(' '),
    choices = []
  for (const x of entries)
    for (const a of [x.name, ...(x.aliases || [])]) {
      const n = norm(a)
      if (!n) continue
      const terms = n.split(' ')
      parts.forEach((_, i) => {
        if (terms.every((term, j) => parts[i + j] && near(term, parts[i + j])))
          choices.push({ id: x.id, start: i, end: i + terms.length })
      })
    }
  return [
    ...new Set(
      choices
        .filter(
          (x) =>
            !choices.some(
              (y) => y.start <= x.start && y.end >= x.end && (y.start < x.start || y.end > x.end),
            ),
        )
        .map((x) => x.id),
    ),
  ]
}
function rank(rows, query, vector) {
  const q = [...new Set(words(query))],
    docs = rows.map((x) => words(x.text)),
    N = docs.length,
    avg = docs.reduce((a, x) => a + x.length, 0) / (N || 1) || 1
  const freqs = q.map((w) => docs.filter((d) => d.includes(w)).length)
  return rows
    .map((r, j) => {
      const doc = docs[j]
      let score = q.reduce((n, w, i) => {
        const f = doc.filter((x) => x === w).length
        return (
          n +
          (Math.log(1 + (N - freqs[i] + 0.5) / (freqs[i] + 0.5)) * f * 2.2) /
            (f + 1.2 * (0.25 + (0.75 * doc.length) / avg))
        )
      }, 0)
      if (vector && r.vector?.length === vector.length) {
        const dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0)
        score +=
          Math.max(
            0,
            dot(vector, r.vector) / Math.sqrt(dot(vector, vector) * dot(r.vector, r.vector)) - 0.45,
          ) * 3
      }
      return { ...r, score: score * (r.trust === 'official' ? 1.3 : r.trust === 'internal' ? 1.1 : 1) }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
}
const today = () => new Date().toISOString().slice(0, 10)
const stale = (f) => !!((f.until && f.until < today()) || (f.from && f.from > today()))
function search(db, query, machine, vector, k = 4) {
  const hits = rank(
    db.files
      .filter((f) => !f.archived && (!f.scope.length || f.scope.includes(machine)))
      .flatMap((f) =>
        f.chunks.map((c) => ({
          ...c,
          file: f.name,
          trust: f.trust,
          expired: stale(f),
          revision: f.revision,
          from: f.from,
          until: f.until,
          lang: f.lang,
        })),
      ),
    query,
    vector,
  )
  const current = hits.filter((h) => !h.expired)
  return (current.length ? current : hits).slice(0, k).map(({ vector, ...x }) => x)
}
async function embed(s, texts) {
  for (const role of ['embeddings', 'embeddingsFallback']) {
    const m = list(s.p).find((x) => x.key === s.p.roles[role] && x.hosting === 'local')
    if (!m) continue
    try {
      const p = s.p.providers.find((x) => x.id === m.pid)
      const r = await request(s, p, '/embeddings', { model: m.id, input: texts }, s.controller?.signal)
      return r.data.sort((a, b) => a.index - b.index).map((x) => x.embedding)
    } catch {}
  }
  return []
}
function verified(db, q, id, vector) {
  const a = norm(q)
    .replace(new RegExp('(^| )' + norm(id) + '( |$)', 'g'), ' ')
    .trim()
  const rows = db.qa
    .filter((x) => !x.machine || x.machine === id)
    .flatMap((x) =>
      Object.values(x.questions)
        .filter(Boolean)
        .map((text) => ({ ...x, text })),
    )
  return rank(rows, q, vector)
    .map((x) => ({
      ...x,
      exact: norm(x.text) === a || norm(x.text) === norm(q),
      expired: stale(x),
      vector: undefined,
    }))
    .sort((a, b) => Number(b.exact) - Number(a.exact) || Number(a.expired) - Number(b.expired))
    .slice(0, 3)
}
module.exports = { norm, words, near, resolve, rank, search, verified, embed, today, stale }
