// Convention pour les accords (#504) : préférence seule ; texte saisi
// JAMAIS transformé ; harmonies proposées par défaut suivant la
// convention (sauf valeurs redéfinies) ; glyphes « i » et « v » visibles
const { Preferences } = await T.imp('Preferences')
const { PreferencesAppData, HARMONY_VALUES } = await T.imp('Preferences_AppData')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { AMark } = await T.imp('AMark')
const { AMark_Editor } = await T.imp('AMark_Editor')
const { AObjet } = await T.imp('AObjet')
const { AnalyseSaver } = await T.imp('AnalyseSaver')

const field = () => document.querySelector('#pref-chord_convention')
const choose = v => { const f = field() ; f.value = v ; f.dispatchEvent(new Event('change')) }
const harmonyField = () => document.querySelector('#pref-harmony_values')
const ev = {pageX: 600, pageY: 600, clientX: 600, clientY: 600}
// Harmonie créée par l'éditeur avec le texte +typed+
const createHar = typed => {
  const before = new Set(AObjet.items.map(m => m.id))
  const ed = new AMark_Editor({event: ev, type: 'har', onReleaseMethod: AMark.createNew.bind(AMark, ev)})
  ed.proceed()
  ed.editorOfAMarkContent.textField.value = typed
  ed.editorOfAMarkContent.onClickOK()
  return AObjet.items.find(m => !before.has(m.id))
}

T.test('préférence : libellé, choix, défaut, explication, section « Écriture des notes »', async () => {
  const d = PreferencesAppData.chord_convention
  T.eq(d.default, 'classic', 'défaut : convention habituelle')
  T.eq(d.values.map(v => v.cols), [['Accord', 'Simple note'], ['Accord majeur', 'Accord mineur']], 'choix')
  PreferencesPanel.toggle() ; await T.wait(100)
  try {
    T.ok(field(), 'dans le panneau')
    const label = field().closest('.div-data').querySelector('label')
    T.eq(label.textContent.replace(/\s*:\s*$/, '').trim(), 'Convention', 'libellé')
    T.ok(label.title, 'explication au survol')
    const row = field().closest('.div-data')
    // (sous-libellé de « Chiffrage accords », basse chiffrée)
    T.ok(row.previousElementSibling && row.previousElementSibling.querySelector('#pref-harmony_system'), 'après « Chiffrage accords »')
    T.ok(row.classList.contains('pref-indent') && row.classList.contains('pref-sub'), 'sous-libellé, en retrait')
    // Libellé sur une seule ligne, sans déborder
    const lr = label.getBoundingClientRect()
    T.ok(lr.height < 30, `libellé sur une ligne (${Math.round(lr.height)} px)`)
    T.ok(Preferences.hasLockUI('chord_convention'), 'verrouillable pour l’analyse')
  } finally { PreferencesPanel.toggle() }
})

T.test('harmonies par défaut suivant la convention ; valeurs redéfinies gardées', async () => {
  const conv0 = Preferences.get('chord_convention'), vals0 = Preferences.get('harmony_values')
  PreferencesPanel.toggle() ; await T.wait(100)
  try {
    choose('classic')
    T.eq(Preferences.get('harmony_values'), HARMONY_VALUES.classic, 'habituelle : capitales')
    choose('minor')
    T.eq(Preferences.get('harmony_values'), HARMONY_VALUES.minor, 'minuscules : ii iii vi vii°')
    T.eq(harmonyField().value, HARMONY_VALUES.minor, 'champ actualisé')
    T.includes(HARMONY_VALUES.minor.split(' '), 'ii', 'ii') ; T.includes(HARMONY_VALUES.minor.split(' '), 'iii', 'iii')
    T.includes(HARMONY_VALUES.minor.split(' '), 'vi', 'vi') ; T.includes(HARMONY_VALUES.minor.split(' '), 'vii°', 'vii°')
    const sug = AMark_Editor.suggestionsFor('har')
    T.ok(!sug || sug.values.includes('ii'), 'suggestions : valeurs de la convention')
    choose('classic')
    T.eq(Preferences.get('harmony_values'), HARMONY_VALUES.classic, 'retour : capitales')
    // Valeurs redéfinies par l'utilisateur : jamais remplacées
    Preferences.set('harmony_values', 'i iv V7 i') ; Preferences.saveData('harmony_values', 'i iv V7 i')
    choose('minor')
    T.eq(Preferences.get('harmony_values'), 'i iv V7 i', 'valeurs redéfinies gardées')
    choose('classic')
    T.eq(Preferences.get('harmony_values'), 'i iv V7 i', 'valeurs redéfinies gardées (retour)')
  } finally {
    Preferences.set('harmony_values', vals0) ; Preferences.saveData('harmony_values', vals0)
    choose(conv0)
    PreferencesPanel.toggle()
  }
})

