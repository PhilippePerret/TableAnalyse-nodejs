// Forme reconstruite toujours au même endroit après sa première
// construction, espaces avant et après gardés (#316)
const { AObjet } = await T.imp('AObjet')
const { Systeme } = await T.imp('Systeme')
const { Forme } = await T.imp('Forme')
const { FormeBuilder } = await T.imp('FormeBuilder')
const { Preferences } = await T.imp('Preferences')
const { TableAnalyse } = await T.imp('TableAnalyse')

const measureMark = n => Forme.measureMarks.find(m => m.number == n).mark
const at = (n, dy) => { const mm = measureMark(n) ; return {top: Systeme.systemOfMeasure(mm).top - dy, left: mm.left} }
const diag = () => document.querySelector('#form-diagram')
const box = () => ({top: diag().offsetTop, bottom: diag().offsetTop + diag().offsetHeight})
const setPos = v => { Preferences.set('form_position', v) ; Preferences.saveData('form_position', v) }
const resetStored = () => ['form_top', 'form_height', 'form_place'].forEach(k => Preferences.saveData(k, ''))

const marks = []
const p1 = await T.mark(Object.assign({type: 'frm', subtype: 'fpar', content: 'Exposition'}, at(1, 160)))
const p2 = await T.mark(Object.assign({type: 'frm', subtype: 'fpar', content: 'Développement'}, at(20, 160)))
const s1 = await T.mark(Object.assign({type: 'frm', subtype: 'fsec', content: 'Thème A'}, at(1, 120)))
marks.push(p1, p2, s1)
marks.forEach(m => Forme.placeOnMeasure(m))

T.test('après la partition : texte ajouté après la forme, reconstruction à la même place', async () => {
  resetStored() ; setPos('after')
  T.ok(FormeBuilder.build(), 'première construction')
  const first = box()
  T.ok(first.top > Systeme.last.top, 'après la partition')
  const txt = await T.mark({type: 'txt', content: 'Après la forme', top: first.bottom + 200, left: 300})
  marks.push(txt)
  const gapAfter = txt.top - first.bottom
  T.ok(FormeBuilder.build(), 'reconstruction')
  T.eq(box().top, first.top, 'même place (pas après le texte)')
  T.eq(txt.top - box().bottom, gapAfter, 'espace après gardé')
  // Forme plus haute (une section de plus) : le texte descend d'autant
  const s2 = await T.mark(Object.assign({type: 'frm', subtype: 'fsec', content: 'Thème B'}, at(9, 120)))
  Forme.placeOnMeasure(s2) ; marks.push(s2)
  const before = box()
  T.ok(FormeBuilder.build(), 'reconstruction avec une section de plus')
  T.eq(box().top, before.top, 'toujours à la même place')
  T.eq(txt.top - box().bottom, gapAfter, 'espace après gardé (forme changée de hauteur)')
})

T.test('placement gardé avec l’analyse (réouverture), et « Supprimer les blancs »', async () => {
  const top = box().top
  T.eq([Preferences.get('form_top'), Preferences.get('form_place')], [top, 'after'], 'enregistré')
  FormeBuilder.remove()
  T.ok(FormeBuilder.build(), 'reconstruction (comme à la réouverture)')
  T.eq(box().top, top, 'même place')
  // Supprimer les blancs : la forme remonte comme le reste
  const txt = marks.find(m => m.content == 'Après la forme')
  const gapBefore = box().top - Systeme.last.top
  TableAnalyse.removeBlanks()
  document.querySelector('#remove_blanks_panel button.btn-default').click()
  T.ok(box().top < top, 'forme remontée')
  T.ok(box().top - Systeme.last.top < gapBefore, 'blanc avant la forme réduit')
  T.ok(txt.top > box().bottom, 'texte toujours après')
  const after = box().top
  T.ok(FormeBuilder.build(), 'reconstruction')
  T.eq(box().top, after, 'reconstruite à sa nouvelle place')
})

