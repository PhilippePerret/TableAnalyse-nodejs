// Texte long : « Aspect… » avant la création, rien sur la table (#470)
const { AMark } = await T.imp('AMark')
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { Preferences } = await T.imp('Preferences')
const { Stage } = await T.imp('Exporter')
const ed = () => document.querySelector('div.mini_editeur:not(.hidden)')
const pickLong = async () => {
  await T.until(() => document.querySelector('div.container_getter_in_list:not(.hidden) li[value="long"]'), 'liste des textes')
  const li = [...document.querySelectorAll('div.container_getter_in_list:not(.hidden) li[value="long"]')].pop()
  T.mouse(li, 'mousedown') ; T.mouse(li, 'mouseup') ; li.click()
  await T.until(() => ed(), 'éditeur')
}
const cw = el => parseFloat(getComputedStyle(el).width)
const LONG = 'Un texte long de démonstration assez long pour voir sa largeur sur la table, et encore un peu plus de texte pour remplir. '.repeat(4)

T.test('« Aspect… » avant de poser le texte long : rien n’apparait sur la table, réglages gardés pour la création', async () => {
  window.scrollTo(0, 0)
  const before = new Set(AObjet.items.map(m => m.id))
  const shown = () => [...document.querySelectorAll('div.amark')].filter(o => o.getBoundingClientRect().width > 0 && getComputedStyle(o).visibility != 'hidden' && !before.has(Number(o.id.replace('amark-', ''))))
  AMark.createNew({pageX: 300, pageY: 200, clientX: 300, clientY: 200}, undefined, {type: 'txt'})
  await pickLong()
  await T.until(() => !ed().querySelector('button.aspect').classList.contains('hidden'), 'bouton « Aspect… »')
  ed().querySelector('button.aspect').click()
  await T.until(() => BorderEditor.panel, 'panneau « Aspect »')
  T.eq(shown(), [], 'aucune marque sur la table')
  const rows = [...document.querySelectorAll('#border_editor .rows > div.row')]
  const [c] = rows.find(r => r.querySelector('label').textContent == 'Colonnes').querySelectorAll('input.range-value')
  c.value = '3' ; c.dispatchEvent(new Event('input'))
  const full = document.querySelector('#border_editor input.full-width')
  full.checked = true ; full.dispatchEvent(new Event('change'))
  T.eq(shown(), [], 'colonnes, pleine largeur : toujours rien sur la table')
  document.querySelector('#border_editor div.buttons .btn-default').click()
  T.eq(shown(), [], 'panneau fermé : rien')
  ed().querySelector('textarea:not(.short-text)').value = 'Texte'
  ed().querySelector('button.ok').click()
  await T.until(() => AObjet.items.some(m => !before.has(m.id)), 'texte créé')
  const m = AObjet.items.find(m => !before.has(m.id))
  try {
    T.eq([m.data.columns, m.data.full_width], [3, true], 'réglages appliqués au texte créé')
    T.ok(getComputedStyle(m.obj).visibility != 'hidden', 'texte créé visible')
  } finally { AObjet.remove(m) }
})

