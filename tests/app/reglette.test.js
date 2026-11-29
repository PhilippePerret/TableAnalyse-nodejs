// Réglette des accords et des harmonies (#309, cf. .claude/reglette_309.md) :
// préférences (section « Réglette des accords et harmonies »), valeurs les
// plus utilisées en premier, actualisation, duplication par glisser
// (événements réels, page défilée), taille, aspect, transparence,
// positions (même position : une réglette), escamotage ; menu
// contextuel « Sélectionner tous » (#310)
const { AObjet } = await T.imp('AObjet')
const { Preferences } = await T.imp('Preferences')
const { Reglette } = await T.imp('Reglette')

const panel = () => document.querySelector('#preferences-panel')
const bars = () => [...document.querySelectorAll('div.reglette')]
const tilesOf = bar => [...bar.querySelectorAll('div.rg-tile')].map(t => t.title)
const setSelect = (key, v) => { const el = document.querySelector(`#pref-${key}`) ; el.value = v ; el.dispatchEvent(new Event('change')) }
const setCheck = (key, v) => { const el = document.querySelector(`#pref-${key}`) ; el.checked == v || el.click() }
const setNumber = (key, v) => { const el = document.querySelector(`#pref-${key}`) ; el.value = String(v) ; el.dispatchEvent(new Event('change')) }
const newIds = () => { const before = new Set(AObjet.items.map(m => m.id)) ; return () => AObjet.items.filter(m => !before.has(m.id)) }
// Valeurs attendues : les plus utilisées en premier, puis ordre alphabétique
const expected = type => {
  const count = {}
  AObjet.items.filter(m => m.type == type && String(m.content ?? '').trim()).forEach(m => { const c = String(m.content).trim() ; count[c] = (count[c] || 0) + 1 })
  // (taux d'itérations minimales, #319)
  const max = Math.max(0, ...Object.values(count))
  const rate = Number(Preferences.get('reglette_min_rate'))
  return Object.keys(count).filter(c => count[c] * 100 >= rate * max).sort((a, b) => count[b] - count[a] || a.localeCompare(b, undefined, {numeric: true}))
}
const reset = () => {
  setCheck('reglette_hideable', false)
  setSelect('reglette_position_acc', 'left') ; setSelect('reglette_position_har', 'left')
  setSelect('reglette_aspect', 'dark') ; setSelect('reglette_size', 'large')
  setNumber('reglette_transparency', 70)
  setNumber('reglette_min_rate', 10)
}

const made = []
for ( const [c, n] of [['G7', 3], ['Dm7', 2]] ) for ( let i = 0 ; i < n ; ++i ) made.push(await T.mark({type: 'acc', content: c, top: 700, left: 200 + made.length * 60}))
for ( const [c, n] of [['V/V', 3], ['II7', 2]] ) for ( let i = 0 ; i < n ; ++i ) made.push(await T.mark({type: 'har', content: c, top: 800, left: 200 + made.length * 60}))
await T.wait(300)

