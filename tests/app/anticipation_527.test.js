// Type de note « Anticipation » (#527) : raccourci « c », contenu « ANT »,
// commande vocale
const C = await T.imp('Constants')
const { AObjet } = await T.imp('AObjet')

T.test('type « Anticipation » : nom, raccourci « c », contenu', async () => {
  const at = C.TYPES_NOTES.at
  T.ok(at, 'type présent')
  T.eq(at.name, 'Anticipation', 'nom')
  T.eq(at.shortcut, 'c', 'raccourci « c » (minuscule)')
  T.eq(Object.values(C.TYPES_NOTES).filter(d => d.shortcut == 'c').length, 1, 'raccourci unique parmi les notes')
  T.no(Object.values(C.TYPES_NOTES).some(d => /anticipation chromatique/i.test(d.name)), 'aucune anticipation chromatique')
  T.eq(at.autocontent, 'ANT', 'contenu automatique')
  const m = await T.mark({type: 'not', subtype: 'at', content: at.autocontent, top: 600, left: 300})
  try { T.eq(m.contentSpan.textContent, 'ANT', 'marque posée') } finally { AObjet.remove(m) }
})

T.test('commande vocale : « anticipation »', async () => {
  const { parseCommand } = await T.imp('lib/voiceCommands')
  const cmd = parseCommand('note anticipation')
  T.eq(cmd && cmd.subtype, 'at', `sous-type (${JSON.stringify(cmd)})`)
})
