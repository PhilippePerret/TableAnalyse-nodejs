// « Outils › Supprimer les blancs… » : panneau d'explication et de
// confirmation (« Renoncer » à gauche, « Supprimer »), rien sans
// confirmation (#372)
const { AObjet } = await T.imp('AObjet')
const { TableAnalyse } = await T.imp('TableAnalyse')
const { Systeme } = await T.imp('Systeme')
const { Preferences } = await T.imp('Preferences')

const panel = () => document.querySelector('#remove_blanks_panel')

T.test('menu « Supprimer les blancs… »', async () => {
  const tree = await T.invoke('test:appMenuTree')
  const find = items => { for ( const i of items ) { if ( i.label && i.label.startsWith('Supprimer les blancs') ) return i ; const f = i.submenu && find(i.submenu) ; if ( f ) return f } }
  T.eq(find(tree).label, 'Supprimer les blancs…', 'libellé avec « … »')
})

T.test('panneau : texte, valeur des préférences, boutons ; Renoncer ne change rien ; Supprimer réduit', async () => {
  const last = Systeme.last
  const far = await T.mark({type: 'txt', content: 'Très loin', top: last.top + last.obj.offsetHeight + 1500, left: 300})
  try {
    const top0 = far.top
    TableAnalyse.removeBlanks()
    const p = panel()
    T.ok(p, 'panneau ouvert')
    T.eq(far.top, top0, 'rien de changé avant confirmation')
    const v = Number(Preferences.get('max_table_blank'))
    T.eq(p.querySelector('.panneau-title').textContent, 'Supprimer les blancs', 'titre')
    T.includes(p.textContent, `Tous les « blancs » (espace sans aucune marque ni aucun système) sur la table d’analyse actuelle, dont la valeur sera supérieure à la valeur ${v} pixels définie dans les préférences seront ramenés à cette valeur.`, 'explication avec la valeur')
    T.includes(p.textContent, 'Attention, cette modification ne peut être annulée.', 'avertissement')
    const btns = [...p.querySelectorAll('.panneau-foot button')]
    T.eq(btns.map(b => b.textContent), ['Renoncer', 'Supprimer'], 'boutons')
    T.ok(btns[0].getBoundingClientRect().left < btns[1].getBoundingClientRect().left, '« Renoncer » à gauche')
    btns[0].click()
    T.no(panel(), 'Renoncer : panneau fermé')
    T.eq(far.top, top0, 'Renoncer : rien de changé')
    TableAnalyse.removeBlanks()
    panel().querySelector('button.btn-default').click()
    T.no(panel(), 'Supprimer : panneau fermé')
    T.ok(far.top < top0 - 1000, 'Supprimer : blanc réduit')
  } finally { panel() && panel().remove() ; AObjet.remove(far) }
})

T.test('aucun blanc : message, pas de panneau', async () => {
  TableAnalyse.removeBlanks()
  if ( panel() ) panel().querySelector('button.btn-default').click()
  TableAnalyse.removeBlanks()
  T.no(panel(), 'pas de panneau')
  const m = document.querySelector('div#message')
  T.includes(m && m.textContent, 'Aucun blanc à supprimer', 'message')
  m && m.click()
})
