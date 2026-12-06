// « Aspect » / « Bords » : rangée « Traits » (type et rectangle des côtés
// cliquables), aucune restriction ; même mécanisme que le menu « Marques ›
// Bords » ; zone de message ; exports (#376)
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { BordersTool } = await T.imp('MenuBords')
const { Stage } = await T.imp('Exporter')

const P = () => document.querySelector('#border_editor')
const labels = () => [...P().querySelectorAll('.rows > div.row > label')].map(l => l.textContent).filter(Boolean)
const side = d => P().querySelector(`.sides-box .side-${d}`)
const offs = () => ['top', 'right', 'bottom', 'left'].filter(d => side(d).classList.contains('off'))
const ok = () => P().querySelector('.btn-default').click()
const cancel = () => P().querySelector('.btn-close').click()
const target = m => m.borderTarget == 'content' ? m.contentSpan : m.obj
const drawn = (m, d) => { const cs = getComputedStyle(target(m)) ; return parseFloat(cs.getPropertyValue(`border-${d}-width`)) > 0 && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.getPropertyValue(`border-${d}-color`)) }
const b = e => e.getBoundingClientRect()

T.test('motif : rangée « Traits » (type, épaisseur, rectangle des côtés), zone de message', async () => {
  const m = await T.mark({type: 'mot', content: 'Motif', top: 500, left: 300})
  try {
    BorderEditor.open([m])
    const l = labels()
    T.eq(l.slice(0, 3), ['Intensité', 'Traits', 'Rotation'], 'ordre des rangées')
    T.no(l.includes('Épaisseur'), 'plus de rangée « Épaisseur » (#390)')
    T.no(l.includes('Type de trait'), 'plus de « Type de trait »')
    const row = [...P().querySelectorAll('.rows > div.row')].find(r => r.querySelector('label').textContent == 'Traits')
    const items = [...row.querySelector('.fields').children].map(e => e.tagName == 'SELECT' ? 'select' : e.className)
    T.eq(items, ['select', 'range-stepper', 'sides-box'], '« Traits » : type, épaisseur, côtés (#390)')
    T.no(row.querySelector('input[type="range"]'), 'épaisseur sans curseur')
    T.no(/px/.test(row.textContent), 'épaisseur sans unité')
    T.eq(row.querySelector('input.range-value').value, String(m.border.width), 'épaisseur de départ')
    T.eq(offs(), [], 'tous les côtés tracés')
    const zone = P().querySelector(':scope > div.panneau-msg')
    T.ok(zone && zone.textContent == '', 'zone de message vide')
    const foot = P().querySelector(':scope > div.panneau-foot')
    const lastRow = [...P().querySelectorAll('.rows .fields')].pop()
    T.eq(Math.round(b(zone).top - b(lastRow).bottom), Math.round(b(foot).top - b(zone).bottom), 'même air au-dessus et au-dessous du message')
    const first = P().querySelector('.rows .fields')
    T.ok(b(first).top - b(P().querySelector('.panneau-head')).bottom >= 34, 'air au-dessus des réglages')
    const before = b(P())
    await BorderEditor.toPrefs()
    T.includes(zone.textContent, 'préférences', '« Définir comme préférence » : message dans le panneau')
    T.eq([b(P()).width, b(P()).height], [before.width, before.height], 'panneau inchangé')
  } finally { BorderEditor.close() ; AObjet.remove(m) }
})

T.test('côté cliqué : aperçu ; Renoncer rend ; OK garde (même classe que le menu « Bords »)', async () => {
  const m = await T.mark({type: 'mot', content: 'Motif', top: 500, left: 300})
  try {
    BorderEditor.open([m])
    side('right').click()
    T.eq(offs(), ['right'], 'rectangle : côté droit gris')
    T.no(drawn(m, 'right'), 'aperçu : côté droit retiré')
    T.ok(drawn(m, 'left'), 'côté gauche toujours tracé')
    cancel()
    T.ok(drawn(m, 'right'), 'Renoncer : côté droit rendu')
    T.no((m.data.css || []).includes('no_right_border'), 'Renoncer : rien gardé')
    BorderEditor.open([m]) ; side('right').click() ; ok()
    T.includes(m.data.css, 'no_right_border', 'OK : classe du menu « Bords » gardée')
    T.no(drawn(m, 'right'), 'OK : côté retiré')
    BordersTool.setMenuBordsFor(m)
    T.ok(document.querySelector('#borders_tool option[value="remove"][data-css="no_right_border"], option[value="remove"][data-css="no_right_border"]').disabled === false, 'menu « Bords » : « Remettre le bord droit » accessible')
    BorderEditor.open([m])
    T.eq(offs(), ['right'], 'réouverture : côté droit gris')
    P().querySelectorAll('button').forEach(x => x.textContent == 'Valeurs par défaut' && x.click())
    T.eq(offs(), [], 'Valeur par défaut : tous les côtés')
    ok()
    T.ok(drawn(m, 'right') && !(m.data.css || []).includes('no_right_border'), 'Valeur par défaut gardée')
  } finally { BorderEditor.close() ; AObjet.remove(m) }
})

