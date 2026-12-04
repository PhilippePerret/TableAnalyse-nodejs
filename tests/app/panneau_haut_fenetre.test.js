// Panneaux : la bande supérieure ne dépasse jamais le bord haut de la
// fenêtre, ni en déplaçant le panneau, ni en faisant défiler la page
// (#365)
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { Tools } = await T.imp('Tools')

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
      T.ok(headTop(p) >= 0, `${pn.name} : bande sous le bord haut (${headTop(p)})`)
      T.ok(headTop(p) < 50, `${pn.name} : remonté jusqu’en haut`)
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
      T.ok(headTop(p) >= 0, `${p.id || p.className} : bande visible (${headTop(p)})`)
    })
  } finally {
    window.scrollTo({top: 0, behavior: 'instant'})
    PreferencesPanel.toggle() ; Tools.toggle()
  }
})
