// Animation : boutons dans leur état de départ en fin d'animation, qui
// peut être rejouée (#356) ; lancement par ⌘/Ctrl + Maj + a (#357)
const { Animation } = await T.imp('Animation')

const paint = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
const realClick = async el => {
  Animation.showBox() ; await paint()
  const r = el.getBoundingClientRect()
  await T.invoke('test:realClick', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)})
}
const hidden = () => Animation.marks.filter(m => m.obj.style.visibility == 'hidden').length
const state = () => ({play: Animation.btnPlay.disabled, next: Animation.btnNext.disabled, stop: Animation.btnStop.disabled, step: Animation.btnStep.disabled})
// Curseur amené tout au bout du dernier système, puis lecture
const toEnd = async () => {
  Animation.isys = Animation.systems.length - 1
  Animation.followSystem()
  Animation.progress = 0.9999
  Animation.play()
  await T.until(() => Animation.ended, 'fin de l’animation')
}

T.test('raccourci ⌘/Ctrl + Maj + a, menu « Outils > Lancer l’animation » (#357)', async () => {
  const item = await T.invoke('test:appMenu', {path: ['Outils', 'Lancer l’animation']})
  T.eq(item.accelerator, 'CmdOrCtrl+Shift+A', 'raccourci affiché')
  T.no(Animation.box, 'pas d’animation')
  await T.invoke('test:realKey', {key: 'a', cmd: true, modifiers: ['shift']})
  await T.until(() => Animation.box, 'animation lancée par le raccourci')
  Animation.finish()
  await T.invoke('test:realKey', {key: 'a', cmd: true})
  await T.wait(300)
  T.no(Animation.box, '⌘/Ctrl + a seul : pas d’animation')
})

T.test('fin de l’animation : boutons dans leur état de départ, animation rejouable (#356)', async () => {
  Animation.start()
  const start = state()
  T.eq(start, {play: false, next: true, stop: true, step: false}, 'état de départ')
  await toEnd()
  T.eq(hidden(), 0, 'toutes les marques affichées à la fin')
  T.eq(state(), start, 'boutons dans leur état de départ')
  await realClick(Animation.btnPlay)
  await T.until(() => Animation.playing, 'lecture relancée')
  T.no(Animation.ended, 'plus en fin')
  T.eq(Animation.isys, 0, 'reprise au premier système')
  T.ok(hidden() > 0, 'marques de nouveau masquées')
  await realClick(Animation.btnPlay)
  T.no(Animation.playing, 'pause')
  // Pas à pas après la fin : reprise au début
  await toEnd()
  await realClick(Animation.btnStep)
  T.no(Animation.btnNext.disabled, '« Suivante » active en pas à pas')
  await realClick(Animation.btnNext)
  T.no(Animation.ended, 'plus en fin')
  T.eq(hidden(), Animation.marks.length - 1, 'reprise au début : première marque seule affichée')
  Animation.finish()
})
