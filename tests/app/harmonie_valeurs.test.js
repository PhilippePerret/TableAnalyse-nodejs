// Harmonies : valeurs proposées fixes, définies par la préférence
// « Valeurs par défaut des harmonies » (section « Marques »),
// au lieu des valeurs déjà utilisées (#307)
const { AMark } = await T.imp('AMark')
const { AMark_Editor } = await T.imp('AMark_Editor')
const { AObjet } = await T.imp('AObjet')
const { Preferences } = await T.imp('Preferences')
const { Current } = await T.imp('Current')

const DEFAUT = 'I I46 I* V V7 V* V** IV II II* II7 VII V/V VII/V'
const ev = {pageX: 600, pageY: 600, clientX: 600, clientY: 600}
const panel = () => document.querySelector('#preferences-panel')
const field = () => document.querySelector('#pref-harmony_values')
const setField = v => { field().value = v ; field().dispatchEvent(new Event('input')) }
const newIds = () => { const before = new Set(AObjet.items.map(m => m.id)) ; return () => AObjet.items.find(m => !before.has(m.id)) }
const editor = type => {
  const ed = new AMark_Editor({event: ev, type, onReleaseMethod: AMark.createNew.bind(AMark, ev)})
  ed.proceed()
  return ed.editorOfAMarkContent
}

T.test('préférences : section « Marques » après « Taille des marques », valeur par défaut', async () => {
  const titles = [...panel().querySelectorAll('div.pref-group')].map(d => d.textContent)
  const i = titles.indexOf('Taille des marques')
  T.eq(titles[i + 1], 'Marques', 'section suivante')
  const lab = panel().querySelector('label[for="pref-harmony_values"]')
  T.eq(lab && lab.textContent, 'Valeurs par défaut des harmonies', 'libellé')
  const group = [...panel().querySelectorAll('div.pref-group')].find(d => d.textContent == 'Marques')
  // (après « Création d’une nouvelle marque », #352)
  T.eq(group.nextElementSibling.nextElementSibling.querySelector('label').getAttribute('for'), 'pref-harmony_values', 'champ dans la section')
  T.eq(field().value, DEFAUT, 'champ')
  T.eq(Preferences.get('harmony_values'), DEFAUT, 'préférence')
})

T.test('harmonie : valeurs fixes par défaut, sans les valeurs déjà utilisées', async () => {
  const old = await T.mark({type: 'har', content: 'XIII'})
  const e = editor('har')
  T.eq(e.suggestValues, DEFAUT.split(' '), 'valeurs proposées')
  e.close ? e.close() : null
  AObjet.remove(old)
})

T.test('harmonie : valeur proposée choisie → marque créée avec cette valeur', async () => {
  const found = newIds()
  const e = editor('har')
  e.chooseSuggestion(e.suggestValues.indexOf('V/V'))
  const m = found()
  T.eq(m && m.content, 'V/V', 'contenu')
  m && AObjet.remove(m)
})

T.test('préférence modifiée : nouvelles valeurs proposées, enregistrées (application, #346)', async () => {
  setField('  I  IV   V7 ')
  const e = editor('har')
  T.eq(e.suggestValues, ['I', 'IV', 'V7'], 'valeurs proposées')
  e.close ? e.close() : null
  await Current.analyse.savePreferences()
  await T.wait(300)
  const defaults = await T.invoke('app:getDefaults')
  T.includes(defaults.harmony_values, 'I  IV   V7', 'préférence enregistrée (application)')
  T.no((await T.readFile('preferences.yaml')).includes('I  IV   V7'), 'pas dans l’analyse (non verrouillée)')
  setField(DEFAUT)
})

T.test('accords : toujours les valeurs déjà utilisées', async () => {
  const m = await T.mark({type: 'acc', content: 'Fa7'})
  const e = editor('acc')
  T.ok(e.suggestValues.includes('Fa7'), 'valeur utilisée proposée')
  T.no(e.suggestValues.includes('V7'), 'pas de valeur d’harmonie')
  e.close ? e.close() : null
  AObjet.remove(m)
})
