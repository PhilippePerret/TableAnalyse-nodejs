// Panneau « Aspect » des textes (#390) : police et taille (pt),
// alignement (pictos), marges, pleine largeur, colonnes, traits (type,
// épaisseur, côtés), couleur (texte, bords), intensité et rotation ;
// « Valeurs par défaut », « Définir comme préférence » ; polices du
// dossier « fonts » de l'analyse ; édition sur la table (texte brut) ;
// charte des panneaux.
const { AObjet } = await T.imp('AObjet')
const { AMark } = await T.imp('AMark')
const { BorderEditor } = await T.imp('BorderEditor')
const { AnalyseSaver } = await T.imp('AnalyseSaver')
const { Stage } = await T.imp('Exporter')
const { Fonts } = await T.imp('Fonts')
const { toExportPt, fromExportPt } = await T.imp('ExportSize')
// (tailles en pt d'export, #413)
const pxOf = pt => `${fromExportPt(pt)}px`
const { Preferences } = await T.imp('Preferences')
const { LiaisonEditor } = await T.imp('LiaisonEditor')

const P = () => document.querySelector('#border_editor')
// (onglets : rangées de tous les onglets, dans l'ordre)
const rows = () => [...P().querySelectorAll(P().querySelector('div.tabs') ? 'div.tab-pane .rows > div.row' : '.rows > div.row:not(.buttons-row)')]
const rowOf = label => rows().find(r => { const l = r.querySelector(':scope > label') ; return l && l.textContent == label })
const marginsRow = () => P().querySelector('div.tab-pane div.row.full.names-row')
const fullBox = () => rowOf('Pleine largeur').querySelector('input[type="checkbox"]')
const rowWith = sel => { const e = P().querySelector(sel) ; return e && e.closest('.row') }
const setField = (input, v) => { input.value = String(v) ; input.dispatchEvent(new Event('input')) }
const check = (input, on) => { input.checked = on ; input.dispatchEvent(new Event('change')) }
const ok = () => P().querySelector('.btn-default').click()
const cancel = () => P().querySelector('.btn-close').click()
const btn = text => [...P().querySelectorAll('button')].find(b => b.textContent == text)
const sizeField = () => rows()[0].querySelector('input.range-value')
// Marges : quatre champs (haut, droite, bas, gauche)
const padFields = () => [...marginsRow().querySelectorAll('span.multi-field input.range-value')]
const setPads = vs => padFields().forEach((f, i) => setField(f, vs[i]))
const span = m => m.contentSpan
const cs = m => getComputedStyle(span(m))
const paint = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 100))))
const center = el => { const r = el.getBoundingClientRect() ; return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)} }
const opts = {mode: 'book', width: 210, height: 297, margin: 10, gap: 20}

