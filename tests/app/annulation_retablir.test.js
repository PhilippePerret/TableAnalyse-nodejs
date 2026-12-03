// Rétablir (⌘/Ctrl + Maj + z, menu « Options > Rétablir : … ») : la
// dernière opération annulée est refaite et redevient annulable
const { AObjet } = await T.imp('AObjet')
const { AMark } = await T.imp('AMark')
const { Groups } = await T.imp('Groups')
const { Cancel } = await T.imp('CancelManager')
const { AlignMenu } = await T.imp('MenuAligner')

const pos  = ms => ms.map(m => [m.left, m.top])
const dom  = ms => ms.map(m => [parseInt(m.obj.style.left, 10), parseInt(m.obj.style.top, 10)])
const cmdZ = () => T.invoke('test:realKey', {key: 'z', cmd: true})
const cmdShiftZ = () => T.invoke('test:realKey', {key: 'z', cmd: true, modifiers: ['shift']})
const grab = m => { const r = m.obj.getBoundingClientRect() ; return {x: Math.round(r.left + Math.min(10, r.width / 2)), y: Math.round(r.top + Math.min(10, r.height / 2))} }
const redoOption = () => document.querySelector('#options_tool option[value="redo"]')

T.test('déplacement à la souris (vrais événements) : ⌘Z puis ⌘⇧Z, puis de nouveau ⌘Z', async () => {
  window.scrollTo({top: 800, behavior: 'instant'})
  const a = await T.mark({type: 'har', content: 'IV', top: 1100, left: 500})
  try {
    AObjet.deselectAll()
    const orig = pos([a])
    await T.invoke('test:realDrag', Object.assign(grab(a), {dx: 150, dy: 120}))
    const moved = pos([a])
    T.ok(moved[0][0] - orig[0][0] > 100, 'marque déplacée')
    await cmdZ()
    T.eq(pos([a]), orig, 'annulé')
    T.eq(redoOption().textContent, 'Rétablir : Déplacement de 1 marque(s)', 'menu « Rétablir : … »')
    await cmdShiftZ()
    T.eq(pos([a]), moved, 'rétabli : données')
    T.eq(dom([a]), moved, 'rétabli : affichage')
    T.eq(redoOption().textContent, '', 'plus rien à rétablir')
    await cmdZ()
    T.eq(pos([a]), orig, 'de nouveau annulé')
    await cmdShiftZ()
    T.eq(pos([a]), moved, 'de nouveau rétabli')
  } finally {
    AObjet.deselectAll()
    AObjet.get(a.id) && AObjet.remove(a)
    window.scrollTo({top: 0, behavior: 'instant'})
  }
})

T.test('groupe déplacé : un seul ⌘⇧Z rétablit tout le groupe', async () => {
  window.scrollTo({top: 800, behavior: 'instant'})
  const ms = [
      await T.mark({type: 'acc', content: 'C', top: 1100, left: 500})
    , await T.mark({type: 'har', content: 'I', top: 1200, left: 540})
  ]
  try {
    AObjet.deselectAll()
    Groups.group(ms)
    const orig = pos(ms)
    await T.invoke('test:realDrag', Object.assign(grab(ms[1]), {dx: 160, dy: 200}))
    const moved = pos(ms)
    T.ok(ms.every((m, i) => m.top - orig[i][1] > 100), 'groupe déplacé')
    await cmdZ()
    T.eq(pos(ms), orig, 'annulé')
    await cmdShiftZ()
    T.eq(pos(ms), moved, 'tout le groupe rétabli')
  } finally {
    AObjet.deselectAll()
    ms.forEach(m => AObjet.get(m.id) && AObjet.remove(m))
    window.scrollTo({top: 0, behavior: 'instant'})
  }
})

