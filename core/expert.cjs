const { machines, plates, cards, tools } = require('./workshop.json')
const { solve } = require('./formulas.cjs')
const { norm } = require('./search.cjs')
const groups = [
  /metrycz|metric|metrisch/,
  /calow|tpi|inch|zoll|\/cal/,
  /wzdluz|longitudinal|langs/,
  /modul/,
  /\bdp\b|diametral/,
  /poprzecz|cross|transverse|quer/,
]
function number(s) {
  const fraction = s.match(/^(?:(\d+) )?(\d+)\/(\d+)$/)
  return fraction ? Number(fraction[1] || 0) + fraction[2] / fraction[3] : Number(s.replace(',', '.'))
}
function run(s, d, base, prev, demo) {
  const q = d.question,
    n = norm(q)
  const tr = (pl, en, de) => ({ pl, en, de })[base.language] || en
  const last = prev?.answer?.expert || prev?.expert || {}
  const models = n.match(/\b(?:tub|tus|cu) *\d+\w*/g) || []
  if (models.length > 1 || (d.machine && !demo)) return
  const model = models[0]?.replaceAll(' ', '').toUpperCase() || demo?.name.replaceAll(' ', '') || last.model
  const spec = machines[model]
  const trace = [],
    details = [],
    sources = []
  const context = { model }
  const warning = tr(
    'Dane archiwalne. Sprawdź tabliczkę maszyny i dokumentację narzędzia przed użyciem.',
    'Archive reference. Verify the machine plate and tooling documentation before use.',
    'Archivdaten. Vor Einsatz Maschinenschild und Werkzeugdaten prüfen.',
  )
  function record(name, args, result) {
    trace.push({ name, args, result })
    s.emit({ type: 'tool_end', name, args, result })
  }
  function answer(headline, file = 'dane/wiedza.json') {
    sources.push({ file })
    return {
      ...base,
      headline,
      speak: warning + ' ' + headline,
      answer_short: warning,
      confidence: 'low',
      basis: 'knowledge_file',
      trace,
      details,
      sources,
      expert: context,
    }
  }
  const raw = q
    .toLowerCase()
    .replace(/tub[ -]*\d+[a-z]*/g, '')
    .replace(/(\d),(?=\d)/g, '$1.')
  const diameter = raw.match(
    /(?:\bfi|ø|⌀|średnic\w*|diameter|durchmesser|\bd\s*=)\s*[:=]?\s*(-?\d+(?:\.\d+)?)\s*([a-z"]*)/,
  )
  const length = raw.match(/(?:\bl\s*=|length|długo(?:ść|ści|ścią)|länge)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*mm\b/)
  const L = Number(length?.[1])
  const material = cards.find((c) => (' ' + n + ' ').includes(' ' + norm(c.material) + ' '))?.material
  const op = /zgrub|zdzier|rough|schrupp/.test(n)
    ? 'zdzieranie'
    : /wykan|wykoncz|finish|schlicht/.test(n)
      ? 'wykonczenie'
      : /rowkow|groov|einstech/.test(n)
        ? 'rowkowanie'
        : null
  const tool = n.match(/\b(hss|cnmg|dcmt|t[1-4]|carbide|weglik\w*|hartmetall)\b/)?.[1]
  const id = q.match(/\b(?:kart-param|tabela-c45)-\d+(?: v\d+)?\b/i)?.[0]
  const follow =
    !material &&
    !id &&
    last.material &&
    last.model === model &&
    (diameter || tool || op || length) &&
    n.split(' ').length < 10
  if (
    id ||
    follow ||
    (material && (/param|toczen|turning|skraw|obrob|schnittwert|drehzahl|rpm|obrot/.test(n) || op || tool))
  ) {
    if (model && !spec && !id) return
    if (/\b(vc|ap|milling|frez\w*|drill\w*|wierc\w*)\b/.test(n)) return
    const mat = material || (follow ? last.material : null)
    const operation = op || (follow ? last.operation : null)
    const cutter = tool || (follow ? last.cutter : null)
    const D = diameter ? Number(diameter[1]) : follow ? last.D : null
    if (
      diameter &&
      (!(D > 0) ||
        !Number.isFinite(D) ||
        /\d\s*\/\s*\d/.test(raw) ||
        /^(cm|m$|in|cal|"|ft|e\d)/.test(diameter[2]))
    )
      return answer(
        tr(
          'Podaj dodatnią średnicę w mm.',
          'Give a positive diameter in mm.',
          'Positiven Durchmesser in mm angeben.',
        ),
      )
    Object.assign(context, { material: mat, operation, cutter, D })
    const rows = cards.filter(
      (c) =>
        (!id ||
          c.zrodlo.toLowerCase().replace(/ v\d+$/, id.includes(' ') ? '$&' : '') === id.toLowerCase()) &&
        (!mat || c.material === mat) &&
        (!operation || c.operacja === operation) &&
        (!cutter ||
          (/weglik|carbide|hartmetall/.test(cutter)
            ? ['T1', 'T2'].includes(c.narzedzie)
            : c.narzedzie.toLowerCase() === cutter || tools[c.narzedzie].toLowerCase().includes(cutter))) &&
        c.wazne_do >= new Date().toISOString().slice(0, 10),
    )
    record(
      'cutting_cards',
      context,
      rows.map((c) => c.id),
    )
    if (!rows.length)
      return answer(
        tr('Brak zgodnej karty', 'No matching card', 'Keine passende Karte') + ' · ' + (id || mat),
      )
    const lines = rows.map((c) => {
      const name = {
        zdzieranie: tr('zgrubne', 'roughing', 'Schruppen'),
        wykonczenie: tr('wykańczanie', 'finishing', 'Schlichten'),
        rowkowanie: tr('rowkowanie', 'grooving', 'Einstechen'),
      }[c.operacja]
      let line =
        c.material +
        ' ' +
        name +
        ' · ' +
        tools[c.narzedzie] +
        ' · vc ' +
        c.v +
        ' m/min · f ' +
        c.f +
        ' mm/rev · ap ' +
        c.ap +
        ' mm'
      details.push({ text: c.id + ' · ' + c.zrodlo + ' · ' + c.wazne_do })
      if (D) {
        const rpm = solve('rpmFormula', { vc: c.v, d: D })
        const feed = solve('feedFormula', { n: rpm.value, f: c.f })
        for (const step of [rpm, feed]) {
          details.push(step)
          record(step.identity, step.variables, step.value)
        }
        line += ' → Ø' + D + ' mm · ' + rpm.value.toFixed(2) + ' rpm · ' + feed.value.toFixed(2) + ' mm/min'
        if (L > 0 && Number.isFinite(L)) {
          const time = solve('timeFormula', { L, vf: feed.value })
          record(time.identity, time.variables, time.value)
          details.push(time)
          line +=
            ' · ' +
            tr('czas jednego przejścia', 'one pass', 'ein Durchgang') +
            ' ' +
            time.value.toFixed(3) +
            ' min'
        }
        if (spec) {
          const ranges = spec.ranges.filter(([a, b]) => rpm.value >= a && rpm.value <= b)
          record('spindle_ranges', { model, rpm: rpm.value }, ranges)
          line +=
            ' · ' +
            model +
            ' ' +
            (ranges.map((r) => r.join('–')).join(' / ') ||
              tr('POZA ZAKRESEM', 'OUT OF RANGE', 'AUSSERHALB DES BEREICHS'))
        }
      }
      return line
    })
    if (/czas|time|dauer/.test(n) && !L)
      lines.push(
        tr('Podaj długość przejścia L w mm.', 'Give the travel length L in mm.', 'Weglänge L in mm angeben.'),
      )
    if (!D && /rpm|obrot|drehzahl|czas|time|dauer/.test(n))
      lines.push(tr('Podaj średnicę w mm.', 'What diameter in mm?', 'Durchmesser in mm?'))
    if (base.language === 'pl') {
      for (const [i, row] of rows.entries()) {
        const prefix = row.material + ' '
        lines[i] =
          prefix +
          '· ' +
          lines[i]
            .slice(prefix.length)
            .replace(/^zgrubne/, 'toczenie zgrubne')
            .replace(/^wykańczanie/, 'toczenie wykańczające')
            .replace(/(\d)\.(?=\d)/g, '$1,')
            .replace('mm/rev', 'mm/obr')
            .replace(' rpm', ' obr/min')
            .replace(/TUB(\d+) (\d[^·]+)$/, 'TUB $1 · zakres $2 obr/min')
      }
    }
    return answer(lines.join('\n\n'))
  }
  if (
    spec &&
    /spindle ranges|zakres\w* obrot\w*|drehzahlbereich|speed ranges/.test(n) &&
    !/max|minim|oblicz|calculate/.test(n)
  ) {
    record('spindle_ranges', { model }, spec.ranges)
    return answer(model + ' · ' + spec.ranges.map((r) => r.join('–')).join(' / ') + ' rpm')
  }
  const group = groups.findIndex((re) => re.test(n))
  const plateFollow =
    last.group >= 0 && last.model === model && /^\s*\d+(?:[.,]\d+)?\s*(mm|tpi)?\s*$/i.test(q)
  if (
    !plateFollow &&
    !/gwint|thread|gewinde|tabliczk\w* nastaw|\btpi\b/.test(n) &&
    !(group >= 0 && /posuw|feed|vorschub/.test(n))
  )
    return
  if (!spec && model) return
  const respond = (text) => answer(text, 'TUB660_tabliczka_nastaw.csv')
  if (!model && !/nastaw|pitch|metric|metrycz|thread.*\d|gewinde.*\d|tpi|posuw/.test(n)) return
  if (!model) return respond(tr('Który model TUB?', 'Which TUB model?', 'Welches TUB-Modell?'))
  if (model !== 'TUB660')
    return respond(
      model +
        ' · ' +
        tr('Brak tabliczki dla tego modelu.', 'No plate for this model.', 'Keine Tabelle für dieses Modell.'),
    )
  if (groups.filter((re) => re.test(n)).length > 1)
    return respond(
      tr('Wybierz jeden typ nastawy.', 'Choose one setting type.', 'Einen Einstellungstyp auswählen.'),
    )
  const g = group >= 0 ? group : plateFollow ? last.group : /\d\s*mm\b/.test(raw) ? 0 : -1
  context.group = g
  const label = tr(
    'metryczny · calowy · wzdłużny · modułowy · DP · poprzeczny',
    'metric · inch · longitudinal · module · DP · cross',
    'metrisch · Zoll · längs · Modul · DP · quer',
  )
  if (g < 0)
    return respond(
      'TUB 660 · ' +
        label +
        ' — ' +
        tr('Podaj typ i wartość.', 'Specify type and value.', 'Typ und Wert angeben.'),
    )
  const coord = n.match(/(?:wiersz\w*|row|zeile) ([a-z]) (?:kolumn\w*|column|spalte) (\d+)/)
  const section = n.match(/(?:sekcj\w*|section|abschnitt) (\d+)/)?.[1]
  const values = raw.match(/-?(?:\d+ )?\d+\/\d+|-?\d+(?:\.\d+)?/g) || []
  const rows = plates.slice(g * 96, g * 96 + 96)
  if (!coord && !values.length && /kola zmianowe|change gears|wechselrad/.test(n))
    return respond('TUB 660 · ' + rows[0][0] + ' · ' + [...new Set(rows.map((r) => r[3]))].join(' / '))
  if (
    !coord &&
    (values.length !== 1 || section || /\bcm\b/.test(n) || /\d\s*(?:cm|inches|mm\s*\/\s*min)/.test(raw))
  )
    return respond(
      rows[0][0] + ' · ' + tr('Podaj jedną wartość w', 'Give one value in', 'Ein Wert in') + ' ' + rows[0][2],
    )
  const matches = rows.filter((r, i) =>
    coord
      ? r[6] === coord[1].toUpperCase() &&
        r[7] === coord[2] &&
        (!section || Math.floor(i / 32) + 1 === Number(section))
      : number(r[1]) === number(values[0]),
  )
  record('plate_lookup', { model, g, coord: coord?.[0], section, values }, matches.length)
  if (!matches.length)
    return respond(
      'TUB 660 · ' +
        tr('Brak dokładnego dopasowania', 'No exact match', 'Keine genaue Übereinstimmung') +
        ' · ' +
        (coord?.[0] || values[0]),
    )
  return respond(
    'TUB 660 · ' +
      label.split(' · ')[g] +
      '\n\n' +
      matches
        .map(
          ([, v, u, gears, m, rpm, row, col, drive, a, b]) =>
            v +
            ' ' +
            u +
            ' · ' +
            m +
            ' ' +
            row +
            col +
            ' · ' +
            gears +
            ' · ' +
            rpm +
            ' · ' +
            drive +
            ' · 31: ' +
            a +
            ' · 32: ' +
            b,
        )
        .join('\n\n'),
  )
}
module.exports = { run, number }
