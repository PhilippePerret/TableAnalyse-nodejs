// Export : chaque saut de page à sa place, même dans la hauteur d'un bloc
// (textes au-dessus d'un système) (#448) ; nomenclature à la place de la
// marque « {nomenclature} » (#449)
const { AObjet } = await T.imp('AObjet')
const { Systeme } = await T.imp('Systeme')
const { Stage } = await T.imp('Exporter')

const OPTS = {mode: 'book', width: 210, height: 297, margin: 10, gap: 14173, blanks: true}
const stageOf = async () => { const st = new Stage() ; await st.build() ; st.respace(OPTS) ; st.addLegend('sobre') ; return st }
const itemOf = (st, m) => st.items.find(i => i.el.id == `amark-${m.id}`)
const pageOf = (slices, y) => slices.findIndex(([a, b]) => y >= a && y < b)

T.test('sauts de page entre les textes au-dessus du premier système : une page chacun (#448, #449)', async () => {
  const sys = Systeme.all[0]
  const y0 = sys.top
  T.ok(y0 >= 300, `place au-dessus du premier système (${y0})`)
  const made = []
  const mk = async p => { const m = await T.mark(p) ; made.push(m) ; return m }
  try {
    const titre = await mk({type: 'txt', subtype: 'size2', content: 'Titre en tête', top: y0 - 280, left: 300})
    await mk({type: 'lay', subtype: 'pag', top: y0 - 215, left: 0})
    const nomen = await mk({type: 'txt', subtype: 'size2', content: '{Nomenclature}', top: y0 - 195, left: 300})
    await mk({type: 'lay', subtype: 'pag', top: y0 - 110, left: 0})
    await mk({type: 'not', subtype: 'db', content: 'DB', top: y0 + 20, left: 600})
    AObjet.deselectAll()
    const st = await stageOf()
    try {
      const L = st.layout(OPTS)
      const tPage = pageOf(L.slices, itemOf(st, titre).top)
      const legend = st.items.find(i => i.el === st.legendEl)
      const lPage = pageOf(L.slices, legend.top)
      const sPage = pageOf(L.slices, st.items.find(i => i.el.id == sys.obj.id).top)
      T.ok(tPage >= 0 && lPage == tPage + 1 && sPage == lPage + 1, `titre, nomenclature, analyse : pages successives (${tPage}, ${lPage}, ${sPage})`)
      T.eq(getComputedStyle(st.content.querySelector(`#amark-${nomen.id}`)).display, 'none', '« {nomenclature} » non exportée')
      T.ok(st.legendInline, 'nomenclature à la place de la marque')
      T.ok(Math.abs(legend.top - itemOf(st, titre).bottom) > 0 && legend.top > itemOf(st, titre).bottom, 'sous le titre')
    } finally { st.remove() }
  } finally { made.forEach(m => AObjet.remove(m)) }
})

T.test('sans marque « {nomenclature} » : nomenclature sur sa page, avant l’analyse (#449)', async () => {
  const sys = Systeme.all[0]
  const n = await T.mark({type: 'not', subtype: 'db', content: 'DB', top: sys.top + 20, left: 600})
  try {
    const st = await stageOf()
    try {
      const L = st.layout(OPTS)
      const legend = st.items.find(i => i.el === st.legendEl)
      T.no(st.legendInline, 'pas à la place d’une marque')
      T.eq(pageOf(L.slices, legend.top), 0, 'première page')
    } finally { st.remove() }
  } finally { AObjet.remove(n) }
})

T.test('saut de page sans rien au-dessus : aucune page vide (#448)', async () => {
  const sys = Systeme.all[0]
  const p = await T.mark({type: 'lay', subtype: 'pag', top: 5, left: 0})
  try {
    const st = await stageOf()
    try {
      const L = st.layout(OPTS)
      const first = L.slices[0]
      T.ok(st.analyseItems.some(i => i.top < first[1] && i.bottom > first[0] && !i.el.classList.contains('lay')), 'première page : pas vide')
    } finally { st.remove() }
  } finally { AObjet.remove(p) }
})
