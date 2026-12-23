const { check } = require('./store.cjs')
const reasons = ['wrongMachine', 'wrongValue', 'complex', 'misheard', 'otherReason', 'correct']
function rate(s, d) {
  const turn = s.last?.id === d.id ? s.last : s.db.chats.flatMap((c) => c.turns).find((t) => t.id === d.id)
  check(s.p.feedback !== false && turn && reasons.includes(d.reason))
  if (d.reason === 'correct') {
    turn.correct = true
    s.save()
    return
  }
  const review = {
    id: turn.id,
    question: turn.question,
    answer: turn.answer,
    reason: d.reason,
    correction: String(d.correction || '').slice(0, 2000),
  }
  const i = s.db.reviews.findIndex((x) => x.id === turn.id)
  if (i < 0) s.db.reviews.push(review)
  else s.db.reviews[i] = review
  s.save()
}
module.exports = { handlers: { rate }, public: ['rate'] }
