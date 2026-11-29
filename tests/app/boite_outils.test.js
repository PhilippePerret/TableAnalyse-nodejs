// Boite à outils (#328) : plus d'écartement des systèmes ni d'export de
// l'image de l'analyse ; partition rapide seule
const { Tools } = await T.imp('Tools')

T.test('boite à outils : partition rapide seule', async () => {
  Tools.toggle() ; await T.wait(150)
  const o = document.querySelector('#panneau_outils')
  try {
    T.ok(o && !o.classList.contains('hidden'), 'ouverte sans erreur')
    for ( const id of ['btn_distribute_systems', 'tool_inter_system', 'value_ecart_preferences', 'systems_to_export', 'export_one_image_per_system', 'btn_export_image', 'btn_export_svg'] ) {
      T.no(document.getElementById(id), `${id} supprimé`)
    }
    T.no(/écartement|export/i.test(o.textContent), 'aucun texte d’écartement ni d’export')
    T.ok(o.querySelector('#music_score_code') && o.querySelector('#btn_build_score'), 'partition rapide')
    // Bande du titre comme celle des autres panneaux (Préférences) : en
    // haut du panneau, même hauteur
    const { PreferencesPanel } = await T.imp('PreferencesPanel')
    PreferencesPanel.toggle() ; await T.wait(150)
    const band = p => { const h = p.querySelector('.panneau-head') ; return [Math.round(h.getBoundingClientRect().top - p.getBoundingClientRect().top), h.offsetHeight] }
    const prefs = document.querySelector('#preferences-panel')
    T.eq(band(o), band(prefs), 'bande du titre : même position et même hauteur que les Préférences')
    for ( const id of ['panneau_outils', 'preferences-panel'] ) {
      const p = document.getElementById(id), h = p.querySelector('.panneau-head')
      T.ok(h.getBoundingClientRect().top - p.getBoundingClientRect().top <= 2, `${id} : bande collée en haut`)
    }
    PreferencesPanel.toggle()
  } finally { Tools.toggle() }
})
