// Export : position des numéros de mesure (menu « Numéros », #457, #476,
// cf. Stage#placeMeasures) : sous le système, sous les harmonies, sur le
// système, sur les accords/modulations, positions actuelles, aucune
const { Systeme } = await T.imp('Systeme')
const { AObjet } = await T.imp('AObjet')
const { Stage, Exporter } = await T.imp('Exporter')
const { pref } = await T.imp('Preferences')

T.test('menu « Numéros » du panneau d’export, « Sous les harmonies » par défaut', async () => {
  Exporter.ask()
  try {
    const sel = document.querySelector('#export_measures_position')
    T.ok(sel, 'menu')
    T.eq([...sel.options].map(o => o.textContent), ['Sous le système', 'Sous les harmonies', 'Sur le système', 'Sur les accords/modulations', 'Positions actuelles', 'Aucune'], 'items')
    T.eq(sel.value, 'under_harmonies', 'par défaut')
    T.eq(pref('export_measures_position'), 'under_harmonies', 'préférence par défaut')
    T.eq(sel.closest('.row').querySelector('label').textContent, 'Numéros', 'libellé')
    // Transmis à l'export et mémorisé
    sel.value = 'over_system'
    const exp = Exporter.export
    let got
    Exporter.export = (format, opts) => { got = opts }
    try { document.querySelector('#export_panel button.btn-default').click() } finally { Exporter.export = exp }
    T.eq(got.measuresPosition, 'over_system', 'transmis')
    T.eq(pref('export_measures_position'), 'over_system', 'mémorisé')
  } finally {
    Exporter.remember({export_measures_position: 'under_harmonies'})
    const c = document.querySelector('#export_panel button.btn-close') ; c && c.click()
  }
})

// Système 2 : numéros éloignés sur la table ; harmonie sous le système,
// accord et modulation au-dessus, texte dans la partition
const withStage = async (fn) => {
  const sys = Systeme.all[1]
  const own0 = sys.data.measure_offset, off0 = sys.measureOffset
  const har = await T.mark({type: 'har', content: 'I', top: sys.top + sys.height + 10, left: 500})
  const acc = await T.mark({type: 'acc', content: 'C', top: sys.top - 40, left: 520})
  const mod = await T.mark({type: 'mod', content: 'G', top: sys.top - 90, left: 700})
  const txt = await T.mark({type: 'txt', subtype: 'size2', content: 'dans', top: sys.top + sys.height / 2, left: 600})
  try {
    Systeme.changeMeasureOffsets(() => { sys.data.measure_offset = off0 + 400 })
    await T.wait(100)
    const st = new Stage() ; await st.build()
    try {
      const idx = sys.index
      const nums = () => st.items.filter(i => (i.el.classList.contains('mes') || i.el.classList.contains('measure-line')) && (i.el.dataset.sys == idx || (i.el.id.startsWith('amark-') && (AObjet.get(Number(i.el.id.split('-')[1])) || {}).system === sys)))
      const it = m => st.items.find(i => i.el.id == `amark-${m.id}`)
      const sysItem = () => st.items.find(i => i.el.id == `systeme-${idx}`)
      await fn({st, nums, har: () => it(har), acc: () => it(acc), mod: () => it(mod), txt: () => it(txt), sys: sysItem})
    } finally { st.remove() }
  } finally {
    Systeme.changeMeasureOffsets(() => { null == own0 ? delete sys.data.measure_offset : (sys.data.measure_offset = own0) })
    ;[har, acc, mod, txt].forEach(m => AObjet.remove(m))
  }
}
const top = items => Math.min(...items.map(i => i.top))
const bottom = items => Math.max(...items.map(i => i.bottom))

T.test('sous les harmonies : juste sous l’harmonie', async () => {
  await withStage(async ({st, nums, har}) => {
    T.ok(top(nums()) - har().bottom > 100, `éloignés sur la table (${Math.round(top(nums()) - har().bottom)} px)`)
    st.placeMeasures('under_harmonies')
    const d = top(nums()) - har().bottom
    T.ok(d >= 0 && d <= 12, `juste sous l’harmonie (${Math.round(d)} px)`)
  })
})

T.test('sous le système : à la place des harmonies, qui descendent ; rien au-dessus ne bouge', async () => {
  await withStage(async ({st, nums, har, acc, mod, txt, sys}) => {
    const H = har().top, h0 = har().top, a0 = acc().top, m0 = mod().top, t0 = txt().top, s0 = sys().top
    st.placeMeasures('under_system')
    T.ok(Math.abs(top(nums()) - H) < 1, `numéros à la hauteur du haut de l’harmonie (${Math.round(top(nums()) - H)} px)`)
    T.ok(har().top >= bottom(nums()), `harmonie descendue sous les numéros (${Math.round(har().top - h0)} px)`)
    T.eq([acc().top, mod().top, txt().top, sys().top].map(Math.round), [a0, m0, t0, s0].map(Math.round), 'accord, modulation, texte de la partition, système : immobiles')
  })
})

T.test('sur le système : à la place des accords, qui montent, modulations comprises ; rien au-dessous ne bouge', async () => {
  await withStage(async ({st, nums, har, acc, mod, txt, sys}) => {
    const L = acc().bottom, a0 = acc().top, m0 = mod().top, h0 = har().top, t0 = txt().top, s0 = sys().top
    st.placeMeasures('over_system')
    T.ok(Math.abs(bottom(nums()) - L) < 1, `numéros à la hauteur du bas de l’accord (${Math.round(bottom(nums()) - L)} px)`)
    T.ok(acc().bottom <= top(nums()), `accord monté au-dessus des numéros (${Math.round(acc().top - a0)} px)`)
    T.ok(mod().top < m0, 'modulation montée')
    T.eq([har().top, txt().top, sys().top].map(Math.round), [h0, t0, s0].map(Math.round), 'harmonie, texte de la partition, système : immobiles')
  })
})

T.test('sur les accords/modulations : juste au-dessus ; positions actuelles ; aucune', async () => {
  await withStage(async ({st, nums, acc, mod, sys}) => {
    const t0 = top(nums())
    st.placeMeasures('current')
    T.eq(Math.round(top(nums())), Math.round(t0), 'positions actuelles : rien ne bouge')
    st.placeMeasures('over_chords')
    const d = Math.min(mod().top, acc().top, sys().top) - bottom(nums())
    T.ok(d >= 0 && d <= 12, `juste au-dessus (${Math.round(d)} px)`)
    st.placeMeasures('none')
    T.eq(nums().length, 0, 'aucune : retirés')
  })
})
