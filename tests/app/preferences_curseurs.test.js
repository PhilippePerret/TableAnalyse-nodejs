// Préférences numériques : champ, unité, « < curseur > » (pas de 1), effet
// immédiat sur la table ; tailles des marques en tableau, tailles des
// parties, sections et segments (#281)
const { AObjet } = await T.imp('AObjet')
const { Preferences } = await T.imp('Preferences')
const { PreferencesAppData } = await T.imp('Preferences_AppData')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { Stage } = await T.imp('Exporter')
const { Systeme } = await T.imp('Systeme')

const panel = () => document.querySelector('#preferences-panel')
const ctrl = key => {
  const f = panel().querySelector(`#pref-${key}`)
  const s = f.closest('tr, .div-data').querySelector('span.pref-slider')
  return {field: f, slider: s && s.querySelector('input[type="range"]'), minus: s && s.querySelectorAll('button.pref-step')[0], plus: s && s.querySelectorAll('button.pref-step')[1]}
}
const ptToPx = pt => Math.round(pt * 96 / 72 * 100) / 100
const sizeOf = m => Math.round(parseFloat(getComputedStyle(m.obj.querySelector('span.content')).fontSize) * 100) / 100

T.test('taille des marques : une ligne par marque, parties, sections, segments', async () => {
  const rows = ['Accords', 'Harmonies', 'Parties', 'Sections', 'Segments']
  const labels = [...panel().querySelectorAll('div.pref-row label')].map(l => l.textContent)
  rows.forEach(l => T.ok(labels.includes(l), `ligne « ${l} »`))
  for ( const k of ['accords', 'harmonie', 'partie', 'section', 'segment'] ) {
    const c = ctrl(`marque_${k}_size`)
    T.ok(c.minus && c.plus, `${k} : flèches`)
  }
})

T.test('valeurs par défaut : partie 24 pt, section 18 pt, segment 13 pt', async () => {
  const prt = await T.mark({type: 'frm', subtype: 'prt', content: 'EXPO', top: 1500, left: 300})
  const sec = await T.mark({type: 'frm', subtype: 'sec', content: 'A', top: 1600, left: 300})
  const seg = await T.mark({type: 'seg', subtype: 'h-up', content: 'a', top: 1700, left: 300})
  try {
    T.eq(sizeOf(prt), ptToPx(24), 'partie')
    T.eq(sizeOf(sec), ptToPx(18), 'section')
    T.eq(sizeOf(seg), ptToPx(13), 'segment')
  } finally { [prt, sec, seg].forEach(m => AObjet.remove(m)) }
})

T.test('flèches, champ : effet immédiat, et dans l’export ; taille en pt d’export (#413)', async () => {
  const { toExportPt, fromExportPt } = await T.imp('ExportSize')
  const prt = await T.mark({type: 'frm', subtype: 'prt', content: 'EXPOCUR', top: 400, left: 300})
  const c = ctrl('marque_partie_size')
  const v0 = Preferences.get('marque_partie_size')
  // (valeur enregistrée en pt CSS de la table, affichée en pt d'export)
  const px = pt => ptToPx(fromExportPt(pt, 'pt'))
  try {
    T.eq(Number(c.field.value), toExportPt(v0, 'pt'), 'champ : taille d’export')
    T.eq(c.field.closest('.div-data').querySelector('span.pref-unit').textContent, 'pt', 'unité : pt')
    c.field.value = '10' ; c.field.dispatchEvent(new Event('input'))
    T.eq(sizeOf(prt), px(10), 'champ : tout de suite')
    c.plus.click()
    T.eq(c.field.value, '11', '> : + 1')
    T.eq(sizeOf(prt), px(11), '> : tout de suite')
    c.minus.click() ; c.minus.click()
    T.eq(c.field.value, '9', '< : − 1')
    T.eq(sizeOf(prt), px(9), '< : tout de suite')
    T.eq(Number(Preferences.get('marque_partie_size')), fromExportPt(9, 'pt'), 'enregistrée (pt de la table)')
    // Export SVG (A4, marges 10 mm : taille d'export de la page, en pt)
    const opts = {mode: 'book', width: 210, height: 297, margin: 10, gap: 20}
    const stage = new Stage()
    await stage.build() ; stage.respace(opts)
    const svgs = await stage.svgPages(stage.layout(opts))
    stage.remove()
    const svg = svgs.join('')
    const m = svg.match(/<text[^>]*font-size="([\d.]+)"[^>]*>(?:<[^>]+>)*EXPOCUR/)
    T.ok(m, 'partie dans l’export SVG')
    T.ok(m && Math.abs(Number(m[1]) - px(9)) < 0.5, `taille dans l’export (${m && m[1]})`)
  } finally {
    Preferences.set('marque_partie_size', v0) ; Preferences.saveData('marque_partie_size', v0)
    PreferencesPanel.updateStylesInHead() ; PreferencesPanel.refreshFontSizes()
    AObjet.remove(prt)
  }
})

