// Commande vocale (manuel, « Commande vocale » ; cf.
// .claude/commande_vocale.md) : modèle Vosk dans une fenêtre cachée
// (règles propres), grammaire des commandes, phrases dites par la voix
// de synthèse de macOS ; menus, mute (deux fois « m »), picto, marques
// posées sous la souris ou à la mesure dite, commande dite en plusieurs
// fois
const { parseCommand } = await T.imp('lib/voiceCommands')

const said = cmd => cmd && cmd !== 'partial' ? [cmd.kind, cmd.type, cmd.subtype, cmd.content, cmd.at && cmd.at.measure, cmd.measure].filter(x => x != null).join(' ') : String(cmd)

T.test('phrases dites → commandes (fenêtre cachée, modèle, grammaire des commandes)', async () => {
  const phrases = {
      'fa septième':                     'mark acc F7'
    , 'mi septième diminuée':            'mark acc E7-'
    , 'mi sept diminué':                 'mark acc E7-'
    , 'si bémol mineur':                 'mark acc B-m'
    , 'do sur mi':                       'mark acc C/e'
    , 'modulation en ré mineur':         'mark mod Dm'
    , 'tonique quarte et sixte':         'mark har I46'
    , 'dominante deuxième renversement': 'mark har V**'
    , 'cinq de cinq':                    'mark har V/V'
    , 'cadence plagale':                 'mark cad pla'
    , 'appogiature':                     'mark not ap'
    , 'mesure vingt-trois, fin de partie': 'mark frm prtz 23'
    , 'aller à la mesure douze':         'goto 12'
    , 'diviser la fenêtre':              'split'
  }
  const setup = await T.invoke('test:voiceSetup', {phrases: Object.keys(phrases)})
  if ( setup.skip ) return T.ok(true, 'voix de synthèse : macOS seulement')
  T.ok(await T.invoke('voice:hasModel'), 'modèle présent')
  const heard = [], ids = [], speech = []
  window.api.on('voice:heard', ({text, id}) => { heard.push(text) ; ids.push(id) })
  window.api.on('voice:speech', ({id}) => speech.push(id))
  const firsts = []
  for ( const f of setup.files ) {
    const n = heard.length
    firsts.push(speech.length)
    await T.invoke('voice:start', {test: f})
    await T.until(() => heard.length > n, `entendu (${f})`, 60000)
    await T.invoke('voice:stop')
  }
  T.eq(heard.map(h => said(parseCommand(h))), Object.values(phrases), `commandes (${heard.join(' | ')})`)
  // Début de la parole signalé avant la phrase rendue, et rattaché à elle
  T.ok(ids.every(id => null != id), `phrases rattachées à un début de parole (${ids.join(', ')})`)
  T.ok(ids.every((id, i) => speech.indexOf(id) >= 0 && speech.indexOf(id) < (firsts[i + 1] ?? speech.length)), 'début de parole de la phrase elle-même')
})

