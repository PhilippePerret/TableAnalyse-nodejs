// Textes longs : section « Textes longs » des préférences (valeurs par
// défaut, typographie), mise en forme (paragraphes, asciidoc, styles de
// l'analyse), feuille de styles, ⌘ i / ⌘ b en édition, colonnes visibles
// sur la table seulement
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { Preferences } = await T.imp('Preferences')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { TextStyles } = await T.imp('TextStyles')
const { Stage } = await T.imp('Exporter')

const KEYS = ['font', 'size', 'leading', 'align', 'indent', 'hyphens', 'padding', 'columns', 'gutter', 'widows', 'orphans', 'line', 'border', 'color', 'intensity', 'border_intensity', 'style', 'full_width', 'sides'].map(k => `long_text_${k}`)
const saved = Object.fromEntries(KEYS.map(k => [k, Preferences.get(k)]))
const restore = () => { Object.entries(saved).forEach(([k, v]) => { Preferences.set(k, v) ; Preferences.saveData(k, v) }) ; PreferencesPanel.updateStylesInHead() }
const span = m => m.contentSpan
const cs = m => getComputedStyle(span(m))
const paint = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 100))))
const center = el => { const r = el.getBoundingClientRect() ; return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)} }
const prefsPanel = () => document.querySelector('#preferences-panel')
const ltRowIn = () => [...document.querySelectorAll('#preferences-panel div.lt-block:not(.texts-block) div.lt-row')].find(r => r.querySelector('label').textContent == 'Marges')
const ltRow = label => [...prefsPanel().querySelectorAll('div.lt-block:not(.texts-block) div.lt-row')].find(r => r.querySelector('label').textContent == label)
// (ligne de l'alignement, sans libellé, #516)
const alignRow = () => document.querySelector('input[name="pref-long_text_align"]').closest('div.lt-row')

T.test('préférences : section « Textes longs », lignes, sans curseur, cadenas', async () => {
  try {
    PreferencesPanel.toggle()
    await T.until(() => prefsPanel() && !prefsPanel().classList.contains('hidden'), 'préférences ouvertes')
    const title = [...prefsPanel().querySelectorAll('div.pref-group')].find(g => g.textContent == 'Textes longs')
    T.ok(title, 'section « Textes longs »')
    const labels = [...prefsPanel().querySelectorAll('div.lt-block:not(.texts-block) div.lt-row > label:first-child')].map(l => l.textContent)
    T.eq(labels, ['Police', '', '', 'Interlignage', 'Césures', 'Pleine largeur', 'Colonnes', 'Veuves', 'Marges', '', 'Intensité'], 'lignes, en trois groupes (#516)')
    T.eq([...prefsPanel().querySelectorAll('div.lt-block:not(.win-block) > div.lt-gname')].map(g => g.textContent), ['Texte', 'Mise en page', 'Traits'], 'groupes (#516, capitales #532)')
    T.no(prefsPanel().querySelector('div.lt-row input[type="range"]'), 'aucun curseur')
    T.ok(ltRow('Police').querySelector('select') && document.querySelector('#pref-long_text_size').closest('div.lt-row') === ltRow('Police'), 'taille sur la ligne de la police (#516)')
    T.ok(document.querySelector('#pref-long_text_style').closest('div.lt-row') === ltRow('Police'), 'style sur la ligne de la police (#516)')
    T.eq(alignRow().querySelectorAll('svg.align-picto').length, 4, 'alignement : pictos')
    T.eq(alignRow().querySelector('span.pref-field').textContent.trim(), '', 'alignement : sans mot')
    T.eq([...ltRow('Marges').querySelectorAll('span.multi-name')].map(n => n.textContent), ['haut', 'droite', 'bas', 'gauche'], 'marges : 4 champs nommés')
    T.eq(ltRow('Marges').querySelectorAll('button.range-step').length, 0, 'marges : ni « < » ni « > » (#440)')
    T.eq(document.querySelector('#pref-long_text_gutter').closest('div.lt-row').querySelector('label.sub.inline').textContent, 'gouttière', 'gouttière : nommée, sur la ligne des colonnes')
    T.eq(document.querySelector('#pref-long_text_orphans').closest('div.lt-row').querySelector('label.sub').textContent, 'orphelines', 'orphelines : nommées, à la ligne')
    T.no(/lignes/.test(ltRow('Veuves').textContent), 'pas d’unité « lignes »')
    T.eq(prefsPanel().querySelectorAll('div.lt-block:not(.texts-block):not(.win-block) div.lt-row label.pref-lock').length, 11, 'un cadenas par ligne')
    // Cadenas d'une ligne : son réglage fixé pour l'analyse
    const lock = ltRow('Colonnes').querySelector('input.lock-cb')
    lock.checked = true ; lock.dispatchEvent(new Event('change'))
    T.ok(Preferences.isLocked('long_text_columns') && Preferences.isLocked('long_text_gutter'), 'colonnes et gouttière fixées pour l’analyse')
    lock.checked = false ; lock.dispatchEvent(new Event('change'))
  } finally { PreferencesPanel.toggle() }
})

