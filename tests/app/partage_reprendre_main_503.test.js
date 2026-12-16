// Main donnée (lecture seule, voile) : « Reprendre la main » de la barre
// latérale cliquable (#503)
const { Partage } = await T.imp('Partage')

T.test('« Reprendre la main » au-dessus du voile, vrai clic transmis', async () => {
  const state0 = Partage.state
  const voile = document.createElement('div')
  voile.id = 'partage-voile'
  let calls = 0
  try {
    Partage.state = {sharing: {connected: 1, invited: 1, given: 'Marion'}, online: true}
    Partage.updateSidebar()
    document.body.appendChild(voile)
    const btn = document.querySelector('#partage-sidebar button.btn-default')
    T.ok(btn, 'bouton « Reprendre la main »')
    btn.addEventListener('click', () => ++calls)
    const r = btn.getBoundingClientRect()
    const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2)
    T.eq(document.elementFromPoint(x, y), btn, 'bouton au premier plan (pas le voile)')
    await T.invoke('test:realClick', {x, y})
    await T.until(() => calls == 1, 'clic reçu par le bouton')
  } finally {
    voile.remove()
    Partage.state = {}
    Partage.updateSidebar()
    Partage.state = state0
  }
})
