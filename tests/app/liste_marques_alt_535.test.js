// Liste des marques (#535) : Alt/Option + clic, touche réellement tenue
// (appui, clic, relâchement) : marque ajoutée à la sélection ou retirée,
// les autres sélections gardées, sur toutes les colonnes de la ligne
const { AObjet } = await T.imp('AObjet')
const { Systeme } = await T.imp('Systeme')
const { MarksListPanel } = await T.imp('MarksListPanel')
const { AmarkMenu } = await T.imp('MenuAMark')
const P = () => document.querySelector('#marks_list_panel')
const rowOf = m => [...P().querySelectorAll('tr.ml-row')].find(r => r.mark === m)
const center = el => { el.scrollIntoView({block: 'center'}) ; const r = el.getBoundingClientRect() ; return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)} }
const click = async (el, modifiers = []) => { await T.invoke('test:realClick', {...center(el), modifiers}) ; await T.wait(80) }
const altClick = async (el) => {
  const pos = center(el)
  await T.invoke('test:realKeyDown', {key: 'Alt', modifiers: ['alt']})
  await T.wait(200)
  await T.invoke('test:realClick', {...pos, modifiers: ['alt']})
  await T.wait(200)
  await T.invoke('test:realKeyUp', {key: 'Alt'})
  await T.wait(200)
}

T.test('Alt tenue + clic : ajoutée, puis retirée, les autres gardées (#535)', async () => {
  const sys = Systeme.all[1]
  window.scrollTo({top: sys.top - 100, behavior: 'instant'})
  const A = await T.mark({type: 'acc', content: 'Yaa', top: sys.top - 40, left: 300})
  const B = await T.mark({type: 'acc', content: 'Ybb', top: sys.top - 40, left: 500})
  const C = await T.mark({type: 'har', content: 'Ycc', top: sys.top + sys.height + 20, left: 400})
  AObjet.deselectAll()
  AmarkMenu.onActivate_marksList()
  await MarksListPanel.built
  await click(rowOf(A).querySelector('td.ml-mark'))
  T.eq(AObjet.selection.map(m => m.id), [A.id], 'clic : A seule')
  for ( const [m, cell] of [[B, 'td.ml-mark'], [C, 'td.num']] ) {
    await altClick(rowOf(m).querySelector(cell))
  }
  T.eq(AObjet.selection.map(m => m.id).sort(), [A.id, B.id, C.id].sort(), 'Alt + clic : B et C ajoutées, A gardée')
  T.ok([A, B, C].every(m => rowOf(m).classList.contains('selected')), 'lignes en surbrillance')
  await altClick(rowOf(B).querySelector('td.ml-type'))
  T.eq(AObjet.selection.map(m => m.id).sort(), [A.id, C.id].sort(), 'Alt + clic : B retirée, A et C gardées')
  T.no(rowOf(B).classList.contains('selected'), 'ligne de B sans surbrillance')
})

T.test('marque groupée : clic → tout le groupe ; Alt + clic → la marque seule, ajoutée puis retirée (#541)', async () => {
  const { Groups } = await T.imp('Groups')
  const sys = Systeme.all[2]
  window.scrollTo({top: sys.top - 100, behavior: 'instant'})
  const a = await T.mark({type: 'acc', content: 'Wa', top: sys.top - 40, left: 300})
  const b = await T.mark({type: 'acc', content: 'Wb', top: sys.top - 40, left: 500})
  const c = await T.mark({type: 'acc', content: 'Wc', top: sys.top - 40, left: 700})
  const lone = await T.mark({type: 'har', content: 'Wd', top: sys.top + sys.height + 20, left: 900})
  try {
    Groups.group([a, b, c])
    AObjet.deselectAll()
    MarksListPanel.panel || AmarkMenu.onActivate_marksList()
    await MarksListPanel.built
    await T.until(() => rowOf(b), 'ligne de b')
    await click(rowOf(b).querySelector('td.ml-mark'))
    T.eq(AObjet.selection.map(m => m.id).sort(), [a.id, b.id, c.id].sort(), 'clic : tout le groupe')
    AObjet.deselectAll()
    await click(rowOf(lone).querySelector('td.ml-mark'))
    await altClick(rowOf(b).querySelector('td.ml-mark'))
    T.eq(AObjet.selection.map(m => m.id).sort(), [lone.id, b.id].sort(), 'Alt + clic : b seule ajoutée')
    T.ok(!a.isSelected && !c.isSelected, 'reste du groupe non sélectionné')
    AObjet.selectionTbl && AObjet.addToSelection(a, {single: true})
    await altClick(rowOf(b).querySelector('td.ml-mark'))
    // (a aussi sélectionnée : b seule du groupe reste, #545)
    T.eq(AObjet.selection.map(m => m.id).sort(), [lone.id, b.id].sort(), 'Alt + clic : b seule du groupe gardée (#545)')
    await altClick(rowOf(b).querySelector('td.ml-mark'))
    T.eq(AObjet.selection.map(m => m.id), [lone.id], 'Alt + clic : b seule du groupe retirée')
  } finally { AObjet.deselectAll() ; [a, b, c, lone].forEach(m => AObjet.remove(m)) }
})

T.test('groupe sélectionné : Alt + clic sur une de ses marques → elle seule du groupe reste sélectionnée, les autres marques gardées (#545)', async () => {
  const { Groups } = await T.imp('Groups')
  const sys = Systeme.all[3]
  window.scrollTo({top: sys.top - 100, behavior: 'instant'})
  const a = await T.mark({type: 'acc', content: 'Va', top: sys.top - 40, left: 300})
  const b = await T.mark({type: 'acc', content: 'Vb', top: sys.top - 40, left: 500})
  const c = await T.mark({type: 'acc', content: 'Vc', top: sys.top - 40, left: 700})
  const lone = await T.mark({type: 'har', content: 'Vd', top: sys.top + sys.height + 20, left: 900})
  try {
    Groups.group([a, b, c])
    AObjet.deselectAll()
    MarksListPanel.panel || AmarkMenu.onActivate_marksList()
    await MarksListPanel.built
    await T.until(() => rowOf(b), 'ligne de b')
    await click(rowOf(lone).querySelector('td.ml-mark'))
    AObjet.addToSelection(b)
    T.eq(AObjet.selection.map(m => m.id).sort(), [lone.id, a.id, b.id, c.id].sort(), 'départ : groupe entier et marque hors groupe')
    await altClick(rowOf(b).querySelector('td.ml-mark'))
    T.eq(AObjet.selection.map(m => m.id).sort(), [lone.id, b.id].sort(), 'Alt + clic : b seule du groupe, marque hors groupe gardée')
    T.ok(rowOf(b).classList.contains('selected') && !rowOf(a).classList.contains('selected') && !rowOf(c).classList.contains('selected'), 'surbrillance : b seule du groupe')
    // Clic simple : tout le groupe
    await click(rowOf(c).querySelector('td.ml-mark'))
    T.eq(AObjet.selection.map(m => m.id).sort(), [a.id, b.id, c.id].sort(), 'clic : tout le groupe')
    await altClick(rowOf(c).querySelector('td.ml-mark'))
    T.eq(AObjet.selection.map(m => m.id), [c.id], 'Alt + clic : c seule')
    await altClick(rowOf(c).querySelector('td.ml-mark'))
    T.eq(AObjet.selection.length, 0, 'Alt + clic sur la seule du groupe : retirée')
  } finally { AObjet.deselectAll() ; [a, b, c, lone].forEach(m => AObjet.remove(m)) }
})
