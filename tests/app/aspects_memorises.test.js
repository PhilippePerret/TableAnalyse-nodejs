// Aspects mémorisés (#435) : panneau « Aspect », menu des aspects du type
// de marque en haut, « Mémoriser comme [nom] OK » en bas ; un aspect ne
// s'applique qu'aux marques de son type
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')

const P = () => document.querySelector('#border_editor')
const menu = () => P().querySelector('select.aspects-menu')
const names = () => [...menu().options].slice(1).map(o => o.value)

T.test('panneau : menu en haut, à gauche (aligné sur « Mémoriser comme »), « Mémoriser comme » + OK en bas', async () => {
  const m = await T.mark({type: 'mot', content: 'A', top: 600, left: 400})
  try {
    AObjet.deselectAll() ; AObjet.addToSelection(m)
    BorderEditor.open([m])
    await BorderEditor.aspectsReady
    const rows = P().querySelector('div.rows')
    T.eq(rows.firstElementChild, menu(), 'menu en premier')
    const memo = P().querySelector('div.row.aspect-memorize')
    T.ok(memo, 'rangée « Mémoriser comme »')
    T.eq(memo.querySelector('label').textContent, 'Mémoriser comme', 'libellé')
    T.eq(memo.querySelector('button').textContent, 'OK', 'bouton « OK »')
    T.eq(rows.lastElementChild, memo, 'en bas des réglages')
    T.eq(Math.round(menu().getBoundingClientRect().left), Math.round(memo.querySelector('label').getBoundingClientRect().left), 'menu aligné sur « Mémoriser comme »')
    const next = menu().nextElementSibling.querySelector('label, .fields')
    T.ok(next.getBoundingClientRect().top - menu().getBoundingClientRect().bottom >= 12, 'menu légèrement détaché')
  } finally { BorderEditor.close() ; AObjet.deselectAll() ; AObjet.remove(m) }
})

T.test('mémoriser puis appliquer un aspect de motif : à un autre motif seulement (enregistré dans l’application)', async () => {
  const a = await T.mark({type: 'mot', content: 'A', top: 600, left: 300})
  const b = await T.mark({type: 'mot', content: 'B', top: 600, left: 800})
  const c = await T.mark({type: 'cir', top: 900, left: 300})
  const saved = await T.invoke('aspects:get')
  try {
    AObjet.deselectAll() ; AObjet.addToSelection(a)
    BorderEditor.open([a])
    await BorderEditor.aspectsReady
    BorderEditor.width.value = 7
    BorderEditor.intensity.value = 30
    a.previewBorder({width: 7, intensity: 30})
    const memo = P().querySelector('div.row.aspect-memorize')
    memo.querySelector('input').value = 'Épais clair'
    memo.querySelector('button').click()
    await T.until(async () => ((await T.invoke('aspects:get')).mot || {})['Épais clair'], 'enregistré dans l’application')
    const st = (await T.invoke('aspects:get')).mot['Épais clair']
    T.eq([st.border.width, st.border.intensity], [7, 30], 'épaisseur et intensité')
    T.ok(names().includes('Épais clair'), 'dans le menu')
    T.eq(memo.querySelector('input').value, '', 'champ vidé')
    P().querySelector('div.buttons .btn-default').click()
    // Autre motif : appliqué (aperçu, puis OK)
    AObjet.deselectAll() ; AObjet.addToSelection(b)
    BorderEditor.open([b])
    await BorderEditor.aspectsReady
    T.ok(names().includes('Épais clair'), 'autre motif : aspect proposé')
    menu().value = 'Épais clair' ; menu().dispatchEvent(new Event('change'))
    T.eq([BorderEditor.width.value, BorderEditor.intensity.value], [7, 30], 'champs réglés')
    T.eq(menu().value, '', 'menu remis')
    P().querySelector('div.buttons .btn-default').click()
    T.eq([b.border.width, b.border.intensity], [7, 30], 'motif : aspect appliqué')
    T.eq(getComputedStyle(b.obj).borderTopWidth, '7px', 'à l’affichage')
    // Cercle : pas les aspects des motifs
    AObjet.deselectAll() ; AObjet.addToSelection(c)
    BorderEditor.open([c])
    await BorderEditor.aspectsReady
    T.no(names().includes('Épais clair'), 'cercle : aspects des motifs absents')
  } finally {
    BorderEditor.close() ; AObjet.deselectAll()
    await T.invoke('aspects:save', {aspects: saved})
    ;[a, b, c].forEach(m => AObjet.remove(m))
  }
})

T.test('sans nom : message d’erreur, rien d’enregistré ; marques de types différents : pas d’aspects', async () => {
  const a = await T.mark({type: 'mot', content: 'A', top: 600, left: 300})
  const c = await T.mark({type: 'cir', top: 900, left: 300})
  const saved = await T.invoke('aspects:get')
  try {
    AObjet.deselectAll() ; AObjet.addToSelection(a)
    BorderEditor.open([a])
    await BorderEditor.aspectsReady
    P().querySelector('div.row.aspect-memorize button').click()
    await T.wait(100)
    T.eq(JSON.stringify(await T.invoke('aspects:get')), JSON.stringify(saved), 'rien d’enregistré')
    T.includes(P().textContent, 'Il faut donner un nom à l’aspect.', 'message')
    BorderEditor.close()
    BorderEditor.open([a, c])
    T.no(P().querySelector('select.aspects-menu'), 'types différents : pas de menu')
    T.no(P().querySelector('div.row.aspect-memorize'), 'types différents : pas de « Mémoriser comme »')
  } finally { BorderEditor.close() ; AObjet.deselectAll() ; [a, c].forEach(m => AObjet.remove(m)) }
})
