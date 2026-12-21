// Marques de style des textes longs aussi dans les autres textes (#519) :
// code (« `…` »), indice (« ~…~ »), surligné (« ##…## », « #…# »), style
// nommé (« {.char}#…# »)
const { AObjet } = await T.imp('AObjet')

T.test('texte moyen : code, indice, surligné, style nommé', async () => {
  const m = await T.mark({type: 'txt', subtype: 'size2', content: 'Voir `code` et H~2~O, ##ici## et #là#, {.rouge}#mot#', top: 600, left: 300})
  try {
    const h = m.contentSpan.innerHTML
    T.includes(h, '<code>code</code>', 'code')
    T.includes(h, 'H<sub>2</sub>O', 'indice')
    T.includes(h, '<mark>ici</mark>', 'surligné ##…##')
    T.includes(h, '<mark>là</mark>', 'surligné #…#')
    T.includes(h, '<span class="rouge">mot</span>', 'style nommé')
    T.no(h.includes('`'), 'sans backticks')
  } finally { AObjet.remove(m) }
})

T.test('texte moyen : dièses des notes et renvois laissés tels quels', async () => {
  const m = await T.mark({type: 'txt', subtype: 'size2', content: 'Fa# et Do# ; mes. #3 et #4', top: 700, left: 300})
  try {
    T.no(m.contentSpan.innerHTML.includes('<mark>'), 'aucun surligné')
  } finally { AObjet.remove(m) }
})

T.test('texte long : « ##surligné## »', async () => {
  const m = await T.mark({type: 'txt', subtype: 'long', content: 'Un ##passage## et `code`.', top: 800, left: 300, width: 400})
  try {
    T.includes(m.contentSpan.innerHTML, '<mark>passage</mark>', 'surligné')
    T.includes(m.contentSpan.innerHTML, '<code>code</code>', 'code')
  } finally { AObjet.remove(m) }
})
