const fs = require('node:fs'),
  path = require('node:path')
const lock = require('../package-lock.json')
const rows = [],
  texts = new Map()
for (const [dir, entry] of Object.entries(lock.packages)) {
  if (!dir || !fs.existsSync(dir)) continue
  const name = entry.name || dir.split('node_modules/').at(-1)
  rows.push([name, entry.version, entry.license || 'See package notices'].join('  '))
  for (const f of fs
    .readdirSync(dir)
    .filter((x) => /^(licen[cs]e|notice|copying|copyright)([-.].*)?$/i.test(x))) {
    const file = path.join(dir, f)
    if (!fs.statSync(file).isFile()) continue
    const text = fs.readFileSync(file, 'utf8').replace(/[ \t\r]+$/gm, '').trim()
    if (!text || text.includes('\0')) continue
    if (!texts.has(text)) texts.set(text, [])
    texts.get(text).push(name + ' ' + entry.version + ' / ' + f)
  }
}
const header = [
  'Mexpol AI • Local build dependency notices',
  'The inventory includes tools used during development and installed packages for this platform.',
  'See SBOM.cdx.json and package-lock.json for versions. Some packages have platform-specific alternatives.',
  'Inter Variable (SIL Open Font License 1.1) is bundled through @fontsource-variable/inter.',
  'The optional Xenova/whisper-tiny model card lists Apache-2.0. The model is downloaded separately.',
  'https://huggingface.co/Xenova/whisper-tiny',
  'See accompanying Chromium notices for the Electron runtime.',
  '',
]
fs.writeFileSync(
  'THIRD_PARTY_LICENSES',
  [
    ...header,
    ...rows.sort(),
    ...[...texts].flatMap(([text, packages]) => ['', '----', ...packages, '', text]),
  ].join('\n') + '\n',
)
