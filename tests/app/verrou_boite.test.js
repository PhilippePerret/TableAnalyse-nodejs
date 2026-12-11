// Marque de forme (boîte : section, partie…) déverrouillée, posée sur des
// marques verrouillées (partie, modulation) : elle reste au-dessus d'elles
// et se sélectionne par un clic réel (#433)
const { AObjet } = await T.imp('AObjet')
const { Systeme } = await T.imp('Systeme')

T.test('section déverrouillée au-dessus d’une partie et d’une modulation verrouillées (#433)', async () => {
  const sys = Systeme.all[1]
  window.scrollTo({top: sys.top - 100, behavior: 'instant'})
  const prt = await T.mark({type: 'frm', subtype: 'prt', content: 'EXPOSITION', top: sys.top + 10, left: 300})
  const mod = await T.mark({type: 'mod', content: 'E-', top: sys.top + 20, left: 320})
  const sec = await T.mark({type: 'frm', subtype: 'sec', content: 'Thème A', top: sys.top + 60, left: 340})
  try {
    prt.lock() ; mod.lock()
    AObjet.deselectAll()
    const r = sec.obj.getBoundingClientRect()
    const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2)
    const at = document.elementFromPoint(x, y)
    T.ok(at && (at === sec.obj || sec.obj.contains(at)), `section au-dessus des marques verrouillées (${at && at.tagName}.${at && at.className})`)
    await T.invoke('test:realClick', {x, y})
    await T.until(() => sec.isSelected, 'section sélectionnée par un clic')
  } finally { prt.unlock() ; mod.unlock() ; AObjet.remove(prt) ; AObjet.remove(mod) ; AObjet.remove(sec) }
})

T.test('marques verrouillées toujours au-dessus des extraits, sous les autres marques (#286, #433)', async () => {
  const sys = Systeme.all[1]
  window.scrollTo({top: sys.top - 100, behavior: 'instant'})
  const prt = await T.mark({type: 'frm', subtype: 'prt', content: 'X', top: sys.top + 10, left: 300})
  const acc = await T.mark({type: 'acc', content: 'C', top: sys.top + 60, left: 400})
  try {
    prt.lock()
    AObjet.deselectAll()
    const z = el => Number(getComputedStyle(el).zIndex)
    T.ok(z(acc.obj) > z(prt.obj), 'accord au-dessus de la partie verrouillée')
    const r = acc.obj.getBoundingClientRect()
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    T.ok(at && (at === acc.obj || acc.obj.contains(at)), 'accord atteint par la souris')
  } finally { prt.unlock() ; AObjet.remove(prt) ; AObjet.remove(acc) }
})
