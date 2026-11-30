// Réglette déplaçable (#340) : prise en dehors des marques (événements
// réels), sur un seul axe (horizontal à gauche et à droite, vertical en
// bas), jamais hors de la fenêtre, remise contre le bord à la réouverture
// de l'analyse
const { AObjet } = await T.imp('AObjet')
const { Preferences } = await T.imp('Preferences')
const { Reglette } = await T.imp('Reglette')

const made = []
for ( const c of ['G7', 'G7', 'Dm7'] ) made.push(await T.mark({type: 'acc', content: c, top: 700, left: 200 + made.length * 60}))
window.scrollTo({top: 800, behavior: 'instant'}) // (page défilée)
await T.wait(300)

const setPos = side => { Preferences.saveData('reglette_position_acc', side) ; Preferences.saveData('reglette_position_har', side) ; Reglette.update() }
const bar = () => document.querySelector('div.reglette')
// Point de la réglette en dehors des marques
const emptyPoint = (b) => {
  const r = b.getBoundingClientRect()
  const vertical = !b.classList.contains('bottom')
  const pts = vertical
    ? [[r.left + r.width / 2, r.bottom - 3], [r.left + r.width / 2, r.top + 3]]
    : [[r.right - 3, r.top + r.height / 2], [r.left + 3, r.top + r.height / 2]]
  return pts.map(([x, y]) => [Math.round(x), Math.round(y)]).find(([x, y]) => {
    const el = document.elementFromPoint(x, y)
    return el && b.contains(el) && !el.closest('div.rg-tile')
  })
}
const drag = (x, y, dx, dy) => T.invoke('test:realDrag', {x, y, dx, dy})

T.test('réglette à gauche : déplacée horizontalement seulement, en dehors des marques (#340)', async () => {
  Preferences.saveData('reglette_hideable', false)
  setPos('left')
  await T.wait(100)
  const r0 = bar().getBoundingClientRect()
  T.eq(r0.left, 0, 'contre le bord au départ')
  const p = emptyPoint(bar())
  T.ok(p, 'point hors des marques')
  const count = AObjet.items.length
  await drag(p[0], p[1], 200, 150)
  await T.wait(100)
  const r1 = bar().getBoundingClientRect()
  T.eq(Math.round(r1.left), 200, 'déplacée de 200 px vers la droite')
  T.eq([r1.top, r1.height], [r0.top, r0.height], 'aucun déplacement vertical')
  T.eq(AObjet.items.length, count, 'aucune marque créée')
  // Glissée depuis une marque : duplication, pas de déplacement
  const tile = bar().querySelector('div.rg-tile').getBoundingClientRect()
  await drag(Math.round(tile.left + tile.width / 2), Math.round(tile.top + tile.height / 2), 400, 100)
  await T.wait(150)
  T.eq(Math.round(bar().getBoundingClientRect().left), 200, 'marque glissée : réglette immobile')
  T.eq(AObjet.items.length, count + 1, 'marque dupliquée')
  AObjet.remove(AObjet.items[AObjet.items.length - 1])
  // Jamais hors de la fenêtre
  const q = emptyPoint(bar())
  await drag(q[0], q[1], 5000, 0)
  await T.wait(100)
  const r2 = bar().getBoundingClientRect()
  T.ok(Math.abs(r2.right - document.documentElement.clientWidth) <= 1, `bord droit de la fenêtre au plus (${r2.right})`)
  const q2 = emptyPoint(bar())
  await drag(q2[0], q2[1], -9000, 0)
  await T.wait(100)
  T.eq(bar().getBoundingClientRect().left, 0, 'bord gauche de la fenêtre au plus')
})

T.test('réglette à droite : horizontalement ; en bas : verticalement (#340)', async () => {
  setPos('right')
  await T.wait(100)
  const W = document.documentElement.clientWidth, H = document.documentElement.clientHeight
  T.ok(Math.abs(bar().getBoundingClientRect().right - W) <= 1, 'à droite, contre le bord')
  let p = emptyPoint(bar())
  const r0 = bar().getBoundingClientRect()
  await drag(p[0], p[1], -150, 120)
  await T.wait(100)
  let r = bar().getBoundingClientRect()
  T.eq(Math.round(W - r.right), 150, 'déplacée de 150 px vers la gauche')
  T.eq(r.top, r0.top, 'aucun déplacement vertical')
  setPos('bottom')
  await T.wait(100)
  T.ok(Math.abs(bar().getBoundingClientRect().bottom - H) <= 1, 'en bas, contre le bord')
  p = emptyPoint(bar())
  T.ok(p, 'point hors des marques')
  const b0 = bar().getBoundingClientRect()
  await drag(p[0], p[1], 300, -100)
  await T.wait(100)
  r = bar().getBoundingClientRect()
  T.eq(Math.round(H - r.bottom), 100, 'déplacée de 100 px vers le haut')
  T.eq([r.left, r.width], [b0.left, b0.width], 'aucun déplacement horizontal')
  p = emptyPoint(bar())
  await drag(p[0], p[1], 0, -5000)
  await T.wait(100)
  const tb = document.querySelector('#titlebar').getBoundingClientRect()
  T.ok(bar().getBoundingClientRect().top >= tb.bottom - 1, 'jamais au-dessus de la bande supérieure')
})

T.test('réouverture de l’analyse : réglette remise contre le bord (#340)', async () => {
  setPos('left')
  await T.wait(100)
  const p = emptyPoint(bar())
  await drag(p[0], p[1], 120, 0)
  await T.wait(100)
  T.eq(Math.round(bar().getBoundingClientRect().left), 120, 'déplacée')
  // (à l'ouverture d'une analyse : Reglette.init, cf. App.onload_analyse)
  Reglette.init()
  await T.wait(100)
  T.eq(bar().getBoundingClientRect().left, 0, 'contre le bord')
  made.forEach(m => AObjet.remove(m))
})
