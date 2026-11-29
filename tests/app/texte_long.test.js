// Texte long : édition dans une zone de texte (textarea), à la création
// (type « Texte » donné d'avance ou choisi) comme à la réédition (#331)
const { AMark } = await T.imp('AMark')
const { AMark_Editor } = await T.imp('AMark_Editor')
const { AObjet } = await T.imp('AObjet')

const ev = {pageX: 600, pageY: 700, clientX: 600, clientY: 700}
const newIds = () => { const before = new Set(AObjet.items.map(m => m.id)) ; return () => AObjet.items.find(m => !before.has(m.id)) }
const shown = el => getComputedStyle(el).display != 'none'
const checkLong = (e, label) => {
  T.ok(e.obj.classList.contains('longtext'), `${label} : panneau texte long`)
  T.ok(shown(e.textarea), `${label} : zone de texte`)
  T.no(shown(e.textField), `${label} : pas le champ d’une ligne`)
}

T.test('création, type « Texte » donné d’avance (type bloqué, lettre tenue) : zone de texte', async () => {
  const found = newIds()
  const ed = new AMark_Editor({event: ev, type: 'txt', onReleaseMethod: AMark.createNew.bind(AMark, ev)})
  ed.proceed()
  ed.onChooseSubtype('long')
  await T.wait(100)
  const e = ed.editorOfAMarkContent
  checkLong(e, 'création')
  e.textarea.value = 'Ligne une\nLigne deux'
  e.onClickOK()
  const m = found()
  T.eq(m && m.data.subtype, 'long', 'texte long créé')
  T.includes(m && m.content, 'Ligne deux', 'deux lignes')
  m && AObjet.remove(m)
})

T.test('création, type choisi dans la liste : zone de texte', async () => {
  const found = newIds()
  const ed = new AMark_Editor({event: ev, onReleaseMethod: AMark.createNew.bind(AMark, ev)})
  ed.proceed()
  ed.onChooseType('txt')
  ed.onChooseSubtype('long')
  await T.wait(100)
  checkLong(ed.editorOfAMarkContent, 'type choisi')
  ed.editorOfAMarkContent.onClickCancel()
  const m = found() ; m && AObjet.remove(m)
})

T.test('réédition d’un texte long : zone de texte ; texte court : champ d’une ligne', async () => {
  const long = await T.mark({type: 'txt', subtype: 'long', content: 'Un__RET__deux', top: 800, left: 400})
  long.edit() ; await T.wait(100)
  checkLong(long.editor, 'réédition')
  long.editor.onClickCancel()
  const court = await T.mark({type: 'txt', subtype: 'size3', content: 'Court', top: 900, left: 400})
  court.edit() ; await T.wait(100)
  T.no(court.editor.obj.classList.contains('longtext'), 'texte court : panneau normal')
  T.ok(shown(court.editor.textField), 'texte court : champ d’une ligne')
  court.editor.onClickCancel()
  ;[long, court].forEach(m => AObjet.remove(m))
})
