// Réglette sans accord ni harmonie : affichée quand même, à sa taille
// (#345, remplace #326) ; une réglette commune sans accords : harmonies
// seules, sans délimiteur
const { AObjet } = await T.imp('AObjet')
const { Reglette } = await T.imp('Reglette')

const bars = () => [...document.querySelectorAll('div.reglette')]
const shown = b => getComputedStyle(b).display != 'none' && getComputedStyle(b).visibility != 'hidden'
const setSelect = (key, v) => { const el = document.querySelector(`#pref-${key}`) ; el.value = v ; el.dispatchEvent(new Event('change')) }
const W = () => document.documentElement.clientWidth, H = () => document.documentElement.clientHeight

AObjet.items.filter(m => ['acc', 'har'].includes(m.type)).forEach(m => AObjet.remove(m))
await T.wait(300)

T.test('aucun accord ni harmonie : réglette affichée, à sa taille, contre le bord (#345)', async () => {
  setSelect('reglette_position_acc', 'left') ; setSelect('reglette_position_har', 'left')
  await T.wait(100)
  T.eq(bars().length, 1, 'une réglette')
  let b = bars()[0], r = b.getBoundingClientRect()
  T.ok(shown(b), 'affichée')
  T.eq(b.querySelectorAll('div.rg-tile').length, 0, 'aucune marque')
  T.eq(r.left, 0, 'à gauche, contre le bord')
  T.ok(r.width >= Reglette.size, `largeur d’une marque au moins (${r.width})`)
  T.ok(r.height > 100, 'toute la hauteur')
  setSelect('reglette_position_har', 'right')
  await T.wait(100)
  T.eq(bars().length, 2, 'deux réglettes')
  T.ok(bars().every(shown), 'deux réglettes : toutes deux affichées')
  const right = bars().find(x => x.classList.contains('right')).getBoundingClientRect()
  T.ok(Math.abs(right.right - W()) <= 1 && right.width >= Reglette.size, 'à droite, à sa taille')
  setSelect('reglette_position_acc', 'bottom') ; setSelect('reglette_position_har', 'bottom')
  await T.wait(100)
  b = bars()[0] ; r = b.getBoundingClientRect()
  T.ok(shown(b), 'en bas : affichée')
  T.ok(Math.abs(r.bottom - H()) <= 1 && r.height >= Reglette.size, `en bas, à sa taille (${r.height})`)
  setSelect('reglette_position_har', 'none') ; setSelect('reglette_position_acc', 'none')
  await T.wait(100)
  T.eq(bars().length, 0, '« Ne pas afficher » : aucune réglette')
  setSelect('reglette_position_acc', 'left') ; setSelect('reglette_position_har', 'left')
})

T.test('première harmonie posée : dans la réglette, sans délimiteur ; retirée : réglette vide, toujours affichée', async () => {
  const h = await T.mark({type: 'har', content: 'V', top: 700, left: 500})
  const bar = bars()[0]
  await T.until(() => bar.querySelectorAll('div.rg-tile').length == 1, 'harmonie dans la réglette')
  T.eq([...bar.querySelectorAll('div.rg-tile')].map(t => t.title), ['V'], 'harmonie')
  T.eq(bar.querySelectorAll('div.rg-sep').length, 0, 'pas de délimiteur')
  const a = await T.mark({type: 'acc', content: 'G', top: 600, left: 500})
  await T.until(() => bar.querySelectorAll('div.rg-sep').length == 1, 'accord ajouté : délimiteur')
  AObjet.remove(a) ; AObjet.remove(h)
  await T.until(() => bar.querySelectorAll('div.rg-tile').length == 0, 'marques retirées')
  T.ok(shown(bar), 'réglette toujours affichée')
})