T.test('menus « Options > Commande vocale » et « Outils > Commande vocale » : Activer/Désactiver, Aide', async () => {
  const { t } = await T.imp('i18n')
  const { Voice } = await T.imp('Voice')
  const menu = document.querySelector('select#voice_menu')
  T.ok(document.querySelector('select#options_tool option[data-submenu="voice_menu"]'), 'sous-menu de « Options »')
  const mic = menu.querySelector('option[value="mic"]')
  T.eq(Array.from(menu.options).slice(1).map(o => o.textContent), ['Activer', 'Micro ouvert (m m)', 'Aide'], 'libellés « Options > Commande vocale »')
  T.eq([mic.dataset.checked, mic.disabled], ['false', true], 'désactivée : « Micro ouvert » décoché, grisé')
  const tools = [t('ui.menu.tools_menu'), 'Commande vocale']
  T.eq(await T.invoke('test:appMenuLabels', {path: tools}), ['Activer', 'Micro ouvert (m m)', 'Aide'], '« Outils > Commande vocale »')
  // Activée, micro ouvert (sans modèle à charger : fenêtre cachée non ouverte)
  Voice.on = true ; Voice.muted = false ; Voice.updateUI() ; Voice.syncMenu()
  await T.wait(200)
  T.eq(Array.from(menu.options).slice(1).map(o => o.textContent), ['Désactiver', 'Micro ouvert (m m)', 'Aide'], '« Options » : Désactiver')
  T.eq([mic.dataset.checked, mic.disabled], ['true', false], '« Micro ouvert » coché')
  T.eq(await T.invoke('test:appMenuLabels', {path: tools}), ['Désactiver', 'Micro ouvert (m m)', 'Aide'], '« Outils » : Désactiver')
  const toolsMic = () => T.invoke('test:appMenu', {path: [...tools, 'Micro ouvert (m m)']})
  T.eq((await toolsMic()).checked, true, '« Outils > … > Micro ouvert » coché')
  // Micro fermé par le menu « Options »
  menu.selectedIndex = Array.from(menu.options).indexOf(mic)
  menu.dispatchEvent(new Event('change'))
  await T.wait(200)
  T.ok(Voice.muted, 'menu « Micro ouvert » : micro fermé')
  T.eq(mic.dataset.checked, 'false', '« Options » : décoché')
  T.eq((await toolsMic()).checked, false, '« Outils » : décoché')
  // Rouvert par le menu « Outils »
  await T.invoke('test:appMenu', {path: [...tools, 'Micro ouvert (m m)'], click: true})
  await T.until(() => !Voice.muted, '« Outils > … > Micro ouvert » : micro ouvert')
  Voice.on = false ; Voice.muted = true ; Voice.updateUI() ; Voice.syncMenu()
  await T.wait(200)
})

T.test('picto de l’oreille ; muette à l’activation ; deux fois « m » : écoute / muette', async () => {
  const { Voice } = await T.imp('Voice')
  const ear = document.querySelector('#titlebar #voice-ear')
  T.ok(ear && ear.querySelector('svg'), 'picto dans la bande du haut')
  T.ok(ear.classList.contains('hidden'), 'désactivée : pas de picto')
  Voice.on = true ; Voice.muted = true ; Voice.updateUI()
  T.no(ear.classList.contains('hidden'), 'activée : picto')
  T.ok(ear.classList.contains('muted'), 'muette : gris barré')
  T.eq(getComputedStyle(ear.querySelector('line.slash')).display, 'inline', 'barre visible')
  await T.invoke('test:realKey', {key: 'm'})
  await T.invoke('test:realKey', {key: 'm'})
  T.no(Voice.muted, 'deux « m » : écoute')
  T.no(ear.classList.contains('muted'), 'écoute : vert')
  T.eq(getComputedStyle(ear.querySelector('line.slash')).display, 'none', 'barre masquée')
  T.eq(getComputedStyle(ear).color, 'rgb(46, 204, 64)', 'vert')
  await T.invoke('test:realKey', {key: 'm'})
  await T.wait(700)
  await T.invoke('test:realKey', {key: 'm'})
  T.no(Voice.muted, '« m » trop espacés : rien')
  await T.invoke('test:realKey', {key: 'm'})
  T.ok(Voice.muted, 'deux « m » : muette')
  // Muette : rien d'exécuté
  const { AObjet } = await T.imp('AObjet')
  const n = AObjet.items.length
  Voice.onHeard('fa septième')
  T.eq(AObjet.items.length, n, 'muette : aucune marque')
  Voice.on = false ; Voice.updateUI()
})

T.test('marques sous la souris : accord, harmonie, sous-type direct ; inconnu : rien', async () => {
  const { Voice } = await T.imp('Voice')
  const { AObjet } = await T.imp('AObjet')
  const before = new Set(AObjet.items.map(m => m.id))
  const made = () => AObjet.items.filter(m => !before.has(m.id))
  Voice.on = true ; Voice.muted = false
  try {
    Voice.mouse = {pageX: 600, pageY: window.scrollY + 500}
    Voice.onHeard('fa septième', 1000)
    const r = made()[0] && made()[0].obj.getBoundingClientRect()
    T.ok(r && Math.abs(r.left + window.scrollX - 600) < 80 && Math.abs(r.top - 500) < 80, 'sous la souris')
    Voice.onHeard('dominante', 10000)
    Voice.onHeard('appogiature chromatique', 20000)
    Voice.onHeard('cadence parfaite', 30000)
    Voice.onHeard('bonjour', 40000)
    T.eq(made().map(m => [m.type, m.subtype || null, m.content]), [['acc', null, 'F7'], ['har', null, 'V'], ['not', 'ac', 'AC'], ['cad', 'par', 'I']], 'marques')
    Voice.on = false
    Voice.onHeard('do', 50000)
    T.eq(made().length, 4, 'désactivée : rien')
  } finally {
    made().forEach(m => AObjet.remove(m))
    Voice.on = false ; Voice.muted = true
  }
})

