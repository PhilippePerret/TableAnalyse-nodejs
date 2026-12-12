// Extrait : trait réglable (« Aspect… »), légende (assembleur) réglable
// comme le texte des autres marques ; « Style » (italique, gras,
// souligné) dans tout panneau « Aspect » à texte (#469)
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { AnalyseSaver } = await T.imp('AnalyseSaver')
const { Stage } = await T.imp('Exporter')
const { AMARQUES_TYPES } = await T.imp('Constants')

const P = () => document.querySelector('#border_editor')
const rowOf = label => [...P().querySelectorAll('.rows > div.row')].find(r => r.querySelector(':scope > label') && r.querySelector(':scope > label').textContent == label)
const ok = () => P().querySelector('.buttons .btn-default').click()
const styleBox = k => P().querySelector(`input.text-style-${k}`)
const check = (input, on) => { input.checked = on ; input.dispatchEvent(new Event('change')) }
const drawn = el => { const c = getComputedStyle(el) ; return ['Top', 'Right', 'Bottom', 'Left'].filter(s => parseFloat(c[`border${s}Width`]) > 0 && c[`border${s}Style`] != 'none' && !/rgba\(0, 0, 0, 0\)|transparent/.test(c[`border${s}Color`])).map(s => s.toLowerCase()) }

async function makeExtract(){
  const m = await T.mark({type: 'ext', content: '2-3', top: 1100, left: 300})
  await T.until(() => document.querySelector('#ext_composer_panel'), 'assembleur ouvert')
  const panel = document.querySelector('#ext_composer_panel')
  await T.until(() => panel.querySelectorAll('.ext-layer div').length, 'morceaux affichés')
  return {m, panel}
}

T.test('assembleur : champ « Légende » ; légende sous l’extrait, centrée', async () => {
  const {m, panel} = await makeExtract()
  try {
    const field = panel.querySelector('#ext_legend')
    T.ok(field, 'champ « Légende »')
    T.eq(panel.querySelector('label[for="ext_legend"]').textContent, 'Légende', 'libellé')
    field.value = 'Thème principal'
    panel.querySelector('.buttons .btn-default').click()
    await T.until(() => m.data.file, 'image assemblée', 10000)
    await T.until(() => m.img.naturalWidth > 0, 'image affichée')
    T.eq(m.data.legend, 'Thème principal', 'légende enregistrée')
    const lg = m.obj.querySelector('span.ext-legend')
    T.eq(lg.textContent, 'Thème principal', 'légende affichée')
    const o = m.obj.getBoundingClientRect(), r = lg.getBoundingClientRect()
    T.ok(r.top >= o.bottom, 'au-dessous de l’extrait')
    const rg = document.createRange() ; rg.selectNodeContents(lg) ; const tx = rg.getBoundingClientRect()
    T.ok(Math.abs((tx.left + tx.right) / 2 - (o.left + o.right) / 2) <= 2, 'centrée')
    await AnalyseSaver.save()
    T.includes(await T.readFile('analyse_tags.yaml'), 'legend: Thème principal', 'dans les données')
  } finally { AObjet.remove(m) }
})

