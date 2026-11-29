// Dossier de l'analyse renommé ou déplacé (#320) : à l'ouverture, dossier
// et identifiant des infos corrigés ; renommé pendant que l'analyse est
// ouverte : retrouvé, et son nouveau chemin pris partout (infos,
// enregistrements, images, analyses récentes, renderer)
const { Analyse } = await T.imp('Analyse')
const { AnalyseSaver } = await T.imp('AnalyseSaver')
const { setModified } = await T.imp('Current')

const field = (yaml, key) => (yaml.match(new RegExp(`^${key}: (.*)$`, 'm')) || [])[1]
const unq = v => String(v || '').replace(/^['"]|['"]$/g, '')

T.test('à l’ouverture : dossier et identifiant des infos = emplacement réel', async () => {
  const p = await T.invoke('test:currentPath')
  const yaml = await T.readFile('infos.yaml')
  const sep = p.includes('\\') ? '\\' : '/'
  T.eq(unq(field(yaml, 'analyse_id')), p.split(sep).pop(), 'identifiant')
  T.eq(unq(field(yaml, 'folder')), p.split(sep).slice(0, -1).join(sep), 'dossier')
  T.eq(Analyse.current.infos.folder, p.split(sep).slice(0, -1).join(sep), 'infos du renderer')
})

T.test('renommé pendant l’ouverture : enregistrement dans le nouveau dossier, chemin mis à jour partout', async () => {
  const {from, to} = await T.invoke('test:renameAnalyseFolder', {name: 'analyse-renommee'})
  const m = await T.mark({type: 'acc', content: 'Renomme7', top: 600, left: 600})
  setModified()
  T.ok(await AnalyseSaver.save(), 'enregistrement réussi')
  T.eq(await T.invoke('test:currentPath'), to, 'chemin courant (processus principal)')
  T.includes(await T.readFile('analyse_tags.yaml'), 'Renomme7', 'marques enregistrées dans le nouveau dossier')
  const yaml = await T.readFile('infos.yaml')
  T.eq(unq(field(yaml, 'analyse_id')), 'analyse-renommee', 'identifiant des infos')
  await T.until(() => Analyse.current.path == to, 'chemin du renderer')
  T.eq(Analyse.current.infos.analyse_id, 'analyse-renommee', 'infos du renderer')
  const r = await T.invoke('test:recentAnalyses', {})
  T.eq(r.saved[0], to, 'analyses récentes')
  T.no(r.saved.includes(from), 'ancien chemin retiré')
  // Images toujours servies (protocole de l'analyse)
  const img = document.querySelector('img.systeme')
  const res = await fetch(img.src)
  T.ok(res.ok, 'image d’un système lue')
  // Enregistrement suivant : sans erreur
  m.content = 'Renomme9' ; setModified()
  T.ok(await AnalyseSaver.save(), 'nouvel enregistrement')
  T.includes(await T.readFile('analyse_tags.yaml'), 'Renomme9', 'enregistrée')
})

T.test('introuvable (déplacé ailleurs) : erreur claire, pas de dossier recréé', async () => {
  const p = await T.invoke('test:currentPath')
  const sep = p.includes('\\') ? '\\' : '/'
  // Déplacé hors de son dossier parent
  await T.invoke('test:renameAnalyseFolder', {name: `..${sep}ailleurs-${Date.now()}`})
  let err = null
  try { await T.invoke('analyse:saveTags', {tags: []}) } catch(e) { err = e }
  T.includes(err && err.message, 'Dossier de l’analyse introuvable'.replace('’', "'"), 'message')
  T.eq(await T.invoke('test:currentPath'), p, 'chemin inchangé')
  T.no(await T.invoke('test:exists', {path: p}), 'aucun dossier recréé à l’ancien emplacement')
})
