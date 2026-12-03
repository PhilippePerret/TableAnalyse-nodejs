// « Analyse > Historique de l'analyse… » : ⌘/Ctrl + h (#363)
const { History } = await T.imp('History')

T.test('menu : ⌘/Ctrl + h affiché ; « Masquer » sans ⌘H (macOS)', async () => {
  const item = await T.invoke('test:appMenu', {path: ['Analyse', 'Historique de l\'analyse…']})
  T.eq(item.accelerator, 'CmdOrCtrl+H', 'raccourci de l’historique')
  const tree = await T.invoke('test:appMenuTree')
  const hits = []
  const walk = (items, path) => items.forEach(i => { i.accelerator && /^(CmdOrCtrl|Command|CommandOrControl)\+H$/i.test(i.accelerator) && hits.push(path.concat(i.label).join(' > ')) ; i.submenu && walk(i.submenu, path.concat(i.label)) })
  walk(tree, [])
  T.eq(hits, ['Analyse > Historique de l\'analyse…'], 'seul élément avec ⌘H')
})

T.test('⌘/Ctrl + h (vraie touche) ouvre l’historique', async () => {
  document.querySelector('#analysis_history') && History.close()
  await T.invoke('test:realKey', {key: 'h', cmd: true})
  await T.until(() => document.querySelector('#analysis_history'), 'historique ouvert')
  History.close()
})
