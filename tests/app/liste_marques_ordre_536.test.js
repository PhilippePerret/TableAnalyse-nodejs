// Liste des marques (#536) : ordre d'après le centre de la surface des
// marques ; marques dans la surface d'un cadre (marque plus grande)
// juste sous lui, la plus petite surface englobante l'emportant
const { orderBySurface } = await T.imp('MarksListPanel')
const fake = (id, x, y, w, h) => ({id, obj: {getBoundingClientRect: () => ({left: x, top: y, width: w, height: h})}})

T.test('centre de la surface, puis contenu des cadres sous eux (#536)', async () => {
  // Cadre large commençant à gauche, marque hors cadre dont le coin
  // gauche est avant le centre du cadre
  const cadre  = fake('cadre', 100, 100, 600, 300)    // centre x 400
  const dedans = fake('dedans', 550, 350, 40, 20)     // centre 570, dans le cadre (hors « petit »)
  const dedans2 = fake('dedans2', 120, 300, 40, 20)   // centre 140, dans le cadre
  const dehors = fake('dehors', 300, 450, 40, 20)     // centre 320, hors cadre
  const petit  = fake('petit', 500, 120, 150, 100)    // cadre dans le cadre, centre 575
  const dansPetit = fake('dansPetit', 520, 140, 20, 20) // centre 530 : dans « petit » et dans « cadre »
  const order = orderBySurface([dedans, dehors, cadre, dansPetit, dedans2, petit]).map(m => m.id)
  T.eq(order, ['dehors', 'cadre', 'dedans2', 'dedans', 'petit', 'dansPetit'], 'ordre')
})

T.test('même centre horizontal : de haut en bas (#536)', async () => {
  const a = fake('a', 100, 300, 40, 20), b = fake('b', 100, 100, 40, 20)
  T.eq(orderBySurface([a, b]).map(m => m.id), ['b', 'a'], 'haut puis bas')
})
