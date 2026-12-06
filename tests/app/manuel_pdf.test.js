// « Analyse > Aide > PDF » (#332) : le manuel PDF, fabriqué à partir du
// manuel HTML, est ouvert (gardé tant que le manuel ne change pas)
const opened = async () => (await T.invoke('test:openedUrls')).slice()

T.test('Aide > PDF : manuel PDF ouvert', async () => {
  const before = (await opened()).length
  await T.invoke('test:appMenu', {path: ['Analyse', 'Aide', 'PDF'], click: true})
  await T.until(async () => (await opened()).length > before, 'manuel ouvert', 60000)
  const file = (await opened()).pop()
  T.no(file.startsWith('introuvable'), `manuel trouvé (${file})`)
  T.ok(file.endsWith('/Manuel_Table_Analyse.pdf'), `nom du fichier (${file})`)
  T.eq(await T.invoke('test:fileHead', {path: file, n: 5}), '%PDF-', 'vrai fichier PDF')
  T.ok(await T.invoke('test:fileSize', {path: file}) > 50000, 'tout le manuel')
  // Deuxième ouverture : même fichier, déjà fait
  const t0 = Date.now()
  await T.invoke('test:appMenu', {path: ['Analyse', 'Aide', 'PDF'], click: true})
  await T.until(async () => (await opened()).length > before + 1, 'rouvert')
  T.eq((await opened()).pop(), file, 'même PDF')
  T.ok(Date.now() - t0 < 2000, 'sans le refaire')
})
