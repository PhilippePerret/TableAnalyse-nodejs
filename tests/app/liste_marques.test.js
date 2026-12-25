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
  await MarksListPanel.built
  const marks = [...P().querySelectorAll('tr.ml-row')].map(r => r.mark)
  const iA = marks.indexOf(A), iB = marks.indexOf(B), iC = marks.indexOf(C), iD = marks.indexOf(D)
  // (ordre d'après le centre des marques, #536)
  const cx = m => { const r = m.obj.getBoundingClientRect() ; return r.left + r.width / 2 }
  const expected = [A, B, C, D].sort((a, b) => cx(a) - cx(b))
  T.eq([iA, iB, iC, iD].every(i => i >= 0) && expected.map(m => marks.indexOf(m)).every((i, k, l) => !k || i > l[k - 1]), true, `ordre : centre de gauche à droite (${iC}, ${iA}, ${iB}, ${iD})`)
  T.eq(Math.abs(iA - iB), 1, 'marque sous le système à côté de celle du dessus, au même endroit')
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
  await click(rowOf(D).querySelector('td.ml-type'), ['shift'])
  const listed = [...P().querySelectorAll('tr.ml-row')].map(r => r.mark)
  const range = listed.slice(listed.indexOf(C), listed.indexOf(D) + 1)
  T.ok(range.length >= 3, 'plage de plusieurs marques')
  T.eq(AObjet.selection.map(m => m.id).sort(), range.map(m => m.id).sort(), 'Maj + clic : de la dernière à celle-ci')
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

// --- #437, #438, #439 ---

T.test('ouverture rapide : numéros de mesure relevés une fois par système (#437)', async () => {
  const { Forme } = await T.imp('Forme')
  MarksListPanel.close()
  const raw = Forme.measureMarksOfRaw
  let n = 0
  Forme.measureMarksOfRaw = function(sys){ n++ ; return raw.call(this, sys) }
  try {
    MarksListPanel.open() ; await MarksListPanel.built
    const systems = new Set(MarksListPanel.marks.map(m => m.system)).size
    T.ok(n <= systems, `relevés : ${n} pour ${systems} systèmes`)
  } finally { Forme.measureMarksOfRaw = raw ; MarksListPanel.close() }
})

T.test('tiroir : menu des types dans la bande, ni titre, ni pied de page, table pleine largeur, entête fixe (#439)', async () => {
  const { topInset } = await T.imp('handies')
  MarksListPanel.open() ; await MarksListPanel.built
  try {
    const head = P().querySelector('div.panneau-head')
    T.eq(head.querySelector('label').textContent, 'Types de marques affichés', 'libellé du menu')
    T.ok(head.querySelector('select.ml-filter-type'), 'menu dans la bande')
    T.no(head.textContent.includes('Liste des marques'), 'pas de titre')
    T.no(P().querySelector('div.buttons, div.panneau-foot, button.btn-close'), 'ni pied de page ni « Fermer »')
    T.no(head.querySelector('span.panneau-close'), 'pas de bouton rouge (#475)')
    const r = P().getBoundingClientRect()
    T.ok(Math.abs(r.top - topInset()) <= 1, 'collé sous la bande du titre')
    const t = P().querySelector('table').getBoundingClientRect()
    T.ok(Math.abs(t.left - r.left) <= 2 && Math.abs(t.right - r.right) <= 2 + 16, `table sur toute la largeur (${Math.round(t.left - r.left)}, ${Math.round(r.right - t.right)})`)
    const body = P().querySelector('div.ml-body')
    body.scrollTop = 200
    await T.wait(50)
    const th = P().querySelector('th').getBoundingClientRect()
    T.ok(Math.abs(th.top - head.getBoundingClientRect().bottom) <= 2, 'entête collée sous la bande, même défilée')
    // Escape (au relâchement) : toujours ouvert (#475)
    await T.invoke('test:realKey', {key: 'Escape'})
    await T.wait(150)
    T.ok(P(), 'Escape : toujours ouvert')
  } finally { MarksListPanel.close() }
})

T.test('largeur fixe, même sans marque du type choisi (#438)', async () => {
  MarksListPanel.open() ; await MarksListPanel.built
  try {
    const w = P().getBoundingClientRect().width
    MarksListPanel.select.value = 'ped' ; MarksListPanel.select.dispatchEvent(new Event('change'))
    T.eq(P().querySelectorAll('tr.ml-row').length, 0, 'aucune pédale')
    T.eq(P().getBoundingClientRect().width, w, 'même largeur')
    T.eq(P().getBoundingClientRect().height, window.innerHeight - P().getBoundingClientRect().top, 'même hauteur')
  } finally { MarksListPanel.chooseType('') ; MarksListPanel.close() }
})