T.test('extrait : « Aspect… » ; trait sur les côtés choisis, légende (taille, style, alignement, position, couleur), à l’export', async () => {
  const {m, panel} = await makeExtract()
  try {
    panel.querySelector('#ext_legend').value = 'Légende'
    panel.querySelector('.buttons .btn-default').click()
    await T.until(() => m.data.file && m.img && m.img.naturalWidth > 0, 'image affichée', 10000)
    AObjet.deselectAll()
    T.ok(m.contextMenuItems.some(i => i.value == 'border' && i.label == 'Aspect…'), 'menu contextuel : « Aspect… »')
    T.eq(drawn(m.obj), [], 'aucun trait par défaut')
    BorderEditor.open([m])
    T.ok(P(), 'panneau « Aspect »')
    T.ok(rowOf('Traits') && P().querySelector('.sides-box'), 'traits et côtés')
    T.ok(rowOf('Texte'), 'taille de la légende')
    T.ok(P().querySelector('label.text-style'), 'style de la légende')
    T.ok(P().querySelector('label.align-center') && P().querySelector('label.pos-above'), 'alignement et position')
    // Trait : épaisseur 3, quatre côtés
    const w = rowOf('Traits').querySelector('input.range-value')
    w.value = '3' ; w.dispatchEvent(new Event('input'))
    T.eq(drawn(m.obj), [], 'épaisseur seule : aucun côté tracé')
    ;['top', 'right', 'bottom', 'left'].forEach(d => P().querySelector(`.sides-box .side-${d}`).click())
    T.eq(drawn(m.obj), ['top', 'right', 'bottom', 'left'], 'quatre côtés choisis : cadre')
    check(styleBox('italic'), true) ; check(styleBox('underline'), true)
    const lg = m.contentSpan
    T.eq([getComputedStyle(lg).fontStyle, getComputedStyle(lg).textDecorationLine], ['italic', 'underline'], 'aperçu : italique souligné')
    P().querySelector('label.pos-above input').click()
    P().querySelector('label.align-left input').click()
    ok()
    T.eq(m.data.text_style, ['italic', 'underline'], 'style enregistré')
    T.eq(m.data.name_pos, 'above', 'position enregistrée')
    T.eq(m.data.align, 'left', 'alignement enregistré')
    T.ok(lg.getBoundingClientRect().bottom <= m.obj.getBoundingClientRect().top, 'légende au-dessus')
    T.eq(parseFloat(getComputedStyle(m.obj).borderTopWidth), 3, 'trait : 3 px')
    // Export : légende et cadre
    const opts = {mode: 'book', width: 210, height: 297, margin: 10, gap: 20}
    const stage = new Stage() ; await stage.build()
    const el = stage.content.querySelector(`#${m.domId}`)
    T.eq(drawn(el), ['top', 'right', 'bottom', 'left'], 'export : cadre')
    T.eq(getComputedStyle(el.querySelector('span.ext-legend')).fontStyle, 'italic', 'export : légende en italique')
    stage.respace(opts)
    const svg = (await stage.svgPages(stage.layout(opts))).join('')
    stage.remove()
    T.ok(/<text [^>]*font-style="italic"[^>]*text-decoration="underline"[^>]*>Légende</.test(svg), 'SVG : légende italique soulignée')
    // Réouverture (marque reconstruite depuis ses données)
    const data = JSON.parse(JSON.stringify(m.data)) ; delete data.id
    AObjet.remove(m)
    const again = await T.mark(Object.assign(data, {top: 1100, left: 300}))
    try {
      await T.until(() => again.img && again.img.naturalWidth > 0, 'reconstruit')
      T.eq(drawn(again.obj), ['top', 'right', 'bottom', 'left'], 'reconstruit : cadre')
      T.eq(getComputedStyle(again.contentSpan).fontStyle, 'italic', 'reconstruit : italique')
      T.ok(again.contentSpan.classList.contains('above') && again.contentSpan.classList.contains('left'), 'reconstruit : au-dessus, à gauche')
    } finally { AObjet.remove(again) }
  } finally { BorderEditor.close() ; AObjet.items.includes(m) && AObjet.remove(m) }
})

T.test('« Style » (italique, gras, souligné) dans tout panneau « Aspect » à texte, appliqué et enregistré', async () => {
  const made = []
  try {
    for ( const [type, d] of Object.entries(AMARQUES_TYPES) ) {
      if ( ['ext', 'img'].includes(type) ) continue
      for ( const subtype of (d.subdata ? Object.keys(d.subdata) : [undefined]) ) {
        const m = await T.mark({type, subtype, content: 'Texte', top: 1800, left: 300})
        if ( !m ) continue
        made.push(m)
        if ( !m.hasAspect || !m.hasText ) continue
        const name = `${type}${subtype ? '.' + subtype : ''}`
        AObjet.deselectAll()
        BorderEditor.open([m])
        if ( !P() ) { T.ok(false, `${name} : panneau`) ; continue }
        const styleLabels = [...P().querySelectorAll('label.text-style')]
        T.eq(styleLabels.map(l => l.title), ['italique', 'gras', 'souligné'], `${name} : italique, gras, souligné (survol)`)
        T.eq(styleLabels.map(l => l.textContent), ['I', 'G', 'S'], `${name} : lettres I, G, S`)
        T.eq([getComputedStyle(styleLabels[0].querySelector('span')).fontStyle, getComputedStyle(styleLabels[1].querySelector('span')).fontWeight, getComputedStyle(styleLabels[2].querySelector('span')).textDecorationLine], ['italic', '700', 'underline'], `${name} : lettres dans leur style`)
        // Sous la taille du texte (premier réglage après elle)
        const sizeRow = rowOf('Texte') || [...P().querySelectorAll('.rows > div.row')][0]
        const next = sizeRow.nextElementSibling
        T.ok(next && next.contains(styleLabels[0]) && (!next.querySelector('label.sub') || next.querySelector('label.sub').textContent == 'Style'), `${name} : « Style » juste sous la taille du texte`)
        check(styleBox('bold'), true)
        ok()
        T.eq(m.data.text_style, ['bold'], `${name} : enregistré`)
        T.ok(Number(getComputedStyle(m.contentSpan).fontWeight) >= 700, `${name} : gras`)
        BorderEditor.open([m]) ; T.ok(styleBox('bold').checked, `${name} : rouvert, gras coché`)
        ;[...P().querySelectorAll('button')].find(b => b.textContent == 'Valeurs par défaut').click() ; ok()
        T.no(m.data.text_style, `${name} : valeurs par défaut, aucun style`)
      }
    }
  } finally { BorderEditor.close() ; made.forEach(m => AObjet.remove(m)) }
})
