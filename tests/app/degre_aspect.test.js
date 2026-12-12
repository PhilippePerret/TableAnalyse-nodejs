// Marque « Degré de la note » : « Aspect… » (taille, intensité, couleur,
// rotation : seulement ce qui la concerne) et taille dans les préférences
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { Preferences } = await T.imp('Preferences')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { Stage } = await T.imp('Exporter')

T.test('degré de note : « Aspect… » au menu contextuel, réglages qui le concernent seulement', async () => {
  const d = await T.mark({type: 'deg', content: '5', top: 300, left: 300})
  try {
    AObjet.deselectAll()
    const item = d.contextMenuItems.find(i => i.value == 'border')
    T.ok(item, 'menu contextuel : « Aspect… »')
    T.eq(item.label, 'Aspect…', 'libellé')
    BorderEditor.open([d])
    const P = document.querySelector('#border_editor')
    T.ok(P, 'panneau « Aspect »')
    const labels = [...P.querySelectorAll('.rows > div.row > label')].map(l => l.textContent.trim()).filter(Boolean)
    T.no(labels.some(l => /Traits|Côtés|Courbure|Alignement|Distance/.test(l)), `aucun réglage de trait, d’alignement… (${labels.join(', ')})`)
    T.ok(labels.includes('Rotation'), 'rotation')
    const size = P.querySelector('.rows > div.row input.range-value')
    size.value = '30' ; size.dispatchEvent(new Event('input'))
    P.querySelector('.btn-default').click()
    T.ok(Number(d.data.text_size) > 0, `taille enregistrée (${d.data.text_size})`)
    T.eq(getComputedStyle(d.contentSpan).fontSize, `${d.data.text_size}px`, 'taille appliquée')
    const stage = new Stage() ; await stage.build()
    const el = stage.content.querySelector(`#${d.domId} span.content`) || [...stage.content.querySelectorAll('div.amark.deg span.content')].pop()
    T.eq(getComputedStyle(el).fontSize, `${d.data.text_size}px`, 'export : taille')
    stage.remove()
  } finally { BorderEditor.close() ; AObjet.remove(d) }
})

T.test('préférences : taille des degrés de note (« Taille des marques »)', async () => {
  const v0 = Preferences.get('marque_degre_size')
  const d = await T.mark({type: 'deg', content: '3', top: 300, left: 300})
  try {
    T.eq(Number(v0), 32, 'par défaut : 32 px (taille d’avant)')
    T.eq(getComputedStyle(d.contentSpan).fontSize, '32px', 'appliquée')
    PreferencesPanel.isBuilt || PreferencesPanel.build()
    const f = document.querySelector('#pref-marque_degre_size')
    T.ok(f, 'réglage dans les préférences')
    T.eq(f.closest('div.div-data').querySelector('label').textContent, 'Degrés de note', 'libellé')
    T.eq(f.closest('div.div-data').querySelector('label').title, 'Taille par défaut des marques « Degrés de note »', 'explication')
    Preferences.set('marque_degre_size', 40) ; PreferencesPanel.updateStylesInHead()
    T.eq(getComputedStyle(d.contentSpan).fontSize, '40px', 'nouvelle taille appliquée')
  } finally { Preferences.set('marque_degre_size', v0) ; PreferencesPanel.updateStylesInHead() ; AObjet.remove(d) }
})