T.test('préférences : section « Réglette des accords et harmonies » (après « Marques »), libellés et choix exacts', async () => {
  const titles = [...panel().querySelectorAll('div.pref-group')].map(d => d.textContent)
  T.eq(titles[titles.indexOf('Marques') + 1], 'Réglette des accords et harmonies', 'section')
  const group = [...panel().querySelectorAll('div.pref-group')].find(d => d.textContent == 'Réglette des accords et harmonies')
  const labels = []
  for ( let e = group.nextElementSibling ; e && !e.classList.contains('pref-group') ; e = e.nextElementSibling ) {
    const l = e.querySelector('label') ; l && labels.push(l.textContent)
  }
  T.eq(labels, ['Réglette des accords', 'Réglette des harmonies', 'Réglette escamotable', 'Aspect', 'Transparence', 'Taille des marques', 'Taux d’itérations minimales'], 'libellés')
  const it = document.querySelector('#pref-reglette_min_rate').closest('.div-data')
  T.eq([...it.querySelectorAll('button.pref-step')].map(b => b.textContent), ['<', '>'], 'taux : boutons < et >')
  const range = it.querySelector('input[type="range"]')
  T.eq([range.min, range.max, range.step], ['10', '60', '0.5'], 'curseur de 10 à 60 %, pas de 0,5')
  T.eq(getComputedStyle(document.querySelector('#pref-reglette_min_rate')).display, 'none', 'aucune valeur affichée')
  T.no(it.querySelector('span.pref-unit'), 'aucune unité affichée')
  const opts = key => [...document.querySelectorAll(`#pref-${key} option`)].map(o => o.textContent)
  T.eq(opts('reglette_position_acc'), ['à gauche', 'à droite', 'en bas', 'Ne pas afficher'], 'positions des accords')
  T.eq(opts('reglette_position_har'), ['à gauche', 'à droite', 'en bas', 'Ne pas afficher'], 'positions des harmonies')
  T.eq(opts('reglette_aspect'), ['claire', 'sombre'], 'aspects')
  T.eq(opts('reglette_size'), ['petite', 'moyenne', 'grosse', 'très grosse'], 'tailles')
  T.ok(document.querySelector('#pref-reglette_transparency').closest('.div-data').querySelector('input[type="range"]'), 'curseur de transparence')
  T.eq(['reglette_show', 'reglette_position', 'reglette_split'].map(k => document.querySelector(`#pref-${k}`)), [null, null, null], 'anciennes préférences supprimées')
  T.eq(panel().querySelectorAll('div.description').length, 0, 'aucun texte explicatif')
  const { t } = await T.imp('i18n')
  T.eq(t('ui.reglette.select_all'), 'Sélectionner tous', 'item du menu contextuel (#310)')
  // Valeurs par défaut
  T.eq(['reglette_position_acc', 'reglette_position_har', 'reglette_aspect', 'reglette_transparency', 'reglette_size', 'reglette_hideable', 'reglette_min_rate'].map(k => Preferences.get(k)),
    ['left', 'left', 'dark', 70, 'large', false, 25], 'valeurs par défaut')
})

T.test('par défaut : une réglette sombre à gauche, sous la bande supérieure, carrés de 44 px, plus utilisées en premier', async () => {
  setNumber('reglette_min_rate', 10)
  T.eq(bars().length, 1, 'une réglette')
  const bar = bars()[0], r = bar.getBoundingClientRect()
  T.eq(r.left, 0, 'à gauche')
  T.ok(bar.classList.contains('dark'), 'sombre')
  T.eq(getComputedStyle(bar).backgroundColor, 'rgba(45, 45, 48, 0.3)', 'transparence 70 %')
  const tb = document.querySelector('#titlebar').getBoundingClientRect()
  T.ok(r.top >= tb.bottom, 'sous la bande supérieure')
  const tile = bar.querySelector('div.rg-tile').getBoundingClientRect()
  T.eq([tile.width, tile.height], [44, 44], 'carré de 44 px')
  T.eq([tile.left - r.left, r.right - tile.right], [4, 6], 'marges : 4 px côté bord, 6 px côté table')
  T.eq(tilesOf(bar), [...expected('acc'), ...expected('har')], 'accords puis harmonies, plus utilisés en premier')
  T.eq(tilesOf(bar).slice(0, 1), ['G7'], 'G7 en tête')
  T.ok(!tilesOf(bar).includes('VII/V'), 'harmonies : valeurs posées, pas celles des préférences')
  T.eq(bar.querySelectorAll('div.rg-sep').length, 1, 'délimiteur')
  T.eq(getComputedStyle(bar.querySelector('div.rg-sep')).borderTopColor, 'rgb(255, 255, 255)', 'délimiteur blanc (sombre)')
  setSelect('reglette_aspect', 'light')
  T.eq(getComputedStyle(bars()[0].querySelector('div.rg-sep')).borderTopColor, 'rgb(0, 0, 0)', 'délimiteur noir (claire)')
  reset()
})

