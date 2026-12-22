// Défilement doux : ⌘/Ctrl + Alt + ↑/↓, du pas de la préférence
// « Défilement doux » (10 px par défaut), Maj sans effet ; section
// « Fenêtre » des préférences : bloc « À l'ouverture » (réglages propres à
// l'analyse, cadenas fermé inactif), titres des blocs (#532)
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { Preferences } = await T.imp('Preferences')
const { PreferencesAppData } = await T.imp('Preferences_AppData')

const panel = () => document.getElementById('preferences-panel')
const key = (k, opts = {}) => {
  const ev = new KeyboardEvent('keydown', Object.assign({bubbles: true, cancelable: true, key: k, code: k, metaKey: true, altKey: true}, opts))
  document.body.dispatchEvent(ev)
  document.body.dispatchEvent(new KeyboardEvent('keyup', Object.assign({bubbles: true, cancelable: true, key: k, code: k, metaKey: true, altKey: true}, opts)))
  return ev
}

T.test('préférence « Défilement doux » : 10 px par défaut, réglage de l’application verrouillable', async () => {
  const dp = PreferencesAppData.scroll_fine_step
  T.ok(dp, 'préférence définie')
  T.eq(dp.default, 10, '10 par défaut')
  T.eq(dp.unite, 'px', 'en pixels')
  T.ok(Preferences.isLockable('scroll_fine_step'), 'verrouillable pour l’analyse')
})

T.test('⌘ + Alt + ↓/↑ : défilement du pas de la préférence, dès l’appui ; Maj sans effet', async () => {
  const old = Preferences.get('scroll_fine_step')
  try {
    window.scrollTo({top: 300, behavior: 'instant'})
    const y0 = window.scrollY
    const ev = key('ArrowDown')
    T.eq(Math.round(window.scrollY - y0), 10, '↓ : 10 px')
    T.ok(ev.defaultPrevented, 'défilement du système empêché')
    key('ArrowUp')
    T.eq(Math.round(window.scrollY), Math.round(y0), '↑ : retour')
    key('ArrowDown', {shiftKey: true})
    T.eq(Math.round(window.scrollY - y0), 10, 'Maj sans effet')
    Preferences.set('scroll_fine_step', 25)
    window.scrollTo({top: 300, behavior: 'instant'})
    key('ArrowDown')
    T.eq(Math.round(window.scrollY - 300), 25, 'pas réglé (25 px)')
    // (⌘ + ↓ seul : toujours une hauteur de fenêtre)
    window.scrollTo({top: 0, behavior: 'instant'})
    key('ArrowDown', {altKey: false})
    T.eq(Math.round(window.scrollY), Math.round(window.innerHeight), '⌘ + ↓ inchangé')
  } finally {
    Preferences.set('scroll_fine_step', old)
    window.scrollTo({top: 0, behavior: 'instant'})
  }
})

T.test('préférence enregistrée pour l’application (vraie sauvegarde)', async () => {
  const old = Preferences.get('scroll_fine_step')
  try {
    Preferences.saveData('scroll_fine_step', 30)
    T.eq((await T.invoke('app:getDefaults')).scroll_fine_step, 30, 'enregistrée')
  } finally { Preferences.saveData('scroll_fine_step', old) }
})

T.test('section « Fenêtre » : bloc « À l’ouverture », puis « Défilement doux (⌘⌥↑/↓) »', async () => {
  PreferencesPanel.toggle() ; await T.wait(150)
  try {
    const head = [...panel().querySelectorAll('div.pref-group')].find(g => g.textContent == 'Fenêtre')
    T.ok(head, 'section « Fenêtre »')
    const block = head.nextElementSibling
    T.ok(block && block.classList.contains('lt-block'), 'bloc juste sous le titre')
    T.eq(block.querySelector('div.lt-gname').textContent, 'À l’ouverture', 'titre du bloc')
    for ( const k of ['window_width', 'window_height', 'last_scroll'] ) {
      T.ok(block.querySelector(`div.lt-box #pref-${k}`), `${k} dans le bloc`)
      const lock = panel().querySelector(`#lock-${k}`)
      T.ok(lock && lock.checked && lock.disabled, `${k} : cadenas fermé, inactif`)
      T.ok(lock.closest('label').classList.contains('locked'), `${k} : picto fermé`)
    }
    const row = block.nextElementSibling
    T.eq(row && row.querySelector('label').textContent, 'Défilement doux (⌘⌥↑/↓)', 'libellé, sous le bloc')
    T.ok(row.querySelector('#pref-scroll_fine_step'), 'champ')
    T.eq(row.querySelector('label.sub.inline') && row.querySelector('label.sub.inline').textContent, 'pas de', '« pas de » devant le champ')
    T.ok(row.querySelector('label.sub.inline').getBoundingClientRect().right <= row.querySelector('#pref-scroll_fine_step').getBoundingClientRect().left, '« pas de » avant le champ')
    T.eq(row.querySelector('span.pref-unit') && row.querySelector('span.pref-unit').textContent, 'px', 'unité')
    const lock = panel().querySelector('#lock-scroll_fine_step')
    T.ok(lock && !lock.disabled, 'cadenas « analyse » actif')
    T.eq(panel().querySelector('#pref-last_scroll').closest('.div-data').querySelector('button.btn-current').textContent, 'Défilement actuel', 'bouton « Défilement actuel »')
    // Titres des blocs : 15 px, capitale, à 3 px du bloc
    const names = [...panel().querySelectorAll('div.lt-block > div.lt-gname')]
    T.ok(names.length >= 4, 'titres des blocs')
    names.forEach(n => {
      const cs = getComputedStyle(n)
      T.eq([cs.fontSize, cs.marginBottom], ['15px', '3px'], `« ${n.textContent} » : taille, écart`)
      T.eq(n.textContent.charAt(0), n.textContent.charAt(0).toUpperCase(), `« ${n.textContent} » : capitale`)
    })
  } finally { PreferencesPanel.toggle() }
})