T.test('après la partition : analyse allongée (numéros de mesure descendus) : reconstruite au nouveau bout (#508)', async () => {
  resetStored() ; setPos('after')
  FormeBuilder.remove()
  T.ok(FormeBuilder.build(), 'première construction')
  const first = box()
  const txt = await T.mark({type: 'txt', content: 'Après la forme 508', top: first.bottom + 200, left: 300})
  marks.push(txt)
  const gapAfter = txt.top - first.bottom
  // Numéro de mesure du dernier système poussé sur la forme
  const mes = Forme.measureMarks[Forme.measureMarks.length - 1].mark
  const mesTop0 = mes.top
  mes.top = first.top + 40
  try {
    T.ok(FormeBuilder.build(), 'reconstruction')
    const mesBottom = mes.obj.offsetTop + mes.obj.offsetHeight
    T.ok(box().top > mesBottom, `forme sous le numéro de mesure (${box().top} > ${mesBottom})`)
    T.eq(box().top, mesBottom + 300, 'au nouveau bout, même écart qu’à la première construction')
    T.eq(txt.top - box().bottom, gapAfter, 'espace après gardé')
    const placed = box().top
    T.ok(FormeBuilder.build(), 'nouvelle reconstruction')
    T.eq(box().top, placed, 'puis à cette place')
  } finally { mes.top = mesTop0 }
})

T.test('après la partition, systèmes sous la forme : ni systèmes ni marques déplacés, forme après eux, stable à chaque ouverture', async () => {
  resetStored() ; setPos('after')
  FormeBuilder.remove()
  T.ok(FormeBuilder.build(), 'première construction')
  const h = box().bottom - box().top
  // Forme enregistrée au-dessus des deux derniers systèmes
  const n = Systeme.all.length
  const under = Systeme.all.slice(n - 2)
  const storedTop = under[0].top - h - 20
  Preferences.saveData('form_top', storedTop) ; Preferences.saveData('form_height', h)
  T.ok(storedTop > Systeme.all[0].top, "forme enregistrée au milieu de la partition")
  const mark = await T.mark({type: 'acc', content: 'Gm', top: under[0].top - 40, left: 400})
  marks.push(mark)
  const tops0 = under.map(sys => sys.top), markTop0 = mark.top
  for ( const pass of [1, 2, 3] ) {
    FormeBuilder.remove()
    T.ok(FormeBuilder.build(), `reconstruction ${pass}`)
    T.eq(under.map(sys => sys.top), tops0, `${pass} : systèmes en place`)
    T.eq(mark.top, markTop0, `${pass} : marque en place`)
    T.ok(box().top > Systeme.last.top + Systeme.last.height, `${pass} : forme après le dernier système`)
  }
})

T.test('avant la partition : reconstruction à la même place, partition décalée de la différence', async () => {
  resetStored() ; setPos('before')
  FormeBuilder.remove()
  T.ok(FormeBuilder.build(), 'première construction')
  const first = box()
  T.ok(first.bottom < Systeme.first.top, 'avant la partition')
  const gapAfter = Systeme.first.top - first.bottom
  T.ok(FormeBuilder.build(), 'reconstruction')
  T.eq(box().top, first.top, 'même place')
  T.eq(Systeme.first.top - box().bottom, gapAfter, 'partition non déplacée')
  const s3 = await T.mark(Object.assign({type: 'frm', subtype: 'fsec', content: 'Thème C'}, at(25, 120)))
  Forme.placeOnMeasure(s3) ; marks.push(s3)
  T.ok(FormeBuilder.build(), 'reconstruction plus haute')
  T.eq(box().top, first.top, 'même place')
  T.eq(Systeme.first.top - box().bottom, gapAfter, 'espace avant la partition gardé')
  // Autre position choisie : nouvelle première construction
  setPos('after')
  T.ok(FormeBuilder.build(), 'construite après')
  T.ok(box().top > Systeme.last.top, 'après la partition')
  FormeBuilder.remove()
  marks.forEach(m => AObjet.remove(m))
})
