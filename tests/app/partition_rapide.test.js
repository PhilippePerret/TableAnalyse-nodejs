// Partition rapide de la boite à outils (#328) : code Mus traduit en
// LilyPond dans l'application (sans ScoreImage ni Ruby), image produite
// par LilyPond (rognée par lui-même) dans le dossier images de l'analyse
const { Tools } = await T.imp('Tools')

const msg = () => document.querySelector('#message')
const msgText = () => msg() ? msg().textContent : ''
const build = async (code) => {
  document.querySelector('textarea#music_score_code').value = code
  const before = msgText()
  document.querySelector('#btn_build_score').click()
  await T.until(() => msgText() && msgText() != before, 'message affiché', 60000)
  return msgText()
}
const svgOf = name => T.readFile(`images/${name}`)

T.test('image construite à partir du code Mus, rognée, dans le dossier images', async () => {
  Tools.toggle() ; await T.wait(150)
  try {
    const txt = await build('--time 3/4\n-> pr-essai\nc4 d e f g a')
    T.includes(txt, 'pr-essai.svg', 'message de réussite')
    T.ok((await T.listFiles('images')).includes('pr-essai.svg'), 'image dans le dossier images')
    const svg = await svgOf('pr-essai.svg')
    T.ok(svg && svg.startsWith('<svg'), 'SVG')
    const w = parseFloat((svg.match(/width="([0-9.]+)mm"/) || [])[1])
    T.ok(w > 5 && w < 150, `rognée (largeur ${w} mm, page A0 sinon)`)
    T.no((await T.listFiles('images')).some(f => /\.ly$/.test(f)), 'pas de fichier .ly sans --keep')
  } finally { Tools.toggle() }
})

T.test('plusieurs images, piano, --keep', async () => {
  Tools.toggle() ; await T.wait(150)
  try {
    const txt = await build('--piano\n--keep\n-> pr-un\nc d e f\nc,1\n\n-> pr-deux\ng a b c\ng,1')
    T.includes(txt, 'pr-un.svg', 'première')
    T.includes(txt, 'pr-deux.svg', 'seconde')
    const files = await T.listFiles('images')
    T.ok(['pr-un.svg', 'pr-deux.svg', 'pr-un.ly', 'pr-deux.ly'].every(f => files.includes(f)), 'images et code LilyPond (--keep)')
    T.includes(await T.readFile('images/pr-un.ly'), '\\new PianoStaff', 'système de piano')
  } finally { Tools.toggle() }
})

T.test('erreur du code Mus : message clair', async () => {
  Tools.toggle() ; await T.wait(150)
  try {
    const txt = await build('--staves_names {Piano,Piano\n--staves_keys G,F\n-> pr-err\nc d e\nc d e')
    T.includes(txt, 'ERREUR [501]', 'groupe non fermé')
  } finally { Tools.toggle() }
})

T.test('LilyPond introuvable : message', async () => {
  await T.invoke('test:noLilypond', {on: true})
  Tools.toggle() ; await T.wait(150)
  try {
    const txt = await build('-> pr-sans\nc d e')
    T.includes(txt, 'LilyPond est introuvable', 'message')
    T.no((await T.listFiles('images')).includes('pr-sans.svg'), 'pas d’image')
  } finally {
    Tools.toggle()
    await T.invoke('test:noLilypond', {on: false})
  }
})
