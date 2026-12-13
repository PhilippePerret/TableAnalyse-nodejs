// Entêtes et pieds de page de l'export (#476) : section du panneau
// d'export (trois portions, verso en double page, pages non numérotées,
// « ? »), marques {p} {P} {m} {M} {s} {S}, rendu PDF et SVG, pages non
// numérotées (liminaires, blanches, nomenclature no-num/num)
const { Preferences } = await T.imp('Preferences')
const { Stage, Exporter, exportOptionsFromPrefs, hfText } = await T.imp('Exporter')
const { Systeme } = await T.imp('Systeme')
const { AObjet } = await T.imp('AObjet')

const KEYS = ['export_headers', 'export_no_num_blank', 'export_no_num_liminary', 'export_no_num_toc', 'export_double_page', 'export_page_format', 'export_page_orientation', 'export_page_margin']
const saved = Object.fromEntries(KEYS.map(k => [k, Preferences.get(k)]))
const restore = () => Exporter.remember(saved)
const P = () => document.querySelector('#export_panel')
const HF = (o = {}) => Object.assign({header: ['{s}-{S}', 'Titre', ''], header_verso: ['', '', ''], footer: ['', 'p. {p} / {P}', 'm. {m}-{M}'], footer_verso: ['', '', ''], noNumBlank: true, noNumLiminary: true, noNumToc: true}, o)

T.test('marques des portions', async () => {
  T.eq(hfText('p. {p} / {P}, mes. {m}-{M}, syst. {s}-{S}', {p: 2, P: 9, m: 5, M: 12, s: 3, S: 4}), 'p. 2 / 9, mes. 5-12, syst. 3-4', 'remplacées')
  T.eq(hfText('{m}', {m: null}), '', 'sans valeur : rien')
  T.eq(hfText('{x} fixe', {}), '{x} fixe', 'texte fixe gardé')
})

T.test('panneau : section sous « Pages », trois portions, verso en double page, cases, « ? »', async () => {
  Exporter.remember({export_double_page: false, export_headers: JSON.stringify({footer: ['', 'p. {p}', '']}), export_no_num_blank: true, export_no_num_liminary: false, export_no_num_toc: true})
  Exporter.ask()
  try {
    const titles = [...P().querySelectorAll('div.export-section-title')].map(e => e.textContent.replace('?', '').trim())
    T.eq(titles.slice(-2), ['Pages', 'Entête et pied de page'], 'section sous « Pages »')
    T.ok(P().querySelector('div.export-section-title button.aide'), '« ? »')
    const labels = [...P().querySelectorAll('div.hf-row > label')].map(l => l.textContent)
    T.eq(labels, ['Entête', 'verso', 'Pied de page', 'verso'], 'quatre lignes')
    T.eq([...P().querySelectorAll('div.hf-row')].map(r => r.querySelectorAll('input.hf-field').length), [3, 3, 3, 3], 'trois portions')
    T.eq([...P().querySelectorAll('div.hf-row-header span.multi-name')].map(e => e.textContent), ['gauche', 'centre', 'droite'], 'noms des portions')
    T.eq(P().querySelector('input.hf-footer-1').value, 'p. {p}', 'valeur enregistrée')
    const verso = () => [...P().querySelectorAll('div.hf-row-header_verso input, div.hf-row-footer_verso input')]
    T.ok(verso().every(f => f.disabled), 'verso inaccessible en page simple')
    const dbl = P().querySelector('#export_page_double') ; dbl.checked = true ; dbl.dispatchEvent(new Event('change'))
    T.ok(verso().every(f => !f.disabled), 'double page : verso accessible')
    T.eq(['blank', 'liminary', 'toc'].map(k => P().querySelector(`#export_no_num_${k}`).checked), [true, false, true], 'cases')
    T.eq([...P().querySelectorAll('div.hf-check label[for]')].map(l => l.textContent), ['Ne pas numéroter les pages blanches', 'Ne pas numéroter les pages liminaires', 'Ne pas numéroter la table des matières'], 'libellés des cases')
    // Exporter : réglages enregistrés et passés à l'export
    P().querySelector('input.hf-header-0').value = 'Analyse'
    P().querySelector('input.hf-footer_verso-2').value = '{p}'
    const exp = Exporter.export
    let got
    Exporter.export = (format, opts) => { got = opts }
    try { [...P().querySelectorAll('button')].find(b => b.textContent == 'Exporter').click() } finally { Exporter.export = exp }
    T.eq(got.headers.header[0], 'Analyse', 'export : entête')
    T.eq(got.headers.footer_verso[2], '{p}', 'export : pied verso')
    const o = exportOptionsFromPrefs().headers
    T.eq([o.header[0], o.footer[1], o.footer_verso[2], o.noNumLiminary], ['Analyse', 'p. {p}', '{p}', false], 'enregistrés')
  } finally { P() && P().remove() ; Exporter.panel = null ; restore() }
})

