// Pages liminaires de l'export : section « Pages liminaires » du panneau
// d'export (thème, pages, position de la table des matières, bouton
// « Crédits… »), panneau « Crédits » (menu « Analyse > Crédits… »,
// credits.yaml), pages produites (faux-titre, copyright, page titre,
// table des matières, page crédits, nomenclature décochée), versions des
// thèmes, double page (côtés imposés)
const { Exporter, Stage, exportOptionsFromPrefs, liminaryFromPrefs } = await T.imp('Exporter')
const { CreditsPanel } = await T.imp('CreditsPanel')
const { Credits } = await T.imp('Credits')
const { Current } = await T.imp('Current')
const { Systeme } = await T.imp('Systeme')
const { AObjet } = await T.imp('AObjet')

const P = () => document.querySelector('#export_panel')
const C = () => document.querySelector('#credits_panel')
const LIM = (o = {}) => Object.assign({title: false, half: false, copyright: false, nomenclature: true, toc: false, credits: false, tocPosition: 'start'}, o)

T.test('menu « Analyse > Crédits… » sous « Informations… »', async () => {
  const labels = await T.invoke('test:appMenuLabels', {path: ['Analyse']})
  T.eq(labels[labels.indexOf('Informations…') + 1], 'Crédits…', 'juste au-dessous de « Informations… »')
  await T.invoke('test:appMenu', {path: ['Analyse', 'Crédits…'], click: true})
  await T.until(() => C(), 'panneau « Crédits » ouvert')
  CreditsPanel.close()
})

T.test('panneau d’export : section « Pages liminaires »', async () => {
  Exporter.remember({export_type: 'pdf', export_limin_title: false, export_limin_half: false, export_limin_copyright: false, export_limin_nomenclature: true, export_limin_toc: false, export_limin_credits: false, export_toc_position: 'start'})
  Exporter.ask()
  try {
    const cols = [...P().querySelectorAll('div.tab-pane[data-tab="file"] div.export-col')]
    T.eq(cols.map(c => [...c.querySelectorAll('.export-section-title')].map(t => t.firstChild.textContent)), [['Fichier exporté', 'Options', 'Numérotation des pages'], ['Mesures', 'Pages liminaires']], 'sections (numérotation sous « Options », #485)')
    T.no(cols[0].querySelector('#export_theme'), 'thème hors de « Fichier exporté »')
    const sec = P().querySelector('div.export-liminary-section')
    T.ok(sec.querySelector('.export-section-title #export_credits'), '« Crédits… » dans le titre de la section')
    const rows = [...cols[1].querySelectorAll('div.row:not(.export-section)')]
    const iTheme = rows.findIndex(r => r.querySelector('#export_theme'))
    T.ok(iTheme > rows.findIndex(r => r.querySelector('#export_measures_position')) && iTheme < rows.findIndex(r => r.querySelector('#export_num_blank')), 'thème dans « Pages liminaires »')
    T.eq([...P().querySelectorAll('div.export-limin-row div.num-choice > label')].map(l => l.textContent), ['Page titre', 'Page Faux-titre', 'Page copyright', 'Nomenclature', 'Table des matières', 'Page crédits'], 'pages')
    const pos = P().querySelector('#export_toc_position')
    T.eq([...pos.options].map(o => o.textContent), ['début', 'fin'], 'position : début, fin')
    T.ok(pos.closest('div.num-choice').previousElementSibling.querySelector('#export_limin_toc'), 'position sous la table des matières')
    const btn = P().querySelector('#export_credits')
    T.ok(pos.disabled && btn.disabled, 'grisés au départ')
    const check = (k, v) => { const b = P().querySelector(`#export_limin_${k}`) ; b.checked = v ; b.dispatchEvent(new Event('change')) }
    check('toc', true)
    T.no(pos.disabled, 'table des matières cochée : position dégrisée')
    for ( const k of ['title', 'copyright', 'credits'] ) {
      check(k, true) ; T.no(btn.disabled, `« Crédits… » dégrisé (${k})`) ; check(k, false)
    }
    T.ok(btn.disabled, '« Crédits… » regrisé')
    check('half', true)
    T.ok(btn.disabled, 'faux-titre seul : « Crédits… » grisé')
    check('credits', true)
    btn.click()
    await T.until(() => C(), '« Crédits… » ouvre le panneau')
    CreditsPanel.close()
    T.ok(P(), 'panneau d’export toujours ouvert')
    pos.value = 'end'
    check('nomenclature', false)
    const exp = Exporter.export
    let got
    Exporter.export = (format, opts) => { got = opts }
    try { P().querySelector('button.btn-default').click() } finally { Exporter.export = exp }
    T.eq(got.liminary, LIM({half: true, nomenclature: false, toc: true, tocPosition: 'end', credits: true}), 'options de l’export')
    T.eq(liminaryFromPrefs(), got.liminary, 'réglages enregistrés')
    T.eq(exportOptionsFromPrefs().liminary, got.liminary, 'réglages de la pagination')
  } finally { P() && P().remove() ; Exporter.panel = null ; Exporter.remember({export_limin_half: false, export_limin_nomenclature: true, export_limin_toc: false, export_limin_credits: false, export_toc_position: 'start'}) }
})

