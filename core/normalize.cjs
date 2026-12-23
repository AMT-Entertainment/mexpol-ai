const { norm, resolve } = require('./search.cjs')
const { ops, catalog } = require('./seed.cjs')
const numbers = [
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty',
  'null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn zwanzig',
  'zero jeden dwa trzy cztery pięć sześć siedem osiem dziewięć dziesięć jedenaście dwanaście trzynaście czternaście piętnaście szesnaście siedemnaście osiemnaście dziewiętnaście dwadzieścia',
]
function normalize(q, machines = []) {
  let text = q
    .replace(
      /Umdrehungen pro Minute|revolutions per minute|obrotów na minutę|u\s*\/\s*min|obr\s*\/\s*min/gi,
      'rpm',
    )
    .replace(/millimet(?:er|re)s?|milimetr(?:y|ów)?/gi, 'mm')
    .replace(/inches|Zoll|cali/gi, 'inch')
  for (const row of numbers)
    row
      .split(' ')
      .forEach(
        (word, n) =>
          (text = text.replace(new RegExp('(?<![\\p{L}\\d])' + word + '(?![\\p{L}\\d])', 'giu'), String(n))),
      )
  for (const m of machines)
    for (const alias of m.aliases || [])
      if (/^([a-z] ){1,6}[a-z]$/i.test(alias))
        text = text.replace(new RegExp('\\b' + alias + '\\b', 'gi'), () => m.name)
  return text.trim()
}
const fieldTerms = {
  spindle_rpm_min: /\b(min|minimum|minimal\w*|mindest\w*|lowest|niedrig\w*|najmniej\w*)\b/,
  spindle_rpm_max: /\b(max|maximum|maximal\w*|maksymal\w*|highest|hochst\w*|najwy\w*)\b/,
  max_tool_diameter: /tool diameter|werkzeugdurchmesser|srednica narzedzia|durchmesser werkzeug|tool size/,
  coolant_pressure:
    /coolant pressure|pressure of (?:the )?coolant|kuhlmitteldruck|kss druck|cisnienie chlodziwa/,
  ...Object.fromEntries(
    ['x', 'y', 'z'].map((a) => [
      'travel_' + a,
      new RegExp(
        '\\b(' +
          a +
          ' (axis|achse|travel|verfahrweg|hub|przesuw)|(travel|verfahrweg|hub|przesuw|achse|axis|osi) ' +
          a +
          ')\\b',
      ),
    ]),
  ),
  motor_power: /motor power|motorleistung|moc silnika|spindle power|spindelleistung/,
}
function understand(db, text, selected) {
  const q = normalize(text, db.machines),
    n = norm(q)
  const machines = resolve(q, db.machines),
    materials = resolve(
      q,
      db.materials.map((x) => ({ ...x, aliases: [x.id, ...x.aliases] })),
    ),
    operations = resolve(
      q,
      Object.entries(ops).map(([id, aliases]) => ({ id, name: id, aliases })),
    )
  const dimensions = Array.from(q.matchAll(/(-?\d+(?:[.,]\d+)?)\s*(mm|inch|in\b|cm\b|")/gi), (m) => ({
    value: Number(m[1].replace(',', '.')),
    unit: m[2] === '"' ? 'in' : m[2].toLowerCase(),
  }))
  // A trailing denominator, range endpoint or scientific exponent is not a diameter.
  if (
    /\d\s*(?:\/|[-–—]|[eE][+-]?|to|bis|do)\s*\d+(?:[.,]\d+)?\s*(?:mm|cm|in|")|\d[.,]\d+[.,]\d+|\d\s+\d+\s*(?:mm|cm|in|")|[¼½¾⅛⅜⅝⅞]/i.test(
      q.replace(/\b1\.4301\b/g, 'inox'),
    )
  )
    dimensions.length = 0
  let field = Object.keys(catalog).find((k) => n.includes(norm(k)))
  const speed = /\b(rpm|speed|drehzahl\w*|obrot\w*|predkosc\w*|spindel\w*|spindle)\b/.test(n)
  if (!field)
    field = Object.keys(fieldTerms)
      .reverse()
      .find((k) => (!k.startsWith('spindle') || speed) && fieldTerms[k].test(n))
  return {
    q,
    n,
    machines: machines.length ? machines : selected ? [selected] : [],
    materials,
    operations,
    dimensions,
    field,
    rpm: speed || (operations.length > 0 && dimensions.length > 0),
  }
}
module.exports = { normalize, understand }
