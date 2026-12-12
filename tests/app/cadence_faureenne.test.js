// Cadence fauréenne : V par défaut, pas I
const { AObjet } = await T.imp('AObjet')
const { CADENCES } = await T.imp('Constants')

T.test('cadence fauréenne : « V »', async () => {
  T.eq(CADENCES.fau.autocontent, 'V', 'contenu automatique : V')
  const m = await T.mark({type: 'cad', subtype: 'fau', content: CADENCES.fau.autocontent, top: 600, left: 300})
  try { T.ok(m.contentSpan.textContent.includes('V'), 'affichée : V') } finally { AObjet.remove(m) }
})