T.test('actualisation : marque posée, marque supprimée', async () => {
  reset()
  const m = await T.mark({type: 'acc', content: 'Fis7', top: 900, left: 400})
  await T.until(() => tilesOf(bars()[0]).includes('Fis7'), 'nouvelle valeur affichée')
  AObjet.remove(m)
  await T.until(() => !tilesOf(bars()[0]).includes('Fis7'), 'valeur retirée')
})

T.test('glisser une marque de la réglette sur la table (page défilée) : duplication, sans clic parasite', async () => {
  reset()
  window.scrollTo({top: 800, behavior: 'instant'})
  await T.wait(100)
  const tile = bars()[0].querySelector('div.rg-tile[title="Dm7"]')
  const r = tile.getBoundingClientRect()
  const found = newIds()
  const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2)
  await T.invoke('test:realDrag', {x, y, dx: 900 - x, dy: 400 - y})
  await T.wait(200)
  const news = found()
  T.eq(news.length, 1, 'une seule marque créée')
  const n = news[0]
  T.eq(n && [n.type, n.content], ['acc', 'Dm7'], 'copie de la marque')
  T.ok(n && Math.abs(n.top - (400 + window.scrollY)) < 120 && Math.abs(n.left - 900) < 120, 'posée à l’endroit lâché')
  T.eq(document.querySelectorAll('div.rg-ghost').length, 0, 'aucun aperçu resté')
  n && AObjet.remove(n)
  // Lâchée sur la réglette : rien
  const found2 = newIds()
  await T.invoke('test:realDrag', {x, y, dx: 0, dy: 60})
  T.eq(found2().length, 0, 'lâchée sur la réglette : rien')
  window.scrollTo({top: 0, behavior: 'instant'})
})

T.test('marques au milieu de la hauteur de la réglette (#317)', async () => {
  reset()
  for ( const side of ['left', 'right'] ) {
    setSelect('reglette_position_acc', side) ; setSelect('reglette_position_har', side)
    const bar = bars()[0], r = bar.getBoundingClientRect()
    const tiles = [...bar.querySelectorAll('div.rg-tile')]
    const top = tiles[0].getBoundingClientRect().top, bottom = tiles[tiles.length - 1].getBoundingClientRect().bottom
    T.ok(Math.abs((top - r.top) - (r.bottom - bottom)) <= 2, `${side} : même espace au-dessus et au-dessous`)
  }
  // Trop de marques : la première reste visible (en haut)
  const many = []
  for ( let i = 0 ; i < 40 ; ++i ) many.push(await T.mark({type: 'acc', content: `X${i}`, top: 2000, left: 100 + i * 10}))
  many.forEach(m => Reglette.pin('acc', m.content, m.data))
  await T.until(() => tilesOf(bars()[0]).includes('X39'), 'toutes affichées')
  const bar = bars()[0]
  T.ok(bar.querySelector('div.rg-tile').getBoundingClientRect().top >= bar.getBoundingClientRect().top, 'débordement : première visible')
  many.forEach(m => { Reglette.unpin('acc', m.content) ; AObjet.remove(m) })
  reset()
})

