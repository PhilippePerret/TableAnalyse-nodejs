// Liste des marques ouverte (#538) : tout reste possible sur la table
// (création par clic ou double-clic, modification, suppression) ; la
// liste suit chaque changement
const { AMark_Editor } = await T.imp('AMark_Editor')
const { AObjet } = await T.imp('AObjet')
const { Preferences } = await T.imp('Preferences')
const { MarksListPanel } = await T.imp('MarksListPanel')
const { AmarkMenu } = await T.imp('MenuAMark')
const { UI } = await T.imp('UI')
const { setModified } = await T.imp('Current')

const P = () => document.querySelector('#marks_list_panel')
const rowOf = m => [...P().querySelectorAll('tr.ml-row')].find(r => r.mark === m)
let step = null
const proto = AMark_Editor.prototype
const orig = proto.getAMarkType
const fire = (kind) => {
  step = null
  const o = {clientX: 300, clientY: 500, detail: kind == 'click' ? 1 : 2}
  for ( const type of ['mousedown', 'mouseup', kind] ) T.mouse(document.body, type, o)
  return step
}

T.test('liste ouverte : création par clic et double-clic, modification, suppression, liste à jour (#538)', async () => {
  AmarkMenu.onActivate_marksList()
  await MarksListPanel.built
  T.ok(P() && P().checkVisibility(), 'liste ouverte')
  T.no(UI.hasOpenPanel, 'la liste ne compte pas comme panneau qui bloque la table')
  const mode = Preferences.get('mark_creation_click')
  proto.getAMarkType = function(){ step = 'type' }
  try {
    Preferences.saveData('mark_creation_click', 'simple')
    T.eq(fire('click'), 'type', 'clic : création')
    Preferences.saveData('mark_creation_click', 'double')
    T.eq(fire('dblclick'), 'type', 'double-clic : création')
  } finally {
    proto.getAMarkType = orig
    Preferences.saveData('mark_creation_click', mode)
    document.querySelectorAll('.container_getter_in_list').forEach(g => g.classList.add('hidden'))
  }
  // Marque ajoutée : listée
  const m = await T.mark({type: 'acc', content: 'Zq7', top: 700, left: 400})
  await T.until(() => rowOf(m), 'marque ajoutée listée', 3000)
  // Modifiée : ligne à jour
  m.content = 'Zq9' ; m.update && m.update() ; setModified()
  await T.until(() => rowOf(m) && rowOf(m).querySelector('td.ml-mark').textContent.includes('Zq9'), 'ligne à jour', 3000)
  // Supprimée : retirée
  AObjet.remove(m) ; setModified()
  await T.until(() => !rowOf(m), 'marque supprimée retirée', 3000)
  T.ok(P().checkVisibility(), 'liste toujours ouverte')
})
