// Panneau Préférences : bouton « … courante » sur la ligne de son champ
// (#430) ; réglages collés aux libellés, libellés des Traits sur la ligne
// des champs (#431)
const { PreferencesPanel } = await T.imp('PreferencesPanel')

T.test('bouton « Largeur courante » sur la ligne du champ (#430)', async () => {
  PreferencesPanel.toggle() ; await T.wait(150)
  try {
    for ( const key of ['window_width', 'window_height', 'last_scroll'] ) {
      const field = document.querySelector(`#pref-${key}`)
      field.scrollIntoView({block: 'center'})
      const btn = field.closest('.div-data').querySelector('button.btn-current')
      const rf = field.getBoundingClientRect(), rb = btn.getBoundingClientRect()
      T.ok(Math.abs((rf.top + rf.height / 2) - (rb.top + rb.height / 2)) < 3, `${key} : même ligne`)
      T.ok(rb.left > rf.right, `${key} : bouton à droite du champ`)
    }
  } finally { PreferencesPanel.toggle() }
})

T.test('réglages collés aux libellés, Traits alignés (#431)', async () => {
  PreferencesPanel.toggle() ; await T.wait(150)
  try {
    const p = document.getElementById('preferences-panel')
    T.eq(getComputedStyle(p).columnGap, '14px', 'écart libellés / réglages')
    // Mise en page : « police », « espace avant »… alignés sur « épaisseur »
    // des Traits ; cadenas alignés
    const sub = p.querySelector('label.sub[for="pref-layout_title_1_before"]')
    const name = p.querySelector('span.pref-named span.pref-name')
    T.ok(sub && name && Math.abs(sub.getBoundingClientRect().left - name.getBoundingClientRect().left) < 2, 'sous-libellés alignés sur « épaisseur »')
    const locks = [...p.querySelectorAll('label.pref-lock')].filter(l => l.getClientRects().length).map(l => Math.round(l.getBoundingClientRect().right))
    T.eq(new Set(locks).size, 1, 'cadenas alignés')
    const tlab = p.querySelector('label[for="pref-layout_title_3_font"]:not(.sub)')
    T.ok(tlab.getBoundingClientRect().right <= sub.getBoundingClientRect().left, '« Titres de niveau 3 » entier, avant les sous-libellés')
    // Traits : libellé centré sur la ligne des champs
    const named = p.querySelector('span.pref-named')
    const trow = named.closest('.type-valeur')
    trow.scrollIntoView({block: 'center'})
    const tl = trow.querySelector(':scope > label').getBoundingClientRect()
    const tf = named.querySelector('span.pref-named-field').getBoundingClientRect()
    T.ok(Math.abs((tl.top + tl.height / 2) - (tf.top + tf.height / 2)) < 6, 'libellé de Traits sur la ligne des champs')
  } finally { PreferencesPanel.toggle() }
})