T.test('glisser depuis la réglette : jamais de trait de prolongation (#322)', async () => {
  reset()
  // Dernier accord posé avec cette valeur : étiré (trait de prolongation)
  const a = await T.mark({type: 'acc', content: 'Ep7', top: 1500, left: 300})
  const b = await T.mark({type: 'acc', content: 'Ep7', top: 1500, left: 700})
  b.stretchTo(b.naturalWidth + 300, true)
  T.ok(b.hasProlongLine && b.prolong, 'original étiré')
  await T.until(() => tilesOf(bars()[0]).includes('Ep7'), 'valeur dans la réglette')
  for ( const [dx, dy] of [[900, 300], [400, 50], [1200, 600]] ) {
    const t = bars()[0].querySelector('div.rg-tile[title="Ep7"]').getBoundingClientRect()
    const x = Math.round(t.left + t.width / 2), y = Math.round(t.top + t.height / 2)
    const found = newIds()
    await T.invoke('test:realDrag', {x, y, dx, dy})
    const n = found()
    T.eq(n.length, 1, `copie (${dx}, ${dy})`)
    T.ok(n[0] && !n[0].hasProlongLine && !n[0].prolong && !n[0].data.width, `sans trait de prolongation (${dx}, ${dy})`)
    n.forEach(m => AObjet.remove(m))
  }
  ;[a, b].forEach(m => AObjet.remove(m))
  // Valeur enregistrée avec « -- » ou « — » final : retiré
  const c = await T.mark({type: 'har', content: 'IVq--', top: 1500, left: 300})
  const d = await T.mark({type: 'har', content: 'IVq—', top: 1500, left: 600})
  c.data.content = 'IVq--' ; c._content = 'IVq--' ; d.data.content = 'IVq—' ; d._content = 'IVq—'
  Reglette.refresh()
  T.ok(tilesOf(bars()[0]).includes('IVq'), 'valeur sans tirets')
  T.no(tilesOf(bars()[0]).some(v => /[-—]$/.test(v)), 'aucune valeur avec tirets')
  T.eq(bars()[0].querySelector('div.rg-tile[title="IVq"]').rgData.content, 'IVq', 'copie sans tirets')
  ;[c, d].forEach(m => AObjet.remove(m))
})

T.test('taille des marques : 36, 40, 44, 48', async () => {
  reset()
  for ( const [v, n] of [['small', 36], ['medium', 40], ['xlarge', 48], ['large', 44]] ) {
    setSelect('reglette_size', v)
    const r = bars()[0].querySelector('div.rg-tile').getBoundingClientRect()
    T.eq([r.width, r.height], [n, n], `taille ${v}`)
  }
})

T.test('transparence réglable', async () => {
  reset()
  setNumber('reglette_transparency', 40)
  T.eq(getComputedStyle(bars()[0]).backgroundColor, 'rgba(45, 45, 48, 0.6)', 'sombre, 40 %')
  setSelect('reglette_aspect', 'light')
  T.eq(getComputedStyle(bars()[0]).backgroundColor, 'rgba(248, 248, 248, 0.6)', 'claire, 40 %')
})

T.test('positions différentes : deux réglettes ; Ne pas afficher', async () => {
  reset()
  setSelect('reglette_position_har', 'right')
  T.eq(bars().length, 2, 'deux réglettes')
  const acc = bars().find(b => b.dataset.types == 'acc'), har = bars().find(b => b.dataset.types == 'har')
  T.eq(acc.getBoundingClientRect().left, 0, 'accords à gauche')
  T.ok(Math.abs(har.getBoundingClientRect().right - document.documentElement.clientWidth) <= 1, 'harmonies à droite')
  T.eq(tilesOf(acc), expected('acc'), 'accords seulement')
  T.eq(tilesOf(har), expected('har'), 'harmonies seulement')
  T.eq(acc.querySelectorAll('div.rg-sep').length + har.querySelectorAll('div.rg-sep').length, 0, 'pas de délimiteur')
  setSelect('reglette_position_har', 'bottom')
  const hb = bars().find(b => b.dataset.types == 'har').getBoundingClientRect()
  T.ok(hb.width > hb.height && Math.abs(hb.bottom - window.innerHeight) <= 1, 'harmonies en bas')
  T.ok(bars().find(b => b.dataset.types == 'acc').getBoundingClientRect().bottom <= hb.top + 1, 'accords au-dessus de la réglette du bas')
  setSelect('reglette_position_acc', 'bottom')
  T.eq(bars().length, 1, 'même position : une seule réglette')
  T.eq(bars()[0].dataset.types, 'acc har', 'accords et harmonies')
  T.eq(getComputedStyle(bars()[0].querySelector('div.rg-sep')).borderLeftColor, 'rgb(255, 255, 255)', 'délimiteur vertical')
  setSelect('reglette_position_har', 'none')
  T.eq(bars().map(b => b.dataset.types), ['acc'], 'harmonies non affichées')
  setSelect('reglette_position_acc', 'none')
  T.eq(bars().length, 0, 'aucune réglette')
  setSelect('reglette_position_acc', 'right') ; setSelect('reglette_position_har', 'right')
  T.ok(Math.abs(bars()[0].getBoundingClientRect().right - document.documentElement.clientWidth) <= 1, 'les deux à droite')
  const r = bars()[0].getBoundingClientRect(), tile = bars()[0].querySelector('div.rg-tile').getBoundingClientRect()
  T.eq([tile.left - r.left, r.right - tile.right], [6, 4], 'à droite : 4 px côté bord')
})

