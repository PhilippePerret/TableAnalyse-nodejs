// « Aspect » d'un texte : taille et intensité du texte en plus de
// l'alignement (#360)
const { AObjet } = await T.imp('AObjet')
const { AMark } = await T.imp('AMark')
const { BorderEditor } = await T.imp('BorderEditor')
const { AnalyseSaver } = await T.imp('AnalyseSaver')
const { Stage } = await T.imp('Exporter')

const rowOf = label => [...document.querySelectorAll('#border_editor .rows > *')].find(r => r.querySelector('label') && r.querySelector('label').textContent == label)
const setRange = (label, v) => { const f = rowOf(label).querySelector('input.range-value') ; f.value = String(v) ; f.dispatchEvent(new Event('input')) }
const fieldValue = label => Number(rowOf(label).querySelector('input.range-value').value)
const fontPx = m => Math.round(parseFloat(getComputedStyle(m.contentSpan).fontSize))
const colorInt = m => AMark.intensityOf(getComputedStyle(m.contentSpan).color)
const ok = () => document.querySelector('#border_editor .btn-default').click()

T.test('Aspect d’un texte : rangées Texte, Intensité, Alignement ; valeurs de départ (#360)', async () => {
  const txt = await T.mark({type: 'txt', content: 'TexteAspect', top: 400, left: 300})
  try {
    AObjet.deselectAll()
    BorderEditor.open([txt])
    const labels = [...document.querySelectorAll('#border_editor .rows > *')].map(r => r.querySelector('label') && r.querySelector('label').textContent)
    T.ok(labels.includes('Texte'), 'rangée « Texte » (taille)')
    T.ok(labels.includes('Intensité'), 'rangée « Intensité »')
    T.ok(labels.includes('Alignement'), 'rangée « Alignement »')
    T.eq(fieldValue('Texte'), fontPx(txt), 'taille de départ : taille affichée')
    T.eq(fieldValue('Intensité'), colorInt(txt), 'intensité de départ : celle du texte affiché')
    T.ok(fieldValue('Intensité') > 0, 'intensité de départ non nulle')
  } finally { BorderEditor.close() ; AObjet.remove(txt) }
})

T.test('taille et intensité : aperçu, Renoncer, OK, Valeur par défaut, enregistrement, export (#360)', async () => {
  const txt = await T.mark({type: 'txt', content: 'TexteGris', top: 400, left: 300})
  try {
    AObjet.deselectAll()
    const size0 = fontPx(txt), int0 = colorInt(txt)
    BorderEditor.open([txt])
    setRange('Texte', 40) ; setRange('Intensité', 30)
    T.eq(fontPx(txt), 40, 'aperçu taille')
    T.eq(colorInt(txt), 30, 'aperçu intensité')
    BorderEditor.close()
    T.eq([fontPx(txt), colorInt(txt)], [size0, int0], 'Renoncer : texte repris')
    BorderEditor.open([txt])
    setRange('Texte', 40) ; setRange('Intensité', 30)
    ok()
    T.eq([fontPx(txt), colorInt(txt)], [40, 30], 'OK : gardés')
    T.eq([txt.data.text_size, txt.data.text_intensity], [40, 30], 'dans les données')
    await AnalyseSaver.save()
    const yaml = await T.readFile('analyse_tags.yaml')
    T.includes(yaml, 'text_intensity: 30', 'intensité enregistrée')
    txt.rebuild()
    T.eq([fontPx(txt), colorInt(txt)], [40, 30], 'reconstruite (réouverture)')
    const opts = {mode: 'book', width: 210, height: 297, margin: 10, gap: 20}
    const stage = new Stage()
    await stage.build() ; stage.respace(opts)
    const svg = (await stage.svgPages(stage.layout(opts))).join('')
    stage.remove()
    const m = svg.match(/<text[^>]*>(?:<[^>]+>)*TexteGris/)
    T.ok(m, 'texte dans l’export SVG')
    T.ok(m && /font-size="40(\.0+)?"/.test(m[0]), `taille dans l’export (${m && m[0]})`)
    T.ok(m && /fill="(rgb\(179, 179, 179\)|#b3b3b3|hsl\(0 0% 70%\))"/i.test(m[0]), `intensité dans l’export (${m && m[0]})`)
    // Valeur par défaut
    BorderEditor.open([txt])
    ;[...document.querySelectorAll('#border_editor button')].find(b => b.textContent == 'Valeur par défaut').click()
    ok()
    T.eq([fontPx(txt), colorInt(txt)], [size0, int0], 'Valeur par défaut : texte d’origine')
    T.no('text_intensity' in txt.data, 'intensité retirée des données')
  } finally { BorderEditor.close() ; AObjet.remove(txt) }
})
