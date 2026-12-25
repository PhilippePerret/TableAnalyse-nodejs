// Messages dans les panneaux (#370) : zone réservée, vide, sous le corps
// et au-dessus du pied de page ; message temporisé sans que le panneau
// change de taille ni de place ; aucune fenêtre de message
const { AObjet } = await T.imp('AObjet')
const { Liaison } = await T.imp('Liaison')
const { LiaisonEditor } = await T.imp('LiaisonEditor')
const { Exporter } = await T.imp('Exporter')
const { panelMessage } = await T.imp('Panneau')

const box = el => { const r = el.getBoundingClientRect() ; return [r.left, r.top, r.width, r.height].map(Math.round) }
const globalMsg = () => { const m = document.querySelector('div#message') ; return !!m && !m.classList.contains('hidden') && m.getBoundingClientRect().width > 0 }

T.test('panneau « Liaison » : zone vide réservée, message sans mouvement', async () => {
  const a = await T.mark({type: 'txt', content: 'Un', top: 600, left: 300})
  const b = await T.mark({type: 'txt', content: 'Deux', top: 700, left: 600})
  let lia
  try {
    AObjet.deselectAll() ; [a, b].forEach(m => AObjet.addToSelection(m))
    lia = Liaison.link(AObjet.selection)
    await T.wait(300)
    const p = LiaisonEditor.panel
    const zone = p.querySelector(':scope > div.panneau-msg')
    T.ok(zone, 'zone des messages')
    T.eq(zone.textContent, '', 'vide à l’ouverture')
    T.ok(zone.offsetHeight >= 20, 'place réservée')
    const foot = p.querySelector(':scope > div.panneau-foot')
    T.eq(zone.nextElementSibling, foot, 'juste au-dessus du pied de page')
    T.ok(!foot.contains(zone), 'hors du pied de page')
    T.eq(getComputedStyle(zone).borderLeftWidth, '0px', 'aucun trait')
    const before = box(p), zb = box(zone)
    // Nom manquant : erreur dans le panneau
    await LiaisonEditor.saveType('')
    T.includes(zone.textContent, 'nom', 'erreur affichée dans le panneau')
    T.ok(zone.classList.contains('error'), 'style erreur')
    T.no(globalMsg(), 'aucune fenêtre de message')
    T.eq(box(p), before, 'panneau : ni taille ni place changées')
    T.eq(box(zone), zb, 'zone : ni taille ni place changées')
    // Erreur : picto pour la copier (#544)
    const picto = zone.querySelector('span.copy-picto')
    T.ok(picto, 'erreur : picto « Copier l’erreur »')
    const pr = picto.getBoundingClientRect()
    await T.invoke('test:realClick', {x: Math.round(pr.left + pr.width / 2), y: Math.round(pr.top + pr.height / 2)})
    await T.until(async () => (await T.invoke('test:clipboard')).includes('nom'), 'erreur copiée')
    // Message long : reste sur une ligne
    panelMessage(p, 'Message très long '.repeat(20))
    T.eq(box(p), before, 'message long : panneau inchangé')
    T.no(zone.classList.contains('error'), 'message (pas erreur)')
    panelMessage(p, 'Court', {duration: 200})
    await T.wait(350)
    T.eq(zone.textContent, '', 'message effacé après sa durée')
    T.no(zone.classList.contains('on'), 'zone revenue vide')
    T.eq(box(p), before, 'après effacement : panneau inchangé')
  } finally {
    LiaisonEditor.close()
    lia && lia.remove()
    AObjet.deselectAll()
    ;[a, b].forEach(m => AObjet.get(m.id) && AObjet.remove(m))
  }
})

T.test('panneau d’export : erreur de saisie dans le panneau', async () => {
  Exporter.ask() ; await T.wait(200)
  const p = document.querySelector('#export_panel')
  try {
    const zone = p.querySelector(':scope > div.panneau-msg')
    T.ok(zone && zone.textContent == '', 'zone vide réservée')
    // (plage de mesures invalide)
    const range = p.querySelector('#export_measures_range')
    T.ok(range, 'champ de la plage de mesures')
    const before = box(p)
    p.querySelector('#export_measures_some').checked = true
    range.value = 'abc'
    const ok = Array.from(p.querySelectorAll('button.btn-default')).find(b => b.offsetParent || b.getBoundingClientRect().width)
    ok.click()
    await T.wait(50)
    T.ok(zone.textContent.length > 5 && zone.classList.contains('error'), 'erreur dans le panneau')
    T.no(globalMsg(), 'aucune fenêtre de message')
    T.eq(box(p), before, 'panneau inchangé')
  } finally {
    const c = p && p.querySelector('button.btn-close') ; c && c.click()
  }
})

T.test('panneau fermé : boite des messages (repli)', async () => {
  const d = document.createElement('div')
  panelMessage(d, 'Repli')
  T.ok(globalMsg(), 'fenêtre de message')
  document.querySelector('div#message').click()
})
