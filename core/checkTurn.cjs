const { llm, parse } = require('./llm.cjs')
// Independently extract the requested operation. The model never supplies cutting data.
module.exports = async function checkTurn(s, key, q, answer) {
  const time = answer.trace.find((x) => x.name === 'timeFormula')
  const { D, operation, material } = answer.expert
  if (!time || !D || !operation || !material || s.p.local || !key) return answer
  try {
    const r = await llm(
      s,
      'agent',
      [
        {
          role: 'system',
          content:
            'Extract only explicit turning parameters from this question as JSON {"material":"grade","operation":"roughing|finishing|grooving","diameter_mm":number,"travel_mm":number}. fi or Ø is diameter. L is travel. Ignore machine and tool identifiers. Use null if unspecified. Never calculate.',
        },
        { role: 'user', content: q },
      ],
      { key, routing: true, stream: false, max: 450 },
    )
    const a = parse(r.message.content)
    const operationName = { zdzieranie: 'roughing', wykonczenie: 'finishing', rowkowanie: 'grooving' }[
      operation
    ]
    const fields = { diameter_mm: D, travel_mm: time.args.L, operation: operationName, material }
    const normalize = (x) => String(x).toLowerCase().replace(/\s+/g, '').replace(',', '.')
    const conflicts = Object.keys(fields).filter(
      (k) => a[k] != null && normalize(a[k]) !== normalize(fields[k]),
    )
    const step = {
      name: 'check_turning_inputs',
      args: fields,
      result: { conflicts, complete: Object.keys(fields).every((k) => a[k] != null) },
    }
    const metrics = [...answer.metrics, r.metrics]
    if (conflicts.length) {
      const msg = {
        pl: 'Sprawdź materiał, operację, średnicę i długość przejścia. Odczyty danych są rozbieżne.',
        en: 'Please confirm material, operation, diameter and travel. The two readings disagree.',
        de: 'Bitte Werkstoff, Bearbeitung, Durchmesser und Weg prüfen. Die Angaben sind uneindeutig.',
      }[answer.language]
      return { ...answer, headline: msg, speak: msg, details: [], trace: [step], metrics, expert: {} }
    }
    return { ...answer, trace: [step, ...answer.trace], metrics }
  } catch (e) {
    if (s.controller?.signal.aborted) throw e
    return answer
  }
}
