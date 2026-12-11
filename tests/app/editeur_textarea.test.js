// Champ de saisie des marques : zone de texte de 3 lignes au moins,
// panneau un peu plus large ; Entrée : retour à la ligne ; Cmd + Entrée
// valide (#445)
const { AObjet } = await T.imp('AObjet')

T.test('champ : 3 lignes ; Entrée : retour à la ligne ; Cmd + Entrée valide', async () => {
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
    f.focus() ; f.value = 'Nouveau' ; f.setSelectionRange(7, 7)
    // (Entrée : comportement normal du champ, jamais empêché)
    const evs = ['keydown', 'keypress'].map(type => { const ev = new KeyboardEvent(type, {bubbles: true, cancelable: true, key: 'Enter', code: 'Enter'}) ; f.dispatchEvent(ev) ; return ev })
    T.no(evs.some(ev => ev.defaultPrevented), 'Entrée : retour à la ligne (non empêché)')
    await T.invoke('test:realKey', {key: 'Return'})
    T.ok(ed.getClientRects().length && !ed.classList.contains('hidden'), 'Entrée : pas validé')
    T.eq(m.content, 'Court', 'Entrée : contenu inchangé')
    f.value = 'Nouveau\ntexte'
    await T.invoke('test:realKey', {key: 'Return', cmd: true})
    await T.until(() => m.content == 'Nouveau__RET__texte', 'validé par Cmd + Entrée, retour à la ligne gardé')
  } finally { AObjet.remove(m) }
})

T.test('autres marques (accord, motif) : champ d’une ligne, Entrée valide', async () => {
  for ( const [d, v] of [[{type: 'acc', content: 'C'}, 'G'], [{type: 'mot', content: 'M'}, 'N']] ) {
    const m = await T.mark(Object.assign({top: 600, left: 300}, d))
    try {
      AObjet.deselectAll()
      m.edit()
      const ed = document.querySelector('div.mini_editeur:not(.hidden)')
      T.no(ed.querySelector('textarea.short-text').getClientRects().length, `${d.type} : pas de zone de texte`)
      const f = ed.querySelector('input.main-field')
      T.ok(f.getClientRects().length, `${d.type} : champ d’une ligne`)
      f.focus() ; f.value = v
      await T.invoke('test:realKey', {key: 'Return'})
      await T.until(() => m.content == v, `${d.type} : validé par Entrée`)
    } finally { AObjet.remove(m) }
  }
})
