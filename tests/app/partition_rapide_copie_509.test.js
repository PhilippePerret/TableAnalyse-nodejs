// Copie (Alt + glisser) d'une partition rapide (#509) : nouvelle
// instance, son propre fichier image ; la modifier laisse l'original
const { QuickScore } = await T.imp('QuickScore')
const { AObjet } = await T.imp('AObjet')

const panel = () => document.querySelector('#panneau_partition_rapide')
const isOpen = () => !panel().classList.contains('hidden')
const field = () => document.querySelector('textarea#music_score_code')
const build = async (code) => {
  field().value = code
  document.querySelector('#btn_build_score').click()
  await T.until(() => !isOpen(), 'construction terminée', 60000)
}
const imgMarks = () => AObjet.items.filter(m => m.type == 'img' && m.obj && /^copie509/.test(m.content))

T.test('Alt + glisser : copie avec son propre fichier ; modifier la copie laisse l’original', async () => {
  isOpen() || QuickScore.toggle()
  await T.wait(150)
  await build('-> copie509\nc d e f')
  const orig = imgMarks()[0]
  T.ok(orig, 'image posée')
  T.eq(orig.content, 'copie509.svg', 'nom de l’original')
  const svg0 = await T.readFile('images/copie509.svg')
  orig.obj.scrollIntoView({block: 'center'})
  await T.wait(100)
  const r = orig.obj.getBoundingClientRect()
  await T.invoke('test:realDrag', {x: Math.round(r.left + 10), y: Math.round(r.top + 10), dx: 0, dy: Math.round(r.height + 60), modifiers: ['alt']})
  await T.until(() => imgMarks().length == 2 && imgMarks().every(m => m.content), 'copie créée')
  const copy = imgMarks().find(m => m !== orig)
  await T.until(() => copy.content != orig.content, 'copie : autre fichier')
  T.eq(copy.content, 'copie509-2.svg', 'nom de la copie')
  T.eq(copy.data.mus, orig.data.mus, 'même code Mus')
  T.eq(await T.readFile(`images/${copy.content}`), svg0, 'fichier de la copie identique')
  // Modification de la copie seule
  QuickScore.editMus(copy)
  await T.wait(150)
  await build('-> copie509\ng a b c')
  T.eq(copy.data.mus, '-> copie509\ng a b c', 'copie : nouveau code')
  T.eq(orig.data.mus, '-> copie509\nc d e f', 'original : code inchangé')
  T.eq(await T.readFile('images/copie509.svg'), svg0, 'original : image inchangée')
  T.ok(await T.readFile(`images/${copy.content}`) != svg0, 'copie : image reconstruite')
  T.eq(imgMarks().length, 2, 'aucune nouvelle marque')
  imgMarks().forEach(m => m.remove ? m.remove() : m.obj.remove())
})
