const { profile } = require('../core/application.cjs'),
  { model, presets } = require('../core/models.cjs'),
  { converse } = require('../core/conversation.cjs'),
  fs = require('fs')
const cases = [
  ['Check the TUS 325 spindle bore then calculate the clearance in mm for a 28 mm bar.', 4, 'mm'],
  ['TUB 400: calculate the difference between the spindle bore and a 45 mm bar.', 7, 'mm'],
  ['Oblicz różnicę między przelotem wrzeciona TUB 600 a wałkiem 72 mm.', 8, 'mm'],
  ['TUS 325: calculate cutting speed at maximum spindle speed for diameter 40 mm.', 276.46015, 'm/min'],
  ['TUB 400: calculate cutting speed at minimum spindle speed for diameter 80 mm.', 4.52389, 'm/min'],
  ['TUB 600: calculate the percentage of bed swing occupied by a 450 mm diameter blank.', 75, '%'],
  ['TUS 325: calculate how much of the bed width remains after subtracting 65 mm.', 135, 'mm'],
  ['TUB 400: calculate remaining cross slide travel after moving 95 mm.', 140, 'mm'],
  ['TUB 600: calculate the difference between top slide travel and 48 mm.', 82, 'mm'],
  ['TUS 325: calculate the difference between centre height and a radius of 76 mm.', 89, 'mm'],
  ...[
    ['C45', 'roughing', 'CNMG', 60, 150, 0.25],
    ['C45', 'finishing', 'DCMT', 85, 220, 0.08],
    ['C45', 'roughing', 'HSS', 30, 25, 0.2],
    ['C45', 'finishing', 'HSS', 42, 35, 0.05],
    ['42CrMo4', 'roughing', 'CNMG', 65, 110, 0.24],
    ['42CrMo4', 'finishing', 'DCMT', 90, 160, 0.09],
    ['S235JR', 'roughing', 'CNMG', 75, 140, 0.28],
    ['S235JR', 'finishing', 'DCMT', 80, 200, 0.1],
    ['1.4301', 'finishing', 'DCMT', 52, 110, 0.08],
    ['Al6061', 'finishing', 'DCMT', 100, 300, 0.12],
  ].map(([m, o, t, d, v, f], i) => [
    i % 2
      ? 'TUB 660: dla ' +
        m +
        ' ' +
        (o === 'roughing' ? 'zgrubnie' : 'wykańczająco') +
        ' ' +
        t +
        ' fi ' +
        d +
        ' mm oblicz obroty, posuw i czas jednego przejścia L = ' +
        (60 + i * 10) +
        ' mm.'
      : 'TUB 660: calculate rpm, feed and one pass time for ' +
        m +
        ' ' +
        o +
        ' ' +
        t +
        ' Ø' +
        d +
        ' mm, length ' +
        (60 + i * 10) +
        ' mm.',
    ((60 + i * 10) * Math.PI * d) / (1000 * v * f),
    'min',
    (1000 * v) / (Math.PI * d),
    (1000 * v * f) / (Math.PI * d),
  ]),
  [
    'Search the web for millimeters per inch then calculate the pitch of a 16 TPI thread in mm.',
    1.5875,
    'mm',
  ],
  [
    'Search the web for millimeters per inch then calculate the diameter of a 3.25 inch shaft in mm.',
    82.55,
    'mm',
  ],
  [
    'Check online for the number of mm in one foot then calculate the length of a 4 foot bar in mm.',
    1219.2,
    'mm',
  ],
  [
    'Search the web for the exact millimeters in one inch then calculate the travel in mm for 2.75 inches.',
    69.85,
    'mm',
  ],
  [
    'Search the web for the number of watts in one mechanical horsepower then calculate motor power for 6 mechanical horsepower in W.',
    4474.2,
    'W',
  ],
  ['Search the web for millimeters per inch then calculate a 32 TPI thread pitch in mm.', 0.79375, 'mm'],
  ['Search the web for kg per pound then calculate the mass of a 240 pound chuck in kg.', 108.86217, 'kg'],
  [
    'Search the web for millimeters in one inch then calculate the difference in mm between 2 inches and 48 mm.',
    2.8,
    'mm',
  ],
  ['Search the web for meters per foot then calculate the length of 12 feet of stock in m.', 3.6576, 'm'],
  [
    'Search the web for kilograms in one metric tonne then calculate the mass of a 2.4 tonne lathe in kg.',
    2400,
    'kg',
  ],
]
async function main() {
  const pl = process.argv[2] === '--pl'
  if (pl) require('./polish.cjs').forEach((q, i) => (cases[i][0] = q))
  const [file, ...only] = process.argv.slice(pl ? 3 : 2)
  if (!process.env.GROQ_API_KEY || !file) throw Error('GROQ_API_KEY and output path required')
  const id = process.env.MEXPOL_EVAL_MODEL === '20b' ? 'openai/gpt-oss-20b' : 'openai/gpt-oss-120b'
  for (const [i, [question, expected, unit, rpm, feed]] of cases.entries()) {
    if (only.length && !only.includes(String(i + 1))) continue
    const p = profile()
    p.lang = pl || /oblicz/i.test(question) ? 'pl' : 'en'
    p.local = false
    p.webSearch = true
    p.retries = 2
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
    const s = {
      db: { machines: [], materials: [], files: [], sheets: {}, verified: [] },
      p,
      requests: new Set(),
      emit() {},
      vault: { load: () => ({ eval: { url: presets.Groq, key: process.env.GROQ_API_KEY } }) },
    }
    const a = await converse(s, { question }).catch((e) => ({ headline: 'ERROR ' + e.message }))
    const tools = a.trace?.map((x) => x.name) || [],
      urls = a.sources?.map((x) => x.url).filter(Boolean) || []
    const live = a.metrics?.filter((x) => x.model === id && x.tokens > 0).length || 0
    const result = a.headline
    const numeric = (v, u) =>
      [
        ...result
          .replaceAll('obr/min', 'rpm')
          .matchAll(/(-?\d+(?:[.,]\d+)?)\s*(mm\/min|m\/min|mm|rpm|min|%|W|kg|m)(?![a-z/])/g),
      ].some(
        (m) =>
          m[2] === u &&
          Math.abs(Number(m[1].replace(',', '.')) - v) <=
            Math.max(u === 'rpm' || u === 'mm/min' ? 0.00501 : 0.00051, Math.abs(v) * 0.0001),
      )
    const ok = !!(
      live &&
      (!pl || !/roughing|finishing|one pass|out of range|please|cannot/i.test(result)) &&
      numeric(expected, unit) &&
      (rpm
        ? numeric(rpm, 'rpm') &&
          numeric(feed, 'mm/min') &&
          a.trace.some(
            (x) => x.name === 'check_turning_inputs' && x.result.complete && !x.result.conflicts.length,
          ) &&
          tools.includes('timeFormula') &&
          tools.includes('cutting_cards')
        : tools.includes('calculate') &&
          (i >= 20
            ? live >= 2 && urls.length && tools.includes('web_search')
            : tools.includes('catalog_lookup')))
    )
    fs.appendFileSync(
      file,
      JSON.stringify({
        n: i + 1,
        model: id,
        question,
        expected,
        unit,
        rpm,
        feed,
        result,
        live,
        tools,
        urls,
        ok,
        details: a.details,
        trace: a.trace,
      }) + '\n',
    )
    console.log(i + 1, ok, live, tools.join(' '), result.slice(0, 68))
  }
}
main()
