// Panneaux : la bande supérieure ne dépasse jamais le bord haut de la
// fenêtre, ni en déplaçant le panneau, ni en faisant défiler la page
// (#365)
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { Tools } = await T.imp('Tools')

// Bord haut visible : sous la bande supérieure de la fenêtre (#titlebar)
const TOP = (() => { const b = document.getElementById('titlebar') ; return b ? Math.round(b.getBoundingClientRect().bottom) : 0 })()
const headTop = p => Math.round(p.querySelector('.panneau-head').getBoundingClientRect().top)
const dragHead = async (p, dy) => {
  const r = p.querySelector('.panneau-head .panneau-title').getBoundingClientRect()
  await T.invoke('test:realDrag', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), dx: 30, dy})
}

T.test('panneau glissé vers le haut, au-delà de la fenêtre : bande toujours visible', async () => {
  const panels = [
      {name: 'Préférences', toggle: () => PreferencesPanel.toggle(), el: () => document.querySelector('#preferences-panel')}
    , {name: 'Boite à outils', toggle: () => Tools.toggle(), el: () => document.querySelector('#panneau_outils')}
  ]
  for ( const pn of panels ) {
    pn.toggle() ; await T.wait(150)
    const p = pn.el()
    try {
      await dragHead(p, 200)
      T.ok(headTop(p) > 150, `${pn.name} : déplacé vers le bas`)
      await dragHead(p, -3000)
      T.ok(headTop(p) >= TOP, `${pn.name} : bande sous la bande de la fenêtre (${headTop(p)} ≥ ${TOP})`)
      T.ok(headTop(p) < TOP + 50, `${pn.name} : remonté jusqu’en haut`)
    } finally { pn.toggle() ; await T.wait(50) }
  }
})

T.test('page défilée : aucune bande de panneau ouvert au-dessus du bord haut', async () => {
  PreferencesPanel.toggle() ; Tools.toggle() ; await T.wait(150)
  try {
    window.scrollTo({top: 1500, behavior: 'instant'})
    await T.wait(150)
    document.querySelectorAll('.panneau-ui').forEach(p => {
      if ( p.classList.contains('hidden') || !p.offsetParent && getComputedStyle(p).position != 'fixed' ) return
      const r = p.getBoundingClientRect()
      if ( !r.width ) return
      T.ok(headTop(p) >= TOP, `${p.id || p.className} : bande visible (${headTop(p)})`)
    })
  } finally {
    window.scrollTo({top: 0, behavior: 'instant'})
    PreferencesPanel.toggle() ; Tools.toggle()
  }
})

T.test('panneau ouvert près d’une marque en haut de la page : bande sous la bande de la fenêtre', async () => {
  const { AObjet } = await T.imp('AObjet')
  const { BorderEditor } = await T.imp('BorderEditor')
  window.scrollTo({top: 0, behavior: 'instant'})
  const seg = await T.mark({type: 'seg', subtype: 'h-up', content: '', top: 40, left: 300})
  try {
    BorderEditor.open([seg]) ; await T.wait(100)
    const p = document.querySelector('#border_editor')
    T.ok(TOP > 0, 'bande de la fenêtre présente')
    T.ok(headTop(p) >= TOP, `bande du panneau visible (${headTop(p)} ≥ ${TOP})`)
  } finally { BorderEditor.close() ; AObjet.remove(seg) }
})
