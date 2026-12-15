// Entêtes et pieds de page de l'export (#476) : section du panneau
// d'export (trois portions, verso en double page, pages non numérotées,
// « ? »), marques {p} {P} {m} {M} {s} {S}, rendu PDF et SVG, pages non
// numérotées (liminaires, blanches, nomenclature no-num/num)
const { Preferences } = await T.imp('Preferences')
const { Stage, Exporter, exportOptionsFromPrefs, hfText } = await T.imp('Exporter')
const { Systeme } = await T.imp('Systeme')
const { AObjet } = await T.imp('AObjet')

const KEYS = ['export_headers', 'export_no_num_blank', 'export_no_num_liminary', 'export_no_num_toc', 'export_double_page', 'export_page_format', 'export_page_orientation', 'export_page_margin', 'export_page_width', 'export_page_height', 'export_document']
const saved = Object.fromEntries(KEYS.map(k => [k, Preferences.get(k)]))
const restore = () => Exporter.remember(saved)
const P = () => document.querySelector('#export_panel')
const HF = (o = {}) => Object.assign({header: ['{s}-{S}', 'Titre', ''], header_verso: ['', '', ''], footer: ['', 'p. {p} / {P}', 'm. {m}-{M}'], footer_verso: ['', '', ''], noNumBlank: true, noNumLiminary: true, noNumToc: true}, o)

T.test('marques des portions', async () => {
  T.eq(hfText('p. {p} / {P}, mes. {m}-{M}, syst. {s}-{S}', {p: 2, P: 9, m: 5, M: 12, s: 3, S: 4}), 'p. 2 / 9, mes. 5-12, syst. 3-4', 'remplacées')
  T.eq(hfText('{m}', {m: null}), '', 'sans valeur : rien')
  T.eq(hfText('{x} fixe', {}), '{x} fixe', 'texte fixe gardé')
})

T.test('{T} {C} {A} : titre, compositeur, analyste (#482)', async () => {
  const { Current } = await T.imp('Current')
  T.eq(hfText('{T} — {C} — {A}', {T: 'Sonate', C: 'Mozart', A: 'M. D.'}), 'Sonate — Mozart — M. D.', 'remplacées')
  Object.assign(Current.analyse.infos, {piece_title: 'Sonate K. 545', composer: 'Mozart', analyst: 'Marie Durand'})
  Exporter.remember({export_page_format: 'A4', export_page_orientation: 'portrait', export_page_margin: 15, export_double_page: false})
  const opts = Object.assign(exportOptionsFromPrefs(), {headers: HF({header: ['{T}', '{C}', '{A}']}), liminary: null})
  const stage = new Stage() ; await stage.build() ; stage.respace(opts)
  try {
    const layout = stage.layout(opts)
    T.eq(stage.headerFooter(layout, 0).header, ['Sonate K. 545', 'Mozart', 'Marie Durand'], 'entête de la page')
    T.includes((await stage.pdfData(layout)).code_html, 'Marie Durand', 'PDF')
  } finally { stage.remove() ; restore() }
})

