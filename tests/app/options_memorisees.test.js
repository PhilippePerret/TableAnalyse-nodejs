// Options du menu « Options » gardées avec l'analyse et remises à son
// ouverture (#441), commande vocale exceptée
const { OptionsTool } = await T.imp('MenuOptions')
const { Preferences, pref } = await T.imp('Preferences')
const { Current } = await T.imp('Current')
const { Grid } = await T.imp('Grid')
const opt = v => document.querySelector(`#options_tool option[value="${v}"]`)

T.test('version couleur, magnétismes, coordonnées : enregistrés, puis remis', async () => {
  try {
    OptionsTool.onActivate_toggleColor(null, opt('toggleColor'))
    OptionsTool.onActivate_toggleGridV(null, opt('toggleGridV'))
    OptionsTool.onActivate_toggleCoordinates()
    T.eq([pref('color_mode'), pref('grid_v'), pref('grid_h'), pref('show_coordinates')], [true, true, false, true], 'enregistrés')
    // Réouverture : état remis d'après l'analyse
    Current.analyse.toggleModeColor(false) ; opt('toggleColor').dataset.checked = 'false'
    document.body.classList.remove('show-coordinates')
    OptionsTool.restoreOptions()
    T.eq(Current.analyse.colorMode, true, 'version couleur remise')
    T.eq(opt('toggleColor').dataset.checked, 'true', 'coche « Version couleur »')
    T.eq(opt('toggleGridV').dataset.checked, 'true', 'coche magnétisme vertical')
    T.ok(Grid.vertical, 'magnétisme vertical')
    T.ok(document.body.classList.contains('show-coordinates'), 'coordonnées')
  } finally {
    opt('toggleColor').dataset.checked == 'true' && OptionsTool.onActivate_toggleColor(null, opt('toggleColor'))
    opt('toggleGridV').dataset.checked == 'true' && OptionsTool.onActivate_toggleGridV(null, opt('toggleGridV'))
    document.body.classList.contains('show-coordinates') && OptionsTool.onActivate_toggleCoordinates()
  }
  T.eq([pref('color_mode'), pref('grid_v'), pref('show_coordinates')], [false, false, false], 'décochés : enregistrés')
})

T.test('options gardées dans l’analyse (préférences de l’analyse), pas la commande vocale', async () => {
  const { ANALYSE_ONLY_PREFS } = await T.imp('Preferences_AppData')
  ;['color_mode', 'grid_v', 'grid_h', 'show_coordinates', 'split_on', 'split_measure'].forEach(k => T.ok(ANALYSE_ONLY_PREFS.includes(k), `${k} : avec l’analyse`))
  T.no(ANALYSE_ONLY_PREFS.some(k => /voice/.test(k)), 'commande vocale exceptée')
})
