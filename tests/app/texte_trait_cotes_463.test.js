// Texte (Aspect…) : le trait réglé (type, épaisseur) ne trace que les
// côtés choisis ; aucun côté choisi, aucun filet, même après
// réouverture (#463)
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { Stage } = await T.imp('Exporter')

const widths = m => { const c = getComputedStyle(m.contentSpan) ; return ['Top', 'Right', 'Bottom', 'Left'].map(s => parseFloat(c[`border${s}Width`])) }
const drawn = m => { const c = getComputedStyle(m.contentSpan) ; return ['Top', 'Right', 'Bottom', 'Left'].filter(s => parseFloat(c[`border${s}Width`]) > 0 && c[`border${s}Style`] != 'none' && !/rgba\(0, 0, 0, 0\)|transparent/.test(c[`border${s}Color`])).map(s => s.toLowerCase()) }

T.test('texte long en colonnes, pleine largeur : épaisseur réglée sans côté choisi → aucun filet, à l’écran, à la réouverture et à l’export', async () => {
  const long = await T.mark({type: 'txt', subtype: 'long', content: 'Texte en colonnes assez long pour remplir trois colonnes sur la table, et un peu plus.', top: 300, left: 300, columns: 3, gutter: 40, full_width: true})
  let again
  try {
    T.eq(long.sides, {top: false, right: false, bottom: false, left: false}, 'aucun côté choisi')
    BorderEditor.open([long])
    const row = [...document.querySelectorAll('#border_editor .rows > div.row')].find(r => r.querySelector('label') && r.querySelector('label').textContent == 'Épaisseur')
    const w = row.querySelector('input.range-value')
    w.value = '2' ; w.dispatchEvent(new Event('input'))
    T.eq(drawn(long), [], 'épaisseur 2 : aucun filet (aperçu)')
    document.querySelector('#border_editor .btn-default').click()
    T.eq(long.data.border && Number(long.data.border.width), 2, 'épaisseur enregistrée')
    T.eq(drawn(long), [], 'OK : aucun filet')
    T.eq(widths(long), [0, 0, 0, 0], 'aucune épaisseur de bord')
    // Réouverture (marque reconstruite depuis ses données)
    const data = JSON.parse(JSON.stringify(long.data)) ; delete data.id
    AObjet.remove(long)
    again = await T.mark(Object.assign(data, {top: 300, left: 300}))
    T.eq(drawn(again), [], 'reconstruit : aucun filet')
    const stage = new Stage() ; await stage.build()
    const el = [...stage.content.querySelectorAll('div.amark.txt.long span.content')].find(s => s.textContent.startsWith('Texte en colonnes'))
    const c = getComputedStyle(el)
    T.eq(['Top', 'Right', 'Bottom', 'Left'].map(s => parseFloat(c[`border${s}Width`])), [0, 0, 0, 0], 'export : aucun filet')
    stage.remove()
    // Côté choisi : seulement lui, à l'épaisseur réglée
    again.setSide('top', true)
    T.eq(drawn(again), ['top'], 'haut choisi : seul tracé')
    T.eq(widths(again)[0], 2, 'à l’épaisseur réglée')
  } finally { BorderEditor.close() ; AObjet.remove(long) ; again && AObjet.remove(again) }
})
