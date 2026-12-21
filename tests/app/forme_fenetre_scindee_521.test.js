// Fenêtre scindée : clic sur une portion ou un numéro de mesure de la
// forme (en bas) → la mesure montrée dans la vue de visualisation (en
// haut), la vue d'édition restant sur la forme (#521)
const { AObjet } = await T.imp('AObjet')
const { Systeme } = await T.imp('Systeme')
const { Forme } = await T.imp('Forme')
const { FormeBuilder } = await T.imp('FormeBuilder')
const { Split } = await T.imp('Split')

const measureMark = n => Forme.measureMarks.find(m => m.number == n).mark
const at = (n, dy) => { const mm = measureMark(n) ; return {top: Systeme.systemOfMeasure(mm).top - dy, left: mm.left} }
const viewer = js => T.invoke('test:viewerEval', {js})

T.test('fenêtre scindée : mesure de la forme montrée en haut, forme gardée en bas', async () => {
  const p = await T.mark(Object.assign({type: 'frm', subtype: 'fpar', content: 'Exposition'}, at(1, 160)))
  const q = await T.mark(Object.assign({type: 'frm', subtype: 'fpar', content: 'Suite'}, at(20, 160)))
  ;[p, q].forEach(m => Forme.placeOnMeasure(m))
  try {
    T.ok(FormeBuilder.build(), 'forme construite')
    Split.open(1, {restore: true})
    await T.until(() => Split.on, 'fenêtre scindée')
    await T.until(async () => (await viewer('!!document.querySelector("div.amark.txt")')) === true, 'vue de visualisation chargée', 20000)
    await T.wait(500)
    const v0 = await viewer('scrollY')
    const box = [...document.querySelectorAll('#form-diagram div.portion:not(.empty)')].find(b => b.textContent == 'Suite')
    box.scrollIntoView({block: 'center'})
    const y0 = scrollY
    box.click()
    await T.until(async () => (await viewer('scrollY')) != v0, 'vue de visualisation : mesure 20', 5000)
    T.eq(scrollY, y0, 'vue d’édition : toujours sur la forme')
    const fnum = document.querySelector('#form-diagram span.fnum.first')
    T.ok(fnum, 'numéro de mesure de la forme')
    const v1 = await viewer('scrollY')
    fnum.click()
    await T.until(async () => (await viewer('scrollY')) != v1, `vue de visualisation : mesure ${fnum.textContent}`, 5000)
    T.eq(scrollY, y0, 'vue d’édition : toujours sur la forme (numéro)')
  } finally {
    Split.on && Split.open(undefined, {restore: true})
    await T.until(() => !Split.on, 'fenêtre réunie')
    FormeBuilder.remove()
    ;[p, q].forEach(m => AObjet.remove(m))
  }
})

T.test('fenêtre non scindée : la mesure sur la table', async () => {
  const p = await T.mark(Object.assign({type: 'frm', subtype: 'fpar', content: 'Exposition'}, at(1, 160)))
  const q = await T.mark(Object.assign({type: 'frm', subtype: 'fpar', content: 'Suite'}, at(20, 160)))
  ;[p, q].forEach(m => Forme.placeOnMeasure(m))
  try {
    FormeBuilder.build()
    Forme.gotoMeasureNumber(20) ; const expected = scrollY
    window.scrollTo(0, document.body.scrollHeight)
    ;[...document.querySelectorAll('#form-diagram div.portion:not(.empty)')].find(b => b.textContent == 'Suite').click()
    await T.until(() => scrollY == expected, 'mesure 20 sur la table')
  } finally { FormeBuilder.remove() ; [p, q].forEach(m => AObjet.remove(m)) }
})