T.test('valeurs par défaut des textes longs : Times, justifié, marges 20 px ; réglages des préférences appliqués', async () => {
  const long = await T.mark({type: 'txt', subtype: 'long', content: 'Un texte long par défaut', top: 500, left: 300})
  const court = await T.mark({type: 'txt', subtype: 'size3', content: 'Court', top: 700, left: 300})
  try {
    T.includes(cs(long).fontFamily, 'Times', 'police : Times')
    T.eq(cs(long).textAlign, 'justify', 'justifié')
    T.eq([cs(long).paddingTop, cs(long).paddingLeft], ['20px', '20px'], 'marges : 20 px')
    T.eq(getComputedStyle(long.obj).transform, 'none', 'rotation : 0')
    T.no(cs(court).fontFamily.includes('Times'), 'autres textes : inchangés')
    // Préférences changées : textes longs suivis aussitôt
    PreferencesPanel.toggle()
    await T.until(() => ltRow('Interlignage'), 'section')
    const f = ltRow('Interlignage').querySelector('input.range-value') ; f.value = '2' ; f.dispatchEvent(new Event('input'))
    const c = document.querySelector('#pref-long_text_columns'), g = document.querySelector('#pref-long_text_gutter')
    c.value = '2' ; c.dispatchEvent(new Event('input'))
    g.value = '24' ; g.dispatchEvent(new Event('input'))
    const left = alignRow().querySelector('input[value="left"]') ; left.checked = true ; left.dispatchEvent(new Event('change'))
    PreferencesPanel.toggle()
    T.eq(parseFloat(cs(long).lineHeight) / parseFloat(cs(long).fontSize), 2, 'interlignage 2')
    T.eq([cs(long).columnCount, cs(long).columnGap], ['2', '24px'], 'colonnes')
    T.eq(cs(long).textAlign, 'left', 'alignement à gauche')
    T.eq(long.defaultTextAlign, 'left', 'alignement par défaut : celui des préférences')
    // Réglage propre de la marque : prioritaire
    long.data.columns = 3 ; long.applyTextLayout()
    T.eq(cs(long).columnCount, '3', 'réglage propre prioritaire')
    // Export PDF : règles des préférences
    const stage = new Stage() ; await stage.build()
    const pdf = (await stage.pdfData({width: 210, height: 297, margin: 10, slices: [[0, 2000]], scale: 0.2, x0: 0, contentW: 1000})).code_html
    stage.remove()
    T.ok(/div\.amark\.txt\.long span\.content \{[^}]*line-height:2/.test(pdf), 'export : règles des textes longs')
  } finally { restore() ; [long, court].forEach(m => AObjet.remove(m)) }
})

T.test('mise en forme : paragraphes, asciidoc, styles nommés, variables', async () => {
  const raw = 'Premier *gras* et _italique_, H~2~O, x^2^, `code`, #surligné#.__RET____RET__{.citation}Paragraphe stylé avec {.rouge}#un mot# dans {title}.'
  const long = await T.mark({type: 'txt', subtype: 'long', content: raw, top: 900, left: 300})
  try {
    const paras = span(long).querySelectorAll(':scope > div.para')
    T.eq(paras.length, 2, 'deux paragraphes (ligne vide)')
    const p1 = paras[0].innerHTML
    ;[['<b>gras</b>', 'gras'], ['<i>italique</i>', 'italique'], ['<sub>2</sub>', 'indice'], ['<sup>2</sup>', 'exposant'], ['<code>code</code>', 'code'], ['<mark>surligné</mark>', 'surligné']].forEach(([h, n]) => T.includes(p1, h, n))
    T.ok(paras[1].classList.contains('citation'), 'paragraphe stylé : classe « citation »')
    T.no(paras[1].textContent.includes('{.citation}'), 'marque de style retirée')
    T.ok(paras[1].querySelector('span.rouge') && paras[1].querySelector('span.rouge').textContent == 'un mot', 'style dans la ligne')
    T.no(paras[1].textContent.includes('{title}'), 'variable remplacée')
  } finally { AObjet.remove(long) }
})

