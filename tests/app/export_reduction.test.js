// Export PDF : case « Réduire la taille » (Ghostscript présent), PDF
// réduit à la place de l'original (#367)
const { Stage, Exporter } = await T.imp('Exporter')
const { Preferences } = await T.imp('Preferences')

const BASE = {mode: 'book', width: 210, height: 297, margin: 10, gap: 20}
const box = () => document.querySelector('#export_panel #export_reduce')
const closePanel = () => { const b = document.querySelector('#export_panel button.btn-close') ; b && b.click() }
const openPanel = async () => { Exporter.ask() ; await Exporter.reduceDetection }
const setType = v => { const s = document.querySelector('#export_type') ; s.value = v ; s.dispatchEvent(new Event('change')) }

T.test('case « Réduire la taille » : PDF seulement, accessible avec Ghostscript, mémorisée', async () => {
  await T.invoke('test:noGhostscript', {on: false})
  await openPanel()
  T.ok(box(), 'case présente')
  T.eq(document.querySelector('label[for="export_reduce"]').textContent, 'Réduire taille fichier', 'libellé')
  T.ok(!box().disabled, 'accessible (Ghostscript présent)')
  T.no(box().closest('.row').classList.contains('disabled'), 'rangée accessible')
  setType('svg')
  T.ok(box().closest('.row').hidden, 'cachée en SVG')
  setType('pdf')
  T.no(box().closest('.row').hidden, 'montrée en PDF')
  // Choix transmis à l'export et mémorisé
  let got = null
  const orig = Exporter.export
  Exporter.export = (format, o) => { got = {format, o} }
  box().checked = true
  document.querySelector('#export_panel button.btn-default').click()
  Exporter.export = orig
  T.eq(got && got.o.reduce, true, 'réduction transmise à l’export')
  T.eq(Preferences.get('export_reduce'), true, 'choix mémorisé')
  await openPanel()
  T.ok(box().checked, 'choix retrouvé')
  closePanel()
})

T.test('sans Ghostscript : case grisée et inaccessible, aucune réduction transmise', async () => {
  await T.invoke('test:noGhostscript', {on: true})
  try {
    await openPanel()
    T.ok(box().disabled, 'inaccessible')
    T.ok(box().closest('.row').classList.contains('disabled'), 'grisée')
    T.eq(getComputedStyle(box().closest('.row')).opacity, '0.4', 'libellé grisé aussi')
    let got = null
    const orig = Exporter.export
    Exporter.export = (format, o) => { got = {format, o} }
    document.querySelector('#export_panel button.btn-default').click()
    Exporter.export = orig
    T.eq(got && got.o.reduce, false, 'pas de réduction')
    T.eq(Preferences.get('export_reduce'), true, 'choix mémorisé gardé')
  } finally { closePanel() ; await T.invoke('test:noGhostscript', {on: false}) }
})

T.test('PDF réduit à la place de l’original', async () => {
  const pdfData = async () => {
    const stage = new Stage()
    try { await stage.build() ; stage.respace(BASE) ; stage.toGray() ; return await stage.pdfData(stage.layout(BASE)) }
    finally { stage.remove() }
  }
  const pathFull = await T.invoke('analyse:exportPdf', {...await pdfData(), reduce: false})
  const sizeFull = await T.invoke('test:fileSize', {path: pathFull})
  const pdfCount = async () => (await T.listFiles('export')).filter(f => /\.pdf$/.test(f)).length
  const before = await pdfCount()
  const pathRed = await T.invoke('analyse:exportPdf', {...await pdfData(), reduce: true})
  const sizeRed = await T.invoke('test:fileSize', {path: pathRed})
  T.eq(await pdfCount(), before + 1, 'un seul PDF produit (original remplacé)')
  T.ok(sizeFull > 0 && sizeRed > 0, `tailles lues (${sizeFull}, ${sizeRed})`)
  T.ok(sizeRed < sizeFull * 0.8, `PDF réduit (${sizeFull} → ${sizeRed} octets)`)
  T.eq(await T.invoke('test:fileHead', {path: pathRed, n: 5}), '%PDF-', 'PDF valide')
  // Images en RVB (avec le profil ICC, Aperçu affichait une page vide)
  const raw = await T.invoke('test:fileHead', {path: pathRed, n: sizeRed})
  T.includes(raw, '/DeviceRGB', 'images en RVB')
})
