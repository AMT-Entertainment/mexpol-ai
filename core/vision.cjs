const { check } = require('./store.cjs'),
  { llm, parse, prompt } = require('./llm.cjs'),
  { list } = require('./models.cjs'),
  { safeEvidence } = require('./agent.cjs')
function validate(raw) {
  check(raw && typeof raw.text === 'string', 'format')
  const text = raw.text.split('\n').filter(safeEvidence).join('\n').slice(0, 3200)
  const findings = []
  for (const item of Array.isArray(raw.findings) ? raw.findings.slice(0, 20) : []) {
    if (typeof item?.label !== 'string' || !item.label.trim() || !safeEvidence(item.label)) continue
    const box = item.box
    const valid =
      Array.isArray(box) &&
      box.length === 4 &&
      box.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) &&
      box[2] > 0 &&
      box[3] > 0 &&
      box[0] + box[2] <= 1 &&
      box[1] + box[3] <= 1
    findings.push({ label: item.label.slice(0, 140), ...(valid ? { box } : {}) })
  }
  return { text, findings }
}
async function inspect(s, d, followup = false) {
  const selected = list(s.p).find((x) => x.key === (s.p.restricted ? s.p.roles.agent : d.model))
  const key = selected?.vision ? selected.key : s.p.roles.vision
  check(key && list(s.p).some((x) => x.key === key && x.vision), 'needVision')
  check(
    typeof d.image === 'string' &&
      d.image.length < 10e6 &&
      /^data:image\/(png|jpeg|webp);base64,/.test(d.image),
  )
  check(Array.isArray(d.allowed) && typeof d.question === 'string' && d.question.length <= 3000)
  if (!followup) {
    s.controller?.abort()
    s.controller = new AbortController()
  }
  const t = require('../locales/' + s.p.lang + '.json')
  const question = d.question.trim() || t.describePhoto
  const result = await llm(
    s,
    'vision',
    [
      { role: 'system', content: prompt('vision.system') },
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: d.image } },
          {
            type: 'text',
            text:
              (followup
                ? 'Previous visual exchanges for resolving references only. Recheck the photo directly. ' +
                  JSON.stringify(d.context || []).slice(0, 1500) +
                  '\nCurrent question: '
                : '') +
              question +
              '\nAnswer language: ' +
              s.p.lang,
          },
        ],
      },
    ],
    { key, stream: false, allowed: d.allowed, max: 1700 },
  )
  const output = validate(parse(result.message.content))
  check(output.text.trim(), 'format')
  const answer = {
    language: s.p.lang,
    headline: output.text,
    answer_short: '',
    speak: t.photoCheck + '. ' + (output.text || t.noGuess),
    details: output.findings.map((f) => ({ text: f.label })),
    warnings: [],
    confidence: 'low',
    basis: 'photo',
    sources: [{ file: result.metrics.model }],
    trace: [],
    metrics: [result.metrics],
  }
  if (followup) return answer
  const turn = { id: crypto.randomUUID(), question, answer, at: Date.now() }
  s.last = turn
  s.record?.(turn, d)
  if (s.p.history) s.db.reviews.push({ ...turn, reason: 'unverified' })
  s.save()
  return { turn, findings: output.findings }
}
module.exports = { handlers: { inspect }, public: ['inspect'], validate, inspect }