T.test('feuille de styles de l’analyse : panneau, aperçu, OK, fichier, exports', async () => {
  const css0 = TextStyles.css
  const long = await T.mark({type: 'txt', subtype: 'long', content: '{.citation}Cité.__RET____RET__Texte avec {.rouge}#rouge#.', top: 1100, left: 300})
  try {
    // Menu « Marques » : « Styles des textes… », toujours accessible
    const opt = document.querySelector('#amark_menu option[value="textStyles"]')
    T.eq(opt && opt.textContent, 'Styles des textes…', 'menu « Marques »')
    // Bouton « Styles… » du panneau « Aspect » d'un texte long
    BorderEditor.open([long])
    const btn = [...document.querySelectorAll('#border_editor button')].find(b => b.textContent == 'Styles…')
    T.ok(btn, 'bouton « Styles… »')
    btn.click()
    BorderEditor.close()
    await T.until(() => document.querySelector('#text_styles_panel textarea'), 'panneau « Styles des textes »')
    // Explication et picto d'aide au-dessus du champ (#404)
    const intro = document.querySelector('#text_styles_panel div.text-styles-intro')
    T.eq(intro && intro.querySelector('span').textContent, 'Code CSS des sélecteurs à utiliser dans le texte.', 'explication')
    const help = intro && intro.querySelector('button.aide')
    T.eq(help && help.textContent, '?', 'picto d’aide')
    T.ok(intro.getBoundingClientRect().bottom <= document.querySelector('#text_styles_panel textarea').getBoundingClientRect().top, 'au-dessus du champ')
    help.click() ; await T.wait(200)
    T.ok((await T.invoke('test:openedUrls')).some(u => /long-texts-css/.test(u)), 'manuel, ancre « long-texts-css »')
    const area = document.querySelector('#text_styles_panel textarea')
    area.value = '.citation { font-style: italic; }\n.rouge { color: #ff0000; }'
    area.dispatchEvent(new Event('input'))
    const cit = span(long).querySelector('div.citation'), rouge = span(long).querySelector('span.rouge')
    T.eq(getComputedStyle(cit).fontStyle, 'italic', 'aperçu : .citation')
    T.eq(getComputedStyle(rouge).color, 'rgb(255, 0, 0)', 'aperçu : .rouge')
    document.querySelector('#text_styles_panel .btn-close').click()
    T.eq(getComputedStyle(rouge).color == 'rgb(255, 0, 0)', false, 'Renoncer : styles d’avant')
    TextStyles.open()
    const a2 = document.querySelector('#text_styles_panel textarea')
    a2.value = '.rouge { color: #ff0000; }' ; a2.dispatchEvent(new Event('input'))
    document.querySelector('#text_styles_panel .btn-default').click()
    await T.until(async () => (await T.readFile('styles.css') || '').includes('.rouge'), 'styles.css de l’analyse')
    T.eq(getComputedStyle(rouge).color, 'rgb(255, 0, 0)', 'OK : appliqué')
    // Hors des textes longs : sans effet
    const court = await T.mark({type: 'txt', subtype: 'size2', content: 'x', top: 1300, left: 300})
    court.contentSpan.innerHTML = '<span class="rouge">x</span>'
    T.no(getComputedStyle(court.contentSpan.firstChild).color == 'rgb(255, 0, 0)', 'portée : textes longs seulement')
    AObjet.remove(court)
    // Exports
    const stage = new Stage() ; await stage.build()
    const pdf = (await stage.pdfData({width: 210, height: 297, margin: 10, slices: [[0, 3000]], scale: 0.2, x0: 0, contentW: 1000})).code_html
    stage.prepareForSvg() ; stage.images = new Map()
    const svg = await stage.svgOf(stage.content.querySelector(`#${long.obj.id}`))
    stage.remove()
    T.ok(/@scope \(div\.amark\.txt\.long span\.content\)[\s\S]*\.rouge/.test(pdf), 'PDF : feuille de styles')
    T.ok(/fill="(#ff0000|rgb\(255, 0, 0\))"/i.test(svg), 'SVG : texte rouge')
  } finally {
    await TextStyles.save(css0)
    AObjet.remove(long)
  }
})

