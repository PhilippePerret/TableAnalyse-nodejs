// Texte long (#531) : une colonne réglée dans « Aspect… » prioritaire sur
// les colonnes des préférences (table et export) ; « Aspect… » montre
// les colonnes et la gouttière des préférences sans réglage propre
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { Preferences } = await T.imp('Preferences')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { Stage } = await T.imp('Exporter')
const KEYS = ['long_text_columns', 'long_text_gutter']
const saved = Object.fromEntries(KEYS.map(k => [k, Preferences.get(k)]))
const restore = () => { Object.entries(saved).forEach(([k, v]) => Preferences.set(k, v)) ; PreferencesPanel.updateStylesInHead() }
const cs = m => getComputedStyle(m.contentSpan)

T.test('préférences à 3 colonnes, texte long réglé sur 1 : une seule colonne, table et export (#531)', async () => {
  Preferences.set('long_text_columns', 3) ; Preferences.set('long_text_gutter', 26) ; PreferencesPanel.updateStylesInHead()
  const long = await T.mark({type: 'txt', subtype: 'long', content: 'Un texte long assez long pour remplir plusieurs colonnes de texte sur la table.', top: 900, left: 300})
  try {
    T.eq(cs(long).columnCount, '3', 'sans réglage propre : colonnes des préférences')
    T.ok(long.obj.classList.contains('txt-cols'), 'classe des colonnes')
    // « Aspect… » : valeurs des préférences affichées
    BorderEditor.open([long])
    await T.until(() => BorderEditor.panel, 'panneau Aspect')
    const fields = [...BorderEditor.panel.querySelectorAll('div.names-row input')]
    T.eq(fields.slice(0, 2).map(i => i.value), ['3', '26'], 'Aspect : colonnes et gouttière des préférences')
    BorderEditor.close()
    long.data.columns = 1 ; long.applyTextLayout()
    T.eq(cs(long).columnCount, '1', 'réglage propre : une colonne')
    T.no(long.obj.classList.contains('txt-cols'), 'plus de classe des colonnes')
    T.no(long.obj.querySelector('div.col-guides'), 'aucun repère de colonnes')
    const stage = new Stage() ; await stage.build()
    const clone = [...stage.content.querySelectorAll('div.amark.txt.long span.content')].find(s => s.textContent.startsWith('Un texte long assez long'))
    T.ok(clone, 'texte dans l’export')
    T.eq(getComputedStyle(clone).columnCount, '1', 'export : une colonne')
    stage.remove()
    delete long.data.columns ; long.applyTextLayout()
    T.eq(cs(long).columnCount, '3', 'réglage propre retiré : préférences de nouveau')
  } finally { BorderEditor.panel && BorderEditor.close() ; restore() ; AObjet.remove(long) }
})
