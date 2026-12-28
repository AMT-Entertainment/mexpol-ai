const { check } = require('./store.cjs'),
  { rpm, calculate } = require('./math.cjs'),
  { resolve, rank, verified, search } = require('./search.cjs')
const { catalog, ops } = require('./seed.cjs')
const str = { type: 'string', minLength: 1, maxLength: 2048 },
  number = { type: 'number' },
  machine = str,
  material = str,
  query = str,
  field = { enum: Object.keys(catalog) },
  operation = { enum: Object.keys(ops) },
  reason = str,
  question = str
const { formulas, solve } = require('./formulas.cjs')
const definitions = {
  list_formulas: ['Read the validated formulas and required input units.', {}, {}],
  calculate_formula: [
    'Compute a formula with explicit input values in its required units. Does not check machine limits.',
    { id: { enum: Object.keys(formulas) }, values: { type: 'object', additionalProperties: number } },
    { id: 'feedFormula', values: { f: 0.2, n: 1500 } },
  ],
  list_machines: ['List machine names and aliases.', {}, {}],
  get_machine_field: [
    'Read a recorded value and status.',
    { machine, field },
    { machine: 'machine-id', field: 'travel_x' },
  ],
  search_machine: [
    'Find machine fields, rows and notes.',
    { machine, query },
    { machine: 'machine-id', query: 'spindle' },
  ],
  lookup_cutting_data: [
    'Get a material and operation row.',
    { machine, material, operation },
    { machine: 'machine-id', material: 'inox', operation: 'drilling' },
  ],
  compute_rpm: [
    'Compute and check rpm using saved limits.',
    { machine, material, operation, diameter_mm: { type: 'number', exclusiveMinimum: 0 } },
    { machine: 'machine-id', material: 'inox', operation: 'drilling', diameter_mm: 12 },
  ],
  calculate: [
    'Arithmetic or unit conversion.',
    { expression: str, variables: { type: 'object', additionalProperties: number } },
    { expression: '1 inch to mm' },
    ['variables'],
  ],
  run_code: [
    'Run isolated JavaScript with return.',
    { language: { enum: ['javascript'] }, code: str },
    { language: 'javascript', code: 'return 2+3' },
  ],
  request_data_addition: [
    'Ask for missing machine data.',
    { machine, field, reason },
    { machine: 'machine-id', field: 'travel_z', reason: 'missing' },
  ],
  ask_user: [
    'Clarify a missing parameter.',
    { question, options: { type: 'array', items: str, maxItems: 12 } },
    { question: 'Machine?', options: ['Machine A', 'Machine B'] },
    ['options'],
  ],
  find_verified_answer: [
    'Search approved questions.',
    { question, machine },
    { question: 'Which fixture?' },
    ['machine'],
  ],
  get_answer_sheet: ['Read curated machine guidance.', { machine }, { machine: 'machine-id' }],
  search_knowledge: [
    'Search scoped documents.',
    { query, machine, material, top_k: { type: 'integer', minimum: 1, maximum: 5 } },
    { query: 'filter' },
    ['machine', 'material', 'top_k'],
  ],
  read_knowledge_chunk: ['Read a cited passage.', { id: str }, { id: 'page-id' }],
  request_document: [
    'Request supporting evidence.',
    { machine, topic: str, reason },
    { machine: 'machine-id', topic: 'coolant', reason: 'missing' },
  ],
}
const schemas = Object.entries(definitions).map(
  ([name, [description, properties, example, optional = []]]) => ({
    type: 'function',
    function: {
      name,
      description: description + ' e.g. ' + JSON.stringify(example),
      parameters: {
        type: 'object',
        properties,
        required: Object.keys(properties).filter((x) => !optional.includes(x)),
        additionalProperties: false,
      },
    },
  }),
)
const ajv = new (require('ajv'))({ coerceTypes: true })
const validators = new Map(schemas.map((x) => [x.function.name, ajv.compile(x.function.parameters)]))
function validate(db, name, args) {
  const checkArgs = validators.get(name)
  check(checkArgs && args && typeof args === 'object', 'toolError')
  if (args.machine) {
    const ids = resolve(args.machine, db.machines)
    if (ids.length === 1) args.machine = ids[0]
  }
  if (args.operation) args.operation = String(args.operation).toLowerCase()
  check(checkArgs(args), 'toolError')
  if (args.machine)
    check(
      db.machines.some((m) => m.id === args.machine),
      'machine',
    )
  return args
}
async function execute(db, name, args, vector) {
  const a = validate(db, name, args),
    m = a.machine && db.machines.find((x) => x.id === a.machine)
  switch (name) {
    case 'list_formulas':
      return formulas
    case 'calculate_formula':
      return solve(a.id, a.values)
    case 'list_machines':
      return db.machines.map(({ id, name, aliases }) => ({ id, name, aliases }))
    case 'get_machine_field':
      return { ...m.fields[a.field], field: a.field }
    case 'search_machine':
      return rank(
        [
          ...Object.entries(m.fields).map(([k, f]) => ({ text: k, ...f })),
          ...m.rows.map((r) => ({ text: r.material + ' ' + r.operation, ...r })),
          ...m.notes.map((text) => ({ text })),
        ],
        a.query,
      ).slice(0, 5)
    case 'compute_rpm':
    case 'lookup_cutting_data': {
      const ids = resolve(
        a.material,
        db.materials.map((x) => ({ ...x, aliases: [x.id, ...x.aliases] })),
      )
      if (ids.length !== 1) return { error: 'material', options: db.materials.map((x) => x.name) }
      const rows = m.rows.filter((r) => r.material === ids[0] && r.operation === a.operation)
      if (rows.length !== 1) return { error: rows.length ? 'conflict' : 'missingRow', rows }
      return name === 'compute_rpm' ? rpm(m, rows[0], a.diameter_mm) : rows[0]
    }
    case 'calculate': {
      const result = calculate(a.expression, a.variables)
      return require('./math.cjs').crossCheck(result)
        ? result
        : { error: 'mismatchCalc', results: [result.value, result.checked] }
    }
    case 'run_code':
      return require('./sandbox.cjs')(a.code)
    case 'find_verified_answer':
      return verified(db, a.question, a.machine, vector)
    case 'get_answer_sheet':
      return db.sheets[m.id]?.text || ''
    case 'search_knowledge':
      return search(db, a.query, a.machine, vector, a.top_k)
    case 'read_knowledge_chunk':
      return (
        db.files
          .filter((f) => !f.archived)
          .flatMap((f) => f.chunks.map((c) => ({ id: c.id, text: c.text, page: c.page, file: f.name })))
          .find((c) => c.id === a.id) || { error: 'notFound' }
      )
    case 'request_data_addition':
      return m.fields[a.field].status === 'ignored' ? { status: 'ignored' } : a
    default:
      return a
  }
}
module.exports = { execute, schemas, validate }
