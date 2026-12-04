// Déplacement d'un texte long : sa largeur ne change pas pendant et
// après le déplacement, même près du bord droit de la table (#368)
const { AObjet } = await T.imp('AObjet')
const { Stage } = await T.imp('Exporter')

const grab = m => { const r = m.obj.getBoundingClientRect() ; return {x: Math.round(r.left + 10), y: Math.round(r.top + 10)} }
const content = 'Un texte long assez large pour toucher le bord droit de la table quand on le déplace vers la droite__RET__Deuxième ligne'

T.test('texte long déplacé vers la droite puis la gauche (vrais événements, page défilée) : largeur inchangée', async () => {
  window.scrollTo({top: 800, behavior: 'instant'})
  const m = await T.mark({type: 'txt', subtype: 'long', content, top: 1100, left: 200})
  try {
    AObjet.deselectAll()
    const w0 = m.obj.offsetWidth, h0 = m.obj.offsetHeight
    const tableW = m.obj.parentNode.clientWidth
    const dx = Math.max(100, tableW - 200 - w0 + 150)
    const left0 = m.left
    await T.invoke('test:realDrag', Object.assign(grab(m), {dx, dy: 40}))
    T.ok(m.left - left0 > 50, 'texte déplacé vers la droite')
    T.eq(m.obj.offsetWidth, w0, 'largeur inchangée après déplacement à droite')
    T.eq(m.obj.offsetHeight, h0, 'hauteur inchangée après déplacement à droite')
    const left1 = m.left
    await T.invoke('test:realDrag', Object.assign(grab(m), {dx: -dx, dy: -40}))
    T.ok(left1 - m.left > 50, 'texte déplacé vers la gauche')
    T.eq(m.obj.offsetWidth, w0, 'largeur inchangée après retour à gauche')
    T.eq(m.obj.offsetHeight, h0, 'hauteur inchangée après retour à gauche')
  } finally {
    AObjet.deselectAll()
    AObjet.get(m.id) && AObjet.remove(m)
    window.scrollTo({top: 0, behavior: 'instant'})
  }
})

T.test('texte long près du bord droit : même largeur sur la table et dans l’export', async () => {
  const probe = await T.mark({type: 'txt', subtype: 'long', content, top: 1100, left: 100})
  const w0 = probe.obj.offsetWidth
  AObjet.remove(probe)
  const tableW = document.querySelector('section#content').clientWidth
  const m = await T.mark({type: 'txt', subtype: 'long', content, top: 1100, left: tableW - Math.round(w0 / 2)})
  try {
    T.eq(m.obj.offsetWidth, w0, 'table : largeur indépendante de la position')
    const stage = new Stage()
    await stage.build()
    const copy = stage.content.querySelector(`#${m.obj.id}`)
    T.eq(copy && copy.offsetWidth, w0, 'export : même largeur')
    stage.remove()
  } finally {
    AObjet.get(m.id) && AObjet.remove(m)
  }
})
