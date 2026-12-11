// Nouvelle analyse dans un dossier qui existe déjà (#432) : sur « oui »,
// l'analyse est créée DANS ce dossier (aucun sous-dossier du même nom)
T.test('dossier existant utilisé comme dossier de l’analyse (#432)', async () => {
  const C = await T.invoke('test:tmpFolder', {files: ['A/partition.pdf', 'B/infos.yaml', 'B/systems/']})
  await T.invoke('test:useExistingAnswer', {yes: false})
  const no = await T.invoke('analyse:checkNew', {folder: C, id: 'A'})
  T.ok(no && no.error, 'réponse « non » : erreur')
  await T.invoke('test:useExistingAnswer', {yes: true})
  const yes = await T.invoke('analyse:checkNew', {folder: C, id: 'A'})
  T.ok(yes && yes.use_existing, 'réponse « oui » : dossier utilisé')
  const ana = await T.invoke('analyse:checkNew', {folder: C, id: 'B'})
  T.ok(ana && ana.error, 'dossier qui est déjà une analyse : erreur')
  T.eq(await T.invoke('analyse:checkNew', {folder: C, id: 'D'}), null, 'nouveau dossier : aucune erreur')
  const p = await T.invoke('test:createAnalyse', {folder: C, analyse_id: 'A', use_existing: true, score: `${C}/A/partition.pdf`})
  T.eq(p, `${C}/A`, 'analyse dans le dossier A')
  const list = await T.invoke('test:listDir', {path: p})
  T.ok(list.includes('systems') && list.includes('infos.yaml') && list.includes('partition.pdf'), `contenu de A (${list.join(', ')})`)
  T.no(list.includes('A'), 'aucun dossier A dans A')
  T.eq(await T.invoke('test:listDir', {path: C}), ['A', 'B'], 'rien d’autre dans le dossier conteneur')
})

T.test('dossier existant sans accord : création refusée (#432)', async () => {
  const C = await T.invoke('test:tmpFolder', {files: ['A/x.txt']})
  let err = null
  try { await T.invoke('test:createAnalyse', {folder: C, analyse_id: 'A'}) } catch(e) { err = e }
  T.ok(err, 'erreur sans use_existing')
})
