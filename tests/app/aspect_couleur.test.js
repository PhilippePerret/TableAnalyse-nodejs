// « Aspect » : couleur du texte et/ou des traits (sélecteur, valeur, cases
// « texte » et « traits ») (#366)
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { AnalyseSaver } = await T.imp('AnalyseSaver')
const { Stage } = await T.imp('Exporter')

const RED = 'rgb(255, 0, 0)', BLUE = 'rgb(0, 0, 255)'
const colorRow = () => { const p = document.querySelector('#border_editor input.color-picker') ; return p && p.closest('.row') }
const box = key => document.querySelector(`#border_editor input.color-${key}`)
const setValue = v => { const f = document.querySelector('#border_editor input.color-value') ; f.value = v ; f.dispatchEvent(new Event('input')) }
const setPicker = v => { const f = document.querySelector('#border_editor input.color-picker') ; f.value = v ; f.dispatchEvent(new Event('input')) }
const toggle = key => { const b = box(key) ; b.checked = !b.checked ; b.dispatchEvent(new Event('change')) }
const ok = () => document.querySelector('#border_editor .btn-default').click()
const textColor = m => getComputedStyle(m.contentSpan).color
const strokeColor = m => {
  const cs = getComputedStyle(m.borderTarget == 'content' ? m.contentSpan : m.obj)
  const side = ['top', 'right', 'bottom', 'left'].find(s => parseFloat(cs.getPropertyValue(`border-${s}-width`)) > 0)
  return cs.getPropertyValue(`border-${side}-color`)
}
const exportSvg = async () => {
  const opts = {mode: 'book', width: 210, height: 297, margin: 10, gap: 20}
  const stage = new Stage()
  await stage.build() ; stage.respace(opts) ; stage.colors = true
  const svg = (await stage.svgPages(stage.layout(opts))).join('')
  stage.remove()
  return svg
}

T.test('rangée « Couleur » : sélecteur, valeur, cases selon la marque (#366)', async () => {
  const mot = await T.mark({type: 'mot', content: 'MotifC', top: 400, left: 300})
  const txt = await T.mark({type: 'txt', content: 'TexteC', top: 700, left: 300})
  const cir = await T.mark({type: 'cir', content: '', top: 1000, left: 300})
  try {
    AObjet.deselectAll()
    BorderEditor.open([mot])
    T.ok(colorRow(), 'motif : rangée « Couleur »')
    T.ok(colorRow().querySelector('input[type="color"]'), 'sélecteur')
    T.ok(colorRow().querySelector('input.color-value'), 'champ de valeur')
    T.eq([...colorRow().querySelectorAll('label.color-choice')].map(l => l.textContent), ['texte', 'traits'], 'cases « texte » et « traits »')
    const order = [...colorRow().querySelector('.fields').children].map(e => e.className)
    T.eq(order, ['color-picker', 'color-value', 'color-choice', 'color-choice'], 'cases après le sélecteur et la valeur (charte, #390)')
    BorderEditor.close()
    BorderEditor.open([txt])
    T.eq([...colorRow().querySelectorAll('label.color-choice')].map(l => l.textContent), ['texte', 'bords'], 'texte : cases « texte » et « bords » (#390)')
    BorderEditor.close()
    BorderEditor.open([cir])
    T.eq([...colorRow().querySelectorAll('label.color-choice')].map(l => l.textContent), ['traits'], 'cercle : case « traits » seule')
    BorderEditor.close()
  } finally { BorderEditor.close() ; [mot, txt, cir].forEach(m => AObjet.remove(m)) }
})

