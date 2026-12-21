// Préférences moins larges (#440) : « Marges » (sans « < » ni « > »)
// sert de largeur étalon ; taille de police, gouttière et orphelines
// à la ligne ; « Harmonies par défaut » raccourci
const { PreferencesPanel } = await T.imp('PreferencesPanel')

T.test('Textes longs : marges sans « < » ni « > », taille, gouttière et orphelines à la ligne ; largeur étalon', async () => {
  PreferencesPanel.isBuilt || PreferencesPanel.build()
  PreferencesPanel.panneau.isOpened || PreferencesPanel.toggle()
  try {
    await T.until(() => document.querySelector('#pref-long_text_padding'), 'panneau')
    const marges = document.querySelector('#pref-long_text_padding')
    T.eq(marges.querySelectorAll('button').length, 0, 'marges : ni « < » ni « > »')
    const rowOf = id => document.querySelector(`#${id}`).closest('div.lt-row')
    T.ok(rowOf('pref-long_text_font') === rowOf('pref-long_text_size'), 'taille : sur la ligne de la police (#516)')
    T.ok(rowOf('pref-long_text_columns') === rowOf('pref-long_text_gutter'), 'gouttière : sur la ligne des colonnes (#507)')
    T.ok(rowOf('pref-long_text_widows') === rowOf('pref-long_text_orphans'), 'orphelines : sur la ligne des veuves (#516)')
    T.eq(document.querySelector('#pref-long_text_orphans').closest('span.lt-named').querySelector('label.sub').textContent, 'orphelines', 'nom « orphelines »')
    // Largeur étalon : aucune colonne de réglages plus large que « Marges »
    // (hors section « Textes longs », en groupes, #516)
    const ref = marges.closest('span.pref-field').getBoundingClientRect().width
    const wider = [...document.querySelectorAll('#preferences-panel span.pref-field')].filter(f => !f.closest('div.lt-block') && f.getBoundingClientRect().width > ref + 8)
    T.eq(wider.map(f => f.closest('.div-data').querySelector('label').textContent), [], `aucun réglage plus large que « Marges » (${Math.round(ref)} px)`)
    T.ok(document.querySelector('#pref-harmony_values').getBoundingClientRect().width <= ref, 'harmonies par défaut : dans la largeur')
  } finally { PreferencesPanel.panneau.isOpened && PreferencesPanel.toggle() }
})
