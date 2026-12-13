// Réglages de l'application, verrouillables pour une analyse (#344,
// #346) : propres à l'analyse seulement la fenêtre, le zoom, le
// défilement (et l'état de l'analyse) ; les autres valent pour toutes les
// analyses, sauf verrouillés (cadenas « analyse ») ; ancien fichier :
// réglages différents de ceux de l'application verrouillés. Deux phases :
// enregistrement puis réouverture (mêmes réglages de l'application)
const { Preferences } = await T.imp('Preferences')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { Current } = await T.imp('Current')
const { AnalyseSaver } = await T.imp('AnalyseSaver')
const { Exporter } = await T.imp('Exporter')
const { EXPORT_PAGE_PREFS, ANALYSE_ONLY_PREFS } = await T.imp('Preferences_AppData')

const panel = () => document.querySelector('#preferences-panel')
const open = async () => { panel() && !panel().classList.contains('hidden') || PreferencesPanel.toggle() ; await T.wait(150) }
const closeP = () => panel() && !panel().classList.contains('hidden') && PreferencesPanel.toggle()
const lockOf = key => panel().querySelector(`#lock-${key}`)
const defaults = () => T.invoke('app:getDefaults')
const TITLE = 'En cochant cette case, le réglage courant, s’il diffère de la valeur par défaut, ne sera appliqué qu’à l’analyse courante.'

