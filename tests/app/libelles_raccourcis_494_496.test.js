// Ordre et libellés des types de note (#494), raccourcis des types de
// forme (#495), libellés des tailles de texte dans les préférences (#496)
const C = await T.imp('Constants')
const { t } = await T.imp('i18n')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const fr = t('ui.marks.notes.np') == 'Note de passage'

T.test('types de note : broderies chromatiques après leur broderie (#494)', async () => {
  const keys = Object.keys(C.TYPES_NOTES)
  T.eq(keys.slice(keys.indexOf('br'), keys.indexOf('br') + 4), ['br', 'bc', 'db', 'dc'], 'ordre')
  if ( fr ) T.eq(C.TYPES_NOTES.dac.name, 'Dbl. appog. chromatique', 'libellé double appoggiature chromatique')
})

T.test('raccourcis des types de forme (#495)', async () => {
  const sc = Object.fromEntries(Object.entries(C.TYPES_FORME).map(([k, d]) => [k, d.shortcut]))
  T.eq([sc.prt, sc.prtz, sc.fpar, sc.fparz], ['p', 'P', 'b', 'B'], 'parties')
  T.eq([sc.sec, sc.fsec, sc.secz, sc.fsecz], ['s', 'c', 'S', 'C'], 'sections')
  const all = Object.values(sc)
  T.eq(new Set(all).size, all.length, 'raccourcis uniques')
})

T.test('libellés des tailles de texte dans les préférences (#496)', async () => {
  if ( !fr ) return
  // (section « Textes », #547 : nom de la taille en libellé)
  const block = document.querySelector('#preferences-panel div.texts-block')
  T.ok([1, 2, 3, 4].every(n => block && block.contains(document.querySelector(`#pref-marque_texte_size_${n}`))), 'tailles dans la section « Textes »')
  T.eq([...block.querySelectorAll('label.lt-lab')].map(l => l.textContent).filter(Boolean), ['Gros', 'Moyen', 'Petit', 'Mini'], 'libellés')
})
