const { calculate, crossCheck } = require('./math.cjs'),
  { check } = require('./store.cjs')
const formulas = require('./formulaCatalog.cjs')
function solve(id, args) {
  check(Object.hasOwn(formulas, id), 'mathError')
  const spec = formulas[id]
  for (const k of Object.keys(spec.inputs))
    check(Number.isFinite(args[k]) && args[k] > 0 && (k !== 'z' || Number.isSafeInteger(args.z)), 'mathError')
  const r = calculate(spec.expression, args)
  check(crossCheck(r), 'mismatchCalc')
  const display = spec.expression
    .replace(/\b\w+\b/g, (k) => (Object.hasOwn(spec.inputs, k) ? args[k] + ' ' + spec.inputs[k] : k))
    .replaceAll('*', '×')
    .replace('pi', 'π')
  return { ...r, formula: spec.symbol + ' = ' + display, unit: spec.unit, identity: id }
}
module.exports = { formulas, solve }
