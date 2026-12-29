module.exports = [
  'Sprawdź przelot wrzeciona TUS 325 i oblicz różnicę średnic dla pręta 28 mm.',
  'TUB 400 — oblicz różnicę między przelotem wrzeciona a średnicą pręta 45 mm.',
  'Oblicz różnicę między przelotem wrzeciona TUB 600 a wałkiem 72 mm.',
  'TUS 325 — oblicz prędkość skrawania dla średnicy 40 mm przy maksymalnych obrotach wrzeciona.',
  'TUB 400 — oblicz prędkość skrawania dla średnicy 80 mm przy minimalnych obrotach wrzeciona.',
  'TUB 600 — oblicz, jaki procent średnicy toczenia nad łożem stanowi półfabrykat o średnicy 450 mm.',
  'TUS 325 — oblicz, ile zostanie po odjęciu 65 mm od szerokości łoża.',
  'TUB 400 — oblicz pozostały przesuw poprzeczny po przejechaniu 95 mm.',
  'TUB 600 — oblicz różnicę między przesuwem sanek narzędziowych a 48 mm.',
  'TUS 325 — oblicz różnicę między wysokością kłów a promieniem 76 mm.',
  ...[
    'C45 CNMG 60',
    'C45 DCMT 85',
    'C45 HSS 30',
    'C45 HSS 42',
    '42CrMo4 CNMG 65',
    '42CrMo4 DCMT 90',
    'S235JR CNMG 75',
    'S235JR DCMT 80',
    '1.4301 DCMT 52',
    'Al6061 DCMT 100',
  ].map((row, i) => {
    const [m, t, d] = row.split(' ')
    return (
      'TUB 660 — toczenie ' +
      (i % 2 || i === 8 ? 'wykańczające' : 'zgrubne') +
      ' materiału ' +
      m +
      ', narzędzie ' +
      t +
      ', średnica ' +
      d +
      ' mm. Oblicz obroty, posuw i czas jednego przejścia o długości ' +
      (60 + i * 10) +
      ' mm.'
    )
  }),
  'Sprawdź w internecie, ile milimetrów ma cal, a następnie oblicz skok gwintu 16 TPI w mm.',
  'Sprawdź w internecie, ile milimetrów ma cal, a następnie oblicz średnicę wałka 3,25 cala w mm.',
  'Wyszukaj w sieci, ile milimetrów ma stopa, a następnie oblicz długość pręta o długości 4 stóp w mm.',
  'Sprawdź w internecie, ile dokładnie milimetrów ma cal, a następnie oblicz przesuw 2,75 cala w mm.',
  'Sprawdź w internecie, ile watów ma anglosaski koń mechaniczny (hp), a następnie oblicz moc silnika 6 hp w W.',
  'Wyszukaj w sieci, ile milimetrów ma cal, a następnie oblicz skok gwintu 32 TPI w mm.',
  'Sprawdź w internecie, ile kilogramów ma funt, a następnie oblicz masę uchwytu ważącego 240 funtów w kg.',
  'Sprawdź w internecie, ile milimetrów ma cal, a następnie oblicz różnicę między 2 calami a 48 mm w mm.',
  'Wyszukaj w sieci, ile metrów ma stopa, a następnie oblicz długość 12 stóp materiału w m.',
  'Sprawdź w internecie, ile kilogramów ma tona metryczna, a następnie oblicz masę tokarki ważącej 2,4 tony w kg.',
]
