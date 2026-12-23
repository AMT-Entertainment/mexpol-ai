const materials = [
  {
    id: 'inox',
    name: '1.4301',
    aliases: [
      'stainless steel',
      'stainless',
      'Edelstahl',
      'stal nierdzewna',
      'nierdzewna',
      'inox',
      '1.4301',
      'AISI 304',
    ],
  },
  { id: 'al', name: 'Aluminium', aliases: ['aluminium', 'aluminum', 'aluminiowy', 'aluminiumlegierung'] },
  { id: 'steel', name: 'S235', aliases: ['steel', 'Stahl', 'stal', 'S235'] },
  { id: 'brass', name: 'CuZn', aliases: ['brass', 'Messing', 'mosiądz', 'CuZn'] },
]
const catalog = {
  spindle_rpm_min: 'rpm',
  spindle_rpm_max: 'rpm',
  max_tool_diameter: 'mm',
  coolant_pressure: 'bar',
  travel_x: 'mm',
  travel_y: 'mm',
  motor_power: 'kW',
  travel_z: 'mm',
}
const ops = {
  drilling: ['drilling', 'drill', 'Bohrer', 'bohren', 'wiercenie', 'wiertło', 'wiertła', 'Bohrung'],
  milling: ['milling', 'mill', 'fräsen', 'fräser', 'frezowanie', 'frez'],
  turning: ['turning', 'drehen', 'toczenie'],
}
function seed() {
  const machines = [],
    files = [],
    qa = [],
    sheets = {}
  for (const [i, name] of ['TBA', 'TUB'].entries()) {
    const id = name.toLowerCase(),
      source = { file: 'DEMO-' + name + '.txt', page: 1 }
    const values = i ? [90, 4500, 25, null, 760, 450, 9, null] : [40, 3000, 32, null, 600, 300, 7.5, null]
    const fields = Object.fromEntries(
      Object.entries(catalog).map(([k, unit], j) => [
        k,
        {
          value: values[j],
          unit,
          status: j === 3 ? 'ignored' : j === 7 ? 'deferred' : 'known',
          confidence: 1,
          source,
        },
      ]),
    )
    const rows = materials.flatMap((m, j) =>
      ['drilling', 'milling'].map((operation, k) => ({
        material: m.id,
        operation,
        vc: [20, 90, 35, 60][j] + i * 5 + k * 10,
        unit: 'm/min',
        source,
      })),
    )
    machines.push({
      id,
      name,
      manufacturer: 'Mexpol DEMO',
      type: 'CNC',
      aliases: [name.split('').join(' ')],
      fields,
      rows,
      notes: [],
      sample: true,
    })
    const sheet =
      'DEMO · ' +
      name +
      '\nCoolant / Kühlmittel / Chłodziwo · INOX → C' +
      (i + 1) +
      '\nSupervisor / Aufsicht / Przełożony → ' +
      (i ? 'Beta' : 'Alpha')
    sheets[id] = { text: sheet, history: [] }
    const answers = [
      ['What is the station code?', 'Wie lautet der Stationscode?', 'Jaki jest kod stacji?', name + '-D'],
      ['Which fixture?', 'Welche Vorrichtung?', 'Jaki uchwyt?', i ? 'FX-B' : 'FX-A'],
      ['Tool cabinet?', 'Werkzeugschrank?', 'Szafa narzędziowa?', i ? 'B' : 'A'],
      ['Which checklist?', 'Welche Checkliste?', 'Która lista kontrolna?', name + '-QA'],
      ['Where is the manual?', 'Wo ist das Handbuch?', 'Gdzie jest instrukcja?', name + ' / PDF'],
    ]
    for (const [en, de, pl, answer] of answers)
      qa.push({
        id: id + qa.length,
        machine: id,
        questions: { en, de, pl },
        answer,
        approver: 'DEMO',
        date: '2026-01-01',
        sample: true,
      })
    for (const [j, text] of [
      Object.entries(fields)
        .filter(([, v]) => v.status === 'known')
        .map(([k, f]) => k + ' ' + f.value + ' ' + f.unit)
        .join('\n') +
        '\n' +
        rows.map((r) => [r.material, r.operation, r.vc, r.unit].join(' ')).join('\n'),
      'Lubrication Schmierung Smarowanie · ' +
        (i ? 'LUB-B' : 'LUB-A') +
        '\nFilter cartridge Filterpatrone Wkład filtra · ' +
        (i ? 'BLUE' : 'GREEN') +
        '\nMaintenance Wartung Konserwacja · ' +
        (i ? 'Service B' : 'Service A'),
    ].entries()) {
      files.push({
        id: id + '-file-' + j,
        name: j ? 'DEMO-' + name + '-service.txt' : source.file,
        scope: [id],
        trust: j ? 'internal' : 'official',
        lang: 'en',
        sample: true,
        chunks: [{ id: id + '-page-' + j, page: 1, text: 'DEMO ' + name + '\n' + text }],
      })
    }
  }
  return { machines, files, qa, sheets, materials: structuredClone(materials) }
}
module.exports = { seed, materials, catalog, ops }
