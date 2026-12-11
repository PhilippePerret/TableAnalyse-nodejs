// Panneau d'export : case « Réduire les blancs », hauteur max. de la
// préférence (non modifiable) ; décochée, aucun blanc réduit (#385)
const { Stage, Exporter } = await T.imp('Exporter')
const { Preferences } = await T.imp('Preferences')

const panel = () => document.querySelector('#export_panel')
const box = () => panel().querySelector('#export_blanks')
const closePanel = () => { const b = document.querySelector('#export_panel button.btn-close') ; b && b.click() }
const open = () => { closePanel() ; Exporter.ask() ; const s = panel().querySelector('#export_type') ; s.value = 'pdf' ; s.dispatchEvent(new Event('change')) }

T.test('case « Réduire les blancs », hauteur max. non modifiable, plus d’explication', async () => {
  open()
  try {
    T.no(panel().querySelector('#export_gap'), 'plus de champ « Espace blanc vertical maximal »')
    T.no(panel().textContent.includes('Plus grand espace'), 'plus d’explication')
    const row = box().closest('.row')
    T.eq(row.querySelector('label[for="export_blanks"]').textContent, 'Réduire les blancs', 'libellé après la case (#460)')
    T.ok(box().checked, 'cochée par défaut')
    const max = row.querySelector('span.export-blanks-max')
    const v = String(Math.round(Number(Preferences.get('export_systems_gap')) * 25.4 / 72 * 100) / 100).replace('.', ',')
    T.eq(max.textContent, `(max. ${v} mm)`, 'valeur de la préférence')
    T.no(row.querySelector('input[type="text"]'), 'non modifiable')
  } finally { closePanel() }
})

T.test('choix transmis à l’export et mémorisé', async () => {
  const saved = Preferences.get('export_blanks')
  const orig = Exporter.export
  try {
    for ( const on of [false, true] ) {
      open()
      let got = null
      Exporter.export = (format, o) => { got = o }
      box().checked = on
      panel().querySelector('button.btn-default').click()
      T.eq(got && got.blanks, on, `blancs ${on ? '' : 'non '}réduits transmis`)
      T.eq(Preferences.get('export_blanks'), on, 'mémorisé')
      open()
      T.eq(box().checked, on, 'retrouvé')
      closePanel()
    }
  } finally { Exporter.export = orig ; Preferences.set('export_blanks', saved) }
})

T.test('case décochée : aucun blanc réduit', async () => {
  const BASE = {mode: 'book', width: 210, height: 297, margin: 10, gap: 1}
  const tops = async (blanks) => {
    const stage = new Stage()
    try { await stage.build() ; stage.respace({...BASE, blanks}) ; return stage.items.map(i => Math.round(i.top)) }
    finally { stage.remove() }
  }
  const reduced = await tops(true), kept = await tops(false)
  const span = a => Math.max(...a) - Math.min(...a)
  T.ok(span(reduced) < span(kept), `blancs réduits (${span(reduced)} < ${span(kept)})`)
  const orig = await (async () => { const s = new Stage() ; try { await s.build() ; return s.items.map(i => Math.round(i.top)) } finally { s.remove() } })()
  T.eq(span(kept), span(orig), 'décochée : hauteur inchangée')
})