T.test('segment au-dessus inversé : bas ajouté, haut retiré, même avec un bord réglé (couleur)', async () => {
  const s = await T.mark({type: 'seg', subtype: 'h-up', content: '', top: 600, left: 300})
  try {
    BorderEditor.open([s])
    T.eq(offs(), ['bottom'], 'segment au-dessus : bas gris')
    side('bottom').click() ; side('top').click()
    T.eq(offs(), ['top'], 'rectangle inversé')
    ok()
    T.ok(drawn(s, 'bottom'), 'bas tracé')
    T.no(drawn(s, 'top'), 'haut retiré')
    T.ok(drawn(s, 'left') && drawn(s, 'right'), 'crochets gardés')
    const w = getComputedStyle(s.obj).borderLeftWidth
    T.eq(getComputedStyle(s.obj).borderBottomWidth, w, 'bas : même épaisseur')
    T.includes(s.data.css, 'with_bottom_border', 'classe d’ajout gardée')
    T.includes(s.data.css, 'no_top_border', 'classe de retrait gardée')
    // Couleur des traits réglée : côtés réglés toujours respectés
    BorderEditor.open([s])
    const val = P().querySelector('input.color-value') ; val.value = '#ff0000' ; val.dispatchEvent(new Event('input'))
    ok()
    T.no(drawn(s, 'top'), 'couleur réglée : haut toujours retiré')
    T.eq(getComputedStyle(s.obj).borderBottomColor, getComputedStyle(s.obj).borderLeftColor, 'bas de la couleur des autres')
    // Menu « Bords » : même mécanisme
    BordersTool.setMenuBordsFor(s)
    T.no(document.querySelector('option[value="add"][data-css="no_bottom_border"]').disabled, 'menu : « Supprimer le bord bas » accessible')
    T.ok(document.querySelector('option[value="remove"][data-css="no_bottom_border"]').disabled, 'menu : « Remettre le bord bas » grisé')
    s.setSide('bottom', false)
    T.no(drawn(s, 'bottom'), 'menu : bas retiré')
    T.no((s.data.css || []).includes('with_bottom_border'), 'menu : classe d’ajout retirée')
    s.setSide('bottom', true)
    // Export SVG : bas, gauche, droite ; pas de haut
    const st = new Stage() ; await st.build() ; st.prepareForSvg() ; st.images = new Map()
    const svg = await st.svgOf(st.content.querySelector(`#${s.obj.id}`))
    st.remove()
    T.eq((svg.match(/<line /g) || []).length, 3, 'export SVG : trois côtés')
  } finally { BorderEditor.close() ; AObjet.remove(s) }
})

T.test('marque à bords sur le contenu (cadre de forme) : côté retiré', async () => {
  const f = await T.mark({type: 'frm', subtype: 'prt', content: 'Partie', top: 800, left: 300})
  try {
    T.eq(f.borderTarget, 'content', 'bords sur le contenu')
    BorderEditor.open([f])
    side('top').click() ; ok()
    T.no(drawn(f, 'top'), 'haut retiré')
    T.ok(drawn(f, 'bottom'), 'bas tracé')
  } finally { BorderEditor.close() ; AObjet.remove(f) }
})

T.test('cadence (sélectionnée ou non) : traits bas et droit seulement, réglages compris (#412)', async () => {
  const cad = await T.mark({type: 'cad', content: 'I', top: 600, left: 400})
  try {
    for ( const sel of [false, true] ) {
      AObjet.deselectAll() ; sel && AObjet.addToSelection(cad)
      const tag = sel ? 'sélectionnée' : 'non sélectionnée'
      T.eq(['top', 'right', 'bottom', 'left'].filter(d => drawn(cad, d)), ['right', 'bottom'], `${tag} : bas et droit`)
      BorderEditor.open([cad])
      T.eq(offs(), ['top', 'left'], `${tag} : rectangle des côtés : haut et gauche absents`)
      BorderEditor.width.value = 7 ; cad.previewBorder({width: 7, intensity: 50, line: 'dashed'})
      ok()
      T.eq(['top', 'right', 'bottom', 'left'].filter(d => drawn(cad, d)), ['right', 'bottom'], `${tag} : réglée, toujours bas et droit`)
      T.eq(getComputedStyle(cad.obj).borderRightWidth, '7px', `${tag} : épaisseur réglée`)
    }
  } finally { BorderEditor.close() ; AObjet.deselectAll() ; AObjet.remove(cad) }
})
