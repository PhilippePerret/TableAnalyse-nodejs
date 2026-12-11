// Couleurs des préférences en « Version couleur » : appliquées aux marques
// de chaque type, motifs compris (#436) ; intensité des traits (section
// « Traits ») : module la couleur du trait
const { AObjet } = await T.imp('AObjet')
const { AMark } = await T.imp('AMark')
const { Preferences } = await T.imp('Preferences')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { Current } = await T.imp('Current')
const { grayHex } = await T.imp('Analyse')

// Couleur css (rgb) de l'hexadécimal +hex+
const rgb = hex => { const h = String(hex).replace(/^#/, '') ; return `rgb(${[0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).join(', ')})` }
// Couleur du trait affiché de la marque +m+ (côté tracé)
const lineColor = m => {
  const el = m.borderTarget == 'content' ? m.contentSpan : m.obj
  const cs = getComputedStyle(el)
  const side = ['top', 'right', 'bottom', 'left'].find(d => parseFloat(cs.getPropertyValue(`border-${d}-width`)) > 0)
  return side && cs.getPropertyValue(`border-${side}-color`)
}
const textColor = m => getComputedStyle(m.contentSpan).color

// [préférence de couleur, marque, préférence d'intensité ou null]
const COLORED = [
    ['color_cellule',       {type: 'bbx', subtype: 'cel', content: 'C'},  'intensity_cellule']
  , ['color_cellule',       {type: 'mot', content: 'M'},                  'intensity_motif']
  , ['color_segments',      {type: 'seg', subtype: 'h-up', content: 'S'}, 'intensity_segment']
  , ['color_emprunts',      {type: 'emp', content: 'E'},                  'intensity_emprunt']
  , ['color_mark_parties',  {type: 'bbx', subtype: 'prt', content: 'P'},  'intensity_form']
  , ['color_mark_sections', {type: 'bbx', subtype: 'sec', content: 'S'},  'intensity_form']
  , ['color_accords',       {type: 'acc', content: 'C'},                  null]
  , ['color_harmonie',      {type: 'har', content: 'I'},                  null]
  , ['color_modulations',   {type: 'mod', content: 'G'},                  null]
]

const withColorMode = async (on, fn) => {
  const was = Current.analyse.colorMode
  Current.analyse.toggleModeColor(on)
  try { await fn() } finally { Current.analyse.toggleModeColor(was) }
}

T.test('« Version couleur » : couleur des préférences sur chaque type de marque, motifs compris (#436)', async () => {
  const marks = []
  await withColorMode(true, async () => {
    try {
      let left = 200
      for ( const [key, d, ikey] of COLORED ) {
        const m = await T.mark(Object.assign({top: 700, left}, d)) ; left += 140
        marks.push(m)
        AObjet.deselectAll()
        const c = rgb(Preferences.get(key))
        T.eq(textColor(m), c, `${d.type}${d.subtype ? '.' + d.subtype : ''} : texte de la couleur ${key}`)
        // (marques à traits : ceux de la couleur)
        ikey && T.eq(lineColor(m), c, `${d.type}${d.subtype ? '.' + d.subtype : ''} : trait de la couleur ${key}`)
      }
    } finally { marks.forEach(m => AObjet.remove(m)) }
  })
})

T.test('intensité réglée dans le panneau : module la couleur du trait, en couleur et en noir et blanc (#436)', async () => {
  const marks = [], olds = {}
  PreferencesPanel.isBuilt || PreferencesPanel.build()
  PreferencesPanel.panneau.isOpened || PreferencesPanel.toggle()
  try {
    await T.until(() => document.querySelector('#pref-intensity_motif'), 'panneau')
    let left = 200
    for ( const [key, d, ikey] of COLORED.filter(c => c[2]) ) {
      const m = await T.mark(Object.assign({top: 700, left}, d)) ; left += 140
      marks.push([m, key, ikey, d])
    }
    AObjet.deselectAll()
    for ( const [, , ikey] of marks ) {
      if ( ikey in olds ) continue
      olds[ikey] = Preferences.get(ikey)
      const f = document.querySelector(`#pref-${ikey}`)
      f.value = '40' ; f.dispatchEvent(new Event('input')) ; f.dispatchEvent(new Event('change'))
    }
    await T.wait(50)
    for ( const on of [true, false] ) {
      await withColorMode(on, async () => {
        for ( const [m, key, , d] of marks ) {
          const hex = on ? Preferences.get(key) : grayHex(Preferences.get(key))
          T.eq(lineColor(m), AMark.colorAt(`#${String(hex).replace(/^#/, '')}`, 40), `${on ? 'couleur' : 'noir et blanc'}, ${d.type}${d.subtype ? '.' + d.subtype : ''} : trait à 40 % de ${key}`)
          T.eq(textColor(m), rgb(hex), `${on ? 'couleur' : 'noir et blanc'}, ${d.type}${d.subtype ? '.' + d.subtype : ''} : texte de la couleur pleine`)
        }
      })
    }
  } finally {
    PreferencesPanel.panneau.isOpened && PreferencesPanel.toggle()
    Object.entries(olds).forEach(([k, v]) => { Preferences.set(k, v) ; Preferences.saveData(k, v) })
    PreferencesPanel.updateStylesInHead()
    marks.forEach(([m]) => AObjet.remove(m))
  }
})
