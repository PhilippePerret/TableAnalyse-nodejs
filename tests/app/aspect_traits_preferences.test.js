// « Définir comme préférence » des traits (panneau « Aspect », #410) :
// intensité lue hors sélection ; préférence appliquée aux seules marques
// du même type sans valeur propre, sans question ; les marques éditées
// suivent la préférence ; champs inchangés
const { BorderEditor } = await T.imp('BorderEditor')
const { AObjet } = await T.imp('AObjet')
const { Preferences } = await T.imp('Preferences')

const P = () => document.querySelector('#border_editor')
const field = () => P().querySelector('.range-value')

T.test('cadence sélectionnée : intensité des traits visible, comme non sélectionnée', async () => {
  const cad = await T.mark({type: 'cad', content: 'I', top: 600, left: 400})
  try {
    AObjet.deselectAll()
    BorderEditor.open([cad]) ; const i0 = BorderEditor.intensity.value ; BorderEditor.close()
    AObjet.addToSelection(cad)
    BorderEditor.open([cad])
    T.ok(i0 > 50, `intensité visible (${i0})`)
    T.eq(BorderEditor.intensity.value, i0, 'sélectionnée : même intensité')
  } finally { BorderEditor.close() ; AObjet.deselectAll() ; AObjet.remove(cad) }
})

T.test('« Définir comme préférence » : même type, valeurs propres gardées, champs inchangés', async () => {
  const cad    = await T.mark({type: 'cad', content: 'I', top: 600, left: 300})
  const suit   = await T.mark({type: 'cad', content: 'IV', top: 600, left: 700})
  const propre = await T.mark({type: 'cad', content: 'V', top: 600, left: 1100})
  const cir    = await T.mark({type: 'cir', top: 900, left: 300})
  propre.data.border = {width: 7, intensity: 20} ; propre.applyBorder()
  cad.data.border = {width: 2, intensity: 30} ; cad.applyBorder()
  const cirBefore = JSON.stringify(cir.border)
  const old = {w: Preferences.get('border_cadence'), i: Preferences.get('intensity_cadence')}
  try {
    AObjet.deselectAll() ; AObjet.addToSelection(cad)
    BorderEditor.open([cad])
    BorderEditor.width.value = 6
    BorderEditor.intensity.value = 65
    await BorderEditor.toPrefs()
    T.eq([BorderEditor.width.value, BorderEditor.intensity.value], [6, 65], 'champs inchangés')
    T.eq([Number(Preferences.get('border_cadence')), Number(Preferences.get('intensity_cadence'))], [6, 65], 'préférences des cadences')
    T.eq(cad.data.border && cad.data.border.intensity, undefined, 'cadence éditée : sans valeur propre')
    T.eq([cad.border.width, cad.border.intensity], [6, 65], 'cadence éditée : la préférence')
    T.eq([suit.border.width, suit.border.intensity], [6, 65], 'autre cadence sans valeur propre : la préférence')
    T.eq([propre.border.width, propre.border.intensity], [7, 20], 'cadence à valeur propre : la garde')
    T.eq(getComputedStyle(suit.obj).borderRightWidth, '6px', 'appliquée à l’affichage')
    T.eq(JSON.stringify(cir.border), cirBefore, 'autre type (cercle) : inchangé')
    BorderEditor.close()
    T.eq([cad.border.width, cad.border.intensity], [6, 65], 'après fermeture : la préférence')
  } finally {
    BorderEditor.close() ; AObjet.deselectAll()
    Preferences.set('border_cadence', old.w) ; Preferences.set('intensity_cadence', old.i)
    ;[cad, suit, propre, cir].forEach(m => AObjet.remove(m))
  }
})

T.test('Préférences > Traits : intensité non réglée = celle des traits affichés (pas un champ vide)', async () => {
  const { PreferencesPanel } = await T.imp('PreferencesPanel')
  const kinds = {circle: {type: 'cir'}, cadence: {type: 'cad', content: 'I'}, motif: {type: 'mot', content: 'M'}, form: {type: 'bbx', subtype: 'prt', content: 'P'}}
  const expected = {}
  for ( const [k, d] of Object.entries(kinds) ) {
    const m = await T.mark(Object.assign({top: 600, left: 400}, d))
    AObjet.deselectAll()
    expected[k] = m.border.intensity
    AObjet.remove(m)
  }
  T.ok(expected.cadence > 50, `cadence : traits visibles (${expected.cadence})`)
  PreferencesPanel.toggle()
  try {
    await T.until(() => document.querySelector('#pref-intensity_cadence'), 'panneau')
    for ( const k of Object.keys(kinds) ) {
      T.eq(Preferences.get(`intensity_${k}`), '', `${k} : préférence non réglée`)
      const f = document.querySelector(`#pref-intensity_${k}`)
      T.eq(Number(f.value), expected[k], `${k} : champ = intensité affichée`)
      T.eq(Number(f.closest('.pref-named-field').querySelector('input[type="range"]').value), expected[k], `${k} : curseur`)
    }
  } finally { PreferencesPanel.panneau.isOpened && PreferencesPanel.toggle() }
})

T.test('cadence créée (sélectionnée) : épaisseur de la préférence affichée et dans le champ ; « > » : +1', async () => {
  const { PreferencesPanel } = await T.imp('PreferencesPanel')
  const old = Preferences.get('border_cadence')
  Preferences.set('border_cadence', 4) ; PreferencesPanel.updateStylesInHead()
  const cad = await T.mark({type: 'cad', content: 'I', top: 600, left: 400})
  try {
    AObjet.deselectAll() ; AObjet.addToSelection(cad)
    const w = () => { const c = getComputedStyle(cad.obj) ; return [c.borderRightWidth, c.borderBottomWidth] }
    T.eq(w(), ['4px', '4px'], 'sélectionnée : 4 px affichés')
    BorderEditor.open([cad])
    T.eq(BorderEditor.width.value, 4, 'champ : 4')
    BorderEditor.width.plus.dispatchEvent(new PointerEvent('pointerdown', {button: 0, bubbles: true}))
    BorderEditor.width.plus.dispatchEvent(new PointerEvent('pointerup', {button: 0, bubbles: true}))
    T.eq(BorderEditor.width.value, 5, '« > » : 5')
    T.eq(w(), ['5px', '5px'], 'aperçu : 5 px')
    BorderEditor.close()
    T.eq(w(), ['4px', '4px'], 'Renoncer : 4 px')
    AObjet.deselectAll()
    T.eq(w(), ['4px', '4px'], 'désélectionnée : 4 px')
  } finally { BorderEditor.close() ; AObjet.deselectAll() ; AObjet.remove(cad) ; Preferences.set('border_cadence', old) ; PreferencesPanel.updateStylesInHead() }
})
