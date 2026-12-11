// « < » et « > » : le curseur suit la valeur, dans tous les panneaux (#459)
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const center = el => { const r = el.getBoundingClientRect() ; return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)} }

// Toutes les rangées « curseur + < [valeur] > » de +panel+ : vrais clics
const checkPanel = async (panel, label) => {
  const steppers = [...panel.querySelectorAll('span.range-stepper')].filter(st => st.parentNode.querySelector(':scope > input[type="range"]'))
  T.ok(steppers.length > 0, `${label} : curseurs`)
  for ( const st of steppers ) {
    const range = st.parentNode.querySelector(':scope > input[type="range"]')
    const field = st.querySelector('input.range-value'), [minus, plus] = st.querySelectorAll('button.range-step')
    const name = (st.closest('.row') && st.closest('.row').querySelector('label') || {}).textContent
    // (valeur au milieu de la plage)
    const mid = (Number(range.min) + Number(range.max)) / 2
    field.value = String(Math.round(mid)) ; field.dispatchEvent(new Event('input'))
    st.scrollIntoView({block: 'center'}) ; await T.wait(50)
    const before = Number(range.value)
    await T.invoke('test:realClick', center(plus)) ; await T.invoke('test:realClick', center(plus))
    T.eq(Number(range.value), Number(field.value), `${label}, ${name} : curseur = valeur après « > »`)
    T.ok(Number(range.value) > before, `${label}, ${name} : curseur avancé (${before} → ${range.value})`)
    await T.invoke('test:realClick', center(minus))
    T.eq(Number(range.value), Number(field.value), `${label}, ${name} : curseur = valeur après « < »`)
  }
}

T.test('panneau « Aspect » d’un motif', async () => {
  window.scrollTo(0, 0)
  const m = await T.mark({type: 'mot', content: 'M', top: 300, left: 300})
  try {
    AObjet.deselectAll()
    BorderEditor.open([m])
    await checkPanel(document.querySelector('#border_editor'), 'Aspect')
  } finally { BorderEditor.close() ; AObjet.remove(m) }
})

T.test('panneau « Liaison », distance des numéros de mesure, animation', async () => {
  const { Liaison } = await T.imp('Liaison')
  const { LiaisonEditor } = await T.imp('LiaisonEditor')
  const { Systeme } = await T.imp('Systeme')
  const { MeasureOffsetEditor } = await T.imp('MeasureOffsetEditor')
  window.scrollTo(0, 0)
  const a = await T.mark({type: 'txt', content: 'Un', top: 300, left: 300})
  const b = await T.mark({type: 'txt', content: 'Deux', top: 400, left: 700})
  let lia
  try {
    AObjet.deselectAll() ; AObjet.addToSelection(a) ; AObjet.addToSelection(b)
    lia = Liaison.link(AObjet.selection)
    await T.wait(300)
    lia || T.ok(false, 'liaison')
    await checkPanel(document.querySelector('#liaison_editor'), 'Liaison')
    LiaisonEditor.close()
    Systeme.all[1].editMeasureOffset()
    await T.wait(200)
    await checkPanel(document.querySelector('#measure_offset_editor'), 'Distance')
    MeasureOffsetEditor.close()
  } finally { lia && lia.remove() ; AObjet.remove(a) ; AObjet.remove(b) }
})

T.test('curseur redessiné à chaque changement par « < » / « > » (#459)', async () => {
  const { RangeField } = await T.imp('RangeField')
  const f = new RangeField({min: 0, max: 100, value: 50})
  document.body.appendChild(f.range)
  try {
    f.value = 60
    T.eq(f.range.style.opacity, '0.999', 'redessin demandé')
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
    T.eq(f.range.style.opacity, '', 'puis rendu normal')
    T.eq(f.range.value, '60', 'valeur')
  } finally { f.range.remove() }
})