T.test('rendu PDF et SVG ; pages non numérotées ; verso', async () => {
  Exporter.remember({export_page_format: 'A4', export_page_orientation: 'portrait', export_page_margin: 15, export_double_page: false})
  const opts = Object.assign(exportOptionsFromPrefs(), {headers: HF()})
  const stage = new Stage() ; await stage.build() ; stage.respace(opts)
  try {
    const layout = stage.layout(opts)
    const N = layout.slices.length
    T.ok(N > 1, `plusieurs pages (${N})`)
    const hf1 = stage.headerFooter(layout, 0)
    T.eq(hf1.footer[1], `p. 1 / ${N}`, 'page 1 : numéro et nombre de pages')
    T.eq(hf1.header[1], 'Titre', 'texte fixe')
    T.ok(/^\d+-\d+$/.test(hf1.header[0]) && hf1.header[0].startsWith('1-'), `systèmes de la page (${hf1.header[0]})`)
    T.ok(/^m\. \d+-\d+$/.test(hf1.footer[2]), `mesures de la page (${hf1.footer[2]})`)
    const hf2 = stage.headerFooter(layout, 1)
    const S1 = Number(hf1.header[0].split('-')[1]), s2 = Number(hf2.header[0].split('-')[0])
    T.eq(s2, S1 + 1, 'page 2 : système suivant')
    const pdf = (await stage.pdfData(layout)).code_html
    T.eq((pdf.match(/class="sa-footer"/g) || []).length, N, 'PDF : un pied par page')
    T.includes(pdf, `p. 2 / ${N}`, 'PDF : page 2')
    const svg = await stage.svgPages(layout)
    T.ok(/<text class="sa-footer"[^>]*text-anchor="middle"[^>]*>p\. 1 \//.test(svg[0]), 'SVG : pied centré')
    T.ok(/<text class="sa-header"[^>]*text-anchor="start"/.test(svg[0]), 'SVG : entête à gauche')
    // Pages liminaires, blanches
    const kind = layout.slices[0].kind
    layout.slices[0].kind = 'liminary'
    T.eq(stage.headerFooter(layout, 0), null, 'liminaire : ni entête ni pied')
    layout.headers = HF({noNumLiminary: false})
    T.ok(stage.headerFooter(layout, 0), 'liminaire numérotée si la case est décochée')
    layout.slices[0].kind = kind
    const blank = Object.assign([-100000, -99000], {})
    layout.slices.push(blank)
    layout.headers = HF()
    T.eq(stage.headerFooter(layout, layout.slices.length - 1), null, 'page blanche : rien')
    layout.headers = HF({noNumBlank: false})
    T.ok(stage.headerFooter(layout, layout.slices.length - 1), 'page blanche numérotée si la case est décochée')
    layout.slices.pop()
    // Double page : verso
    layout.double = true
    layout.headers = HF({footer_verso: ['{p}', '', '']})
    T.eq(stage.headerFooter(layout, 1).footer, ['2', '', ''], 'verso : lignes verso')
    T.eq(stage.headerFooter(layout, 0).footer[1], `p. 1 / ${N}`, 'recto : lignes recto')
    layout.headers = HF()
    T.eq(stage.headerFooter(layout, 1).footer[1], `p. 2 / ${N}`, 'verso vide : lignes du recto')
    // Rien défini : rien
    layout.headers = HF({header: ['', '', ''], footer: ['', '', '']})
    T.eq(stage.headerFooter(layout, 0), null, 'aucune portion : rien')
  } finally { stage.remove() ; restore() }
})

T.test('{nomenclature no-num} / {nomenclature num}', async () => {
  const sys = Systeme.all[1]
  const n = await T.mark({type: 'not', subtype: 'np', content: 'NP', top: sys.top + 20, left: 400})
  const mk = await T.mark({type: 'txt', subtype: 'size2', content: '{nomenclature no-num}', top: sys.top + sys.height + 60, left: 300})
  Exporter.remember({export_page_format: 'A4', export_page_orientation: 'portrait', export_page_margin: 15, export_double_page: false})
  try {
    for ( const [flag, expected] of [['no-num', false], ['num', true]] ) {
      mk.setValue(`{nomenclature ${flag}}`)
      const opts = Object.assign(exportOptionsFromPrefs(), {headers: HF()})
      const stage = new Stage() ; await stage.build() ; stage.respace(opts) ; stage.addLegend(opts.theme)
      try {
        T.ok(stage.legendInline, `${flag} : nomenclature à la place de la marque`)
        T.eq(stage.legendNum, flag, `${flag} : lu`)
        const layout = stage.layout(opts)
        const i = layout.slices.findIndex(sl => stage.itemsIn(sl).some(it => it.el === stage.legendEl))
        T.ok(i >= 0, 'page de la nomenclature')
        T.eq(!!stage.headerFooter(layout, i), expected, `${flag} : page ${expected ? '' : 'non '}numérotée`)
      } finally { stage.remove() }
    }
  } finally { AObjet.remove(n) ; AObjet.remove(mk) ; restore() }
})