T.test('menu contextuel « Sélectionner tous » : marques de même type et même valeur (#310)', async () => {
  reset()
  const intrus = await T.mark({type: 'har', content: 'G7', top: 1200, left: 300})
  const autre = made.find(m => m.content == 'Dm7')
  AObjet.deselectAll() ; AObjet.addToSelection(autre)
  Reglette.selectAll('acc', 'G7')
  const sel = (AObjet.selection || []).slice()
  T.eq(sel.length, made.filter(m => m.type == 'acc' && m.content == 'G7').length + AObjet.items.filter(m => m.type == 'acc' && m.content == 'G7' && !made.includes(m)).length, 'tous les accords G7')
  T.ok(sel.every(m => m.type == 'acc' && m.content == 'G7'), 'seulement eux')
  T.no(sel.includes(intrus), 'pas l’harmonie G7 (autre type)')
  T.no(sel.includes(autre), 'sélection précédente retirée')
  T.ok(sel.every(m => m.isSelected), 'sélectionnés sur la table')
  // Menu contextuel de la marque de la réglette
  const tile = bars()[0].querySelector('div.rg-tile[title="V/V"]')
  T.eq(tile && tile.rgType, 'har', 'type de la marque de la réglette')
  AObjet.deselectAll()
  AObjet.remove(intrus)
})

T.test('épingler (#311) : menu contextuel, en tête sous les déjà épinglées, désépingler', async () => {
  reset()
  const labels = (type, c) => Reglette.contextItems(type, c).map(i => [i.label, i.checked === true])
  T.eq(labels('acc', 'Dm7'), [['Sélectionner tous', false], ['Épingler', false]], 'menu d’une marque non épinglée')
  const tileOf = (c, type = 'acc') => bars()[0].querySelector(`div.rg-tile.rg-${type}[title="${CSS.escape(c)}"]`)
  Reglette.onContextChoice('pin', 'acc', 'Dm7', tileOf('Dm7').rgData)
  T.eq(labels('acc', 'Dm7'), [['Sélectionner tous', false], ['Épinglée', true]], 'menu d’une marque épinglée (coche)')
  T.eq(tilesOf(bars()[0])[0], 'Dm7', 'épinglée en tête')
  const last = expected('acc').filter(c => c != 'Dm7').pop()
  Reglette.onContextChoice('pin', 'acc', last, tileOf(last).rgData)
  T.eq(tilesOf(bars()[0]).slice(0, 2), ['Dm7', last], 'sous la déjà épinglée')
  T.ok(tileOf('Dm7').classList.contains('pinned'), 'marquée épinglée')
  Reglette.onContextChoice('pin', 'har', 'II7', tileOf('II7', 'har').rgData)
  const har = [...bars()[0].querySelectorAll('div.rg-tile.rg-har')].map(t => t.title)
  T.eq(har[0], 'II7', 'harmonie épinglée en tête des harmonies')
  T.eq(tilesOf(bars()[0]).slice(0, 2), ['Dm7', last], 'accords inchangés')
  // Désépingler : retour à sa place
  Reglette.onContextChoice('unpin', 'acc', 'Dm7')
  T.eq(labels('acc', 'Dm7'), [['Sélectionner tous', false], ['Épingler', false]], 'de nouveau « Épingler »')
  const rest = expected('acc').filter(c => c != last)
  T.eq(tilesOf(bars()[0]).filter(c => expected('acc').includes(c)), [last, ...rest], 'Dm7 à sa place (classement)')
  Reglette.onContextChoice('unpin', 'acc', last) ; Reglette.onContextChoice('unpin', 'har', 'II7')
  T.eq(tilesOf(bars()[0]), [...expected('acc'), ...expected('har')], 'plus aucune épinglée')
})