T.test('commande dite en plusieurs fois (moins de 3 s) : marque complétée', async () => {
  const { Voice } = await T.imp('Voice')
  const { AObjet } = await T.imp('AObjet')
  const before = new Set(AObjet.items.map(m => m.id))
  const made = () => AObjet.items.filter(m => !before.has(m.id)).map(m => [m.type, m.content])
  Voice.on = true ; Voice.muted = false ; Voice.pending = null
  // (délai de 3 s : temps des phrases ci-dessous)
  const { Preferences: P3 } = await T.imp('Preferences') ; P3.set('voice_delay', 3)
  try {
    Voice.mouse = {pageX: 500, pageY: window.scrollY + 450}
    Voice.onHeard('fa', 1000)
    T.eq(made(), [['acc', 'F']], '« fa » : F')
    Voice.onHeard('septième', 2500)
    T.eq(made(), [['acc', 'F7']], '+ « septième » (1,5 s) : F7')
    Voice.onHeard('sur', 4000)
    Voice.onHeard('mi', 5000)
    T.eq(made(), [['acc', 'F7/e']], '+ « sur », « mi » : F7/e')
    Voice.onHeard('septième', 9000)
    T.eq(made(), [['acc', 'F7/e']], '+ « septième » après 4 s : rien')
    Voice.onHeard('sol', 10000)
    T.eq(made(), [['acc', 'F7/e'], ['acc', 'G']], 'nouvel accord')
    Voice.onHeard('tonique', 11000)
    T.eq(made(), [['acc', 'F7/e'], ['acc', 'G'], ['har', 'I']], '« sol tonique » invalide : « tonique » seule')
  } finally {
    P3.set('voice_delay', 1)
    AObjet.items.filter(m => !before.has(m.id)).forEach(m => AObjet.remove(m))
    Voice.on = false ; Voice.muted = true ; Voice.pending = null
  }
})

T.test('« Mesure <n> [<emplacement>] <marque> » : à la mesure, hauteur naturelle ou alignée', async () => {
  const { Voice } = await T.imp('Voice')
  const { AObjet } = await T.imp('AObjet')
  const { Forme } = await T.imp('Forme')
  const { Systeme } = await T.imp('Systeme')
  const before = new Set(AObjet.items.map(m => m.id))
  const made = () => AObjet.items.filter(m => !before.has(m.id))
  Voice.on = true ; Voice.muted = false ; Voice.pending = null
  const mes = n => Forme.measureMarks.find(m => m.number == n).mark
  // (délai de 3 s : temps des phrases ci-dessous)
  const { Preferences: P3 } = await T.imp('Preferences') ; P3.set('voice_delay', 3)
  try {
    Voice.onHeard('mesure trois tonique', 1000)
    const har = made()[0]
    T.eq(har && [har.type, har.content], ['har', 'I'], 'harmonie posée')
    T.eq(Forme.measureOf(har), 3, 'à la mesure 3')
    const sys = Systeme.getSystemeAssociated(mes(3))
    const rs = sys.obj.getBoundingClientRect(), rh = har.obj.getBoundingClientRect()
    T.ok(rh.top >= rs.bottom - 2, 'sous le système')
    T.ok(Math.abs(rh.left - Forme.measureRect(mes(3)).left) < 4, 'au début de la mesure')
    Voice.onHeard('mesure deux milieu dominante', 10000)
    const har2 = made()[1]
    T.ok(har2 && Math.abs(har2.obj.getBoundingClientRect().top - rh.top) < 2, 'alignée sur l’autre harmonie du système')
    const m2 = Forme.measureRect(mes(2)).left, m3 = Forme.measureRect(mes(3)).left
    T.ok(har2 && Math.abs(har2.obj.getBoundingClientRect().left - (m2 + m3) / 2) < 4, 'au milieu de la mesure 2')
    Voice.onHeard('mesure deux fin do', 20000)
    const acc = made()[2]
    T.ok(acc && Math.abs(acc.obj.getBoundingClientRect().right - m3) < 3, '« fin » : bord droit sur la fin de la mesure')
    T.ok(acc && Math.abs(acc.obj.getBoundingClientRect().bottom - (sys.inkRect.top - 8)) < 2, 'accord au-dessus du signe le plus haut')
    // Mesure dite en deux fois
    Voice.onHeard('mesure quatre', 30000)
    T.eq(made().length, 3, '« mesure quatre » : attend la marque')
    Voice.onHeard('appogiature', 31000)
    T.eq(made()[3] && [made()[3].subtype, Forme.measureOf(made()[3])], ['ap', 4], '+ « appogiature » : à la mesure 4')
    // Mesure inexistante : rien
    Voice.onHeard('mesure neuf cent quatre vingt dix neuf tonique', 40000)
    T.eq(made().length, 4, 'mesure inexistante : rien')
  } finally {
    P3.set('voice_delay', 1)
    made().forEach(m => AObjet.remove(m))
    Voice.on = false ; Voice.muted = true ; Voice.pending = null
  }
})

