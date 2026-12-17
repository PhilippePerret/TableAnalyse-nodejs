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

T.test('{mesure(a)}, {mesure(1)} : mesure de la note de texte dans un texte, à l’écran et à l’export ; erreur si la note manque (#465)', async () => {
  const { Variables } = await T.imp('Variables')
  const { Forme } = await T.imp('Forme')
  const { Systeme } = await T.imp('Systeme')
  const { Stage } = await T.imp('Exporter')
  const s = Systeme.all[1]
  const a = await T.mark({type: 'ntx', subtype: 'l', content: 'a', top: s.top + 20, left: 400})
  const one = await T.mark({type: 'ntx', subtype: 'n', content: '1', top: s.top + 20, left: 1300})
  let txt, long
  try {
    const na = Forme.measureOf(a), n1 = Forme.measureOf(one)
    T.ok(na > 0 && n1 > 0 && na != n1, `mesures des notes (${na}, ${n1})`)
    txt = await T.mark({type: 'txt', subtype: 'size2', content: 'Voir {mesure(a)} et {mesure(1)}.', top: 300, left: 300})
    T.eq(txt.contentSpan.textContent, `Voir mes. ${na} et mes. ${n1}.`, 'texte : « mes. X »')
    long = await T.mark({type: 'txt', subtype: 'long', content: 'Note {mesure(A)}', top: 400, left: 300})
    T.includes(long.contentSpan.textContent, `Note mes. ${na}`, 'texte long ; majuscule acceptée')
    const stage = new Stage() ; await stage.build()
    T.includes(stage.content.textContent, `Voir mes. ${na} et mes. ${n1}.`, 'export')
    stage.remove()
    // Note manquante : code laissé, erreur signalée (une fois)
    const { Message } = await T.imp('lib/Message')
    T.eq(Variables.measureRef('zz'), null, 'note « zz » : introuvable')
    txt.setValue('Voir {mesure(zz)}')
    Variables.refresh()
    T.includes(txt.contentSpan.textContent, '{mesure(zz)}', 'note manquante : code laissé')
    T.includes(Message.divContent.textContent, 'Aucune marque de variable « zz » ni note de texte « zz »', 'note manquante : erreur affichée')
    Message.divContent.innerHTML = ''
    Variables.refresh()
    T.eq(Message.divContent.textContent, '', 'signalée une seule fois')
  } finally { [a, one, txt, long].filter(Boolean).forEach(m => AObjet.remove(m)) }
})

T.test('préférence « Dans les textes » (Numéros de mesure) : « mes. 12 » ou « mesure 12 », libellé expliqué au survol (#465)', async () => {
  const { Preferences } = await T.imp('Preferences')
  const { PreferencesPanel } = await T.imp('PreferencesPanel')
  const { Forme } = await T.imp('Forme')
  const { Systeme } = await T.imp('Systeme')
  const s = Systeme.all[1]
  const a = await T.mark({type: 'ntx', subtype: 'l', content: 'a', top: s.top + 20, left: 400})
  const txt = await T.mark({type: 'txt', subtype: 'size2', content: 'Voir {mesure(a)}', top: 300, left: 300})
  const v0 = Preferences.get('measure_in_texts')
  try {
    const n = Forme.measureOf(a)
    T.eq(v0, 'abbr', 'par défaut : abrégé')
    T.eq(txt.contentSpan.textContent, `Voir mes. ${n}`, 'mes. X')
    PreferencesPanel.isBuilt || PreferencesPanel.build()
    const sel = document.querySelector('#pref-measure_in_texts')
    T.ok(sel, 'menu dans les préférences')
    const row = sel.closest('div.div-data')
    T.eq(row.querySelector('label').textContent, 'Écriture dans textes', 'libellé')
    T.eq(row.querySelector('label').title, 'Dans les textes, remplacement de la marque {mesure(a|1)} par le numéro de mesure', 'survol du libellé')
    T.eq([...sel.options].map(o => o.textContent), ['mes. 12', 'mes 12', 'mesure 12'], 'choix')
    let prev = row.previousElementSibling
    while ( prev && !prev.querySelector('#pref-color_mesure') && !prev.matches('h3, .pref-title, [class*="title"]') ) prev = prev.previousElementSibling
    T.ok(prev && prev.querySelector('#pref-color_mesure'), 'section « Numéros de mesure », sous « Taille et couleur »')
    sel.value = 'full' ; sel.dispatchEvent(new Event('change'))
    await T.until(() => txt.contentSpan.textContent == `Voir mesure ${n}`, '« mesure X »')
    T.eq(Preferences.get('measure_in_texts'), 'full', 'enregistré')
  } finally {
    Preferences.set('measure_in_texts', v0) ; Preferences.saveData && Preferences.saveData('measure_in_texts', v0)
    AObjet.remove(txt) ; AObjet.remove(a)
  }
})
