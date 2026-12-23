const plates = require('./plates.json')
const { norm } = require('./search.cjs')
const parts = [
  'Headstock,Spindelstock,Wrzeciennik',
  'Feed gearbox,Vorschubkasten,Skrzynka posuwów',
  'Apron,Schlosskasten,Skrzynka suportowa',
  'Cross slide,Planschlitten,Suport poprzeczny',
  'Compound slide,Top slide,Oberschlitten,Sanki narzędziowe',
  'Tailstock,Reitstock,Konik',
]
const big = 'TUS 800/1000/1250',
  medium = 'TUB 660/760/860',
  small = 'TUS 400/500/580',
  shared = 'TUS / TUB',
  a = 'TUS 325',
  b = 'TUB 400',
  c = 'TUB 600'
// Group 32's URL says TUB, but its source page explicitly identifies TUS.
const groups = [
  a,
  b,
  'TUB 660',
  small,
  'TUB 760',
  c,
  'TUS 500T',
  'TUS 630RD/730RD',
  'TUB 860',
  big,
  b,
  shared,
  big,
  a,
  b,
  shared,
  big,
  a,
  b,
  'TUB 600 + TUS 500T/630/730',
  medium,
  shared,
  big,
  a,
  b,
  small,
  c,
  medium,
  big,
  b,
  shared,
  medium,
  big,
  'TUS CNC',
]
const library = groups.map((group, i) => {
  const id = 'zmm-' + i
  const images = plates.filter((p) => p.id.startsWith(id + '-'))
  const components = parts[[10, 13, 17, 23, 29, 34].findIndex((x) => i < x)].split(',')
  const models = group.split(' + ').flatMap((g) =>
    g
      .slice(4)
      .split('/')
      .map((x) => g.slice(0, 4) + x),
  )
  const title = group + ' · ' + components[0]
  return {
    id,
    name: 'ZMM ' + id.slice(4),
    title,
    source: images[0].source,
    builtin: true,
    scope: [],
    pages: images.length,
    images,
    models,
    components,
    tags: [...components, ...(group === shared ? [] : models.flatMap((m) => [m, m.replace(' ', '')]))].join(
      ', ',
    ),
  }
})
function matching(n, all) {
  const codes = [...n.matchAll(/\b(tub|tus) *(\d+)(?: *(mn|rd|c|t)\b|([a-z]*)\b)/g)].map(
    (m) => m[1] + m[2] + (m[3] || m[4]),
  )
  const part = library.filter((f) => f.components.some((c) => n.includes(' ' + norm(c) + ' ')))
  return library.filter((f) => {
    if (part.length && !part.includes(f)) return false
    if (codes.length) return codes.some((code) => f.models.some((m) => norm(m).replace(' ', '') === code))
    return all || part.length || n.includes(' ' + norm(f.name) + ' ') || n.includes(' ' + norm(f.title) + ' ')
  })
}
module.exports = { library, matching }