T.test('« aller à la mesure <n> » et « diviser la fenêtre »', async () => {
  const { Voice } = await T.imp('Voice')
  const { Forme } = await T.imp('Forme')
  const { Split } = await T.imp('Split')
  Voice.on = true ; Voice.muted = false ; Voice.pending = null
  try {
    window.scrollTo({top: 0})
    const last = Forme.lastMeasure
    Voice.onHeard(`aller à la mesure ${last}`, 1000)
    T.ok(window.scrollY > 0, `défilement jusqu’à la mesure ${last}`)
    const calls = []
    const orig = Split.toggle
    Split.toggle = () => calls.push(1)
    try { Voice.onHeard('diviser la fenêtre', 10000) } finally { Split.toggle = orig }
    T.eq(calls.length, 1, 'fenêtre scindée')
  } finally {
    Voice.on = false ; Voice.muted = true ; Voice.pending = null
    window.scrollTo({top: 0})
  }
})

T.test('signes le plus haut et le plus bas de chaque système : calculés, enregistrés, recalculés après correction', async () => {
  const { Systeme } = await T.imp('Systeme')
  const sys = Systeme.all[0]
  await T.until(() => Array.isArray(sys.data.ink), 'calculés au chargement')
  const [top, bottom] = sys.data.ink
  T.ok(top > 0 && top < bottom && bottom <= 1, `proportions de la hauteur (${top}, ${bottom})`)
  T.eq(sys.data2save.ink, sys.data.ink, 'enregistrés avec le système')
  const r = sys.obj.getBoundingClientRect(), ir = sys.inkRect
  T.ok(Math.abs(ir.top - (r.top + top * r.height)) < 1 && ir.bottom <= r.bottom + 1, 'position à l’écran')
  sys.data.ink = [0.5, 0.6]
  sys.reloadImage()
  await T.until(() => sys.data.ink[0] == top, 'recalculés après correction de l’image')
})

T.test('« motif », « partie » : marque créée aussitôt (forme : cadre), ouverte en édition', async () => {
  const { Voice } = await T.imp('Voice')
  const { AObjet } = await T.imp('AObjet')
  const before = new Set(AObjet.items.map(m => m.id))
  const made = () => AObjet.items.filter(m => !before.has(m.id))
  Voice.on = true ; Voice.muted = false ; Voice.pending = null
  try {
    Voice.mouse = {pageX: 600, pageY: window.scrollY + 400}
    Voice.onHeard('motif', 1000)
    const mot = made()[0]
    T.eq(mot && [mot.type, mot.content], ['mot', 'Motif'], 'motif créé aussitôt, valeur par défaut')
    T.ok(mot && mot.editor && !mot.editor.obj.classList.contains('hidden'), 'ouvert en édition')
    mot && mot.editor && mot.editor.hide && mot.editor.hide()
    Voice.onHeard('partie', 10000)
    const prt = made()[1]
    T.eq(prt && [prt.type, prt.subtype], ['frm', 'prt'], '« partie » : version cadre')
    prt && prt.editor && prt.editor.hide && prt.editor.hide()
  } finally {
    made().forEach(m => AObjet.remove(m))
    Voice.on = false ; Voice.muted = true ; Voice.pending = null
  }
})

