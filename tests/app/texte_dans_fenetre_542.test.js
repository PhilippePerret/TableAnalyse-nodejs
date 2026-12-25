// Marque de type texte créée près du bord droit (#542) : largeur réduite
// pour rester dans la fenêtre (texte sur plus de lignes) ; à la création
// seulement ; liste des marques ouverte : son bord gauche fait limite
const { AMark } = await T.imp('AMark')
const { AObjet } = await T.imp('AObjet')
const { MarksListPanel } = await T.imp('MarksListPanel')
const { AmarkMenu } = await T.imp('MenuAMark')

const LONG = 'Un texte assez long pour dépasser largement le bord droit de la fenêtre quand il est posé près de ce bord'
const create = (left, subtype = 'size2') => {
  const ev = {pageX: left, pageY: window.scrollY + 300, clientX: left - window.scrollX, clientY: 300}
  return AMark.createNew(ev, {type: 'txt', subtype, content: LONG, top: window.scrollY + 300, left})
}
const W = () => document.documentElement.clientWidth

T.test('texte créé près du bord droit : dans la fenêtre, plus haut ; ensuite libre (#542)', async () => {
  const ref = create(100)
  const h1 = ref.obj.getBoundingClientRect().height
  const m = create(window.scrollX + W() - 300)
  try {
    const r = m.obj.getBoundingClientRect()
    T.ok(r.right <= W(), `dans la fenêtre (${Math.round(r.right)} ≤ ${W()})`)
    T.ok(r.height > h1, `plus haute (${Math.round(r.height)} > ${Math.round(h1)})`)
    T.ok(m.data.width > 0, 'largeur enregistrée')
    // Ensuite : déplacée hors de la fenêtre, rien ne change
    const w = m.data.width
    m.left = window.scrollX + W() - 50
    T.eq(m.data.width, w, 'déplacée ensuite : largeur inchangée')
    // Texte qui tient : rien de changé
    T.no(ref.data.width, 'texte qui tient : aucune largeur imposée')
  } finally { [ref, m].forEach(x => AObjet.remove(x)) }
})

T.test('liste des marques ouverte : le texte s’arrête à son bord (#542)', async () => {
  AmarkMenu.onActivate_marksList()
  await MarksListPanel.built
  const listLeft = document.querySelector('#marks_list_panel').getBoundingClientRect().left
  const m = create(window.scrollX + listLeft - 250)
  try {
    T.ok(m.obj.getBoundingClientRect().right <= listLeft, 'avant la liste')
  } finally { AObjet.remove(m) ; MarksListPanel.close && MarksListPanel.close() }
})
