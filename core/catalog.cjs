const { norm } = require('./search.cjs')
const models = ['TUS 325', 'TUB 400', 'TUB 600']
// Values in model order, taken from the respective Mexpol technical tables.
const fields = [
  [
    /centre height|center height|spitzenhohe|wysokosc\w* klow/,
    'Centre height',
    'Spitzenhöhe',
    'Wysokość kłów',
    'mm',
    165,
    200,
    300,
  ],
  [
    /bed swing|over (the )?bed|uber (dem )?bett|nad lozem/,
    'Swing over bed',
    'Umlaufdurchmesser über Bett',
    'Średnica nad łożem',
    'mm',
    325,
    400,
    600,
  ],
  [
    /over (the )?(cross|slide)|uber (dem )?planschlitten|nad suportem/,
    'Swing over cross slide',
    'Durchmesser über Planschlitten',
    'Średnica nad suportem',
    'mm',
    190,
    235,
    400,
  ],
  [
    /bed width|wide.*bed|width.*bed|bettbreite|breit.*bett|szerok.*loz/,
    'Bed width',
    'Bettbreite',
    'Szerokość łoża',
    'mm',
    200,
    320,
    400,
  ],
  [
    /between (the )?cent|zwischen den spitzen|spitzenweite|rozstaw klow/,
    'Distances between centres',
    'Spitzenweiten',
    'Rozstaw kłów',
    'mm',
    '500 / 750 / 1000',
    '750 / 1000 / 1500',
    '1000 / 1500 / 2000 / 3000 / 4000 / 5000',
  ],
  [
    /spindle (through )?bore|bore.*spindle|spindelbohrung|przelot\w* wrzeciona/,
    'Spindle bore',
    'Spindelbohrung',
    'Przelot wrzeciona',
    'mm',
    32,
    52,
    80,
  ],
  [
    /motor power|power.*motor|motorleistung|moc silnika/,
    'Main motor power',
    'Hauptmotorleistung',
    'Moc silnika',
    'kW',
    2.2,
    7.5,
    '11 / 15',
  ],
  [
    /feed(s| settings| rates)|vorschube|posuwow/,
    'Number of feeds',
    'Anzahl der Vorschübe',
    'Liczba posuwów',
    '',
    48,
    80,
    120,
  ],
  [
    /cross.slide travel|travel.*cross.slide|querschlittenweg|planschlittenverfahrweg|przesuw\w* poprzeczn\w*/,
    'Cross slide travel',
    'Querschlittenweg',
    'Przesuw poprzeczny',
    'mm',
    150,
    235,
    315,
  ],
  [
    /top.slide travel|compound slide travel|oberschlitten|przesuw\w* sanek/,
    'Top slide travel',
    'Oberschlittenweg',
    'Przesuw sanek',
    'mm',
    95,
    110,
    130,
  ],
  [
    /quill diameter|diameter.*quill|pinolendurchmesser|srednica tulei/,
    'Quill diameter',
    'Pinolendurchmesser',
    'Średnica tulei',
    'mm',
    40,
    50,
    90,
  ],
  [
    /quill (stroke|travel)|pinolenhub|skok tulei/,
    'Quill stroke',
    'Pinolenhub',
    'Skok tulei',
    'mm',
    100,
    100,
    230,
  ],
  [
    /speed ranges|drehzahlbereiche|zakresy obrotow/,
    'Spindle ranges',
    'Drehzahlbereiche',
    'Zakresy obrotów',
    'rpm',
    '85–405 / 470–2200',
    '18–98 / 48–265 / 144–790 / 385–2120',
    '20–100 / 80–400 / 400–2000',
  ],
  [
    /(max\w*|highest|hochst\w*|maks\w*).*(speed|rpm|drehzahl|obrot)/,
    'Maximum spindle speed',
    'Maximale Drehzahl',
    'Maksymalne obroty',
    'rpm',
    2200,
    2120,
    2000,
  ],
  [
    /(min\w*|lowest|niedrig\w*).*(speed|rpm|drehzahl|obrot)/,
    'Minimum spindle speed',
    'Minimale Drehzahl',
    'Minimalne obroty',
    'rpm',
    85,
    18,
    20,
  ],

  [
    /^(?!.*(?:przelot|bore|bed swing|quill|pinolen|tulei|over|uber|nad |tool|werkzeug)).*(?:diameter|durchmesser|srednica)/,
    'Diameter',
    'Durchmesser',
    'Średnica',
    'mm',
  ],
  [/length|lange|dlugosc/, 'Length', 'Länge', 'Długość', 'mm'],
  ...['x', 'y', 'z'].map((axis) => [
    new RegExp('(?:travel|verfahrweg|przesuw) ' + axis + '|' + axis + ' (?:axis |)travel'),
    'Travel ' + axis,
    'Verfahrweg ' + axis,
    'Przesuw ' + axis,
    'mm',
  ]),
]
const data = require('./demos.json')
const keys = {
  6: 'motor_power',
  13: 'spindle_rpm_max',
  14: 'spindle_rpm_min',
  17: 'travel_x',
  18: 'travel_y',
  19: 'travel_z',
}
function demos(lang) {
  return data.map(({ name, family, url, values }) => {
    const index = models.indexOf(name)
    return {
      id: 'demo:' + name,
      name,
      family,
      url,
      specs: fields.flatMap((f, i) => {
        const value = index >= 0 ? f[5 + index] : values[i]
        return value == null
          ? []
          : [{ attr: i, key: keys[i], label: f[{ en: 1, de: 2, pl: 3 }[lang] || 1], unit: f[4], value }]
      }),
    }
  })
}
const aliases = data
  .filter((x) => /\d/.test(x.name) || x.name === 'KND-HD')
  .flatMap((x) =>
    x.name.split(' / ').map((name) => {
      const code =
        name === 'KND-HD'
          ? 'knd *hd'
          : norm(name.replace(/ Hanka| Maryna| Giewont/, ''))
              .replace(/ /g, '')
              .replace(/([a-z]+|\d+)/g, '$1 ')
              .trim()
              .replaceAll(' ', ' *')
      return { name: x.name, re: new RegExp('\\b' + code + '\\b') }
    }),
  )
