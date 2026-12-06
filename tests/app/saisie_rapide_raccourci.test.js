// Saisie rapide : ⌘ + Maj + k (#415 ; avec Ctrl aussi, #379) l'active ET la désactive ; activée,
// le clavier s'affiche au milieu de la fenêtre (#379)
const { QuickKeyboard } = await T.imp('QuickKeyboard')
const { InputMenu } = await T.imp('MenuAMark')
const { t } = await T.imp('i18n')

const kb = () => document.querySelector('#quick_keyboard')
const kev = (type, opts) => document.body.dispatchEvent(new KeyboardEvent(type, Object.assign({bubbles: true, cancelable: true, key: 'K', code: 'KeyK'}, opts)))
const MODS = {metaKey: true, ctrlKey: true, shiftKey: true}
const press = () => { kev('keydown', MODS) ; kev('keyup', MODS) }
const quickOption = () => Array.from(InputMenu.menu.options).find(o => o.value == 'quick')

T.test('accélérateur affiché dans le menu « Marques › Saisie › Rapide »', async () => {
  T.eq(quickOption().dataset.accelerator, 'Cmd+Shift+K', 'data-accelerator')
  const path = [t('ui.menu.mark'), t('ui.menu.input'), quickOption().textContent.trim()]
  await T.until(async () => (await T.invoke('test:appMenu', {path})).accelerator == 'Cmd+Shift+K', 'menu natif')
})

T.test('le raccourci active puis désactive la saisie rapide', async () => {
  InputMenu.onActivate(null, 'normal')
  try {
    press()
    T.eq(QuickKeyboard.mode, 'quick', 'activée')
    T.eq(quickOption().dataset.checked, 'true', 'menu « Rapide » coché')
    T.ok(kb() && !kb().hidden, 'clavier affiché')
    press()
    T.eq(QuickKeyboard.mode, 'normal', 'désactivée')
    T.eq(quickOption().dataset.checked, 'false', 'menu « Rapide » décoché')
    T.ok(kb().hidden, 'clavier masqué')
    // Sans Maj : rien
    kev('keydown', {metaKey: true, key: 'k'}) ; kev('keyup', {metaKey: true, key: 'k'})
    T.eq(QuickKeyboard.mode, 'normal', '⌘ + k : rien')
  } finally { InputMenu.onActivate(null, 'normal') }
})

T.test('activée : clavier au milieu de la fenêtre, même déplacé avant', async () => {
  InputMenu.onActivate(null, 'normal')
  try {
    press()
    Object.assign(kb().style, {left: '10px', top: '10px'})
    QuickKeyboard.savePosition()
    press() ; press()
    const r = kb().getBoundingClientRect()
    T.ok(Math.abs(r.left + r.width / 2 - window.innerWidth / 2) <= 1, 'centré horizontalement')
    T.ok(Math.abs(r.top + r.height / 2 - window.innerHeight / 2) <= 1, 'centré verticalement')
    InputMenu.onActivate(null, 'normal')
    InputMenu.onActivate(null, 'quick')
    const r2 = kb().getBoundingClientRect()
    T.ok(Math.abs(r2.left + r2.width / 2 - window.innerWidth / 2) <= 1, 'par le menu : centré aussi')
  } finally { InputMenu.onActivate(null, 'normal') }
})

T.test('vraies touches : ⌘ + Maj + k et ⌘ + Ctrl + Maj + k (#415)', async () => {
  InputMenu.onActivate(null, 'normal')
  try {
    await T.invoke('test:realKey', {key: 'K', modifiers: ['meta', 'shift']})
    await T.until(() => QuickKeyboard.mode == 'quick', '⌘ + Maj + k : activée')
    await T.invoke('test:realKey', {key: 'K', modifiers: ['meta', 'shift']})
    await T.until(() => QuickKeyboard.mode == 'normal', '⌘ + Maj + k : désactivée')
    await T.invoke('test:realKey', {key: 'K', modifiers: ['meta', 'control', 'shift']})
    await T.until(() => QuickKeyboard.mode == 'quick', '⌘ + Ctrl + Maj + k : activée')
  } finally { InputMenu.onActivate(null, 'normal') }
})

T.test('⌘ + Maj tenus après k : clavier affiché sans attendre leur relâchement (#417)', async () => {
  const { hasPendingShortcut } = await T.imp('KeyRelease')
  InputMenu.onActivate(null, 'normal')
  try {
    const t0 = performance.now()
    kev('keydown', {metaKey: true, shiftKey: true})
    T.eq(QuickKeyboard.mode, 'normal', 'pas à l’appui')
    await T.until(() => QuickKeyboard.mode == 'quick', 'activée, touches encore tenues')
    T.ok(performance.now() - t0 < 600, `vite (${Math.round(performance.now() - t0)} ms)`)
    T.ok(kb() && !kb().hidden, 'clavier affiché')
    // relâchement ensuite : rien de plus
    kev('keyup', {key: 'Meta', code: 'MetaLeft', metaKey: false, shiftKey: true})
    T.eq(QuickKeyboard.mode, 'quick', 'relâchement : toujours activée')
    T.no(hasPendingShortcut(), 'plus rien en attente')
    // clic avant le délai : annulé
    InputMenu.onActivate(null, 'normal')
    kev('keydown', {metaKey: true, shiftKey: true})
    T.mouse(document.body, 'mousedown', {clientX: 700, clientY: 500})
    await T.wait(400)
    T.eq(QuickKeyboard.mode, 'normal', 'clic pendant l’appui : annulé')
  } finally { InputMenu.onActivate(null, 'normal') }
})
