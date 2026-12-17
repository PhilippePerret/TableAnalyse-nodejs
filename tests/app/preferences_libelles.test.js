// Panneau des préférences : libellés et ordre (#245)
const { PreferencesPanel } = await T.imp('PreferencesPanel')

const labelOf = key => {
  const el = document.querySelector(`#pref-${key}`)
  const row = el && el.closest('.div-data')
  return row ? row.querySelector('label').textContent.replace(/\s*:\s*$/, '').trim() : null
}
const groups = () => [...document.querySelectorAll('#preferences-panel div.pref-group')]

T.test('libellés des numéros de mesure', async () => {
  T.eq(labelOf('measure_line_offset'), 'Système ←→ numéros', 'distance au système')
  T.eq(labelOf('distance_after_measure_line'), 'Numéros ←→ système suivant', 'distance au système suivant')
  T.eq(labelOf('marque_measure'), 'Taille et couleur', 'taille et couleur (#507)')
  T.eq(labelOf('color_mesure'), 'Taille et couleur', 'couleur sur la ligne de la taille')
})

T.test('« Ajuster en hauteur » en premier dans la section de l’alignement', async () => {
  const g = groups().find(e => /alignement/i.test(e.textContent))
  T.ok(g, 'section trouvée')
  const first = g && g.nextElementSibling
  T.ok(first && first.querySelector('#pref-adjust_same_mark'), 'première préférence de la section')
  T.ok(first && first.nextElementSibling && first.nextElementSibling.querySelector('#pref-snap_for_adjust_pos'), 'magnétisation juste dessous')
})

T.test('section « Taille des marques »', async () => {
  T.ok(groups().some(e => e.textContent == 'Taille des marques'), 'titre de la section')
})

T.test('ordre des sections (#493)', async () => {
  T.eq(groups().map(e => e.textContent), ['Général', 'Marques', 'Écriture des notes', 'Grille et alignement', 'Commande vocale', 'Numéros de mesure', 'Réglette des accords et harmonies', 'Systèmes', 'Taille des marques', 'Forme', 'Textes longs', 'Mise en page', 'Traits', 'Couleurs', 'Fenêtre à l’ouverture', 'Animation'], 'sections')
})

T.test('« Création d’une nouvelle marque » en tête de la section « Marques » (#352)', async () => {
  const g = groups().find(e => e.textContent == 'Marques')
  T.ok(g, 'section trouvée')
  const first = g && g.nextElementSibling
  T.ok(first && first.querySelector('#pref-mark_creation_click'), 'première préférence de la section')
  const gen = groups().find(e => e.textContent == 'Général')
  let el = gen && gen.nextElementSibling, inGeneral = false
  while ( el && !el.classList.contains('pref-group') ) { if ( el.querySelector('#pref-mark_creation_click') ) inGeneral = true ; el = el.nextElementSibling }
  T.ok(!inGeneral, 'absente de la section « Général »')
})
