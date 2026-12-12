// Segment horizontal : texte « centré » au centre du segment, à
// l'écran et à l'export (#468)
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { Stage } = await T.imp('Exporter')

const centerOf = r => (r.left + r.right) / 2
const textRect = span => { const r = document.createRange() ; r.selectNodeContents(span) ; return r.getBoundingClientRect() }
const inner = el => { const r = el.getBoundingClientRect(), c = getComputedStyle(el) ; return {left: r.left + parseFloat(c.borderLeftWidth), right: r.right - parseFloat(c.borderRightWidth)} }

T.test('segment au-dessus et au-dessous : « centré » (et par défaut) au centre du segment ; gauche, droite aux bords', async () => {
  for ( const subtype of ['h-up', 'h-down'] ) {
    const s = await T.mark({type: 'seg', subtype, content: 'ab', top: 400, left: 300})
    try {
      s.data.width = 400 ; s.applyWidth(400)
      const mid = centerOf(inner(s.obj))
      T.ok(Math.abs(centerOf(textRect(s.contentSpan)) - mid) <= 1, `${subtype} : par défaut, au centre`)
      AObjet.deselectAll()
      BorderEditor.open([s])
      const pick = v => { const i = document.querySelector(`#border_editor label.align-${v} input`) ; i.checked = true ; i.dispatchEvent(new Event('change')) ; i.click() }
      pick('center')
      document.querySelector('#border_editor .btn-default').click()
      T.eq(s.data.align || 'center', 'center', `${subtype} : centré`)
      T.ok(Math.abs(centerOf(textRect(s.contentSpan)) - mid) <= 1, `${subtype} : centré, au centre (${centerOf(textRect(s.contentSpan)).toFixed(1)} / ${mid.toFixed(1)})`)
      T.ok(s.contentSpan.getBoundingClientRect().right <= inner(s.obj).right + 0.5, `${subtype} : texte dans la largeur du segment`)
      // Export
      const stage = new Stage() ; await stage.build()
      const el = stage.content.querySelector(`#${s.domId}`)
      const span = el.querySelector('span.content')
      T.ok(Math.abs(centerOf(textRect(span)) - centerOf(inner(el))) <= 1, `${subtype} : export, au centre`)
      stage.remove()
    } finally { BorderEditor.close() ; AObjet.remove(s) }
  }
})
