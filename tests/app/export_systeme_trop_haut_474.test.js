// Système plus haut que la page à l'export (#474) : jamais coupé ;
// fenêtre « Réduction des systèmes » (%) / « Hauteur de page » (cm), en
// regard « Manque : x cm. » (rouge), « Ajusté. » ou « Excédant : x cm. »
// (vert), sans que rien ne bouge ; « Appliquer » : réglages enregistrés
const { Preferences } = await T.imp('Preferences')
const { Stage, Exporter, exportOptionsFromPrefs } = await T.imp('Exporter')

const KEYS = ['export_page_format', 'export_page_width', 'export_page_height', 'export_page_orientation', 'export_page_margin', 'export_systems_reduction']
const saved = Object.fromEntries(KEYS.map(k => [k, Preferences.get(k)]))
const restore = () => Exporter.remember(saved)
const P = () => document.querySelector('#export_fit_panel')
const setField = (f, v) => { f.value = v ; f.dispatchEvent(new Event('input')) }

// Options : page A4 dont la hauteur manque de +missMm+ au plus haut système
async function setup(missMm){
  Exporter.remember({export_page_format: 'A4', export_page_orientation: 'portrait', export_page_margin: 10, export_systems_reduction: 100})
  const opts = exportOptionsFromPrefs()
  const stage = new Stage() ; await stage.build()
  stage.respace(opts) ; stage.addLegend(opts.theme)
  opts.height = stage.tallestBlockPx * stage.bookScale(opts) + 20 - missMm
  return {opts, stage}
}

T.test('manque calculé ; réduction : échelle réduite, systèmes centrés, aucun système coupé', async () => {
  const {opts, stage} = await setup(5)
  try {
    T.ok(Math.abs(stage.missingHeightMm(opts) - 5) < 0.01, `manque 5 mm (${stage.missingHeightMm(opts).toFixed(2)})`)
    const full = stage.layout(Object.assign({}, opts, {reduction: 100}))
    const red = stage.layout(Object.assign({}, opts, {reduction: 80}))
    T.ok(Math.abs(red.scale / full.scale - 0.8) < 1e-6, 'échelle à 80 %')
    T.ok(Math.abs(red.contentW * red.scale - (opts.width - 20)) < 0.01, 'largeur utile remplie')
    T.ok(Math.abs((full.x0 - red.x0) - (red.contentW - full.contentW) / 2) < 0.01, 'systèmes centrés')
    const o = Object.assign({}, opts, {reduction: 80})
    T.ok(stage.missingHeightMm(o) < 0, 'réduit : tient')
    const blocks = stage.analyseItems.map(i => [i.top, i.bottom])
    const cut = red.slices.some(([y0, y1]) => blocks.some(([a, b]) => a < y0 - 0.5 && b > y0 + 0.5))
    T.no(cut, 'aucun bloc coupé entre deux pages')
  } finally { stage.remove() ; restore() }
})