if ( T.phase == 1 ) {

T.test('ancien fichier : réglages différents de ceux de l’application verrouillés pour l’analyse', async () => {
  T.eq(Preferences.get('grid_horizontal_space'), 80, 'valeur de l’analyse gardée')
  T.ok(Preferences.isLocked('grid_horizontal_space'), 'différente (80 ≠ 50) : verrouillée')
  T.no(Preferences.isLocked('marque_accords_size'), 'identique (26) : non verrouillée')
  for ( const k of ANALYSE_ONLY_PREFS ) T.no(Preferences.hasLockUI(k), `${k} : propre à l’analyse, sans cadenas`)
  T.eq(['window_width', 'window_height', 'zoom', 'last_scroll'].every(k => ANALYSE_ONLY_PREFS.includes(k)), true, 'fenêtre, zoom, défilement : propres à l’analyse')
})

T.test('panneau : cadenas « analyse » à droite, alignés, avec son explication', async () => {
  await open()
  try {
    const locks = [...panel().querySelectorAll('label.pref-lock')]
    T.ok(locks.length > 50, `cadenas (${locks.length})`)
    T.eq(new Set(locks.map(l => Math.round(l.getBoundingClientRect().right))).size, 1, 'tous alignés à droite')
    const l = lockOf('marque_accords_size').closest('label')
    T.eq(l.textContent, 'analyse', 'libellé')
    T.eq(l.title, TITLE, 'explication au survol')
    T.ok(l.querySelector('svg.lock-picto'), 'picto du cadenas')
    const field = panel().querySelector('#pref-marque_accords_size')
    T.ok(l.getBoundingClientRect().left > field.closest('.pref-field').getBoundingClientRect().right, 'à droite du réglage')
    for ( const k of ['window_width', 'window_height', 'last_scroll', 'auto_update', 'help_format'] ) T.no(lockOf(k), `${k} : pas de cadenas`)
    T.ok(lockOf('grid_horizontal_space').checked, 'verrouillé : coché')
    T.ok(lockOf('grid_horizontal_space').closest('label').classList.contains('locked'), 'verrouillé : cadenas fermé')
    T.no(lockOf('marque_accords_size').checked, 'non verrouillé : décoché')
  } finally { closeP() }
})

T.test('réglage non verrouillé : pour toutes les analyses (application), l’analyse n’est pas modifiée', async () => {
  await AnalyseSaver.save()
  Preferences.saveData('marque_accords_size', 29)
  T.eq(Preferences.get('marque_accords_size'), 29, 'valeur appliquée')
  T.eq(Number((await defaults()).marque_accords_size), 29, 'réglage de l’application')
  T.no(Current.analyse.modified, 'analyse non modifiée')
})

T.test('cadenas coché : valeur de l’analyse seulement ; décoché : celle de l’application', async () => {
  await open()
  try {
    lockOf('marque_harmonie_size').closest('label').click()
    T.ok(Preferences.isLocked('marque_harmonie_size'), 'verrouillé')
    T.ok(Current.analyse.modified, 'analyse modifiée')
    Preferences.saveData('marque_harmonie_size', 33)
    T.no('marque_harmonie_size' in (await defaults()), 'application inchangée')
    // Déverrouillé : valeur de l'application reprise, champ et styles
    lockOf('grid_horizontal_space').closest('label').click()
    T.no(Preferences.isLocked('grid_horizontal_space'), 'déverrouillé')
    T.eq(Number(Preferences.get('grid_horizontal_space')), 50, 'valeur de l’application (défaut)')
    T.eq(panel().querySelector('#pref-grid_horizontal_space').value, '50', 'champ actualisé')
    T.no(lockOf('grid_horizontal_space').closest('label').classList.contains('locked'), 'cadenas ouvert')
    // Taille verrouillée puis déverrouillée : styles de l'application
    Preferences.setLocked('marque_accords_size', true) ; Preferences.saveData('marque_accords_size', 40)
    const acc = await T.mark({type: 'acc', content: 'G7', top: 1100, left: 500})
    const { AObjet } = await T.imp('AObjet')
    PreferencesPanel.updateStylesInHead()
    const fs = () => Math.round(parseFloat(getComputedStyle(acc.obj.querySelector('span.content')).fontSize))
    const big = fs()
    const cb = lockOf('marque_accords_size') ; cb.checked = false ; cb.dispatchEvent(new Event('change'))
    T.eq(Preferences.get('marque_accords_size'), 29, 'reprend 29 (application)')
    T.ok(fs() < big, 'style appliqué')
    AObjet.remove(acc)
  } finally { closeP() }
  await AnalyseSaver.save()
  const yaml = await T.readFile('preferences.yaml')
  T.ok(/_locked:[\s\S]*- marque_harmonie_size/.test(yaml), 'verrou enregistré')
  T.includes(yaml, 'marque_harmonie_size: 33', 'valeur verrouillée enregistrée')
  T.no(/^marque_accords_size:/m.test(yaml), 'réglage non verrouillé : pas dans l’analyse')
  T.no(/^grid_horizontal_space:/m.test(yaml), 'déverrouillé : plus dans l’analyse')
  T.ok(/^window_width:/m.test(yaml) && /^last_scroll:/m.test(yaml), 'fenêtre et défilement : dans l’analyse')
})

T.test('export : « Mémoriser ces réglages dans l’analyse » verrouille la page ; décochée : réglage de l’application', async () => {
  const submit = async (remember, margin) => {
    Exporter.ask()
    const p = document.querySelector('#export_panel')
    p.querySelector('#export_type').value = 'pdf' ; p.querySelector('#export_type').dispatchEvent(new Event('change'))
    // (table des valeurs, #476 : haut, bas, gauche, droite)
    ;['top', 'bottom', 'left', 'right'].forEach((k, i) => { const f = p.querySelector(`input.pls-val-${k}`) ; f.value = String([margin].flat()[i] ?? margin) ; f.dispatchEvent(new Event('change')) })
    p.querySelector('#export_remember').checked = remember
    const orig = Exporter.export
    Exporter.export = () => {}
    try { p.querySelector('button.btn-default').click() ; await T.wait(50) } finally { Exporter.export = orig }
  }
  await submit(false, [12, 12, 12, 12])
  T.no(EXPORT_PAGE_PREFS.some(k => Preferences.isLocked(k)), 'décochée : non verrouillés')
  T.eq(String((await defaults()).export_page_margin), '12', 'marges : réglage de l’application')
  await submit(true, [14, 14, 16, 16])
  T.ok(EXPORT_PAGE_PREFS.every(k => Preferences.isLocked(k)), 'cochée : verrouillés pour l’analyse')
  T.eq(String((await defaults()).export_page_margin), '12', 'application inchangée')
  T.eq(Preferences.get('export_page_margin'), '14 16 14 16', 'marges de l’analyse')
  Exporter.ask()
  T.ok(document.querySelector('#export_panel #export_remember').checked, 'case cochée à la réouverture du panneau')
  document.querySelector('#export_panel button.btn-close').click()
  await AnalyseSaver.save()
})

} else {

T.test('réouverture : verrous et réglages de l’application retrouvés', async () => {
  T.ok(Preferences.isLocked('marque_harmonie_size'), 'verrou retrouvé')
  T.eq(Preferences.get('marque_harmonie_size'), 33, 'valeur verrouillée')
  T.no(Preferences.isLocked('marque_accords_size'), 'non verrouillé')
  T.eq(Preferences.get('marque_accords_size'), 29, 'valeur de l’application')
  T.no(Preferences.isLocked('grid_horizontal_space'), 'déverrouillé : pas re-verrouillé')
  T.eq(Number(Preferences.get('grid_horizontal_space')), 50, 'valeur de l’application')
  T.eq(Preferences.get('export_page_margin'), '14 16 14 16', 'marges de l’export (verrouillées)')
  T.ok(Preferences.isLocked('export_page_format'), 'page de l’export verrouillée')
})

}
