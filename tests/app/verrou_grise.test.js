// Marque verrouillée : à peine moins grisée (opacité 0,65 à l'écran, #434)
const { AObjet } = await T.imp('AObjet')

T.test('marque verrouillée : opacité 0,65 ; déverrouillée : pleine', async () => {
  const m = await T.mark({type: 'mot', content: 'A', top: 600, left: 400})
  try {
    AObjet.deselectAll()
    T.eq(getComputedStyle(m.obj).opacity, '1', 'non verrouillée : pleine')
    m.lock()
    T.eq(getComputedStyle(m.obj).opacity, '0.65', 'verrouillée : 0,65')
    m.unlock()
    T.eq(getComputedStyle(m.obj).opacity, '1', 'déverrouillée : pleine')
  } finally { AObjet.remove(m) }
})
