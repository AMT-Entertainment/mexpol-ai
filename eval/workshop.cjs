const { converse } = require('../core/conversation.cjs')
const cases = [
  [
    'Jak ustawić gwint calowy 19 zw./cal na TUB 660? Podaj dźwignie i koła zmianowe.',
    'Brak dokładnego',
    false,
  ],
  ['Jak ustawić gwint metryczny MM na TUB 660?', 'wartość', false],
  ['Jak ustawić gwint DP na TUB 660?', 'wartość', false],
  ['Jak ustawić gwint calowy 19/1 na TUB 660? Podaj dźwignie i koła zmianowe.', 'Brak dokładnego', false],
  ['Jak ustawić posuw poprzeczny na TUB 660?', 'wartość', false],
  ['Jak ustawić gwint metryczny na TUB 760?', 'Brak tabliczki', false],
  ['Jak ustawić gwint 27/1 na TUB 660?', 'Podaj typ', false],
  ['Jakie gwinty można toczyć na TUB 660?', 'metryczny.*calowy.*modułowy.*DP', false],
  ['jak ustawic gwint 12 metryczny', '12 mm', true],
  [
    'Jaka jest wartość posuwu wzdłużnego przy sekcji 2, wiersz C, kolumna 3 na TUB 660?',
    '1,2 mm.*4x C3',
    false,
  ],
  ['Jakie koła zmianowe ustawić do gwintu modułowego na TUB 660?', '68/60', false],
  [
    'Jaka jest dokładna nastawa dla gwintu metrycznego 1.5 mm na TUB 660?',
    '1,5 mm.*1x B5.*30-45-81-91',
    false,
  ],
  ['Jakie są ustawienia dla posuwu wzdłużnego 0,3 mm/obr na TUB 660?', '1x C3.*4x A3', false],
  ['Jaki jest wiersz i kolumna dla gwintu 1.5 mm?', '1x B5', true],
  ['Pokaż tabliczkę nastaw CSV', 'metryczny.*DP', true],
  ['Podaj parametry z KART-PARAM-005 v1.', 'Brak zgodnej karty', false],
  ['Jakie parametry wykańczania HSS dla C45?', 'HSS.*35 m/min.*0.05 mm/rev', false],
  ['Jakie parametry zgrubnego toczenia węglikiem C45?', 'CNMG.*150 m/min', false],
  [
    'Podaj całą tabelę parametrów skrawania dla C45 przy toczeniu (wszystkie cztery wiersze).',
    '150 m/min.*220 m/min.*25 m/min.*35 m/min',
    false,
  ],
  [
    'Oblicz obroty i posuw dla toczenia zgrubnego fi 50 z C45 na TUB 660.',
    '954.93 rpm.*238.73 mm/min.*159.15 rpm.*31.83 mm/min',
    false,
  ],
  [
    'Jakie parametry obróbki C45 na TUB 660? Podaj konkretne wartości.',
    '150 m/min.*220 m/min.*25 m/min.*35 m/min',
    false,
  ],
  ['Jakie parametry zgrubnego toczenia C45?', '150 m/min.*25 m/min', false],
]
async function main() {
  let pass = 0
  for (const [question, expected, selected] of cases) {
    const s = {
      p: { lang: 'pl', providers: [], roles: {}, local: true },
      emit() {},
      db: { machines: [], materials: [], files: [], verified: [], sheets: {} },
    }
    const a = await converse(s, { question, machine: selected ? 'demo:TUB 660' : '' }).catch((e) => ({
      headline: 'ERROR ' + e.message,
    }))
    if (
      new RegExp(
        expected
          .replace(/(\d),(?=\d)/g, '$1.')
          .replaceAll('.', '\\.')
          .replaceAll('\\.*', '.*'),
        'is',
      ).test(
        a.headline
          .replace(/(\d),(?=\d)/g, '$1.')
          .replaceAll('obr/min', 'rpm')
          .replaceAll('mm/obr', 'mm/rev'),
      )
    )
      pass++
    else console.log(question, a.headline.slice(0, 90))
  }
  console.log(pass + '/' + cases.length + ' archived prompts')
  if (pass !== cases.length) process.exitCode = 1
}
main()
