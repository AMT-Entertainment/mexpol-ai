const fs = require('node:fs')
const { check, read, write } = require('./store.cjs')
const { norm, resolve } = require('./search.cjs')
const { ops } = require('./seed.cjs')

const patterns = {
  spindle_rpm_min: /\b(min|minimum|minimal\w*|mindest\w*)\b/,
  spindle_rpm_max: /\b(max|maximum|maximal\w*|maksymal\w*|hochst\w*)\b/,
  motor_power:
    /motor power|power of (the )?(spindle|motor)|motorleistung|antriebsleistung|moc silnika|spindle power|spindelleistung/,
  max_tool_diameter: /tool diameter|werkzeugdurchmesser|srednic\w* narzedzia|tool dia\b/,
  coolant_pressure: /coolant pressure|kuhlmittel\w*druck|kss druck|cisnienie chlodziwa/,
  ...Object.fromEntries(
    ['x', 'y', 'z'].map((a) => [
      'travel_' + a,
      new RegExp(
        '\\b(' +
          a +
          ' (axis |achse )?(travel|verfahrweg|hub|przesuw)|(travel|verfahrweg|hub|przesuw) (osi |axis |achse )?' +
          a +
          ')\\b',
      ),
    ]),
  ),
}
function observations(page, materials) {
  const out = []
  for (const raw of page.text.split('\n')) {
    if (
      /\[[^\]]*(?:rpm|mm|bar|kw|pressure)[^\]]*\]|(?:\d)[.,]\d+[.,]\d+|\d\s+\d+|[-–—]\s*\d|\d\s*[/]\s*\d|±|%/i.test(
        raw,
      )
    )
      continue
    const n = norm(raw)
    const pairs = [
      ...raw.matchAll(
        /(\d+(?:[.,]\d+)?)\s*(rpm|u\s*\/\s*min|obr\s*\/\s*min|min[-⁻][1¹]|kw|mm|bar|m\/min|ft\/min)(?![\p{L}/])/giu,
      ),
    ]
    const record = { pageId: page.id, confidence: 0.93 }
    for (const pair of pairs) {
      const value = Number(pair[1].replace(',', '.')),
        unit = pair[2].toLowerCase()
      if (!Number.isFinite(value) || value < 0) continue
      if (['m/min', 'ft/min'].includes(unit) && pairs.length === 1) {
        const ids = resolve(
          raw,
          materials.map((m) => ({ ...m, aliases: [m.id, ...m.aliases] })),
        )
        const operations = resolve(
          raw,
          Object.entries(ops).map(([id, aliases]) => ({ id, name: id, aliases })),
        )
        if (
          ids.length === 1 &&
          operations.length === 1 &&
          /cutting speed|schnittgeschwindigkeit|skrawania|\bvc\b/.test(n)
        )
          out.push({ ...record, vc: value, operation: operations[0], material: ids[0], unit })
        continue
      }
      let field
      if (unit === 'kw') field = 'motor_power'
      else if (unit === 'bar') field = 'coolant_pressure'
      else if (unit === 'mm')
        field = ['travel_x', 'travel_y', 'travel_z', 'max_tool_diameter'].find((k) => patterns[k].test(n))
      else if (/spind|drehzahl|obrot|speed|rpm/.test(n) && !/feed|vorschub|motor|nozzle|pump/.test(n))
        field = ['spindle_rpm_min', 'spindle_rpm_max'].find((k) => patterns[k].test(n))
      if (!field || !patterns[field].test(n)) continue
      if (field === 'max_tool_diameter' && !patterns.spindle_rpm_max.test(n)) continue
      if (field.startsWith('spindle') && patterns.spindle_rpm_max.test(n) && patterns.spindle_rpm_min.test(n))
        continue
      out.push({ ...record, value, field, conflicting: pairs.length > 1 })
    }
  }
  return out
}
function confidenceLimit(page, item, materials) {
  const direct = observations(page, materials).find((x) =>
    item.field
      ? x.field === item.field && x.value === item.value
      : x.vc === item.vc &&
        x.unit === item.unit &&
        x.operation === item.operation &&
        x.material === item.material,
  )
  if (direct) return direct.conflicting ? 0.65 : 1
  // A model can also suggest table rows, alternate labels, or a label above a single cell.
  // These always need confirmation and never supply automatic limits.
  const k = item.field
  if (!Object.hasOwn(patterns, k) || !Number.isFinite(item.value)) return 0
  const lines = page.text.split('\n').filter((x) => x.trim())
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    if (/[-–—±%]|\[[^\]]+\]|\d[.,]\d+[.,]\d+/.test(raw)) continue
    const numbers = raw.match(/\d+(?:[.,]\d+)?/g) || []
    if (numbers.length !== 1 || Number(numbers[0].replace(',', '.')) !== item.value) continue
    const pair = /^\s*\d/.test(raw) && i > 0 ? lines[i - 1] + ' ' + raw : raw
    if (/\[[^\]]*(?:rpm|mm|bar|kw|pressure)[^\]]*\]|nozzle|spray|example|beispiel|przykład/i.test(pair))
      continue
    const n = norm(pair)
    if (
      k.startsWith('spindle') &&
      patterns[k].test(n) &&
      /spind|drehzahl|obrot|speed/.test(n) &&
      /rpm|u\s*\/\s*min|obr\s*\/\s*min/i.test(pair)
    )
      return 0.7
    if (k === 'coolant_pressure' && /coolant|kuhlmittel|chlodziw/.test(n) && /\bbar\b/.test(n)) return 0.7
    if (k === 'motor_power' && /motor|antrieb|silnik/.test(n) && /\bkw\b/.test(n)) return 0.7
    if (
      k === 'max_tool_diameter' &&
      patterns.spindle_rpm_max.test(n) &&
      /tool|werkzeug|narzedz/.test(n) &&
      /\bmm\b/.test(n)
    )
      return 0.7
    if (
      k.startsWith('travel_') &&
      new RegExp('\\b' + k.at(-1) + '\\b').test(n) &&
      /travel|weg|przesuw|stroke|hub|skok/.test(n) &&
      /\bmm\b/.test(n)
    )
      return 0.7
  }
  return 0
}
function metadata(machine, pages) {
  const labels = {
    name: /^(?:machine (?:name|model)|maschinenname|modell|model|nazwa maszyny)\s*[:=]\s*(.+)$/i,
    manufacturer: /^(?:manufacturer|hersteller|producent)\s*[:=]\s*(.+)$/i,
    type: /^(?:machine type|maschinentyp|typ maszyny)\s*[:=]\s*(.+)$/i,
  }
  for (const [key, re] of Object.entries(labels)) {
    if (machine[key]?.trim()) continue
    for (const line of pages.flatMap((c) => c.text.split('\n'))) {
      const text = line.trim().match(re)?.[1]?.trim()
      if (text && text.length < 100 && !/[\[\]<>]/.test(text)) {
        machine[key] = text
        break
      }
    }
  }
}
function drafts(s) {
  return read(s.file('machine-drafts.json'), [])
}
function saveDraft(s, draft, id = draft.machine.id) {
  s.guard()
  const other = drafts(s).filter((d) => d.machine.id !== id)
  if (draft) other.push(draft)
  write(s.file('machine-drafts.json'), other)
}
function unlinked(s) {
  const used = new Set(
    [
      ...s.db.files,
      ...drafts(s).flatMap((d) => d.files),
      ...(s.db.removedSources || []).map((hash) => ({ hash })),
    ].map((f) => f.hash),
  )
  const files = s.file('files')
  if (!fs.existsSync(files)) return []
  const out = []
  for (const hash of fs.readdirSync(files)) {
    if (!/^[a-f0-9]{64}$/.test(hash) || used.has(hash)) continue
    const path = s.file('files/' + hash),
      info = fs.lstatSync(path)
    if (!info.isFile() || info.size > 64 * 1024 ** 2) continue
    const head = Buffer.alloc(5),
      fd = fs.openSync(path, 'r')
    try {
      fs.readSync(fd, head)
    } finally {
      fs.closeSync(fd)
    }
    if (head.toString() === '%PDF-')
      out.push({ hash, name: 'PDF-' + hash.slice(0, 7) + '.pdf', size: Math.ceil(info.size / 1024) })
  }
  return out
}
function reopen(s, hash) {
  const doc = unlinked(s).find((x) => x.hash === hash)
  check(doc, 'notFound')
  return { ...doc, data: fs.readFileSync(s.file('files/' + hash)) }
}
module.exports = { observations, confidenceLimit, metadata, saveDraft, drafts, unlinked, reopen }