T.test('tailles de police : pt d’export, recalculées si la page change (#413)', async () => {
  const { toExportPt, exportPtPerPx } = await T.imp('ExportSize')
  const { mmPerTablePx } = await T.imp('Exporter')
  const keys = ['marque_texte_size_1', 'marque_accords_size', 'layout_title_1_size', 'marque_measure']
  // A4 portrait, marges 10 mm, systèmes de 1860 px : 60 px → 17,4 pt
  T.eq(Math.round(mmPerTablePx() * 1e6) / 1e6, Math.round(190 / Number(Preferences.get('systeme_width')) * 1e6) / 1e6, 'mm par px (A4, marges 10 mm)')
  T.eq(toExportPt(60), Math.round(60 * 190 / Number(Preferences.get('systeme_width')) * 72 / 25.4 * 10) / 10, '60 px de la table → pt d’export')
  for ( const k of keys ) {
    const dp = PreferencesAppData[k]
    T.eq(Number(ctrl(k).field.value), toExportPt(Preferences.get(k), dp.unite), `${k} : pt d’export`)
  }
  const m0 = Preferences.get('export_page_margin')
  try {
    Preferences.set('export_page_margin', 40)
    PreferencesPanel.refreshFontSizes()
    T.eq(Number(ctrl('marque_texte_size_1').field.value), toExportPt(Preferences.get('marque_texte_size_1')), 'marges plus grandes : taille recalculée')
    T.ok(Number(ctrl('marque_texte_size_1').field.value) < 17, 'plus petite')
  } finally { Preferences.set('export_page_margin', m0) ; PreferencesPanel.refreshFontSizes() }
  T.ok(exportPtPerPx() > 0, 'rapport positif')
  // Curseur de 7 à 100 pt d'export
  for ( const k of keys ) {
    const sl = ctrl(k).slider
    T.ok(sl, `${k} : curseur`)
    sl && T.eq([sl.min, sl.max], ['7', '100'], `${k} : 7 à 100 pt`)
  }
})

T.test('toutes les valeurs numériques : curseur, aucun bouton « Appliquer »', async () => {
  const keys = Object.values(PreferencesAppData).filter(dp => !dp.hidden && dp.type == 'inputtext' && dp.typeV == 'number' && panel().querySelector(`#pref-${dp.id}`)).map(dp => dp.id)
  T.ok(keys.length > 30, `valeurs numériques (${keys.length})`)
  const { SLIDER_MIN_STEPS } = await T.imp('RangeField')
  for ( const k of keys ) {
    const c = ctrl(k)
    // (curseur seulement pour les grandes plages de valeurs, charte #390)
    T.ok(c.minus && c.plus, `${k} : flèches`)
    const sl = c.slider
    if ( sl ) T.ok((Number(sl.max) - Number(sl.min)) / Number(sl.step || 1) >= SLIDER_MIN_STEPS, `${k} : curseur pour une grande plage`)
    T.no(panel().querySelector(`#pref-${k}`).closest('tr, .div-data').querySelector('button.btn-apply'), `${k} : pas de bouton « Appliquer »`)
  }
})

T.test('valeur hors style (haut du premier système) : appliquée par les flèches', async () => {
  const c = ctrl('top_first_system')
  const sys = Systeme.all ? Systeme.all[0] : null
  const before = Number(c.field.value)
  try {
    c.plus.click()
    T.eq(Number(c.field.value), before + 1, '> : + 1')
    T.eq(String(Preferences.get('top_first_system')), String(before + 1), 'enregistrée')
    if ( sys && sys.obj ) T.eq(Math.round(sys.top), before + 1, 'premier système déplacé tout de suite')
  } finally { c.minus.click() }
})

T.test('distance entre les systèmes : curseur de 0 à 1000 px (#384)', async () => {
  const c = ctrl('distance_systemes')
  T.eq([c.slider.min, c.slider.max], ['0', '1000'], 'bornes du curseur')
})

T.test('curseur seulement pour les grandes plages ; petites plages : « < [valeur] > » seul (charte, #390)', async () => {
  const { SLIDER_MIN_STEPS } = await T.imp('RangeField')
  const small = ctrl('thiness_segment_line'), large = ctrl('systeme_width')
  T.no(small.slider, 'épaisseur (0 à 10) : pas de curseur')
  T.ok(small.minus && small.plus, 'épaisseur : « < » et « > »')
  T.ok(large.slider, 'largeur des systèmes : curseur')
  T.eq(SLIDER_MIN_STEPS, 50, 'seuil : 50 pas')
})

T.test('section « Traits » : épaisseur et intensité sur une ligne, noms au-dessus, un cadenas (#403)', async () => {
  const rows = [...panel().querySelectorAll('div.pref-row')].filter(r => r.querySelector('#pref-border_circle'))
  T.eq(rows.length, 1, 'une ligne pour le cercle')
  const row = rows[0]
  T.ok(row.querySelector(`#pref-${'border_circle'}`) && row.querySelector('[id^="pref-intensity_"]'), 'épaisseur et intensité sur la ligne')
  T.eq([...row.querySelectorAll('span.pref-name')].map(n => n.textContent), ['épaisseur', 'intensité'], 'noms au-dessus des champs')
  const name = row.querySelector('span.pref-name').getBoundingClientRect(), field = row.querySelector('#pref-border_circle').getBoundingClientRect()
  T.ok(name.bottom <= field.top + 1, 'nom au-dessus du champ')
  T.eq(row.querySelectorAll('label.pref-lock').length, 1, 'un seul cadenas')
})
