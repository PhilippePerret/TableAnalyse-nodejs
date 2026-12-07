// Saisie rapide (clavier, #260, cf. .claude/saisie_rapide_260.md) : menu
// « Marques > Saisie », clavier de la langue, marque glissée sur une
// touche, touche tenue + clic, touche vide en rouge, touche vidée,
// affectations de l'analyse
const { QuickKeyboard } = await T.imp('QuickKeyboard')
const { InputMenu } = await T.imp('MenuAMark')
const { AObjet } = await T.imp('AObjet')
const { AMark_Editor } = await T.imp('AMark_Editor')
const { Preferences } = await T.imp('Preferences')
const { HeldLetter } = await T.imp('HeldLetter')

const kb = () => document.querySelector('#quick_keyboard')
const keyEl = l => kb().querySelector(`.qk-key[data-letter="${l}"]`)
const center = el => { const r = el.getBoundingClientRect() ; return {x: r.left + r.width / 2, y: r.top + r.height / 2} }
const kev = (type, key) => document.body.dispatchEvent(new KeyboardEvent(type, {bubbles: true, cancelable: true, key, code: `Key${key.toUpperCase()}`}))
const click = (x = 700, y = 500) => {
  for ( const type of ['mousedown', 'mouseup', 'click'] ) T.mouse(document.body, type, {clientX: x, clientY: y, pageX: x, pageY: y + window.scrollY, detail: 1})
}
const newIds = () => { const before = new Set(AObjet.items.map(m => m.id)) ; return () => AObjet.items.filter(m => !before.has(m.id)) }
const setMode = (m) => { const o = Array.from(InputMenu.menu.options).find(o => o.value == m) ; InputMenu.menu.value = m ; InputMenu.menu.dispatchEvent(new Event('change')) ; return o }

T.test('menu « Marques > Saisie » : « Normal », « Rapide (clavier) »', async () => {
  const opts = Array.from(document.querySelectorAll('select#input_menu option')).slice(1)
  T.eq(opts.map(o => o.textContent), ['Normal', 'Rapide (clavier)'], 'choix')
  T.ok(document.querySelector('select#amark_menu option[data-submenu="input_menu"]'), 'sous-menu de « Marques »')
  T.eq(QuickKeyboard.mode, 'normal', 'normal par défaut')
  T.ok(!kb() || kb().hidden, 'normal : pas de clavier')
  setMode('quick')
  T.eq(opts.find(o => o.value == 'quick').dataset.checked, 'true', 'rapide coché')
  T.ok(kb() && !kb().hidden, 'rapide : clavier affiché')
  setMode('normal')
  T.ok(kb().hidden, 'retour au normal : clavier masqué')
})

T.test('clavier de la langue, rangées décalées', async () => {
  setMode('quick')
  T.eq(Array.from(kb().querySelectorAll('.qk-row')).map(r => Array.from(r.querySelectorAll('.qk-key')).map(k => k.dataset.letter).join('')), ['azert', 'qsdfg', 'wxcvb'], 'AZERTY (français)')
  const x = r => kb().querySelector(`.qk-row.r${r} .qk-key`).getBoundingClientRect().left
  T.ok(x(1) < x(2) && x(2) < x(3), 'rangées décalées')
  T.eq(keyEl('a').querySelector('.qk-letter').textContent, 'a', 'nom de la touche')
  setMode('normal')
})

T.test('marque glissée sur une touche : affectée, et la marque revient à sa place', async () => {
  setMode('quick')
  try {
    const m = await T.mark({type: 'acc', content: 'Am7', top: 900, left: 700})
    m.data.css = ['ungray']
    const {top, left} = m
    const from = center(m.obj), to = center(keyEl('z'))
    T.mouse(m.obj, 'mousedown', {clientX: from.x, clientY: from.y})
    T.mouse(document, 'mousemove', {clientX: from.x + 20, clientY: from.y + 20})
    T.mouse(document, 'mousemove', {clientX: to.x, clientY: to.y})
    T.mouse(document, 'mouseup', {clientX: to.x, clientY: to.y})
    T.eq([m.top, m.left], [top, left], 'marque à sa place (données)')
    T.eq([parseInt(m.obj.style.top), parseInt(m.obj.style.left)], [top, left], 'marque à sa place (affichage)')
    const d = QuickKeyboard.dataOf('z')
    T.eq([d && d.type, d && d.content, d && d.css], ['acc', 'Am7', ['ungray']], 'toute la marque affectée')
    T.no(d && ('id' in d || 'top' in d || 'left' in d), 'ni identifiant ni place')
    T.no(keyEl('z').classList.contains('empty'), 'touche affectée')
    T.ok(keyEl('z').querySelector('.qk-mark div.amark.acc'), 'marque affichée dans la touche')
    T.eq(keyEl('z').title, 'Am7', 'texte au survol')
    T.eq((Preferences.getData().quick_keys || {}).z.content, 'Am7', 'affectation enregistrée avec l’analyse')
    AObjet.remove(m)
  } finally { setMode('normal') }
})

