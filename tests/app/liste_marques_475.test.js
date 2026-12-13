// Liste des marques (#475) : ni bouton rouge ni Escape (fermeture par le
// menu et son raccourci) ; menu des types : sans Maj, type seul ; avec
// Maj, type ajouté (ou retiré)
const { AObjet } = await T.imp('AObjet')
const { Systeme } = await T.imp('Systeme')
const { MarksListPanel } = await T.imp('MarksListPanel')

const P = () => document.querySelector('#marks_list_panel')
const listed = () => [...P().querySelectorAll('tr.ml-row')].map(r => r.mark)
const types = () => [...new Set(listed().map(m => m.type))].sort()

T.test('ni bouton rouge, ni Escape ; fermeture par le menu', async () => {
  MarksListPanel.open() ; await MarksListPanel.built
  try {
    T.no(P().querySelector('span.panneau-close'), 'pas de bouton rouge')
    await T.invoke('test:realKey', {key: 'Escape'})
    await T.wait(150)
    T.ok(P(), 'Escape : toujours ouvert')
    const { AmarkMenu } = await T.imp('MenuAMark')
    AmarkMenu.onActivate_marksList()
    T.no(P(), 'menu : fermé')
  } finally { MarksListPanel.close() }
})

T.test('types : sans Maj, type seul ; avec Maj, cumulés ; Maj sur un type coché : retiré', async () => {
  const sys = Systeme.all[1]
  const ms = [
      await T.mark({type: 'acc', content: 'Y1', top: sys.top - 40, left: 300})
    , await T.mark({type: 'har', content: 'Y2', top: sys.top + sys.height + 20, left: 400})
    , await T.mark({type: 'mot', content: 'Y3', top: sys.top - 80, left: 500})
  ]
  AObjet.deselectAll()
  MarksListPanel.open() ; await MarksListPanel.built
  const sel = MarksListPanel.select
  try {
    MarksListPanel.chooseType('acc') ; await MarksListPanel.build()
    T.eq(types(), ['acc'], 'accords seuls')
    T.eq(sel.selectedOptions[0].textContent, 'Accord', 'menu : « Accord »')
    MarksListPanel.chooseType('har', true) ; await MarksListPanel.build()
    T.eq(types(), ['acc', 'har'], 'Maj : harmonies ajoutées')
    T.eq(sel.selectedOptions[0].textContent, 'Accord, Harmonie', 'menu : noms des types')
    MarksListPanel.chooseType('mot', true) ; await MarksListPanel.build()
    T.eq(types(), ['acc', 'har', 'mot'], 'Maj : motifs ajoutés')
    MarksListPanel.chooseType('har', true) ; await MarksListPanel.build()
    T.eq(types(), ['acc', 'mot'], 'Maj sur un type coché : retiré')
    const items = MarksListPanel.typeMenuItems
    T.eq(items.filter(i => i.checked).map(i => i.value).sort(), ['acc', 'mot'], 'menu natif : types cochés')
    T.no(items[0].checked, '« Tous » décoché')
    MarksListPanel.chooseType('har') ; await MarksListPanel.build()
    T.eq(types(), ['har'], 'sans Maj : type seul')
    MarksListPanel.chooseType('har', true) ; await MarksListPanel.build()
    T.ok(listed().length > 3 && MarksListPanel.typeMenuItems[0].checked, 'dernier type retiré : tous')
    T.eq(sel.selectedOptions[0].textContent, 'Tous', 'menu : « Tous »')
    MarksListPanel.chooseType('acc') ; MarksListPanel.chooseType('') ; await MarksListPanel.build()
    T.ok(MarksListPanel.typeMenuItems[0].checked, '« Tous » : tous')
    // Clic sur le menu : menu natif (pas celui du SELECT)
    const ev = new MouseEvent('mousedown', {bubbles: true, cancelable: true})
    const pop = MarksListPanel.popupTypes
    let called = false
    MarksListPanel.popupTypes = () => { called = true }
    try { sel.dispatchEvent(ev) } finally { MarksListPanel.popupTypes = pop }
    T.ok(called && ev.defaultPrevented, 'menu natif à la place du menu du SELECT')
  } finally { MarksListPanel.chooseType('') ; MarksListPanel.close() ; ms.forEach(m => AObjet.remove(m)) }
})
