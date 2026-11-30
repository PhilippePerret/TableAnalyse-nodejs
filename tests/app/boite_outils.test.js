// Boite à outils : vide depuis que la partition rapide en est sortie
// (#333)
const { Tools } = await T.imp('Tools')

T.test('boite à outils : vide (partition rapide sortie, #333)', async () => {
  Tools.toggle() ; await T.wait(150)
  const o = document.querySelector('#panneau_outils')
  try {
    T.ok(o && !o.classList.contains('hidden'), 'ouverte sans erreur')
    T.no(o.querySelector('#music_score_code, #btn_build_score, #assistant_muscode'), 'plus de partition rapide')
    T.eq(o.querySelector('.panneau-title').textContent, 'Boite à outils', 'titre')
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