T.test('épinglées classées en les glissant (événements réels)', async () => {
  reset()
  const acc = expected('acc').slice(0, 3)
  const tileOf = c => bars()[0].querySelector(`div.rg-tile.rg-acc[title="${CSS.escape(c)}"]`)
  acc.forEach(c => Reglette.pin('acc', c, tileOf(c).rgData))
  T.eq(Reglette.pinsOf('acc').map(p => p.content), acc, 'épinglées dans l’ordre')
  const drag = async (from, to, where) => {
    const a = tileOf(from).getBoundingClientRect(), b = tileOf(to).getBoundingClientRect()
    const x = Math.round(a.left + a.width / 2), y = Math.round(a.top + a.height / 2)
    const ty = Math.round(where == 'before' ? b.top + b.height / 4 : b.bottom - b.height / 4)
    await T.invoke('test:realDrag', {x, y, dx: Math.round(b.left + b.width / 2) - x, dy: ty - y})
  }
  const found = newIds()
  await drag(acc[2], acc[0], 'before')
  T.eq(Reglette.pinsOf('acc').map(p => p.content), [acc[2], acc[0], acc[1]], 'dernière mise en tête')
  T.eq(tilesOf(bars()[0]).slice(0, 3), [acc[2], acc[0], acc[1]], 'réglette dans cet ordre')
  await drag(acc[2], acc[1], 'after')
  T.eq(Reglette.pinsOf('acc').map(p => p.content), [acc[0], acc[1], acc[2]], 'remise en dernier')
  T.eq(found().length, 0, 'aucune marque créée')
  acc.forEach(c => Reglette.unpin('acc', c))
})

T.test('épinglées enregistrées avec l’analyse (ordre), gardées sans marque sur la table', async () => {
  reset()
  const m = await T.mark({type: 'acc', content: 'Bb7', top: 1300, left: 400})
  await T.until(() => tilesOf(bars()[0]).includes('Bb7'), 'valeur affichée')
  const tileOf = c => bars()[0].querySelector(`div.rg-tile.rg-acc[title="${CSS.escape(c)}"]`)
  Reglette.pin('acc', 'Bb7', tileOf('Bb7').rgData)
  Reglette.pin('acc', 'G7', tileOf('G7').rgData)
  AObjet.remove(m)
  await T.wait(300)
  T.eq(tilesOf(bars()[0]).slice(0, 2), ['Bb7', 'G7'], 'Bb7 gardée sans marque sur la table')
  // Duplication depuis une épinglée
  const t = tileOf('Bb7').getBoundingClientRect()
  const found = newIds()
  const x = Math.round(t.left + t.width / 2), y = Math.round(t.top + t.height / 2)
  await T.invoke('test:realDrag', {x, y, dx: 800 - x, dy: 500 - y})
  const n = found()
  T.eq(n.map(m => [m.type, m.content]), [['acc', 'Bb7']], 'épinglée dupliquée sur la table')
  n.forEach(m => AObjet.remove(m))
  const { Current } = await T.imp('Current')
  Current.analyse.savePreferences()
  await T.wait(400)
  const yaml = await T.readFile('preferences.yaml')
  T.includes(yaml, 'reglette_pins', 'enregistrées')
  T.ok(yaml.indexOf('Bb7') >= 0 && yaml.indexOf('Bb7') < yaml.indexOf('content: G7'), 'dans leur ordre')
  // Réouverture : valeurs relues
  const saved = Preferences.get('reglette_pins')
  Preferences.saveData('reglette_pins', null) ; Reglette.refresh()
  T.eq(Reglette.pinsOf('acc').length, 0, 'vidées')
  Preferences.setValuesSaved({reglette_pins: JSON.parse(JSON.stringify(saved))}) ; Reglette.refresh()
  T.eq(tilesOf(bars()[0]).slice(0, 2), ['Bb7', 'G7'], 'relues dans leur ordre')
  Reglette.unpin('acc', 'Bb7') ; Reglette.unpin('acc', 'G7')
})