T.test('rangées du panneau, curseurs seulement dans « Traits » et « Divers », charte (#390, #490)', async () => {
  const txt = await T.mark({type: 'txt', subtype: 'size2', content: 'TexteAspect', top: 400, left: 300})
  try {
    AObjet.deselectAll()
    BorderEditor.open([txt])
    // Onglets : Texte, Disposition, Traits, Divers
    T.eq([...P().querySelectorAll('div.tabs-bar > button.tab')].map(b => b.textContent), ['Texte', 'Disposition', 'Traits', 'Divers'], 'onglets')
    const labelsOf = id => [...P().querySelectorAll(`div.tab-pane[data-tab="${id}"] .rows > div.row`)].map(r => { const l = r.querySelector(':scope > label') ; return l ? l.textContent : null })
    T.eq(labelsOf('text'), ['', '', '', ''], 'Texte : sans libellés')
    T.eq(labelsOf('layout'), ['Pleine largeur', 'Colonnes', null], 'Disposition : pleine largeur, colonnes, marges (toute la largeur)')
    T.eq(labelsOf('strokes'), ['Type', 'Côtés', 'Épaisseur', 'Intensité'], 'Traits : type, côtés, épaisseur, intensité (#491)')
    T.eq(labelsOf('misc'), ['Intensité', 'Rotation'], 'Divers : intensité, rotation')
    T.ok(rows()[0].querySelector('select.font-menu'), 'police')
    T.eq(rows()[0].querySelector('.fields').lastElementChild.textContent, 'pt', 'taille en points')
    T.eq(Number(sizeField().value), toExportPt(txt.textSize), 'taille de départ (pt d’export)')
    // Curseurs : seulement dans « Traits » (épaisseur) et « Divers »
    // (intensité, rotation), #490
    const pane = id => P().querySelector(`div.tab-pane[data-tab="${id}"]`)
    T.no(pane('text').querySelector('input[type="range"]') || pane('layout').querySelector('input[type="range"]'), 'aucun curseur dans « Texte » et « Disposition »')
    T.eq(pane('strokes').querySelectorAll('input[type="range"]').length, 2, '« Traits » : curseurs de l’épaisseur et de l’intensité (#491)')
    T.ok(rowOf('Épaisseur') && pane('strokes').querySelectorAll('input.range-value').length == 2, '« Traits » : champs de valeur')
    T.eq(pane('misc').querySelectorAll('input[type="range"]').length, 2, '« Divers » : curseurs de l’intensité et de la rotation')
    T.eq([...rows()[2].querySelectorAll('input[name="mark-align"]')].map(i => i.value), ['left', 'center', 'right', 'justify'], 'alignement : 4 choix')
    T.eq(rows()[2].textContent.trim(), '', 'alignement : pictos seuls')
    const color = [...rows()[3].querySelector('.fields').children].map(e => e.className)
    T.eq(color, ['color-picker', 'color-value', 'color-choice', 'color-choice'], 'couleur puis cases')
    T.eq([...rows()[3].querySelectorAll('label.color-choice')].map(l => l.textContent), ['texte', 'bords'], 'cases « texte », « bords »')
    T.no(P().querySelector('span.hint'), 'plus de description des marges de la page')
    T.eq(rowOf('Colonnes').querySelectorAll('input.range-value').length, 2, 'colonnes et gouttière')
    T.eq(rowOf('Colonnes').querySelector('span.multi-name').textContent, 'gouttière', '« gouttière » au-dessus de son champ')
    const mr = marginsRow()
    T.eq(mr.querySelector('span.multi-name.as-label').textContent, 'Marges', '« Marges » au niveau des noms')
    const lvl = [mr.querySelector('span.multi-name.as-label'), mr.querySelector('span.multi-field span.multi-name')].map(e => Math.round(e.getBoundingClientRect().bottom))
    T.ok(Math.abs(lvl[0] - lvl[1]) <= 2, `même niveau que « haut » (${lvl})`)
    T.includes(mr.textContent, 'px', 'marges en px')
    // Libellés de Disposition fer à gauche, de même aspect
    const xs = [rowOf('Pleine largeur').querySelector('label'), rowOf('Colonnes').querySelector('label'), mr.querySelector('span.as-label')].map(e => { P().querySelector('button.tab[data-tab="layout"]').click() ; return Math.round(e.getBoundingClientRect().left) })
    T.ok(Math.max(...xs) - Math.min(...xs) <= 1, `fer à gauche (${xs})`)
    const lab = getComputedStyle(rowOf('Colonnes').querySelector('label'))
    T.eq([lab.fontWeight, lab.color, lab.fontSize], ['400', 'rgb(102, 102, 102)', '16px'], 'libellés discrets')
    T.eq(getComputedStyle(mr.querySelector('span.as-label')).fontSize, '16px', '« Marges » : même aspect')
    T.eq(getComputedStyle(mr.querySelector('span.unit')).fontSize, '14px', 'unités plus petites que les libellés')
    // Rien ne bouge d'un onglet à l'autre
    const size = () => { const r = P().getBoundingClientRect() ; return [Math.round(r.width), Math.round(r.height)].join('x') }
    const s0 = size()
    for ( const id of ['text', 'layout', 'strokes', 'misc'] ) {
      P().querySelector(`button.tab[data-tab="${id}"]`).click()
      T.eq(size(), s0, `onglet ${id} : même taille`)
      T.eq(getComputedStyle(P().querySelector(`div.tab-pane[data-tab="${id}"]`)).visibility, 'visible', `onglet ${id} affiché`)
    }
    P().querySelector('button.tab[data-tab="text"]').click()
    // Air égal au-dessus et au-dessous des boutons communs
    const b = P().querySelector('button.btn-defaults').getBoundingClientRect()
    const above = b.top - P().querySelector('div.tabs').getBoundingClientRect().bottom
    const below = P().querySelector('div.panneau-foot').getBoundingClientRect().top - b.bottom
    T.ok(Math.abs(above - below) <= 1, `même air (${Math.round(above)}, ${Math.round(below)})`)
    const last = P().querySelector('div.buttons-row')
    T.eq([...last.querySelectorAll('button')].map(b => b.textContent), ['Valeurs par défaut', 'Définir comme préférence'], 'boutons')
    T.eq([getComputedStyle(P()).paddingLeft, getComputedStyle(P()).paddingRight], ['32px', '32px'], 'marges gauche et droite : 32 px')
    T.eq(getComputedStyle(P().querySelector('div.tabs-panes')).paddingLeft, '32px', 'contenu des onglets à 32 px du cadre')
    T.ok(last.querySelector('button').getBoundingClientRect().left - P().getBoundingClientRect().left <= 40, 'boutons à gauche du panneau (#458)')
    const st = rowOf('Colonnes').querySelector('span.range-stepper')
    T.ok(st.children[1].getBoundingClientRect().left - st.children[0].getBoundingClientRect().right <= 4, '« < » collé au champ')
    const mf = mr.querySelector('span.multi-field')
    T.eq([...mf.querySelectorAll('span.multi-name')].map(n => n.textContent), ['haut', 'droite', 'bas', 'gauche'], 'marges : 4 champs nommés')
    T.eq(mf.querySelectorAll('button.range-step').length, 2, 'un seul « < » et un seul « > »')
    T.eq([mf.firstElementChild.textContent, mf.lastElementChild.textContent], ['<', '>'], '« < » au début, « > » à la fin')
    P().querySelector('button.tab[data-tab="layout"]').click()
    const u = mr.querySelector('span.unit')
    T.ok(Math.abs(u.getBoundingClientRect().left - mf.getBoundingClientRect().right - 6) <= 1, 'unité à 6 px')
    const th = P().querySelector('.panneau-head span.panneau-theme')
    T.ok(th && /^Thème : /.test(th.textContent), `thème dans la bande supérieure (${th && th.textContent})`)
    T.ok(th && th.getBoundingClientRect().right > P().querySelector('.panneau-head').getBoundingClientRect().right - 30, 'tout à droite')
    T.eq(getComputedStyle(fullBox()).appearance, 'none', 'case à cocher de la charte')
    T.eq(document.querySelector('#border_editor span.panneau-title').textContent, 'Aspect', 'titre')
    // Onglet gardé d'une ouverture à l'autre
    BorderEditor.close() ; BorderEditor.open([txt])
    T.ok(P().querySelector('button.tab[data-tab="layout"]').classList.contains('selected'), 'réouverture : même onglet')
    P().querySelector('button.tab[data-tab="text"]').click()
  } finally { BorderEditor.close() ; AObjet.remove(txt) }
})

