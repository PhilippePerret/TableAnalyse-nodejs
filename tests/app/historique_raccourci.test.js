// « Analyse > Historique de l'analyse… » : ⌘/Ctrl + Maj + h (#363)
const { History } = await T.imp('History')

T.test('menu : ⌘/Ctrl + Maj + h affiché ; « Masquer » garde ⌘H (macOS)', async () => {
  const item = await T.invoke('test:appMenu', {path: ['Analyse', 'Historique de l\'analyse…']})
  T.eq(item.accelerator, 'CmdOrCtrl+Shift+H', 'raccourci de l’historique')
  const tree = await T.invoke('test:appMenuTree')
  const hits = []
  const walk = (items, path) => items.forEach(i => { i.accelerator && /^(CmdOrCtrl|Command|CommandOrControl)\+Shift\+H$/i.test(i.accelerator) && hits.push(path.concat(i.label).join(' > ')) ; i.submenu && walk(i.submenu, path.concat(i.label)) })
  walk(tree, [])
  T.eq(hits, ['Analyse > Historique de l\'analyse…'], 'seul élément avec ⌘⇧H')
  const appMenu = tree[0].submenu || []
  const hide = appMenu.find(i => i.role == 'hide')
  hide && T.eq(hide.accelerator, 'Command+H', '« Masquer » : ⌘H')
})

T.test('⌘/Ctrl + Maj + h (vraie touche) ouvre l’historique', async () => {
  document.querySelector('#analysis_history') && History.close()
  await T.invoke('test:realKey', {key: 'h', cmd: true, modifiers: ['shift']})
  await T.until(() => document.querySelector('#analysis_history'), 'historique ouvert')
  History.close()
})
