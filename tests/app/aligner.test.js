// « Marque > Aligner > En bas » (#323) : sur le bas réel de la marque la
// plus basse (tailles affichées, même si celles mémorisées sont
// périmées) ; « Annuler l’alignement » et ⌘Z remettent toutes les marques
const { AObjet } = await T.imp('AObjet')
const { Cancel } = await T.imp('CancelManager')

const bottomOf = m => m.top + m.obj.offsetHeight
const choose = label => T.invoke('test:appMenu', {path: ['Marques', 'Aligner', label], click: true})

const a = await T.mark({type: 'acc', content: 'C', top: 150, left: 300})
const b = await T.mark({type: 'acc', content: 'G7', top: 190, left: 600})
const c = await T.mark({type: 'har', content: 'V', top: 230, left: 900})
const all = [a, b, c]
const select = () => { AObjet.deselectAll() ; all.forEach(m => AObjet.addToSelection(m)) }

T.test('en bas (menu de l’application) : bas de la plus basse, hauteurs mémorisées périmées', async () => {
  const tops = all.map(m => m.top)
  const lowest = Math.max(...all.map(bottomOf))
  // Hauteur mémorisée périmée (p.e. calculée avant affichage)
  a._height = 900 ; b._height = 5
  select()
  await T.wait(200)
  await choose('En bas')
  all.forEach(m => T.eq(bottomOf(m), lowest, `${m.content} : bas aligné`))
  T.ok(all.every(m => m.top < 400), 'aucune marque partie plus bas')
  await choose('Annuler l’alignement')
  T.eq(all.map(m => m.top), tops, 'annulé : positions d’origine')
})

T.test('⌘Z : tout l’alignement annulé d’un coup', async () => {
  const tops = all.map(m => m.top), lefts = all.map(m => m.left)
  select()
  await T.wait(200)
  await choose('En bas')
  T.ok(all.some((m, i) => m.top != tops[i]), 'alignées')
  Cancel.zLast(new KeyboardEvent('keydown', {key: 'z', metaKey: true}))
  T.eq(all.map(m => m.top), tops, 'hauteurs d’origine')
  T.eq(all.map(m => m.left), lefts, 'positions horizontales inchangées')
  await choose('À droite')
  Cancel.zLast(new KeyboardEvent('keydown', {key: 'z', metaKey: true}))
  T.eq(all.map(m => m.left), lefts, 'à droite annulé d’un coup')
  AObjet.deselectAll()
  all.forEach(m => AObjet.remove(m))
})