T.test('éditeur du texte long : ⌘ i / ⌘ b entourent la sélection (asciidoc)', async () => {
  const long = await T.mark({type: 'txt', subtype: 'long', content: 'mot', top: 300, left: 500})
  try {
    AObjet.deselectAll()
    long.edit()
    const ta = long.editor.textarea
    await T.until(() => document.activeElement === ta, 'champ actif')
    ta.setSelectionRange(0, ta.value.length)
    await T.invoke('test:realKey', {key: 'b', cmd: true})
    await T.until(() => ta.value == '*mot*', '⌘ b : *mot*')
    ta.setSelectionRange(0, ta.value.length)
    await T.invoke('test:realKey', {key: 'i', cmd: true})
    await T.until(() => ta.value == '_*mot*_', '⌘ i : _*mot*_')
    long.editor.onClickOK()
    await T.until(() => long.data.content == '_*mot*_', 'enregistré')
    T.ok(span(long).querySelector('i b, b i'), 'rendu : gras italique')
  } finally { AObjet.deselectAll() ; long.editor && !long.editor.obj.classList.contains('hidden') && long.editor.onClickCancel() ; AObjet.remove(long) }
})

T.test('colonnes visibles sur la table (bord du bloc, gouttières), jamais à l’export', async () => {
  const long = await T.mark({type: 'txt', subtype: 'long', content: 'Un texte en colonnes assez long pour remplir deux colonnes de texte sur la table.', top: 1500, left: 300})
  try {
    T.no(long.obj.querySelector('div.col-guides'), 'une colonne : aucun repère')
    long.data.columns = 2 ; long.data.gutter = 30 ; long.data.width = 600 ; long.applyWidth(600) ; long.applyTextLayout()
    await paint()
    const g = long.obj.querySelector('div.col-guides')
    T.ok(g, 'repères')
    T.eq(getComputedStyle(g).borderTopStyle, 'dotted', 'bord du bloc en pointillés')
    const lines = [...g.querySelectorAll('span.col-line')]
    T.eq(lines.length, 2, 'deux traits verticaux (bords de la gouttière)')
    T.eq(Math.round(lines[1].getBoundingClientRect().left - lines[0].getBoundingClientRect().left), 30, 'écart : la gouttière')
    T.eq(lines.map(l => getComputedStyle(l).borderLeftStyle), ['dotted', 'dotted'], 'pointillés')
    const stage = new Stage() ; await stage.build()
    T.no(stage.content.querySelector('.col-guides'), 'export : aucun repère')
    stage.remove()
    long.data.columns = 1 ; long.applyTextLayout()
    T.no(long.obj.querySelector('div.col-guides'), 'retour à une colonne : repères retirés')
  } finally { AObjet.remove(long) }
})

T.test('« Définir comme préférence » d’un texte long : tous ses réglages', async () => {
  const long = await T.mark({type: 'txt', subtype: 'long', content: 'Prefs', top: 1700, left: 300})
  try {
    BorderEditor.open([long])
    const rows = [...document.querySelectorAll('#border_editor .rows > div.row')]
    const colRow = rows.find(r => r.querySelector(':scope > label') && r.querySelector(':scope > label').textContent == 'Colonnes')
    const [c, g] = colRow.querySelectorAll('input.range-value')
    c.value = '3' ; c.dispatchEvent(new Event('input')) ; g.value = '15' ; g.dispatchEvent(new Event('input'))
    // (onglet « Disposition » : marges sur toute la largeur)
    const pads = [...document.querySelector('#border_editor div.row.full.names-row').querySelectorAll('span.multi-field input.range-value')]
    pads.forEach((f, i) => { f.value = String([5, 6, 7, 8][i]) ; f.dispatchEvent(new Event('input')) })
    await [...document.querySelectorAll('#border_editor button')].find(b => b.textContent == 'Définir comme préférence').click()
    await T.until(() => Number(Preferences.get('long_text_columns')) == 3, 'colonnes en préférence')
    T.eq(Number(Preferences.get('long_text_gutter')), 15, 'gouttière')
    T.eq(Preferences.get('long_text_padding'), '5 6 7 8', 'marges')
    T.eq([...ltRowIn().querySelectorAll('input.range-value')].map(f => f.value), ['5', '6', '7', '8'], 'section des préférences à jour')
    BorderEditor.close()
    T.eq([cs(long).columnCount, cs(long).paddingRight], ['3', '6px'], 'texte : réglages des préférences')
  } finally { BorderEditor.close() ; restore() ; AObjet.remove(long) }
})