T.test('texte saisi jamais transformé, dans les deux conventions (table, fichier)', async () => {
  const conv0 = Preferences.get('chord_convention')
  PreferencesPanel.toggle() ; await T.wait(100)
  const made = []
  try {
    for ( const conv of ['classic', 'minor'] ) {
      choose(conv)
      for ( const typed of ['ii', 'II', 'iv7', 'vii°', 'V/v', 'vi*'] ) {
        const m = createHar(typed)
        made.push(m)
        T.eq(m.content, typed, `${conv} : « ${typed} » enregistré tel quel`)
        T.eq(m.obj.querySelector('span.content').textContent, typed, `${conv} : « ${typed} » affiché tel quel`)
      }
    }
    await AnalyseSaver.save()
    const tags = await T.readFile('analyse_tags.yaml')
    for ( const typed of ['ii', 'iv7', 'vii°', 'V/v', 'vi*'] ) T.ok(tags.includes(`content: ${typed}\n`) || tags.includes(`content: '${typed}'\n`) || tags.includes(`content: "${typed}"\n`), `fichier : « ${typed} »`)
  } finally {
    made.forEach(m => AObjet.remove(m))
    choose(conv0)
    PreferencesPanel.toggle()
  }
})

// Encre d'un texte dessiné avec la police +family+ (pixels non vides)
const ink = (family, weight, text) => {
  const c = document.createElement('canvas') ; c.width = 200 ; c.height = 100
  const ctx = c.getContext('2d')
  ctx.font = `${weight} 60px "${family}"` ; ctx.fillText(text, 10, 80)
  return ctx.getImageData(0, 0, 200, 100).data.filter((v, k) => k % 4 == 3 && v > 0).length
}

T.test('glyphes « i » et « v » visibles dans chaque police PhilNote (table et exports)', async () => {
  for ( const [file, weight] of [['PhilNote7-Regular', 'normal'], ['PhilNote2-Bold', 'bold'], ['PhilNote7-it', 'normal'], ['PhilNote7-us', 'normal']] ) {
    const buf = await (await fetch(new URL(`../assets/fonts/${file}.otf`, document.baseURI))).arrayBuffer()
    const family = `Test504-${file}`
    const ff = new FontFace(family, buf, {weight}) ; await ff.load() ; document.fonts.add(ff)
    try {
      for ( const ch of ['i', 'v'] ) T.ok(ink(family, weight, ch) > 50, `${file} : « ${ch} » dessiné`)
      // « v » à la hauteur des minuscules (plus bas que « V »), « i » avec son point
      T.ok(ink(family, weight, 'v') < ink(family, weight, 'V'), `${file} : « v » plus petit que « V »`)
    } finally { document.fonts.delete(ff) }
  }
  // Sur la table : « vi » de la police de l'application
  await document.fonts.load('60px PhilNote')
  T.ok(ink('PhilNote', 'normal', 'vii') > 100, 'table : « vii » dessiné')
})