T.test('fenêtre : Manque (rouge), Ajusté., Excédant (vert), rien ne bouge ; Appliquer : enregistré', async () => {
  const {opts, stage} = await setup(30)
  const h0 = opts.height
  try {
    const res = Exporter.askFit(stage, opts)
    await T.until(() => P(), 'fenêtre ouverte')
    T.eq(P().querySelector('span.panneau-title').textContent, 'Système plus haut que la page', 'titre')
    T.eq(P().querySelector('p.fit-text').textContent, 'Certains systèmes dépassent la hauteur de la page. Il est nécessaire de réduire la taille des portées et/ou augmenter la taille de la page.', 'texte')
    T.eq([...P().querySelectorAll('div.row > label')].map(l => l.textContent), ['Réduction des systèmes', 'Hauteur de page'], 'libellés')
    const [red, hgt] = P().querySelectorAll('input.range-value')
    T.eq(red.value, '100', 'réduction : 100')
    T.eq(hgt.value, String(Math.round(h0) / 10).replace('.', ','), 'hauteur en cm, virgule')
    const state = P().querySelector('div.fit-state')
    const apply = [...P().querySelectorAll('button')].find(b => b.textContent == 'Appliquer')
    T.ok(apply, 'bouton « Appliquer »')
    T.eq(state.textContent, 'Manque : 3 cm.', 'manque')
    T.eq(getComputedStyle(state).color, 'rgb(198, 40, 40)', 'rouge')
    T.ok(apply.disabled, 'Appliquer inaccessible')
    const box = () => { const r = state.getBoundingClientRect() ; const p = P().getBoundingClientRect() ; return [r.left, r.width, p.width, p.height].map(Math.round).join() }
    const colon = () => { const l = state.querySelector('span.fit-label') ; return Math.round(l.getBoundingClientRect().right) }
    const b0 = box(), c0 = colon()
    setField(hgt, String((Math.round(h0) + 30) / 10).replace('.', ','))
    T.ok(['Ajusté.', 'Excédant : 0,1 cm.'].includes(state.textContent), `hauteur + 3 cm : ajusté (${state.textContent})`)
    setField(hgt, String((Math.round(h0) + 80) / 10).replace('.', ','))
    T.ok(/^Excédant : [45],\d cm\.$|^Excédant : 5 cm\.$/.test(state.textContent), `excédant (${state.textContent})`)
    T.eq(getComputedStyle(state).color, 'rgb(46, 139, 62)', 'vert')
    T.no(apply.disabled, 'Appliquer accessible')
    T.eq(colon(), c0, 'deux-points alignés (Manque / Excédant)')
    T.eq(box(), b0, 'rien ne bouge')
    // « < » / « > » : pas de 0,1 cm, virgule gardée
    P().querySelectorAll('button.range-step')[3].click()
    await T.wait(50)
    T.ok(hgt.value.includes(','), `« > » : virgule (${hgt.value})`)
    setField(hgt, String(Math.round(h0) / 10).replace('.', ','))
    setField(red, '20')
    T.eq(state.textContent.startsWith('Excédant') || state.textContent == 'Ajusté.', true, `réduction 20 % : tient (${state.textContent})`)
    T.eq(box(), b0, 'rien ne bouge (bis)')
    setField(hgt, String((Math.round(h0) + 10) / 10).replace('.', ','))
    apply.click()
    T.eq(await res, true, 'Appliquer : export poursuivi')
    T.no(P(), 'fenêtre fermée')
    T.eq(opts.reduction, 20, 'réduction appliquée')
    T.eq(Number(Preferences.get('export_systems_reduction')), 20, 'réduction enregistrée')
    T.eq(Preferences.get('export_page_format'), 'custom', 'taille personnalisée')
    T.ok(Math.abs(Number(Preferences.get('export_page_height')) - (Math.round(h0) + 10)) < 0.01, 'hauteur enregistrée')
    const o2 = exportOptionsFromPrefs()
    T.ok(Math.abs(o2.height - (Math.round(h0) + 10)) < 0.01 && o2.reduction == 20, 'exports suivants : mêmes réglages')
  } finally { P() && P().remove() ; stage.remove() ; restore() }
})

T.test('export : système qui dépasse : fenêtre demandée ; Annuler : export abandonné', async () => {
  const ask = Exporter.askFit
  let asked = 0
  Exporter.askFit = async () => { asked++ ; return false }
  try {
    const {opts, stage} = await setup(5)
    stage.remove()
    await Exporter.export('pdf', opts)
    T.eq(asked, 1, 'fenêtre demandée')
    T.ok(/Exportation annulée/.test(document.body.textContent), 'export annulé')
  } finally { Exporter.askFit = ask ; restore() }
  const {opts, stage} = await setup(5)
  try {
    const res = Exporter.askFit(stage, opts)
    await T.until(() => P(), 'fenêtre')
    P().querySelector('button.btn-close').click()
    T.eq(await res, false, 'Annuler : false')
    T.no(P(), 'fermée')
  } finally { stage.remove() ; restore() }
})
