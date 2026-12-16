// « Partage › Rejoindre… » sans partage : adresse attendue rappelée (#502)
const { Partage } = await T.imp('Partage')

T.test('aucun partage : « Aucun partage en cours pour votre adresse <adresse> »', async () => {
  try {
    Partage.buildJoinPanel([], 'eleve@exemple.fr')
    const msg = document.querySelector('#partage_join div.partage-empty, div.partage-panneau div.partage-empty')
    T.ok(msg, 'message affiché')
    T.eq(msg.textContent, 'Aucun partage en cours pour votre adresse eleve@exemple.fr', 'message avec l’adresse')
  } finally { Partage.closePanel() }
})
