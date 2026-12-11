// Liste des marques (#428) : ordre du système, filtre, clics (simple,
// Alt, Maj), pictos (afficher, modifier, aspect, verrou, poubelle),
// suppression au clavier
const { AObjet } = await T.imp('AObjet')
const { Systeme } = await T.imp('Systeme')
const { MarksListPanel, extractOf } = await T.imp('MarksListPanel')
const { AmarkMenu } = await T.imp('MenuAMark')

const P = () => document.querySelector('#marks_list_panel')
const rowOf = m => [...P().querySelectorAll('tr.ml-row')].find(r => r.mark === m)
const click = async (el, modifiers = []) => {
  el.scrollIntoView({block: 'center'})
  const r = el.getBoundingClientRect()
  await T.invoke('test:realClick', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), modifiers})
  await T.wait(80)
}

let A, B, C, D
T.test('menu « Liste des marques… », ordre du système (#428)', async () => {
  const sys = Systeme.all[2]
  window.scrollTo({top: sys.top - 100, behavior: 'instant'})
  A = await T.mark({type: 'acc', content: 'Zaa', top: sys.top - 40, left: 500})
  B = await T.mark({type: 'har', content: 'Zbb', top: sys.top + sys.height + 20, left: 500})
  C = await T.mark({type: 'acc', content: 'Zcc', top: sys.top - 40, left: 300})
  D = await T.mark({type: 'mot', content: 'Le thème A est exposé ici dans sa forme la plus simple', top: sys.top - 80, left: 700})
  AObjet.deselectAll()
  T.ok(document.querySelector('#amark_menu option[value="marksList"]'), 'menu')
  AmarkMenu.onActivate_marksList()
  T.ok(P(), 'panneau ouvert')
  const marks = [...P().querySelectorAll('tr.ml-row')].map(r => r.mark)
  const iA = marks.indexOf(A), iB = marks.indexOf(B), iC = marks.indexOf(C), iD = marks.indexOf(D)
  T.ok(iC >= 0 && iC < iA && iA < iB && iB < iD, `ordre : gauche à droite, dessus puis dessous (${iC}, ${iA}, ${iB}, ${iD})`)
  T.ok(B === marks[iA + 1], 'marque sous le système juste après celle du dessus, au même endroit')
  const sysRow = [...P().querySelectorAll('tr.ml-sys')].find(r => r.textContent == 'Système 3')
  T.ok(sysRow, 'bande « Système 3 »')
  T.eq([...P().querySelectorAll('th')].map(th => th.textContent), ['Marque', 'Type', 'Mes.', ''], 'colonnes')
  T.eq(rowOf(D).querySelector('td.ml-mark').textContent, extractOf(D.content), 'extrait')
  T.ok(extractOf(D.content).length <= 24 && extractOf(D.content).endsWith('…'), `extrait court (${extractOf(D.content)})`)
})

T.test('filtre par type (#428)', async () => {
  const sel = P().querySelector('select.ml-filter-type')
  T.eq(sel.options[0].textContent, 'Tous', 'premier choix « Tous »')
  sel.value = 'har' ; sel.dispatchEvent(new Event('change'))
  const marks = [...P().querySelectorAll('tr.ml-row')].map(r => r.mark)
  T.ok(marks.length > 0 && marks.every(m => m.type == 'har') && marks.includes(B), 'harmonies seules')
  sel.value = '' ; sel.dispatchEvent(new Event('change'))
  T.ok(rowOf(A) && rowOf(D), 'toutes de nouveau')
})

T.test('clic, Alt + clic, Maj + clic (#428)', async () => {
  await click(rowOf(C).querySelector('td.ml-type'))
  T.eq(AObjet.selection.map(m => m.id), [C.id], 'clic : marque seule sélectionnée')
  const r = C.obj.getBoundingClientRect()
  T.ok(r.top >= 0 && r.bottom <= window.innerHeight, 'marque dans la fenêtre')
  T.ok(rowOf(C).classList.contains('selected'), 'ligne en surbrillance')
  await click(rowOf(B).querySelector('td.ml-type'), ['alt'])
  T.eq(AObjet.selection.map(m => m.id).sort(), [B.id, C.id].sort(), 'Alt + clic : ajoutée')
  await click(rowOf(B).querySelector('td.ml-type'), ['alt'])
  T.eq(AObjet.selection.map(m => m.id), [C.id], 'Alt + clic : retirée')
  await click(rowOf(B).querySelector('td.ml-type'), ['shift'])
  T.eq(AObjet.selection.map(m => m.id).sort(), [A.id, B.id, C.id].sort(), 'Maj + clic : de la dernière à celle-ci')
})

T.test('pictos : afficher, verrou, poubelle (#428)', async () => {
  AObjet.deselectAll()
  await click(rowOf(A).querySelector('span.ml-show'))
  T.eq(AObjet.selection.map(m => m.id), [A.id], 'œil : sélectionnée')
  await click(rowOf(A).querySelector('span.ml-lock'))
  T.ok(A.isLocked, 'cadenas : verrouillée')
  const closed = rowOf(A).querySelector('span.ml-unlock')
  T.ok(closed && closed.classList.contains('locked'), 'cadenas fermé')
  T.eq(getComputedStyle(closed).color, 'rgb(34, 34, 34)', 'cadenas fermé foncé')
  T.eq(getComputedStyle(rowOf(B).querySelector('span.ml-lock')).color, 'rgb(200, 200, 200)', 'cadenas ouvert grisé')
  await click(closed)
  T.no(A.isLocked, 'déverrouillée')
  const trash = rowOf(C).querySelector('span.ml-delete')
  T.eq(getComputedStyle(trash).color, 'rgb(226, 169, 169)', 'poubelle rouge pâle')
  await click(trash)
  T.no(AObjet.items.includes(C), 'poubelle : supprimée')
  T.no(rowOf(C), 'ligne retirée')
})

T.test('modifier, aspect (#428)', async () => {
  await click(rowOf(A).querySelector('span.ml-edit'))
  await T.until(() => A.editor && !A.editor.obj.classList.contains('hidden'), 'crayon : édition')
  A.editor.obj.querySelector('.btn-close, button.cancel') ? A.editor.obj.querySelector('.btn-close, button.cancel').click() : A.editor.hide && A.editor.hide()
  await T.wait(100)
  const asp = rowOf(D).querySelector('span.ml-aspect')
  T.no(asp.classList.contains('disabled'), 'aspect disponible pour un motif')
})

T.test('Backspace : suppression de la sélection (#428)', async () => {
  document.querySelectorAll('.panneau-ui').forEach(p => p !== P() && p.getClientRects().length && p.querySelector('span.panneau-close') && p.querySelector('span.panneau-close').click())
  await T.wait(100)
  await click(rowOf(B).querySelector('td.ml-type'))
  T.eq(AObjet.selection.map(m => m.id), [B.id], 'sélectionnée')
  await T.invoke('test:realKey', {key: 'Backspace'})
  await T.until(() => !AObjet.items.includes(B), 'supprimée au clavier')
  await T.until(() => !rowOf(B), 'liste mise à jour')
  MarksListPanel.close()
  T.no(P(), 'panneau fermé')
})