T.test('police, taille, marges, colonnes, pleine largeur : aperçu, Renoncer, OK, enregistrement, exports', async () => {
  const txt = await T.mark({type: 'txt', subtype: 'long', content: 'Un texte assez long pour être réparti sur deux colonnes, avec encore des mots.', top: 600, left: 500})
  try {
    AObjet.deselectAll()
    const font0 = cs(txt).fontFamily, size0 = cs(txt).fontSize, pad0 = cs(txt).paddingLeft, left0 = txt.obj.getBoundingClientRect().left
    BorderEditor.open([txt])
    const menu = P().querySelector('select.font-menu')
    await T.until(() => [...menu.options].some(o => o.value == 'Georgia'), 'polices du système dans le menu')
    menu.value = 'Georgia' ; menu.dispatchEvent(new Event('change'))
    setField(sizeField(), 9)
    setPads([10, 10, 10, 10])
    const [cols, gutter] = rowOf('Colonnes').querySelectorAll('input.range-value')
    setField(cols, 2) ; setField(gutter, 30)
    check(fullBox(), true)
    T.includes(cs(txt).fontFamily, 'Georgia', 'aperçu : police')
    T.eq(cs(txt).fontSize, pxOf(9), 'aperçu : 9 pt d’export')
    T.eq(cs(txt).paddingLeft, '10px', 'aperçu : marges')
    T.eq([cs(txt).columnCount, cs(txt).columnGap], ['2', '30px'], 'aperçu : colonnes')
    const sys = document.querySelector('img.systeme')
    T.eq(Math.round(txt.obj.getBoundingClientRect().left), Math.round(sys.getBoundingClientRect().left), 'pleine largeur : bord gauche des systèmes')
    T.eq(Math.round(txt.obj.getBoundingClientRect().width), Math.round(sys.getBoundingClientRect().width), 'pleine largeur : largeur des systèmes')
    cancel()
    T.eq([cs(txt).fontFamily, cs(txt).fontSize, cs(txt).paddingLeft, cs(txt).columnCount], [font0, size0, pad0, 'auto'], 'Renoncer : texte d’origine')
    T.eq(Math.round(txt.obj.getBoundingClientRect().left), Math.round(left0), 'Renoncer : position reprise')
    BorderEditor.open([txt])
    const menu2 = P().querySelector('select.font-menu')
    await T.until(() => [...menu2.options].some(o => o.value == 'Georgia'), 'menu rempli')
    menu2.value = 'Georgia' ; menu2.dispatchEvent(new Event('change'))
    setField(sizeField(), 9)
    setPads([10, 10, 10, 10])
    const [c2, g2] = rowOf('Colonnes').querySelectorAll('input.range-value')
    setField(c2, 2) ; setField(g2, 30)
    check(fullBox(), true)
    ok()
    T.eq([txt.data.font, txt.data.text_size, txt.data.padding, txt.data.columns, txt.data.gutter, txt.data.full_width], ['Georgia', fromExportPt(9), [10, 10, 10, 10], 2, 30, true], 'données')
    await AnalyseSaver.save()
    const yaml = await T.readFile('analyse_tags.yaml')
    ;['font: Georgia', 'padding:', 'columns: 2', 'gutter: 30', 'full_width: true'].forEach(x => T.includes(yaml, x, `enregistré (${x})`))
    txt.rebuild()
    T.eq([cs(txt).columnCount, cs(txt).paddingLeft], ['2', '10px'], 'reconstruite')
    T.ok(txt.obj.classList.contains('full-width'), 'reconstruite : pleine largeur')
    BorderEditor.open([txt])
    T.eq(P().querySelector('select.font-menu').value, 'Georgia', 'réouverture : police')
    T.eq(Number(sizeField().value), 9, 'réouverture : taille')
    T.ok(fullBox().checked, 'réouverture : pleine largeur')
    BorderEditor.close()
    // Exports
    const stage = new Stage()
    await stage.build() ; stage.respace(opts)
    const layout = stage.layout(opts)
    const pdf = (await stage.pdfData(layout)).code_html
    const svg = (await stage.svgPages(layout)).join('')
    stage.remove()
    T.ok(/column-count:\s*2/.test(pdf), 'PDF : colonnes')
    T.includes(pdf, 'Georgia', 'PDF : police')
    T.ok(/font-family="[^"]*Georgia/.test(svg), 'SVG : police')
  } finally { BorderEditor.close() ; AObjet.remove(txt) }
})

