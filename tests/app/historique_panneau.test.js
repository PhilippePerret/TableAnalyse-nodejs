// Historique de l'analyse (#362) : panneau fermé seulement par « Fermer »
// (ou Échap), petits caractères, ligne sélectionnée sans rien faire,
// boutons « Supprimer », « Montrer l'état », « Revenir à cet état »
const { AObjet } = await T.imp('AObjet')
const { History } = await T.imp('History')
const { AnalyseSaver } = await T.imp('AnalyseSaver')

const panel = () => document.querySelector('#analysis_history')
const rows  = () => [...panel().querySelectorAll('div.history-step')]
const row   = i => rows().find(r => Number(r.dataset.index) === i)
const btn   = cls => panel().querySelector(`button.${cls}`)
const realClick = async el => {
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
  const r = el.getBoundingClientRect()
  await T.invoke('test:realClick', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)})
}
const contents = state => Object.values(state.marks).map(m => m.content).filter(c => String(c).startsWith('Hist')).sort()
let reloads = 0
History.reload = async () => { ++reloads }

// Trois étapes : A créée, B créée, A supprimée
await T.until(() => History.ready, 'historique chargé')
const a = await T.mark({type: 'txt', content: 'HistA', top: 500, left: 300})
await History.capture()
const iA = History.steps.length - 1
const b = await T.mark({type: 'txt', content: 'HistB', top: 600, left: 300})
await History.capture()
const iB = History.steps.length - 1
AObjet.remove(a)
await History.capture()
await AnalyseSaver.save()

T.test('panneau : petits caractères, clic sur une ligne = sélection seule, panneau gardé', async () => {
  await History.show()
  T.ok(panel(), 'panneau ouvert')
  const fs = parseFloat(getComputedStyle(panel().querySelector('div.history-list')).fontSize)
  const base = parseFloat(getComputedStyle(panel()).fontSize)
  T.ok(fs < base, `caractères plus petits (${fs} < ${base})`)
  T.eq(['btn-delete', 'btn-show', 'btn-restore'].map(c => btn(c).textContent), ['Supprimer', 'Montrer l’état', 'Revenir à cet état'], 'boutons')
  T.ok(['btn-delete', 'btn-show', 'btn-restore'].every(c => btn(c).disabled), 'boutons inactifs sans sélection')
  // Boutons jamais serrés l'un contre l'autre : 14 px (#498)
  const rs = ['btn-delete', 'btn-show', 'btn-restore'].map(c => btn(c).getBoundingClientRect())
  T.eq([Math.round(rs[1].left - rs[0].right), Math.round(rs[2].left - rs[1].right)], [14, 14], 'boutons écartés de 14 px')
  const before = JSON.stringify(History.steps)
  await realClick(row(iA))
  T.ok(panel(), 'panneau toujours ouvert')
  T.ok(row(iA).classList.contains('selected'), 'ligne sélectionnée')
  T.eq(JSON.stringify(History.steps), before, 'rien de fait')
  T.eq(reloads, 0, 'aucun rechargement')
  T.ok(['btn-delete', 'btn-show', 'btn-restore'].every(c => !btn(c).disabled), 'boutons actifs')
  const last = History.steps.length - 1
  await realClick(row(last))
  T.ok(btn('btn-delete').disabled && btn('btn-restore').disabled && btn('btn-show').disabled, 'état actuel : boutons inactifs')
  T.ok(panel().querySelector('button.btn-close'), 'bouton « Fermer »')
  panel().querySelector('button.btn-close').click()
  T.no(panel(), 'fermé par « Fermer »')
  await History.show()
  await T.invoke('test:realKey', {key: 'Escape'})
  await T.until(() => !panel(), 'fermé par Échap')
})

T.test('« Supprimer » : étape retirée, états suivants inchangés, enregistré', async () => {
  const n = History.steps.length
  const after = [iB, iB + 1].map(i => contents(History.stateAt(i)))
  await History.show()
  await realClick(row(iA))
  await realClick(btn('btn-delete'))
  await T.until(() => History.steps.length == n - 1, 'étape supprimée')
  T.eq([iB - 1, iB].map(i => contents(History.stateAt(i))), after, 'états des étapes suivantes inchangés')
  T.ok(panel(), 'panneau gardé ouvert')
  const file = (await T.readFile('history.jsonl')).split('\n').filter(l => l.trim())
  T.eq(file.length, n - 1, 'historique enregistré')
  History.close()
})

