// Panneau d'export (#460, #476) : deux onglets, « Fichier » (deux
// colonnes : « Fichier exporté » et « Options » ; « Mesures », « Pages
// liminaires » et « Numérotation des pages ») et « Disposition » (format, orientation,
// page simple/double, schéma de la page)
const { Exporter } = await T.imp('Exporter')
const P = () => document.querySelector('#export_panel')

T.test('onglets, sections et colonnes', async () => {
  Exporter.ask()
  try {
    const sel = P().querySelector('#export_type') ; sel.value = 'pdf' ; sel.dispatchEvent(new Event('change'))
    T.eq([...P().querySelectorAll('div.tabs-bar button.tab')].map(b => b.textContent), ['Fichier', 'Disposition'], 'deux onglets')
    const cols = [...P().querySelectorAll('div.tab-pane[data-tab="file"] div.export-col')]
    T.eq(cols.length, 2, 'deux colonnes')
    T.eq(cols.map(c => [...c.querySelectorAll('.export-section-title')].map(t => t.firstChild.textContent)), [['Fichier exporté', 'Options', 'Numérotation des pages'], ['Mesures', 'Pages liminaires']], 'sections')
    T.ok(cols[0].querySelector('#export_blanks') && cols[0].querySelector('#export_reduce') && cols[0].querySelector('#export_color'), 'options : trois cases')
    T.ok(cols[1].querySelector('#export_measures_position') && cols[1].querySelector('#export_measures_all'), 'mesures')
    T.eq(P().querySelector('label[for="export_reduce"]').textContent, 'Réduire taille fichier', 'libellé')
    // « Page » sous « Type » (thème : section « Pages liminaires ») :
    // unique (écran), fixe (livre)
    const rows = [...cols[0].querySelectorAll('div.row:not(.export-section) > label')].map(l => l.textContent)
    T.eq(rows.slice(0, 3), ['Format', 'Type', 'Page'], '« Page » sous « Type »')
    T.eq(['page', 'book'].map(v => P().querySelector(`label[for="export_mode_${v}"]`).textContent.trim()), ['unique (écran)', 'fixe (livre)'], 'choix de la page')
    // Numérotation des pages
    T.eq([...P().querySelectorAll('div.export-num-row div.num-choice label')].map(l => l.textContent), ['pages blanches', 'pages liminaires', 'table des matières', 'page Nomenclature'], 'cases « Numéroter »')
    // Disposition
    const lay = P().querySelector('div.tab-pane[data-tab="layout"]')
    T.ok(lay.querySelector('div.export-page-row #export_format') && lay.querySelector('#export_orientation') && lay.querySelector('#export_page_double'), 'format, orientation, page simple/double')
    T.ok(lay.querySelector('#export_schema svg.pls-svg') && lay.querySelector('table.pls-table'), 'schéma et table des valeurs')
    T.eq([...lay.querySelectorAll('.pls-group-label')].map(e => e.textContent), ['Page', 'Couverture', 'Style des textes'], 'groupes')
    T.eq([...P().querySelector('#export_unit').options].map(o => o.textContent), ['mm', 'cm', 'po', 'pt', 'pc'], 'unités abrégées')
    // HTML : le format seul, pas de disposition
    sel.value = 'html' ; sel.dispatchEvent(new Event('change'))
    T.ok(P().querySelector('div.tabs-bar button.tab[data-tab="layout"]').hidden, 'HTML : pas de disposition')
    sel.value = 'pdf' ; sel.dispatchEvent(new Event('change'))
    T.ok(!P().querySelector('div.tabs-bar button.tab[data-tab="layout"]').hidden, 'PDF : disposition')
  } finally { const c = P() && P().querySelector('button.btn-close') ; c && c.click() }
})