T.test('#263 : marque relâchée SUR la touche (au-dessus du clavier) : affectée, déplacement terminé', async () => {
  setMode('quick')
  try {
    QuickKeyboard.clear('x')
    const m = await T.mark({type: 'acc', content: 'G7', top: 900, left: 700})
    const {top, left} = m
    const from = center(m.obj), to = center(keyEl('x'))
    T.mouse(m.obj, 'mousedown', {clientX: from.x, clientY: from.y, pageX: from.x, pageY: from.y + window.scrollY})
    T.mouse(document, 'mousemove', {clientX: from.x + 20, clientY: from.y + 20, pageX: from.x + 20, pageY: from.y + 20 + window.scrollY})
    T.mouse(document, 'mousemove', {clientX: to.x, clientY: to.y, pageX: to.x, pageY: to.y + window.scrollY})
    const over = document.elementFromPoint(to.x, to.y)
    T.ok(over && m.obj.contains(over), 'marque déplacée au-dessus du clavier')
    T.mouse(keyEl('x'), 'mouseup', {clientX: to.x, clientY: to.y, pageX: to.x, pageY: to.y + window.scrollY})
    const d = QuickKeyboard.dataOf('x')
    T.eq(d && d.content, 'G7', 'marque affectée à la touche')
    T.eq([m.top, m.left], [top, left], 'marque à sa place')
    T.mouse(document, 'mousemove', {clientX: 300, clientY: 300, pageX: 300, pageY: 300 + window.scrollY})
    T.eq([parseInt(m.obj.style.top), parseInt(m.obj.style.left)], [top, left], 'la marque ne suit plus la souris')
    AObjet.remove(m)
    QuickKeyboard.clear('x')
  } finally { setMode('normal') }
})

T.test('#263 : clavier déplacé puis relâché : reposé, ne suit plus la souris', async () => {
  setMode('quick')
  try {
    const o = kb(), r0 = o.getBoundingClientRect()
    const x = r0.left + 4, y = r0.top + 4
    T.mouse(o, 'mousedown', {clientX: x, clientY: y, pageX: x, pageY: y})
    T.mouse(document, 'mousemove', {clientX: x + 30, clientY: y - 30, pageX: x + 30, pageY: y - 30})
    T.mouse(o, 'mouseup', {clientX: x + 30, clientY: y - 30, pageX: x + 30, pageY: y - 30})
    const r1 = o.getBoundingClientRect()
    T.eq([Math.round(r1.left - r0.left), Math.round(r1.top - r0.top)], [30, -30], 'clavier déplacé')
    T.mouse(document, 'mousemove', {clientX: x + 200, clientY: y - 200, pageX: x + 200, pageY: y - 200})
    const r2 = o.getBoundingClientRect()
    T.eq([r2.left, r2.top], [r1.left, r1.top], 'clavier reposé')
  } finally { setMode('normal') }
})

