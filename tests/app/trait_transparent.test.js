// Type de trait « transparent » (#402) : bords, liaisons, textes longs
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { Liaison } = await T.imp('Liaison')
const { LiaisonEditor } = await T.imp('LiaisonEditor')
const { Stage } = await T.imp('Exporter')

const P = () => document.querySelector('#border_editor')
const traitsRow = () => [...P().querySelectorAll('.rows > div.row')].find(r => r.querySelector('label').textContent == 'Traits')

T.test('bords : « Transparent » dans le menu, trait invisible, épaisseur gardée', async () => {
  const mot = await T.mark({type: 'mot', content: 'Invisible', top: 500, left: 300})
  try {
    const w0 = getComputedStyle(mot.obj).borderLeftWidth
    BorderEditor.open([mot])
    const sel = traitsRow().querySelector('select')
    T.eq([...sel.options].map(o => o.textContent), ['Continu', 'Pointillé', 'Transparent'], 'menu')
    sel.value = 'transparent' ; sel.dispatchEvent(new Event('change'))
    P().querySelector('.btn-default').click()
    const cs = getComputedStyle(mot.obj)
    T.eq([cs.borderLeftStyle, cs.borderLeftColor], ['dotted', 'rgba(0, 0, 0, 0.45)'], 'sur la table : pointillé léger (#409)')
    T.eq(cs.borderLeftWidth, w0, 'épaisseur gardée (place du trait)')
    T.eq(mot.data.border.line, 'transparent', 'enregistré')
    mot.rebuild()
    T.eq(getComputedStyle(mot.obj).borderLeftStyle, 'dotted', 'reconstruite')
    const st = new Stage() ; await st.build() ; st.prepareForSvg() ; st.images = new Map()
    const svg = await st.svgOf(st.content.querySelector(`#${mot.obj.id}`))
    st.remove()
    T.no(/<(line|rect|path)[^>]*stroke=/.test(svg), 'export SVG : aucun trait')
    T.includes(svg, '>Invisible<', 'export SVG : texte')
  } finally { BorderEditor.close() ; AObjet.remove(mot) }
})

T.test('liaison : « Transparent » : chemin et flèches invisibles', async () => {
  const a = await T.mark({type: 'txt', subtype: 'size2', content: 'A', top: 800, left: 300})
  const b = await T.mark({type: 'txt', subtype: 'size2', content: 'B', top: 800, left: 700})
  let l
  try {
    AObjet.deselectAll() ; [a, b].forEach(m => AObjet.addToSelection(m))
    l = Liaison.link(AObjet.selection)
    await T.until(() => document.querySelector('#liaison_editor'), 'panneau')
    const sel = document.querySelector('#liaison_editor select#lia-line, #liaison_editor .rows select')
    const row = [...document.querySelectorAll('#liaison_editor .rows > div.row')].find(r => r.querySelector('label').textContent == 'Traits')
    const s = row.querySelector('select')
    T.ok([...s.options].some(o => o.value == 'transparent'), 'option « Transparent »')
    s.value = 'transparent' ; s.dispatchEvent(new Event('change'))
    document.querySelector('#liaison_editor .btn-default').click()
    const path = l.obj.querySelector('path.lia-line')
    T.eq(path.getAttribute('stroke'), 'none', 'chemin invisible')
  } finally { LiaisonEditor.close() ; l && l.remove() ; AObjet.deselectAll() ; [a, b].forEach(m => AObjet.remove(m)) }
})
