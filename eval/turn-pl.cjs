const { profile } = require('../core/application.cjs'),
  { model, presets } = require('../core/models.cjs'),
  { converse } = require('../core/conversation.cjs'),
  fs = require('fs')
const cases = [
  ['Oblicz moc całkowitą TUB 600.', [11.64, 15.64]],
  [
    'TUB 600 z silnikiem głównym 11 kW. Oblicz sumę mocy silników z pompą chłodziwa i szybkim przesuwem.',
    [11.64],
  ],
  ['Ile wynosi łączna moc silników TUB 600 w wariancie 15 kW?', [15.64]],
  ['Jaka jest masa całkowita TUB 600?', [2850, 4100]],
  ['Ile waży TUB 600 przy rozstawie kłów 2000 mm?', [3110, 3100]],
  ['Podaj masę TUB 600 z rozstawem kłów 3 m.', [3550]],
  ['O ile cięższa jest TUB 600 o rozstawie kłów 5000 mm od wersji 1500 mm?', [1100]],
  ['Podaj masę TUB 600 dla rozstawu kłów 2500 mm.', []],
  ...[
    ['C45', 'CNMG', 72, 115, 150, 0.25],
    ['C45', 'HSS', 38, 92, 25, 0.2],
    ['C45', 'DCMT', 95, 125, 220, 0.08],
    ['C45', 'HSS', 56, 140, 35, 0.05],
    ['42CrMo4', 'CNMG', 82, 154, 110, 0.24],
    ['42CrMo4', 'DCMT', 66, 88, 160, 0.09],
    ['S235JR', 'CNMG', 90, 175, 140, 0.28],
    ['S235JR', 'DCMT', 64, 95, 200, 0.1],
    ['1.4301', 'DCMT', 45, 105, 110, 0.08],
    ['Al6061', 'DCMT', 125, 180, 300, 0.12],
  ].map(([m, t, d, L, v, f], i) => {
    const op = [0, 1, 4, 6].includes(i) ? 'zgrubne' : 'wykańczające'
    const n = (1000 * v) / (Math.PI * d)
    return [
      'TUB 660 — toczenie ' +
        op +
        ' materiału ' +
        m +
        ', narzędzie ' +
        t +
        ', średnica ' +
        d +
        ' mm. Oblicz obroty, posuw i czas jednego przejścia o długości ' +
        L +
        ' mm.',
      [n, n * f, L / (n * f)],
    ]
  }),
]
function grade(i, expected, units, result) {
  if (!expected.length) return /brak|nie ma|nie podano/i.test(result) && !/[0-9] kg/.test(result)
  const found = [...result.matchAll(/(-?\d+(?:[.,]\d+)?)\s*(mm\/min|obr\/min|min|kg|kW)(?![a-z])/gi)]
  return (
    expected.every((v, k) =>
      found.some(
        (m) =>
          m[2] === units[k] && Math.abs(Number(m[1].replace(',', '.')) - v) < (k === 2 ? 0.000501 : 0.00501),
      ),
    ) &&
    (i !== 0 || /pobor|pobór|poboru/.test(result))
  )
}
async function main() {
  const [file, ...only] = process.argv.slice(2)
  if (!file) throw Error('Podaj plik wyników.')
  if (file === '--replay') {
    const rows = fs
      .readFileSync(only[0], 'utf8')
      .trim()
      .split('\n')
      .map((s) => JSON.parse(s))
    if (rows.length !== cases.length) throw Error('Niepełny zestaw')
    rows.forEach((a, i) => {
      if (a.question !== cases[i][0]) throw Error('Inna treść pytania')
      a.expected = cases[i][1]
      a.ok = grade(i, a.expected, a.units, a.result)
      console.log(JSON.stringify(a))
    })
    return
  }
  const id = 'openai/gpt-oss-120b'
  for (const [i, [question, expected]] of cases.entries()) {
    if (only.length && !only.includes(String(i + 1))) continue
    const p = profile()
    p.lang = 'pl'
    p.local = false
    p.retries = 1
    if (process.env.GROQ_API_KEY) {
      p.providers = [
        {
          id: 'groq',
          name: 'Groq',
          preset: 'Groq',
          url: presets.Groq,
          secret: 'eval',
          enabled: true,
          timeout: 60,
          consent: true,
          hosting: 'other',
          effortField: 'reasoning_effort',
          models: [model(id)],
        },
      ]
      p.roles.agent = 'groq:' + id
      p.efforts[p.roles.agent] = 'low'
    }
    const s = {
      db: { machines: [], materials: [], files: [], sheets: {}, verified: [] },
      p,
      requests: new Set(),
      emit() {},
      vault: { load: () => ({ eval: { url: presets.Groq, key: process.env.GROQ_API_KEY } }) },
    }
    const a = await converse(s, { question }).catch((e) => ({ headline: 'ERROR ' + e.message }))
    const live = a.metrics?.filter((x) => x.model === id && x.tokens > 0).length || 0
    const result = a.headline
    const units = i < 3 ? ['kW', 'kW'] : i < 8 ? ['kg', 'kg'] : ['obr/min', 'mm/min', 'min']
    const ok = grade(i, expected, units, result)
    fs.appendFileSync(
      file,
      JSON.stringify({
        n: i + 1,
        question,
        expected,
        units,
        result,
        sources: a.sources,
        details: a.details,
        live,
        ok,
        tools: a.trace?.map((t) => t.name),
      }) + '\n',
    )
    console.log(i + 1, ok, live, result.slice(0, 58))
  }
}
main()
