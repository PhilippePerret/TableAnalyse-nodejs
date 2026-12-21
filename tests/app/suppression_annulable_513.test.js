// Suppression de marques annulable (#513), même lorsque plusieurs sont
// détruites d'un seul coup : une seule annulation (⌘Z) les recrée à
// l'identique (identifiants, contenu, position, liaisons) ; ⌘⇧Z les
// supprime de nouveau
const { AObjet } = await T.imp('AObjet')
const { AMark } = await T.imp('AMark')
const { Liaison } = await T.imp('Liaison')
const { Cancel } = await T.imp('CancelManager')

const cmdZ      = () => T.invoke('test:realKey', {key: 'z', cmd: true})
const cmdShiftZ = () => T.invoke('test:realKey', {key: 'z', cmd: true, modifiers: ['shift']})
const delKey    = () => T.invoke('test:realKey', {key: 'Backspace'})
const snap = m => ({id: m.id, type: m.type, content: m.data.content, left: m.data.left, top: m.data.top})
const exists = id => { const m = AObjet.get(id) ; return !!(m && m.obj && m.obj.isConnected) }

T.test('une marque supprimée (touche Effacer) : ⌘Z la recrée, ⌘⇧Z la supprime de nouveau', async () => {
  const a = await T.mark({type: 'txt', content: 'Texte 513', top: 600, left: 300})
  const before = snap(a)
  AObjet.deselectAll() ; AObjet.addToSelection(a)
  await delKey()
  T.no(exists(before.id), 'supprimée')
  T.eq(Cancel.lastItem && Cancel.lastItem.name, 'Suppression de 1 marque(s)', 'annulation proposée')
  await cmdZ()
  T.ok(exists(before.id), 'recréée')
  const back = AObjet.get(before.id)
  T.eq(snap(back), before, 'à l’identique (identifiant, contenu, position)')
  T.eq(back.obj.querySelector('span.content').textContent, 'Texte 513', 'affichée')
  await cmdShiftZ()
  T.no(exists(before.id), 'rétabli : de nouveau supprimée')
  await cmdZ()
  T.ok(exists(before.id), 'de nouveau recréée')
  AObjet.deselectAll()
  AObjet.get(before.id) && AObjet.remove(AObjet.get(before.id))
})

T.test('plusieurs marques supprimées d’un coup : une seule annulation, liaison comprise', async () => {
  const a = await T.mark({type: 'cir', top: 700, left: 300, width: 60, height: 60})
  const b = await T.mark({type: 'txt', content: 'B 513', top: 700, left: 600})
  const c = await T.mark({type: 'har', content: 'V', top: 900, left: 400})
  const lia = Liaison.link([a, b]) ; Liaison.deselect && Liaison.deselect()
  document.querySelectorAll('.panneau-ui.liaison-editor, #liaison-editor').forEach(p => p.remove())
  const marks = [a, b, c].map(snap), liaId = lia.id
  const count0 = Cancel.items.length
  AObjet.deselectAll() ; [a, b, c].forEach(m => AObjet.addToSelection(m))
  await delKey()
  T.ok(marks.every(m => !exists(m.id)), 'trois marques supprimées')
  T.no(exists(liaId), 'liaison supprimée avec elles')
  T.eq(Cancel.items.length, count0 + 1, 'une seule annulation')
  T.eq(Cancel.lastItem.name, 'Suppression de 3 marque(s)', 'nom de l’annulation')
  await cmdZ()
  T.ok(marks.every(m => exists(m.id)), 'trois marques recréées')
  T.eq(marks.map(m => snap(AObjet.get(m.id))), marks, 'à l’identique')
  T.ok(exists(liaId), 'liaison recréée')
  const l2 = AObjet.get(liaId)
  T.eq([l2.data.from, l2.data.to], [a.id, b.id], 'liaison entre les mêmes marques')
  T.ok(l2.obj.querySelector('path'), 'liaison dessinée')
  await cmdShiftZ()
  T.ok(marks.every(m => !exists(m.id)) && !exists(liaId), 'rétabli : de nouveau supprimées')
  await cmdZ()
  marks.forEach(m => AObjet.get(m.id) && AObjet.remove(AObjet.get(m.id)))
  AObjet.get(liaId) && AObjet.remove(AObjet.get(liaId))
})

T.test('menu contextuel « Supprimer » : annulable aussi', async () => {
  const a = await T.mark({type: 'har', content: 'IV', top: 1000, left: 300})
  const b = await T.mark({type: 'har', content: 'V', top: 1000, left: 500})
  const ids = [a.id, b.id]
  AObjet.deselectAll() ; [a, b].forEach(m => AObjet.addToSelection(m))
  AObjet.removeMarks([a, b])
  T.ok(ids.every(id => !exists(id)), 'supprimées')
  await cmdZ()
  T.ok(ids.every(id => exists(id)), 'recréées')
  ids.forEach(id => AObjet.get(id) && AObjet.remove(AObjet.get(id)))
})

T.test('liaison seule supprimée (touche Effacer) : annulable', async () => {
  const a = await T.mark({type: 'cir', top: 1100, left: 300, width: 60, height: 60})
  const b = await T.mark({type: 'cir', top: 1100, left: 600, width: 60, height: 60})
  const lia = Liaison.link([a, b]) ; const id = lia.id
  AObjet.deselectAll() ; Liaison.select(lia)
  await delKey()
  T.no(exists(id), 'liaison supprimée')
  T.ok(exists(a.id) && exists(b.id), 'marques gardées')
  await cmdZ()
  T.ok(exists(id), 'liaison recréée')
  ;[id, a.id, b.id].forEach(i => AObjet.get(i) && AObjet.remove(AObjet.get(i)))
})