T.test('« supprimer », « annuler », « annuler la commande »', async () => {
  const { Voice } = await T.imp('Voice')
  const { AObjet } = await T.imp('AObjet')
  const before = new Set(AObjet.items.map(m => m.id))
  const made = () => AObjet.items.filter(m => !before.has(m.id)).map(m => [m.type, m.content])
  Voice.on = true ; Voice.muted = false ; Voice.pending = null ; Voice.last = null
  // (délai de 3 s : temps des phrases ci-dessous)
  const { Preferences: P3 } = await T.imp('Preferences') ; P3.set('voice_delay', 3)
  try {
    Voice.mouse = {pageX: 500, pageY: window.scrollY + 450}
    // « annuler » : dernière partie, puis toute la commande
    Voice.onHeard('fa', 1000)
    Voice.onHeard('septième', 2000)
    Voice.onHeard('sur', 2500)
    Voice.onHeard('mi', 3000)
    T.eq(made(), [['acc', 'F7/e']], 'F7/e')
    Voice.onHeard('annuler', 3500)
    T.eq(made(), [['acc', 'F7']], '« annuler » : F7')
    Voice.onHeard('annuler', 4000)
    T.eq(made(), [['acc', 'F']], '« annuler » : F')
    Voice.onHeard('annuler', 4500)
    T.eq(made(), [], '« annuler » (une seule partie) : commande annulée')
    // Commande finie (plus de 3 s) : « annuler » l'annule
    Voice.onHeard('sol', 10000)
    Voice.onHeard('annuler', 20000)
    T.eq(made(), [], 'commande finie annulée')
    // « annuler la commande » : toute la commande en cours
    Voice.onHeard('do', 30000)
    Voice.onHeard('mineur', 31000)
    T.eq(made(), [['acc', 'Cm']], 'Cm')
    Voice.onHeard('annuler la commande', 32000)
    T.eq(made(), [], '« annuler la commande » : commande annulée')
    // ... ou la dernière exécutée
    Voice.onHeard('dominante', 40000)
    Voice.onHeard('annuler la commande', 50000)
    T.eq(made(), [], 'dernière commande annulée')
    // « supprimer » : marques sélectionnées, sans validation
    const a = await T.mark({type: 'acc', content: 'D', top: window.scrollY + 300, left: 400})
    const b = await T.mark({type: 'acc', content: 'E', top: window.scrollY + 300, left: 500})
    AObjet.deselectAll()
    AObjet.addToSelection(a) ; AObjet.addToSelection(b)
    Voice.onHeard('supprimer', 60000)
    T.no(AObjet.get(a.id) || AObjet.get(b.id), '« supprimer » : marques sélectionnées supprimées')
  } finally {
    P3.set('voice_delay', 1)
    AObjet.items.filter(m => !before.has(m.id)).forEach(m => AObjet.remove(m))
    Voice.on = false ; Voice.muted = true ; Voice.pending = null ; Voice.last = null
  }
})

