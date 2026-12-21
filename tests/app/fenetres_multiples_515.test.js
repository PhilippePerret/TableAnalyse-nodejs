// Plusieurs fenêtres, chacune avec son analyse (#515) : menu « Analyse >
// Nouvelle table d’analyse » (tout en haut, ⌘/Ctrl + Maj + N) ; chaque
// fenêtre a son analyse (requêtes, fichiers) ; jamais deux fenêtres sur
// la même analyse
const inWin = (host, js) => T.invoke('test:windowEval', {host, js})
const readyIn = host => T.until(async () => await inWin(host, `!!(window.api && document.querySelector('section#content') && document.readyState == 'complete')`), `fenêtre ${host} chargée`, 15000)

T.test('menu « Analyse » : « Nouvelle table d’analyse » tout en haut, ⌘⇧N', async () => {
  const labels = await T.invoke('test:appMenuLabels', {path: ['Analyse']})
  T.eq(labels[0], 'Nouvelle table d’analyse', 'premier élément')
  const item = await T.invoke('test:appMenu', {path: ['Analyse', 'Nouvelle table d’analyse']})
  T.eq(item.accelerator, 'CmdOrCtrl+Shift+N', 'raccourci')
})

T.test('deux, puis trois fenêtres, chacune son analyse', async () => {
  const path1 = await T.invoke('test:currentPath')
  const path2 = await T.invoke('test:cloneAnalyse')
  const host2 = await T.invoke('test:newWindow', {folder: path2})
  const host3 = await T.invoke('test:newWindow', {folder: null})
  try {
    const wins = await T.invoke('test:windows')
    T.eq(wins.length, 3, 'trois fenêtres')
    T.eq(wins.map(w => w.host), ['app', host2, host3], 'pages distinctes')
    T.eq(wins.map(w => w.path), [path1, path2, null], 'chacune son analyse (la troisième : aucune)')
    await readyIn(host2)
    T.eq(await inWin(host2, `window.api.invoke('test:currentPath').then(r => r.data)`), path2, 'requête de la 2e fenêtre : son analyse')
    T.eq(await T.invoke('test:currentPath'), path1, 'requête de la 1re fenêtre : la sienne')
    // Images des systèmes de la 2e fenêtre : servies depuis son dossier
    await T.until(async () => await inWin(host2, `[...document.querySelectorAll('img')].some(i => i.complete && i.naturalWidth > 0 && i.src.includes('/analyse/'))`), 'images de la 2e fenêtre chargées', 15000)
    T.ok(await inWin(host2, `[...document.querySelectorAll('img')].filter(i => i.src.includes('/analyse/')).every(i => i.src.startsWith('sa://${host2}/'))`), 'adresses propres à la 2e fenêtre')
    // Même analyse dans une autre fenêtre : refusée
    const res = await inWin(host2, `window.api.invoke('analyse:openRecent', {folder: ${JSON.stringify(path1)}})`)
    T.no(res.ok, 'même analyse refusée')
    T.includes(res.error, 'déjà ouverte dans une autre fenêtre', 'message')
    T.eq((await T.invoke('test:windows')).map(w => w.path), [path1, path2, null], 'rien changé')
  } finally {
    await T.invoke('test:closeWindow', {host: host3})
    await T.invoke('test:closeWindow', {host: host2})
  }
  await T.until(async () => (await T.invoke('test:windows')).length == 1, 'autres fenêtres fermées')
  T.eq(await T.invoke('test:currentPath'), path1, 'la 1re fenêtre garde son analyse')
})
