// Préférences : chaque libellé expliqué au survol (title), #467
const { PreferencesPanel } = await T.imp('PreferencesPanel')

T.test('tout libellé du panneau des préférences a son explication (title)', async () => {
  PreferencesPanel.isBuilt || PreferencesPanel.build()
  const p = document.querySelector('#preferences-panel')
  const labels = [...p.querySelectorAll('label, span.pref-name')].filter(el => !el.closest('label.pref-lock, label.align-choice') && !el.classList.contains('cb-label') && el.textContent.trim())
  T.ok(labels.length > 100, `libellés (${labels.length})`)
  const without = labels.filter(el => !el.title).map(el => el.textContent.trim())
  T.eq(without, [], 'aucun libellé sans explication')
  T.no(labels.some(el => /ui\.prefs_titles|%\{/.test(el.title)), 'explications complètes')
  const titleOf = text => (labels.find(el => el.textContent.trim() == text) || {}).title
  T.eq(titleOf('Sauvegarde automatique'), 'Enregistre l’analyse automatiquement à chaque modification', 'propre à la préférence')
  T.eq(titleOf('Accords'), 'Taille par défaut des marques « Accords »', 'section « Taille des marques »')
  T.eq(titleOf('Cercle'), 'Épaisseur et intensité par défaut du trait « Cercle »', 'section « Traits »')
  T.eq(titleOf('Titres de niveau 2'), 'Police, taille et espaces des titres de niveau 2', 'titres')
  T.eq(titleOf('gouttière'), 'Espace entre les colonnes', 'sous-libellé')
  T.eq(titleOf('Écriture dans textes'), 'Dans les textes, remplacement de la marque {mesure(a|1)} par le numéro de mesure', 'mesure dans les textes')
})
