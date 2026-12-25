// Liste des marques (#536) : ordre par rangées (centres à moins de 40 px
// de hauteur, de proche en proche ; rangées de haut en bas, marques de
// gauche à droite) ; marques dans la surface d'un cadre
// (marque plus grande) juste sous lui, la plus petite surface
// englobante l'emportant
const { orderBySurface } = await T.imp('MarksListPanel')
const fake = (id, x, y, w, h, type = 'acc') => ({id, type, obj: {getBoundingClientRect: () => ({left: x, top: y, width: w, height: h})}})

T.test('rangées : accords au-dessus puis harmonies en dessous, pas intercalés (#536)', async () => {
  // Accords au-dessus de la portée, harmonies en dessous, mêmes abscisses
  const acc = [0, 1, 2, 3].map(i => fake(`acc${i}`, 100 + i * 120, 100, 60, 20))
  const har = [0, 1, 2, 3].map(i => fake(`har${i}`, 105 + i * 120, 400, 60, 20))
  T.eq(orderBySurface([...har, ...acc].reverse()).map(m => m.id), ['acc0', 'acc1', 'acc2', 'acc3', 'har0', 'har1', 'har2', 'har3'], 'rangée des accords, puis celle des harmonies')
})

T.test('cadres : contenu juste sous le cadre, le plus petit cadre l’emportant (#536)', async () => {
  const cadre  = fake('cadre', 100, 100, 600, 300, 'bbx')
  const dedans = fake('dedans', 550, 350, 40, 20)
  const dedans2 = fake('dedans2', 120, 300, 40, 20)
  const dehors = fake('dehors', 750, 150, 40, 20)
  const petit  = fake('petit', 500, 120, 150, 100, 'mot')
  const dansPetit = fake('dansPetit', 520, 140, 20, 20)
  const order = orderBySurface([dedans, dehors, cadre, dansPetit, dedans2, petit]).map(m => m.id)
  T.eq(order, ['dehors', 'cadre', 'petit', 'dansPetit', 'dedans2', 'dedans'], 'ordre (dehors : rangée plus haute que le centre du cadre)')
})

T.test('rangée : marques un peu décalées en hauteur dans la même rangée (#536)', async () => {
  const a = fake('a', 300, 100, 60, 20), b = fake('b', 100, 125, 60, 20), c = fake('c', 200, 300, 60, 20)
  T.eq(orderBySurface([c, a, b]).map(m => m.id), ['b', 'a', 'c'], 'b et a même rangée (gauche à droite), puis c')
})

T.test('accord ou modulation à trait de prolongation : jamais un cadre (#536)', async () => {
  const acc = fake('acc', 100, 100, 800, 300, 'acc'), mod = fake('mod', 50, 80, 900, 500, 'mod')
  const sec = fake('sec', 400, 150, 100, 200, 'frm'), har = fake('har', 120, 150, 40, 20, 'har')
  const order = orderBySurface([sec, acc, mod, har]).map(m => m.id)
  T.eq(order, ['har', 'acc', 'mod', 'sec'], 'aucune englobante ; forme après les marques de left inférieur')
})

T.test('marque de forme : classée par son left seul, quelle que soit la hauteur des autres', async () => {
  // Forme en haut (y 50) à x 300 ; accords plus bas, de part et d'autre
  const frm = fake('frm', 300, 50, 20, 20, 'frm')
  const a1 = fake('a1', 100, 200, 40, 20), a2 = fake('a2', 400, 200, 40, 20)
  const h1 = fake('h1', 150, 400, 40, 20), h2 = fake('h2', 500, 400, 40, 20)
  const same = fake('same', 300, 200, 40, 20)
  T.eq(orderBySurface([h2, same, a2, frm, h1, a1]).map(m => m.id), ['a1', 'h1', 'frm', 'same', 'a2', 'h2'], 'left avant la forme → avant elle ; left égal ou après → après')
  // Deux formes : trois segments
  const frm2 = fake('frm2', 450, 600, 20, 20, 'frm')
  T.eq(orderBySurface([h2, frm2, same, a2, frm, h1, a1]).map(m => m.id), ['a1', 'h1', 'frm', 'same', 'a2', 'frm2', 'h2'], 'deux formes')
  // Forme cadre dans un cadre : même règle parmi les marques du cadre
  const cadre = fake('cadre', 50, 30, 700, 500, 'bbx')
  T.eq(orderBySurface([cadre, h2, same, a2, frm, h1, a1]).map(m => m.id), ['cadre', 'a1', 'h1', 'frm', 'same', 'a2', 'h2'], 'dans un cadre')
})

T.test('application : marque de forme listée d’après son left parmi les marques de son système', async () => {
  const { AObjet } = await T.imp('AObjet')
  const { Systeme } = await T.imp('Systeme')
  const { MarksListPanel } = await T.imp('MarksListPanel')
  const { AmarkMenu } = await T.imp('MenuAMark')
  const s = Systeme.all[0]
  const frm = await T.mark({type: 'frm', subtype: 'prt', content: 'Fpart', top: s.top - 60, left: 500})
  const fx = frm.obj.getBoundingClientRect().left
  const accs = [], hars = []
  for ( const dx of [-300, -150, 150, 300] ) {
    accs.push(await T.mark({type: 'acc', content: `Fa${dx}`, top: s.top - 20, left: fx + dx + window.scrollX}))
    hars.push(await T.mark({type: 'har', content: `Fh${dx}`, top: s.top + s.height + 40, left: fx + dx + window.scrollX}))
  }
  const mine = [frm, ...accs, ...hars]
  try {
    T.eq(mine.map(m => m.system), mine.map(() => s), 'toutes dans le premier système')
    AmarkMenu.onActivate_marksList()
    await MarksListPanel.built
    const rows = () => [...document.querySelectorAll('#marks_list_panel tr.ml-row')].map(r => r.mark).filter(m => mine.includes(m))
    await T.until(() => rows().length == mine.length, 'liste remplie', 10000)
    const before = mine.filter(m => m !== frm && m.obj.getBoundingClientRect().left < fx)
    T.eq(before.length, 4, 'quatre marques à gauche de la forme')
    const order = rows()
    T.eq(order.indexOf(frm), 4, 'forme après les marques de left inférieur, avant les autres')
    T.eq(order.slice(0, 4).map(m => m.content), ['Fa-300', 'Fa-150', 'Fh-300', 'Fh-150'], 'avant : accords puis harmonies, de gauche à droite')
    T.eq(order.slice(5).map(m => m.content), ['Fa150', 'Fa300', 'Fh150', 'Fh300'], 'après : accords puis harmonies, de gauche à droite')
  } finally { mine.forEach(m => AObjet.remove(m)) }
})
