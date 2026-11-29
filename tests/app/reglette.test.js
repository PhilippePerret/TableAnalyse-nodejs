// Réglette des accords et des harmonies (#309, cf. .claude/reglette_309.md) :
// préférences (section « Marques »), valeurs les plus utilisées en premier,
// actualisation, duplication par glisser (événements réels, page
// défilée), taille, aspect, transparence, séparation, position,
// escamotage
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
  return Object.keys(count).sort((a, b) => count[b] - count[a] || a.localeCompare(b, undefined, {numeric: true}))
}
const reset = () => {
  setCheck('reglette_show', true) ; setCheck('reglette_hideable', false) ; setCheck('reglette_split', false)
  setSelect('reglette_position', 'right') ; setSelect('reglette_aspect', 'light') ; setSelect('reglette_size', 'small')
  setNumber('reglette_transparency', 10)
}

const made = []
for ( const [c, n] of [['G7', 3], ['Dm7', 2]] ) for ( let i = 0 ; i < n ; ++i ) made.push(await T.mark({type: 'acc', content: c, top: 700, left: 200 + made.length * 60}))
for ( const [c, n] of [['V/V', 3], ['II7', 2]] ) for ( let i = 0 ; i < n ; ++i ) made.push(await T.mark({type: 'har', content: c, top: 800, left: 200 + made.length * 60}))
await T.wait(300)

T.test('préférences : section « Marques » (après « Taille des marques »), libellés et choix exacts', async () => {
  const titles = [...panel().querySelectorAll('div.pref-group')].map(d => d.textContent)
  T.eq(titles[titles.indexOf('Taille des marques') + 1], 'Marques', 'section')
  const group = [...panel().querySelectorAll('div.pref-group')].find(d => d.textContent == 'Marques')
  const labels = []
  for ( let e = group.nextElementSibling ; e && !e.classList.contains('pref-group') ; e = e.nextElementSibling ) {
    const l = e.querySelector('label') ; l && labels.push(l.textContent)
  }
  T.eq(labels, ['Valeurs par défaut des harmonies', 'Afficher la réglette des accords/harmonies', 'Position de la réglette des marques',
    'Réglette des accords/harmonies escamotable', 'Aspect de la réglette', 'Transparence de la réglette', 'Taille des marques dans la réglette',
    'Séparer accord et harmonie', 'Position des accords', 'Position des harmonies'], 'libellés')
  const opts = key => [...document.querySelectorAll(`#pref-${key} option`)].map(o => o.textContent)
  T.eq(opts('reglette_position'), ['à gauche', 'à droite', 'en bas'], 'positions')
  T.eq(opts('reglette_position_acc'), ['à gauche', 'à droite', 'en bas'], 'positions des accords')
  T.eq(opts('reglette_position_har'), ['à gauche', 'à droite', 'en bas'], 'positions des harmonies')
  T.eq(opts('reglette_aspect'), ['claire', 'sombre'], 'aspects')
  T.eq(opts('reglette_size'), ['petite', 'moyenne', 'grosse'], 'tailles')
  T.ok(document.querySelector('#pref-reglette_transparency').closest('.div-data').querySelector('input[type="range"]'), 'curseur de transparence')
  T.eq(panel().querySelectorAll('div.description').length, 0, 'aucun texte explicatif')
})

