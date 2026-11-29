// Sous-menu « Marque > Sélection » (#314) : « Sélectionner même type »
// (une seule marque sélectionnée), « Aller à la première sélection »,
// « Sélection suivante », « Sélection précédente », « Tout désélectionner »
const { AObjet } = await T.imp('AObjet')
const { SelectionTool } = await T.imp('MenuSelection')

const menuPath = label => ['Marque', 'Sélection', label]
const item = label => T.invoke('test:appMenu', {path: menuPath(label)})
const choose = label => T.invoke('test:appMenu', {path: menuPath(label), click: true})

const marks = []
for ( const [type, content, top, left] of [['acc', 'C', 600, 300], ['acc', 'G7', 2400, 500], ['har', 'I', 1500, 400], ['acc', 'F', 1500, 900], ['har', 'V', 3200, 300]] ) {
  marks.push(await T.mark({type, content, top, left}))
}
const [c, g7, i, f, v] = marks

T.test('sous-menu « Marque > Sélection » : libellés exacts', async () => {
  for ( const label of ['Sélectionner des marques…', 'Sélectionner même type', 'Aller à la première sélection', 'Sélection suivante', 'Sélection précédente', 'Tout désélectionner'] ) {
    const it = await item(label)
    T.eq(it && it.label, label, label)
  }
  T.eq(await T.invoke('test:appMenu', {path: ['Sélection']}).catch(() => 'absent'), 'absent', 'plus de menu « Sélection » principal')
})

T.test('« Sélectionner même type » : seulement avec une seule marque sélectionnée', async () => {
  const state = () => [...document.querySelectorAll('#selection_tool option')].filter(o => o.value).map(o => [o.value, !o.disabled])
  AObjet.deselectAll()
  T.eq(Object.fromEntries(state()), {selectAll: true, selectSameType: false, gotoFirst: false, gotoNext: false, gotoPrevious: false, deselectAll: false}, 'sans sélection')
  AObjet.addToSelection(c) ; AObjet.addToSelection(i)
  T.eq(Object.fromEntries(state()).selectSameType, false, 'deux marques : inactif')
  AObjet.deselectAll() ; AObjet.addToSelection(c)
  T.eq(Object.fromEntries(state()), {selectAll: true, selectSameType: true, gotoFirst: true, gotoNext: true, gotoPrevious: true, deselectAll: true}, 'une marque')
  await T.wait(200)
  await choose('Sélectionner même type')
  const sel = AObjet.selection.slice()
  const accs = AObjet.items.filter(m => m.obj && m.type == 'acc' && !m.isLocked)
  T.eq(sel.length, accs.length, 'tous les accords')
  T.ok(sel.every(m => m.type == 'acc'), 'seulement des accords')
  T.ok([c, g7, f].every(m => m.isSelected) && !i.isSelected && !v.isSelected, 'sur la table')
})

T.test('aller à la première sélection, suivante, précédente : défilement dans l’ordre de la table', async () => {
  AObjet.deselectAll()
  ;[v, g7, c].forEach(m => AObjet.addToSelection(m))
  await T.wait(200)
  const at = m => Math.abs(window.scrollY - Math.max(0, m.top - 100)) <= 2
  await choose('Aller à la première sélection')
  T.ok(at(c), 'première : C (la plus haute)')
  await choose('Sélection suivante')
  T.ok(at(g7), 'suivante : G7')
  await choose('Sélection suivante')
  T.ok(at(v), 'suivante : V')
  await choose('Sélection suivante')
  T.ok(at(v), 'reste sur la dernière')
  await choose('Sélection précédente')
  T.ok(at(g7), 'précédente : G7')
  await choose('Sélection précédente')
  await choose('Sélection précédente')
  T.ok(at(c), 'reste sur la première')
  T.eq(AObjet.selection.length, 3, 'sélection inchangée')
})

T.test('« Tout désélectionner »', async () => {
  AObjet.deselectAll()
  ;[c, i, f].forEach(m => AObjet.addToSelection(m))
  await T.wait(200)
  await choose('Tout désélectionner')
  T.eq(AObjet.selection.length, 0, 'aucune sélection')
  T.ok([c, i, f].every(m => !m.isSelected), 'sur la table')
  window.scrollTo({top: 0, behavior: 'instant'})
  marks.forEach(m => AObjet.remove(m))
})
