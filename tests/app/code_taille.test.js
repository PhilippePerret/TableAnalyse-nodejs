// « `texte` » : police du code réduite à la hauteur du texte (#454)
const { AObjet } = await T.imp('AObjet')

T.test('code dans un texte : 0,82 fois la taille du texte', async () => {
  const m = await T.mark({type: 'txt', subtype: 'long', content: 'Avec `du code` dedans', top: 600, left: 300})
  try {
    const c = m.contentSpan.querySelector('code')
    T.ok(c, 'code')
    const r = parseFloat(getComputedStyle(c).fontSize) / parseFloat(getComputedStyle(c.parentNode).fontSize)
    T.ok(Math.abs(r - 0.82) < 0.01, `rapport ${r.toFixed(2)}`)
  } finally { AObjet.remove(m) }
})