T.test('« Montrer l’état » : état de l’étape montré, rien enregistré, retour à l’état actuel à la fermeture', async () => {
  const idx = iB - 1 // (après la suppression) : A et B présentes
  await History.show()
  await realClick(row(idx))
  reloads = 0
  await realClick(btn('btn-show'))
  await T.until(() => reloads == 1, 'rechargement')
  T.eq(History.previewIndex, idx, 'étape montrée mémorisée')
  T.eq(JSON.parse(sessionStorage.getItem('history_panel')), {selected: idx}, 'panneau à rouvrir sur l’étape')
  // Données de l'analyse au rechargement : état de l'étape
  const data = History.previewData({analyse_tags: [], systems: [], infos: {}}, History.steps, idx)
  T.eq(data.analyse_tags.map(m => m.content).filter(c => String(c).startsWith('Hist')).sort(), ['HistA', 'HistB'], 'marques de l’étape')
  // Rien n'est enregistré pendant que l'état est montré
  const tags = await T.readFile('analyse_tags.yaml')
  T.eq(await AnalyseSaver.save(), true, 'enregistrement neutralisé')
  T.eq(await T.readFile('analyse_tags.yaml'), tags, 'fichier des marques inchangé')
  // Panneau rouvert après le rechargement, l'étape sélectionnée et montrée
  History.reopenPanel()
  await T.until(() => panel(), 'panneau rouvert')
  T.ok(row(idx).classList.contains('selected') && row(idx).classList.contains('shown'), 'étape sélectionnée et montrée')
  // « Annuler » à la place de « Montrer l’état » : retour à l'état actuel (#499)
  T.eq(btn('btn-show').textContent, 'Annuler', '« Annuler » pour l’étape montrée')
  T.no(btn('btn-show').disabled, '« Annuler » actif')
  reloads = 0
  await realClick(btn('btn-show'))
  await T.until(() => reloads == 1, 'rechargement')
  T.eq(History.previewIndex, null, '« Annuler » : plus d’étape montrée')
  T.eq(JSON.parse(sessionStorage.getItem('history_panel')), {selected: idx}, '« Annuler » : panneau à rouvrir sur l’étape')
  History.reopenPanel()
  await T.until(() => panel(), 'panneau rouvert')
  T.eq(btn('btn-show').textContent, 'Montrer l’état', 'de nouveau « Montrer l’état »')
  T.no(btn('btn-show').disabled, '« Montrer l’état » actif')
  // Étape de nouveau montrée
  reloads = 0
  await realClick(btn('btn-show'))
  await T.until(() => reloads == 1, 'rechargement')
  History.reopenPanel()
  await T.until(() => panel(), 'panneau rouvert')
  // Fermeture : retour à l'état actuel
  reloads = 0
  panel().querySelector('button.btn-close').click()
  await T.until(() => reloads == 1, 'rechargement')
  T.eq(History.previewIndex, null, 'plus d’étape montrée')
  T.eq(sessionStorage.getItem('history_panel'), null, 'panneau non rouvert')
})

T.test('« Revenir à cet état » : état repris (nouvelle étape), panneau gardé', async () => {
  const idx = iB - 1
  const n = History.steps.length
  await History.show()
  await realClick(row(idx))
  reloads = 0
  await realClick(btn('btn-restore'))
  await T.until(() => reloads == 1, 'rechargement')
  T.eq(History.steps.length, n + 1, 'étape « retour » ajoutée')
  T.eq(History.steps[n].kind, 'restore', 'type de l’étape')
  const yaml = await T.readFile('analyse_tags.yaml')
  T.ok(yaml.includes('HistA') && yaml.includes('HistB'), 'marques de l’étape enregistrées')
  T.eq(JSON.parse(sessionStorage.getItem('history_panel')), {selected: null}, 'panneau rouvert après le rechargement')
  sessionStorage.removeItem('history_panel')
  History.panel && History.panel.remove()
  AObjet.get(b.id) && AObjet.remove(b)
})

T.test('chargement : état montré seulement pour la même analyse', async () => {
  const { Current } = await T.imp('Current')
  const path = Current.analyse.data.path
  const idx = 1
  const base = () => ({path, analyse_tags: [{id: 9999, type: 'txt', content: 'Ailleurs'}], systems: [], infos: {}})
  sessionStorage.setItem('history_preview', JSON.stringify({index: idx, path}))
  const shown = await History.applyPreview(base())
  T.no(shown.analyse_tags.some(m => m.content == 'Ailleurs'), 'état de l’étape (pas celui du disque)')
  T.eq(History.previewIndex, idx, 'étape toujours montrée')
  sessionStorage.setItem('history_preview', JSON.stringify({index: idx, path: '/autre/analyse'}))
  const other = await History.applyPreview(base())
  T.ok(other.analyse_tags.some(m => m.content == 'Ailleurs'), 'autre analyse : données du disque')
  T.eq(History.previewIndex, null, 'étape montrée oubliée')
})
