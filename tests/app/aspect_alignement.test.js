// « Aspect » : alignement du texte des marques à texte alignable (#348) :
// motif, segment horizontal, emprunt, cellule, texte dans un cadre
// (gauche, centre, droite) ; textes (justifié en plus). Pas pour les
// marques sans texte alignable.
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { AnalyseSaver } = await T.imp('AnalyseSaver')
const { Stage } = await T.imp('Exporter')

const LONG = 'Texte assez long pour passer tout seul à la ligne dans sa largeur fixée, avec encore quelques mots ici.'
const labels = m => m.contextMenuItems.map(i => i.label).filter(Boolean)
const rows = () => [...document.querySelectorAll('#border_editor .rows > .row:not(.buttons-row)')].map(r => { const l = r.querySelector(':scope > label') ; return l ? l.textContent : null })
const alignRow = () => { const i = document.querySelector('#border_editor input[name="mark-align"]') ; return i && (i.closest('.row') || i.closest('.fields')) }
const choices = () => alignRow() ? [...alignRow().querySelectorAll('input[type="radio"]')].map(i => i.value) : []
const paint = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 100))))
const realClick = async el => { await paint() ; const r = el.getBoundingClientRect() ; await T.invoke('test:realClick', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}) }
// Lignes du texte de la marque (rectangles), et cadre de référence : la
// marque (texte : son span)
const lines = m => { const rg = document.createRange() ; rg.selectNodeContents(m.contentSpan) ; return [...rg.getClientRects()].filter(r => r.width > 1) }
const frame = m => (m.type == 'txt' ? m.contentSpan : m.obj).getBoundingClientRect()
const sideOf = m => {
  const f = frame(m), ls = lines(m)
  // Plusieurs lignes : bords gauches, droits ou centres alignés
  const tops = [...new Set(ls.map(r => Math.round(r.top)))]
  if ( tops.length > 1 ) {
    const ends = tops.map(t => { const rs = ls.filter(r => Math.round(r.top) == t) ; return [Math.min(...rs.map(r => r.left)), Math.max(...rs.map(r => r.right))] })
    const spread = a => Math.max(...a) - Math.min(...a)
    if ( spread(ends.map(e => e[0])) <= 2 ) return 'left'
    if ( spread(ends.map(e => e[1])) <= 2 ) return 'right'
    if ( spread(ends.map(e => (e[0] + e[1]) / 2)) <= 2 ) return 'center'
    return '?'
  }
  const l = Math.min(...ls.map(r => r.left)), r = Math.max(...ls.map(r => r.right))
  const dl = l - f.left, dr = f.right - r
  if ( Math.abs(dl - dr) <= 20 ) return 'center'
  return dl < dr ? 'left' : 'right'
}
const pick = async v => { await realClick(alignRow().querySelector(`input[value="${v}"]`)) ; await T.until(() => alignRow().querySelector('input:checked').value == v, `choix ${v}`) }
const ok = async () => { await realClick(document.querySelector('#border_editor .btn-default')) ; await T.until(() => !document.querySelector('#border_editor'), 'OK') }

