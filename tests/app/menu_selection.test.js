// Menu « Sélection » (#314) : « Sélectionner même type > Partout /
// Même ligne / Fenêtre » (une seule marque sélectionnée, #537), « Aller à la première sélection »,
// « Sélection suivante », « Sélection précédente », « Tout désélectionner »
const { AObjet } = await T.imp('AObjet')
const { SelectionTool } = await T.imp('MenuSelection')

const menuPath = label => ['Sélection', label]
const item = label => T.invoke('test:appMenu', {path: menuPath(label)})
const choose = label => T.invoke('test:appMenu', {path: menuPath(label), click: true})

const marks = []
for ( const [type, content, top, left] of [['acc', 'C', 600, 300], ['acc', 'G7', 2400, 500], ['har', 'I', 1500, 400], ['acc', 'F', 1500, 900], ['har', 'V', 3200, 300]] ) {
  marks.push(await T.mark({type, content, top, left}))
}
const [c, g7, i, f, v] = marks

T.test('menu principal « Sélection » : libellés exacts', async () => {
  T.eq((await T.invoke('test:appMenuLabels', {path: ['Sélection', 'Sélectionner même type']})).filter(Boolean), ['Partout', 'Même ligne', 'Fenêtre'], 'sous-menu « Sélectionner même type »')
  for ( const label of ['Sélectionner les marques…', 'Sélectionner même type', 'Aller à la première sélection', 'Sélection suivante', 'Sélection précédente', 'Tout désélectionner'] ) {
    const it = await item(label)
    T.eq(it && it.label, label, label)
  }
  T.eq(await T.invoke('test:appMenu', {path: ['Marques', 'Sélection']}).catch(() => 'absent'), 'absent', 'pas dans le menu « Marques »')
})

T.test('« Sélectionner même type > … » : seulement avec une seule marque sélectionnée ; partout, même ligne, fenêtre (#537)', async () => {
  const state = () => [...document.querySelectorAll('#selection_tool option')].filter(o => o.value).map(o => [o.value, !o.disabled])
  const same = () => [...document.querySelectorAll('#same_type_menu option')].filter(o => o.value).map(o => !o.disabled)
  const sub = label => T.invoke('test:appMenu', {path: ['Sélection', 'Sélectionner même type', label], click: true})
  AObjet.deselectAll()
  T.eq(Object.fromEntries(state()), {selectAll: true, gotoFirst: false, gotoNext: false, gotoPrevious: false, deselectAll: false}, 'sans sélection')
  T.eq(same(), [false, false, false], 'même type : inactif sans sélection')
  AObjet.addToSelection(c) ; AObjet.addToSelection(i)
  T.eq(same(), [false, false, false], 'deux marques : inactif')
  AObjet.deselectAll() ; AObjet.addToSelection(c)
  T.eq(same(), [true, true, true], 'une marque : actif')
  T.eq(Object.fromEntries(state()), {selectAll: true, gotoFirst: true, gotoNext: true, gotoPrevious: true, deselectAll: true}, 'une marque')
  await T.wait(200)
  await sub('Partout')
  const accs = AObjet.items.filter(m => m.obj && m.type == 'acc' && !m.isLocked)
  T.eq(AObjet.selection.length, accs.length, 'partout : tous les accords')
  T.ok(AObjet.selection.every(m => m.type == 'acc'), 'seulement des accords')
  T.ok([c, g7, f].every(m => m.isSelected) && !i.isSelected && !v.isSelected, 'sur la table')
  // Même ligne : hauteur à moins de deux fois la magnétisation
  const { Preferences } = await T.imp('Preferences')
  const snap = Preferences.get('snap_for_adjust_pos')
  Preferences.set('snap_for_adjust_pos', 30)
  const near = await T.mark({type: 'acc', content: 'D', top: f.top + 45, left: 1300})
  const far  = await T.mark({type: 'acc', content: 'E', top: f.top + 200, left: 1500})
  const harNear = await T.mark({type: 'har', content: 'IV', top: f.top + 10, left: 1100})
  try {
    AObjet.deselectAll() ; AObjet.addToSelection(f)
    await T.wait(200)
    await sub('Même ligne')
    T.eq(AObjet.selection.map(m => m.id).sort(), [f.id, near.id].sort(), 'même ligne : accords à moins de 60 px de hauteur')
    // Fenêtre : marques visibles
    window.scrollTo({top: Math.max(0, f.top - 200), behavior: 'instant'})
    AObjet.deselectAll() ; AObjet.addToSelection(f)
    await T.wait(200)
    await sub('Fenêtre')
    const visible = m => { const r = m.obj.getBoundingClientRect() ; return r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight }
    const expected = AObjet.items.filter(m => m.obj && m.type == 'acc' && !m.isLocked && visible(m))
    T.eq(AObjet.selection.map(m => m.id).sort(), expected.map(m => m.id).sort(), 'fenêtre : accords visibles')
    T.ok(f.isSelected && near.isSelected && expected.length < AObjet.items.filter(m => m.obj && m.type == 'acc' && !m.isLocked).length, `fenêtre : ceux hors fenêtre exclus (${expected.length})`)
  } finally {
    Preferences.set('snap_for_adjust_pos', snap)
    ;[near, far, harNear].forEach(m => AObjet.remove(m))
  }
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
