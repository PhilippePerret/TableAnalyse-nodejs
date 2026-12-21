// Panneau « Nouvelle analyse » (#528) : identifiant (caractères permis
// seulement), dossier dessous (« Modifier… »), conventions (valeurs des
// préférences par défaut)
const { Analyse } = await T.imp('Analyse')
const { Preferences } = await T.imp('Preferences')
const box = () => document.querySelector('#new_analyse_box')

T.test('panneau : identifiant, dossier, conventions ; caractères non permis jamais entrés', async () => {
  const p = Analyse.askNewAnalyseId('/chemin/du/dossier')
  await T.until(() => box(), 'panneau')
  try {
    T.eq(box().querySelector('label[for="new_analyse_id"]').textContent, 'Identifiant de l’analyse', 'libellé')
    T.no(box().querySelector('div.hint'), 'aucun texte d’aide')
    const id = box().querySelector('div.na-identity')
    T.ok(id && id.querySelector('#new_analyse_id'), 'identifiant dans un cadre')
    T.eq(id.querySelector('div.na-path span').textContent, '/chemin/du/dossier', 'dossier sous l’identifiant')
    T.ok(id.querySelector('#new_analyse_id').compareDocumentPosition(id.querySelector('div.na-path')) & Node.DOCUMENT_POSITION_FOLLOWING, 'dossier après l’identifiant')
    T.eq(id.querySelector('div.na-path button').textContent, 'Modifier…', 'bouton « Modifier… »')
    T.eq(box().querySelector('div.na-gname').textContent, 'Conventions', 'nom du cadre des conventions')
    T.includes(box().querySelector('p.na-text').textContent, 'une fois pour toutes (pour cette analyse seulement)', 'texte')
    T.eq([...box().querySelectorAll('div.na-grid > label')].map(l => l.textContent), ['Saisie des notes', 'Affichage des notes', 'Chiffrage des accords', 'Majuscule versus minuscule'], 'libellés')
    for ( const k of ['notation_input', 'notation_display', 'harmony_system', 'chord_convention'] ) T.eq(box().querySelector(`#new-${k}`).value, Preferences.get(k), `${k} : préférence`)
    T.ok(box().querySelector('div.na-grid .columns-menu, div.na-grid [class*="cols"]') || box().querySelector('#new-chord_convention').closest('div.na-grid > div').children.length, 'menu à colonnes')
    const f = box().querySelector('#new_analyse_id')
    f.value = 'Sonate op. 13/é' ; f.dispatchEvent(new Event('input'))
    T.eq(f.value, 'Sonateop13', 'caractères non permis retirés')
  } finally { box() && box().querySelector('button.btn-close').click() }
  T.eq(await p, null, 'renoncement')
})

T.test('« Créer » : identifiant, dossier et conventions choisies', async () => {
  const folder = await T.invoke('test:tmpFolder', {files: []})
  const p = Analyse.askNewAnalyseId(folder)
  await T.until(() => box(), 'panneau')
  const f = box().querySelector('#new_analyse_id') ; f.value = 'essai-528' ; f.dispatchEvent(new Event('input'))
  const sys = box().querySelector('#new-harmony_system') ; sys.value = 'figured' ; sys.dispatchEvent(new Event('change'))
  const conv = box().querySelector('#new-chord_convention') ; conv.value = 'minor' ; conv.dispatchEvent(new Event('change'))
  box().querySelector('button.btn-default').click()
  const res = await p
  T.eq([res.id, res.folder], ['essai-528', folder], 'identifiant et dossier')
  T.eq([res.conventions.harmony_system, res.conventions.chord_convention], ['figured', 'minor'], 'conventions choisies')
})
