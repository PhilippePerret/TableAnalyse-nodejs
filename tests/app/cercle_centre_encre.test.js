// Texte d'un cercle : centre de l'encre au centre du cercle (#456)
const { AObjet } = await T.imp('AObjet')

T.test('« a », « m », « d », « g » : décalage propre à chaque lettre, encre centrée', async () => {
  const offsets = {}
  for ( const c of ['a', 'm', 'd', 'g'] ) {
    const m = await T.mark({type: 'cir', content: c, top: 600, left: 400})
    try {
      AObjet.deselectAll()
      const cs = m.contentSpan.style
      offsets[c] = [cs.getPropertyValue('--ink-dx'), cs.getPropertyValue('--ink-dy')]
      T.ok(/em$/.test(offsets[c][0]) && /em$/.test(offsets[c][1]), `${c} : décalage en em`)
      // Centre de l'encre (canvas) = centre du cercle
      const r = m.obj.getBoundingClientRect()
      const span = m.contentSpan, st = getComputedStyle(span)
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`
      const mt = ctx.measureText(c)
      const range = document.createRange() ; range.selectNodeContents(span)
      const g = range.getBoundingClientRect()
      const fs = parseFloat(st.fontSize), base = g.top + (g.height - (mt.fontBoundingBoxAscent + mt.fontBoundingBoxDescent)) / 2 + mt.fontBoundingBoxAscent
      // (horizontalement : centre de masse de l'encre, centrage optique)
      const { AMark } = await T.imp('AMark')
      const k = parseFloat(st.fontSize) / 100
      ctx.font = `${st.fontStyle} ${st.fontWeight} 100px ${st.fontFamily}`
      const inkX = g.left + AMark.inkCentroidX(c, ctx.font, ctx.measureText(c)) * k
      const inkY = base + (mt.actualBoundingBoxDescent - mt.actualBoundingBoxAscent) / 2
      T.ok(Math.abs(inkX - (r.left + r.width / 2)) <= 1.5, `${c} : centré horizontalement (centre de masse) (${(inkX - r.left - r.width / 2).toFixed(1)})`)
      T.ok(Math.abs(inkY - (r.top + r.height / 2)) <= 1.5, `${c} : centré verticalement (${(inkY - r.top - r.height / 2).toFixed(1)})`)
      void fs
    } finally { AObjet.remove(m) }
  }
  T.ok(offsets.a[1] != offsets.d[1], '« a » et « d » : décalages verticaux différents')
})
