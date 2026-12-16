// Aller au début et à la fin d'une portion : menu contextuel des
// marques de forme et menu « Forme > Aller à la portion » (#354) ; clic
// sur une portion de la forme construite : sa première mesure (#355)
const { AObjet } = await T.imp('AObjet')
const { Systeme } = await T.imp('Systeme')
const { Forme } = await T.imp('Forme')
const { FormeBuilder } = await T.imp('FormeBuilder')

const measureMark = n => Forme.measureMarks.find(m => m.number == n).mark
const at = (n, dy) => { const mm = measureMark(n) ; return {top: Systeme.systemOfMeasure(mm).top - dy, left: mm.left} }
const paint = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
const realClick = async el => {
  el.scrollIntoView({block: 'center'}) ; await paint()
  const r = el.getBoundingClientRect()
  await T.invoke('test:realClick', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)})
}
// Mesure amenée en haut de la fenêtre : le même défilement que « Aller
// à la mesure »
const scrollOf = num => { Forme.gotoMeasureNumber(num) ; return scrollY }

const marks = []
const p1 = await T.mark(Object.assign({type: 'frm', subtype: 'fpar', content: 'Exposition'}, at(1, 160)))
const p2 = await T.mark(Object.assign({type: 'frm', subtype: 'fpar', content: 'Développement'}, at(20, 160)))
const s1 = await T.mark(Object.assign({type: 'frm', subtype: 'fsec', content: 'Thème A'}, at(1, 120)))
const s2 = await T.mark(Object.assign({type: 'frm', subtype: 'fsec', content: 'Thème B'}, at(9, 120)))
const e2 = await T.mark(Object.assign({type: 'frm', subtype: 'fsecz', content: 'Thème B'}, at(15, 120)))
e2.data.start = s2.id
marks.push(p1, p2, s1, s2, e2)
marks.forEach(m => Forme.placeOnMeasure(m))
const last = Forme.lastMeasure
const endS2 = Forme.measureOf(e2)

T.test('étendue des portions', async () => {
  T.eq(Forme.rangeOf(p1), {first: 1, last: 19}, 'Exposition (fin : partie suivante)')
  T.eq(Forme.rangeOf(p2), {first: 20, last}, 'Développement (fin : fin de la pièce)')
  T.eq(Forme.rangeOf(s1), {first: 1, last: 8}, 'Thème A (fin : section suivante)')
  T.eq(Forme.rangeOf(s2), {first: 9, last: endS2}, 'Thème B (fin : sa marque de fin)')
  T.ok(endS2 >= 9 && endS2 < 20, 'fin de Thème B lue sur la marque')
  T.eq(Forme.portionStartOf(e2), s2, 'marque de fin → son début')
  T.ok(scrollOf(9) > 0 && scrollOf(20) > scrollOf(9) && scrollOf(endS2) > scrollOf(9), 'mesures à des défilements distincts')
})

T.test('menu contextuel : début et fin de la portion', async () => {
  const values = m => m.contextMenuItems.map(i => i.value)
  // Début : seulement « Aller à la fin », fin : seulement « Aller au
  // début », du nom de la portion (#501)
  for ( const m of [p1, s2] ) {
    T.ok(values(m).includes('gotoPortionEnd'), `début : « Aller à la fin » (${m.subtype})`)
    T.no(values(m).includes('gotoPortionStart'), `début : pas de « Aller au début » (${m.subtype})`)
  }
  T.ok(values(e2).includes('gotoPortionStart'), 'fin : « Aller au début »')
  T.no(values(e2).includes('gotoPortionEnd'), 'fin : pas de « Aller à la fin »')
  const labels = m => m.contextMenuItems.map(i => i.label)
  T.includes(labels(p1), 'Aller à la fin de la partie', 'libellé : partie')
  T.includes(labels(s2), 'Aller à la fin de la section', 'libellé : section')
  T.includes(labels(e2), 'Aller au début de la section', 'libellé : fin de section')
  T.no(labels(s2).some(l => /portion/.test(l)), 'plus de « portion »')
  const txt = await T.mark({type: 'txt', content: 'Texte', top: 400, left: 300})
  T.no(values(txt).includes('gotoPortionStart'), 'pas sur une autre marque')
  AObjet.remove(txt)
  const cases = [[p2, false, 20], [p2, true, last], [s2, false, 9], [s2, true, endS2], [e2, false, 9], [e2, true, endS2]]
  for ( const [mark, end, num] of cases ) {
    const expected = scrollOf(num)
    window.scrollTo({top: 0}) ; await paint()
    mark.onContextChoice(end ? 'gotoPortionEnd' : 'gotoPortionStart')
    await paint()
    T.eq(scrollY, expected, `${mark.content} ${end ? 'fin' : 'début'} → mesure ${num}`)
  }
})

