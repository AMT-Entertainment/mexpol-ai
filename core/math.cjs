const { check } = require('./store.cjs')
const units = {
  mm: ['length', 1],
  cm: ['length', 10],
  m: ['length', 1000],
  in: ['length', 25.4],
  inch: ['length', 25.4],
  ft: ['length', 304.8],
  'ft/min': ['speed', 0.3048],
  'm/min': ['speed', 1],
  'mm/min': ['speed', 0.001],
  rpm: ['rotation', 1],
  'u/min': ['rotation', 1],
  'obr/min': ['rotation', 1],
  bar: ['pressure', 1],
  kpa: ['pressure', 0.01],
  pa: ['pressure', 0.00001],
  kw: ['power', 1],
  w: ['power', 0.001],
}
function convert(value, from, to) {
  const a = units[from.toLowerCase()],
    b = units[to.toLowerCase()]
  check(a && b && a[0] === b[0] && Number.isFinite(value), 'unit')
  return {
    value: +((value * a[1]) / b[1]).toPrecision(13),
    unit: to,
    formula: value + ' ' + from + ' × ' + a[1] + ' / ' + b[1],
  }
}
function calculate(expression, variables = {}) {
  check(typeof expression === 'string' && expression.length <= 512, 'mathError')
  const text = expression
    .trim()
    .replaceAll(',', '.')
    .replaceAll('×', '*')
    .replaceAll('÷', '/')
    .replaceAll('π', 'pi')
  const conversion = text.match(
    /^(-?[\d.]+)\s*([a-z]+(?:\/min)?)\s*(?:in|to|auf|na|→|=)\s*([a-z]+(?:\/min)?)$/i,
  )
  if (conversion) return convert(+conversion[1], conversion[2], conversion[3])
  const tokens = text.match(/(?:\d+\.?\d*|\.\d+)|[a-zA-Z_]\w*|[^\s]/g) || [],
    steps = []
  let i = 0
  function parse(min = 0) {
    const t = tokens[i++]
    let n
    if (t === '(') {
      n = parse()
      check(tokens[i++] === ')', 'mathError')
    } else if (t === '-' || t === '+') n = (t === '-' ? -1 : 1) * parse(3)
    else if (t === 'pi') n = Math.PI
    else if (t === 'sqrt') {
      check(tokens[i] === '(', 'mathError')
      n = Math.sqrt(parse(4))
    } else if (Object.hasOwn(variables, t)) n = variables[t]
    else n = Number(t)
    check(Number.isFinite(n), 'mathError')
    for (;;) {
      const op = tokens[i],
        rank = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 }[op]
      if (typeof rank !== 'number' || rank < min) break
      i++
      const b = parse(rank + (op === '^' ? 0 : 1)),
        a = n
      n = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '/' ? a / b : a ** b
      check(Number.isFinite(n), 'mathError')
      steps.push(a + ' ' + op + ' ' + b + ' = ' + n)
    }
    return n
  }
  const value = parse()
  check(i === tokens.length, 'mathError')
  return { value, unit: '', steps, formula: expression, variables }
}
function rpm(machine, row, d) {
  check(Number.isFinite(d) && d > 0, 'diameter')
  const { spindle_rpm_min: min, spindle_rpm_max: max, max_tool_diameter: tool } = machine.fields
  for (const [field, f] of [
    ['spindle_rpm_min', min],
    ['spindle_rpm_max', max],
  ])
    if (f?.status !== 'known') return { missing: field, status: f?.status }
  check(min.unit === 'rpm' && max.unit === 'rpm' && min.value >= 0 && max.value >= min.value, 'unit')
  const speed = convert(row.vc, row.unit, 'm/min').value
  check(speed > 0, 'unit')
  const result = Math.round((1000 * speed) / (Math.PI * d)),
    other = Math.round(calculate('vc / (pi * (d / 1000))', { vc: speed, d }).value)
  if (result !== other || !Number.isSafeInteger(result))
    return { error: 'mismatchCalc', results: [result, other] }
  const value = Math.min(Math.max(min.value, result), max.value)
  return {
    value,
    unit: 'rpm',
    formula: 'n = (' + speed + ' m/min × 1000 mm/m) / (π × ' + d + ' mm)',
    raw: result,
    checked: other,
    limits: [min.value, max.value],
    material: row.material,
    operation: row.operation,
    warnings: [
      ...(value !== result ? ['clamped'] : []),
      ...(tool?.status === 'known' && d > convert(tool.value, tool.unit, 'mm').value ? ['oversize'] : []),
    ],
    sources: [row.source, min.source, max.source].filter(Boolean),
  }
}
module.exports = { calculate, convert, rpm, units }

// A second evaluator uses a decimal stack and the shunting-yard algorithm.
// Conversions are checked by reversing the scale transformation.
function crossCheck(result) {
  if (result.unit) {
    const match = result.formula.match(/^(-?[.\de+-]+) (\S+)/)
    const back = convert(result.value, result.unit, match[2]).value
    return Math.abs(back - Number(match[1])) <= 1e-10 * Math.max(Math.abs(back), 1e-12)
  }
  const Decimal = require('decimal.js').clone({ precision: 36 })
  const ops = [],
    stack = [],
    rank = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4, negate: 3, sqrt: 5 }
  const apply = () => {
    const op = ops.pop(),
      b = stack.pop()
    if (op === 'negate') return stack.push(b.neg())
    if (op === 'sqrt') return stack.push(b.sqrt())
    const a = stack.pop()
    stack.push(
      op === '+'
        ? a.add(b)
        : op === '-'
          ? a.sub(b)
          : op === '*'
            ? a.mul(b)
            : op === '/'
              ? a.div(b)
              : a.pow(b),
    )
  }
  let start = true
  for (const x of result.formula
    .replaceAll(',', '.')
    .replaceAll('×', '*')
    .replaceAll('÷', '/')
    .replaceAll('π', 'pi')
    .match(/(?:\d+\.?\d*|\.\d+)|[a-zA-Z_]\w*|[^\s]/g)) {
    if (x === '(' || x === 'sqrt') ops.push(x)
    else if (x === ')') {
      while (ops.length && ops.at(-1) !== '(') apply()
      ops.pop()
      if (ops.at(-1) === 'sqrt') apply()
      start = false
      continue
    } else if (start && x === '-') ops.push('negate')
    else if (start && x === '+') continue
    else if (Object.hasOwn(rank, x)) {
      while (ops.length && (rank[ops.at(-1)] > rank[x] || (rank[ops.at(-1)] === rank[x] && x !== '^')))
        apply()
      ops.push(x)
    } else {
      stack.push(x === 'pi' ? Decimal.acos(-1) : new Decimal(result.variables[x] ?? x))
      start = false
      continue
    }
    start = true
  }
  while (ops.length) apply()
  result.checked = Number(stack[0])
  return (
    stack.length === 1 &&
    Math.abs(result.checked - result.value) < 1e-10 * Math.max(Math.abs(result.value), 1e-12)
  )
}
module.exports.crossCheck = crossCheck