T.test('touche tenue + simple clic : marque posée (plusieurs clics, plusieurs marques)', async () => {
  setMode('quick')
  const P = AMark_Editor.prototype, orig = P.getAMarkType
  let editor = 0
  P.getAMarkType = function(){ editor++ }
  try {
    QuickKeyboard.assign('q', {type: 'not', subtype: 'np', content: 'NP'})
    const found = newIds()
    kev('keydown', 'q')
    T.ok(keyEl('q').classList.contains('on'), 'touche tenue : en exergue')
    click(700, 500) ; click(800, 520)
    kev('keyup', 'q')
    T.no(keyEl('q').classList.contains('on'), 'relâchée : plus en exergue')
    const made = found()
    T.eq(made.length, 2, 'deux marques')
    T.eq(made.map(m => [m.type, m.subtype, m.content]), [['not', 'np', 'NP'], ['not', 'np', 'NP']], 'marques de la touche')
    T.eq(editor, 0, 'aucun éditeur ouvert')
    made.forEach(m => AObjet.remove(m))
    // Touche vide : en rouge, rien d'autre
    const found2 = newIds()
    kev('keydown', 't')
    click()
    T.ok(keyEl('t').classList.contains('miss'), 'touche vide : en rouge')
    T.eq(found2().length, 0, 'aucune marque')
    T.eq(editor, 0, 'aucun éditeur')
    kev('keyup', 't')
    T.no(keyEl('t').classList.contains('miss'), 'relâchée : plus en rouge')
    // Lettre hors du clavier : rien (saisie accélérée désactivée)
    kev('keydown', 'h') ; click() ; kev('keyup', 'h')
    T.eq(found2().length + editor, 0, 'saisie accélérée désactivée')
    // Clic sur le clavier lui-même : aucune marque
    kev('keydown', 'q')
    const c = center(keyEl('g'))
    for ( const type of ['mousedown', 'mouseup', 'click'] ) T.mouse(keyEl('g'), type, {clientX: c.x, clientY: c.y, detail: 1})
    kev('keyup', 'q')
    T.eq(found2().length, 0, 'clic sur le clavier : rien')
  } finally {
    P.getAMarkType = orig
    HeldLetter.reset()
    setMode('normal')
  }
})

T.test('touche vidée (menu contextuel)', async () => {
  setMode('quick')
  QuickKeyboard.assign('e', {type: 'har', content: 'V7'})
  T.no(keyEl('e').classList.contains('empty'), 'affectée')
  QuickKeyboard.clear('e')
  T.ok(keyEl('e').classList.contains('empty'), 'vidée')
  T.no('e' in (Preferences.getData().quick_keys || {}), 'retirée des affectations')
  T.no(keyEl('e').querySelector('.qk-mark'), 'plus de marque affichée')
  setMode('normal')
})

T.test('saisie normale : lettre + clic reste la saisie accélérée', async () => {
  setMode('normal')
  const P = AMark_Editor.prototype, origC = P.getAMarkContent
  let step = null
  P.getAMarkContent = function(){ step = this.amark_type }
  try {
    kev('keydown', 'h') ; click() ; kev('keyup', 'h')
    T.eq(step, 'har', 'h + clic : harmonie')
  } finally { P.getAMarkContent = origC ; HeldLetter.reset() }
})

T.test('clavier déplacé : sa hauteur reste la même (#265)', async () => {
  setMode('quick')
  try {
    const h0 = kb().getBoundingClientRect().height
    T.eq(getComputedStyle(kb()).bottom == 'auto' || kb().style.bottom == 'auto', true, 'placé par son haut')
    const from = center(kb().querySelector('.qk-row.r1'))
    from.y = kb().getBoundingClientRect().top + 4
    T.mouse(kb(), 'mousedown', {clientX: from.x, clientY: from.y})
    T.mouse(document, 'mousemove', {clientX: from.x + 30, clientY: from.y - 150})
    T.mouse(document, 'mousemove', {clientX: from.x + 60, clientY: from.y - 300})
    T.mouse(kb(), 'mouseup', {clientX: from.x + 60, clientY: from.y - 300})
    T.eq(Math.round(kb().getBoundingClientRect().height), Math.round(h0), 'hauteur gardée')
    T.ok(kb().getBoundingClientRect().bottom < window.innerHeight - 100, 'plus collé au bas de la fenêtre')
  } finally { setMode('normal') }
})

