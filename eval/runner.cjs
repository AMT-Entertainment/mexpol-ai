const { profile } = require('../core/application.cjs'),
  { answer, violations } = require('../core/agent.cjs'),
  { model, presets } = require('../core/models.cjs'),
  { search } = require('../core/search.cjs')
const fs = require('node:fs'),
  path = require('node:path')
const args = process.argv.slice(2),
  flag = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null)
const id = flag('--model')?.replace(/^gpt-oss/, 'openai/gpt-oss')
const rows = fs
  .readFileSync(path.join(__dirname, 'cases.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((x) => JSON.parse(x))
function setup(id) {
  const p = profile(),
    s = {
      db: require('./fixtures.cjs')(),
      p,
      requests: new Set(),
      emit() {},
      vault: { load: () => ({ eval: { url: presets.Groq, key: process.env.GROQ_API_KEY } }) },
    }
  if (id) {
    if (!process.env.GROQ_API_KEY) throw Error('Missing GROQ_API_KEY. Omit --model for offline tests.')
    p.providers = [
      {
        id: 'groq',
        name: 'Groq',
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
  return s
}
async function run() {
  const s = setup(id)
  if (flag('--probe')) return require('./probe.cjs')(s, flag('--probe'))
  let pass = 0,
    calls = 0,
    hallucinations = 0,
    latency = 0,
    tokens = 0,
    recall = 0,
    docs = 0,
    live = 0,
    n = 0
  const set = rows
    .filter((x) => !flag('--group') || x.group === flag('--group'))
    .slice(0, +flag('--limit') || rows.length)
  for (const x of set) {
    if (id && live && s.lastWasLive) await new Promise((r) => setTimeout(r, Number(flag('--delay') || 12000)))
    s.lastWasLive = false
    s.p.technical = args.includes('--critic') && x.group === 'core' && x.tool !== 'ask_user'
    n++
    const start = Date.now()
    s.p.lang = x.lang
    try {
      const a = await answer(s, { question: x.q, machine: x.machine })
      const names = a.trace.map((v) => v.name)
      const tool = names.includes(x.tool)
      calls += Number(tool)
      const proof = JSON.stringify([
        x.q,
        a.trace.map((step) => step.result),
        a.basis === 'answer_sheet' ? s.db.sheets[a.machine]?.text : '',
        a.machine,
      ])
      const extra = violations([a.headline, a.answer_short].join(' '), proof)
      hallucinations += extra.length
      const ok =
        tool &&
        !extra.length &&
        Object.entries(x.expect).every(([k, v]) =>
          typeof v === 'string' ? String(a[k]).includes(v) : a[k] === v,
        )
      if (ok) pass++
      else console.log('FAIL', x.q, names.join(','), a.headline, x.expect, extra)
      if (a.metrics.length) {
        live++
        s.lastWasLive = true
      }
      tokens += a.metrics.reduce((n, m) => n + m.tokens, 0)
      if (x.file) {
        docs++
        if (search(s.db, x.q.replace(/TBA|TUB/gi, ''), a.machine, null, 5).some((h) => h.file === x.file))
          recall++
      }
    } catch (e) {
      console.log('ERROR', x.q, e.message)
    }
    latency += Date.now() - start
  }
  const metrics = {
    model: id || 'offline',
    cases: n,
    critic: args.includes('--critic'),
    liveTurns: live,
    pass,
    passRate: pass / n,
    toolAccuracy: calls / n,
    hallucinations,
    averageMs: Math.round(latency / n),
    averageTokens: Math.round(tokens / n),
    retrievalCases: docs,
    recallAt5: docs ? recall / docs : null,
  }
  console.log(JSON.stringify(metrics))
  if (flag('--report'))
    fs.writeFileSync(
      path.join(__dirname, path.basename(flag('--report')) + '.json'),
      JSON.stringify(metrics, null, 2),
    )
  if (
    pass / n < (id?.includes('120b') ? 0.97 : id?.includes('20b') ? 0.9 : 1) ||
    hallucinations ||
    (docs && recall / docs < 0.9) ||
    (id && !live)
  )
    process.exitCode = 1
}
run().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
