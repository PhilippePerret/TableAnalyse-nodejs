// « Définir comme préférences » du panneau « Aspect » des textes (#516) :
// message conforme à ce qui est défini (texte long : tout l'aspect ;
// autres textes : la taille)
const { BorderEditor } = await T.imp('BorderEditor')
const { AObjet } = await T.imp('AObjet')
const { Preferences } = await T.imp('Preferences')

const msg = () => document.querySelector('#border_editor > div.panneau-msg').textContent
const KEYS = ['font', 'size', 'align', 'padding', 'columns', 'gutter', 'line', 'border', 'color'].map(k => `long_text_${k}`)

T.test('texte long : message « Aspect défini comme préférences des textes longs. »', async () => {
  const m = await T.mark({type: 'txt', subtype: 'long', content: 'Texte long.', top: 600, left: 300, width: 400})
  const old = Object.fromEntries(KEYS.map(k => [k, Preferences.get(k)]))
  try {
    BorderEditor.openText([m])
    await BorderEditor.textToPrefs(16, {font: 'Times', align: 'left', padding: [10, 10, 10, 10], columns: 2, gutter: 30, line: 'solid', border: 1, color: '#112233'})
    T.eq(msg(), 'Aspect défini comme préférences des textes longs.', 'message')
    T.no(msg().includes('Épaisseur'), 'sans « Épaisseur et intensité »')
    T.eq([Preferences.get('long_text_columns'), Preferences.get('long_text_gutter'), Preferences.get('long_text_color')], [2, 30, '112233'], 'tout l’aspect en préférences')
  } finally {
    BorderEditor.close()
    Object.entries(old).forEach(([k, v]) => { Preferences.set(k, v) ; Preferences.saveData(k, v) })
    AObjet.remove(m)
  }
})

T.test('autre texte : message « Taille définie comme préférence. »', async () => {
  const m = await T.mark({type: 'txt', subtype: 'size2', content: 'Moyen', top: 900, left: 300})
  const key = 'marque_texte_size_2', old = Preferences.get(key)
  try {
    BorderEditor.openText([m])
    await BorderEditor.textToPrefs(old || 20, {})
    T.eq(msg(), 'Taille définie comme préférence.', 'message')
  } finally {
    BorderEditor.close()
    Preferences.set(key, old) ; Preferences.saveData(key, old)
    AObjet.remove(m)
  }
})
