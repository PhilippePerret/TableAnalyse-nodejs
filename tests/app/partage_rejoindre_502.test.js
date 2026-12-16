// « Partage › Rejoindre… » (#502) : sans partage, adresse attendue
// rappelée ; une carte par partage ; « Réinitialiser » (adresse oubliée,
// nouvelle saisie) ; première fois : adresse et code vérifiés avant tout
// envoi, « Nouveau code » à droite du code
const { Partage } = await T.imp('Partage')
const q = (id, sel) => document.querySelector(`#${id} ${sel}`)
const msg = id => q(id, 'div.panneau-msg').textContent.trim()

T.test('aucun partage : « Aucun partage en cours pour votre adresse » + adresse', async () => {
  try {
    Partage.buildJoinPanel([], 'eleve@exemple.fr')
    const m = q('partage_join', 'div.partage-empty')
    T.ok(m, 'message affiché')
    T.eq(m.textContent, 'Aucun partage en cours pour votre adresse eleve@exemple.fr', 'message avec l’adresse')
    T.eq(m.querySelector('b').textContent, 'eleve@exemple.fr', 'adresse en gras')
    T.ok(q('partage_join', 'button.btn-default').disabled, '« Rejoindre » inactif')
    T.ok(q('partage_join', 'button.partage-reset'), 'bouton « Réinitialiser »')
  } finally { Partage.closePanel() }
})

T.test('partages : une carte chacun, première choisie, clic = choix', async () => {
  try {
    Partage.buildJoinPanel([{id: 'a', titre: 'Sonate', pseudo: 'Phil'}, {id: 'b', titre: 'Prélude', pseudo: 'Marion'}], 'eleve@exemple.fr')
    const cards = [...document.querySelectorAll('#partage_join div.partage-card')]
    T.eq(cards.map(c => c.querySelector('.partage-card-title').textContent), ['Sonate', 'Prélude'], 'titres')
    T.eq(cards[1].querySelector('.partage-card-pseudo').textContent, 'partagée par Marion', 'analyste')
    T.ok(cards[0].classList.contains('selected'), 'première choisie')
    cards[1].click()
    T.ok(cards[1].classList.contains('selected') && !cards[0].classList.contains('selected'), 'clic : seconde choisie')
  } finally { Partage.closePanel() }
})

T.test('« Réinitialiser » : adresse oubliée, saisie de l’adresse et du code', async () => {
  try {
    await T.invoke('partage:reset')
    const s = await T.invoke('partage:state')
    T.eq(s.identity.email, null, 'adresse oubliée')
    Partage.buildJoinPanel([], 'eleve@exemple.fr')
    q('partage_join', 'button.partage-reset').click()
    await T.until(() => document.querySelector('#partage_code'), 'panneau de l’adresse et du code')
  } finally { Partage.closePanel() }
})

T.test('première fois : libellés, « Nouveau code », vérifications sans envoi', async () => {
  try {
    Partage.openCode()
    T.eq([...document.querySelectorAll('#partage_code label.partage-lab')].map(l => l.textContent), ['Adresse mail invitée', 'Code reçu par email'], 'libellés')
    const btnNew = q('partage_code', 'div.partage-code-line button.partage-new-code')
    T.eq(btnNew && btnNew.textContent, 'Nouveau code', '« Nouveau code » à droite du code')
    const rs = [q('partage_code', 'input.partage-code'), btnNew].map(e => e.getBoundingClientRect())
    T.eq(Math.round(rs[1].left - rs[0].right), 14, 'à 14 px du champ')
    const join = q('partage_code', 'button.btn-default')
    join.click()
    T.eq(msg('partage_code'), 'Aucune adresse indiquée.', 'sans adresse')
    q('partage_code', 'input.partage-email').value = 'tata'
    join.click()
    T.eq(msg('partage_code'), 'Adresse email invalide.', 'adresse invalide')
    q('partage_code', 'input.partage-email').value = 'eleve@exemple.fr'
    join.click()
    T.eq(msg('partage_code'), 'Aucun code indiqué.', 'sans code')
    q('partage_code', 'input.partage-email').value = ''
    btnNew.click()
    T.eq(msg('partage_code'), 'Aucune adresse indiquée.', '« Nouveau code » sans adresse')
  } finally { Partage.closePanel() }
})

T.test('analyse sans titre : « Analyse sans titre »', async () => {
  try {
    Partage.buildJoinPanel([{id: 'a', titre: '', pseudo: 'Phil'}, {id: 'b', titre: '  ', pseudo: 'Marion'}], 'eleve@exemple.fr')
    T.eq([...document.querySelectorAll('#partage_join .partage-card-title')].map(e => e.textContent), ['Analyse sans titre', 'Analyse sans titre'], 'titre de remplacement')
  } finally { Partage.closePanel() }
})