T.test('marque prolongée affectée à une touche : posée sans son trait de prolongation (#414)', async () => {
  setMode('quick')
  const acc = await T.mark({type: 'acc', content: 'C', top: 600, left: 300})
  try {
    acc.prolong = true ; acc.data.width = 400 ; acc.rebuild()
    T.ok(acc.hasProlongLine, 'accord prolongé sur la table')
    T.ok(QuickKeyboard.dropMark(acc, ...Object.values(center(keyEl('w')))), 'affecté à la touche')
    T.no('prolong' in QuickKeyboard.dataOf('w'), 'touche : sans trait')
    T.no('width' in QuickKeyboard.dataOf('w'), 'touche : sans largeur')
    // (touche affectée avant la correction : trait retiré à la pose)
    QuickKeyboard.assign('e', {type: 'har', content: 'I', prolong: true, width: 500})
    const found = newIds()
    for ( const l of ['w', 'e'] ) { kev('keydown', l) ; click(700, 500 + (l == 'e' ? 80 : 0)) ; kev('keyup', l) }
    const made = found()
    T.eq(made.length, 2, 'deux marques posées')
    made.forEach(m => {
      T.no(m.prolong, `${m.type} : sans prolongation`)
      T.no(m.hasProlongLine, `${m.type} : sans trait`)
      T.no(m.data.width, `${m.type} : sans largeur`)
    })
    made.forEach(m => AObjet.remove(m))
  } finally {
    AObjet.remove(acc) ; QuickKeyboard.clear('w') ; QuickKeyboard.clear('e')
    HeldLetter.reset() ; setMode('normal')
  }
})

T.test('croix du clavier : saisie rapide annulée (saisie normale, menu décoché) (#416)', async () => {
  setMode('quick')
  try {
    const x = kb().querySelector('span.qk-close')
    T.ok(x, 'croix présente')
    const rk = kb().getBoundingClientRect(), rx = x.getBoundingClientRect()
    T.ok(rx.right <= rk.right - 10 && rx.top >= rk.top + 5, 'en haut à droite, en retrait')
    T.ok(rx.top + rx.height <= keyEl(QuickKeyboard.letters[4]).getBoundingClientRect().top, 'au-dessus des touches')
    const found = newIds()
    await T.invoke('test:realClick', {x: Math.round(rx.left + rx.width / 2), y: Math.round(rx.top + rx.height / 2)})
    await T.until(() => QuickKeyboard.mode == 'normal', 'saisie normale')
    T.ok(kb().hidden, 'clavier masqué')
    T.eq(Array.from(InputMenu.menu.options).find(o => o.value == 'quick').dataset.checked, 'false', 'menu « Rapide » décoché')
    T.eq(found().length, 0, 'aucune marque créée')
  } finally { setMode('normal') }
})

T.test('croix du clavier : aucun changement de couleur au survol (#419)', async () => {
  setMode('quick')
  try {
    const x = kb().querySelector('span.qk-close')
    const avant = getComputedStyle(x).color
    const r = x.getBoundingClientRect()
    await T.invoke('test:realMove', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)})
    await T.wait(100)
    T.ok(x.matches(':hover'), 'croix survolée')
    T.eq(getComputedStyle(x).color, avant, 'couleur inchangée')
  } finally { setMode('normal') }
})

T.test('touche : nom lisible (texte en clair si la marque réduite serait illisible) (#418)', async () => {
  setMode('quick')
  try {
    QuickKeyboard.assign('w', {type: 'txt', subtype: 'size1', content: 'Exposition du premier thème'})
    QuickKeyboard.assign('x', {type: 'mot', content: 'Motif principal'})
    QuickKeyboard.assign('c', {type: 'acc', content: 'C'})
    for ( const l of ['w', 'x'] ) {
      const txt = keyEl(l).querySelector('.qk-text')
      T.ok(txt, `${l} : texte en clair`)
      T.ok(parseFloat(getComputedStyle(txt).fontSize) >= 12, `${l} : taille lisible (${getComputedStyle(txt).fontSize})`)
      T.no(keyEl(l).querySelector('.qk-sign'), `${l} : pas de marque minuscule`)
      const rt = txt.getBoundingClientRect(), rk = keyEl(l).getBoundingClientRect()
      T.ok(rt.left >= rk.left && rt.right <= rk.right && rt.bottom <= rk.bottom, `${l} : dans la touche`)
    }
    T.includes(keyEl('w').querySelector('.qk-text').textContent, 'Exposition', 'texte de la marque')
    const sign = keyEl('c').querySelector('.qk-sign')
    T.ok(sign, 'petite marque (accord) : son aspect')
  } finally { ['w', 'x', 'c'].forEach(l => QuickKeyboard.clear(l)) ; setMode('normal') }
})
