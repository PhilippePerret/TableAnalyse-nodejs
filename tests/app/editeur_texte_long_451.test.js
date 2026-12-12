// Éditeur d'un texte long (#451) : « Variable » avec son champ (jamais
// le libellé seul), « Renoncer » à gauche, champ en taille lisible
const { AObjet } = await T.imp('AObjet')

T.test('texte long : champ « Variable » visible, « Renoncer » à gauche, police du champ 18 px', async () => {
  const m = await T.mark({type: 'txt', subtype: 'long', content: 'Un texte long', top: 600, left: 300})
  try {
    AObjet.deselectAll()
    m.edit()
    const ed = document.querySelector('div.mini_editeur:not(.hidden)')
    const row = ed.querySelector('div.variable-row')
    T.ok(row.querySelector('input.variable').getClientRects().length, 'champ « Variable » visible')
    const foot = ed.querySelector('div.buttons').getBoundingClientRect()
    const cancel = ed.querySelector('button.cancel').getBoundingClientRect(), ok = ed.querySelector('button.ok').getBoundingClientRect()
    T.ok(cancel.left - foot.left < foot.right - cancel.right, '« Renoncer » à gauche')
    T.ok(ok.right > foot.right - 40, '« OK » à droite')
    T.eq(getComputedStyle(ed.querySelector('textarea:not(.short-text)')).fontSize, '18px', 'police du champ : 18 px')
  } finally { const ed = document.querySelector('div.mini_editeur:not(.hidden) button.cancel') ; ed && ed.click() ; AObjet.remove(m) }
})

T.test('texte long : curseur placé loin dans le texte, sa ligne visible dans le champ (#464)', async () => {
  const lines = Array.from({length: 120}, (_, i) => `Ligne ${i + 1}`)
  const m = await T.mark({type: 'txt', subtype: 'long', content: lines.join('\n'), top: 600, left: 300})
  try {
    AObjet.deselectAll()
    const pos = lines.slice(0, 99).join('\n').length + 1
    m.edit({caret: pos})
    const ta = m.editor.textarea
    T.eq([ta.selectionStart, ta.selectionEnd], [pos, pos], 'curseur à sa place')
    T.eq(ta.value.slice(pos, pos + 9), 'Ligne 100', 'devant « Ligne 100 »')
    const lh = parseFloat(getComputedStyle(ta).lineHeight)
    const y = 99 * lh
    T.ok(ta.scrollTop > 0 && y >= ta.scrollTop && y <= ta.scrollTop + ta.clientHeight, `ligne visible (y ${Math.round(y)}, défilement ${Math.round(ta.scrollTop)})`)
  } finally { const ed = document.querySelector('div.mini_editeur:not(.hidden) button.cancel') ; ed && ed.click() ; AObjet.remove(m) }
})