T.test('motif : aperçu, Renoncer, OK, cases, enregistrement, export, Valeur par défaut (#366)', async () => {
  const mot = await T.mark({type: 'mot', content: 'MotifRouge', top: 400, left: 300})
  try {
    AObjet.deselectAll()
    const text0 = textColor(mot), stroke0 = strokeColor(mot)
    BorderEditor.open([mot])
    T.ok(box('text').checked && box('stroke').checked, 'cases cochées par défaut')
    setValue('#ff0000')
    T.eq([textColor(mot), strokeColor(mot)], [RED, RED], 'aperçu : texte et traits rouges')
    BorderEditor.close()
    T.eq([textColor(mot), strokeColor(mot)], [text0, stroke0], 'Renoncer : couleurs reprises')
    BorderEditor.open([mot])
    setPicker('#ff0000')
    T.eq(document.querySelector('#border_editor input.color-value').value, '#ff0000', 'valeur suit le sélecteur')
    ok()
    T.eq([textColor(mot), strokeColor(mot)], [RED, RED], 'OK : gardées')
    T.eq([mot.data.text_color, mot.data.border && mot.data.border.color], ['#ff0000', '#ff0000'], 'dans les données')
    await AnalyseSaver.save()
    const yaml = await T.readFile('analyse_tags.yaml')
    T.includes(yaml, 'text_color:', 'couleur du texte enregistrée')
    mot.rebuild()
    T.eq([textColor(mot), strokeColor(mot)], [RED, RED], 'reconstruite (réouverture)')
    const svg = await exportSvg()
    const m = svg.match(/<text[^>]*>(?:<[^>]+>)*MotifRouge/)
    T.ok(m && /fill="#ff0000"/i.test(m[0]), `texte rouge dans l’export (${m && m[0]})`)
    // Réouverture : cases d'après les couleurs réglées ; « texte » décoché
    BorderEditor.open([mot])
    T.ok(box('text').checked && box('stroke').checked, 'cases d’après les réglages')
    toggle('text')
    T.eq([textColor(mot), strokeColor(mot)], [text0, RED], 'texte décoché : texte d’origine, traits rouges')
    ok()
    T.no('text_color' in mot.data, 'couleur du texte retirée')
    T.eq(mot.data.border.color, '#ff0000', 'couleur des traits gardée')
    // Valeur par défaut
    BorderEditor.open([mot])
    T.ok(!box('text').checked && box('stroke').checked, 'seule « traits » cochée')
    ;[...document.querySelectorAll('#border_editor button')].find(b => b.textContent == 'Valeurs par défaut').click()
    ok()
    T.eq([textColor(mot), strokeColor(mot)], [text0, stroke0], 'Valeur par défaut : couleurs d’origine')
    T.no(mot.data.border && 'color' in mot.data.border, 'couleur des traits retirée')
  } finally { BorderEditor.close() ; AObjet.remove(mot) }
})

T.test('texte : couleur du texte, valeur #rrggbb seulement (#366)', async () => {
  const txt = await T.mark({type: 'txt', content: 'TexteBleu', top: 700, left: 300})
  try {
    AObjet.deselectAll()
    BorderEditor.open([txt])
    const color0 = textColor(txt)
    setValue('#00f') ; setValue('0000ff')
    T.eq(textColor(txt), color0, 'valeurs courte et sans « # » ignorées')
    setValue('#0000FF')
    T.eq(textColor(txt), BLUE, 'aperçu bleu')
    T.eq(document.querySelector('#border_editor input.color-picker').value, '#0000ff', 'sélecteur suit la valeur')
    ok()
    T.eq(txt.data.text_color, '#0000ff', 'dans les données')
    const svg = await exportSvg()
    const m = svg.match(/<text[^>]*>(?:<[^>]+>)*TexteBleu/)
    T.ok(m && /fill="#0000ff"/i.test(m[0]), `texte bleu dans l’export (${m && m[0]})`)
  } finally { BorderEditor.close() ; AObjet.remove(txt) }
})

T.test('cadre sur le contenu : couleur du texte seule, bord inchangé (#366)', async () => {
  const note = await T.mark({type: 'not', content: 'N1', top: 1300, left: 300})
  try {
    AObjet.deselectAll()
    T.eq(note.borderTarget, 'content', 'bord porté par le contenu')
    const stroke0 = strokeColor(note)
    BorderEditor.open([note])
    toggle('stroke')
    setValue('#ff0000')
    T.eq(textColor(note), RED, 'texte rouge')
    T.eq(strokeColor(note), stroke0, 'bord inchangé')
    ok()
  } finally { BorderEditor.close() ; AObjet.remove(note) }
})

T.test('intensité : éclaircit la couleur des traits et du texte (#366)', async () => {
  const mot = await T.mark({type: 'mot', content: 'MotifPale', top: 400, left: 300})
  const txt = await T.mark({type: 'txt', content: 'TextePale', top: 700, left: 300})
  const setRange = v => { const f = [...document.querySelectorAll('#border_editor .rows > *')].findLast(r => r.textContent.includes('Intensité')).querySelector('input.range-value') ; f.value = String(v) ; f.dispatchEvent(new Event('input')) }
  try {
    AObjet.deselectAll()
    BorderEditor.open([mot])
    setValue('#ff0000')
    setRange(100)
    T.eq(strokeColor(mot), RED, 'intensité 100 : couleur même')
    setRange(50)
    T.eq(strokeColor(mot), 'rgb(255, 128, 128)', 'intensité 50 : traits éclaircis')
    ok()
    T.eq(strokeColor(mot), 'rgb(255, 128, 128)', 'OK : gardée')
    BorderEditor.open([txt])
    setValue('#0000ff')
    setRange(0)
    T.eq(textColor(txt), 'rgb(255, 255, 255)', 'intensité 0 : texte blanc')
    setRange(50)
    T.eq(textColor(txt), 'rgb(128, 128, 255)', 'intensité 50 : texte éclairci')
    ok()
    const svg = await exportSvg()
    const m = svg.match(/<text[^>]*>(?:<[^>]+>)*TextePale/)
    T.ok(m && /fill="#8080ff"/i.test(m[0]), `texte éclairci dans l’export (${m && m[0]})`)
  } finally { BorderEditor.close() ; [mot, txt].forEach(m => AObjet.remove(m)) }
})
