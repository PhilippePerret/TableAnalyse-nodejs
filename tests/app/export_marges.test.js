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
// Marges : table des valeurs de l'onglet « Disposition » (#476) [haut,
// bas, gauche (intérieure), droite (extérieure)]
const mfields = () => ['top', 'bottom', 'left', 'right'].map(k => panel().querySelector(`input.pls-val-${k}`))
const getM = () => mfields().map(f => f.value)
const setM = vs => mfields().forEach((f, i) => { f.value = String(vs[i]) ; f.dispatchEvent(new Event('change')) })
const open = () => { closePanel() ; Exporter.ask() ; field('export_type').value = 'pdf' ; field('export_type').dispatchEvent(new Event('change')) }

T.test('case « Mémoriser pour l’analyse courante » : tout en bas, à droite, sous les onglets (#341, #460, #476)', async () => {
  open()
  const rem = panel().querySelector('div.export-remember')
  T.ok(rem && rem.querySelector('#export_remember'), 'à part, sous les réglages')
  T.eq(rem.querySelector('label').textContent, 'Mémoriser pour l’analyse courante'.replace('’', "'"), 'libellé')
  T.eq(rem.nextElementSibling && rem.nextElementSibling.classList.contains('buttons') || rem.nextElementSibling && rem.nextElementSibling.classList.contains('panneau-msg'), true, 'juste avant le pied de page')
  T.ok(panel().getBoundingClientRect().right - rem.querySelector('label').getBoundingClientRect().right < 60, 'à droite')
  T.ok(panel().querySelector('div.tabs').getBoundingClientRect().bottom < field('export_remember').getBoundingClientRect().top, 'sous les onglets')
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

T.test('panneau : marges transmises, contrôlées, mémorisées (#342, table des valeurs #476)', async () => {
  const saved = [Preferences.get('export_page_margin'), Preferences.get('export_document'), Preferences.get('export_headers')]
  try {
    Exporter.remember({export_document: 'printer', export_headers: ''})
    open()
    T.eq(getM(), ['10,0', '10,0', '10,0', '10,0'], 'valeurs actuelles (haut, bas, gauche, droite)')
    setM([15, 15, 20, 20])
    let got = await submit()
    T.eq(got && got.opts.margin, {top: 15, right: 20, bottom: 15, left: 20}, 'quatre champs')
    open()
    setM([12, 15, 20, 10])
    field('export_remember').checked = true
    got = await submit()
    T.eq(got && got.opts.margin, {top: 12, right: 10, bottom: 15, left: 20}, 'quatre valeurs')
    T.eq(Preferences.get('export_page_margin'), '12 10 15 20', 'mémorisées')
    T.eq(pageUsefulWidthMm(), 210 - 30, 'largeur utile : page moins gauche et droite')
    open()
    T.eq(getM(), ['12,0', '15,0', '20,0', '10,0'], 'retrouvées à l’ouverture')
    // Unité changée : chaque valeur convertie
    field('export_unit').value = 'cm' ; field('export_unit').dispatchEvent(new Event('change'))
    T.eq(getM(), ['1,20', '1,50', '2,00', '1,00'], 'converties en cm')
    field('export_unit').value = 'mm' ; field('export_unit').dispatchEvent(new Event('change'))
    // Valeurs incorrectes : refusées, valeur précédente gardée (contenu
    // trop petit ; entête qui ne tient plus dans la marge, bord à bord)
    for ( const [k, bad] of [['top', ''], ['top', 'x'], ['top', '280'], ['left', '200'], ['top', '2']] ) {
      open()
      const f = panel().querySelector(`input.pls-val-${k}`)
      f.value = bad ; f.dispatchEvent(new Event('change'))
      T.eq(getM(), ['12,0', '15,0', '20,0', '10,0'], `${k} « ${bad} » refusé`)
    }
    closePanel()
  } finally {
    Exporter.remember({export_page_margin: saved[0], export_document: saved[1], export_headers: saved[2]})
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

T.test('page simple / double page : pictos après l’orientation, noms des marges, pages paires inversées (#390, #476)', async () => {
  const saved = [Preferences.get('export_page_margin'), Preferences.get('export_double_page'), Preferences.get('export_document')]
  try {
    Exporter.remember({export_document: 'printer'})
    open()
    const row = field('export_orientation').closest('.export-page-row')
    T.ok(row && row.querySelector('#export_page_single') && row.querySelector('#export_page_double'), 'pictos sur la ligne du format et de l’orientation')
    T.ok(row.querySelectorAll('label.page-kind svg').length == 2, 'deux pictos')
    const names = () => ['left', 'right'].map(k => panel().querySelector(`tr.pls-row-${k} td.pls-name:not(.pls-group)`).textContent)
    T.eq(names(), ['gauche', 'droite'], 'page simple : gauche, droite')
    const dbl = field('export_page_double') ; dbl.checked = true ; dbl.dispatchEvent(new Event('change'))
    T.eq(names(), ['intérieure', 'extérieure'], 'double page : intérieure, extérieure')
    setM([10, 10, 25, 5])
    const got = await submit()
    T.ok(got && got.opts.double, 'double page transmis')
    T.eq(Preferences.get('export_double_page'), true, 'mémorisé')
    const { pageMargins } = await T.imp('Exporter')
    const layout = {margin: got.opts.margin, double: true}
    T.eq([pageMargins(layout, 0).left, pageMargins(layout, 0).right], [25, 5], 'page 1 : intérieure à gauche')
    T.eq([pageMargins(layout, 1).left, pageMargins(layout, 1).right], [5, 25], 'page 2 : intérieure à droite')
    open()
    T.ok(field('export_page_double').checked, 'retrouvé à l’ouverture')
  } finally {
    Exporter.remember({export_page_margin: saved[0], export_double_page: saved[1], export_document: saved[2]})
    closePanel()
  }
})
