// Partition rapide : options du menu « Ajouter… » sans valeur par défaut,
// curseur après l'espace (#517) ; menu et raccourci : code toujours vide
// (#518)
const { QuickScore } = await T.imp('QuickScore')
const panel = () => document.querySelector('#panneau_partition_rapide')
const isOpen = () => !panel().classList.contains('hidden')
const close = () => { isOpen() && QuickScore.toggle() }
const field = () => document.querySelector('textarea#music_score_code')
const sel = () => document.querySelector('select#assistant_muscode')

T.test('options sans valeur par défaut, curseur après l’espace (#517)', async () => {
  close() ; QuickScore.toggle() ; await T.wait(150)
  try {
    const values = [...sel().options].map(o => o.value)
    for ( const v of ['-> ', '--tune ', '--time ', '--proximity '] ) T.ok(values.includes(v), `« ${v} »`)
    T.no(values.some(v => /3\/4|NOM_IMAGE|UT3|moyenne/.test(v)), 'aucune valeur par défaut')
    field().value = 'c d e'
    sel().value = '--time ' ; sel().dispatchEvent(new Event('change'))
    T.eq(field().value, '--time \nc d e', 'option seule, suivie d’une espace')
    T.eq(field().selectionStart, '--time '.length, 'curseur après l’espace')
  } finally { field().value = '' ; close() }
})

T.test('menu « Outils > Partition rapide… » : code toujours vide (#518)', async () => {
  close() ; QuickScore.toggle() ; await T.wait(100)
  field().value = '--time 3/4\nc d e'
  close()
  await T.invoke('test:appMenu', {path: ['Outils', 'Partition rapide…'], click: true})
  await T.until(() => isOpen(), 'panneau ouvert')
  try { T.eq(field().value, '', 'code vidé') } finally { close() }
  // (raccourci : même action)
  QuickScore.toggle() ; await T.wait(100) ; field().value = 'c d e' ; close()
  QuickScore.toggleFresh()
  try { T.eq(field().value, '', 'raccourci : code vidé') } finally { close() }
})
