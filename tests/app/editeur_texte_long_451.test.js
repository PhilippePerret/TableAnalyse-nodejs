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
