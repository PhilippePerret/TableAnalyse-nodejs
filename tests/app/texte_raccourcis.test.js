// Raccourcis des types de textes : g = Gros, m = Moyen, p = Petit,
// x = Mini ; n = Numéro de mesure (#381)
const { AObjet } = await T.imp('AObjet')
const { TAILLES_TEXTE } = await T.imp('Constants')

const kev = (type, key) => document.body.dispatchEvent(new KeyboardEvent(type, {bubbles: true, cancelable: true, key, code: `Key${key.toUpperCase()}`}))

T.test('raccourcis des types de textes', async () => {
  const sc = k => TAILLES_TEXTE[k].shortcut
  T.eq(['size1', 'size2', 'size3', 'size4', 'mes'].map(sc), ['g', 'm', 'p', 'x', 'n'], 'g, m, p, x, n')
  const all = Object.values(TAILLES_TEXTE).map(d => d.shortcut)
  T.eq(new Set(all).size, all.length, 'aucun doublon')
})

T.test('lettre tapée dans la liste : type de texte choisi', async () => {
  for ( const [key, subtype] of [['g', 'size1'], ['m', 'size2'], ['p', 'size3'], ['x', 'size4']] ) {
    const m = await T.mark({type: 'txt', subtype: 'size1', content: 'Texte', top: 1500, left: 600})
    try {
      m.edit()
      m.editor.btnType.click()
      kev('keydown', key) ; kev('keypress', key) ; kev('keyup', key)
      await T.wait(50)
      T.eq(m.subtype, subtype, `« ${key} » → ${subtype}`)
      m.editor.onClickCancel()
    } finally { AObjet.remove(m) }
  }
})
