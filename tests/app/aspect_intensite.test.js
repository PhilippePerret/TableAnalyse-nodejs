// « Aspect » / « Bord/trait » : intensité par défaut = celle du trait
// affiché, jamais 0 quand la préférence d'intensité est vide (#358)
const { AObjet } = await T.imp('AObjet')
const { AMark } = await T.imp('AMark')
const { BorderEditor } = await T.imp('BorderEditor')
const { pref } = await T.imp('Preferences')

const intensityRow = () => [...document.querySelectorAll('#border_editor .rows > *')].find(r => r.textContent.includes('Intensité'))
const shownIntensity = m => {
  const el = m.borderTarget == 'content' ? m.contentSpan : m.obj
  const cs = getComputedStyle(el)
  const side = ['top', 'right', 'bottom', 'left'].find(s => parseFloat(cs.getPropertyValue(`border-${s}-width`)) > 0)
  return AMark.intensityOf(cs.getPropertyValue(`border-${side}-color`))
}

T.test('préférences d’intensité vides : relues vides (pas 0)', async () => {
  for ( const k of ['intensity_emprunt', 'intensity_box', 'intensity_motif', 'intensity_measure'] ) {
    T.eq(pref(k), '', k)
  }
})

T.test('panneau : intensité de départ = celle du trait affiché (#358)', async () => {
  const marks = [
      await T.mark({type: 'emp', content: 'Emp', top: 1200, left: 300})
    , await T.mark({type: 'mot', content: 'Motif', top: 1400, left: 300})
    , await T.mark({type: 'seg', subtype: 'h-up', content: 'a', top: 1600, left: 300})
  ]
  try {
    AObjet.deselectAll()
    for ( const m of marks ) {
      const expected = shownIntensity(m)
      T.ok(expected > 0, `${m.type} : trait visible`)
      T.eq(m.border.intensity, expected, `${m.type} : intensité de la marque`)
      BorderEditor.open([m])
      const field = intensityRow().querySelector('input.range-value')
      T.eq(Number(field.value), expected, `${m.type} : champ « Intensité »`)
      BorderEditor.close()
    }
  } finally { marks.forEach(m => AObjet.remove(m)) }
})