T.test('plusieurs annulations : rétablies dans l’ordre inverse', async () => {
  const ms = [await T.mark({type: 'har', content: 'V', top: 600, left: 500}), await T.mark({type: 'har', content: 'VI', top: 600, left: 700})]
  try {
    AObjet.deselectAll()
    ms.forEach(m => AObjet.addToSelection(m))
    const p0 = pos(ms)
    AMark.moveSelection('right', 10, 4) ; const p1 = pos(ms)
    AMark.moveSelection('down', 10, 4)  ; const p2 = pos(ms)
    await cmdZ() ; await cmdZ()
    T.eq(pos(ms), p0, 'deux annulations')
    await cmdShiftZ()
    T.eq(pos(ms), p1, 'premier ⌘⇧Z : déplacement à droite rétabli')
    await cmdShiftZ()
    T.eq(pos(ms), p2, 'second ⌘⇧Z : déplacement vers le bas rétabli')
    T.eq(dom(ms), p2, 'affichage')
  } finally {
    AObjet.deselectAll()
    ms.forEach(m => AObjet.get(m.id) && AObjet.remove(m))
  }
})

T.test('nouvelle opération après une annulation : plus rien à rétablir', async () => {
  const a = await T.mark({type: 'har', content: 'II', top: 600, left: 500})
  try {
    AObjet.deselectAll()
    AObjet.addToSelection(a)
    AMark.moveSelection('right', 10, 4)
    await cmdZ()
    const p = pos([a])
    T.ok(Cancel.redoItems.length > 0, 'rétablissement possible')
    AMark.moveSelection('down', 1, 4)
    T.eq(Cancel.redoItems.length, 0, 'rétablissement abandonné')
    T.eq(redoOption().textContent, '', 'menu vide')
    const p2 = pos([a])
    await cmdShiftZ()
    T.eq(pos([a]), p2, '⌘⇧Z sans effet')
    T.ok(p2[0][1] > p[0][1], 'dernier déplacement gardé')
  } finally {
    AObjet.deselectAll()
    AObjet.get(a.id) && AObjet.remove(a)
  }
})

T.test('alignement : annulé puis rétabli', async () => {
  const ms = [await T.mark({type: 'acc', content: 'C', top: 500, left: 400}), await T.mark({type: 'acc', content: 'F', top: 560, left: 700})]
  try {
    AObjet.deselectAll()
    ms.forEach(m => AObjet.addToSelection(m))
    const orig = pos(ms)
    AlignMenu.onActivate(null, 'top')
    const aligned = pos(ms)
    T.eq(aligned[0][1], aligned[1][1], 'alignées en haut')
    await cmdZ()
    T.eq(pos(ms), orig, 'alignement annulé')
    await cmdShiftZ()
    T.eq(pos(ms), aligned, 'alignement rétabli')
    T.eq(dom(ms), aligned, 'affichage')
  } finally {
    AObjet.deselectAll()
    ms.forEach(m => AObjet.get(m.id) && AObjet.remove(m))
  }
})

T.test('menu « Options > Rétablir : … » (⌘⇧Z affiché)', async () => {
  const a = await T.mark({type: 'har', content: 'III', top: 600, left: 500})
  try {
    AObjet.deselectAll()
    AObjet.addToSelection(a)
    AMark.moveSelection('left', 10, 4)
    const moved = pos([a])
    await cmdZ()
    const label = 'Rétablir : Déplacement de 1 marque(s)'
    await T.until(async () => (await T.invoke('test:appMenuLabels', {path: ['Options']})).includes(label), 'menu natif à jour')
    const item = await T.invoke('test:appMenu', {path: ['Options', label]})
    T.eq(item.accelerator, 'CmdOrCtrl+Shift+Z', 'raccourci affiché')
    await T.invoke('test:appMenu', {path: ['Options', label], click: true})
    await T.until(() => pos([a])[0][0] == moved[0][0], 'rétabli par le menu')
  } finally {
    AObjet.deselectAll()
    AObjet.get(a.id) && AObjet.remove(a)
  }
})
