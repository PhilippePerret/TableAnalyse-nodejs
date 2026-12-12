// {page(<variable>)}, {systeme(<variable>)} dans les textes : page de
// l'export (réglages enregistrés, même découpage que l'export) et numéro
// du système de la marque
const { AObjet } = await T.imp('AObjet')
const { Variables } = await T.imp('Variables')
const { Systeme } = await T.imp('Systeme')
const { Preferences } = await T.imp('Preferences')
const { Pagination } = await T.imp('Pagination')
const { Stage, exportOptionsFromPrefs } = await T.imp('Exporter')

const KEYS = ['export_page_format', 'export_page_width', 'export_page_height', 'export_page_orientation', 'export_page_margin', 'measure_in_texts']
const saved = Object.fromEntries(KEYS.map(k => [k, Preferences.get(k)]))
const restore = () => KEYS.forEach(k => Preferences.set(k, saved[k]))

T.test('{systeme(v)} : numéro du système ; plusieurs marques ; en toutes lettres', async () => {
  const s2 = Systeme.all[1], s3 = Systeme.all[2]
  const a = await T.mark({type: 'mot', content: 'A', top: s2.top + 20, left: 400})
  const b = await T.mark({type: 'mot', content: 'B', top: s3.top + 20, left: 400})
  let txt
  try {
    a.setVariable('motA') ; b.setVariable('motA')
    txt = await T.mark({type: 'txt', subtype: 'size2', content: 'Voir {systeme(motA)}', top: 300, left: 300})
    T.eq(txt.contentSpan.textContent, 'Voir syst. 2 et 3', 'abrégé, deux systèmes')
    Preferences.set('measure_in_texts', 'full')
    txt.setValue('Voir {systeme(motA)}')
    T.eq(txt.contentSpan.textContent, 'Voir systèmes 2 et 3', 'en toutes lettres')
    b.setVariable(null)
    txt.setValue('Voir {système(motA)}')
    T.eq(txt.contentSpan.textContent, 'Voir système 2', '« système » accentué accepté, un seul')
  } finally { restore() ; [a, b, txt].filter(Boolean).forEach(m => AObjet.remove(m)) }
})

T.test('{page(v)} : page de l’export de la marque, identique au découpage de l’export ; recalculée quand la page change', async () => {
  // Petites pages : un système (ou deux) par page
  Preferences.set('export_page_format', 'custom') ; Preferences.set('export_page_width', 210) ; Preferences.set('export_page_height', 60)
  Preferences.set('export_page_orientation', 'landscape') ; Preferences.set('export_page_margin', 10)
  const last = Systeme.all[Systeme.all.length - 1]
  const a = await T.mark({type: 'cir', content: '', top: Systeme.all[0].top + 20, left: 400})
  const b = await T.mark({type: 'cir', content: '', top: last.top + 20, left: 400})
  let txt
  try {
    a.setVariable('debut') ; b.setVariable('fin')
    Pagination.invalidate()
    txt = await T.mark({type: 'txt', subtype: 'size2', content: '{page(debut)} / {page(fin)}', top: Systeme.all[0].top - 120, left: 300})
    Variables.refresh()
    await T.until(() => /p\. \d+ \/ p\. \d+/.test(txt.contentSpan.textContent), 'pages écrites', 15000)
    // Attendu : découpage de l'export lui-même
    const expected = async () => {
      const opts = exportOptionsFromPrefs()
      const stage = new Stage() ; await stage.build()
      opts.raiseMeasures !== false && stage.raiseMeasures()
      stage.respace(opts) ; stage.addLegend(opts.theme)
      const layout = stage.layout(opts)
      const pages = stage.pagesOfMarks(layout)
      // (une page calculée = une page du PDF)
      const pdf = await stage.pdfData(layout)
      const nPdf = (pdf.code_html.match(/class="pdf-page/g) || []).length
      stage.remove()
      T.eq(nPdf, layout.slices.length, `pages du PDF = pages calculées (${nPdf})`)
      return {n: layout.slices.length, text: `p. ${pages.get(a.id)} / p. ${pages.get(b.id)}`, a: pages.get(a.id), b: pages.get(b.id)}
    }
    const e1 = await expected()
    T.ok(e1.n > 2, `plusieurs pages (${e1.n})`)
    T.eq(txt.contentSpan.textContent, e1.text, 'pages de l’export')
    T.ok(e1.b > e1.a, 'fin après le début')
    // Page plus grande : moins de pages, texte réécrit
    Preferences.set('export_page_height', 600)
    const e2 = await expected()
    T.ok(e2.text != e1.text, `autres pages attendues (${e2.text})`)
    Pagination.invalidate() ; Variables.refresh()
    await T.until(() => txt.contentSpan.textContent == e2.text, `pages recalculées (${e2.text})`, 15000)
  } finally { restore() ; Pagination.invalidate() ; [a, b, txt].filter(Boolean).forEach(m => AObjet.remove(m)) }
})

T.test('{page(x)}, {systeme(x)} : marque inconnue, code laissé et erreur', async () => {
  const txt = await T.mark({type: 'txt', subtype: 'size2', content: '{systeme(nulle)}', top: 300, left: 300})
  try {
    T.eq(txt.contentSpan.textContent, '{systeme(nulle)}', 'code laissé')
    T.eq(Variables.systemRef('nulle'), null, 'introuvable')
    T.eq(Variables.pageRef('nulle'), null, 'page : introuvable')
  } finally { AObjet.remove(txt) }
})
