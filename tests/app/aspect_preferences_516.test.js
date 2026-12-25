// « Définir comme préférences » du panneau « Aspect » des textes (#516) :
// message conforme à ce qui est défini (texte long : tout l'aspect ;
// autres textes : la taille)
const { BorderEditor } = await T.imp('BorderEditor')
const { AObjet } = await T.imp('AObjet')
const { Preferences } = await T.imp('Preferences')

const msg = () => document.querySelector('#border_editor > div.panneau-msg').textContent
const KEYS = ['font', 'size', 'align', 'padding', 'columns', 'gutter', 'line', 'border', 'color', 'intensity', 'border_intensity', 'style', 'full_width', 'sides'].map(k => `long_text_${k}`)
const { PreferencesPanel } = await T.imp('PreferencesPanel')

T.test('texte long : message « Aspect défini comme préférences des textes longs. »', async () => {
  const m = await T.mark({type: 'txt', subtype: 'long', content: 'Texte long.', top: 600, left: 300, width: 400})
  const old = Object.fromEntries(KEYS.map(k => [k, Preferences.get(k)]))
  try {
    BorderEditor.openText([m])
    await BorderEditor.textToPrefs(16, {font: 'Times', align: 'left', padding: [10, 10, 10, 10], columns: 2, gutter: 30, line: 'solid', border: 1, color: '#112233'})
    T.eq(msg(), 'Aspect défini comme préférences des textes longs.', 'message')
    T.no(msg().includes('Épaisseur'), 'sans « Épaisseur et intensité »')
    T.eq([Preferences.get('long_text_columns'), Preferences.get('long_text_gutter'), Preferences.get('long_text_color')], [2, 30, '112233'], 'tout l’aspect en préférences')
  } finally {
    BorderEditor.close()
    Object.entries(old).forEach(([k, v]) => { Preferences.set(k, v) ; Preferences.saveData(k, v) })
    PreferencesPanel.updateStylesInHead()
    AObjet.remove(m)
  }
})

T.test('autre texte : message « Taille définie comme préférence. »', async () => {
  const m = await T.mark({type: 'txt', subtype: 'size2', content: 'Moyen', top: 900, left: 300})
  const key = 'marque_texte_size_2', old = Preferences.get(key)
  try {
    BorderEditor.openText([m])
    await BorderEditor.textToPrefs(old || 20, {})
    T.eq(msg(), 'Taille définie comme préférence.', 'message')
  } finally {
    BorderEditor.close()
    Preferences.set(key, old) ; Preferences.saveData(key, old)
    AObjet.remove(m)
  }
})

T.test('texte long : tout l’aspect sauf la rotation (intensités, style, pleine largeur, côtés) en préférences, appliqué', async () => {
  const m = await T.mark({type: 'txt', subtype: 'long', content: 'Texte long.', top: 600, left: 300, width: 400})
  const old = Object.fromEntries(KEYS.map(k => [k, Preferences.get(k)]))
  try {
    BorderEditor.openText([m])
    await BorderEditor.textToPrefs(16, {font: 'Times', align: 'left', padding: [10, 10, 10, 10], columns: 1, gutter: 20, line: 'solid', border: 2, color: '#000000', intensity: 60, border_intensity: 40, style: 'bold italic', full_width: true, sides: 'top bottom'})
    T.eq([Number(Preferences.get('long_text_intensity')), Number(Preferences.get('long_text_border_intensity'))], [60, 40], 'intensités')
    T.eq(Preferences.get('long_text_style'), 'bold italic', 'style')
    T.eq(Preferences.get('long_text_full_width'), true, 'pleine largeur')
    T.eq(Preferences.get('long_text_sides'), 'top bottom', 'côtés')
    BorderEditor.close()
    const cs = getComputedStyle(m.contentSpan)
    T.eq([cs.fontWeight, cs.fontStyle], ['700', 'italic'], 'style appliqué')
    T.eq(m.textIntensity, 60, 'intensité du texte appliquée')
    T.eq([cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth], ['2px', '0px', '2px', '0px'], 'côtés appliqués')
    T.eq(m.border.intensity, 40, 'intensité des traits appliquée')
    T.ok(m.isFullWidth, 'pleine largeur appliquée')
    // (réglage propre : sans pleine largeur, gardé)
    m.previewTextLayout({full_width: false}) ; m.confirmTextLayout()
    T.no(m.isFullWidth, 'sans pleine largeur : réglage propre gardé')
  } finally {
    BorderEditor.close()
    Object.entries(old).forEach(([k, v]) => { Preferences.set(k, v) ; Preferences.saveData(k, v) })
    PreferencesPanel.updateStylesInHead()
    AObjet.remove(m)
  }
})

T.test('préférences « Textes longs » : style, intensités, pleine largeur, côtés dans leurs groupes', async () => {
  PreferencesPanel.toggle() ; await T.wait(150)
  try {
    const box = id => document.querySelector(`#${id}`).closest('div.lt-box')
    const boxes = [...document.querySelectorAll('#preferences-panel div.lt-block:not(.win-block):not(.texts-block) div.lt-box')]
    T.eq(boxes.length, 3, 'trois groupes')
    T.eq(box('pref-long_text_style'), boxes[0], 'style : groupe texte')
    T.eq(box('pref-long_text_intensity'), boxes[0], 'intensité du texte : groupe texte')
    T.eq(box('pref-long_text_full_width'), boxes[1], 'pleine largeur : groupe mise en page')
    T.eq(box('pref-long_text_sides'), boxes[2], 'côtés : groupe traits')
    T.eq(box('pref-long_text_border_intensity'), boxes[2], 'intensité des traits : groupe traits')
    T.no(document.querySelector('#pref-long_text_rotation'), 'aucune rotation')
  } finally { PreferencesPanel.toggle() }
})
