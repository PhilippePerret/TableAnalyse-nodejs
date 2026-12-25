// Plusieurs fenêtres, chacune avec son analyse (#515) : menu « Analyse >
// Nouvelle table d’analyse » (tout en haut, ⌘/Ctrl + Maj + N) ; chaque
// fenêtre a son analyse (requêtes, fichiers) ; même analyse dans une
// autre fenêtre : lecture seule (#534)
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
  } finally {
    await T.invoke('test:closeWindow', {host: host3})
    await T.invoke('test:closeWindow', {host: host2})
  }
  await T.until(async () => (await T.invoke('test:windows')).length == 1, 'autres fenêtres fermées')
  T.eq(await T.invoke('test:currentPath'), path1, 'la 1re fenêtre garde son analyse')
})

T.test('même analyse dans une deuxième table : lecture seule, rien enregistré (#534)', async () => {
  const path1 = await T.invoke('test:currentPath')
  const before = await T.readFile('analyse_tags.yaml')
  const host2 = await T.invoke('test:newWindow', {folder: path1})
  try {
    T.eq((await T.invoke('test:windows')).map(w => w.path), [path1, path1], 'deux tables, même analyse')
    await readyIn(host2)
    await T.until(async () => await inWin(host2, `document.documentElement.classList.contains('partage-spectateur')`), 'deuxième table en lecture seule', 15000)
    T.includes(await inWin(host2, `(document.querySelector('#partage-bandeau') || {}).textContent || ''`), 'Analyse ouverte dans une autre table · lecture seule', 'bandeau')
    T.ok(await inWin(host2, `!!document.querySelector('#partage-voile')`), 'voile')
    // Enregistrement demandé par la deuxième table : ignoré
    await inWin(host2, `window.api.invoke('analyse:saveTags', {tags: []})`)
    T.eq(await T.readFile('analyse_tags.yaml'), before, 'marques intactes')
    // Première table : modifiable
    T.no(document.documentElement.classList.contains('partage-spectateur'), 'première table modifiable')
  } finally {
    await T.invoke('test:closeWindow', {host: host2})
  }
  await T.until(async () => (await T.invoke('test:windows')).length == 1, 'deuxième table fermée')
})

T.test('table modifiable fermée : « Débloquer » dans les tables bloquées ; cliqué : modifiable, retiré des autres (#534)', async () => {
  const p = await T.invoke('test:cloneAnalyse')
  const hostA = await T.invoke('test:newWindow', {folder: p})
  const hostB = await T.invoke('test:newWindow', {folder: p})
  const hostC = await T.invoke('test:newWindow', {folder: p})
  const has = host => inWin(host, `!!document.querySelector('#titlebar button#unlock-button')`)
  const locked = host => inWin(host, `document.documentElement.classList.contains('partage-spectateur')`)
  try {
    for ( const h of [hostA, hostB, hostC] ) await readyIn(h)
    await T.until(async () => await locked(hostB) && await locked(hostC), 'B et C bloquées', 15000)
    T.no(await locked(hostA), 'A modifiable')
    T.no(await has(hostB), 'B : pas de bouton tant que A est ouverte')
    T.no(await has(hostC), 'C : pas de bouton tant que A est ouverte')
    await T.invoke('test:closeWindow', {host: hostA})
    await T.until(async () => await has(hostB) && await has(hostC), 'bouton dans B et C', 10000)
    T.eq(await inWin(hostB, `document.querySelector('#unlock-button').textContent`), 'Débloquer', 'libellé')
    await inWin(hostB, `document.querySelector('#unlock-button').click()`)
    await T.until(async () => !(await has(hostC)), 'bouton retiré de C', 10000)
    await T.until(async () => { try { return await inWin(hostB, `document.readyState == 'complete' && !!document.querySelector('section#content') && !document.documentElement.classList.contains('partage-spectateur')`) } catch(e) { return false } }, 'B rechargée, modifiable', 15000)
    T.no(await has(hostB), 'B : bouton retiré')
    T.ok(await locked(hostC), 'C toujours bloquée')
  } finally {
    for ( const h of [hostA, hostB, hostC] ) { try { await T.invoke('test:closeWindow', {host: h}) } catch(e) {} }
  }
  await T.until(async () => (await T.invoke('test:windows')).length == 1, 'tables fermées', 10000)
})
