// Erreurs (#544) : picto qui met le texte de l'erreur dans le
// presse-papier (boite des messages, message d'un panneau, aperçu de la
// partition rapide) ; texte des erreurs sélectionnable
const { erreur } = await T.imp('lib/Message')
const { QuickScore } = await T.imp('QuickScore')
const center = el => { const r = el.getBoundingClientRect() ; return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)} }

T.test('boite des messages : picto « Copier l’erreur », texte copié', async () => {
  erreur('Erreur d’essai 544\nseconde ligne')
  const box = document.querySelector('#message')
  const btn = box.querySelector('span.copy-picto')
  T.ok(btn, 'picto')
  T.eq(btn.title, 'Copier l’erreur', 'infobulle')
  T.eq(getComputedStyle(box.querySelector('div.msg-content')).userSelect, 'text', 'texte sélectionnable')
  await T.invoke('test:realClick', center(btn))
  await T.until(async () => (await T.invoke('test:clipboard')).includes('Erreur d’essai 544'), 'presse-papier')
  T.includes(await T.invoke('test:clipboard'), 'seconde ligne', 'tout le texte')
  T.ok(btn.classList.contains('copied'), 'copié : vert')
  T.ok(!box.classList.contains('hidden'), 'boite toujours ouverte')
})

T.test('partition rapide : erreur de l’aperçu copiable', async () => {
  QuickScore.panneau.isOpened || QuickScore.toggle()
  QuickScore.musCodeField.value = '-> zz544\nc f xy c'
  await QuickScore.refreshPreview()
  const box = document.querySelector('#quick_score_preview')
  // (aperçu lancé à l'ouverture du panneau : le dernier l'emporte)
  await T.until(() => box.querySelector('pre.qs-error'), 'erreur affichée', 30000)
  const pre = box.querySelector('pre.qs-error')
  const btn = box.querySelector('span.copy-picto')
  T.ok(btn, 'picto')
  await T.invoke('test:realClick', center(btn))
  await T.until(async () => (await T.invoke('test:clipboard')) == pre.textContent, 'erreur copiée')
  QuickScore.musCodeField.value = ''
  QuickScore.panneau.isOpened && QuickScore.toggle()
})