T.test('par défaut : une réglette à droite, sous la bande supérieure, carrés de 36 px, plus utilisées en premier', async () => {
  reset()
  T.eq(bars().length, 1, 'une réglette')
  const bar = bars()[0], r = bar.getBoundingClientRect()
  T.ok(Math.abs(r.right - document.documentElement.clientWidth) <= 1, 'à droite')
  const tb = document.querySelector('#titlebar').getBoundingClientRect()
  T.ok(r.top >= tb.bottom, 'sous la bande supérieure')
  const tile = bar.querySelector('div.rg-tile').getBoundingClientRect()
  T.eq([tile.width, tile.height], [36, 36], 'carré de 36 px')
  T.ok(tile.right - tile.left > 0 && r.right - tile.right <= 3, 'peu de marge côté bord')
  T.eq(tilesOf(bar), [...expected('acc'), ...expected('har')], 'accords puis harmonies, plus utilisés en premier')
  T.eq(tilesOf(bar).slice(0, 1), ['G7'], 'G7 en tête')
  T.ok(!tilesOf(bar).includes('VII/V'), 'harmonies : valeurs posées, pas celles des préférences')
  T.eq(bar.querySelectorAll('div.rg-sep').length, 1, 'délimiteur')
  T.eq(getComputedStyle(bar.querySelector('div.rg-sep')).borderTopColor, 'rgb(0, 0, 0)', 'délimiteur noir')
  T.ok(tilesOf(bar).every(v => bar.querySelector(`div.rg-tile[title="${v}"]`)), 'carrés')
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

T.test('taille des marques dans la réglette : 36, 40, 44', async () => {
  reset()
  for ( const [v, n] of [['medium', 40], ['large', 44], ['small', 36]] ) {
    setSelect('reglette_size', v)
    const r = bars()[0].querySelector('div.rg-tile').getBoundingClientRect()
    T.eq([r.width, r.height], [n, n], `taille ${v}`)
  }
})

T.test('aspect sombre : délimiteur blanc ; transparence réglable', async () => {
  reset()
  setSelect('reglette_aspect', 'dark')
  const bar = bars()[0]
  T.ok(bar.classList.contains('dark'), 'sombre')
  T.eq(getComputedStyle(bar.querySelector('div.rg-sep')).borderTopColor, 'rgb(255, 255, 255)', 'délimiteur blanc')
  T.eq(getComputedStyle(bar).backgroundColor, 'rgba(45, 45, 48, 0.9)', 'un peu de transparence par défaut')
  setNumber('reglette_transparency', 40)
  T.eq(getComputedStyle(bars()[0]).backgroundColor, 'rgba(45, 45, 48, 0.6)', 'transparence 40 %')
  setSelect('reglette_aspect', 'light')
  T.eq(getComputedStyle(bars()[0]).backgroundColor, 'rgba(248, 248, 248, 0.6)', 'claire')
})

T.test('séparer accord et harmonie : deux réglettes, positions propres', async () => {
  reset()
  const disabled = key => document.querySelector(`#pref-${key}`).disabled
  T.eq([disabled('reglette_position'), disabled('reglette_position_acc'), disabled('reglette_position_har')], [false, true, true], 'non séparées')
  setCheck('reglette_split', true)
  T.eq([disabled('reglette_position'), disabled('reglette_position_acc'), disabled('reglette_position_har')], [true, false, false], 'séparées')
  setSelect('reglette_position_acc', 'left') ; setSelect('reglette_position_har', 'right')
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
  setCheck('reglette_split', false)
  T.eq(bars().length, 1, 'de nouveau une seule')
})

T.test('position de la réglette des marques : à gauche, en bas', async () => {
  reset()
  setSelect('reglette_position', 'left')
  T.eq(bars()[0].getBoundingClientRect().left, 0, 'à gauche')
  setSelect('reglette_position', 'bottom')
  const r = bars()[0].getBoundingClientRect()
  T.ok(r.width > r.height && Math.abs(r.bottom - window.innerHeight) <= 1, 'en bas')
  T.eq(getComputedStyle(bars()[0].querySelector('div.rg-sep')).borderLeftColor, 'rgb(0, 0, 0)', 'délimiteur vertical noir')
})

T.test('réglette escamotable : visible quand la souris approche du bord', async () => {
  reset()
  setCheck('reglette_hideable', true)
  const bar = bars()[0]
  T.eq(getComputedStyle(bar).display, 'none', 'cachée')
  const w = document.documentElement.clientWidth
  await T.invoke('test:realMove', {x: 600, y: 400})
  T.eq(getComputedStyle(bar).display, 'none', 'souris loin : cachée')
  await T.invoke('test:realMove', {x: w - 4, y: 400})
  T.ok(getComputedStyle(bar).display != 'none', 'souris au bord : visible')
  await T.invoke('test:realMove', {x: 600, y: 400})
  T.eq(getComputedStyle(bar).display, 'none', 'souris partie : cachée')
})

T.test('afficher la réglette décoché : aucune réglette', async () => {
  reset()
  setCheck('reglette_show', false)
  T.eq(bars().length, 0, 'aucune')
  setCheck('reglette_show', true)
  T.eq(bars().length, 1, 'de nouveau')
})

T.test('préférences de la réglette enregistrées avec l’analyse', async () => {
  reset()
  setSelect('reglette_size', 'large') ; setSelect('reglette_aspect', 'dark') ; setCheck('reglette_split', true)
  const { Current } = await T.imp('Current')
  Current.analyse.savePreferences()
  await T.wait(400)
  const yaml = await T.readFile('preferences.yaml')
  T.includes(yaml, 'reglette_size', 'taille')
  T.includes(yaml, 'large', 'valeur de la taille')
  T.includes(yaml, 'reglette_aspect', 'aspect')
  T.includes(yaml, 'reglette_split', 'séparation')
  reset()
  made.forEach(m => AObjet.remove(m))
})
