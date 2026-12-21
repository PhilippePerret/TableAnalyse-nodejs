// Bande supérieure (#523) : boutons de la fenêtre (macOS) centrés dans la
// bande de 28 px, à la même distance du bord gauche ; bande identique
// avec ou sans titre
T.test('boutons de la fenêtre : position fixe dans la bande', async () => {
  const pos = await T.invoke('test:windowButtons')
  if ( pos === null ) return T.ok(true, 'hors macOS')
  T.eq(pos, {x: 10, y: 8}, 'position des boutons')
})

T.test('bande : même hauteur avec ou sans titre', async () => {
  const band = document.querySelector('#titlebar'), title = document.querySelector('#window-title')
  const saved = title.innerHTML
  try {
    title.innerHTML = 'Sonate, Beethoven, Analyse'
    const h1 = band.getBoundingClientRect().height
    title.innerHTML = ''
    const h0 = band.getBoundingClientRect().height
    T.eq([h0, h1], [h1, h1], 'hauteur inchangée')
  } finally { title.innerHTML = saved }
})
