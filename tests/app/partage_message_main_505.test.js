// Main passée : « Main passée à <pseudo> » puis, à la ligne, « Vous êtes
// en lecture seule. » (#505)
const { Partage } = await T.imp('Partage')

T.test('Message de la main passée sur deux lignes', async () => {
  const state0 = Partage.state
  try {
    Partage.state = {sharing: {connected: 1, invited: 1, given: 'Marion'}, online: true}
    Partage.updateSidebar()
    const div = document.querySelector('#partage-sidebar button.btn-default').previousElementSibling
    T.ok(div, 'message affiché')
    T.eq(div.innerHTML, 'Main passée à <b>Marion</b><br>Vous êtes en lecture seule.', 'texte et passage à la ligne')
  } finally {
    Partage.state = {}
    Partage.updateSidebar()
    Partage.state = state0
  }
})
