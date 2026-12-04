// Liaison créée entre deux marques : panneau « Liaison » ouvert
// aussitôt, sans double-clic (#369)
const { AObjet } = await T.imp('AObjet')
const { Liaison } = await T.imp('Liaison')
const { LiaisonEditor } = await T.imp('LiaisonEditor')

T.test('liaison créée : panneau « Liaison » ouvert sur elle', async () => {
  const a = await T.mark({type: 'txt', content: 'Un', top: 600, left: 300})
  const b = await T.mark({type: 'txt', content: 'Deux', top: 700, left: 600})
  let lia
  try {
    AObjet.deselectAll()
    ;[a, b].forEach(m => AObjet.addToSelection(m))
    lia = Liaison.link(AObjet.selection)
    T.ok(lia, 'liaison créée')
    await T.wait(200)
    const panel = document.querySelector('#liaison_editor')
    T.ok(panel && !panel.classList.contains('hidden') && panel.getBoundingClientRect().width > 0, 'panneau ouvert')
    T.eq(LiaisonEditor.liaison, lia, 'panneau de la liaison créée')
  } finally {
    LiaisonEditor.close()
    lia && lia.remove()
    AObjet.deselectAll()
    ;[a, b].forEach(m => AObjet.get(m.id) && AObjet.remove(m))
  }
})