T.test('extraits : « Mesure(s) … » ; notes : nom abrégé ; clic sur « Système n » : le système en haut (#438)', async () => {
  const { labelOf } = await T.imp('MarksListPanel')
  T.eq(labelOf({type: 'ext', content: '12'}), 'Mesure 12', 'une mesure')
  T.eq(labelOf({type: 'ext', content: '4-6'}), 'Mesures 4 à 6', 'plage')
  T.eq(labelOf({type: 'ext', content: '1,3,5'}), 'Mesures 1, 3, 5', 'liste')
  T.eq(labelOf({type: 'not', subtype: 'dc', content: 'DC'}), 'dbl. brod. chrom.', 'double broderie chromatique')
  T.eq(labelOf({type: 'not', subtype: 'np', content: 'NP'}), 'note de passage', 'note de passage')
  const sys = Systeme.all[2]
  const m = await T.mark({type: 'acc', content: 'Zsys', top: sys.top - 40, left: 500})
  MarksListPanel.open() ; await MarksListPanel.built
  try {
    window.scrollTo({top: 0, behavior: 'instant'})
    const row = [...P().querySelectorAll('tr.ml-sys')].find(r => r.textContent == 'Système 3')
    row.click()
    await T.wait(50)
    const top = sys.obj.getBoundingClientRect().top
    const { topInset } = await T.imp('handies')
    T.ok(top >= topInset() && top <= topInset() + 60, `système 3 en haut de la fenêtre (${Math.round(top)})`)
  } finally { MarksListPanel.close() ; AObjet.remove(m) }
})

T.test('marque verrouillée : sélectionnée par la liste, déplaçable, puis de nouveau fixe (#438)', async () => {
  const sys = Systeme.all[1]
  window.scrollTo({top: sys.top - 100, behavior: 'instant'})
  const m = await T.mark({type: 'mot', content: 'Verrou', top: sys.top + 20, left: 400})
  m.lock()
  AObjet.deselectAll()
  MarksListPanel.open() ; await MarksListPanel.built
  try {
    await click(rowOf(m).querySelector('td.ml-mark'))
    T.ok(m.isSelected, 'sélectionnée')
    T.ok(m.isLocked, 'toujours verrouillée')
    const left0 = m.left
    const { AMark } = await T.imp('AMark')
    AMark.moveSelection('right', 10, 4)
    T.ok(m.left > left0, `déplacée au clavier (${left0} → ${m.left})`)
    const r = m.obj.getBoundingClientRect()
    await T.invoke('test:realDrag', {x: Math.round(r.left + 2), y: Math.round(r.top + r.height / 2), dx: 40, dy: 0})
    await T.wait(100)
    T.ok(m.obj.getBoundingClientRect().left > r.left + 20, 'déplacée à la souris')
    AObjet.deselectAll()
    const r2 = m.obj.getBoundingClientRect()
    await T.invoke('test:realDrag', {x: Math.round(r2.left + 2), y: Math.round(r2.top + r2.height / 2), dx: 40, dy: 0})
    await T.wait(100)
    T.ok(Math.abs(m.obj.getBoundingClientRect().left - r2.left) < 2, 'désélectionnée : plus déplaçable')
  } finally { MarksListPanel.close() ; m.unlock() ; AObjet.remove(m) }
})

T.test('tiroir affiché d’abord, rempli ensuite ; ⌘ + Maj + m sans attendre le relâchement de ⌘ et Maj (#446)', async () => {
  MarksListPanel.close()
  MarksListPanel.open()
  try {
    T.ok(P() && P().getBoundingClientRect().width > 0, 'tiroir affiché')
    T.eq(P().querySelectorAll('tr.ml-row').length, 0, 'pas encore rempli')
    await MarksListPanel.built
    T.ok(P().querySelectorAll('tr.ml-row').length > 0, 'rempli')
  } finally { MarksListPanel.close() }
  // ⌘ et Maj tenus, « m » relâché sans évènement (macOS) : ouvert quand même
  const kev = (type, o) => document.body.dispatchEvent(new KeyboardEvent(type, Object.assign({bubbles: true, cancelable: true, key: 'm', code: 'KeyM', metaKey: true, shiftKey: true}, o)))
  kev('keydown')
  await T.until(() => P(), 'ouvert sans relâchement', 1000)
  const { cancelPendingShortcut } = await T.imp('KeyRelease')
  cancelPendingShortcut()
  MarksListPanel.close()
})
