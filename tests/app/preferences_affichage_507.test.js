// Panneau Préférences (#507) : « Numéros de mesure » (« Distance » puis
// ses deux réglages en retrait ; « Taille et couleur » sur une ligne,
// couleur appliquée sans « Appliquer » ; « Écriture dans textes » avec
// « mes 12 ») ; libellés des systèmes et des formes ; gouttière sur la
// ligne des colonnes
const { Current } = await T.imp('Current')
const { Preferences } = await T.imp('Preferences')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { Variables } = await T.imp('Variables')
const { grayHex } = await T.imp('Analyse')

const P = () => document.querySelector('#preferences-panel')
const rowOf = id => document.querySelector(`#pref-${id}`).closest('.div-data')
const labelOf = id => rowOf(id).querySelector('label').textContent.trim()
const rgb = hex => `rgb(${[0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`

T.test('Numéros de mesure : « Distance », réglages en retrait, taille et couleur sur une ligne', async () => {
  PreferencesPanel.toggle() ; await T.wait(100)
  try {
    const r1 = rowOf('measure_line_offset'), r2 = rowOf('distance_after_measure_line')
    const head = r1.previousElementSibling
    T.eq(head.querySelector('label').textContent, 'Distance', '« Distance » seul')
    T.no(head.querySelector('[id^="pref-"]'), '« Distance » : aucun champ')
    T.eq(labelOf('measure_line_offset'), 'Système ←→ numéros', 'distance au système')
    T.eq(labelOf('distance_after_measure_line'), 'Numéros ←→ système suivant', 'distance au système suivant')
    const x = el => el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft)
    T.ok(x(r1.querySelector('label')) > x(head.querySelector('label')) + 8, 'premier réglage en retrait')
    T.eq(x(r2.querySelector('label')), x(r1.querySelector('label')), 'second réglage au même retrait')
    T.eq(r1.querySelector('label.pref-lock').getBoundingClientRect().left, head.nextElementSibling.querySelector('label.pref-lock').getBoundingClientRect().left, 'cadenas alignés')
    // Taille et couleur
    T.ok(rowOf('marque_measure') === rowOf('color_mesure'), 'taille et couleur : même ligne')
    T.eq(labelOf('marque_measure'), 'Taille et couleur', 'libellé')
    T.no(rowOf('color_mesure').querySelector('button.btn-apply'), 'aucun bouton « Appliquer »')
    T.eq(rowOf('color_mesure').querySelectorAll('label.pref-lock').length, 1, 'un cadenas')
    T.eq(labelOf('measure_in_texts'), 'Écriture dans textes', 'écriture dans les textes')
    // Taille du panneau : la ligne pas plus large que les autres réglages
    const pair = rowOf('color_mesure').querySelector('span.pref-field').getBoundingClientRect().width
    const marges = document.querySelector('#pref-long_text_padding').closest('span.pref-field').getBoundingClientRect().width
    T.ok(pair <= marges + 8, `taille et couleur dans la largeur des réglages (${Math.round(pair)} ≤ ${Math.round(marges)} + 8)`)
  } finally { PreferencesPanel.toggle() }
})

T.test('couleur des numéros appliquée dès le changement ; cadenas commun', async () => {
  const old = Preferences.get('color_mesure')
  const locked = [Preferences.isLocked('marque_measure'), Preferences.isLocked('color_mesure')]
  PreferencesPanel.toggle() ; await T.wait(100)
  const f = document.querySelector('#pref-color_mesure')
  const mes = document.querySelector('div.amark.txt.mes span.content')
  try {
    T.ok(mes, 'numéro de mesure sur la table')
    f.value = 'FF0000' ; f.dispatchEvent(new Event('input'))
    const want = Current.analyse.colorMode ? 'FF0000' : grayHex('FF0000')
    await T.until(() => getComputedStyle(mes).color == rgb(want), 'couleur appliquée aussitôt')
    T.eq(String(Preferences.get('color_mesure')).replace('#', '').toUpperCase(), 'FF0000', 'enregistrée')
    // Cadenas commun
    const cb = rowOf('color_mesure').querySelector('input.lock-cb')
    cb.checked = true ; cb.dispatchEvent(new Event('change'))
    T.ok(Preferences.isLocked('marque_measure') && Preferences.isLocked('color_mesure'), 'cadenas : taille et couleur fixées pour l’analyse')
  } finally {
    f.value = String(old).replace('#', '') ; f.dispatchEvent(new Event('input'))
    Preferences.setLocked('marque_measure', locked[0]) ; Preferences.setLocked('color_mesure', locked[1])
    PreferencesPanel.toggle()
  }
})

