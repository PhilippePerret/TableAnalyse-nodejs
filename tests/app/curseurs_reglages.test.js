// Réglages à curseur des boites d'édition (RangeField) :
// « <curseur> < [valeur] > », champ sans flèches, petits boutons (#349)
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { fromExportPt } = await T.imp('ExportSize')
// (taille du texte en pt d'export, #413)
const pxOf = pt => Math.round(fromExportPt(pt))

const fontPx = m => Math.round(parseFloat(getComputedStyle(m.contentSpan).fontSize))
const textRow = () => [...document.querySelectorAll('#border_editor .rows > *')].find(r => r.textContent.includes('Texte'))
const realClick = async el => { const r = el.getBoundingClientRect() ; await T.invoke('test:realClick', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}) }

T.test('curseur : « <curseur> < [valeur] > », champ sans flèches, petits boutons (#349)', async () => {
  window.scrollTo(0, 300)
  const mot = await T.mark({type: 'mot', content: 'ThèmeCurseur', top: window.scrollY + 200, left: 300})
  try {
    AObjet.deselectAll()
    BorderEditor.open([mot])
    document.querySelectorAll('#border_editor .rows > *').forEach(row => {
      const fields = row.querySelector('.fields')
      if ( !fields || !fields.querySelector('input[type="range"]') ) return
      // (« < [valeur] > » dans span.range-stepper, #390)
      const kids = Array.from(fields.children).flatMap(c => c.classList.contains('range-stepper') ? [...c.children] : [c]).filter(c => c.tagName != 'SPAN')
      T.eq(kids.map(c => c.tagName == 'INPUT' ? c.type : c.textContent), ['range', '<', 'text', '>'], `ordre (${row.querySelector('label').textContent})`)
      const xs = kids.map(c => c.getBoundingClientRect().left)
      T.ok(xs.every((x, i) => i == 0 || x > xs[i - 1]), 'de gauche à droite, sur une ligne')
    })
    const row = textRow()
    const field = row.querySelector('input.range-value')
    const [minus, plus] = row.querySelectorAll('button.range-step')
    T.eq(field.type, 'text', 'champ sans flèches')
    const range = row.querySelector('input[type="range"]')
    T.ok(range && range.min == '7' && range.max == '100', 'curseur de 7 à 100 pt d’export (#413)')
    T.eq([minus.offsetWidth, minus.offsetHeight, plus.offsetWidth, plus.offsetHeight], [22, 22, 22, 22], 'petits boutons (comme dans les préférences)')
    field.value = '8' ; field.dispatchEvent(new Event('input'))
    const before = Number(field.value)
    // (boite peinte avant les clics réels)
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 100))))
    await realClick(plus)
    await T.until(() => Number(field.value) == before + 0.5, '« > » : +0,5 (#453)')
    T.eq(fontPx(mot), pxOf(before + 0.5), 'aperçu immédiat')
    await realClick(minus) ; await realClick(minus)
    await T.until(() => Number(field.value) == before - 0.5, '« < » : -0,5 (#453)')
    T.eq(fontPx(mot), pxOf(before - 0.5), 'aperçu immédiat')
    T.ok(document.querySelector('#border_editor'), 'boite restée ouverte')
    // Bornes (7 à 100 pt d'export, #413)
    field.value = '8' ; field.dispatchEvent(new Event('input'))
    await realClick(minus) ; await realClick(minus)
    await T.until(() => Number(field.value) == 7, 'bas : bloqué au minimum (7 pt)')
    document.querySelector('#border_editor .btn-default').click()
    T.eq(mot.data.text_size, fromExportPt(7), 'OK : valeur gardée')
  } finally { BorderEditor.close() ; AObjet.remove(mot) ; window.scrollTo(0, 0) }
})

T.test('« < » et « > » collés au champ ; souris tenue : la valeur défile (#390)', async () => {
  window.scrollTo(0, 300)
  const mot = await T.mark({type: 'mot', content: 'Défilement', top: window.scrollY + 200, left: 300})
  try {
    AObjet.deselectAll()
    BorderEditor.open([mot])
    const row = textRow()
    const field = row.querySelector('input.range-value')
    const [minus, plus] = row.querySelectorAll('button.range-step')
    const gapL = field.getBoundingClientRect().left - minus.getBoundingClientRect().right
    const gapR = plus.getBoundingClientRect().left - field.getBoundingClientRect().right
    T.ok(gapL <= 4 && gapR <= 4, `boutons collés au champ (${gapL}, ${gapR})`)
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 100))))
    field.value = '8' ; field.dispatchEvent(new Event('input'))
    const before = Number(field.value)
    const r = plus.getBoundingClientRect()
    await T.invoke('test:realHold', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), ms: 1000})
    const after = Number(field.value)
    T.ok(after - before >= 2.5, `souris tenue sur « > » : défilement (${before} → ${after})`)
    T.eq(fontPx(mot), pxOf(after), 'aperçu suivi')
    await new Promise(r => setTimeout(r, 300))
    T.eq(Number(field.value), after, 'souris relâchée : arrêt')
    // Un clic : un seul pas
    const r2 = minus.getBoundingClientRect()
    await T.invoke('test:realClick', {x: Math.round(r2.left + r2.width / 2), y: Math.round(r2.top + r2.height / 2)})
    T.eq(Number(field.value), after - 0.5, 'clic : un seul pas')
  } finally { BorderEditor.close() ; AObjet.remove(mot) }
})
