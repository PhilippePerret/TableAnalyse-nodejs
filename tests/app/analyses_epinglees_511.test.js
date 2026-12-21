// Menu « Analyse > Épingler l’analyse courante » / « Ne plus épingler
// l’analyse courante » (#511) : analyses épinglées en haut du sous-menu « Analyses
// récentes », au-dessus des récentes
T.test('menus après « Analyses récentes »', async () => {
  const tree = await T.invoke('test:appMenuLabels', {path: ['Analyse']})
  const i = tree.indexOf('Analyses récentes')
  T.eq(tree.slice(i + 1, i + 3), ['Épingler l’analyse courante', 'Ne plus épingler l’analyse courante'], 'ordre')
})

T.test('épingler / désépingler l’analyse courante', async () => {
  const r0 = await T.invoke('test:recentAnalyses', {pinned: []})
  T.eq([r0.pinEnabled, r0.unpinEnabled], [true, false], 'non épinglée')
  await T.invoke('test:appMenu', {path: ['Analyse', 'Épingler l’analyse courante'], click: true})
  const r1 = await T.invoke('test:recentAnalyses', {})
  T.eq(r1.pinned, [r1.current], 'enregistrée')
  T.eq([r1.pinEnabled, r1.unpinEnabled], [false, true], 'épinglée')
  await T.invoke('test:appMenu', {path: ['Analyse', 'Ne plus épingler l’analyse courante'], click: true})
  const r2 = await T.invoke('test:recentAnalyses', {})
  T.eq(r2.pinned, [], 'retirée')
  T.eq([r2.pinEnabled, r2.unpinEnabled], [true, false], 'désépinglée')
})

T.test('épinglées au-dessus des récentes, sans doublon ; disparues retirées', async () => {
  const cur = (await T.invoke('test:recentAnalyses', {})).current
  const dir = await T.invoke('test:tmpFolder', {files: ['Epinglee/infos.yaml', 'Epinglee/systems/']})
  const sep = cur.includes('\\') ? '\\' : '/'
  const other = [dir, 'Epinglee'].join(sep)
  const label = p => { const parts = p.split(sep) ; return `${parts.pop()}  ${parts.join(sep)}` }
  const r = await T.invoke('test:recentAnalyses', {set: [cur, other], pinned: [other, '/dossier/inexistant/P']})
  T.eq(r.pinned, [other], 'disparue retirée')
  const fx = r.menu
  T.eq(fx.slice(0, 2), ['Analyses épinglées', '📌 ' + label(other)], 'titre, épinglée en haut avec son picto')
  T.eq(fx.slice(2), ['---', 'Analyses récentes', label(cur)], 'séparateur, titre puis récentes, sans doublon')
  await T.invoke('test:recentAnalyses', {set: [cur], pinned: []})
  T.eq((await T.invoke('test:recentAnalyses', {})).menu, ['Analyses épinglées', '---', 'Analyses récentes', label(cur)], 'sans épinglée : titre quand même')
})

T.test('épinglée : toujours en haut, même plus ancienne que toutes les récentes', async () => {
  const cur = (await T.invoke('test:recentAnalyses', {})).current
  const dir = await T.invoke('test:tmpFolder', {files: ['Vieille/infos.yaml', 'Vieille/systems/']})
  const sep = cur.includes('\\') ? '\\' : '/'
  const old = [dir, 'Vieille'].join(sep)
  const r = await T.invoke('test:recentAnalyses', {set: [cur], pinned: [old]})
  T.eq(r.menu[1], '📌 ' + `Vieille  ${dir}`, 'hors des récentes, épinglée en haut')
  await T.invoke('test:recentAnalyses', {set: [cur], pinned: []})
})

T.test('épinglées : aucune limite (au-delà des 10 récentes)', async () => {
  const cur = (await T.invoke('test:recentAnalyses', {})).current
  const files = Array.from({length: 15}, (_, i) => [`P${i}/infos.yaml`, `P${i}/systems/`]).flat()
  const dir = await T.invoke('test:tmpFolder', {files})
  const sep = cur.includes('\\') ? '\\' : '/'
  const many = Array.from({length: 15}, (_, i) => [dir, `P${i}`].join(sep))
  const r = await T.invoke('test:recentAnalyses', {set: [cur], pinned: many})
  T.eq(r.pinned.length, 15, '15 épinglées gardées')
  T.eq(r.menu.filter(l => l.startsWith('📌')).length, 15, '15 dans le menu')
  await T.invoke('test:recentAnalyses', {set: [cur], pinned: []})
})
