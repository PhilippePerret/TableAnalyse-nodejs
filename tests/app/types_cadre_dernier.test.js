// Panneau des types de marque : « Cadre » en dernier (#462)
const { AMark_Editor } = await T.imp('AMark_Editor')

T.test('« Cadre » en dernier, les autres dans leur ordre', async () => {
  const { AMARQUES_TYPES } = await T.imp('Constants')
  const ed = new AMark_Editor({event: {pageX: 0, pageY: 0}, onReleaseMethod: () => {}})
  const values = ed.paramsGetterOfType.values.map(v => v.value)
  T.eq(values[values.length - 1], 'bbx', 'Cadre en dernier')
  T.eq(values.slice(0, -1), Object.keys(AMARQUES_TYPES).filter(k => k != 'bbx'), 'les autres dans l’ordre')
})
