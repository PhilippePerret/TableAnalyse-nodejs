// Création d'une analyse (partition découpée) : aucun message (#325) ;
// analyse sans système : message pour les obtenir
const { App } = await T.imp('App')
const { t } = await T.imp('i18n')

T.test('aucun message après la création de l’analyse (découpe)', async () => {
  T.eq(App.openingMessage({just_cut: true, systems_in_folder: ['system-001.jpg']}), null, 'découpe')
  T.eq(App.openingMessage({just_cut: true, systems_in_folder: []}), null, 'découpe sans système')
  T.eq(t('messages.after_cut'), 'messages.after_cut', 'texte supprimé')
})

T.test('ouverture ordinaire : rien ; sans système : message', async () => {
  T.eq(App.openingMessage({systems_in_folder: ['system-001.jpg']}), null, 'avec systèmes')
  T.eq(App.openingMessage({systems_in_folder: []}), 'messages.no_systems', 'sans système')
  T.no(document.querySelector('#message') && document.querySelector('#message').textContent.includes('gommer'), 'aucun message affiché')
})
