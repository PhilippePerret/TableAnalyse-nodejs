// Marque de forme (#400) : champ « Variable » comme pour un motif ; titre
// du panneau de valeur « Portion »
const { AObjet } = await T.imp('AObjet')
const { Variables } = await T.imp('Variables')

T.test('forme : champ « Variable », variable utilisée dans les textes ; titre « Portion »', async () => {
  const frm = await T.mark({type: 'frm', subtype: 'prt', content: 'Exposition', top: 800, left: 300})
  const txt = await T.mark({type: 'txt', subtype: 'size2', content: 'Début de {expo}', top: 900, left: 300})
  try {
    frm.edit() ; await T.wait(150)
    const ed = frm.editor
    T.ok(ed && !ed.variableRow.classList.contains('hidden'), 'champ « Variable » visible')
    T.eq(ed.obj.querySelector('.panneau-title').textContent, 'Portion', 'titre « Portion »')
    ed.variableField.value = 'expo'
    ed.onClickOK()
    await T.wait(100)
    T.eq(frm.data.variable, 'expo', 'variable enregistrée')
    T.eq(Variables.valueOf('expo'), 'Exposition', 'valeur : nom de la portion')
    T.includes(txt.contentSpan.textContent, 'Début de Exposition', 'texte : variable remplacée')
    T.includes(Variables.names.motifs, 'expo', 'menu des variables')
    const mot = await T.mark({type: 'mot', content: 'M', top: 1000, left: 300})
    T.ok(mot.setVariable('expo'), 'même variable sur une autre marque : permise (multi-marques, #401)')
    AObjet.remove(mot)
  } finally { frm.editor && frm.editor.onClickCancel && !frm.editor.obj.classList.contains('hidden') && frm.editor.onClickCancel() ; [frm, txt].forEach(m => AObjet.get(m.id) && AObjet.remove(m)) }
})
