// Liste des marques ouverte (#543) : clic sur une marque de la table
// (verrouillée comprise) → la liste défile jusqu'à sa ligne
const { AObjet } = await T.imp('AObjet')
const { Systeme } = await T.imp('Systeme')
const { MarksListPanel } = await T.imp('MarksListPanel')
const { AmarkMenu } = await T.imp('MenuAMark')
const P = () => document.querySelector('#marks_list_panel')
const rowOf = m => [...P().querySelectorAll('tr.ml-row')].find(r => r.mark === m)
const body = () => P().querySelector('tbody').parentNode.parentNode
const visible = row => { const b = body().getBoundingClientRect(), r = row.getBoundingClientRect(), h = P().querySelector('thead').getBoundingClientRect().height ; return r.top >= b.top + h - 1 && r.bottom <= b.bottom + 1 }
const clickMark = async m => {
  m.obj.scrollIntoView({block: 'center', inline: 'nearest'})
  const r = m.obj.getBoundingClientRect()
  await T.invoke('test:realClick', {x: Math.round(r.left + Math.min(10, r.width / 2)), y: Math.round(r.top + r.height / 2)})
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
    first.lock()
    await T.until(() => rowOf(first), 'liste refaite')
    T.no(visible(rowOf(first)), 'première ligne hors de la vue')
    await clickMark(first)
    T.ok(visible(rowOf(first)), 'marque verrouillée : ligne visible')
  } finally { first.isLocked && first.unlock() ; marks.forEach(m => AObjet.remove(m)) }
})
