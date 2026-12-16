// Raccourcis (#428) : ⌘/Ctrl + Maj + h = aide, ⌘/Ctrl + Maj + m = liste
// des marques ; « Historique de l'analyse… » : ⌘/Ctrl + j (#497)
T.test('menus : ⌘⇧H aide, ⌘⇧M liste des marques, ⌘J historique ; « Masquer » garde ⌘H (macOS)', async () => {
  const hist = await T.invoke('test:appMenu', {path: ['Analyse', 'Historique de l\'analyse…']})
  T.eq(hist.accelerator, 'CmdOrCtrl+J', 'historique : ⌘/Ctrl + j (#497)')
  const tree = await T.invoke('test:appMenuTree')
  const hits = {H: [], M: []}
  const walk = (items, path) => items.forEach(i => {
    const m = i.accelerator && /^(CmdOrCtrl|Command|CommandOrControl)\+Shift\+([HM])$/i.exec(i.accelerator)
    m && hits[m[2].toUpperCase()].push(path.concat(i.label).join(' > '))
    i.submenu && walk(i.submenu, path.concat(i.label))
  })
  walk(tree, [])
  T.eq(hits.H.length, 1, `un seul élément avec ⌘⇧H (${hits.H.join(' ; ')})`)
  T.ok(hits.H[0] && /Manuel|manuel|Aide/.test(hits.H[0]), `⌘⇧H : aide (${hits.H[0]})`)
  T.eq(hits.M, ['Marques > Liste des marques…'], 'un seul élément avec ⌘⇧M : liste des marques')
  const appMenu = tree[0].submenu || []
  const hide = appMenu.find(i => i.role == 'hide')
  hide && T.eq(hide.accelerator, 'Command+H', '« Masquer » : ⌘H')
})

T.test('⌘/Ctrl + Maj + m (vraie touche) ouvre et ferme la liste des marques, en tiroir', async () => {
  const { MarksListPanel } = await T.imp('MarksListPanel')
  const { topInset } = await T.imp('handies')
  MarksListPanel.close()
  await T.invoke('test:realKey', {key: 'm', cmd: true, modifiers: ['shift']})
  await T.until(() => document.querySelector('#marks_list_panel'), 'liste ouverte')
  const r = document.querySelector('#marks_list_panel').getBoundingClientRect()
  T.ok(Math.abs(r.right - document.documentElement.clientWidth) <= 1 || Math.abs(r.right - window.innerWidth) <= 1, `bord droit (${Math.round(r.right)})`)
  T.ok(Math.abs(r.top - topInset()) <= 1, `sous la bande du titre (${Math.round(r.top)} / ${Math.round(topInset())})`)
  T.ok(Math.abs(r.bottom - window.innerHeight) <= 1 || Math.abs(r.bottom - document.documentElement.clientHeight) <= 1, `jusqu’en bas de la fenêtre (${Math.round(r.bottom)} / ${window.innerHeight} / ${document.documentElement.clientHeight})`)
  await T.invoke('test:realKey', {key: 'm', cmd: true, modifiers: ['shift']})
  await T.until(() => !document.querySelector('#marks_list_panel'), 'liste fermée')
})

T.test('⌘/Ctrl + j (vraie touche) ouvre l’historique de l’analyse (#497)', async () => {
  const { History } = await T.imp('History')
  History.close()
  await T.invoke('test:realKey', {key: 'j', cmd: true})
  await T.until(() => History.panel && document.body.contains(History.panel), 'historique ouvert')
  History.close()
})
