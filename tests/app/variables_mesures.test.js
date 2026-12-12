// Variables de mesure (#401) : {<v>-start}, {<v>-end}, {mesure(<v>)},
// {mesures(<v>)}, {<v>-length} ; variables « multi-marques » ; toute
// marque peut définir sa variable
const { AObjet } = await T.imp('AObjet')
const { Variables } = await T.imp('Variables')
const { Forme } = await T.imp('Forme')
const { Systeme } = await T.imp('Systeme')

const sys = () => Systeme.all[1]
const V = n => Variables.valueOf(n)
const M = r => Variables.measureRef(r)

T.test('portion de forme : début, fin, « mes. a-b », nombre de mesures', async () => {
  const s = sys()
  const frm = await T.mark({type: 'frm', subtype: 'prt', content: 'Exposition', top: s.top - 40, left: 400})
  try {
    frm.setVariable('expo')
    const start = Forme.portionStartOf(frm)
    const r = Forme.rangeOf(start)
    T.ok(r && r.first > 0, `portion mesurée (${r && r.first}-${r && r.last})`)
    T.eq(V('expo-start'), String(r.first), 'début')
    T.eq(V('expo-end'), String(r.last), 'fin')
    T.eq(M('expo'), `mes. ${r.first}-${r.last}`, 'mesures')
    T.eq(V('expo-mesures'), undefined, 'ancien code {expo-mesures} : plus remplacé')
    T.eq(V('expo-length'), String(r.last - r.first + 1), 'nombre de mesures')
    T.eq(V('expo'), 'Exposition', 'variable elle-même : nom de la portion')
    const txt = await T.mark({type: 'txt', subtype: 'size2', content: 'Exposition {mesures(expo)} ({expo-length}) {mesure(expo)}', top: 300, left: 300})
    T.includes(txt.contentSpan.textContent, `mes. ${r.first}-${r.last} (${r.last - r.first + 1})`, 'dans un texte')
    AObjet.remove(txt)
  } finally { AObjet.remove(frm) }
})

T.test('variable multi-marques : première, dernière, liste avec « et », longueur vide', async () => {
  const s = sys()
  const xs = [300, 900, 1500]
  const mots = []
  for ( const x of xs ) mots.push(await T.mark({type: 'mot', content: 'Thème', top: s.top + 20, left: x}))
  try {
    mots.forEach(m => T.ok(m.setVariable('theme'), 'même variable sur plusieurs marques'))
    const nums = mots.map(m => Forme.measureOf(m))
    T.ok(nums.every(n => n > 0), `mesures des marques (${nums})`)
    const list = [...new Set(nums)]
    T.eq(V('theme-start'), String(nums[0]), 'première marque')
    T.eq(V('theme-end'), String(nums[nums.length - 1]), 'dernière marque')
    T.eq(V('theme-length'), '', 'longueur : rien')
    const expected = list.length == 1 ? `mes. ${list[0]}` : `mes. ${list.slice(0, -1).join(', ')} et ${list[list.length - 1]}`
    T.eq(M('theme'), expected, 'liste « et » à la fin, sans virgule avant')
    T.no(/, et /.test(M('theme')), 'pas de virgule avant « et »')
    T.eq(V('theme'), 'Thème', 'variable elle-même : texte de la première')
  } finally { mots.forEach(m => AObjet.remove(m)) }
})

T.test('toute marque : champ « Variable » ; une seule marque : sa mesure', async () => {
  const s = sys()
  const acc = await T.mark({type: 'acc', content: 'C', top: s.top - 30, left: 700})
  try {
    acc.edit() ; await T.wait(150)
    T.ok(acc.editor && !acc.editor.variableRow.classList.contains('hidden'), 'accord : champ « Variable »')
    acc.editor.onClickCancel()
    acc.setVariable('cadence')
    const n = Forme.measureOf(acc)
    T.eq([V('cadence-start'), V('cadence-end'), M('cadence'), V('cadence-length')], [String(n), String(n), `mes. ${n}`, '1'], 'mesure de la marque')
  } finally { AObjet.remove(acc) }
})

T.test('marque déplacée : textes actualisés', async () => {
  const s = sys()
  const mot = await T.mark({type: 'mot', content: 'M', top: s.top + 20, left: 300})
  const txt = await T.mark({type: 'txt', subtype: 'size2', content: 'À {m-start}', top: 300, left: 300})
  try {
    mot.setVariable('m')
    const n0 = Forme.measureOf(mot)
    T.includes(txt.contentSpan.textContent, `À ${n0}`, 'avant')
    mot.left = 1500 ; mot.setLeft(1500)
    const n1 = Forme.measureOf(mot)
    T.ok(n1 != n0, `autre mesure (${n0} → ${n1})`)
    const { setModified } = await T.imp('Current')
    setModified()
    await T.until(() => txt.contentSpan.textContent.includes(`À ${n1}`), 'texte actualisé')
  } finally { [mot, txt].forEach(m => AObjet.remove(m)) }
})

T.test('{mesure(<v>)}, {mesures(<v>)} : toute marque à variable ; « mesure(s) » en toutes lettres suivant la préférence ; note de texte ; erreur sinon', async () => {
  const { Preferences } = await T.imp('Preferences')
  const s = sys()
  const xs = [300, 1500]
  const mots = []
  const v0 = Preferences.get('measure_in_texts')
  for ( const x of xs ) mots.push(await T.mark({type: 'mot', content: 'Sensible', top: s.top + 20, left: x}))
  const one = await T.mark({type: 'cir', content: '', top: s.top + 20, left: 900})
  try {
    mots.forEach(m => m.setVariable('sensible'))
    one.setVariable('fond')
    const nums = mots.map(m => Forme.measureOf(m)), n1 = Forme.measureOf(one)
    const txt = await T.mark({type: 'txt', subtype: 'size2', content: '{mesures(sensible)} / {mesure(fond)}', top: 300, left: 300})
    T.eq(txt.contentSpan.textContent, `mes. ${nums[0]} et ${nums[1]} / mes. ${n1}`, 'abrégé : mes.')
    Preferences.set('measure_in_texts', 'full')
    txt.setValue('{mesures(sensible)} / {mesure(fond)}')
    T.eq(txt.contentSpan.textContent, `mesures ${nums[0]} et ${nums[1]} / mesure ${n1}`, 'en toutes lettres : mesures (plusieurs), mesure (une)')
    T.eq(M('sensible'), M('sensible'), 'mesure() et mesures() : même valeur')
    txt.setValue('{sensible-mesures}')
    T.eq(txt.contentSpan.textContent, '{sensible-mesures}', 'ancien code : plus remplacé')
    T.eq(M('inconnue'), null, 'variable inconnue : introuvable (erreur signalée)')
    AObjet.remove(txt)
  } finally { Preferences.set('measure_in_texts', v0) ; mots.forEach(m => AObjet.remove(m)) ; AObjet.remove(one) }
})