function lookup(q, lang, prev, hasMachine = () => false) {
  const n = norm(q)
    .replace(/\bt u ([bs])\b/g, 'tu$1')
    .replace(/(\d) (mn|mt|m|rd|c|t|tm|th)\b/g, '$1$2')
  const codes = [...new Map(aliases.filter((a) => a.re.test(n)).map((a) => [a.name, a])).values()]
  const hits = fields.flatMap(([p], i) => (p.test(n) ? [i] : []))
  if (!codes.length && (!prev || !hits.length || /\b(tba|tub|tus|cu)\b/.test(n)))
    return /\b(tub|tus) *\d/.test(n) ? { missing: true } : undefined
  const model = codes[0]?.name || prev.model
  const compact = (x) => norm(x).replaceAll(' ', '')
  if (hasMachine(model)) return
  if (codes.length > 1 || /\b(calculate|berechne|oblicz|cutting|bohren|drilling|rpm at)\b/.test(n))
    return { missing: true }
  const demo = demos(lang).find((d) => d.name === model)
  if (!demo) return
  const attr =
    hits.length === 1
      ? hits[0]
      : hits.length === 0 && prev && /^(and|und|a |what about)/.test(n)
        ? prev.attr
        : -1
  const spec = demo.specs.find((s) => s.attr === attr)
  if (!spec) {
    if (
      !hits.length &&
      (/\b(overview|specs|specifications|daten|dane|tell me about)\b/.test(n) ||
        compact(n) === compact(model))
    )
      return {
        model,
        url: demo.url,
        label: demo.family,
        display: demo.specs
          .slice(0, 4)
          .map((s) => s.label + ' ' + s.value + ' ' + s.unit)
          .join(' · '),
        unit: '',
      }
    return { missing: true }
  }
  return { ...spec, model, url: demo.url, display: spec.value.toLocaleString(lang, { useGrouping: false }) }
}
module.exports = { lookup, demos }
