// Participant d'un partage (#512) : panneaux utilisables et fermables
// (au-dessus du voile) ; tout ce qui agit sur l'analyse désactivé
const { Partage } = await T.imp('Partage')
const { App } = await T.imp('App')
const { setSpectator } = await T.imp('api')
const { MenusBar, spectatorBlocked } = await T.imp('MenusBar')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { Tools } = await T.imp('Tools')

async function asSpectator(fn){
  const spec0 = Partage.spectator
  const voile = document.createElement('div')
  voile.id = 'partage-voile'
  try {
    Partage.spectator = {}
    setSpectator(true)
    document.documentElement.classList.add('partage-spectateur')
    document.body.appendChild(voile)
    await fn()
  } finally {
    voile.remove()
    document.documentElement.classList.remove('partage-spectateur')
    setSpectator(false)
    Partage.spectator = spec0
  }
}

const center = el => { const r = el.getBoundingClientRect() ; return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)} }

T.test('préférences : ouvertes au-dessus du voile, fermées par la croix', async () => {
  await asSpectator(async () => {
    App.onMenuCommand('prefs')
    const pano = document.querySelector('#preferences-panel')
    await T.until(() => pano.checkVisibility(), 'panneau ouvert')
    const close = pano.querySelector('span.panneau-close')
    const {x, y} = center(close)
    T.eq(document.elementFromPoint(x, y), close, 'croix au premier plan (pas le voile)')
    await T.invoke('test:realClick', {x, y})
    await T.until(() => !pano.checkVisibility(), 'panneau fermé par un vrai clic')
  })
})

T.test('préférences : réglages de l’analyse inactifs, ceux de l’application actifs', async () => {
  await asSpectator(async () => {
    App.onMenuCommand('prefs')
    const pano = document.querySelector('#preferences-panel')
    await T.until(() => pano.checkVisibility(), 'panneau ouvert')
    T.ok(pano.querySelector('#pref-auto_update') && !pano.querySelector('#pref-auto_update').disabled, 'réglage de l’application actif')
    const analyseField = Array.from(pano.querySelectorAll('[id^="pref-"]')).find(f => f.id != 'pref-auto_update' && /^(INPUT|SELECT)$/.test(f.tagName) && !['auto_update', 'voice_mic_open', 'voice_delay', 'help_format'].includes(f.id.slice(5)))
    T.ok(analyseField && analyseField.disabled, 'réglage de l’analyse inactif')
    T.ok(pano.querySelector('button.btn-defaults').disabled, '« Valeurs par défaut » inactif')
    PreferencesPanel.toggle()
  })
  // Hors partage : tout redevient actif à l'ouverture suivante
})

T.test('commandes qui agissent sur l’analyse refusées', async () => {
  await asSpectator(async () => {
    const before = !!Tools.panneau.isOpened
    App.onMenuCommand('toolsPanel')
    await T.wait(100)
    T.eq(!!Tools.panneau.isOpened, before, 'boîte à outils non ouverte')
  })
})

T.test('menus dynamiques : marque, sélection inactifs ; affichage actif', async () => {
  await asSpectator(async () => {
    T.ok(spectatorBlocked('amark_menu', 'x'), 'menu « Marque »')
    T.ok(spectatorBlocked('selection_tool', 'x'), 'menu « Sélection »')
    T.ok(spectatorBlocked('options_tool', 'cancel'), '« Annuler »')
    T.no(spectatorBlocked('options_tool', 'toggleGridV'), 'grille (affichage)')
    const opt = MenusBar.describe().find(m => m.id == 'amark_menu').items.find(i => i.label)
    T.eq(opt && opt.enabled, false, 'élément du menu « Marque » grisé')
  })
  T.no(spectatorBlocked('amark_menu', 'x'), 'hors partage : actif')
})