T.test('taux d’itérations minimales (#319) : par rapport à la valeur la plus employée du type ; épinglées toujours ; effet immédiat', async () => {
  reset()
  // 12 accords Ab7 (le plus employé), 6 Ab, 3 Abm, 2 Ab9 (et déjà : 3 G7,
  // 2 Dm7, des valeurs employées une fois)
  const extra = []
  for ( const [c, n] of [['Ab7', 12], ['Ab', 6], ['Abm', 3], ['Ab9', 2]] ) for ( let i = 0 ; i < n ; ++i ) extra.push(await T.mark({type: 'acc', content: c, top: 2600, left: 100 + extra.length * 30}))
  await T.wait(300)
  const accs = () => [...bars()[0].querySelectorAll('div.rg-tile.rg-acc')].map(t => t.title)
  setNumber('reglette_min_rate', 50)
  T.eq(accs(), ['Ab7', 'Ab'], '50 % : 12 et 6 emplois (6 = 50 % de 12)')
  setNumber('reglette_min_rate', 25)
  T.eq(accs(), ['Ab7', 'Ab', 'Abm', 'G7'], '25 % : 3 emplois (25 % de 12) aussi')
  setNumber('reglette_min_rate', 16.5)
  T.eq(accs(), ['Ab7', 'Ab', 'Abm', 'G7', 'Ab9', 'Dm7'], '16,5 % : 2 emplois aussi, pas 1')
  T.eq(accs(), expected('acc'), 'même calcul que la vérification')
  setNumber('reglette_min_rate', 60)
  T.eq(accs(), ['Ab7'], '60 % : seulement le plus employé')
  T.ok(bars()[0].querySelectorAll('div.rg-tile.rg-har').length >= 1, 'harmonies : leur plus employée toujours là')
  Reglette.pin('acc', 'Ab9', extra.find(m => m.content == 'Ab9').data)
  T.eq(accs()[0], 'Ab9', 'épinglée affichée malgré tout')
  Reglette.unpin('acc', 'Ab9')
  // Boutons « < » et « > » : pas de 0,5, bornes 10 et 60
  const it = document.querySelector('#pref-reglette_min_rate').closest('.div-data')
  const btn = c => [...it.querySelectorAll('button.pref-step')].find(b => b.textContent == c)
  setNumber('reglette_min_rate', 25)
  btn('>').click()
  T.eq(Preferences.get('reglette_min_rate'), 25.5, '> : 25,5')
  btn('<').click() ; btn('<').click()
  T.eq(Preferences.get('reglette_min_rate'), 24.5, '< < : 24,5')
  setNumber('reglette_min_rate', 60) ; btn('>').click()
  T.eq(Preferences.get('reglette_min_rate'), 60, 'maximum 60')
  setNumber('reglette_min_rate', 10) ; btn('<').click()
  T.eq(Preferences.get('reglette_min_rate'), 10, 'minimum 10')
  // Curseur glissé : effet immédiat
  const range = it.querySelector('input[type="range"]')
  range.value = '50' ; range.dispatchEvent(new Event('input'))
  T.eq(Preferences.get('reglette_min_rate'), 50, 'curseur : 50')
  T.eq(accs(), ['Ab7', 'Ab'], 'curseur : réglette aussitôt à jour')
  extra.forEach(m => AObjet.remove(m))
  reset()
})

