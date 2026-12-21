// Spectateur d'un partage dans une fenêtre (#530) : une nouvelle table
// d'analyse, avec ou sans analyse, reste hors du partage (ni bandeau, ni
// lecture seule, ni enregistrements refusés)
const inWin = (host, js) => T.invoke('test:windowEval', {host, js})
const readyIn = host => T.until(async () => await inWin(host, `!!(window.api && document.querySelector('section#content') && document.readyState == 'complete')`), `fenêtre ${host} chargée`, 15000)
const call = (host, channel, args = {}) => inWin(host, `window.api.invoke(${JSON.stringify(channel)}, ${JSON.stringify(args)})`)

T.test('analyse suivie dans la 1re fenêtre : les autres fenêtres hors du partage', async () => {
  const path1 = await T.invoke('test:currentPath')
  const path2 = await T.invoke('test:cloneAnalyse')
  let host2, host3
  try {
    await T.invoke('test:fakeFollowing', {folder: path1})
    // Fenêtre du partage : suivi et lecture seule
    const s1 = await T.invoke('partage:state')
    T.ok(s1.following, 'fenêtre suivie : suivi')
    // Nouvelle table sans analyse
    host3 = await T.invoke('test:newWindow', {folder: null})
    await readyIn(host3)
    const s3 = (await call(host3, 'partage:state')).data
    T.no(s3.following, 'nouvelle table : aucun suivi')
    T.no(s3.sharing, 'nouvelle table : aucun partage')
    T.no(await inWin(host3, `!!document.querySelector('#partage-bandeau, #partage-voile')`), 'nouvelle table : ni bandeau ni voile')
    // Nouvelle table avec une autre analyse : modifiable
    host2 = await T.invoke('test:newWindow', {folder: path2})
    await readyIn(host2)
    const data = (await call(host2, 'analyse:getCurrent')).data
    T.eq(data.partage, null, 'autre analyse : pas en lecture seule')
    T.no((await call(host2, 'partage:state')).data.following, 'autre analyse : aucun suivi')
    T.no(await inWin(host2, `document.documentElement.classList.contains('partage-spectateur')`), 'autre analyse : page modifiable')
    const marker = 'essai-530-' + Date.now()
    const infos = Object.assign({}, data.infos, {title: marker})
    T.ok((await call(host2, 'analyse:saveInfos', {infos})).ok, 'enregistrement accepté')
    T.includes(await inWin(host2, `window.api.invoke('test:readFile', {rel: 'infos.yaml'}).then(r => r.data)`), marker, 'infos enregistrées')
    // La fenêtre du partage reste en suivi
    T.ok((await T.invoke('partage:state')).following, 'fenêtre suivie : toujours en suivi')
  } finally {
    await T.invoke('test:fakeFollowing', {folder: null})
    host3 && await T.invoke('test:closeWindow', {host: host3})
    host2 && await T.invoke('test:closeWindow', {host: host2})
  }
  await T.until(async () => (await T.invoke('test:windows')).length == 1, 'autres fenêtres fermées')
})
