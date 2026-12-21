// Fenêtre sans analyse (nouvelle table, analyse fermée) : affichage à
// 100 %, bande supérieure à sa hauteur, même après une fenêtre de même
// adresse dont l'affichage était réduit (#523)
const inWin = (host, js) => T.invoke('test:windowEval', {host, js})
const readyIn = host => T.until(async () => await inWin(host, `!!(window.api && document.querySelector('section#content') && document.readyState == 'complete')`), `fenêtre ${host} chargée`, 15000)

T.test('nouvelle table sans analyse après une table à l’affichage réduit', async () => {
  const path2 = await T.invoke('test:cloneAnalyse')
  let host
  try {
    host = await T.invoke('test:newWindow', {folder: path2})
    await readyIn(host)
    await T.invoke('test:setZoomFactor', {host, zoom: 0.8})
    T.eq(await T.invoke('test:zoomFactor', {host}), 0.8, 'affichage réduit')
    await T.invoke('test:closeWindow', {host})
    await T.until(async () => (await T.invoke('test:windows')).length == 1, 'fenêtre fermée')
    const host2 = await T.invoke('test:newWindow', {folder: null})
    T.eq(host2, host, 'même adresse de page')
    await readyIn(host2)
    await T.until(async () => (await T.invoke('test:zoomFactor', {host: host2})) == 1, 'affichage à 100 %', 5000)
    const h = await inWin(host2, `document.querySelector('#titlebar').getBoundingClientRect().height`)
    T.eq(Math.round(h), 29, 'bande supérieure : 28 px + filet')
  } finally {
    host && await T.invoke('test:closeWindow', {host})
  }
  await T.until(async () => (await T.invoke('test:windows')).length == 1, 'autres fenêtres fermées')
})
