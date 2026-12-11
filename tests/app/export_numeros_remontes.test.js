// Export : numéros de mesure remontés sous le système, ses harmonies,
// cadences et pédales (case cochée par défaut, #457)
const { Systeme } = await T.imp('Systeme')
const { AObjet } = await T.imp('AObjet')
const { Stage, Exporter } = await T.imp('Exporter')
const { pref } = await T.imp('Preferences')

T.test('case du panneau d’export, cochée par défaut', async () => {
  Exporter.ask()
  try {
    const box = document.querySelector('#export_raise_measures')
    T.ok(box, 'case')
    T.ok(box.checked, 'cochée par défaut')
    T.eq(document.querySelector('label[for="export_raise_measures"]').textContent, 'Sous les harmonies', 'libellé (section « Numéros de mesure », #460)')
    T.eq(pref('export_raise_measures'), true, 'préférence par défaut')
  } finally { const c = document.querySelector('#export_panel button.btn-close') ; c && c.click() }
})

T.test('numéros éloignés sur la table : juste sous l’harmonie à l’export', async () => {
  const sys = Systeme.all[1]
  const own0 = sys.data.measure_offset, off0 = sys.measureOffset
  const har = await T.mark({type: 'har', content: 'I', top: sys.top + sys.height + 10, left: 500})
  try {
    Systeme.changeMeasureOffsets(() => { sys.data.measure_offset = off0 + 400 })
    await T.wait(100)
    const st = new Stage() ; await st.build()
    try {
      const idx = sys.index
      const nums = () => st.items.filter(i => (i.el.classList.contains('mes') || i.el.classList.contains('measure-line')) && (i.el.dataset.sys == idx || (i.el.id.startsWith('amark-') && (AObjet.get(Number(i.el.id.split('-')[1])) || {}).system === sys)))
      const harItem = () => st.items.find(i => i.el.id == `amark-${har.id}`)
      const before = Math.min(...nums().map(i => i.top))
      T.ok(before - harItem().bottom > 100, `éloignés sur la table (${Math.round(before - harItem().bottom)} px)`)
      st.raiseMeasures()
      const after = Math.min(...nums().map(i => i.top))
      T.ok(after - harItem().bottom >= 0 && after - harItem().bottom <= 12, `juste sous l’harmonie (${Math.round(after - harItem().bottom)} px)`)
    } finally { st.remove() }
  } finally { Systeme.changeMeasureOffsets(() => { null == own0 ? delete sys.data.measure_offset : (sys.data.measure_offset = own0) }) ; AObjet.remove(har) }
})
