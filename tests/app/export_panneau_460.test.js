// Panneau d'export (#460) : deux colonnes, sections « Document »,
// « Numéros de mesure » (gauche), « Pages » (droite)
const { Exporter } = await T.imp('Exporter')
const P = () => document.querySelector('#export_panel')

T.test('sections et colonnes', async () => {
  Exporter.ask()
  try {
    const sel = P().querySelector('#export_type') ; sel.value = 'pdf' ; sel.dispatchEvent(new Event('change'))
    const cols = [...P().querySelectorAll('div.export-col')]
    T.eq(cols.length, 2, 'deux colonnes')
    T.eq(cols.map(c => [...c.querySelectorAll('.export-section-title')].map(t => t.firstChild.textContent)), [['Document', 'Numéros de mesure'], ['Pages', 'Entête et pied de page']], 'sections (entête et pied de page, #476)')
    T.ok(cols[0].querySelector('#export_blanks') && cols[0].querySelector('#export_reduce'), 'réduire les blancs avec réduire la taille')
    T.ok(cols[1].querySelector('#export_margin') && cols[1].querySelector('#export_orientation'), 'marges et orientation : pages')
    T.ok(cols[0].querySelector('#export_raise_measures') && cols[0].querySelector('#export_measures_all'), 'numéros de mesure')
    T.eq(P().querySelector('label[for="export_reduce"]').textContent, 'Réduire taille fichier', 'libellé')
    const t1 = cols[0].querySelector('.export-section-title').getBoundingClientRect().top
    T.ok(t1 - P().querySelector('div.panneau-head').getBoundingClientRect().bottom < 30, 'peu d’air au-dessus du premier titre')
  } finally { const c = P() && P().querySelector('button.btn-close') ; c && c.click() }
})