T.test('panneau : portions dans le schéma (A–F, GA–DF), style par portion, « Numéroter », enregistrement', async () => {
  Exporter.remember({export_double_page: false, export_document: 'printer', export_page_margin: 25, export_headers: JSON.stringify({footer: ['', 'p. {p}', '']}), export_no_num_blank: true, export_no_num_liminary: false, export_no_num_toc: true})
  Exporter.ask()
  try {
    const sch = Exporter.schema
    T.eq([...P().querySelectorAll('text.pls-letter')].map(e => e.textContent), ['A', 'D', 'B', 'E', 'C', 'F'], 'lettres des portions (page simple)')
    T.eq(P().querySelector('input.pls-footer-recto-1').value, 'p. {p}', 'texte enregistré dans sa bande')
    T.ok(P().querySelectorAll('rect.pls-band.empty').length == 5, 'portions vides : sans présence')
    // Double page : 12 portions, lettres G… et D…
    const dbl = P().querySelector('#export_page_double') ; dbl.checked = true ; dbl.dispatchEvent(new Event('change'))
    T.eq(P().querySelectorAll('input.pls-input').length, 12, 'double page : 12 portions')
    T.eq([...P().querySelectorAll('text.pls-letter')].map(e => e.textContent).sort(), ['DA', 'DB', 'DC', 'DD', 'DE', 'DF', 'GA', 'GB', 'GC', 'GD', 'GE', 'GF'], 'lettres G… / D…')
    T.eq([...P().querySelectorAll('select.pls-like option')].map(o => o.textContent).slice(0, 3), ['Comme…', 'GA', 'GB'], 'menu « Comme… »')
    // Style de la portion choisie
    const gb = P().querySelector('input.pls-header-verso-1')
    gb.dispatchEvent(new Event('focus'))
    T.eq(sch.sel, {zone: 'header', side: 'verso', i: 1}, 'portion choisie')
    const size = P().querySelector('input.pls-size') ; size.value = '12' ; size.dispatchEvent(new Event('input'))
    P().querySelector('input.pls-style-italic').click()
    T.eq([sch.styles.header.verso[1].size, sch.styles.header.verso[1].style], [12, ['italic']], 'style de la portion')
    T.eq(sch.styles.header.recto[1].size, 9, 'autres portions inchangées')
    T.eq(gb.style.fontStyle, 'italic', 'schéma : texte en italique')
    // « Comme… »
    P().querySelector('input.pls-footer-recto-2').dispatchEvent(new Event('focus'))
    const like = P().querySelector('select.pls-like')
    like.value = [...like.options].find(o => o.textContent == 'GB').value ; like.dispatchEvent(new Event('change'))
    T.eq(sch.styles.footer.recto[2].size, 12, '« Comme… » : style de GB')
    // « Appliquer à tous »
    P().querySelector('button.pls-apply-all').click()
    T.ok(sch.allPortions().every(o => sch.styleOf(o).size == 12 && sch.styleOf(o).style.includes('italic')), '« Appliquer à tous »')
    // Hauteur : une ligne du plus grand texte
    T.ok(Math.abs(sch.header.height - 12 * 1.2 * 25.4 / 72) < .01, 'hauteur de l’entête : une ligne')
    T.eq(['blank', 'liminary', 'toc', 'nomenclature'].map(k => P().querySelector(`#export_num_${k}`).checked), [false, true, false, true], '« Numéroter » (cases)')
    // Exporter : réglages enregistrés et passés à l'export
    gb.value = 'Analyse' ; gb.dispatchEvent(new Event('input'))
    P().querySelector('#export_num_toc').checked = true
    const exp = Exporter.export
    let got
    Exporter.export = (format, opts) => { got = opts }
    try { P().querySelector('button.btn-default').click() } finally { Exporter.export = exp }
    T.eq(got.headers.header_verso[1], 'Analyse', 'export : entête verso')
    T.eq(got.headers.styles.header.verso[1].size, 12, 'export : style')
    T.eq(got.headers.noNumToc, false, 'export : table des matières numérotée')
    const o = exportOptionsFromPrefs().headers
    T.eq([o.header_verso[1], o.footer[1], o.styles.footer.recto[2].size, o.noNumToc, o.noNumNomenclature], ['Analyse', 'p. {p}', 12, false, false], 'enregistrés')
    T.ok(typeof o.headerOffset == 'number', 'décalage de l’entête enregistré')
  } finally { P() && P().remove() ; Exporter.panel = null ; restore() }
})

