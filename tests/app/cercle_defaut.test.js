// Cercle (#442, #443) : trait visible par défaut, épaisseur 3 ; texte au
// centre exact du cercle
const { AObjet } = await T.imp('AObjet')
const { Preferences } = await T.imp('Preferences')
const { PreferencesAppData } = await T.imp('Preferences_AppData')

T.test('cercle par défaut : trait visible, 3 px (#442)', async () => {
  T.eq(PreferencesAppData.border_circle.default, 3, 'épaisseur par défaut : 3')
  const m = await T.mark({type: 'cir', top: 600, left: 400})
  try {
    AObjet.deselectAll()
    const cs = getComputedStyle(m.obj)
    T.eq(cs.borderTopWidth, `${Number(Preferences.get('border_circle'))}px`, 'épaisseur de la préférence')
    T.ok(m.border.intensity > 20, `trait visible (intensité ${m.border.intensity})`)
  } finally { AObjet.remove(m) }
})

T.test('intensité 0 enregistrée pour les cercles : remise à la valeur par défaut (#442)', async () => {
  const saved = Preferences.appDefaults.intensity_circle
  try {
    await T.invoke('app:setDefault', {key: 'intensity_circle', value: 0})
    await Preferences.loadAppPrefs()
    T.eq(Preferences.appDefaults.intensity_circle, '', 'intensité par défaut')
    T.eq((await T.invoke('app:getDefaults')).intensity_circle, '', 'enregistrée')
  } finally { await T.invoke('app:setDefault', {key: 'intensity_circle', value: saved ?? ''}) ; await Preferences.loadAppPrefs() }
})

T.test('texte du cercle : visible, au centre exact (#443)', async () => {
  const m = await T.mark({type: 'cir', content: 'A', top: 600, left: 400})
  try {
    AObjet.deselectAll()
    T.eq(m.contentSpan.textContent, 'A', 'texte')
    T.ok(m.contentSpan.getClientRects().length > 0 && getComputedStyle(m.contentSpan).display != 'none', 'visible')
    const r = m.obj.getBoundingClientRect()
    const range = document.createRange() ; range.selectNodeContents(m.contentSpan)
    const g = range.getBoundingClientRect()
    T.ok(Math.abs((g.left + g.right) / 2 - (r.left + r.right) / 2) <= 1, 'centré horizontalement')
    T.ok(Math.abs((g.top + g.bottom) / 2 - (r.top + r.bottom) / 2) <= 2, 'centré verticalement')
  } finally { AObjet.remove(m) }
})