T.test('marque posée à la position de la souris au DÉBUT de la parole, même si la souris est partie ailleurs', async () => {
  const { Voice } = await T.imp('Voice')
  const { AObjet } = await T.imp('AObjet')
  const before = new Set(AObjet.items.map(m => m.id))
  const made = () => AObjet.items.filter(m => !before.has(m.id))
  const at = m => { const r = m.obj.getBoundingClientRect() ; return [r.left + window.scrollX, r.top + window.scrollY] }
  Voice.on = true ; Voice.muted = false ; Voice.pending = null ; Voice.speechMouse.clear()
  try {
    // Première phrase commencée en A, deuxième en B, rendues après que la
    // souris est en C
    Voice.mouse = {pageX: 300, pageY: 500} ; Voice.onSpeechStart(1)
    Voice.mouse = {pageX: 900, pageY: 700} ; Voice.onSpeechStart(2)
    Voice.mouse = {pageX: 1500, pageY: 900}
    Voice.onHeard('fa septième', 10000, 1)
    Voice.onHeard('sol', 20000, 2)
    const [m1, m2] = made()
    T.ok(m1 && m2, 'deux marques')
    const [x1, y1] = at(m1), [x2, y2] = at(m2)
    T.ok(Math.abs(x1 - 300) < 80 && Math.abs(y1 - 500) < 80, `première en A (${Math.round(x1)}, ${Math.round(y1)})`)
    T.ok(Math.abs(x2 - 900) < 80 && Math.abs(y2 - 700) < 80, `deuxième en B (${Math.round(x2)}, ${Math.round(y2)})`)
    // « accord » (suite attendue) : position du début de la parole aussi
    Voice.closeOpen()
    Voice.mouse = {pageX: 600, pageY: 1100} ; Voice.onSpeechStart(3)
    Voice.mouse = {pageX: 1500, pageY: 300}
    Voice.onHeard('accord', 30000, 3)
    await T.wait(Number(Voice.pending ? 1200 : 0))
    const m3 = made()[2]
    T.ok(m3, 'troisième marque')
    const [x3, y3] = m3 ? at(m3) : [0, 0]
    T.ok(Math.abs(x3 - 600) < 80 && Math.abs(y3 - 1100) < 80, `« accord » au début de la parole (${Math.round(x3)}, ${Math.round(y3)})`)
    // Sans début de parole connu : position courante
    Voice.closeOpen()
    Voice.mouse = {pageX: 1200, pageY: 600}
    Voice.onHeard('do', 40000, null)
    const m4 = made()[3]
    const [x4, y4] = m4 ? at(m4) : [0, 0]
    T.ok(Math.abs(x4 - 1200) < 80 && Math.abs(y4 - 600) < 80, `sans début connu : souris (${Math.round(x4)}, ${Math.round(y4)})`)
  } finally {
    Voice.closeOpen()
    AObjet.items.filter(m => !before.has(m.id)).forEach(m => AObjet.remove(m))
    Voice.on = false ; Voice.muted = true ; Voice.pending = null ; Voice.last = null ; Voice.heardMouse = null
  }
})

T.test('préférence « Micro de commande vocale » : « ouvert à l’activation », cochée par défaut, branchée', async () => {
  const { Voice } = await T.imp('Voice')
  const { Preferences } = await T.imp('Preferences')
  const { PreferencesPanel } = await T.imp('PreferencesPanel')
  T.eq(Preferences.get('voice_mic_open'), true, 'cochée par défaut')
  T.ok(Voice.micAtActivation(), 'micro ouvert à l’activation')
  PreferencesPanel.isBuilt || PreferencesPanel.build()
  const cb = document.querySelector('#pref-voice_mic_open')
  const row = cb && cb.closest('div.type-valeur')
  T.eq(row && row.querySelector('label').textContent, 'Micro', 'libellé')
  T.eq(row && row.querySelector('label.cb-label').textContent, 'ouvert à l’activation', 'libellé de la case')
  const groups = Array.from(document.querySelectorAll('#preferences-panel div.pref-group, #preferences-panel div.type-valeur'))
  const heads = groups.filter(e => e.classList.contains('pref-group'))
  const iv = heads.findIndex(h => h.textContent.trim() == 'Commande vocale')
  T.eq(heads[iv - 1] && heads[iv - 1].textContent.trim(), 'Grille et alignement', 'section « Commande vocale » sous « Grille et alignement » (#493)')
  const start = groups.indexOf(heads[iv]), end = groups.indexOf(heads[iv + 1])
  T.ok(groups.indexOf(row) > start && groups.indexOf(row) < end, 'micro dans « Commande vocale »')
  Preferences.set('voice_mic_open', false)
  T.no(Voice.micAtActivation(), 'décochée : micro fermé à l’activation')
  Preferences.set('voice_mic_open', true)
})