T.test('schéma : entête et pied seulement déplacés, dans leur marge (bord à bord) ; limites KDP', async () => {
  Exporter.remember({export_double_page: false, export_document: 'normal', export_page_margin: 25, export_headers: JSON.stringify({header: ['A', '', ''], header_offset: 10})})
  Exporter.ask()
  try {
    const sch = Exporter.schema
    T.eq(P().querySelectorAll('div.pls-handle').length, 4, 'poignées : les quatre marges seulement')
    T.ok(P().querySelector('rect.pls-kdp'), 'limites KDP dessinées')
    // Entête déplacé dans la table : jamais au-delà de la marge
    const off = P().querySelector('input.pls-val-header_offset')
    off.value = '24' ; off.dispatchEvent(new Event('change'))
    T.eq(sch.header.offset, 10, 'bord de l’entête au-delà de la marge : refusé')
    const max = Math.floor((25 - sch.bandMm('header')) * 10) / 10
    off.value = String(max).replace('.', ',') ; off.dispatchEvent(new Event('change'))
    T.eq(sch.header.offset, max, 'bord à bord : accepté')
    // KDP : rien au-delà de la limite (6,7 mm)
    off.value = '3' ; off.dispatchEvent(new Event('change'))
    T.eq(sch.header.offset, max, 'KDP : entête hors limite refusé')
    const doc = P().querySelector('#export_document') ; doc.value = 'printer' ; doc.dispatchEvent(new Event('change'))
    off.value = '3' ; off.dispatchEvent(new Event('change'))
    T.eq(sch.header.offset, 3, 'imprimeur : limite KDP non contraignante')
    // Bandes et textes à taille réelle ; texte en saisie : grossi
    const s = sch.scale, band = P().querySelector('rect.pls-band')
    T.ok(Math.abs(Number(band.getAttribute('height')) - 9 * 1.2 * 25.4 / 72 * s) < .05, 'bande : hauteur réelle')
    const a = P().querySelector('input.pls-header-recto-0')
    T.ok(Math.abs(parseFloat(a.style.fontSize) - 9 * 25.4 / 72 * s) < .05, 'texte : taille réelle')
    a.dispatchEvent(new Event('focus'))
    T.eq(parseFloat(a.style.fontSize), 13, 'en saisie : grossi (13 px)')
    a.dispatchEvent(new Event('blur'))
    T.ok(Math.abs(parseFloat(a.style.fontSize) - 9 * 25.4 / 72 * s) < .05, 'saisie finie : taille réelle')
    // Taille personnalisée depuis la table
    const w = P().querySelector('input.pls-val-width') ; w.value = '200' ; w.dispatchEvent(new Event('change'))
    T.eq(P().querySelector('#export_format').value, 'custom', 'largeur changée : taille personnalisée')
    T.eq(sch.width, 200, 'largeur')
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

T.test('rendu : style de chaque portion, entête et pied à leur décalage', async () => {
  Exporter.remember({export_page_format: 'A4', export_page_orientation: 'portrait', export_page_margin: 20, export_double_page: false})
  const st = (o) => Object.assign({font: 'Georgia', size: 9, style: [], color: '#333333'}, o)
  const styles = {header: {recto: [st({size: 14, style: ['bold', 'italic'], color: '#aa0000'}), st(), st()], verso: [st(), st(), st()]}, footer: {recto: [st(), st({style: ['underline']}), st()], verso: [st(), st(), st()]}}
  const opts = Object.assign(exportOptionsFromPrefs(), {headers: HF({header: ['Gauche', '', ''], footer: ['', 'p. {p}', ''], styles, headerOffset: 5, footerOffset: 7})})
  const stage = new Stage() ; await stage.build() ; stage.respace(opts)
  try {
    const layout = stage.layout(opts)
    const hb = stage.hfBox(layout, 0, 'header'), fb = stage.hfBox(layout, 0, 'footer')
    T.eq(Math.round(hb.top * 100) / 100, 5, 'entête : à 5 mm du haut')
    T.ok(Math.abs(hb.height - 14 * 1.2 * 25.4 / 72) < .01, 'entête : hauteur du plus grand texte')
    T.ok(Math.abs(fb.top + fb.height - (297 - 7)) < .01, 'pied : à 7 mm du bas')
    const pdf = (await stage.pdfData(layout)).code_html
    T.ok(/font-size:14pt;color:#aa0000;font-style:italic;font-weight:bold;/.test(pdf), 'PDF : style de la portion')
    T.includes(pdf, 'text-decoration:underline', 'PDF : souligné')
    T.includes(pdf, 'top:5mm', 'PDF : décalage de l’entête')
    const svg = (await stage.svgPages(layout))[0]
    T.ok(/<text class="sa-header"[^>]*fill="#aa0000" font-style="italic" font-weight="bold"[^>]*>Gauche/.test(svg), 'SVG : style de la portion')
  } finally { stage.remove() ; restore() }
})

T.test('page Nomenclature : numérotée ou non (case)', async () => {
  const n = await T.mark({type: 'not', subtype: 'np', content: 'NP', top: Systeme.all[0].top + 20, left: 400})
  Exporter.remember({export_page_format: 'A4', export_page_orientation: 'portrait', export_page_margin: 15, export_double_page: false})
  try {
    for ( const noNum of [true, false] ) {
      const opts = Object.assign(exportOptionsFromPrefs(), {headers: HF({noNumNomenclature: noNum, noNumLiminary: false})})
      const stage = new Stage() ; await stage.build() ; stage.respace(opts) ; stage.addLegend(opts.theme)
      try {
        const layout = stage.layout(opts)
        const i = layout.slices.findIndex(sl => stage.itemsIn(sl).some(it => it.el === stage.legendEl))
        T.ok(i >= 0, 'page de la nomenclature')
        T.eq(!!stage.headerFooter(layout, i), !noNum, `case ${noNum ? 'décochée' : 'cochée'} : page ${noNum ? 'non ' : ''}numérotée`)
      } finally { stage.remove() }
    }
  } finally { AObjet.remove(n) ; restore() }
})
