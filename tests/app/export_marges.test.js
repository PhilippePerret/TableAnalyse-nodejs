// Panneau d'export : case « Mémoriser » tout en bas (#341) ; marges de
// la page : une, deux ou quatre valeurs (#342) ; page unique : jamais de
// blanc plus grand que l'espace blanc vertical maximal entre la
// nomenclature et l'analyse (#343)
const { AMark } = await T.imp('AMark')
const { AObjet } = await T.imp('AObjet')
const { Preferences } = await T.imp('Preferences')
const { Stage, Exporter, parseMargins, marginsOf, pageUsefulWidthMm } = await T.imp('Exporter')

const panel = () => document.querySelector('#export_panel')
const field = id => panel().querySelector(`#${id}`)
const closePanel = () => panel() && panel().querySelector('button.btn-close').click()
// « Exporter » cliqué, export intercepté : options transmises
const submit = async () => {
  const orig = Exporter.export
  let got = null
  Exporter.export = function(format, opts){ got = {format, opts} }
  try {
    panel().querySelector('button.btn-default').click()
    await T.wait(50)
  } finally { Exporter.export = orig }
  return got
}
const open = () => { closePanel() ; Exporter.ask() ; field('export_type').value = 'pdf' ; field('export_type').dispatchEvent(new Event('change')) }

T.test('case « Mémoriser ces réglages dans l’analyse » : tout en bas (#341)', async () => {
  open()
  const rows = [...panel().querySelectorAll('div.rows > div.row')].filter(r => !r.hidden)
  T.ok(rows.pop().querySelector('#export_remember'), 'dernière ligne des réglages')
  const r = field('export_remember').getBoundingClientRect()
  for ( const id of ['export_orientation', 'export_margin', 'export_blanks'] ) {
    T.ok(field(id).getBoundingClientRect().bottom < r.top, `sous « ${id} »`)
  }
  closePanel()
})

T.test('marges : une, deux ou quatre valeurs séparées par des espaces (#342)', async () => {
  T.eq(parseMargins('10'), [10, 10, 10, 10], 'une valeur : toutes')
  T.eq(parseMargins('10 20'), [10, 20, 10, 20], 'deux : haut et bas, gauche et droite')
  T.eq(parseMargins('5 10 15 20'), [5, 10, 15, 20], 'quatre : haut, droite, bas, gauche')
  T.eq(parseMargins('7,5 12'), [7.5, 12, 7.5, 12], 'virgule décimale')
  T.eq(parseMargins('  8   9  '), [8, 9, 8, 9], 'espaces multiples')
  T.eq(parseMargins(12), [12, 12, 12, 12], 'nombre (préférence ancienne)')
  for ( const bad of ['', '1 2 3', '1 2 3 4 5', 'a', '10,5,3', '-2'] ) T.eq(parseMargins(bad), null, `refusé : « ${bad} »`)
  T.eq(marginsOf('5 10 15 20'), {top: 5, right: 10, bottom: 15, left: 20}, 'objet')
})

T.test('panneau : marges transmises, contrôlées, mémorisées (#342)', async () => {
  const saved = Preferences.get('export_page_margin')
  try {
    open()
    T.eq(field('export_margin').value, '10', 'valeur actuelle')
    field('export_margin').value = '15 20'
    let got = await submit()
    T.eq(got && got.opts.margin, {top: 15, right: 20, bottom: 15, left: 20}, 'deux valeurs')
    open()
    field('export_margin').value = '5 10 15 20'
    field('export_remember').checked = true
    got = await submit()
    T.eq(got && got.opts.margin, {top: 5, right: 10, bottom: 15, left: 20}, 'quatre valeurs')
    T.eq(Preferences.get('export_page_margin'), '5 10 15 20', 'mémorisées')
    T.eq(pageUsefulWidthMm(), 210 - 30, 'largeur utile : page moins gauche et droite')
    open()
    T.eq(field('export_margin').value, '5 10 15 20', 'retrouvées à l’ouverture')
    // Unité changée : chaque valeur convertie
    field('export_unit').value = 'cm' ; field('export_unit').dispatchEvent(new Event('change'))
    T.eq(field('export_margin').value, '0,5 1 1,5 2', 'converties en cm')
    field('export_unit').value = 'mm' ; field('export_unit').dispatchEvent(new Event('change'))
    // Valeurs incorrectes : erreur, pas d'export
    for ( const bad of ['1 2 3', 'x', '150 0', '0 110'] ) {
      open()
      field('export_margin').value = bad
      T.eq(await submit(), null, `« ${bad} » refusé`)
    }
    closePanel()
  } finally {
    Preferences.saveData('export_page_margin', saved)
    closePanel()
  }
})

T.test('export : marges différentes appliquées aux pages PDF et SVG (#342)', async () => {
  const acc = await T.mark({type: 'acc', content: 'Marg7', top: 500, left: 500})
  const opts = {mode: 'book', width: 210, height: 297, margin: {top: 5, right: 10, bottom: 15, left: 30}, gap: 20}
  const stage = new Stage()
  try {
    await stage.build() ; stage.respace(opts)
    const layout = stage.layout(opts)
    const ref = new Stage()
    await ref.build() ; ref.respace(Object.assign({}, opts, {margin: 0}))
    const lay0 = ref.layout(Object.assign({}, opts, {margin: 0}))
    ref.remove()
    T.ok(Math.abs(layout.scale - lay0.scale * (210 - 40) / 210) < 1e-6, 'échelle : largeur moins gauche et droite')
    const svg = (await stage.svgPages(layout))[0]
    T.ok(/translate\(30 5\)/.test(svg), 'SVG : décalage gauche 30, haut 5')
    const pdf = await stage.pdfData(layout)
    T.includes(JSON.stringify(pdf), 'left:30mm;top:5mm', 'PDF : décalage gauche 30, haut 5')
  } finally {
    stage.remove()
    AObjet.remove(acc)
  }
})

T.test('page unique : nomenclature juste au-dessus de l’analyse, même page, aucun grand blanc (#343)', async () => {
  const ev = {pageX: 600, pageY: 600, clientX: 600, clientY: 600}
  const notes = ['np', 'pc'].map((st, i) => {
    const before = new Set(AObjet.items.map(m => m.id))
    AMark.createNew(ev, {type: 'not', subtype: st, content: st.toUpperCase(), top: 1500 + i * 60, left: 700})
    return AObjet.items.find(m => !before.has(m.id))
  })
  const opts = {mode: 'page', margin: 10, gap: 20}
  const stage = new Stage()
  try {
    await stage.build() ; stage.respace(opts) ; stage.addLegend()
    const layout = stage.layout(opts)
    T.eq(layout.slices.length, 1, 'une seule page')
    const legend = stage.items.find(i => i.el === stage.legendEl)
    T.ok(legend, 'nomenclature')
    const others = stage.items.filter(i => i !== legend)
    const blankPt = (Math.min(...others.map(i => i.top)) - legend.bottom) * layout.scale * 72 / 25.4
    T.ok(blankPt >= 0 && blankPt <= opts.gap + 0.5, `blanc nomenclature → analyse : ${blankPt.toFixed(1)} pt (au plus ${opts.gap} pt)`)
    const [t0, b0] = layout.slices[0]
    T.ok(t0 <= legend.top && b0 >= Math.max(...others.map(i => i.bottom)), 'page : de la nomenclature à la fin de l’analyse')
    T.ok(Math.abs(layout.height - ((b0 - t0) * layout.scale + 20)) < 0.01, 'hauteur de page : son contenu et les marges')
  } finally {
    stage.remove()
    notes.forEach(m => AObjet.remove(m))
  }
})
