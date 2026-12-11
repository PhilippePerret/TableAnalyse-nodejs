// Variables personnalisées de l'analyse (#399) : panneau « Variables »
// (table, picto « copier », « × », « + »), enregistrement, remplacement
// dans les textes, raccourci ⌘ + Alt + v (#429)
const { AObjet } = await T.imp('AObjet')
const { Variables } = await T.imp('Variables')
const { VariablesPanel } = await T.imp('VariablesPanel')

const P = () => document.querySelector('#variables_panel')
const rows = () => [...P().querySelectorAll('table.vars-table tbody tr')]
const setRow = (tr, name, value) => {
  const n = tr.querySelector('input.vname'), v = tr.querySelector('input.vvalue')
  n.value = name ; v.value = value
}
const save = async () => { P().querySelector('.btn-default').click() ; await T.wait(150) }
const msg = () => P().querySelector('div.panneau-msg').textContent

T.test('panneau : table, ajout, enregistrement, textes, presse-papier', async () => {
  const txt = await T.mark({type: 'txt', subtype: 'size2', content: 'Sonate en {tonalite}', top: 500, left: 300})
  try {
    VariablesPanel.open()
    T.ok(P(), 'panneau ouvert')
    T.eq([...P().querySelectorAll('th')].map(th => th.textContent), ['Variable', 'Valeur', ''], 'titres')
    const plus = P().querySelector('button.vars-add')
    T.eq(plus.textContent, '+', 'bouton « + »')
    const tb = P().querySelector('table.vars-table').getBoundingClientRect()
    T.ok(Math.abs(plus.getBoundingClientRect().top - tb.bottom) <= 1, '« + » collé sous la table')
    T.eq(getComputedStyle(plus).borderTopLeftRadius, '0px', 'coins carrés')
    plus.click()
    setRow(rows().pop(), 'tonalite', 'do mineur')
    plus.click()
    setRow(rows().pop(), 'opus', 'op. 2')
    await save()
    T.eq(msg(), 'Variables enregistrées.', 'message')
    T.eq(Variables.custom, [{name: 'tonalite', value: 'do mineur'}, {name: 'opus', value: 'op. 2'}], 'variables')
    T.includes(txt.contentSpan.textContent, 'Sonate en do mineur', 'texte : variable remplacée')
    const yaml = await T.readFile('variables.yaml')
    T.includes(yaml, 'tonalite', 'fichier variables.yaml')
    T.includes(Variables.names.custom, 'opus', 'menu des variables')
    // Picto « copier » devant le nom
    const first = rows()[0]
    const copy = first.querySelector('td.name span.vars-copy')
    T.ok(copy && copy.nextElementSibling === first.querySelector('input.vname'), 'picto devant le nom')
    copy.click() ; await T.wait(100)
    T.eq(msg(), '{tonalite} dans le presse-papier.', 'message du presse-papier')
    T.eq(await T.invoke('test:clipboard'), '{tonalite}', 'presse-papier')
    // Suppression
    rows()[1].querySelector('span.vars-del').click()
    await save()
    T.eq(Variables.custom.map(v => v.name), ['tonalite'], '« × » : supprimée')
    // Contrôles
    plus.click() ; setRow(rows().pop(), 'mauvais nom', 'x') ; await save()
    T.includes(msg(), 'invalide', 'nom invalide refusé')
    setRow(rows().pop(), 'tonalite', 'y') ; await save()
    T.includes(msg(), 'déjà utilisée', 'doublon refusé')
    setRow(rows().pop(), 'title', 'y') ; await save()
    T.includes(msg(), 'déjà utilisée', 'variable réservée refusée')
    VariablesPanel.close()
    // Réouverture : valeurs enregistrées
    VariablesPanel.open()
    T.eq(rows().map(r => r.querySelector('input.vname').value), ['tonalite'], 'réouverture')
    VariablesPanel.close()
  } finally {
    VariablesPanel.close()
    await Variables.saveCustom([])
    AObjet.remove(txt)
  }
})

T.test('⌘ + Alt + v : ouvre et ferme le panneau (#429)', async () => {
  await T.invoke('test:realKey', {key: 'v', cmd: true, modifiers: ['alt']})
  await T.until(() => P(), 'ouvert')
  await T.invoke('test:realKey', {key: 'v', cmd: true, modifiers: ['alt']})
  await T.until(() => !P(), 'fermé')
  const { t } = await T.imp('i18n')
  const found = []
  const walk = items => items.forEach(i => { i.label == t('ui.menu.variables') && found.push(i.accelerator) ; i.submenu && walk(i.submenu) })
  walk(await T.invoke('test:appMenuTree'))
  T.ok(found.length >= 2 && found.every(a => a == 'CmdOrCtrl+Alt+V'), `raccourci affiché dans les menus (${found.join(', ')})`)
})

T.test('motif : variable déjà prise par une variable personnalisée refusée', async () => {
  await Variables.saveCustom([{name: 'perso', value: 'v'}])
  const mot = await T.mark({type: 'mot', content: 'M', top: 700, left: 300})
  try {
    T.no(mot.setVariable('perso'), 'refusée')
  } finally { AObjet.remove(mot) ; await Variables.saveCustom([]) }
})