T.test('« Aspect » et alignement : seulement pour les textes alignables (#348)', async () => {
  window.scrollTo(0, 0)
  const ms = {
      seg: await T.mark({type: 'seg', subtype: 'h-up', content: 'seg', top: 200, left: 300})
    , emp: await T.mark({type: 'emp', content: 'Emp', top: 200, left: 600})
    , cel: await T.mark({type: 'bbx', subtype: 'cel', content: 'cel', top: 200, left: 800})
    , bxt: await T.mark({type: 'bbx', subtype: 'bxt', content: 'bxt', top: 200, left: 1200})
    , mot: await T.mark({type: 'mot', content: 'mot', top: 500, left: 300})
    , txt: await T.mark({type: 'txt', subtype: 'size1', content: 'txt', top: 500, left: 700})
    , long: await T.mark({type: 'txt', subtype: 'long', content: LONG, top: 500, left: 900})
  }
  const none = {
      segv: await T.mark({type: 'seg', subtype: 'v-left', content: 'v', top: 800, left: 300})
    , cir: await T.mark({type: 'cir', top: 800, left: 500})
    , mod: await T.mark({type: 'mod', content: 'G', top: 800, left: 700})
    , prt: await T.mark({type: 'frm', subtype: 'prt', content: 'Partie', top: 800, left: 900})
    , mes: await T.mark({type: 'txt', subtype: 'mes', content: '12', top: 800, left: 1100})
  }
  try {
    AObjet.deselectAll()
    for ( const [k, m] of Object.entries(ms) ) {
      T.ok(m && labels(m).includes('Aspect…'), `${k} : « Aspect… »`)
      BorderEditor.open([m])
      T.eq(choices(), ['txt', 'long'].includes(k) ? ['left', 'center', 'right', 'justify'] : ['left', 'center', 'right'], `${k} : choix d’alignement`)
      BorderEditor.close()
    }
    // Textes : panneau propre (#390), titre « Aspect »
    BorderEditor.open([ms.txt])
    T.eq(rows(), ['', '', '', '', 'Pleine largeur', 'Colonnes', null, 'Type', 'Côtés', 'Épaisseur', 'Intensité', 'Intensité', 'Rotation'], 'texte : rangées des onglets du panneau des textes')
    T.eq(document.querySelector('#border_editor .panneau-title, #border_editor span.panneau-title').textContent, 'Aspect', 'titre « Aspect »')
    T.eq([...alignRow().querySelectorAll('label.align-choice')].map(l => l.textContent.trim()), ['', '', '', ''], 'pictos seuls, sans mot (#390)')
    T.eq([...alignRow().querySelectorAll('label.align-choice')].map(l => l.title), ['gauche', 'centre', 'droite', 'justifié'], 'mots en infobulle')
    T.ok([...alignRow().querySelectorAll('label.align-choice')].every(l => l.querySelector('svg.align-picto')), 'pictos')
    BorderEditor.close()
    for ( const [k, m] of Object.entries(none) ) {
      T.ok(m, `${k} créée`)
      if ( !m ) continue
      T.no(m.textAligns, `${k} : pas d’alignement`)
      if ( labels(m).includes('Aspect…') ) {
        BorderEditor.open([m]) ; T.no(alignRow(), `${k} : pas de réglage « Alignement »`) ; BorderEditor.close()
      }
    }
    // Plusieurs marques : choix communs
    BorderEditor.open([ms.txt, ms.seg])
    T.eq(choices(), ['left', 'center', 'right'], 'texte + segment : choix communs')
    BorderEditor.close()
  } finally {
    BorderEditor.close()
    ;[...Object.values(ms), ...Object.values(none)].filter(Boolean).forEach(m => AObjet.remove(m))
  }
})

