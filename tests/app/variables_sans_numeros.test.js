// fixture: analyse-decoupee
// Variables de mesure sans numéros de mesure sur la table (#409) : mesures
// lues sur les barres relevées par la découpe ; marque posée sur la barre
// de mesure (cercle) comptée dans la mesure qui commence
const { AObjet } = await T.imp('AObjet')
const { Variables } = await T.imp('Variables')
const { Forme } = await T.imp('Forme')
const { Systeme } = await T.imp('Systeme')

T.test('{v-mesures} sans numéros de mesure : barres de la découpe', async () => {
  const s = Systeme.all[0]
  const nums = Forme.measureMarksOf(s)
  // (cercles posés un peu avant le début relevé des mesures 2 et 4, sur la barre)
  const lefts = [nums[1].left - 5, nums[3].left - 5]
  Forme.measureMarks.forEach(m => AObjet.remove(m.mark))
  T.eq(Forme.measureMarks.length, 0, 'aucun numéro de mesure')
  const cercles = []
  for ( const left of lefts ) cercles.push(await T.mark({type: 'cir', top: s.top + 20, left}))
  cercles.forEach(c => c.setVariable('fond'))
  const txt = await T.mark({type: 'txt', subtype: 'size2', content: '{fond-count} : {fond-mesures}', top: s.top + 400, left: 300})
  try {
    T.eq(cercles.map(c => Forme.measureOf(c)), [2, 4], 'mesures des cercles')
    T.eq(Variables.valueOf('fond-mesures'), 'mes. 2 et 4', '{fond-mesures}')
    T.eq(txt.contentSpan.textContent, '2 : mes. 2 et 4', 'dans le texte')
  } finally { [...cercles, txt].forEach(m => AObjet.remove(m)) }
})
