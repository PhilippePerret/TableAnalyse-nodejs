// Champ de saisie des marques : zone de texte de 3 lignes au moins,
// panneau un peu plus large ; Entrée valide, sans retour à la ligne (#445)
const { AObjet } = await T.imp('AObjet')

T.test('champ : 3 lignes, Entrée valide sans retour à la ligne', async () => {
  const m = await T.mark({type: 'txt', subtype: 'size2', content: 'Court', top: 600, left: 300})
  try {
    AObjet.deselectAll()
    m.edit()
    const ed = document.querySelector('div.mini_editeur:not(.hidden)')
    T.ok(ed, 'éditeur ouvert')
    const f = ed.querySelector('textarea.short-text')
    T.ok(f && f.getClientRects().length, 'zone de texte')
    T.ok(Number(f.rows) >= 3, '3 lignes au moins')
    T.ok(ed.getBoundingClientRect().width >= 470 / 1, `panneau élargi (${Math.round(ed.getBoundingClientRect().width)})`)
    f.focus() ; f.value = 'Nouveau texte'
    await T.invoke('test:realKey', {key: 'Return'})
    await T.until(() => m.content == 'Nouveau texte', 'validé par Entrée')
    T.no(m.content.includes('\n'), 'sans retour à la ligne')
  } finally { AObjet.remove(m) }
})
