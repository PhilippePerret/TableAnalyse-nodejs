// Texte long : largeur par défaut au plus la moitié des systèmes (#471) ;
// une seule colonne par défaut (#472)
const { AMark } = await T.imp('AMark')
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { Preferences } = await T.imp('Preferences')
const { Stage } = await T.imp('Exporter')
const ed = () => document.querySelector('div.mini_editeur:not(.hidden)')
const pickLong = async () => {
  await T.until(() => document.querySelector('div.container_getter_in_list:not(.hidden) li[value="long"]'), 'liste des textes')
  const li = [...document.querySelectorAll('div.container_getter_in_list:not(.hidden) li[value="long"]')].pop()
  T.mouse(li, 'mousedown') ; T.mouse(li, 'mouseup') ; li.click()
  await T.until(() => ed(), 'éditeur')
}
const cw = el => parseFloat(getComputedStyle(el).width)
const LONG = 'Un texte long de démonstration assez long pour voir sa largeur sur la table, et encore un peu plus de texte pour remplir. '.repeat(4)

T.test('texte long : largeur par défaut au plus la moitié des systèmes, une colonne ; largeur réglée libre ; export', async () => {
  const half = Math.round(Number(Preferences.get('systeme_width')) / 2)
  const m = await T.mark({type: 'txt', subtype: 'long', content: LONG, top: 300, left: 300})
  const short = await T.mark({type: 'txt', subtype: 'long', content: 'Court', top: 700, left: 300})
  try {
    T.ok(Math.abs(cw(m.obj) - half) <= 1, `long : moitié des systèmes (${Math.round(cw(m.obj))} / ${half})`)
    T.ok(cw(short.obj) < half, 'court : sa largeur naturelle')
    T.eq(getComputedStyle(m.contentSpan).columnCount, 'auto', 'une seule colonne')
    T.eq(Number(Preferences.get('long_text_columns')), 1, 'préférence : 1 colonne')
    m.memoriseTailleAvantResize(true) ; m.data.width = half + 300 ; m.applyWidth(half + 300)
    T.ok(Math.abs(cw(m.obj) - (half + 300)) <= 1, `largeur réglée : au-delà de la moitié (${cw(m.obj)})`)
    m.data.width = null ; delete m.data.width ; m.applyTextLayout()
    const stage = new Stage() ; await stage.build()
    const el = stage.content.querySelector(`#${m.domId}`)
    T.ok(Math.abs(cw(el) - half) <= 1, `export : même largeur (${cw(el)})`)
    stage.remove()
  } finally { AObjet.remove(m) ; AObjet.remove(short) }
})
