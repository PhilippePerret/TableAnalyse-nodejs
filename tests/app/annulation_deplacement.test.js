// Annulation (⌘Z) d'un déplacement de marque ou de groupe de marques :
// une seule annulation remet toutes les marques déplacées à leur place
// (#351)
const { AObjet } = await T.imp('AObjet')
const { AMark } = await T.imp('AMark')
const { Groups } = await T.imp('Groups')
const { Cancel } = await T.imp('CancelManager')

const pos  = ms => ms.map(m => [m.left, m.top])
const dom  = ms => ms.map(m => [parseInt(m.obj.style.left, 10), parseInt(m.obj.style.top, 10)])
const cmdZ = () => T.invoke('test:realKey', {key: 'z', cmd: true})
const grab = m => { const r = m.obj.getBoundingClientRect() ; return {x: Math.round(r.left + Math.min(10, r.width / 2)), y: Math.round(r.top + Math.min(10, r.height / 2))} }

T.test('marque seule déplacée (vrais événements, page défilée) : ⌘Z la remet à sa place', async () => {
  window.scrollTo({top: 800, behavior: 'instant'})
  const a = await T.mark({type: 'har', content: 'IV', top: 1100, left: 500})
  try {
    AObjet.deselectAll()
    const orig = pos([a])
    const n = Cancel.items.length
    await T.invoke('test:realDrag', Object.assign(grab(a), {dx: 150, dy: 120}))
    T.ok(a.left - orig[0][0] > 100 && a.top - orig[0][1] > 80, 'marque déplacée')
    T.eq(Cancel.items.length, n + 1, 'une seule annulation enregistrée')
    await cmdZ()
    T.eq(pos([a]), orig, 'données : position de départ')
    T.eq(dom([a]), orig, 'affichage : position de départ')
    T.eq(Cancel.items.length, n, 'annulation consommée')
  } finally {
    AObjet.deselectAll()
    AObjet.get(a.id) && AObjet.remove(a)
    window.scrollTo({top: 0, behavior: 'instant'})
  }
})

T.test('groupe déplacé (vrais événements) : un seul ⌘Z remet tout le groupe', async () => {
  window.scrollTo({top: 800, behavior: 'instant'})
  const a = await T.mark({type: 'acc', content: 'C', top: 1100, left: 500})
  const b = await T.mark({type: 'har', content: 'I', top: 1200, left: 540})
  const c = await T.mark({type: 'acc', content: 'G7', top: 1100, left: 800})
  const ms = [a, b, c]
  try {
    AObjet.deselectAll()
    ms.forEach(m => AObjet.addToSelection(m))
    Groups.group(ms)
    AObjet.deselectAll()
    const orig = pos(ms)
    const n = Cancel.items.length
    await T.invoke('test:realDrag', Object.assign(grab(b), {dx: 160, dy: 200}))
    T.ok(ms.every((m, i) => m.top - orig[i][1] > 100), 'tout le groupe déplacé')
    T.eq(Cancel.items.length, n + 1, 'une seule annulation enregistrée')
    await cmdZ()
    T.eq(pos(ms), orig, 'données : positions de départ')
    T.eq(dom(ms), orig, 'affichage : positions de départ')
  } finally {
    AObjet.deselectAll()
    ms.forEach(m => AObjet.get(m.id) && AObjet.remove(m))
    window.scrollTo({top: 0, behavior: 'instant'})
  }
})

T.test('sélection déplacée aux flèches : chaque ⌘Z annule un déplacement de toute la sélection', async () => {
  const a = await T.mark({type: 'har', content: 'V', top: 600, left: 500})
  const b = await T.mark({type: 'har', content: 'VI', top: 600, left: 700})
  const ms = [a, b]
  try {
    AObjet.deselectAll()
    ms.forEach(m => AObjet.addToSelection(m))
    const orig = pos(ms)
    const n = Cancel.items.length
    AMark.moveSelection('right', 10, 4)
    const mid = pos(ms)
    AMark.moveSelection('down', 10, 4)
    T.eq(Cancel.items.length, n + 2, 'une annulation par déplacement')
    T.ok(ms.every((m, i) => m.left > orig[i][0] && m.top > orig[i][1]), 'sélection déplacée')
    await cmdZ()
    T.eq(pos(ms), mid, 'premier ⌘Z : déplacement vers le bas annulé')
    await cmdZ()
    T.eq(pos(ms), orig, 'second ⌘Z : positions de départ')
    T.eq(dom(ms), orig, 'affichage : positions de départ')
  } finally {
    AObjet.deselectAll()
    ms.forEach(m => AObjet.get(m.id) && AObjet.remove(m))
  }
})

T.test('déplacement annulé : enregistré tel quel (export de l’analyse)', async () => {
  const a = await T.mark({type: 'har', content: 'II', top: 700, left: 600})
  try {
    AObjet.deselectAll()
    AObjet.addToSelection(a)
    const orig = pos([a])
    AMark.moveSelection('left', 10, 4)
    await cmdZ()
    T.eq([a.data.left, a.data.top], orig[0], 'données enregistrables : position de départ')
  } finally {
    AObjet.deselectAll()
    AObjet.get(a.id) && AObjet.remove(a)
  }
})