T.test('changement de type (#312) : la marque quitte la réglette des accords, va dans celle des harmonies', async () => {
  reset()
  setSelect('reglette_position_har', 'right')
  const acc = () => tilesOf(bars().find(b => b.dataset.types == 'acc'))
  const har = () => tilesOf(bars().find(b => b.dataset.types == 'har'))
  const m = await T.mark({type: 'acc', content: 'Zq', top: 1400, left: 300})
  await T.until(() => acc().includes('Zq'), 'accord affiché')
  m.changeType('har')
  await T.until(() => !acc().includes('Zq') && har().includes('Zq'), 'passée dans les harmonies')
  m.changeType('txt')
  await T.until(() => !acc().includes('Zq') && !har().includes('Zq'), 'autre type : sortie de la réglette')
  m.changeType('acc')
  await T.until(() => acc().includes('Zq'), 'de nouveau accord')
  // Épinglée : l'épinglage suit la marque
  Reglette.pin('acc', 'Zq', m.data)
  m.changeType('har')
  await T.until(() => !acc().includes('Zq') && har()[0] == 'Zq', 'épinglée : passée en tête des harmonies')
  T.ok(Reglette.isPinned('har', 'Zq') && !Reglette.isPinned('acc', 'Zq'), 'épinglage déplacé')
  m.changeType('txt')
  await T.until(() => !har().includes('Zq'), 'épinglée, autre type : retirée')
  T.no(Reglette.isPinned('har', 'Zq'), 'plus épinglée')
  // Autre accord de même valeur restant : l'épinglage reste
  const a1 = await T.mark({type: 'acc', content: 'Wq', top: 1400, left: 500})
  const a2 = await T.mark({type: 'acc', content: 'Wq', top: 1400, left: 700})
  Reglette.pin('acc', 'Wq', a1.data)
  a1.changeType('har')
  await T.wait(300)
  T.ok(Reglette.isPinned('acc', 'Wq'), 'reste épinglée (autre accord Wq)')
  T.ok(har().includes('Wq'), 'et l’harmonie Wq affichée')
  Reglette.unpin('acc', 'Wq')
  ;[m, a1, a2].forEach(x => AObjet.remove(x))
})

T.test('réglette escamotable : apparait et disparait en fondu quand la souris approche du bord (#315)', async () => {
  reset()
  setCheck('reglette_hideable', true)
  const bar = bars()[0]
  const cs = () => getComputedStyle(bar)
  T.ok(cs().transitionProperty.includes('opacity') && parseFloat(cs().transitionDuration) > 0, 'transition d’opacité')
  T.eq(cs().transform, 'none', 'aucun déplacement')
  T.eq(cs().display, 'flex', 'toujours en place')
  await T.wait(350)
  T.eq([cs().visibility, cs().opacity], ['hidden', '0'], 'cachée')
  await T.invoke('test:realMove', {x: 600, y: 400})
  T.eq(cs().visibility, 'hidden', 'souris loin : cachée')
  await T.invoke('test:realMove', {x: 4, y: 400})
  T.ok(Number(cs().opacity) < 1, 'en cours d’apparition')
  await T.wait(350)
  T.eq([cs().visibility, cs().opacity], ['visible', '1'], 'souris au bord : visible')
  await T.invoke('test:realMove', {x: 600, y: 400})
  await T.wait(350)
  T.eq([cs().visibility, cs().opacity], ['hidden', '0'], 'souris partie : cachée')
  T.eq(bar.getBoundingClientRect().left, 0, 'pas bougé')
})

T.test('préférences de la réglette enregistrées avec l’analyse', async () => {
  reset()
  setSelect('reglette_size', 'xlarge') ; setSelect('reglette_aspect', 'light') ; setSelect('reglette_position_har', 'right')
  const { Current } = await T.imp('Current')
  Current.analyse.savePreferences()
  await T.wait(400)
  const yaml = await T.readFile('preferences.yaml')
  T.includes(yaml, 'reglette_size', 'taille')
  T.includes(yaml, 'xlarge', 'valeur de la taille')
  T.includes(yaml, 'reglette_aspect', 'aspect')
  T.includes(yaml, 'reglette_position_har', 'position des harmonies')
  reset()
  made.forEach(m => AObjet.remove(m))
})
