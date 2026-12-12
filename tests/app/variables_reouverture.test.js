// Variables de mesure (#405) : {<v>-count} et {mesures(<v>)} avec des
// cercles, aussi à la réouverture de l'analyse (T.phase) ; copie et
// duplication sans variable (#406) ; marque invisible (#407)
const { AObjet } = await T.imp('AObjet')
const { AnalyseSaver } = await T.imp('AnalyseSaver')
const { Variables } = await T.imp('Variables')
const { Forme } = await T.imp('Forme')
const { Systeme } = await T.imp('Systeme')

const byContent = c => AObjet.items.find(m => m.isMark && m.content == c)

if ( T.phase == 1 ) {

  T.test('cercles de variable « fond » : {fond-count}, {mesures(fond)}', async () => {
    const s = Systeme.all[1]
    const c1 = await T.mark({type: 'cir', top: s.top + 20, left: 400})
    const c2 = await T.mark({type: 'cir', top: s.top + 20, left: 1200})
    c1.setVariable('fond') ; c2.setVariable('fond')
    const txt = await T.mark({type: 'txt', subtype: 'size2', content: 'Fonds : {fond-count}, {mesures(fond)}', top: 300, left: 300})
    const nums = [Forme.measureOf(c1), Forme.measureOf(c2)]
    T.ok(nums.every(n => n > 0), `mesures (${nums})`)
    T.eq(Variables.valueOf('fond-count'), '2', 'nombre de marques')
    T.eq(txt.contentSpan.textContent, `Fonds : 2, mes. ${nums[0]} et ${nums[1]}`, 'texte')
    await AnalyseSaver.save()
  })

  T.test('copie, duplication : sans la variable de l’original (#406)', async () => {
    const { MarksClipboard } = await T.imp('MarksClipboard')
    const mot = await T.mark({type: 'mot', content: 'Original', top: 1500, left: 300})
    mot.setVariable('orig')
    try {
      AObjet.deselectAll() ; AObjet.addToSelection(mot)
      MarksClipboard.copy() ; MarksClipboard.paste()
      const copie = AObjet.selection[0]
      T.ok(copie && copie !== mot, 'copie collée')
      T.no('variable' in copie.data, 'copie : sans variable')
      T.eq(mot.data.variable, 'orig', 'original : garde sa variable')
      AObjet.remove(copie)
      // Duplication (Alt + glisser)
      mot.obj.scrollIntoView({block: 'center'})
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 100))))
      const r = mot.obj.getBoundingClientRect()
      AObjet.deselectAll()
      const n = AObjet.items.length
      await T.invoke('test:realDrag', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), dx: 0, dy: 120, modifiers: ['alt']})
      const dup = AObjet.items.find(m => m.isMark && m !== mot && m.content == 'Original')
      T.ok(AObjet.items.length > n && dup, 'duplication')
      T.no(dup && 'variable' in dup.data, 'duplication : sans variable')
      dup && AObjet.remove(dup)
      // Couper puis coller : un déplacement, la variable reste
      AObjet.deselectAll() ; AObjet.addToSelection(mot)
      MarksClipboard.cut() ; MarksClipboard.paste()
      const moved = AObjet.selection[0]
      T.eq(moved && moved.data.variable, 'orig', 'couper-coller : variable gardée')
      moved && AObjet.remove(moved)
    } finally { AObjet.get(mot.id) && AObjet.remove(mot) }
  })

  T.test('marque invisible : traits en pointillé léger sur la table, rien à l’export (#407, #409)', async () => {
    const { BorderEditor } = await T.imp('BorderEditor')
    const { Stage } = await T.imp('Exporter')
    const mot = await T.mark({type: 'mot', content: 'Invisible', top: 1700, left: 300})
    try {
      T.eq(getComputedStyle(mot.obj).borderLeftStyle, 'solid', 'visible : trait continu')
      BorderEditor.open([mot])
      const row = [...document.querySelectorAll('#border_editor .rows > div.row')].find(r => r.querySelector('label').textContent == 'Traits')
      const sel = row.querySelector('select') ; sel.value = 'transparent' ; sel.dispatchEvent(new Event('change'))
      document.querySelector('#border_editor .btn-default').click()
      const cs = getComputedStyle(mot.obj)
      T.eq(cs.borderLeftStyle, 'dotted', 'traits en pointillé')
      T.eq(cs.borderLeftColor, 'rgba(0, 0, 0, 0.45)', 'léger, mais visible')
      T.eq(cs.outlineStyle, 'none', 'aucun contour en plus')
      const st = new Stage() ; await st.build()
      const clone = st.content.querySelector(`#${mot.obj.id}`)
      T.no(clone.classList.contains('invisible-line'), 'export : classe retirée')
      T.eq(getComputedStyle(clone).borderLeftColor, 'rgba(0, 0, 0, 0)', 'export : traits invisibles')
      st.remove()
      // Trait remis : plus de contour
      BorderEditor.open([mot])
      const row2 = [...document.querySelectorAll('#border_editor .rows > div.row')].find(r => r.querySelector('label').textContent == 'Traits')
      const s2 = row2.querySelector('select') ; s2.value = 'solid' ; s2.dispatchEvent(new Event('change'))
      document.querySelector('#border_editor .btn-default').click()
      T.eq(getComputedStyle(mot.obj).borderLeftStyle, 'solid', 'trait remis : continu')
    } finally { AObjet.remove(mot) }
  })

} else {

  T.test('réouverture : {fond-count}, {mesures(fond)} calculés une fois les systèmes placés (#405)', async () => {
    const txt = byContent('Fonds : {fond-count}, {mesures(fond)}')
    T.ok(txt, 'texte retrouvé')
    const cercles = AObjet.items.filter(m => m.isMark && m.data.variable == 'fond')
    T.eq(cercles.length, 2, 'cercles retrouvés')
    const nums = cercles.map(c => Forme.measureOf(c)).sort((a, b) => a - b)
    await T.until(() => txt.contentSpan.textContent == `Fonds : 2, mes. ${nums[0]} et ${nums[1]}`, `texte (${txt.contentSpan.textContent})`)
  })
}
