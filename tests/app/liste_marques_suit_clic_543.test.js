// Liste des marques ouverte (#543) : clic sur une marque de la table
// (verrouillée comprise) → la liste défile jusqu'à sa ligne
const { AObjet } = await T.imp('AObjet')
const { Systeme } = await T.imp('Systeme')
const { MarksListPanel } = await T.imp('MarksListPanel')
const { AmarkMenu } = await T.imp('MenuAMark')
const { setModified } = await T.imp('Current')
const P = () => document.querySelector('#marks_list_panel')
const rowOf = m => [...P().querySelectorAll('tr.ml-row')].find(r => r.mark === m)
const body = () => P().querySelector('tbody').parentNode.parentNode
const visible = row => { const b = body().getBoundingClientRect(), r = row.getBoundingClientRect(), h = P().querySelector('thead').getBoundingClientRect().height ; return r.top >= b.top + h - 1 && r.bottom <= b.bottom + 1 }
const clickMark = async m => {
  m.obj.scrollIntoView({block: 'center', inline: 'nearest'})
  const r = m.obj.getBoundingClientRect()
  // (coordonnées de la page → de la fenêtre : zoom)
  const zf = await T.invoke('test:zoomFactor', {host: 'app'}) || 1
  await T.invoke('test:realClick', {x: Math.round((r.left + Math.min(10, r.width / 2)) * zf), y: Math.round((r.top + r.height / 2) * zf)})
  await T.wait(150)
}

T.test('clic sur une marque de la table : sa ligne dans la liste, verrouillée comprise (#543)', async () => {
  const marks = []
  for ( let i = 0 ; i < Systeme.all.length ; ++i ) {
    const s = Systeme.all[i]
    for ( let k = 0 ; k < 6 ; ++k ) marks.push(await T.mark({type: 'acc', content: `Q${i}${k}`, top: s.top - 40, left: 150 + k * 120}))
  }
  const first = marks[0], last = marks[marks.length - 1]
  try {
    AmarkMenu.onActivate_marksList()
    await MarksListPanel.built
    await T.until(() => rowOf(last), 'liste remplie', 10000)
    body().scrollTop = 0
    T.no(visible(rowOf(last)), 'dernière ligne hors de la vue au départ')
    await clickMark(last)
    T.ok(visible(rowOf(last)), 'clic : ligne de la marque visible')
    // Liste refaite juste après le clic (marque modifiée) : ligne gardée
    // en vue dès le premier clic
    body().scrollTop = 0
    await clickMark(marks[marks.length - 2])
    setModified()
    await T.wait(400)
    T.ok(visible(rowOf(marks[marks.length - 2])), 'liste refaite après le clic : ligne toujours visible')
    first.lock()
    await T.until(() => rowOf(first), 'liste refaite')
    T.no(visible(rowOf(first)), 'première ligne hors de la vue')
    await clickMark(first)
    T.ok(visible(rowOf(first)), 'marque verrouillée : ligne visible')
  } finally { first.isLocked && first.unlock() ; marks.forEach(m => AObjet.remove(m)) }
})

T.test('fenêtre zoomée (0,67) : ligne amenée dès le premier clic (#543)', async () => {
  const marks = []
  for ( let i = 0 ; i < Systeme.all.length ; ++i ) {
    const s = Systeme.all[i]
    for ( let k = 0 ; k < 6 ; ++k ) marks.push(await T.mark({type: 'acc', content: `Z${i}${k}`, top: s.top - 40, left: 150 + k * 120}))
  }
  const last = marks[marks.length - 1]
  await T.invoke('test:setZoomFactor', {host: 'app', zoom: 0.67})
  await T.wait(400)
  try {
    MarksListPanel.panel || AmarkMenu.onActivate_marksList()
    await MarksListPanel.built
    await T.until(() => rowOf(last), 'liste remplie', 10000)
    body().scrollTop = 0
    T.no(visible(rowOf(last)), 'hors de la vue au départ')
    await clickMark(last)
    T.ok(visible(rowOf(last)), 'premier clic : ligne visible')
  } finally {
    await T.invoke('test:setZoomFactor', {host: 'app', zoom: 1})
    marks.forEach(m => AObjet.remove(m))
  }
})

T.test('marque dans la surface d’une autre : listée dans le système de celle-ci, sous elle (#536)', async () => {
  const s2 = Systeme.all[1], s3 = Systeme.all[2]
  const box = await T.mark({type: 'mot', content: 'Zbox', top: s2.top + s2.height + 30, left: 200})
  box.data.width = 700 ; box.applyWidth(700) ; box.obj.style.height = '300px'
  const inner = await T.mark({type: 'txt', content: 'Zdans', top: s2.top + s2.height + 150, left: 300})
  // (système propre du texte : le suivant)
  Object.defineProperty(inner, 'system', {get: () => s3, configurable: true})
  try {
    MarksListPanel.panel || AmarkMenu.onActivate_marksList()
    MarksListPanel.build() ; await T.wait(300)
    const listed = [...P().querySelectorAll('tr')]
    const iBox = listed.findIndex(r => r.mark === box), iIn = listed.findIndex(r => r.mark === inner)
    T.ok(iBox >= 0 && iIn > iBox, 'sous la marque qui l’englobe')
    T.no(listed.slice(iBox + 1, iIn).some(r => !r.mark), 'aucun autre système entre les deux')
  } finally { delete inner.system ; [inner, box].forEach(m => AObjet.remove(m)) }
})
