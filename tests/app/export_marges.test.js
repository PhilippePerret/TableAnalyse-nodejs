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
// Marges : quatre champs [haut, bas, gauche (intérieure), droite (extérieure)]
const mfields = () => [...panel().querySelectorAll('#export_margin input.range-value')]
const getM = () => mfields().map(f => f.value)
const setM = vs => mfields().forEach((f, i) => { f.value = String(vs[i]) ; f.dispatchEvent(new Event('input')) })
const open = () => { closePanel() ; Exporter.ask() ; field('export_type').value = 'pdf' ; field('export_type').dispatchEvent(new Event('change')) }

T.test('case « Mémoriser dans l’analyse » : tout en bas, à droite (#341, #460)', async () => {
  open()
  const rem = panel().querySelector('div.export-remember')
  T.ok(rem && rem.querySelector('#export_remember'), 'à part, sous les réglages')
  T.eq(rem.nextElementSibling && rem.nextElementSibling.classList.contains('buttons') || rem.nextElementSibling && rem.nextElementSibling.classList.contains('panneau-msg'), true, 'juste avant le pied de page')
  T.ok(panel().getBoundingClientRect().right - rem.querySelector('label').getBoundingClientRect().right < 60, 'à droite')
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
    T.eq(getM(), ['10', '10', '10', '10'], 'valeurs actuelles (haut, bas, gauche, droite)')
    setM([15, 15, 20, 20])
    let got = await submit()
    T.eq(got && got.opts.margin, {top: 15, right: 20, bottom: 15, left: 20}, 'quatre champs')
    open()
    setM([5, 15, 20, 10])
    field('export_remember').checked = true
    got = await submit()
    T.eq(got && got.opts.margin, {top: 5, right: 10, bottom: 15, left: 20}, 'quatre valeurs')
    T.eq(Preferences.get('export_page_margin'), '5 10 15 20', 'mémorisées')
    T.eq(pageUsefulWidthMm(), 210 - 30, 'largeur utile : page moins gauche et droite')
    open()
    T.eq(getM(), ['5', '15', '20', '10'], 'retrouvées à l’ouverture')
    // Unité changée : chaque valeur convertie
    field('export_unit').value = 'cm' ; field('export_unit').dispatchEvent(new Event('change'))
    T.eq(getM(), ['0,5', '1,5', '2', '1'], 'converties en cm')
    field('export_unit').value = 'mm' ; field('export_unit').dispatchEvent(new Event('change'))
    // Valeurs incorrectes : erreur, pas d'export
    for ( const bad of [['', 1, 1, 1], ['x', 1, 1, 1], [150, 150, 0, 0], [0, 0, 110, 110]] ) {
      open()
      setM(bad)
      T.eq(await submit(), null, `« ${bad.join(' ')} » refusé`)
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

T.test('page simple / double page : pictos sur « Orientation », noms des marges, pages paires inversées (#390)', async () => {
  const saved = [Preferences.get('export_page_margin'), Preferences.get('export_double_page')]
  try {
    open()
    const orient = field('export_orientation').closest('.row')
    T.ok(orient.querySelector('#export_page_single') && orient.querySelector('#export_page_double'), 'pictos sur la ligne « Orientation »')
    T.ok(orient.querySelectorAll('label.page-kind svg').length == 2, 'deux pictos')
    const names = () => [...panel().querySelectorAll('#export_margin span.multi-name')].map(n => n.textContent)
    T.eq(names(), ['haut', 'bas', 'gauche', 'droite'], 'page simple : gauche, droite')
    T.eq(panel().querySelectorAll('#export_margin button.range-step').length, 2, 'un seul « < » et « > »')
    const dbl = field('export_page_double') ; dbl.checked = true ; dbl.dispatchEvent(new Event('change'))
    T.eq(names(), ['haut', 'bas', 'intérieure', 'extérieure'], 'double page : intérieure, extérieure')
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
    Preferences.saveData('export_page_margin', saved[0]) ; Preferences.saveData('export_double_page', saved[1])
    closePanel()
  }
})
