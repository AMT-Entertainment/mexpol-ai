const { check, write } = require('./store.cjs'),
  { today, verified, embed } = require('./search.cjs')
const { tokens, ingest } = require('./documents.cjs'),
  { ocr } = require('./extract.cjs'),
  { answer } = require('./agent.cjs')
const { backup } = require('./transfer.cjs'),
  fs = require('node:fs'),
  crypto = require('node:crypto')
const uuid = crypto.randomUUID
function scope(s, id) {
  check(!id || s.db.machines.some((m) => m.id === id), 'machine')
}
function metadata(s, d) {
  check(Array.isArray(d.scope))
  d.scope.forEach((id) => scope(s, id))
  check(['official', 'internal', 'unverified'].includes(d.trust) && ['en', 'pl', 'de'].includes(d.lang))
  check(!d.until || !d.from || d.until >= d.from)
  return {
    scope: d.scope,
    trust: d.trust,
    lang: d.lang,
    from: d.from || '',
    until: d.until || '',
    revision: String(d.revision || ''),
    tags: String(d.tags || ''),
  }
}
async function regress(s, db) {
  const failures = []
  for (const row of db.regressions) {
    const a = await answer(
      { db, p: { ...s.p, lang: row.lang, technical: false, providers: [], roles: {} }, emit() {} },
      { question: row.question, machine: row.machine },
    )
    if (a.headline !== row.expected || a.basis !== row.basis) failures.push(row.id)
  }
  return failures
}
function persist(s) {
  const dir = s.file('eval')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(
    s.file('eval/regressions.jsonl'),
    s.db.regressions.map((x) => JSON.stringify(x)).join('\n') + '\n',
    { mode: 0o600 },
  )
}
async function approve(s, d, db) {
  const review = db.reviews.find((x) => x.id === d.review)
  if (review) {
    const lang = review.answer.language
    const a = await answer(
      { db, p: { ...s.p, lang, technical: false, providers: [], roles: {} }, emit() {} },
      { question: review.question, machine: review.answer.machine },
    )
    check(a.basis !== 'none' && a.confidence !== 'low', 'unverified')
    db.regressions.push({
      id: uuid(),
      question: review.question,
      machine: review.answer.machine,
      lang,
      expected: a.headline,
      basis: a.basis,
    })
    db.reviews = db.reviews.filter((x) => x.id !== review.id)
  }
  check(!(await regress(s, db)).length, 'regression')
  s.guard()
  s.db = db
  s.save()
  persist(s)
}
async function file(s, d, reindex = false) {
  const old = s.db.files.find((f) => f.id === d.id)
  let f
  if (reindex) {
    check(old && /^[a-f0-9]{64}$/.test(old.hash), 'format')
    d = { ...d, ...old, data: fs.readFileSync(s.file('files/' + old.hash)) }
  }
  const meta = metadata(s, d)
  f = await ingest(s, d, (image, page) => ocr(s, image, page, d.allowed))
  s.guard()
  Object.assign(f, meta)
  if (old && reindex) Object.assign(old, { ...f, id: old.id })
  else {
    if (old) {
      old.archived = true
      f.previous = old.id
    }
    s.db.files.push(f)
  }
  s.save()
  return f.id
}
const handlers = {
  meter(s, d) {
    check(typeof d.text === 'string' && d.text.length <= 30000)
    return tokens(d.text).length
  },
  async sheet(s, d) {
    scope(s, d.machine)
    check(typeof d.text === 'string' && tokens(d.text).length <= 800, 'contextFull')
    const key = d.machine || 'global',
      db = structuredClone(s.db),
      prev = db.sheets[key]
    db.sheets[key] = {
      text: d.text,
      history: prev
        ? [{ text: prev.text, date: new Date().toISOString() }, ...prev.history].slice(0, 20)
        : [],
    }
    await approve(s, d, db)
  },
  async qa(s, d) {
    scope(s, d.machine)
    const row = {
      id: d.id || uuid(),
      machine: d.machine,
      questions: d.questions,
      answer: d.answer,
      approver: d.approver,
      material: d.material || '',
      date: today(),
      until: d.until || '',
      tags: d.tags || '',
      values: d.values || {},
    }
    check(row.answer.trim() && row.approver.trim() && Object.values(row.questions).some((x) => x.trim()))
    const db = structuredClone(s.db)
    const i = db.qa.findIndex((q) => q.id === row.id)
    if (i >= 0) db.qa[i] = row
    else db.qa.push(row)
    for (const q of Object.values(row.questions).filter(Boolean)) {
      const hit = verified(db, q, row.machine).find((x) => x.exact && x.id !== row.id && !x.expired)
      check(!hit, 'exists')
    }
    const text = Object.values(row.questions).join(' ')
    if (s.p.roles.embeddings) row.vector = (await embed(s, [text]))[0]
    await approve(s, d, db)
  },
  async testQa(s, d) {
    const a = await answer(
      { db: s.db, p: { ...s.p, providers: [], roles: {}, technical: false }, emit() {} },
      { question: d.question, machine: d.machine },
    )
    return { headline: a.headline, basis: a.basis }
  },
  async removeQa(s, d) {
    const db = structuredClone(s.db)
    db.qa = db.qa.filter((x) => x.id !== d.id)
    await approve(s, d, db)
  },
  addFile(s, d) {
    return file(s, d)
  },
  reindex(s, d) {
    return file(s, d, true)
  },
  fileMeta(s, d) {
    const f = s.db.files.find((f) => f.id === d.id)
    check(f)
    Object.assign(f, metadata(s, d))
    s.save()
  },
  fileText(s, d) {
    return s.db.files.find((f) => f.id === d.id)?.chunks.map((c) => ({ page: c.page, text: c.text }))
  },
  deleteFile(s, d) {
    backup(s)
    const removed = s.db.files.find((f) => f.id === d.id)
    if (removed?.hash) (s.db.removedSources ??= []).push(removed.hash)
    s.db.files = s.db.files.filter((f) => f.id !== d.id)
    s.save()
  },
  reject(s, d) {
    s.db.reviews = s.db.reviews.filter((x) => x.id !== d.id)
    s.save()
  },
  clearCoverage(s) {
    s.db.coverage = []
    s.save()
  },
  async regress(s) {
    return { failures: await regress(s, s.db), count: s.db.regressions.length }
  },
}
module.exports = { handlers, regress, approve, persist }