T.test('menu « Forme > Aller à la portion »', async () => {
  await T.until(async () => (await T.invoke('test:appMenuLabels', {path: ['Forme', 'Aller à la portion']})).length == 4, 'menu actualisé')
  const labels = await T.invoke('test:appMenuLabels', {path: ['Forme', 'Aller à la portion']})
  // Nom, tabulations, mesure sans parenthèses (#374)
  T.eq(labels.map(l => l.split(/\t+/)), [['Exposition', 'mes. 1'], ['Thème A', 'mes. 1'], ['Thème B', 'mes. 9'], ['Développement', 'mes. 20']], 'portions dans l’ordre, mesure sans parenthèses')
  T.no(labels.some(l => /[()]/.test(l)), 'aucune parenthèse')
  // Mesures en colonne (taquets de 28 px, police du menu, cf. menuColumns)
  const ctx = document.createElement('canvas').getContext('2d')
  ctx.font = '13px -apple-system, system-ui, sans-serif'
  const column = l => { const [name, tabs] = l.match(/^([^\t]*)(\t+)/).slice(1) ; return Math.floor(ctx.measureText(name).width / 28) + tabs.length }
  const cols = labels.map(column)
  T.ok(cols.every(c => c == cols[0]), `mesures alignées (${cols.join(', ')})`)
  T.ok(cols[0] * 28 >= Math.max(...labels.map(l => ctx.measureText(l.split('\t')[0]).width)) + 8, 'colonne après le nom le plus long')
  const B = labels[2]
  const sub = await T.invoke('test:appMenuLabels', {path: ['Forme', 'Aller à la portion', B]})
  T.eq(sub, ['Début', 'Fin'], 'début et fin')
  for ( const [item, num] of [['Début', 9], ['Fin', endS2]] ) {
    const expected = scrollOf(num)
    window.scrollTo({top: 0}) ; await paint()
    await T.invoke('test:appMenu', {path: ['Forme', 'Aller à la portion', B, item], click: true})
    await T.until(() => scrollY == expected, `${item} → mesure ${num}`)
  }
  // Portion supprimée : menu actualisé
  AObjet.remove(s1)
  marks.splice(marks.indexOf(s1), 1)
  Forme.updatePortionsMenu()
  await T.until(async () => (await T.invoke('test:appMenuLabels', {path: ['Forme', 'Aller à la portion']})).length == 3, 'portion supprimée retirée du menu')
})

T.test('forme construite : clic sur une portion → sa première mesure', async () => {
  T.ok(FormeBuilder.build(), 'forme construite')
  const boxes = [...document.querySelectorAll('#form-diagram div.portion:not(.empty)')]
  const box = name => boxes.find(b => b.textContent == name)
  for ( const [name, num] of [['Développement', 20], ['Thème B', 9]] ) {
    T.ok(box(name), `bloc ${name}`)
    const expected = scrollOf(num)
    await realClick(box(name))
    await T.until(() => scrollY == expected, `${name} → mesure ${num}`)
  }
  T.eq(getComputedStyle(box('Thème B')).cursor, 'pointer', 'curseur main')
  FormeBuilder.remove()
  marks.forEach(m => AObjet.remove(m))
})
