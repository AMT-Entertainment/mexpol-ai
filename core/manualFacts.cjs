const { norm, stale, resolve } = require('./search.cjs')
const { calculate, crossCheck } = require('./math.cjs')
const num = (x) => Number(x.replace(/\s/g, '').replace(',', '.'))
const fmt = (x) => x.toLocaleString('pl', { useGrouping: false, maximumFractionDigits: 6 })
const motors = [
  ['main', /hauptmotor|main (?:drive|motor)|silnik\w* glown/],
  ['rapid', /eilgangsmotor|rapid (?:traverse|feed)|szybk\w* (?:przesuw|posuw)|(?:przesuw|posuw)\w* szybk/],
  ['pump', /kuhlpumpe|coolant pump|pomp\w* (?:chlodziw|chlodz)/],
]
// Read labelled rows only. Never evaluate document text as an expression.
function extract(file) {
  const rows = []
  for (const c of file.chunks || []) {
    const source = { file: file.name, page: c.page, url: file.url }
    for (const raw of c.text.split(/\r?\n/)) {
      const line = raw
        .toLowerCase()
        .trim()
        .replace(/[\t|:]+/g, ' ')
        .replace(/\s+/g, ' ')
      const label = norm(line)
      const kinds = motors.filter(([, pattern]) => pattern.test(label))
      if (kinds.length === 1) {
        const m =
          line.match(/(?:^|\s)(kw|w)\s+(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)*)$/) ||
          line.match(/^(?=.*?\b(kw|w)$).*?\s(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)*)\s*(?:kw|w)$/)
        if (m) {
          const values = m[2].split('/').map((x) => num(x) / (m[1] === 'w' ? 1000 : 1))
          if (values.every((x) => Number.isFinite(x) && x > 0))
            rows.push({ kind: kinds[0][0], values, source, raw })
        }
      }
      const mass = line.match(
        /^(?:sw|gewicht für|rozstaw kłów|odległość między kłami|distance between cent(?:res|ers)|spitzenweite)\s+(\d[\d ]*(?:[.,]\d+)?)\s*(mm|m)?\s*(?:drehlänge|masa maszyny|masa|machine weight|gewicht)?\s*(?:kg\s+(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*kg)$/,
      )
      if (mass)
        rows.push({
          kind: 'mass',
          span: num(mass[1]) * (mass[2] === 'm' ? 1000 : 1),
          value: num(mass[3] || mass[4]),
          source,
          raw,
        })
    }
  }
  return rows
}
function run(s, d, base, demo, prev) {
  if (base.language !== 'pl') return
  const q = d.question,
    n = norm(q)
  const power = /\bmoc\w*\b/.test(n) && /calkowit|laczna|lacznej|sume|suma|wszystkich|zainstalowan/.test(n)
  const mass =
    /\b(mas[aye]|wazy|ciezsz\w*|lzejsz\w*|ciezar)\b/.test(n) &&
    !/uchwyt|przedmiot|detal|walka|preta|ladunk/.test(n)
  if (power === mass) return
  const models = n.match(/\b(?:tub|tus|cu) *\d+\w*/g) || []
  if (models.length > 1) return
  const explicit = models[0]?.replaceAll(' ', '')
  const builtin =
    (explicit || norm(demo?.name || prev?.answer?.manualModel || '').replaceAll(' ', '')) === 'tub600'
  const db = s.db
  const ids = resolve(q, db.machines || [])
  if (ids.length > 1) return
  const selected = d.machine || ids[0]
  if (selected && ids[0] && ids[0] !== selected) return
  const machine = db.machines?.find((x) => x.id === selected)
  if (machine && explicit && !norm(machine.name).replaceAll(' ', '').includes(explicit) && !ids.length) return
  if (demo && explicit && norm(demo.name).replaceAll(' ', '') !== explicit) return
  const archive = builtin && (!selected || demo?.name === 'TUB 600')
  if (!archive && !selected) return
  const docs = (db.files || []).filter(
    (f) => !f.archived && !stale(f) && f.scope?.length === 1 && f.scope[0] === (selected || 'demo:TUB 600'),
  )
  const relevant = (f) => extract(f).filter((r) => (mass ? r.kind === 'mass' : r.kind !== 'mass'))
  // Preserve the isolation of customer records and versions.
  const groups = docs.map(relevant).filter((g) => g.length)
  const useArchive = archive && !groups.length
  const rows = useArchive ? require('./tub600-sources.json').flatMap(relevant) : groups.flat()
  if (!rows.length) return
  const model = useArchive ? 'TUB 600' : machine?.name || demo?.name || ''
  const trace = [],
    details = [],
    sources = []
  function record(name, args, result) {
    trace.push({ name, args, result })
    s.emit({ type: 'tool_end', name, args, result })
  }
  function cite(r) {
    if (!sources.some((x) => x.file === r.source.file && x.page === r.source.page)) sources.push(r.source)
    if (!details.some((x) => x.text === r.raw)) details.push({ file: r.source.file, text: r.raw })
  }
  function answer(text) {
    const note = useArchive
      ? 'Dane porównawcze z archiwum C11MCS. Sprawdź wariant i tabliczkę maszyny.'
      : 'Sprawdź wersję instrukcji i wariant maszyny.'
    return {
      ...base,
      headline: text,
      speak: text + ' ' + note,
      answer_short: note,
      manualModel: model,
      confidence: 'low',
      basis: 'knowledge_file',
      trace,
      details,
      sources,
    }
  }
  function calc(expression, unit) {
    const result = calculate(expression, {})
    if (!crossCheck(result)) throw Error('mismatchCalc')
    record('calculate', { expression, unit }, result)
    details.push({ formula: expression + ' = ' + fmt(result.value) + ' ' + unit, steps: result.steps })
    return result.value
  }
  record('search_manual', { model, field: power ? 'power' : 'mass' }, { rows: rows.length })
  if (power) {
    rows.forEach(cite)
    const entries = motors.map(([kind]) => [
      ...new Set(rows.filter((r) => r.kind === kind).map((r) => r.values.join('/'))),
    ])
    if (groups.length > 1 || entries.some((x) => x.length !== 1))
      return answer(
        'Potrzebuję jednej spójnej tabeli mocy silnika głównego, szybkiego przesuwu i pompy chłodziwa. Nie sumuję niepełnych lub rozbieżnych danych.',
      )
    const [main, rapid, pump] = entries.map((x) => x[0].split('/').map(Number))
    if (rapid.length !== 1 || pump.length !== 1) return answer('Wskaż wariant napędu przesuwu i pompy.')
    const requested = [
      ...q.replace(/\btub[ -]*\d+/gi, '').matchAll(/(\d+(?:[.,]\d+)?)\s*([kK][wW]|W)\b/g),
    ].map((m) => num(m[1]) / (m[2].toLowerCase() === 'w' ? 1000 : 1))
    if (requested.some((v) => !main.includes(v)))
      return answer('Nie ma takiego wariantu silnika głównego w tabeli.')
    const sums = main
      .filter((v) => !requested.length || requested.includes(v))
      .map((v) => {
        const args = [v, rapid[0], pump[0]]
        const sum = calc(args.join(' + '), 'kW')
        return args.map(fmt).join(' + ') + ' = ' + fmt(sum) + ' kW'
      })
    return answer(
      model +
        ' — suma mocy znamionowych trzech silników (napęd główny, szybki przesuw i pompa chłodziwa) wynosi ' +
        sums.join(' lub ') +
        '. Nie określa to poboru mocy elektrycznej całej maszyny.',
    )
  }
  const spans = [...q.matchAll(/(\d{1,3}(?:[ \u00a0]\d{3})+|\d+(?:[.,]\d+)?)\s*(mm|m)\b/gi)].map(
    (m) => num(m[1]) * (m[2].toLowerCase() === 'm' ? 1000 : 1),
  )
  const all = [...new Set(rows.map((r) => r.span))].sort((a, b) => a - b)
  const selectedSpans = spans.length ? spans : all
  const values = []
  const lines = []
  for (const span of selectedSpans) {
    const hits = rows.filter((r) => r.span === span)
    if (!hits.length) {
      rows.forEach(cite)
      return answer(
        'Brak danych dla rozstawu ' +
          fmt(span) +
          ' mm. W tabeli podano rozstawy ' +
          all.map(fmt).join(', ') +
          ' mm. Nie interpoluję masy.',
      )
    }
    hits.forEach(cite)
    const unique = [...new Set(hits.map((r) => r.value))]
    if (unique.length === 1) {
      values.push(unique[0])
      lines.push(fmt(span) + ' mm — ' + fmt(unique[0]) + ' kg')
    } else
      lines.push(
        fmt(span) +
          ' mm — rozbieżność źródeł. ' +
          hits
            .map(
              (r) =>
                (r.source.url
                  ? 'Katalog Mexpolu (długość toczenia)'
                  : (useArchive ? 'Instrukcja C11MCS' : r.source.file) + ' (rozstaw kłów)') +
                ' podaje ' +
                fmt(r.value) +
                ' kg',
            )
            .join(', ') +
          '. Potwierdź wersję maszyny.',
      )
  }
  if (spans.length === 2 && values.length === 2 && /ciezsz|lzejsz|roznic/.test(n)) {
    const diff = calc(Math.max(...values) + ' - ' + Math.min(...values), 'kg')
    return answer('Różnica mas wynosi ' + fmt(diff) + ' kg. ' + lines.join(', ') + '.')
  }
  return answer(model + ' — masa zależy od wariantu.\n\n' + lines.join('\n\n'))
}
module.exports = { run, extract }