T.test('« mes 12 » : abréviation sans point dans les textes', async () => {
  const v0 = Preferences.get('measure_in_texts')
  try {
    PreferencesPanel.isBuilt || PreferencesPanel.build()
    const sel = document.querySelector('#pref-measure_in_texts')
    T.eq([...sel.options].map(o => o.textContent), ['mes. 12', 'mes 12', 'mesure 12'], 'trois choix')
    Preferences.set('measure_in_texts', 'abbr_nodot')
    T.eq(Variables.refText('measure', '12', false), 'mes 12', 'mes 12')
    T.eq(Variables.refText('measure', '3-5', true), 'mes 3-5', 'mes 3-5')
    Preferences.set('measure_in_texts', 'abbr')
    T.eq(Variables.refText('measure', '12', false), 'mes. 12', 'mes. 12 inchangé')
  } finally { Preferences.set('measure_in_texts', v0) }
})

T.test('libellés des systèmes et des formes ; gouttière sur la ligne des colonnes', async () => {
  PreferencesPanel.toggle() ; await T.wait(100)
  try {
    T.eq(labelOf('top_first_system'), 'Hauteur premier système', 'hauteur premier système')
    T.eq(labelOf('distance_systemes'), 'Distance entre systèmes', 'distance entre systèmes')
    T.eq(labelOf('form_height_1'), 'Hauteur marques « Partie »', 'parties')
    T.eq(labelOf('form_height_2'), 'Hauteur marques « Section »', 'sections')
    T.eq(labelOf('form_height_3'), 'Hauteur marques « Segment »', 'segments')
    const row = rowOf('long_text_columns')
    T.ok(row === rowOf('long_text_gutter'), 'gouttière sur la ligne des colonnes')
    T.eq(row.querySelector('label.sub.inline').textContent, 'gouttière', 'nommée')
    T.eq(row.querySelector('label.sub.inline').title, 'Espace entre les colonnes', 'explication de la gouttière')
    const cols = row.querySelector('span.pref-field').getBoundingClientRect().width
    const marges = document.querySelector('#pref-long_text_padding').closest('span.pref-field').getBoundingClientRect().width
    T.ok(cols <= marges + 8, `dans la largeur des réglages (${Math.round(cols)})`)
  } finally { PreferencesPanel.toggle() }
})

T.test('Mise en page : police de chaque titre dans un menu, appliquée aussitôt', async () => {
  const old = Preferences.get('layout_title_2_font')
  PreferencesPanel.toggle() ; await T.wait(100)
  const menu = () => document.querySelector('#pref-layout_title_2_font')
  try {
    for ( const n of [1, 2, 3] ) {
      const m = document.querySelector(`#pref-layout_title_${n}_font`)
      T.eq(m.tagName, 'SELECT', `niveau ${n} : menu`)
      T.eq(m.value, Preferences.get(`layout_title_${n}_font`), `niveau ${n} : police courante choisie`)
      T.ok(m.options.length > 1, `niveau ${n} : plusieurs polices`)
    }
    await T.until(() => [...menu().options].some(o => o.value == 'Georgia'), 'polices du système')
    menu().value = 'Georgia' ; menu().dispatchEvent(new Event('input'))
    T.eq(Preferences.get('layout_title_2_font'), 'Georgia', 'enregistrée')
    T.includes(document.querySelector('#preferences-styles, style[id*="pref"]')?.textContent || [...document.querySelectorAll('style')].map(s => s.textContent).join(''), '"Georgia"', 'style des titres de niveau 2 mis à jour')
  } finally {
    menu().value = old ; menu().dispatchEvent(new Event('input'))
    PreferencesPanel.toggle()
  }
})