T.test('polices du dossier « fonts » de l’analyse : menu, affichage, exports', async () => {
  await T.invoke('test:copyToAnalyse', {from: 'assets/fonts/PhilNote7-us.otf', to: 'fonts/MaPolice.otf'})
  await Fonts.loadAnalyseFonts()
  T.eq(Fonts.analyse.map(f => f.family), ['MaPolice'], 'police de l’analyse chargée')
  T.ok([...document.fonts].some(f => f.family.replace(/"/g, '') == 'MaPolice' && f.status == 'loaded'), 'dans la page')
  const txt = await T.mark({type: 'txt', subtype: 'size1', content: 'AvecMaPolice', top: 900, left: 300})
  try {
    AObjet.deselectAll()
    BorderEditor.open([txt])
    const menu = P().querySelector('select.font-menu')
    await T.until(() => menu.options.length > 5, 'menu rempli')
    T.eq(menu.options[0].value, 'MaPolice', 'polices de l’analyse en tête')
    menu.value = 'MaPolice' ; menu.dispatchEvent(new Event('change'))
    ok()
    T.eq(txt.data.font, 'MaPolice', 'données')
    const stage = new Stage()
    await stage.build() ; stage.respace(opts)
    const layout = stage.layout(opts)
    const pdf = (await stage.pdfData(layout)).code_html
    const svg = (await stage.svgPages(layout)).join('')
    stage.remove()
    T.ok(/@font-face \{ font-family: "MaPolice"; src: url\(data:/.test(pdf), 'PDF : police intégrée')
    T.ok(/@font-face \{ font-family: "MaPolice"; src: url\(data:/.test(svg), 'SVG : police intégrée')
  } finally { BorderEditor.close() ; AObjet.remove(txt) }
})

T.test('bords des textes : côtés, épaisseur, type, couleur ; export', async () => {
  const txt = await T.mark({type: 'txt', subtype: 'size2', content: 'TexteCadre', top: 1100, left: 300})
  try {
    AObjet.deselectAll()
    T.eq(cs(txt).borderTopStyle, 'none', 'sans bord au départ')
    BorderEditor.open([txt])
    T.eq(['top', 'right', 'bottom', 'left'].filter(d => P().querySelector(`.sides-box .side-${d}`).classList.contains('off')), ['top', 'right', 'bottom', 'left'], 'aucun côté')
    ;['top', 'right', 'bottom', 'left'].forEach(d => P().querySelector(`.sides-box .side-${d}`).click())
    setField(rowOf('Épaisseur').querySelector('input.range-value'), 3)
    const line = rowOf('Type').querySelector('select') ; line.value = 'dashed' ; line.dispatchEvent(new Event('change'))
    setField(P().querySelector('input.color-value'), '#ff0000')
    T.eq([cs(txt).borderTopWidth, cs(txt).borderLeftStyle, cs(txt).borderRightColor], ['3px', 'dashed', 'rgb(255, 0, 0)'], 'aperçu : cadre')
    T.eq(cs(txt).color, 'rgb(255, 0, 0)', 'aperçu : texte rouge')
    check(P().querySelector('input.color-text'), false)
    T.no(cs(txt).color == 'rgb(255, 0, 0)', '« texte » décoché : texte d’origine')
    ok()
    T.eq([cs(txt).borderBottomWidth, cs(txt).borderBottomStyle, cs(txt).borderBottomColor], ['3px', 'dashed', 'rgb(255, 0, 0)'], 'OK : gardé')
    txt.rebuild()
    T.eq([cs(txt).borderTopWidth, cs(txt).borderTopStyle], ['3px', 'dashed'], 'reconstruite')
    const stage = new Stage() ; await stage.build() ; stage.prepareForSvg() ; stage.images = new Map()
    const svg = await stage.svgOf(stage.content.querySelector(`#${txt.obj.id}`))
    stage.remove()
    T.ok((svg.match(/<line |<rect /g) || []).length >= 1, 'export SVG : cadre')
    // Valeurs par défaut : plus de bord
    BorderEditor.open([txt])
    btn('Valeurs par défaut').click()
    ok()
    T.eq(cs(txt).borderTopStyle, 'none', 'Valeurs par défaut : sans bord')
    T.no(txt.data.border, 'Valeurs par défaut : rien dans les données')
  } finally { BorderEditor.close() ; AObjet.remove(txt) }
})

T.test('intensité, rotation ; Valeurs par défaut ; Définir comme préférence', async () => {
  const txt = await T.mark({type: 'txt', subtype: 'size2', content: 'TexteDefaut', top: 1300, left: 300})
  const pref0 = Preferences.get('marque_texte_size_2')
  try {
    AObjet.deselectAll()
    BorderEditor.open([txt])
    const intenRow = id => [...P().querySelectorAll(`div.tab-pane[data-tab="${id}"] .rows > div.row`)].find(r => { const l = r.querySelector(':scope > label') ; return l && l.textContent == 'Intensité' })
    const inten = intenRow('misc').querySelector('input.range-value'), rot = rowOf('Rotation').querySelector('input.range-value')
    setField(inten, 30) ; setField(rot, 60)
    T.eq(AMark.intensityOf(cs(txt).color), 30, 'aperçu : intensité')
    T.no(txt.borderPreview && null != txt.borderPreview.intensity, 'intensité du texte : traits non touchés (#491)')
    // Intensité des traits, onglet « Traits » (#491)
    const strokeInten = intenRow('strokes').querySelector('input.range-value')
    T.eq(Number(strokeInten.value), txt.border.intensity, 'intensité des traits de départ')
    setField(strokeInten, 40)
    T.eq(txt.border.intensity, 40, 'aperçu : intensité des traits')
    T.eq(AMark.intensityOf(cs(txt).color), 30, 'intensité des traits : texte non touché')
    T.ok(getComputedStyle(txt.obj).transform != 'none', 'aperçu : rotation')
    setField(sizeField(), 18)
    setPads([8, 8, 8, 8])
    btn('Valeurs par défaut').click()
    T.eq(AMark.intensityOf(cs(txt).color) > 30, true, 'défaut : intensité reprise')
    T.eq(Number(strokeInten.value), txt.border.intensity, 'défaut : intensité des traits reprise')
    T.ok(txt.border.intensity != 40, 'défaut : intensité des traits remise')
    T.eq(getComputedStyle(txt.obj).transform, 'none', 'défaut : droit')
    T.eq(cs(txt).paddingLeft, '0px', 'défaut : marges')
    T.eq(padFields().map(f => Number(f.value)), [0, 0, 0, 0], 'champs remis')
    ok()
    ;['text_intensity', 'rot', 'padding', 'text_size', 'font'].forEach(k => T.no(k in txt.data, `défaut : pas de ${k}`))
    // Définir comme préférence : taille des textes moyens
    BorderEditor.open([txt])
    setField(sizeField(), 10)
    await btn('Définir comme préférence').click()
    await T.until(() => Number(Preferences.get('marque_texte_size_2')) == fromExportPt(10), 'préférence : 10 pt d’export')
    T.includes(P().querySelector('div.panneau-msg').textContent, 'Taille définie comme préférence.', 'message dans le panneau (#516)')
    BorderEditor.close()
    T.eq(cs(txt).fontSize, pxOf(10), 'texte à la taille des préférences')
  } finally {
    BorderEditor.close()
    Preferences.set('marque_texte_size_2', pref0) ; Preferences.saveData('marque_texte_size_2', pref0)
    // (« Moyen » identique aux textes longs, défini par la taille, #547)
    Preferences.set('marque_texte_same_long', true) ; Preferences.saveData('marque_texte_same_long', true) ; (await T.imp('PreferencesPanel')).PreferencesPanel.updateStylesInHead()
    AObjet.remove(txt)
  }
})

T.test('menu « Marques » : « Aspect… » pour un texte', async () => {
  const txt = await T.mark({type: 'txt', subtype: 'size2', content: 'TexteMenu', top: 400, left: 900})
  try {
    AObjet.deselectAll()
    AObjet.addToSelection(txt)
    const opt = document.querySelector('option[value="border"]')
    T.eq(opt.textContent, 'Aspect…', 'libellé')
    T.no(opt.disabled, 'actif')
  } finally { AObjet.deselectAll() ; AObjet.remove(txt) }
})

T.test('texte long : jamais édité sur la table ; double-clic = éditeur, curseur à l’endroit double-cliqué (#464)', async () => {
  window.scrollTo(0, 0)
  const raw = 'Du *gras* pour {title}\n\nSecond paragraphe avec _italique_ et cible ici même'
  const txt = await T.mark({type: 'txt', subtype: 'long', content: raw, top: 300, left: 400})
  try {
    AObjet.deselectAll()
    await paint()
    T.no(span(txt).textContent.includes('*'), 'rendu : sans balises')
    const nItems = AObjet.items.length
    await T.invoke('test:realClick', center(span(txt)))
    T.eq(AObjet.selection, [txt], 'premier clic : sélection')
    await new Promise(r => setTimeout(r, 600))
    await T.invoke('test:realClick', center(span(txt)))
    await new Promise(r => setTimeout(r, 300))
    T.no(span(txt).isContentEditable, 'clic dans le texte sélectionné : rien à éditer sur la table')
    T.no(txt.editor && !txt.editor.obj.classList.contains('hidden'), 'clic : aucun éditeur')
    T.eq(AObjet.items.length, nItems, 'aucune marque créée')
    // Double-clic au début du mot « cible » : curseur juste avant lui
    const tw = document.createTreeWalker(span(txt), NodeFilter.SHOW_TEXT)
    let node ; while ( (node = tw.nextNode()) && !node.textContent.includes('cible') ) {}
    const wordAt = node.textContent.indexOf('cible')
    const rg = document.createRange() ; rg.setStart(node, wordAt) ; rg.setEnd(node, wordAt + 1)
    const rc = rg.getBoundingClientRect()
    await new Promise(r => setTimeout(r, 600))
    await T.invoke('test:realClick', {x: Math.round(rc.left + 1), y: Math.round(rc.top + rc.height / 2), clickCount: 2})
    await T.until(() => txt.editor && !txt.editor.obj.classList.contains('hidden'), 'double-clic : éditeur ouvert')
    const ta = txt.editor.textarea
    T.eq(document.activeElement, ta, 'curseur dans le champ')
    T.eq(ta.selectionStart, ta.selectionEnd, 'curseur, aucune sélection')
    T.eq(ta.value.slice(ta.selectionStart, ta.selectionStart + 5), 'cible', `curseur devant « cible » (${ta.selectionStart} / ${ta.value.indexOf('cible')})`)
    T.ok(span(txt).querySelector('b'), 'texte de la table intact (rendu)')
    txt.editor.onClickCancel()
    T.eq(txt.data.content, raw.replace(/\n/g, '__RET__'), 'rien de changé')
  } finally { AObjet.deselectAll() ; txt.editor && txt.editor.onClickCancel() ; AObjet.remove(txt) }
})

T.test('texte long : position du curseur dans le texte brut (balises, variables, paragraphes) (#464)', async () => {
  const raw = 'Un *mot* et _deux_ {title}\n\nSuite :\nligne deux'
  const txt = await T.mark({type: 'txt', subtype: 'long', content: raw, top: 300, left: 400})
  try {
    const shown = span(txt).textContent
    for ( const w of ['mot', 'deux', 'Suite', 'ligne'] ) {
      T.eq(AMark.alignedOffset(raw, shown, shown.indexOf(w)), raw.indexOf(w), `« ${w} »`)
    }
    T.eq(AMark.alignedOffset(raw, shown, shown.length), raw.length, 'fin du texte')
  } finally { AObjet.remove(txt) }
})

T.test('éditeur du texte long : un peu plus grand (#464)', async () => {
  const txt = await T.mark({type: 'txt', subtype: 'long', content: 'Grand', top: 300, left: 400})
  try {
    txt.edit()
    const r = txt.editor.obj.getBoundingClientRect(), z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom')) || 1
    T.ok(r.width / z > 800 && r.height / z > 680, `taille : ${Math.round(r.width / z)} × ${Math.round(r.height / z)}`)
    txt.editor.onClickCancel()
  } finally { AObjet.remove(txt) }
})

T.test('charte : épaisseur sur la ligne « Traits » des liaisons, sans curseur ni unité', async () => {
  const { Liaison } = await T.imp('Liaison')
  const a = await T.mark({type: 'txt', subtype: 'size2', content: 'A', top: 1500, left: 300})
  const b = await T.mark({type: 'txt', subtype: 'size2', content: 'B', top: 1500, left: 700})
  let l
  try {
    AObjet.deselectAll()
    ;[a, b].forEach(m => AObjet.addToSelection(m))
    l = Liaison.link(AObjet.selection)
    await T.until(() => document.querySelector('#liaison_editor'), 'panneau « Liaison »')
    const row = [...document.querySelectorAll('#liaison_editor .rows > div.row')].find(r => r.querySelector('label').textContent == 'Traits')
    T.ok(row, 'rangée « Traits »')
    T.ok(row.querySelector('select') && row.querySelector('span.range-stepper'), 'type et épaisseur')
    T.no(row.querySelector('input[type="range"]'), 'sans curseur')
    T.no([...document.querySelectorAll('#liaison_editor .rows > div.row > label')].some(x => x.textContent == 'Épaisseur'), 'plus de rangée « Épaisseur »')
    // Curseurs de la courbure et de l'éloignement (#492)
    const rowL = label => [...document.querySelectorAll('#liaison_editor .rows > div.row')].find(r => r.querySelector('label').textContent == label)
    T.ok(rowL('Courbure').querySelector('input[type="range"]'), 'courbure : curseur')
    T.ok(rowL('Éloignement').querySelector('input[type="range"]'), 'éloignement : curseur (#492)')
  } finally { LiaisonEditor.close() ; l && l.remove() ; AObjet.deselectAll() ; [a, b].forEach(m => AObjet.remove(m)) }
})

T.test('texte (pas long) : double-clic = éditeur ; clic sur le texte sélectionné : rien', async () => {
  window.scrollTo(0, 0)
  const txt = await T.mark({type: 'txt', subtype: 'size2', content: 'Double', top: 300, left: 400})
  try {
    AObjet.deselectAll()
    await paint()
    await T.invoke('test:realClick', center(span(txt)))
    await new Promise(r => setTimeout(r, 600))
    await T.invoke('test:realClick', center(span(txt)))
    await new Promise(r => setTimeout(r, 300))
    T.no(span(txt).isContentEditable, 'clic : pas d’édition sur la table')
    await new Promise(r => setTimeout(r, 400))
    await T.invoke('test:realClick', Object.assign(center(span(txt)), {clickCount: 2}))
    await T.until(() => txt.editor && !txt.editor.obj.classList.contains('hidden'), 'double-clic : éditeur ouvert')
    T.eq(span(txt).textContent, 'Double', 'texte rendu intact')
    txt.editor.onClickCancel()
  } finally { AObjet.deselectAll() ; AObjet.remove(txt) }
})

T.test('charte sur tous les panneaux : marges 32 px, préférences « < [valeur] > unité » sans curseur, souris tenue', async () => {
  const { PreferencesPanel } = await T.imp('PreferencesPanel')
  const { MarksSelector } = await T.imp('MarksSelector')
  const { Exporter } = await T.imp('Exporter')
  try {
    PreferencesPanel.toggle()
    await T.until(() => document.querySelector('#preferences-panel:not(.hidden) span.pref-slider'), 'préférences ouvertes')
    const sl = document.querySelector('#preferences-panel span.pref-slider')
    const kids = [...sl.children].map(e => e.tagName == 'INPUT' ? e.type : e.className)
    T.eq(kids, ['range-stepper'], 'préférences : « < [valeur] > » sans curseur')
    const st = sl.querySelector('span.range-stepper')
    T.eq([...st.children].map(e => e.tagName == 'INPUT' ? 'champ' : e.textContent), ['<', 'champ', '>'], '« < [valeur] > »')
    T.ok(st.children[1].getBoundingClientRect().left - st.children[0].getBoundingClientRect().right <= 4, 'collés')
    const unit = sl.nextElementSibling
    T.ok(!unit || unit.classList.contains('pref-unit'), 'unité après')
    PreferencesPanel.toggle()
    MarksSelector.show()
    await T.until(() => document.querySelector('#select_marks_panel, .panneau-ui:not(.hidden)'), 'sélecteur ouvert')
    const panels = [...document.querySelectorAll('.panneau-ui')].filter(p => p.getBoundingClientRect().width > 0 && !p.closest('#preferences-panel') && p.id != 'message')
    T.ok(panels.length > 0, 'panneau ouvert')
    panels.forEach(p => T.eq(getComputedStyle(p).paddingLeft, '32px', `${p.id || p.className} : marge gauche 32 px`))
    MarksSelector.close && MarksSelector.close()
  } finally {
    document.querySelectorAll('.panneau-ui .panneau-close').forEach(c => c.getBoundingClientRect().width && c.click())
  }
})


T.test('menu contextuel : « Aspect… » juste sous « Verrouiller » (#388) ; « Éditer… » d’un texte long : éditeur (#464)', async () => {
  const mot = await T.mark({type: 'mot', content: 'M', top: 400, left: 300})
  const long = await T.mark({type: 'txt', subtype: 'long', content: 'Long', top: 600, left: 300})
  try {
    for ( const m of [mot, long] ) {
      const vals = m.contextMenuItems.map(i => i.value)
      T.eq(vals.slice(0, 2), ['lock', 'border'], `${m.type} : Verrouiller puis Aspect`)
    }
    long.onContextChoice('edit')
    T.ok(long.editor && !long.editor.obj.classList.contains('hidden'), 'texte long : éditeur')
    T.no(span(long).isContentEditable, 'texte long : pas d’édition sur la table')
    long.editor.onClickCancel()
  } finally { [mot, long].forEach(m => AObjet.remove(m)) }
})

T.test('côtés retirés : aucun « … » (#389)', async () => {
  const seg = await T.mark({type: 'seg', subtype: 'h-up', content: '', top: 500, left: 300})
  try {
    seg.setSide('left', false) ; seg.setSide('right', false)
    ;['::before', '::after'].forEach(p => {
      const c = getComputedStyle(seg.obj, p).content
      T.no(/…/.test(c), `${p} : pas de « … » (${c})`)
    })
  } finally { AObjet.remove(seg) }
})

T.test('épaisseur des traits réglable à 0 (#392)', async () => {
  const mot = await T.mark({type: 'mot', content: 'SansTrait', top: 500, left: 300})
  try {
    BorderEditor.open([mot])
    const f = rowOf('Traits').querySelector('input.range-value')
    const minus = rowOf('Traits').querySelector('button.range-step')
    setField(f, 1) ; minus.click()
    T.eq(f.value, '0', '« < » descend jusqu’à 0')
    const w = () => ['top', 'right', 'bottom', 'left'].map(d => getComputedStyle(mot.obj).getPropertyValue(`border-${d}-width`))
    T.ok(w().every(x => x == '0px'), `aperçu : aucun trait (${w()})`)
    ok()
    T.eq(mot.data.border && mot.data.border.width, 0, 'enregistré : 0')
    mot.rebuild()
    T.ok(w().every(x => x == '0px'), 'reconstruite : aucun trait')
    BorderEditor.open([mot])
    T.eq(rowOf('Traits').querySelector('input.range-value').value, '0', 'réouverture : 0')
  } finally { BorderEditor.close() ; AObjet.remove(mot) }
})

T.test('texte long pleine largeur : déplacement vertical seulement (#395), annulation à la bonne place (#394)', async () => {
  const { Cancel } = await T.imp('CancelManager')
  window.scrollTo({top: 0, behavior: 'instant'})
  const m = await T.mark({type: 'txt', subtype: 'long', content: 'Pleine largeur déplacée', top: 520, left: 600})
  try {
    AObjet.deselectAll()
    m.data.full_width = true ; m.applyTextLayout()
    await paint()
    const sys = document.querySelector('img.systeme')
    const L = () => Math.round(m.obj.getBoundingClientRect().left)
    const S0 = Math.round(sys.getBoundingClientRect().left)
    T.eq(L(), S0, 'au bord des systèmes')
    const top0 = m.top, left0 = m.left
    // (prise au milieu de la marque, loin de la réglette à gauche)
    const r = m.obj.getBoundingClientRect()
    const gx = Math.round(r.left + r.width / 2), gy = Math.round(r.top + r.height / 2)
    const at = document.elementFromPoint(gx, gy)
    T.ok(m.obj.contains(at), 'prise sur la marque')
    await T.invoke('test:realDrag', {x: gx, y: gy, dx: 250, dy: 80})
    T.ok(m.top - top0 > 40, 'déplacé vers le bas')
    T.eq(L(), S0, 'pas de déplacement horizontal')
    T.eq(m.left, left0, 'position horizontale propre gardée')
    await T.invoke('test:realKey', {key: 'z', cmd: true})
    await T.until(() => m.top == top0, 'annulation : hauteur d’origine')
    T.eq(L(), S0, 'annulation : toujours au bord des systèmes')
    T.eq(Math.round(m.obj.getBoundingClientRect().width), Math.round(sys.getBoundingClientRect().width), 'annulation : pleine largeur')
  } finally { AObjet.deselectAll() ; AObjet.get(m.id) && AObjet.remove(m) }
})

T.test('marges d’un texte : quatre valeurs ; « < » et « > » sur le champ actif, souris tenue', async () => {
  const txt = await T.mark({type: 'txt', subtype: 'long', content: 'Marges', top: 900, left: 300})
  try {
    AObjet.deselectAll()
    BorderEditor.open([txt])
    const [top, right, bottom, left] = padFields()
    P().querySelector('button.tab[data-tab="layout"]').click()
    const [minus, plus] = marginsRow().querySelectorAll('span.multi-field > button.range-step')
    setPads([0, 0, 0, 0])
    plus.click()
    T.eq(cs(txt).paddingTop, '1px', 'sans focus : premier champ (haut)')
    await paint()
    await T.invoke('test:realClick', center(left)) ; plus.click() ; plus.click()
    T.eq([cs(txt).paddingLeft, cs(txt).paddingTop], ['2px', '1px'], 'champ actif : gauche')
    await T.invoke('test:realClick', center(right)) ; setField(right, 12) ; minus.click()
    T.eq(cs(txt).paddingRight, '11px', '« < » sur le champ actif')
    ok()
    T.eq(txt.data.padding, [1, 11, 0, 2], 'enregistré [haut, droite, bas, gauche]')
    txt.rebuild()
    T.eq([cs(txt).paddingTop, cs(txt).paddingRight, cs(txt).paddingBottom, cs(txt).paddingLeft], ['1px', '11px', '0px', '2px'], 'reconstruite')
  } finally { BorderEditor.close() ; AObjet.remove(txt) }
})
