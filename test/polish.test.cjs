const test = require('node:test')
const assert = require('node:assert/strict')
const questions = require('../eval/polish.cjs')
const { converse } = require('../core/conversation.cjs')
const { lookup } = require('../core/catalog.cjs')
function session() {
  const p = require('../core/application.cjs').profile()
  Object.assign(p, {
    lang: 'pl',
    retries: 0,
    local: false,
    webSearch: true,
    providers: [
      {
        id: 'dev',
        enabled: true,
        preset: 'Groq',
        url: 'https://api.groq.com/openai/v1',
        consent: true,
        timeout: 10,
        models: [{ id: 'openai/gpt-oss-120b' }],
      },
    ],
  })
  p.roles.agent = 'dev:openai/gpt-oss-120b'
  return { p, emit() {}, requests: new Set(), db: { machines: [], materials: [], files: [] } }
}
test('Polish case endings resolve catalog attributes and ignore the workpiece', () => {
  assert.deepEqual(
    questions.slice(0, 10).map((q) => lookup(q.replace(/oblicz/gi, ''), 'pl')?.value),
    [32, 52, 80, 2200, 18, 600, 200, 235, 130, 165],
  )
})
test('Polish travel, decimal separator and units preserve a material identifier', async () => {
  const s = session()
  s.p.providers = []
  const result = await converse(s, { question: questions[18] })
  assert.match(result.headline, /1\.4301 .*673,35 obr\/min.*53,87 mm\/min.*2,599 min/)
  assert.equal(result.trace.find((t) => t.name === 'timeFormula').args.L, 140)
})
test('Polish two-part prompts preserve diacritics and send only the public lookup', async (t) => {
  const queries = []
  t.mock.method(global, 'fetch', async (url, { body }) => {
    const b = JSON.parse(body)
    if (b.tools) queries.push(b.messages[1].content)
    const message = b.tools
      ? {
          content: 'Jeden cal to 25,4 mm.',
          executed_tools: [
            { type: 'browser.open', search_results: { results: [{ url: 'https://units.example/' }] } },
          ],
        }
      : { content: JSON.stringify({ action: 'calculate', expression: 'v2 / v1', unit: 'mm' }) }
    return Response.json({ choices: [{ message }] })
  })
  const a = await converse(session(), { question: questions[20] })
  assert.deepEqual(queries, ['ile milimetrów ma cal'])
  assert.equal(a.headline, 'Skok gwintu wynosi 1,5875 mm.')
  assert.deepEqual(
    a.trace.map((x) => x.name),
    ['search_knowledge', 'web_search', 'check_conversion', 'calculate'],
  )
  const s = session()
  s.p.webSearch = false
  await converse(s, { question: questions[20] })
  assert.equal(queries.length, 1)
})
test('conversion calculations use the target factor, never the source-side 1', () => {
  const { conversion } = require('../core/conversion.cjs')
  const source = [
    { value: 1, unit: '' },
    { value: 25.4, unit: 'mm' },
  ]
  const pitch = conversion('ile milimetrów ma cal', 'skok gwintu 20 TPI w mm', [{ value: 20 }], source)
  assert.equal(pitch.expression, 'v3 / v1')
  const diff = conversion(
    'ile milimetrów ma cal',
    'różnica między 3 calami a 50 mm w mm',
    [{ value: 3 }, { value: 50, unit: 'mm' }],
    source,
  )
  assert.equal(diff.expression, 'v1 * v4 - v2')
  assert.deepEqual(
    conversion('ile milimetrów ma cal', 'średnica 4 cale w mm', [{ value: 4 }], [{ value: 1, unit: 'mm' }]),
    { missing: true },
  )
})
test('a scientific notation factor takes precedence over a wrong model expression', async (t) => {
  t.mock.method(global, 'fetch', async (url, { body }) => {
    const b = JSON.parse(body)
    const message = b.tools
      ? {
          content: '7.456999e+02 W',
          executed_tools: [
            { type: 'browser.open', search_results: { results: [{ url: 'https://units.example/' }] } },
          ],
        }
      : { content: JSON.stringify({ action: 'calculate', expression: 'v1 * 2', unit: 'W' }) }
    return Response.json({ choices: [{ message }] })
  })
  const a = await converse(session(), { question: questions[24] })
  assert.equal(a.headline, 'Moc silnika wynosi 4474,1994 W.')
})
