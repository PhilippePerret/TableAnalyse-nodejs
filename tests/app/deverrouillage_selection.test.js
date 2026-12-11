// Marque déverrouillée : sélectionnée (#450)
const { AObjet } = await T.imp('AObjet')
const { MarksListPanel } = await T.imp('MarksListPanel')

T.test('déverrouillage par le menu contextuel ou la liste des marques : marque sélectionnée', async () => {
  const m = await T.mark({type: 'mot', content: 'A', top: 600, left: 400})
  try {
    m.lock() ; AObjet.deselectAll()
    m.onContextChoice('lock')
    T.no(m.isLocked, 'déverrouillée (menu contextuel)')
    T.ok(m.isSelected, 'sélectionnée')
    m.lock() ; AObjet.deselectAll()
    MarksListPanel.open() ; await MarksListPanel.built
    MarksListPanel.toggleLock(m)
    T.no(m.isLocked, 'déverrouillée (liste)')
    T.ok(m.isSelected, 'sélectionnée')
  } finally { MarksListPanel.close() ; AObjet.deselectAll() ; AObjet.remove(m) }
})