T.test('panneau « Crédits » : rubriques classiques, ajout, suppression, enregistrement', async () => {
  await CreditsPanel.open()
  try {
    const names = () => [...C().querySelectorAll('tbody input.vname')].map(i => i.value)
    T.eq(names(), ['Éditeur', 'Adresse éditeur', 'Site éditeur', 'Logo édition', 'Mise en page', 'Première publication', 'Dépôt légal', 'ISBN', 'Copyright', 'Imprimeur'], 'rubriques classiques (sans « Courriel éditeur »)')
    T.ok(C().querySelector('tr[data-key="logo"] button.credits-logo-choose'), 'logo : bouton « Choisir… »')
    T.eq(C().querySelectorAll('span.vars-del').length, 10, 'toutes supprimables')
    // Colonnes : « In » tout à gauche (cochée), nom sans entête, Valeur,
    // Courriel ; table bord à bord ; colonne des noms à la largeur de
    // « Première publication »
    T.eq([...C().querySelectorAll('thead th')].map(th => th.textContent), ['In', '', 'Valeur', 'Courriel', ''], 'entêtes')
    T.ok([...C().querySelectorAll('tbody td:first-child input.vin')].every(b => b.checked), '« In » coché par défaut, en première colonne')
    const tb = C().querySelector('table.credits-table').getBoundingClientRect(), pr = C().getBoundingClientRect()
    T.ok(Math.abs(tb.left - pr.left) < 2 && Math.abs(tb.right - pr.right) < 2, 'table bord à bord')
    const fp = C().querySelector('tr[data-key="first_publication"] input.vname')
    T.ok(fp.scrollWidth <= fp.clientWidth + 1 && fp.clientWidth - fp.scrollWidth < 8, `« Première publication » : étalon de la colonne (${fp.clientWidth}/${fp.scrollWidth})`)
    T.eq(C().querySelector('tr[data-key="publisher"] input.vvalue').placeholder, 'Éditions du Préau', 'exemple de valeur')
    T.ok(/@/.test(C().querySelector('tr[data-key="layout"] input.vmail').placeholder), 'exemple de courriel')
    T.no(C().querySelector('tr[data-key="logo"] input.vmail.cell'), 'logo : pas de courriel')
    T.eq(parseFloat(getComputedStyle(C().querySelector('tbody input.vname')).fontSize), 17, 'police agrandie')
    // Valeurs
    C().querySelector('tr[data-key="layout"] input.vmail').value = 'pm@exemple.fr'
    // ISBN hors de la page crédits (« In » décochée)
    C().querySelector('tr[data-key="isbn"] input.vin').checked = false
    const set = (key, v) => { C().querySelector(`tr[data-key="${key}"] input.vvalue`).value = v }
    set('publisher', 'Éditions du Préau') ; set('copyright', '© 2026 M. D.') ; set('isbn', '978-2-00-000000-0') ; set('layout', 'P. M.')
    // Rubrique classique renommée, puis supprimée
    C().querySelector('tr[data-key="printer"] input.vname').value = 'Impression'
    C().querySelector('tr[data-key="publisher_site"] span.vars-del').click()
    // « + » collé sous la table
    T.ok(C().querySelector('div.vars-add-row button.vars-add'), '« + » sous la table')
    C().querySelector('button.vars-add').click()
    const last = [...C().querySelectorAll('tbody tr')].pop()
    T.eq(document.activeElement, last.querySelector('input.vname'), 'nouvelle rubrique : nom à saisir')
    last.querySelector('input.vname').value = 'Illustration de couverture'
    last.querySelector('input.vvalue').value = 'J. D.'
    C().querySelector('button.btn-default').click()
    await T.until(async () => /Illustration de couverture/.test(await T.readFile('credits.yaml')), 'credits.yaml écrit')
    const yaml = await T.readFile('credits.yaml')
    T.no(/publisher_site/.test(yaml), 'rubrique supprimée')
    T.ok(/name: Impression/.test(yaml) && /key: printer/.test(yaml), 'rubrique classique renommée (clé gardée)')
  } finally { CreditsPanel.close() }
  await Credits.load()
  T.eq(Credits.valueOf('publisher'), 'Éditions du Préau', 'relu')
  T.eq(Credits.lines(true), ['© 2026 M. D.'], 'page copyright : le copyright seul')
  T.eq(Credits.lines(false), ['Éditions du Préau', 'Mise en page : P. M.', '(pm@exemple.fr)', 'Illustration de couverture : J. D.'], 'page crédits : courriel entre parenthèses dessous, ISBN (non « In ») absent')
  T.eq(Credits.lines(null), ['Éditions du Préau', 'Mise en page : P. M.', '(pm@exemple.fr)', '© 2026 M. D.', 'Illustration de couverture : J. D.'], 'sans page copyright : copyright compris')
  T.ok(/email: pm@exemple.fr/.test(await T.readFile('credits.yaml')) && /in: false/.test(await T.readFile('credits.yaml')), 'courriel et « In » enregistrés')
})