T.test('préférence « Délai max entre parties de commande » : 1 s par défaut, de 0 à 5 s au dixième, branchée', async () => {
  const { Voice, voiceDelay } = await T.imp('Voice')
  const { AObjet } = await T.imp('AObjet')
  const { Preferences } = await T.imp('Preferences')
  const { PreferencesPanel } = await T.imp('PreferencesPanel')
  T.eq(Preferences.get('voice_delay'), 1, '1 s par défaut')
  T.eq(voiceDelay(), 1000, 'délai de 1000 ms')
  PreferencesPanel.isBuilt || PreferencesPanel.build()
  const field = document.querySelector('#pref-voice_delay')
  const row = field && field.closest('div.type-valeur')
  T.eq(row && row.querySelector('label').textContent, 'Délai entre parties', 'libellé')
  T.no(row && row.querySelector('input[type="range"]'), 'sans curseur')
  T.eq((await T.imp('Preferences_AppData')).PreferencesAppData.voice_delay.step, 0.1, 'au dixième')
  const groups = Array.from(document.querySelectorAll('#preferences-panel div.pref-group, #preferences-panel div.type-valeur'))
  const heads = groups.filter(e => e.classList.contains('pref-group'))
  const iv = heads.findIndex(h => h.textContent.trim() == 'Commande vocale')
  T.ok(groups.indexOf(row) > groups.indexOf(heads[iv]) && groups.indexOf(row) < groups.indexOf(heads[iv + 1]), 'section « Commande vocale »')
  // Branchement : « accord » attend la suite le temps du délai, puis la
  // marque est créée
  const before = new Set(AObjet.items.map(m => m.id))
  const made = () => AObjet.items.filter(m => !before.has(m.id))
  Voice.on = true ; Voice.muted = false ; Voice.pending = null ; Voice.mouse = {pageX: 400, pageY: 600}
  try {
    // Enregistrée comme préférence de l'application, sans erreur
    await T.invoke('app:setPref', {key: 'voice_delay', value: 0})
    T.eq((await T.invoke('app:getPrefs')).voice_delay, 0, 'enregistrée (0)')
    await T.invoke('app:setPref', {key: 'voice_mic_open', value: true})
    await T.invoke('app:setPref', {key: 'voice_delay', value: 1})
    Preferences.set('voice_delay', 0.4)
    T.eq(voiceDelay(), 400, 'délai réglé à 0,4 s')
    Voice.onHeard('accord')
    await T.wait(150)
    T.eq(made().length, 0, 'avant le délai : rien')
    await T.wait(450)
    T.eq(made().length, 1, 'après le délai : marque créée')
    Voice.closeOpen()
    // Suite dite après le délai : commande nouvelle
    Voice.onHeard('fa', 1000) ; Voice.onHeard('septième', 1000 + 500)
    T.eq(made().filter(m => m.type == 'acc').map(m => m.content).pop(), 'F', 'suite après 0,4 s : non enchaînée')
  } finally {
    Voice.closeOpen && Voice.closeOpen()
    AObjet.items.filter(m => !before.has(m.id)).forEach(m => AObjet.remove(m))
    Preferences.set('voice_delay', 1)
    Voice.on = false ; Voice.muted = true ; Voice.pending = null ; Voice.last = null
  }
})

T.test('« petit texte », « grand texte », « texte moyen », « texte mini » : texte de la taille dite', async () => {
  const { Voice } = await T.imp('Voice')
  const { AObjet } = await T.imp('AObjet')
  const before = new Set(AObjet.items.map(m => m.id))
  const made = () => AObjet.items.filter(m => !before.has(m.id))
  Voice.on = true ; Voice.muted = false ; Voice.pending = null
  try {
    Voice.mouse = {pageX: 600, pageY: window.scrollY + 400}
    let now = 1000
    for ( const said of ['petit texte', 'grand texte', 'texte moyen', 'texte mini'] ) {
      Voice.onHeard(said, now += 10000)
      made().forEach(m => m.editor && m.editor.hide && m.editor.hide())
    }
    T.eq(made().map(m => [m.type, m.subtype]), [['txt', 'size3'], ['txt', 'size1'], ['txt', 'size2'], ['txt', 'size4']], 'textes')
  } finally {
    made().forEach(m => AObjet.remove(m))
    Voice.on = false ; Voice.muted = true ; Voice.pending = null
  }
})

