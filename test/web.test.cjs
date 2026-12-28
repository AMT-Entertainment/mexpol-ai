const test = require('node:test'),
  assert = require('node:assert/strict')
const { converse } = require('../core/conversation.cjs')
const { sources, safeLink } = require('../core/web.cjs')
function fixture() {
  return {
    p: {
      lang: 'en',
      roles: { agent: 'dev:openai/gpt-oss-120b' },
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
    },
    emit() {},
    requests: new Set(),
    get db() {
      throw Error('unexpected database read')
    },
  }
}
test('search uses Groq browser tool and only cites provider results', async (t) => {
  const s = fixture()
  const question = 'Search the internet for Mexpol TUS 325'
  const m = {
    content: 'See the catalog【2†L1】',
    executed_tools: [
      { index: 1, type: 'browser_search', search_results: { results: [{ url: 'https://other.example/' }] } },
      {
        index: 2,
        type: 'browser.open',
        search_results: { results: [{ url: 'https://mexpol.de/' }, { url: 'file:///tmp/no' }] },
      },
    ],
  }
  assert.equal(sources(m).length, 1)
  assert.equal(safeLink('javascript:alert(1)'), undefined)
  t.mock.method(global, 'fetch', async (url, { body }) => {
    const b = JSON.parse(body)
    assert.equal(b.messages[1].content, question)
    assert.deepEqual(b.tools, [{ type: 'browser_search' }])
    assert.equal(b.response_format, undefined)
    return Response.json({ choices: [{ message: m }] })
  })
  const a = await converse(s, { question })
  assert.equal(a.basis, 'web')
  assert.equal(a.sources[0].url, 'https://mexpol.de/')
  assert.equal(a.headline, 'See the catalog')
  assert.equal(a.trace[0].name, 'web_search')
})
test('privacy controls and sensitive search guards block requests', async (t) => {
  const f = t.mock.method(global, 'fetch', async () => {
    throw Error('unexpected')
  })
  const s = fixture(),
    question = 'Search the web for Mexpol'
  s.p.local = true
  assert.match((await converse(s, { question })).headline, /off/)
  s.p.local = false
  s.p.webSearch = false
  assert.match((await converse(s, { question })).headline, /off/)
  s.p.webSearch = true
  assert.match((await converse(s, { question: question + ' serial number 123' })).headline, /public/)
  assert.equal(f.mock.callCount(), 0)
})
test('JavaScript runs without any machine access', async () => {
  const a = await converse(fixture(), { question: 'javascript: return 6 * 7' })
  assert.equal(a.headline, '42')
})
test('model can provide a standalone anonymous function for the code tool', async (t) => {
  const s = fixture()
  s.p.efforts = {}
  s.p.retries = 0
  t.mock.method(global, 'fetch', async () =>
    Response.json({
      choices: [
        { message: { content: JSON.stringify({ intent: 'code', code: 'function(){return 40+2;}' }) } },
      ],
    }),
  )
  const answer = await converse(s, { question: 'Use code to solve this example' })
  assert.equal(answer.headline, '42')
})
function chainFixture() {
  const s = fixture()
  Object.defineProperty(s, 'db', { value: { machines: [], materials: [], files: [] } })
  s.p.efforts = {}
  s.p.retries = 0
  return s
}
test('catalog then calculator skips network', async () => {
  const a = await converse(chainFixture(), {
    question: 'Check the database for TUS 325 maximum spindle speed then calculate half of it.',
  })
  assert.equal(a.headline, '1100 rpm')
  assert.deepEqual(
    a.trace.map((x) => x.name),
    ['search_knowledge', 'catalog_lookup', 'calculate'],
  )
})
test('missing local data uses public evidence and deterministic calculator', async (t) => {
  const s = chainFixture()
  let calls = 0
  t.mock.method(global, 'fetch', async (url, { body }) => {
    const b = JSON.parse(body)
    calls++
    if (b.tools) {
      assert.equal(b.messages[1].content, 'tower height')
      return Response.json({
        choices: [
          {
            message: {
              content: 'Height 330 m',
              executed_tools: [
                { type: 'browser.open', search_results: { results: [{ url: 'https://tower.example/' }] } },
              ],
            },
          },
        ],
      })
    }
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify(
              calls === 1
                ? { action: 'web', query: 'tower height' }
                : { action: 'calculate', expression: 'v1 * v2', unit: 'm' },
            ),
          },
        },
      ],
    })
  })
  const a = await converse(s, {
    question: 'Check database for tower height then search online if missing and multiply by 3',
  })
  assert.equal(a.headline, '990 m')
  assert.equal(a.sources[0].url, 'https://tower.example/')
  assert.deepEqual(
    a.trace.map((x) => x.name),
    ['search_knowledge', 'web_search', 'calculate'],
  )
})
test('agent uses cited web values in the isolated statistics worker', async (t) => {
  const s = chainFixture()
  t.mock.method(global, 'fetch', async (url, { body }) => {
    const b = JSON.parse(body)
    const message = b.tools
      ? {
          content: 'Bore measurements 80 mm and 84 mm',
          executed_tools: [
            { type: 'browser.open', search_results: { results: [{ url: 'https://measurements.example/' }] } },
          ],
        }
      : { content: JSON.stringify({ action: 'statistics', operation: 'mean', refs: ['v1', 'v2'] }) }
    return Response.json({ choices: [{ message }] })
  })
  const a = await converse(s, {
    question: 'Check database for bore measurements then search online if missing and calculate the mean',
  })
  assert.equal(a.headline, '82 mm')
  assert.equal(a.sources[0].url, 'https://measurements.example/')
  assert.deepEqual(
    a.trace.map((x) => x.name),
    ['search_knowledge', 'web_search', 'run_code', 'calculate'],
  )
})