T.test('pages produites : ordre, double page, contenus, table des matières, thèmes', async () => {
  Object.assign(Current.analyse.infos, {piece_title: 'Sonate K. 545', analyst: 'Marie Durand'})
  await Credits.save([{key: 'publisher', name: 'Éditeur', value: 'Éditions du Préau'}, {key: 'copyright', name: 'Copyright', value: '© 2026'}, {key: 'layout', name: 'Mise en page', value: 'P. M.'}])
  const sys = Systeme.all[2]
  const tit = await T.mark({type: 'lay', subtype: 'tit', content: 'Exposition', top: sys.top - 40, left: 100})
  Exporter.remember({export_page_format: 'A4', export_page_orientation: 'portrait', export_page_margin: 15, export_double_page: false, export_theme: 'classique'})
  const run = async (lim, more = {}, fn) => {
    const opts = Object.assign(exportOptionsFromPrefs(), {liminary: LIM(lim)}, more)
    const stage = new Stage() ; await stage.build() ; stage.respace(opts) ; stage.addLegend(opts.theme)
    try { const layout = stage.layout(opts) ; await fn(layout, stage) } finally { stage.remove() }
  }
  const kinds = (stage, layout) => layout.slices.map(sl => {
    const els = stage.itemsIn(sl).map(i => i.el)
    const lim = els.find(e => e.classList.contains('sa-liminary'))
    return lim ? [...lim.classList].find(c => c.startsWith('sa-liminary-')).slice(12) : (els.length ? 'analyse' : 'blanche')
  })
  let base
  await run({}, {}, (layout) => { base = layout.slices.length })
  // Page simple : faux-titre, copyright, page titre, table des matières,
  // …, page crédits
  await run({title: true, half: true, copyright: true, toc: true, credits: true}, {}, async (layout, stage) => {
    const k = kinds(stage, layout)
    T.eq(k.slice(0, 4), ['half', 'copyright', 'title', 'toc'], 'ordre au début')
    T.eq(k[k.length - 1], 'credits', 'page crédits : la dernière')
    T.eq(layout.slices.length, base + 5, 'cinq pages ajoutées')
    T.eq(layout.slices[3].kind, 'toc', 'table des matières : pages « toc »')
    const html = (await stage.pdfData(layout)).code_html
    T.includes(html, 'Analyse de Sonate K. 545', 'faux-titre : « Analyse de <pièce> »')
    T.includes(html, 'Marie Durand', 'analyste')
    T.includes(html, 'ÉDITIONS DU PRÉAU', 'page titre : éditeur')
    T.includes(html, '© 2026', 'page copyright')
    T.includes(html, 'Mise en page : P. M.', 'page crédits')
    const toc = stage.content.querySelector('.sa-liminary-toc')
    T.includes(toc.textContent, 'Exposition', 'table des matières : titre de l’analyse')
    const page = layout.slices.findIndex(([y0, y1]) => stage.itemsIn([y0, y1]).some(i => i.el.id == `amark-${tit.id}`)) + 1
    T.ok(page > 4 && toc.textContent.includes(`Exposition${page}`), `numéro de page du titre (${page})`)
    // Page titre, version « a » (Classique) : « Analyse de », filet, pièce, filet, analyste
    const title = stage.content.querySelector('.sa-liminary-title')
    T.eq([...title.querySelectorAll('div')].filter(d => d.style.textAlign == 'center').map(d => d.textContent), ['ÉDITIONS DU PRÉAU', 'Analyse de', 'Sonate K. 545', 'Marie Durand'], 'page titre « a » : éditeur, « Analyse de », pièce, analyste')
    T.eq(title.querySelectorAll('div[style*="border-top"]').length, 2, 'page titre « a » : deux filets')
    const svg = await stage.svgPages(layout)
    T.ok(svg[0].includes('Analyse de Sonate K. 545'), 'SVG : faux-titre')
  })
  // Copyright sans page titre : avant le faux-titre ; table des matières à la fin
  await run({half: true, copyright: true, toc: true, tocPosition: 'end', credits: true}, {}, (layout, stage) => {
    const k = kinds(stage, layout)
    T.eq(k.slice(0, 2), ['copyright', 'half'], 'copyright en regard du faux-titre')
    T.eq(k.slice(-2), ['toc', 'credits'], 'table des matières à la fin, puis crédits')
  })
  // Double page : faux-titre et page titre au recto, copyright au verso
  await run({title: true, copyright: true, toc: true}, {double: true}, (layout, stage) => {
    T.eq(kinds(stage, layout).slice(0, 5), ['blanche', 'copyright', 'title', 'blanche', 'toc'], 'blanche, copyright (verso), titre (recto), blanche, table (recto)')
  })
  await run({title: true, half: true, toc: true}, {double: true}, (layout, stage) => {
    T.eq(kinds(stage, layout).slice(0, 4), ['half', 'blanche', 'title', 'blanche'], 'faux-titre, blanche, titre, blanche avant la table')
  })
  // Thème « Sobre » : page titre « b », crédits alignés à gauche
  await run({title: true, credits: true}, {theme: 'sobre'}, (layout, stage) => {
    const title = stage.content.querySelector('.sa-liminary-title')
    T.includes(title.textContent, 'Analyse de Sonate K. 545', 'page titre « b »')
    T.eq(title.querySelectorAll('div[style*="border-top"]').length, 0, '« b » : sans filet')
    T.eq(stage.content.querySelector('.sa-liminary-credits div[style*="text-align"]').style.textAlign, 'left', 'crédits à gauche')
  })
  // Aucune page liminaire : rien d'ajouté
  await run({}, {}, (layout, stage) => T.no(stage.content.querySelector('.sa-liminary'), 'aucune page liminaire'))
  AObjet.remove(tit)
})

T.test('nomenclature décochée : pas de page de nomenclature', async () => {
  const sys = Systeme.all[1]
  const n = await T.mark({type: 'not', subtype: 'np', content: 'NP', top: sys.top + 20, left: 400})
  const count = async (nomenclature) => {
    const opts = Object.assign(exportOptionsFromPrefs(), {liminary: LIM({nomenclature})})
    const stage = new Stage() ; await stage.build() ; stage.respace(opts) ; stage.addLegend(opts.theme)
    try { const layout = stage.layout(opts) ; return [layout.slices.length, !!stage.content.querySelector('.sa-legend')] } finally { stage.remove() }
  }
  const [withN, hasN] = await count(true)
  const [without, hasNot] = await count(false)
  T.ok(hasN, 'cochée : nomenclature')
  T.no(hasNot, 'décochée : aucune nomenclature')
  T.eq(without, withN - 1, 'une page de moins')
  AObjet.remove(n)
})
