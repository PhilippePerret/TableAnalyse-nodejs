// Liens vers des mesures dans les textes (#522) : « {m12} », « {m3-5} »
// seulement (« {mesure(1)} » : note de texte 1, #465) ; clic : la mesure
const { AObjet } = await T.imp('AObjet')
const { Forme } = await T.imp('Forme')
const { Variables } = await T.imp('Variables')

const links = m => [...m.contentSpan.querySelectorAll('span.goto-measure')].map(s => [s.dataset.measure, s.textContent])

T.test('texte : liens vers des mesures, texte « mes. … »', async () => {
  const m = await T.mark({type: 'txt', subtype: 'size2', content: '= {m12} ; {m20-24}', top: 600, left: 300})
  try {
    const ref = n => Variables.refText('measure', n, String(n).includes('-'))
    T.eq(links(m), [['12', ref('12')], ['20', ref('20-24')]], 'deux liens')
    T.no(m.contentSpan.textContent.includes('{'), 'balises remplacées')
    T.eq(getComputedStyle(m.contentSpan.querySelector('span.goto-measure')).cursor, 'pointer', 'curseur main')
    T.eq(m.content, '= {m12} ; {m20-24}', 'texte de la marque inchangé')
  } finally { AObjet.remove(m) }
})

T.test('clic sur le lien : la mesure', async () => {
  const m = await T.mark({type: 'txt', subtype: 'size2', content: 'Voir {m20}', top: 600, left: 300})
  try {
    Forme.gotoMeasureNumber(20) ; const expected = scrollY
    window.scrollTo(0, 0)
    const link = m.contentSpan.querySelector('span.goto-measure')
    link.click()
    await T.until(() => scrollY == expected, 'mesure 20')
  } finally { AObjet.remove(m) }
})

T.test('texte long : lien ; référence par nom de marque inchangée', async () => {
  const m = await T.mark({type: 'txt', subtype: 'long', content: 'Reprise {m12}.', top: 800, left: 300, width: 400})
  const n = await T.mark({type: 'txt', subtype: 'size2', content: '{mesure(inconnue522)} {mesure(7)}', top: 900, left: 300})
  try {
    T.eq(links(m).map(l => l[0]), ['12'], 'lien dans un texte long')
    T.eq(n.contentSpan.querySelectorAll('span.goto-measure').length, 0, '« {mesure(…)} » : aucun lien')
  } finally { [m, n].forEach(x => AObjet.remove(x)) }
})
