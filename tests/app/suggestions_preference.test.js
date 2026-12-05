// « Marques › Suggestions » supprimé : choix dans les préférences
// (verrouillable pour l'analyse), appliqué dès le chargement (#380)
const { Preferences } = await T.imp('Preferences')
const { PreferencesAppData } = await T.imp('Preferences_AppData')
const { AMark_Editor } = await T.imp('AMark_Editor')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { t } = await T.imp('i18n')

T.test('menu « Marques › Suggestions » supprimé', async () => {
  const labels = await T.invoke('test:appMenuLabels', {path: [t('ui.menu.mark')]})
  T.no(labels.includes('Suggestions'), 'plus d’item « Suggestions »')
  T.no(document.querySelector('select#suggest_menu'), 'plus de modèle de menu')
})

T.test('préférence « Suggestions » : Aucune, Menu, Panneau latéral ; verrouillable', async () => {
  const d = PreferencesAppData.marks_suggestions
  T.eq(d.default, 'panel', 'panneau latéral par défaut')
  T.eq(d.values().map(v => v.name), ['Aucune', 'Menu', 'Panneau latéral'], 'choix')
  T.ok(Preferences.hasLockUI('marks_suggestions'), 'cadenas « analyse »')
  PreferencesPanel.toggle() ; await T.wait(100)
  try {
    const field = document.querySelector('#pref-marks_suggestions')
    T.ok(field, 'dans le panneau des préférences')
    T.eq(field.closest('.div-data').querySelector('label').textContent, 'Suggestions', 'libellé')
  } finally { PreferencesPanel.toggle() }
})

T.test('choix appliqué sans passer par un menu', async () => {
  const orig = Preferences.get('marks_suggestions')
  try {
    for ( const mode of ['none', 'menu', 'panel'] ) {
      Preferences.set('marks_suggestions', mode)
      T.eq(AMark_Editor.suggestMode, mode, `mode « ${mode} »`)
    }
    Preferences.set('marks_suggestions', 'none')
    T.eq(AMark_Editor.suggestionsFor('acc'), null, '« Aucune » : rien proposé')
    Preferences.set('marks_suggestions', 'menu')
    T.eq((AMark_Editor.suggestionsFor('acc') || {}).mode, 'menu', '« Menu » : menu')
  } finally { Preferences.set('marks_suggestions', orig) }
})
