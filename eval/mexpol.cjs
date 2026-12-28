const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path')
const { Application } = require('../core/application.cjs')
const cases = [
  ['What is the center height of the TUS 325?', '165 mm'],
  ['Wie groß ist die Spindelbohrung der TUS 325?', '32 mm'],
  ['TUS 325 – jaka jest moc silnika?', '2,2 kW'],
  ['What is the maximum spindle speed on the TUS325?', '2200 rpm'],
  ['How wide is the bed on the TUS 325?', '200 mm'],
  ['TUS 325 – wie viele Vorschübe gibt es?', '48'],
  ['TUS 325 – jaki jest skok tulei konika?', '100 mm'],
  ['What are the available distances between centres on a TUS 325?', '500 / 750 / 1000 mm'],
  ['Wie groß ist der Oberschlittenweg der TUS 325?', '95 mm'],
  ['What is the swing over the cross slide for TUS 325?', '190 mm'],
  ['What is the spindle bore of the TUB 400?', '52 mm'],
  ['Wie hoch ist die Hauptmotorleistung der TUB 400?', '7,5 kW'],
  ['What is the minimum spindle speed for the TUB 400?', '18 rpm'],
  ['TUB 400 – jaka jest średnica nad łożem?', '400 mm'],
  ['How far is the cross slide travel on TUB-400?', '235 mm'],
  ['TUB 400 – welcher Pinolendurchmesser ist angegeben?', '50 mm'],
  ['TUB 400 – jaki jest rozstaw kłów?', '750 / 1000 / 1500 mm'],
  ['What speed ranges does the TUB400 have?', '18–98 / 48–265 / 144–790 / 385–2120 rpm'],
  ['Wie breit ist das Bett der TUB 400?', '320 mm'],
  ['How many feeds are listed for TUB 400?', '80'],
  ['What main motor power options does TUB 600 offer?', '11 / 15 kW'],
  ['Wie groß ist der Pinolenhub der TUB 600?', '230 mm'],
  ['Jaki jest przelot wrzeciona TUB 600?', '80 mm'],
  ['How much swing over the bed does TUB 600 have?', '600 mm'],
  ['TUB 600 – what is the quill diameter?', '90 mm'],
  ['TUB 600 – wie hoch ist die Spitzenhöhe?', '300 mm'],
  ['TUB 600 – ile jest posuwów?', '120'],
  ['What is the top slide travel of the TUB 600?', '130 mm'],
  ['Welche Drehzahlbereiche hat die TUB 600?', '20–100 / 80–400 / 400–2000 rpm'],
  ['What is the swing over the cross slide on TUB 600?', '400 mm'],
]
const languages = 'edpeedpede' + 'edepedpede' + 'edpeedpede'
async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mex-catalog-'))
  try {
    const s = new Application(dir)
    s.touch()
    require('../test/legacy.cjs').load(s)
    const rows = []
    for (const [i, [question, expected]] of cases.entries()) {
      s.p.lang = { e: 'en', d: 'de', p: 'pl' }[languages[i]]
      const model = ['TUS 325', 'TUB 400', 'TUB 600'][Math.floor(i / 10)]
      const { answer: a } = await s.command('ask', { question })
      const correct =
        a.catalog?.model === model &&
        a.headline.split(' · ').at(-1) === expected &&
        !a.sample &&
        a.catalog.url.endsWith(model.toLowerCase().replace(' ', '-'))
      rows.push({ question, expected, actual: a.headline, pass: !!correct, url: a.catalog?.url })
      if (!correct) console.log(question, expected, a.headline)
    }
    const score = rows.filter((r) => r.pass).length
    console.log(score + '/' + rows.length)
    const report = [
      '# Mexpol catalog checks',
      '',
      score +
        ' of ' +
        rows.length +
        ' passed. Each question was sent through the app’s ask command in a disposable store with demo machines present. The check requires the correct model, exact displayed value and unit, and the matching Mexpol product URL. These checks cover catalog retrieval, not live model accuracy, speech recognition or individual machine configurations.',
      '',
      '| Question | Expected | App response | Result |',
      '|---|---|---|---|',
      ...rows.map(
        (r) =>
          '| ' +
          r.question +
          ' | ' +
          r.expected +
          ' | ' +
          r.actual +
          ' | [' +
          (r.pass ? 'Pass' : 'Fail') +
          '](' +
          r.url +
          ') |',
      ),
    ]
    fs.writeFileSync(path.join(__dirname, 'mexpol-results.md'), report.join('\n') + '\n')
    if (score !== cases.length) process.exitCode = 1
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
run()
