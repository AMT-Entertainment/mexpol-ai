const { profile } = require('../core/application.cjs'),
  { model, presets } = require('../core/models.cjs'),
  { converse } = require('../core/conversation.cjs'),
  fs = require('fs')
const groups = {
  'TUS 325': [
    ['Czy lampa maszynowa jest standardowa czy opcjonalna?', 'standard'],
    ['Czy odczyt położenia LIN jest wyposażeniem dodatkowym?', 'opcjonal|dodatko'],
    ['Jakie dwie podtrzymki wymieniono na liście opcji?', 'stał.*ruchom|ruchom.*stał'],
    ['Jaki numer stożka Morse’a ma tuleja konika?', '3'],
    ['O ile szerokość łoża przewyższa wysuw tulei konika?', '100 mm', 'difference'],
    ['Jaką pojemność ma zbiornik chłodziwa w litrach?', null],
  ],
  'TUB 600': [
    ['Jaką normę DIN wskazano przy pomiarze hałasu?', '45635'],
    ['Ile posuwów wymienia niemiecka tabela?', '120'],
    ['Podaj przesuw poprzeczny konika z oznaczeniem kierunków.', '±\\s*10 mm'],
    ['Jaki numer stożka Morse’a przewidziano w koniku?', '5'],
    ['Oblicz różnicę między skokiem tulei konika a jej średnicą.', '140 mm', 'difference'],
    ['Jaka jest długość przewodu zasilającego w metrach?', null],
  ],
  'TUB 660': [
    ['Jakie napięcie i rodzaj prądu podano dla sterowania?', '24\\s*V.*(AC|zmien|przemien)'],
    ['Jakie są dwa skoki śruby pociągowej w milimetrach?', '12.*12[.,]7'],
    ['Jakie są granice średnic dla podtrzymki stałej II?', '180.*430'],
    ['Ile pozycji ma imak i jaki przekrój trzonka noża opisano?', '4.*32.*32'],
    ['O ile szerokość maszyny przekracza jej wysokość?', '150 mm', 'difference'],
    ['Jaka jest pojemność zbiornika oleju w litrach?', null],
  ],
  'TUB 760': [
    ['Jakie dwa warianty mocy przewidziano w karcie?', '18[.,]5.*22'],
    ['Jaki zakres średnic ma podtrzymka stała III?', '200.*520'],
    ['Ile wynosi długość użytkowa przed uchwytem po wyjęciu mostka?', '190 mm'],
    ['Jaki rozmiar końcówki wrzeciona zapisano w specyfikacji?', '11'],
    ['O ile większy jest przesuw poprzeczny suportu od przesuwu sanek górnych?', '260 mm', 'difference'],
    ['Podaj numer seryjny silnika głównego.', null],
  ],
  'TUB 860': [
    ['Podaj moment wrzeciona dla wersji wzmocnionej i jego jednostkę.', '240.*daN'],
    ['W jakim zakresie średnic pracuje podtrzymka stała VI?', '420.*620'],
    ['Jakie są obie prędkości szybkiego przesuwu w mm/min?', '3800.*1900|1900.*3800'],
    ['Jaki stożek metryczny i jaką redukcję Morse’a ma wrzeciono?', '140.*6'],
    ['Oblicz sumę mocy pompki chłodziwa i silnika szybkiego przesuwu.', '0[.,]64 kW', 'sum'],
    ['Jaki jest numer katalogowy paska napędowego?', null],
  ],
}
async function main() {
  const [file, size, ...only] = process.argv.slice(2)
  if (!file || !['20b', '120b'].includes(size) || !process.env.GROQ_API_KEY)
    throw Error('Podaj plik, model i GROQ_API_KEY.')
  const id = 'openai/gpt-oss-' + size
  for (const [index, [machine, qs]] of Object.entries(groups).entries()) {
    if (only.length && !only.includes(String(index + 1))) continue
    const p = profile()
    p.lang = 'pl'
    p.local = false
    p.retries = 2
    p.providers = [
      {
        id: 'groq',
        name: 'Groq',
        preset: 'Groq',
        url: presets.Groq,
        secret: 'eval',
        enabled: true,
        timeout: 80,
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
    const question =
      'Na podstawie dokumentacji ' +
      machine +
      ' odpowiedz po polsku.\n' +
      qs.map(([x], i) => i + 1 + '. ' + x).join('\n')
    const a = await converse(s, { question, machine: 'demo:' + machine })
    const live = a.metrics?.some((m) => m.model === id && m.tokens > 0)
    const results = qs.map(([q, expected, op], j) => {
      const r = a.readings?.[j]
      const ok = !!(
        live &&
        r &&
        (expected === null
          ? r.reason === 'missing'
          : !r.reason &&
            r.citations.length &&
            new RegExp(expected, 'i').test(r.text.replace(/\s+/g, ' ')) &&
            (!op || a.trace.some((t) => t.name === 'calculate' && t.result === r.text)))
      )
      return {
        n: index * 6 + j + 1,
        machine,
        q,
        id,
        expected,
        live,
        ok,
        text: r?.text || a.headline,
        reason: r?.reason || a.readerError,
        citations: r?.citations,
      }
    })
    fs.appendFileSync(file, results.map((x) => JSON.stringify(x)).join('\n') + '\n')
    console.log(
      size,
      machine,
      results.filter((x) => x.ok).length,
      results.filter((x) => !x.ok).map((x) => [x.n, x.reason, x.text.slice(0, 70)]),
    )
    if (a.readerError === 'rate') break
  }
}
main()
