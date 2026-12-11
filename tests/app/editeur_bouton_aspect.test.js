// Bouton « Aspect… » des panneaux de marque, à gauche après « Renoncer »
// (#452) : aspect réglé avant même de poser la marque
const { AMark } = await T.imp('AMark')
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const ed = () => document.querySelector('div.mini_editeur:not(.hidden)')

T.test('création d’un motif : « Aspect… » après « Renoncer », aspect réglé appliqué à la marque créée', async () => {
  window.scrollTo(0, 0)
  const before = new Set(AObjet.items.map(m => m.id))
  AMark.createNew({pageX: 300, pageY: 200, clientX: 300, clientY: 200}, undefined, {type: 'mot'})
  await T.until(() => ed() && !ed().querySelector('button.aspect').classList.contains('hidden'), 'bouton « Aspect… »')
  const btn = ed().querySelector('button.aspect'), cancel = ed().querySelector('button.cancel'), ok = ed().querySelector('button.ok')
  T.eq(btn.textContent, 'Aspect…', 'libellé')
  T.ok(btn.getBoundingClientRect().left > cancel.getBoundingClientRect().right && btn.getBoundingClientRect().right < ok.getBoundingClientRect().left - 100, 'après « Renoncer », à gauche')
  ed().querySelector('textarea.short-text').value = 'Motif aspect'
  btn.click()
  await T.until(() => BorderEditor.panel, 'panneau « Aspect »')
  BorderEditor.width.value = 6 ; BorderEditor.marks[0].previewBorder({width: 6})
  document.querySelector('#border_editor div.buttons .btn-default').click()
  T.eq(AObjet.items.filter(m => !before.has(m.id)).length, 0, 'aucune marque provisoire restée')
  ed().querySelector('button.ok').click()
  await T.until(() => AObjet.items.some(m => !before.has(m.id)), 'motif créé')
  const m = AObjet.items.find(m => !before.has(m.id))
  try {
    T.eq(m.content, 'Motif aspect', 'contenu')
    T.eq(m.data.border && m.data.border.width, 6, 'épaisseur réglée avant la création')
    T.eq(getComputedStyle(m.obj).borderTopWidth, '6px', 'affichée')
  } finally { AObjet.remove(m) }
})

T.test('édition d’un motif : « Aspect… » ouvre son panneau ; accord : pas de bouton', async () => {
  const m = await T.mark({type: 'mot', content: 'M', top: 600, left: 400})
  const a = await T.mark({type: 'acc', content: 'C', top: 600, left: 900})
  try {
    AObjet.deselectAll()
    m.edit()
    await T.until(() => ed() && !ed().querySelector('button.aspect').classList.contains('hidden'), 'bouton')
    ed().querySelector('button.aspect').click()
    await T.until(() => BorderEditor.panel, 'panneau « Aspect »')
    T.eq(BorderEditor.marks[0], m, 'du motif')
    BorderEditor.close() ; ed().querySelector('button.cancel').click()
    a.edit()
    await T.wait(200)
    T.ok(ed().querySelector('button.aspect').classList.contains('hidden'), 'accord : pas de bouton')
    ed().querySelector('button.cancel').click()
  } finally { AObjet.remove(m) ; AObjet.remove(a) }
})
