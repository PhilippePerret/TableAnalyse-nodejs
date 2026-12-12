// Panneau « Aspect » (#458) : « Distance trait » (motif, segment) ;
// alignement, position et distance sous le curseur de « Texte »,
// libellés discrets ; « dessus » / « dessous » ; boutons à gauche
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const P = () => document.querySelector('#border_editor')

T.test('motif : distance du nom au trait, aperçu, OK, enregistrée', async () => {
  const m = await T.mark({type: 'mot', content: 'OS', top: 600, left: 300})
  try {
    AObjet.deselectAll()
    const b0 = m.contentSpan.getBoundingClientRect().bottom
    BorderEditor.open([m])
    const sub = P().querySelector('div.text-sub')
    T.ok(sub, 'réglages du texte groupés')
    T.eq([...sub.querySelectorAll(':scope > label.sub')].map(l => l.textContent), ['Style', 'Alignement', 'Position', 'Distance trait'], 'libellés')
    const texte = [...P().querySelectorAll('div.rows > div.row')].find(r => r.querySelector('label') && r.querySelector('label').textContent == 'Texte')
    const slider = texte.querySelector('input[type="range"]')
    T.ok(Math.abs(sub.getBoundingClientRect().left - slider.getBoundingClientRect().left) <= 2, 'sous le curseur de « Texte »')
    T.eq(getComputedStyle(sub.querySelector('label.sub')).fontSize, '16px', 'libellés discrets')
    T.ok(sub.textContent.includes('dessus') && sub.textContent.includes('dessous') && !sub.textContent.includes('au-dessus'), '« dessus », « dessous »')
    const rowGap = [...sub.querySelectorAll('div.fields')].pop()
    const field = rowGap.querySelector('input.range-value')
    field.value = '12' ; field.dispatchEvent(new Event('input'))
    T.ok(Math.abs((b0 - m.contentSpan.getBoundingClientRect().bottom) - 12) <= 1, 'aperçu : nom éloigné de 12 px')
    // Boutons à gauche du panneau
    const br = P().querySelector('div.buttons-row')
    T.ok(br.querySelector('button').getBoundingClientRect().left - P().getBoundingClientRect().left < 50, 'boutons à gauche')
    P().querySelector('div.buttons .btn-default').click()
    T.eq(m.data.text_gap, 12, 'enregistrée')
    T.eq(m.obj.style.getPropertyValue('--text-gap'), '12px', 'appliquée')
  } finally { BorderEditor.close() ; AObjet.remove(m) }
})

T.test('segment : distance au trait ; cercle : sans réglage de distance', async () => {
  const s = await T.mark({type: 'seg', subtype: 'h-up', content: 'Légende', top: 600, left: 300})
  const c = await T.mark({type: 'cir', top: 800, left: 300})
  try {
    AObjet.deselectAll()
    const t0 = s.contentSpan.getBoundingClientRect().top
    s.previewTextGap(10) ; s.confirmTextGap()
    T.ok(Math.abs((t0 - s.contentSpan.getBoundingClientRect().top) - 10) <= 1, 'légende éloignée de 10 px')
    BorderEditor.open([c])
    T.no(P().textContent.includes('Distance trait'), 'cercle : pas de distance')
  } finally { BorderEditor.close() ; AObjet.remove(s) ; AObjet.remove(c) }
})
