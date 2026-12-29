const { norm } = require('./search.cjs')
// Reference factors: NIST SP 811, Appendix B.9. Only accept corroborating web values.
// https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b9
const factors = [
  [/\bcal\b/, /\bmilimetrow\b/, /\d\s*cal(?:a|i|e|ami)?\b/, 'mm', 25.4],
  [/\bstopa\b/, /\bmilimetrow\b/, /\d\s*stop\w*\b/, 'mm', 304.8],
  [/\bstopa\b/, /\bmetrow\b/, /\d\s*stop\w*\b/, 'm', 0.3048],
  [/\bfunt\b/, /\bkilogramow\b/, /\d\s*funt\w*\b/, 'kg', 0.45359237],
  [/\btona\b/, /\bkilogramow\b/, /\d\s*ton\w*\b/, 'kg', 1000],
  [/\bhp\b/, /\bwatow\b/, /\d\s*hp\b/, 'W', 745.69987158227],
]
function conversion(query, task, inputs, web) {
  const q = norm(query),
    n = norm(task)
  const match = factors.find(([source, target]) => source.test(q) && target.test(q))
  if (!match) return null
  const [, , quantity, unit, reference] = match
  const pitch = /skok gwintu/.test(n) && /\d\s*tpi\b/.test(n) && /\bcal\b/.test(q)
  if (!pitch && !quantity.test(n)) return null
  if (!n.endsWith(' w ' + unit.toLowerCase())) return null
  const delta = /roznic/.test(n)
  if (inputs.length !== (delta ? 2 : 1) || (pitch && delta) || inputs[0].value <= 0 || /[-−]\s*\d/.test(task))
    return null
  const target = unit.toLowerCase()
  if (delta && (inputs[1].unit !== target || inputs[0].unit === target)) return null
  const factor = web.findIndex(
    (v) => v.unit === target && Math.abs(v.value - reference) <= reference * 0.0001,
  )
  if (factor < 0) return { missing: true }
  const ref = 'v' + (inputs.length + factor + 1)
  const expr = pitch ? ref + ' / v1' : 'v1 * ' + ref
  const expression = delta
    ? inputs[0].value * web[factor].value >= inputs[1].value
      ? expr + ' - v2'
      : 'v2 - ' + expr
    : expr
  return { action: 'calculate', expression, unit }
}
module.exports = { conversion }
