// Réglette sans accord ni harmonie : pas affichée (#326) ; une réglette
// commune sans accords : harmonies seules, sans délimiteur
const { AObjet } = await T.imp('AObjet')
const { Reglette } = await T.imp('Reglette')

const bars = () => [...document.querySelectorAll('div.reglette')]
const shown = b => getComputedStyle(b).display != 'none'
const setSelect = (key, v) => { const el = document.querySelector(`#pref-${key}`) ; el.value = v ; el.dispatchEvent(new Event('change')) }

AObjet.items.filter(m => ['acc', 'har'].includes(m.type)).forEach(m => AObjet.remove(m))
await T.wait(300)

T.test('aucun accord ni harmonie : pas de réglette', async () => {
  T.ok(bars().length > 0 && bars().every(b => !shown(b)), 'réglette non affichée')
  setSelect('reglette_position_har', 'right')
  T.ok(bars().every(b => !shown(b)), 'deux réglettes : aucune affichée')
  setSelect('reglette_position_har', 'left')
})

T.test('première harmonie posée : réglette affichée, sans délimiteur ; retirée : plus de réglette', async () => {
  const h = await T.mark({type: 'har', content: 'V', top: 700, left: 500})
  await T.until(() => bars().some(shown), 'réglette affichée')
  const bar = bars().find(shown)
  T.eq([...bar.querySelectorAll('div.rg-tile')].map(t => t.title), ['V'], 'harmonie')
  T.eq(bar.querySelectorAll('div.rg-sep').length, 0, 'pas de délimiteur')
  const a = await T.mark({type: 'acc', content: 'G', top: 600, left: 500})
  await T.until(() => bar.querySelectorAll('div.rg-sep').length == 1, 'accord ajouté : délimiteur')
  AObjet.remove(a) ; AObjet.remove(h)
  await T.until(() => bars().every(b => !shown(b)), 'plus de réglette')
})
