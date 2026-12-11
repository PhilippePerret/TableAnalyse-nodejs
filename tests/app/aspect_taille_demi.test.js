// Aspect d'un texte : taille par pas de 0,5 (#453)
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const press = el => { el.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, button: 0})) ; window.dispatchEvent(new PointerEvent('pointerup', {bubbles: true})) }

T.test('« < » et « > » de la taille : ± 0,5 pt', async () => {
  const m = await T.mark({type: 'txt', subtype: 'size2', content: 'Texte', top: 600, left: 300})
  try {
    AObjet.deselectAll() ; AObjet.addToSelection(m)
    BorderEditor.open([m])
    const P = document.querySelector('#border_editor')
    const st = P.querySelector('span.range-stepper')
    const f = st.querySelector('input.range-value'), [minus, plus] = st.querySelectorAll('button.range-step')
    f.value = '12' ; f.dispatchEvent(new Event('input'))
    press(plus)
    T.eq(f.value, '12.5', '> : 12,5')
    press(minus)
    T.eq(f.value, '12', '< : 12')
  } finally { BorderEditor.close() ; AObjet.deselectAll() ; AObjet.remove(m) }
})