T.test('pédale, puis cadence, puis tonique : chaque commande ferme ce que la précédente a laissé ouvert ; raccourcis et « m m » rendus', async () => {
  const { Voice } = await T.imp('Voice')
  const { AObjet } = await T.imp('AObjet')
  const { voiceDelay } = await T.imp('Voice')
  const VOICE_DELAY = voiceDelay()
  const before = new Set(AObjet.items.map(m => m.id))
  const made = () => AObjet.items.filter(m => !before.has(m.id)).map(m => [m.type, m.subtype || null, m.content])
  const base = document.querySelectorAll('div.container_getter_in_list:not(.hidden)').length
  const lists = () => document.querySelectorAll('div.container_getter_in_list:not(.hidden)').length - base
  Voice.on = true ; Voice.muted = false ; Voice.pending = null
  try {
    Voice.mouse = {pageX: 600, pageY: window.scrollY + 400}
    Voice.onHeard('pédale')
    await T.wait(VOICE_DELAY + 300)
    T.eq(made(), [['ped', null, '5']], 'pédale (valeur par défaut), en édition')
    T.ok(document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName), 'champ d’édition')
    Voice.mouse = {pageX: 900, pageY: window.scrollY + 400}
    Voice.onHeard('cadence')
    T.eq(lists(), 0, '« cadence » seule : le sous-type est attendu, aucune liste')
    Voice.onHeard('parfaite')
    T.eq(made(), [['ped', null, '5'], ['cad', 'par', 'I']], 'cadence parfaite')
    T.eq(lists(), 0, 'aucune liste restée ouverte')
    T.no(document.activeElement && document.activeElement.tagName == 'INPUT', 'champ de la pédale fermé, cadence pas en édition')
    Voice.mouse = {pageX: 1200, pageY: window.scrollY + 400}
    Voice.onHeard('tonique', Date.now() + 10000)
    T.eq(made().length, 3, '« tonique » : harmonie')
    // « m m » encore actif
    await T.invoke('test:realKey', {key: 'm'})
    await T.invoke('test:realKey', {key: 'm'})
    T.ok(Voice.muted, '« m m » : micro fermé')
    // « cadence » sans suite : liste des cadences au bout de 3 s, fermée
    // par la commande suivante
    Voice.muted = false
    Voice.onHeard('cadence')
    await T.wait(VOICE_DELAY + 300)
    T.eq(lists(), 1, '« cadence » sans suite : liste des cadences')
    Voice.onHeard('dominante', Date.now() + 10000)
    T.eq(lists(), 0, 'commande suivante : liste fermée')
  } finally {
    AObjet.items.filter(m => !before.has(m.id)).forEach(m => AObjet.remove(m))
    Voice.on = false ; Voice.muted = true ; Voice.pending = null
  }
})

T.test('⌘ + Maj + v : commande vocale activée/désactivée ; raccourci dans les deux menus (#429)', async () => {
  const { t } = await T.imp('i18n')
  const { Voice } = await T.imp('Voice')
  const opt = document.querySelector('select#voice_menu option[value="toggle"]')
  T.eq(opt.dataset.accelerator, 'CmdOrCtrl+Shift+V', '« Options > Commande vocale > Activer »')
  const first = (await T.invoke('test:appMenuLabels', {path: [t('ui.menu.tools_menu'), 'Commande vocale']}))[0]
  const r = await T.invoke('test:appMenu', {path: [t('ui.menu.tools_menu'), 'Commande vocale', first]})
  T.eq(r.accelerator, 'CmdOrCtrl+Shift+V', '« Outils > Commande vocale > Activer »')
  const calls = []
  const orig = Voice.toggle
  Voice.toggle = () => calls.push(1)
  try {
    await T.invoke('test:realKey', {key: 'v', cmd: true, modifiers: ['shift']})
    await T.until(() => calls.length == 1, '⌘ + Maj + v : bascule')
  } finally { Voice.toggle = orig }
})

T.test('micro muet, fenêtre de reconnaissance perdue : erreur affichée, commande vocale désactivée', async () => {
  const { t } = await T.imp('i18n')
  const { Voice } = await T.imp('Voice')
  for ( const key of ['silent_microphone', 'crashed'] ) {
    Voice.on = true
    await T.invoke('voice:status', {errorKey: key})
    await T.until(() => !Voice.on, `${key} : commande vocale désactivée`)
    await T.until(() => document.body.textContent.includes(t(`errors.voice.${key}`)), `${key} : message affiché`)
  }
})
