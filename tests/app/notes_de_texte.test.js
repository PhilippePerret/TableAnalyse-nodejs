// Marque « Note de texte » (#461) : lettre dans un cercle (a… z, aa…),
// numéro entre crochets ; valeur suivante par défaut ; sous « Texte »
const { AObjet } = await T.imp('AObjet')
const { AMARQUES_TYPES, nextTextNote, textNoteValue, textNoteIndex } = await T.imp('Constants')

T.test('type « Note de texte » : raccourci L, sous « Texte », sous-types l et n', async () => {
  const keys = Object.keys(AMARQUES_TYPES)
  T.eq(keys[keys.indexOf('txt') + 1], 'ntx', 'sous « Texte »')
  T.eq(AMARQUES_TYPES.ntx.shortcut, 'L', 'raccourci L')
  T.eq(Object.keys(AMARQUES_TYPES.ntx.subdata), ['l', 'n'], 'lettre, numéro')
  T.eq(AMARQUES_TYPES.ntx.subdata.l.shortcut, 'l', 'l : lettre')
  T.eq(AMARQUES_TYPES.ntx.subdata.n.shortcut, 'n', 'n : numéro')
})

T.test('suite des lettres : z, puis aa, ab… ; valeur suivante de celles qui existent', async () => {
  T.eq([1, 26, 27, 28, 52, 53].map(i => textNoteValue('l', i)), ['a', 'z', 'aa', 'ab', 'az', 'ba'], 'lettres')
  T.eq(textNoteIndex('l', 'aa'), 27, 'aa = 27')
  T.eq(nextTextNote('l'), 'a', 'aucune : a')
  T.eq(nextTextNote('n'), '1', 'aucun : 1')
  const made = []
  try {
    for ( const c of ['a', 'b', 'z'] ) made.push(await T.mark({type: 'ntx', subtype: 'l', content: c, top: 600, left: 300}))
    made.push(await T.mark({type: 'ntx', subtype: 'n', content: '3', top: 700, left: 300}))
    T.eq(nextTextNote('l'), 'aa', 'après z : aa')
    T.eq(nextTextNote('n'), '4', 'après 3 : 4')
  } finally { made.forEach(m => AObjet.remove(m)) }
})

T.test('aspect : lettre dans un cercle centrée ; numéro entre crochets', async () => {
  const l = await T.mark({type: 'ntx', subtype: 'l', content: 'a', top: 600, left: 300})
  const n = await T.mark({type: 'ntx', subtype: 'n', content: '2', top: 600, left: 500})
  try {
    const cs = getComputedStyle(l.obj)
    T.eq(cs.borderTopLeftRadius, '50%', 'cercle')
    T.ok(parseFloat(cs.borderTopWidth) > 0, 'trait')
    T.ok(/em$/.test(l.contentSpan.style.getPropertyValue('--ink-dy')), 'lettre centrée sur son encre')
    T.eq(getComputedStyle(n.contentSpan, '::before').content, '"["', 'crochet ouvrant')
    T.eq(getComputedStyle(n.contentSpan, '::after').content, '"]"', 'crochet fermant')
  } finally { AObjet.remove(l) ; AObjet.remove(n) }
})

T.test('tailles : lettre 28 px, numéro 26 px ; « b » centré sur le centre de masse de son encre', async () => {
  const { AMark } = await T.imp('AMark')
  const l = await T.mark({type: 'ntx', subtype: 'l', content: 'b', top: 600, left: 300})
  const n = await T.mark({type: 'ntx', subtype: 'n', content: '1', top: 600, left: 500})
  try {
    T.eq(getComputedStyle(l.obj).fontSize, '28px', 'lettre : 28 px')
    T.eq(getComputedStyle(n.obj).fontSize, '26px', 'numéro : 26 px')
    const st = getComputedStyle(l.contentSpan), ctx = document.createElement('canvas').getContext('2d')
    ctx.font = `${st.fontStyle} ${st.fontWeight} 100px ${st.fontFamily}`
    const mt = ctx.measureText('b')
    const boxDx = mt.width / 2 - (mt.actualBoundingBoxRight - mt.actualBoundingBoxLeft) / 2
    const want = mt.width / 2 - AMark.inkCentroidX('b', ctx.font, mt)
    const dx = parseFloat(l.contentSpan.style.getPropertyValue('--ink-dx')) * 100
    T.ok(Math.abs(dx - want) < 0.05, `décalage = centre de masse (${dx.toFixed(2)} / ${want.toFixed(2)})`)
    T.ok(Math.abs(dx - boxDx) > 1, `différent du centre de la boite d’encre (${boxDx.toFixed(2)})`)
  } finally { AObjet.remove(l) ; AObjet.remove(n) }
})

