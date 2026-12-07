// « Options > Masquer numéros de mesures » (#411) : numéros gardés (mesures
// des marques, variables), invisibles sur la table et à l'export
const { AObjet } = await T.imp('AObjet')
const { OptionsTool } = await T.imp('MenuOptions')
const { Forme } = await T.imp('Forme')
const { Systeme } = await T.imp('Systeme')
const { Variables } = await T.imp('Variables')
const { Preferences } = await T.imp('Preferences')
const { Stage } = await T.imp('Exporter')
const { t } = await T.imp('i18n')

const option = () => OptionsTool.menu.querySelector('option[value="toggleHideMeasures"]')
const toggle = () => OptionsTool.onActivate_toggleHideMeasures(null, option())

T.test('menu natif « Options › Masquer numéros de mesures »', async () => {
  T.eq(t('ui.options_menu.hide_measures'), 'Masquer numéros de mesures', 'libellé')
  const r = await T.invoke('test:appMenu', {path: [t('ui.menu.options'), 'Masquer numéros de mesures']})
  T.eq([r.label, r.checked], ['Masquer numéros de mesures', false], 'élément du menu, décoché')
})

T.test('masqués : invisibles (table, export), mesures des marques inchangées ; réaffichés', async () => {
  const s = Systeme.all[1]
  const mot = await T.mark({type: 'mot', content: 'M', top: s.top + 20, left: 900})
  mot.setVariable('mm')
  const mes = Forme.measureMarks[0].mark
  const n0 = Forme.measureOf(mot)
  const v0 = Variables.valueOf('mm-mesures')
  try {
    toggle()
    T.eq(option().dataset.checked, 'true', 'menu coché')
    T.eq(Preferences.get('hide_measures'), true, 'enregistré')
    T.eq(getComputedStyle(mes.obj).visibility, 'hidden', 'numéro invisible')
    const lines = Array.from(document.querySelectorAll('div.measure-line'))
    T.ok(lines.length > 0, 'lignes des numéros présentes')
    T.ok(lines.every(l => getComputedStyle(l).visibility == 'hidden'), 'lignes des numéros invisibles (#420)')
    T.eq(AObjet.items.filter(m => m.subtype == 'mes').length, Forme.measureMarks.length, 'numéros gardés')
    T.eq(Forme.measureOf(mot), n0, 'mesure de la marque inchangée')
    T.eq(Variables.valueOf('mm-mesures'), v0, 'variable inchangée')
    const st = new Stage() ; await st.build()
    T.eq(st.content.querySelectorAll('div.amark.mes').length, 0, 'export : aucun numéro')
    T.eq(st.content.querySelectorAll('div.measure-line').length, 0, 'export : aucune ligne des numéros (#420)')
    st.remove()
    toggle()
    T.eq(option().dataset.checked, 'false', 'menu décoché')
    T.eq(getComputedStyle(mes.obj).visibility, 'visible', 'réaffichés')
    T.ok(lines.every(l => getComputedStyle(l).visibility == 'visible'), 'lignes réaffichées')
    const st2 = new Stage() ; await st2.build()
    T.ok(st2.content.querySelectorAll('div.amark.mes').length > 0, 'export : numéros')
    T.ok(st2.content.querySelectorAll('div.measure-line').length > 0, 'export : lignes des numéros')
    st2.remove()
  } finally { Preferences.get('hide_measures') && toggle() ; AObjet.remove(mot) }
})
