// Menu « Analyse > Analyses récentes » (#318) : chemins des analyses
// récentes (la plus récente en premier), juste après « Ouvrir analyse… »,
// celles qui n'existent plus retirées ; ouverture après enregistrement de
// l'analyse courante
const { Analyse } = await T.imp('Analyse')

T.test('analyse ouverte dans la liste, menu après « Ouvrir analyse… »', async () => {
  const r = await T.invoke('test:recentAnalyses', {})
  T.ok(r.current, 'analyse courante')
  T.eq(r.saved[0], r.current, 'en tête de la liste')
  const label = cur => { const sep = cur.includes('\\') ? '\\' : '/' ; const parts = cur.split(sep) ; return `${parts.pop()}  ${parts.join(sep)}` }
  T.eq(r.menu && r.menu[r.menu.indexOf('Analyses récentes') + 1], label(r.current), 'menu : « <nom>  <dossier> »')
  const it = await T.invoke('test:appMenu', {path: ['Analyse', 'Analyses récentes']})
  T.eq(it.label, 'Analyses récentes', 'libellé')
  const tree = await T.invoke('test:appMenuLabels', {path: ['Analyse']})
  T.eq(tree[tree.indexOf('Ouvrir analyse…') + 1], 'Analyses récentes', 'juste après « Ouvrir analyse… »')
})

T.test('analyses qui n’existent plus retirées (liste vérifiée au chargement)', async () => {
  const cur = (await T.invoke('test:recentAnalyses', {})).current
  const r = await T.invoke('test:recentAnalyses', {set: ['/dossier/inexistant/A', cur, '/dossier/inexistant/B']})
  T.eq(r.saved, [cur], 'liste enregistrée nettoyée')
  T.eq(r.menu && r.menu.length, 4, 'menu (titres, séparateur, analyse)')
  const r2 = await T.invoke('test:recentAnalyses', {set: []})
  T.eq([r2.enabled, r2.menu], [false, null], 'liste vide : menu inactif')
  await T.invoke('test:recentAnalyses', {set: [cur]})
})

T.test('libellé : « ~ » pour le dossier de l’utilisateur', async () => {
  T.eq(await T.invoke('test:recentLabel', {home: true}), 'Mon-analyse  ~/Documents/Analyses', 'sous le dossier de l’utilisateur')
  T.eq(await T.invoke('test:recentLabel', {home: false}), 'Mon-analyse  /Volumes/Disque/Analyses', 'ailleurs : chemin entier')
})

T.test('analyse récente introuvable : erreur, retirée', async () => {
  const cur = (await T.invoke('test:recentAnalyses', {})).current
  let err = null
  try { await T.invoke('analyse:openRecent', {folder: '/dossier/inexistant/C'}) } catch(e) { err = e }
  T.includes(err && err.message, 'Analyse introuvable', 'message')
  T.eq((await T.invoke('test:recentAnalyses', {})).saved, [cur], 'liste inchangée')
})

T.test('ouverture : enregistrement de l’analyse courante d’abord (abandon si refusé)', async () => {
  const orig = Analyse.saveIfModified
  let asked = 0
  Analyse.saveIfModified = async () => { ++asked ; return false }
  try {
    await Analyse.openRecent('/dossier/inexistant/D')
    T.eq(asked, 1, 'enregistrement demandé')
  } finally { Analyse.saveIfModified = orig }
})