T.test('« Aspect… » pour la lettre cerclée et le numéro ; tailles et cercle dans les préférences', async () => {
  const { BorderEditor } = await T.imp('BorderEditor')
  const { Preferences } = await T.imp('Preferences')
  const { PreferencesPanel } = await T.imp('PreferencesPanel')
  const l = await T.mark({type: 'ntx', subtype: 'l', content: 'a', top: 600, left: 300})
  const n = await T.mark({type: 'ntx', subtype: 'n', content: '1', top: 600, left: 500})
  try {
    AObjet.deselectAll()
    for ( const m of [l, n] ) {
      T.ok(m.contextMenuItems ? m.contextMenuItems.some(i => i.value == 'border') : true, `${m.subtype} : menu « Aspect… »`)
      BorderEditor.open([m])
      T.ok(BorderEditor.panel, `${m.subtype} : panneau « Aspect »`)
      BorderEditor.close()
    }
    T.eq(Preferences.get('marque_ntx_l_size'), 28, 'préférence : taille des lettres')
    T.eq(Preferences.get('marque_ntx_n_size'), 26, 'préférence : taille des numéros')
    T.eq(Number(Preferences.get('border_text_note')), 2, 'préférence : épaisseur du cercle')
    PreferencesPanel.isBuilt || PreferencesPanel.build()
    T.ok(document.querySelector('#pref-marque_ntx_l_size') && document.querySelector('#pref-marque_ntx_n_size'), 'préférences : tailles')
    T.ok(document.querySelector('#pref-border_text_note') && document.querySelector('#pref-intensity_text_note'), 'préférences : traits du cercle')
  } finally { AObjet.remove(l) ; AObjet.remove(n) }
})

T.test('numéro centré verticalement entre ses crochets, à l’écran et dans l’export SVG (#466)', async () => {
  const { Stage } = await T.imp('Exporter')
  const n = await T.mark({type: 'ntx', subtype: 'n', content: '7', top: 600, left: 500})
  try {
    const span = n.contentSpan, st = getComputedStyle(span), fs = parseFloat(st.fontSize)
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.font = `${st.fontStyle} ${st.fontWeight} 100px ${st.fontFamily}`
    const center = s => { const mt = ctx.measureText(s) ; return (mt.actualBoundingBoxAscent - mt.actualBoundingBoxDescent) / 2 * fs / 100 }
    const want = center('7') - center('[]')
    T.ok(want > 1, `chiffre plus haut que le centre des crochets sans correction (${want.toFixed(1)} px)`)
    const before = getComputedStyle(span, '::before')
    T.ok(Math.abs(parseFloat(st.top) - want) < 0.3, `chiffre abaissé (${parseFloat(st.top).toFixed(2)} / ${want.toFixed(2)})`)
    T.ok(Math.abs(parseFloat(before.top) + want) < 0.3, `crochets à leur place (${parseFloat(before.top).toFixed(2)})`)
    // Export SVG : chiffre plus bas que les crochets de ce même décalage
    const opts = {mode: 'book', width: 210, height: 297, margin: 10, gap: 20}
    const stage = new Stage()
    await stage.build() ; stage.respace(opts)
    const svg = (await stage.svgPages(stage.layout(opts))).join('')
    stage.remove()
    const m = svg.match(/<text [^>]*y="([\d.]+)"[^>]*>\[<\/text>\s*<text [^>]*y="([\d.]+)"[^>]*>7</)
    const yb = m && Number(m[1]), y7 = m && Number(m[2])
    T.ok(y7 && yb && Math.abs((y7 - yb) - want) < 0.5, `export : chiffre abaissé (${y7} / ${yb})`)
  } finally { AObjet.remove(n) }
})
