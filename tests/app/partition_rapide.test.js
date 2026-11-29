// Partition rapide de la boite à outils (#328) : code Mus traduit en
// LilyPond dans l'application (sans ScoreImage ni Ruby), image produite
// par LilyPond (rognée par lui-même) dans le dossier images de l'analyse
const { Tools } = await T.imp('Tools')
const { AObjet } = await T.imp('AObjet')
const { mmPerTablePx } = await T.imp('Exporter')
const imgMark = name => AObjet.items.find(m => m.type == 'img' && m.content == name)

const msg = () => document.querySelector('#message')
const msgText = () => msg() ? msg().textContent : ''
const { Message } = await T.imp('lib/Message')
const build = async (code) => {
  document.querySelector('textarea#music_score_code').value = code
  Message.hideMessage() // (message précédent effacé)
  document.querySelector('#btn_build_score').click()
  await T.until(() => /\.svg|ERREUR|LilyPond|Problème/.test(msgText()), 'message affiché', 60000)
  return msgText()
}
const svgOf = name => T.readFile(`images/${name}`)

T.test('image construite à partir du code Mus, rognée, dans le dossier images', async () => {
  Tools.toggle() ; await T.wait(150)
  try {
    const txt = await build('--time 3/4\n-> pr-essai\nc4 d e f g a')
    T.includes(txt, 'pr-essai.svg', 'message de réussite')
    T.includes(txt, 'posée(s) sur la table', 'message : posée sur la table')
    T.ok((await T.listFiles('images')).includes('pr-essai.svg'), 'image dans le dossier images')
    const svg = await svgOf('pr-essai.svg')
    T.ok(svg && svg.startsWith('<svg'), 'SVG')
    const w = parseFloat((svg.match(/width="([0-9.]+)mm"/) || [])[1])
    T.ok(w > 5 && w < 150, `rognée (largeur ${w} mm, page A0 sinon)`)
    T.no((await T.listFiles('images')).some(f => /\.ly$/.test(f)), 'pas de fichier .ly sans --keep')
    // Posée tout de suite sur la table, à sa taille d'impression,
    // visible, sélectionnée, redimensionnable
    const m = imgMark('pr-essai.svg')
    T.ok(m && m.obj, 'marque image sur la table')
    T.ok(Math.abs(m.obj.querySelector('img.content').offsetWidth - w / mmPerTablePx()) <= 2, `image à sa largeur d’impression (${m.obj.querySelector('img.content').offsetWidth} px)`)
    const r = m.obj.getBoundingClientRect()
    T.ok(r.top >= 0 && r.top < window.innerHeight && r.left >= 0 && r.left < window.innerWidth, 'dans la partie visible')
    T.ok(m.isSelected, 'sélectionnée')
    T.ok(m.obj.querySelector('.ui-resizable-handle, .ui-resizable-se') || m.obj.classList.contains('ui-resizable'), 'redimensionnable')
    T.ok(m.obj.querySelector('img.content').complete, 'image chargée')
    AObjet.remove(m)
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
    const un = imgMark('pr-un.svg'), deux = imgMark('pr-deux.svg')
    T.ok(un && deux, 'les deux sur la table')
    T.ok(deux.top >= un.top + un.obj.offsetHeight, 'l’une sous l’autre')
    ;[un, deux].forEach(x => x && AObjet.remove(x))
  } finally { Tools.toggle() }
})

T.test('code Mus gardé par l’image ; « Éditer code Mus » ; reconstruite sous le même nom, actualisée (#330)', async () => {
  const { AnalyseSaver } = await T.imp('AnalyseSaver')
  Tools.toggle() ; await T.wait(150)
  const code1 = '-> pr-mus\nc4 d e f'
  await build(code1)
  Tools.toggle()
  const m = imgMark('pr-mus.svg')
  T.eq(m && m.data.mus, code1, 'code gardé par la marque')
  await AnalyseSaver.save()
  T.includes(await T.readFile('analyse_tags.yaml'), 'pr-mus', 'enregistré avec l’analyse')
  T.includes(await T.readFile('analyse_tags.yaml'), 'mus:', 'code enregistré')
  const svg1 = await T.readFile('images/pr-mus.svg')
  // Édition de la marque : bouton « Éditer code Mus »
  m.edit()
  await T.wait(100)
  const btn = m.editor.obj.querySelector('button.edit-mus')
  T.ok(btn && !btn.classList.contains('hidden'), 'bouton visible')
  T.eq(btn && btn.textContent, 'Éditer code Mus', 'libellé')
  btn.click()
  await T.wait(150)
  T.ok(m.editor.obj.classList.contains('hidden'), 'éditeur fermé')
  T.no(document.querySelector('#panneau_outils').classList.contains('hidden'), 'boite à outils ouverte')
  T.eq(document.querySelector('textarea#music_score_code').value, code1, 'code dans le champ')
  // Reconstruction (autre nom dans le code : le nom de l'image est gardé)
  const count = AObjet.items.filter(x => x.type == 'img').length
  const code2 = '-> autre-nom\ng4 a b c d e f g'
  const txt = await build(code2)
  T.includes(txt, 'pr-mus.svg', 'même nom')
  T.eq(AObjet.items.filter(x => x.type == 'img').length, count, 'aucune nouvelle marque')
  T.no((await T.listFiles('images')).includes('autre-nom.svg'), 'pas d’autre image')
  T.eq(m.data.mus, code2, 'nouveau code gardé')
  T.ok(svg1 != await T.readFile('images/pr-mus.svg'), 'image reconstruite')
  T.ok(/\?v=\d+/.test(m.img.src), 'image actualisée sur la table')
  await T.until(() => m.img.complete && m.img.naturalWidth > 0, 'nouvelle image chargée')
  // Construction suivante : plus en édition
  T.no(Tools.editingMark, 'édition terminée')
  Tools.toggle()
  // Image sans code Mus : pas de bouton
  const autre = await T.mark({type: 'img', content: 'pr-mus.svg', top: 900, left: 300})
  delete autre.data.mus
  autre.edit() ; await T.wait(100)
  T.ok(autre.editor.obj.querySelector('button.edit-mus').classList.contains('hidden'), 'image sans code : bouton caché')
  autre.editor.onClickCancel()
  ;[m, autre].forEach(x => AObjet.remove(x))
})

T.test('champ du code Mus : taille des textes des panneaux', async () => {
  const ta = document.querySelector('textarea#music_score_code')
  T.eq(getComputedStyle(ta).fontSize, '18px', 'police')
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
