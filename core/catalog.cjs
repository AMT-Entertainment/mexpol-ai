const { norm } = require('./search.cjs')
const base =
  'https://sites.google.com/view/mexpol-info/ZMM-MEXPOL/konventionelle-stufenlose-drehzahlregelung/'
const models = ['TUS 325', 'TUB 400', 'TUB 600']
// Values in model order, taken from the respective Mexpol technical tables.
const fields = [
  [
    /centre height|center height|spitzenhohe|wysokosc klow/,
    'Centre height',
    'Spitzenhöhe',
    'Wysokość kłów',
    'mm',
    165,
    200,
    300,
  ],
  [
    /over (the )?bed|uber (dem )?bett|nad lozem/,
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
    /spindle (through )?bore|bore.*spindle|spindelbohrung|przelot wrzeciona/,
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
    /cross.slide travel|travel.*cross.slide|querschlittenweg|planschlittenverfahrweg|przesuw poprzeczny/,
    'Cross slide travel',
    'Querschlittenweg',
    'Przesuw poprzeczny',
    'mm',
    150,
    235,
    315,
  ],
  [
    /top.slide travel|compound slide travel|oberschlitten|przesuw sanek/,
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
]
function lookup(q, lang, prev) {
  const n = norm(q).replace(/\bt u ([bs])\b/g, 'tu$1')
  const codes = [...n.matchAll(/\b(tub|tus) *(\d{3,4})([a-z]*)\b/g)]
  const hits = fields.filter(([pattern]) => pattern.test(n))
  if (!codes.length && (!prev || !hits.length || /\b(tba|tub|tus)\b/.test(n))) return
  const code = codes[0]
  const model = code ? (code[1] + ' ' + code[2] + code[3]).toUpperCase() : prev.model
  const index = models.indexOf(model)
  const attr =
    hits.length === 1
      ? fields.indexOf(hits[0])
      : hits.length === 0 && prev && /^(and|und|a |what about)/.test(n)
        ? prev.attr
        : -1
  if (
    index < 0 ||
    codes.length > 1 ||
    attr < 0 ||
    /\b(cnc|calculate|berechne|oblicz|cutting|bohren|drilling|mm|rpm at)\b/.test(n)
  )
    return { missing: true }
  const row = fields[attr],
    value = row[5 + index]
  const display = typeof value === 'number' ? value.toLocaleString(lang, { useGrouping: false }) : value
  return {
    model,
    attr,
    value,
    unit: row[4],
    label: row[{ en: 1, de: 2, pl: 3 }[lang]],
    display,
    url: base + model.toLowerCase().replace(' ', '-'),
  }
}
module.exports = { lookup }