T.test('alignement réglé dans « Aspect » : aperçu, Renoncer, OK, défaut, enregistré, export (#348)', async () => {
  // (textes longs : alignement par défaut des préférences, ici à gauche)
  const { Preferences } = await T.imp('Preferences')
  const { PreferencesPanel } = await T.imp('PreferencesPanel')
  const align0 = Preferences.get('long_text_align')
  Preferences.set('long_text_align', 'left') ; PreferencesPanel.updateStylesInHead()
  window.scrollTo(0, 400)
  const y = window.scrollY
  const specs = {
      seg: {type: 'seg', subtype: 'h-up', content: 'SegAl', top: y + 150, left: 300, def: 'center'}
    , emp: {type: 'emp', content: 'EmpAl', top: y + 120, left: 600, def: 'left'}
    , cel: {type: 'bbx', subtype: 'cel', content: 'CelAl', top: y + 150, left: 800, def: 'left'}
    , bxt: {type: 'bbx', subtype: 'bxt', content: 'BxtAl', top: y + 120, left: 1200, def: 'center'}
    , txt: {type: 'txt', subtype: 'long', content: LONG, top: y + 400, left: 300, width: 320, def: 'left'}
  }
  const ms = {}
  for ( const [k, p] of Object.entries(specs) ) ms[k] = await T.mark(Object.assign({}, p))
  try {
    AObjet.deselectAll()
    ms.txt.obj.style.width = '320px' ; ms.txt.contentSpan.style.width = '300px'
    await paint()
    for ( const [k, m] of Object.entries(ms) ) {
      const def = specs[k].def
      T.eq(sideOf(m), def, `${k} : ${def} par défaut`)
      BorderEditor.open([m])
      T.eq(alignRow().querySelector('input:checked').value, def, `${k} : choix coché par défaut`)
      const other = def == 'left' ? 'right' : 'left'
      await pick(other)
      T.eq(sideOf(m), other, `${k} : aperçu ${other}`)
      BorderEditor.close()
      T.eq(sideOf(m), def, `${k} : Renoncer`)
      BorderEditor.open([m])
      await pick('right')
      await ok()
      T.eq(sideOf(m), 'right', `${k} : OK, à droite`)
      T.eq(m.data.align, 'right', `${k} : dans les données`)
      m.rebuild()
      T.eq(sideOf(m), 'right', `${k} : reconstruite, à droite`)
      // Valeur par défaut
      BorderEditor.open([m])
      await realClick([...document.querySelectorAll('#border_editor button')].find(b => b.textContent == 'Valeurs par défaut'))
      T.eq(sideOf(m), def, `${k} : Valeur par défaut (aperçu)`)
      await ok()
      T.no(m.data.align, `${k} : Valeur par défaut, OK : rien dans les données`)
    }
    // Texte justifié : lignes (sauf la dernière) sur toute la largeur
    BorderEditor.open([ms.txt])
    await pick('justify')
    await ok()
    T.eq(ms.txt.data.align, 'justify', 'justifié : dans les données')
    const f = ms.txt.contentSpan.getBoundingClientRect(), ls = lines(ms.txt)
    const tops = [...new Set(ls.map(r => Math.round(r.top)))]
    T.ok(tops.length >= 3, `texte sur plusieurs lignes (${tops.length})`)
    const lineEnds = tops.slice(0, -1).map(t => Math.max(...ls.filter(r => Math.round(r.top) == t).map(r => r.right)))
    // (bord droit du texte : marge intérieure des textes longs déduite)
    const padR = parseFloat(getComputedStyle(ms.txt.contentSpan).paddingRight) || 0
    T.ok(lineEnds.every(r => Math.abs(f.right - padR - r) <= 3), 'justifié : lignes jusqu’au bord droit')
    // Enregistrement
    BorderEditor.open([ms.seg]) ; await pick('right') ; await ok()
    await AnalyseSaver.save()
    const yaml = await T.readFile('analyse_tags.yaml')
    T.includes(yaml, 'align: right', 'enregistré (right)')
    T.includes(yaml, 'align: justify', 'enregistré (justify)')
    // Export : position du texte dans le SVG suit l'alignement
    const opts = {mode: 'book', width: 210, height: 297, margin: 10, gap: 20}
    const xOf = async () => {
      const stage = new Stage()
      await stage.build() ; stage.respace(opts)
      const svg = (await stage.svgPages(stage.layout(opts))).join('')
      stage.remove()
      const m = svg.match(/<text x="([\d.]+)"[^>]*>SegAl</)
      return m && Number(m[1])
    }
    const xRight = await xOf()
    BorderEditor.open([ms.seg]) ; await pick('left') ; await ok()
    const xLeft = await xOf()
    T.ok(xRight && xLeft && xRight - xLeft > 50, `export : texte à droite (${xRight}) / à gauche (${xLeft})`)
  } finally {
    BorderEditor.close()
    Object.values(ms).filter(Boolean).forEach(m => AObjet.remove(m))
    window.scrollTo(0, 0)
    Preferences.set('long_text_align', align0) ; PreferencesPanel.updateStylesInHead()
  }
})
