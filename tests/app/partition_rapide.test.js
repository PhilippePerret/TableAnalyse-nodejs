// Partition rapide (#328, outil autonome depuis #333) : code Mus traduit
// en LilyPond dans l'application (sans ScoreImage ni Ruby), image
// produite par LilyPond (rognée par lui-même) dans le dossier images de
// l'analyse
const { QuickScore } = await T.imp('QuickScore')
const { AObjet } = await T.imp('AObjet')
const { mmPerTablePx } = await T.imp('Exporter')
const imgMark = name => AObjet.items.find(m => m.type == 'img' && m.content == name)

const panel = () => document.querySelector('#panneau_partition_rapide')
const isOpen = () => !panel().classList.contains('hidden')
const open = async () => { isOpen() || QuickScore.toggle() ; await T.wait(150) }
const close = () => { isOpen() && QuickScore.toggle() }
const msg = () => document.querySelector('#message')
const msgText = () => msg() && !msg().classList.contains('hidden') ? msg().textContent : ''
const { Message } = await T.imp('lib/Message')
const field = () => document.querySelector('textarea#music_score_code')
// Construction : panneau fermé (réussite) ou message d'erreur
const build = async (code, how = 'click') => {
  field().value = code
  Message.hideMessage() // (message précédent effacé)
  if ( how == 'click' ) {
    document.querySelector('#btn_build_score').click()
  } else {
    field().focus()
    for ( const type of ['keydown', 'keyup'] ) {
      field().dispatchEvent(new KeyboardEvent(type, {bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', metaKey: true}))
    }
  }
  await T.until(() => !isOpen() || /ERREUR|LilyPond|Problème/.test(msgText()), 'construction terminée', 60000)
  return msgText()
}
const svgOf = name => T.readFile(`images/${name}`)

T.test('menu « Outils > Partition rapide… » (⌘/Ctrl + Maj + p) ; « Demander la main » : ⌘/Ctrl + Maj + s (#333)', async () => {
  close()
  const item = await T.invoke('test:appMenu', {path: ['Outils', 'Partition rapide…']})
  T.eq(item.label, 'Partition rapide…', 'menu')
  T.eq(item.accelerator, 'CmdOrCtrl+Shift+P', 'raccourci')
  const ask = await T.invoke('test:appMenu', {path: ['Outils', 'Partage', 'Demander la main…']})
  T.eq(ask.accelerator, 'CmdOrCtrl+Shift+S', 'demander la main')
  await T.invoke('test:appMenu', {path: ['Outils', 'Partition rapide…'], click: true})
  await T.until(isOpen, 'panneau ouvert par le menu')
  T.no(document.querySelector('#panneau_outils').contains(field()), 'hors de la boite à outils')
  close()
})

T.test('⌘ + Maj tenus après p : panneau ouvert sans attendre leur relâchement (#421)', async () => {
  const { hasPendingShortcut } = await T.imp('KeyRelease')
  const kev = (type, opts) => document.body.dispatchEvent(new KeyboardEvent(type, Object.assign({bubbles: true, cancelable: true, key: 'p', code: 'KeyP'}, opts)))
  close()
  try {
    const t0 = performance.now()
    kev('keydown', {metaKey: true, shiftKey: true})
    T.no(isOpen(), 'pas à l’appui')
    await T.until(() => isOpen(), 'ouvert, touches encore tenues')
    T.ok(performance.now() - t0 < 600, `vite (${Math.round(performance.now() - t0)} ms)`)
    kev('keyup', {key: 'Meta', code: 'MetaLeft', metaKey: false, shiftKey: true})
    T.ok(isOpen(), 'relâchement : toujours ouvert')
    T.no(hasPendingShortcut(), 'plus rien en attente')
  } finally { close() }
})

T.test('panneau : titre, libellé, « ? », menu « Ajouter… », boutons du bas (#333)', async () => {
  await open()
  try {
    const p = panel()
    T.eq(p.querySelector('.panneau-title').textContent, 'Partition rapide', 'titre')
    const ta = field().getBoundingClientRect()
    const label = p.querySelector('span.qs-label')
    T.ok(label && label.textContent.startsWith('Code MUS à construire'), 'libellé')
    const help = p.querySelector('button.aide')
    T.eq(help && help.textContent, '?', 'point d’interrogation')
    T.ok(label.getBoundingClientRect().bottom <= ta.top, 'libellé au-dessus du champ')
    const before = (await T.invoke('test:openedUrls')).length
    help.click()
    await T.until(async () => (await T.invoke('test:openedUrls')).length == before + 1, 'manuel ouvert')
    T.ok((await T.invoke('test:openedUrls')).pop().endsWith('Manuel.html#partition-rapide'), 'section « Partition rapide » du manuel')
    const sel = p.querySelector('select#assistant_muscode').getBoundingClientRect()
    T.ok(sel.bottom <= ta.top, '« Ajouter… » au-dessus du champ')
    T.ok(Math.abs(sel.right - ta.right) <= 2, '« Ajouter… » à droite')
    T.eq(p.querySelector('select#assistant_muscode').options[0].textContent, 'Ajouter…', 'libellé du menu')
    const foot = p.querySelector(':scope > div.panneau-foot')
    const fermer = foot.querySelector('#btn_quick_score_close'), construire = foot.querySelector('#btn_build_score')
    T.eq(fermer && fermer.textContent, 'Fermer', 'Fermer dans le pied de page')
    T.eq(construire && construire.textContent, 'Construire', 'Construire dans le pied de page')
    T.eq(foot.querySelectorAll('button').length, 2, 'aucun autre bouton')
    const rf = fermer.getBoundingClientRect(), rc = construire.getBoundingClientRect()
    T.ok(Math.abs(rf.top - rc.top) <= 2, 'même ligne')
    T.ok(rf.left - p.getBoundingClientRect().left < 40, 'Fermer à gauche')
    T.ok(rc.left > rf.right, 'Construire à droite de Fermer')
    T.eq(getComputedStyle(construire).backgroundColor, 'rgb(58, 146, 94)', 'Construire en vert')
    const pw = p.getBoundingClientRect().width
    T.ok(pw > 560 && pw < 760, `largeur (${pw})`)
    const pr = p.getBoundingClientRect()
    T.ok(Math.abs(pr.bottom - (window.innerHeight - 8)) <= 2, `posé sur le bord bas (${Math.round(pr.bottom)} / ${window.innerHeight})`)
    T.ok(Math.abs((pr.left + pr.right) / 2 - window.innerWidth / 2) <= 2, 'centré')
    fermer.click()
    T.no(isOpen(), 'Fermer ferme le panneau')
  } finally { close() }
})

T.test('aperçu : case « Aperçu », barre latérale à gauche, toute la hauteur, réduit, boutons immobiles (#333, #336, #337)', async () => {
  await open()
  const box = document.querySelector('#quick_score_preview')
  const cb = document.querySelector('#cb_quick_score_preview')
  try {
    T.ok(cb && cb.closest('label').textContent.includes('Aperçu'), 'case « Aperçu »')
    // Par défaut : case cochée, aperçu affiché (#424)
    T.ok(cb.checked, 'case cochée par défaut')
    T.ok(box.offsetParent !== null, 'aperçu affiché par défaut')
    cb.click()
    T.ok(box.offsetParent === null, 'case décochée : aperçu fermé')
    const before = await T.listFiles('images')
    field().value = '-> pr-apercu\nc4 d e f g a b c'
    const p = panel()
    const btns = () => Array.from(p.querySelectorAll('button, select, input')).map(el => { const q = el.getBoundingClientRect() ; return [Math.round(q.left), Math.round(q.top)] })
    const before0 = btns(), pr0 = p.getBoundingClientRect()
    cb.click()
    T.ok(box.offsetParent !== null, 'case cochée : aperçu ouvert')
    await T.until(() => box.querySelector('img') && box.querySelector('img').complete && box.querySelector('img').naturalWidth > 0, 'aperçu affiché', 30000)
    T.eq(btns(), before0, 'boutons, menu et case à la même place (#337)')
    const r = box.getBoundingClientRect(), pr = p.getBoundingClientRect()
    T.eq([Math.round(pr.left), Math.round(pr.width)], [Math.round(pr0.left), Math.round(pr0.width)], 'panneau inchangé')
    T.ok(Math.abs(r.right - pr.left) <= 1, 'à gauche du panneau, collé (#337)')
    T.ok(Math.abs(r.top - pr.top) <= 1 && Math.abs(r.bottom - pr.bottom) <= 1, 'toute la hauteur du panneau, bande du titre comprise (#337)')
    T.eq(Math.round(r.width), 380, 'largeur fixe')
    // Aperçu bien plus petit que l'image finale (#336)
    const { mmPerTablePx } = await T.imp('Exporter')
    const svgW = parseFloat((decodeURIComponent(box.querySelector('img').src).match(/width="([0-9.]+)mm"/) || [])[1])
    T.ok(box.querySelector('img').offsetWidth <= 0.45 * svgW / mmPerTablePx(), `aperçu réduit (${box.querySelector('img').offsetWidth} px / ${Math.round(svgW / mmPerTablePx())} px)`)
    T.eq([getComputedStyle(box).overflowX, getComputedStyle(box).overflowY], ['auto', 'auto'], 'ascenseurs dans les deux sens')
    T.eq(Array.from(box.children).map(c => c.tagName), ['IMG'], 'ne contient que l’aperçu')
    const w1 = box.querySelector('img').offsetWidth
    T.ok(w1 > 10, 'image visible')
    // Changement du code : aperçu actualisé
    const src1 = box.querySelector('img').src
    field().value = '-> pr-apercu\nc4 d e f g a b c d e f g a b c d e f g a b c'
    field().dispatchEvent(new Event('input', {bubbles: true}))
    await T.until(() => box.querySelector('img') && box.querySelector('img').src != src1, 'aperçu actualisé', 30000)
    // Partition longue : ascenseur horizontal
    field().value = '-> pr-apercu\n' + 'c4 d e f g a b c '.repeat(30)
    field().dispatchEvent(new Event('input', {bubbles: true}))
    await T.until(() => box.scrollWidth > box.clientWidth, 'partition longue : défilement horizontal', 30000)
    T.eq(await T.listFiles('images'), before, 'rien dans le dossier images')
    cb.click()
    T.ok(box.offsetParent === null, 'case décochée : aperçu fermé')
  } finally {
    cb.checked || cb.click()
    close()
  }
})

T.test('aperçu : erreur affichée à la place de l’image (#350)', async () => {
  await open()
  const box = document.querySelector('#quick_score_preview')
  const cb = document.querySelector('#cb_quick_score_preview')
  const setCode = code => { field().value = code ; field().dispatchEvent(new Event('input', {bubbles: true})) }
  const err = () => box.querySelector('pre.qs-error')
  try {
    setCode('-> pr-apercu\nc4 d e f')
    cb.checked || cb.click()
    await T.until(() => box.querySelector('img') && box.querySelector('img').naturalWidth > 0, 'aperçu affiché', 30000)
    // Erreur de LilyPond
    setCode('-> pr-apercu\nc f xy c')
    await T.until(() => err(), 'erreur de LilyPond affichée', 30000)
    T.includes(err().textContent, 'xy', 'message de LilyPond')
    T.eq(Array.from(box.children).map(c => c.tagName), ['DIV', 'PRE'], 'à la place de l’image (picto de copie, puis erreur, #544)')
    T.ok(err().offsetHeight > 0, 'visible')
    // Code corrigé : image de retour
    setCode('-> pr-apercu\nc4 d e f')
    await T.until(() => box.querySelector('img') && !err(), 'image de retour', 30000)
    // Erreur du code Mus
    setCode('--staves_names {Piano,Piano\n--staves_keys G,F\n-> pr-err\nc d e\nc d e')
    await T.until(() => err(), 'erreur du code Mus affichée', 30000)
    T.includes(err().textContent, 'ERREUR [501]', 'message du code Mus')
    T.no(box.querySelector('img'), 'aucune image')
    // LilyPond introuvable
    await T.invoke('test:noLilypond', {on: true})
    setCode('-> pr-apercu\nc4 d e g')
    await T.until(() => err() && err().textContent.includes('LilyPond est introuvable'), 'LilyPond introuvable affiché', 30000)
  } finally {
    await T.invoke('test:noLilypond', {on: false})
    cb.checked || cb.click()
    close()
  }
})

T.test('image construite, panneau fermé sans message, au milieu de la fenêtre (#333)', async () => {
  await open()
  try {
    const txt = await build('--time 3/4\n-> pr-essai\nc4 d e f g a')
    T.no(isOpen(), 'panneau fermé')
    T.eq(txt, '', 'aucun message')
    T.ok((await T.listFiles('images')).includes('pr-essai.svg'), 'image dans le dossier images')
    const svg = await svgOf('pr-essai.svg')
    T.ok(svg && svg.startsWith('<svg'), 'SVG')
    const w = parseFloat((svg.match(/width="([0-9.]+)mm"/) || [])[1])
    T.ok(w > 5 && w < 150, `rognée (largeur ${w} mm, page A0 sinon)`)
    T.no((await T.listFiles('images')).some(f => /\.ly$/.test(f)), 'pas de fichier .ly sans --keep')
    // Posée tout de suite sur la table, à sa taille d'impression, au
    // milieu de la fenêtre, sélectionnée, redimensionnable
    const m = imgMark('pr-essai.svg')
    T.ok(m && m.obj, 'marque image sur la table')
    await T.until(() => m.obj.querySelector('img.content').complete, 'image chargée')
    T.ok(Math.abs(m.obj.querySelector('img.content').offsetWidth - w / mmPerTablePx()) <= 2, `image à sa largeur d’impression (${m.obj.querySelector('img.content').offsetWidth} px)`)
    const r = m.obj.getBoundingClientRect()
    const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2
    T.ok(Math.abs(cx - window.innerWidth / 2) <= 30, `centrée horizontalement (${Math.round(cx)} / ${window.innerWidth / 2})`)
    T.ok(Math.abs(cy - window.innerHeight / 2) <= 30, `centrée verticalement (${Math.round(cy)} / ${window.innerHeight / 2})`)
    T.ok(m.isSelected, 'sélectionnée')
    T.ok(m.obj.querySelector('.ui-resizable-handle, .ui-resizable-se') || m.obj.classList.contains('ui-resizable'), 'redimensionnable')
    AObjet.remove(m)
  } finally { close() }
})

T.test('nom de l’image « copié » ; presse-papier réel jamais touché par les tests', async () => {
  const real = await T.invoke('test:realClipboard')
  await open()
  try {
    await build('-> pr-presse\nc4 d e')
    T.eq(await T.invoke('test:clipboard'), 'pr-presse.svg', 'nom de l’image copié')
    T.eq(await T.invoke('test:realClipboard'), real, 'presse-papier réel inchangé')
    const m = imgMark('pr-presse.svg')
    m && AObjet.remove(m)
  } finally { close() }
})

T.test('⌘ + Entrée : Construire, panneau fermé (#333)', async () => {
  await open()
  try {
    const txt = await build('-> pr-cmd-entree\nc4 d e', 'cmd-enter')
    T.no(isOpen(), 'panneau fermé')
    T.eq(txt, '', 'aucun message')
    const m = imgMark('pr-cmd-entree.svg')
    T.ok(m, 'image posée')
    m && AObjet.remove(m)
  } finally { close() }
})

T.test('plusieurs images, piano, --keep', async () => {
  await open()
  try {
    await build('--piano\n--keep\n-> pr-un\nc d e f\nc,1\n\n-> pr-deux\ng a b c\ng,1')
    const files = await T.listFiles('images')
    T.ok(['pr-un.svg', 'pr-deux.svg', 'pr-un.ly', 'pr-deux.ly'].every(f => files.includes(f)), 'images et code LilyPond (--keep)')
    T.includes(await T.readFile('images/pr-un.ly'), '\\new PianoStaff', 'système de piano')
    const un = imgMark('pr-un.svg'), deux = imgMark('pr-deux.svg')
    T.ok(un && deux, 'les deux sur la table')
    T.ok(deux.top >= un.top + un.obj.offsetHeight, 'l’une sous l’autre')
    ;[un, deux].forEach(x => x && AObjet.remove(x))
  } finally { close() }
})

T.test('code Mus gardé par l’image ; « Éditer code Mus » ; reconstruite sous le même nom, actualisée (#330)', async () => {
  const { AnalyseSaver } = await T.imp('AnalyseSaver')
  await open()
  const code1 = '-> pr-mus\nc4 d e f'
  await build(code1)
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
  T.ok(isOpen(), 'partition rapide ouverte')
  T.eq(field().value, code1, 'code dans le champ')
  // Reconstruction (autre nom dans le code : le nom de l'image est gardé)
  const count = AObjet.items.filter(x => x.type == 'img').length
  const code2 = '-> autre-nom\ng4 a b c d e f g'
  await build(code2)
  T.eq(AObjet.items.filter(x => x.type == 'img').length, count, 'aucune nouvelle marque')
  T.no((await T.listFiles('images')).includes('autre-nom.svg'), 'pas d’autre image')
  T.eq(m.data.mus, code2, 'nouveau code gardé')
  T.ok(svg1 != await T.readFile('images/pr-mus.svg'), 'image reconstruite')
  T.ok(/\?v=\d+/.test(m.img.src), 'image actualisée sur la table')
  await T.until(() => m.img.complete && m.img.naturalWidth > 0, 'nouvelle image chargée')
  // Construction suivante : plus en édition
  T.no(QuickScore.editingMark, 'édition terminée')
  // Image sans code Mus : pas de bouton
  const autre = await T.mark({type: 'img', content: 'pr-mus.svg', top: 900, left: 300})
  delete autre.data.mus
  autre.edit() ; await T.wait(100)
  T.ok(autre.editor.obj.querySelector('button.edit-mus').classList.contains('hidden'), 'image sans code : bouton caché')
  autre.editor.onClickCancel()
  ;[m, autre].forEach(x => AObjet.remove(x))
})

T.test('menu « Ajouter » : séparateur puis « Passage à la ligne », « \\break » au curseur (#422)', async () => {
  await open()
  try {
    const sel = document.querySelector('select#assistant_muscode')
    const last = sel.options[sel.options.length - 1]
    T.eq(last.textContent, 'Passage à la ligne', 'dernier élément')
    T.eq(last.previousElementSibling && last.previousElementSibling.tagName, 'HR', 'après un séparateur')
    field().value = 'c d e f g a b c'
    field().selectionStart = field().selectionEnd = 7
    sel.value = last.value ; sel.dispatchEvent(new Event('change'))
    T.eq(field().value, 'c d e f \\break g a b c', '« \\break » au curseur')
    T.eq(field().selectionStart, 'c d e f \\break'.length, 'curseur après')
    T.eq(sel.selectedIndex, 0, 'menu remis à « Ajouter… »')
  } finally { field().value = '' ; close() }
})

T.test('image reconstruite sans \\break : à sa nouvelle taille, pas à celle de l’ancienne (#422)', async () => {
  const { mmPerTablePx } = await T.imp('Exporter')
  await open()
  await build('-> pr-break\nc4 d e f | g1 \\break c4 d e f | g1 \\break c4 d e f | g1')
  const m = imgMark('pr-break.svg')
  try {
    T.ok(m, 'image posée')
    const svgMm = async a => parseFloat((await T.readFile('images/pr-break.svg')).slice(0, 600).match(new RegExp(`${a}="([0-9.]+)mm"`))[1])
    const w1 = m.data.width, h1 = await svgMm('height')
    // (image agrandie à la main : hauteur réglée aussi)
    m.data.height = Math.round(h1 / mmPerTablePx()) * 2 ; m.setHeight(m.data.height)
    T.ok(w1 * mmPerTablePx() < 100, `\\break : largeur naturelle (${Math.round(w1 * mmPerTablePx())} mm)`)
    QuickScore.editMus(m)
    await build('-> pr-break\nc4 d e f | g1')
    const svg = await T.readFile('images/pr-break.svg')
    const mm = a => parseFloat(svg.slice(0, 600).match(new RegExp(`${a}="([0-9.]+)mm"`))[1])
    T.eq(m.data.width, Math.round(mm('width') / mmPerTablePx()), 'largeur de la nouvelle image')
    T.eq(m.data.height, Math.round(mm('height') / mmPerTablePx()), 'hauteur de la nouvelle image')
    T.eq(m.obj.style.width, `${m.data.width}px`, 'appliquée sur la table')
    T.ok(mm('height') < h1, 'une ligne : moins haute')
  } finally { m && AObjet.remove(m) ; close() }
})

for ( const [sep, how] of [['\n', 'retour à la ligne'], ['\n\n', 'ligne vide']] )
T.test(`plusieurs lignes sans nom (${how}) : une image, toutes les lignes (#425)`, async () => {
  await open()
  const before = new Set(AObjet.items.filter(x => x.type == 'img').map(x => x.id))
  await build(["r2 a-''4 a- | g(  f e- d-) | c2 r2", "f4 f e-( d- c b-) | a-2 r2", "c''4 c | b-( a- g f) | c2"].join(sep))
  const made = AObjet.items.filter(x => x.type == 'img' && !before.has(x.id))
  try {
    T.eq(made.length, 1, 'une image')
    const head = (await T.readFile(`images/${made[0].content}`)).slice(0, 600)
    const [w, h] = ['width', 'height'].map(a => parseFloat(head.match(new RegExp(`${a}="([0-9.]+)mm"`))[1]))
    // (trois lignes de musique, non étirées)
    T.ok(h > 35, `trois lignes (${w} × ${h} mm)`)
    T.ok(w < 100, `lignes non étirées (${w} mm)`)
  } finally { made.forEach(x => AObjet.remove(x)) ; close() }
})

T.test('ancienne notation (« aes ») : message qui dit quoi écrire, aucune image (#423)', async () => {
  await open()
  try {
    const before = AObjet.items.length
    await build("c4 aes''4 d")
    T.includes(msgText(), 'écrire « a- »', 'message')
    T.ok(isOpen(), 'panneau ouvert')
    T.eq(AObjet.items.length, before, 'aucune image')
  } finally { Message.hideMessage() ; close() }
})

T.test('sous le champ, à gauche : « Aperçu » puis « Reset » ; « Reset » vide le champ et oublie l’image éditée (#424)', async () => {
  await open()
  try {
    const p = panel(), ta = field().getBoundingClientRect()
    const cb = p.querySelector('label.qs-preview-cb').getBoundingClientRect()
    const reset = p.querySelector('#btn_quick_score_reset')
    T.eq(reset && reset.textContent, 'Reset', 'bouton « Reset »')
    const rr = reset.getBoundingClientRect()
    T.ok(cb.top >= ta.bottom && rr.top >= ta.bottom, 'sous le champ')
    T.ok(Math.abs(cb.left - ta.left) <= 2, 'case « Aperçu » au bord gauche du champ')
    T.ok(cb.right < rr.left, '« Reset » à droite de « Aperçu »')
    const foot = p.querySelector(':scope > div.panneau-foot').getBoundingClientRect()
    T.ok(foot.top - Math.max(cb.bottom, rr.bottom) >= 40, 'air au-dessus du pied (charte)')
    field().value = 'c d e f'
    QuickScore.editingMark = {fake: true}
    reset.click()
    T.eq(field().value, '', 'champ vidé')
    T.no(QuickScore.editingMark, 'image éditée oubliée')
    T.eq(document.querySelector('#quick_score_preview').children.length, 0, 'aperçu vidé')
    T.eq(document.activeElement, field(), 'curseur dans le champ')
  } finally { close() }
})

T.test('image produite sans numéros de mesure par défaut, avec « --mesures » (#426)', async () => {
  await open()
  const made = []
  try {
    await build('--keep\n-> pr-mes\nc4 d e f | g1 \\break c4 d e f | g1')
    T.includes(await T.readFile('images/pr-mes.ly'), '\\omit BarNumber', 'par défaut : sans numéros')
    made.push(imgMark('pr-mes.svg'))
    await open()
    await build('--keep\n--mesures\n-> pr-mes2\nc4 d e f | g1 \\break c4 d e f | g1')
    T.no((await T.readFile('images/pr-mes2.ly')).includes('\\omit BarNumber'), '« --mesures » : numéros')
    made.push(imgMark('pr-mes2.svg'))
  } finally { made.forEach(m => m && AObjet.remove(m)) ; close() }
})

T.test('champ du code Mus : taille des textes des panneaux', async () => {
  T.eq(getComputedStyle(field()).fontSize, '22px', 'police (#338)')
})

T.test('erreur du code Mus : message, panneau ouvert', async () => {
  await open()
  try {
    const txt = await build('--staves_names {Piano,Piano\n--staves_keys G,F\n-> pr-err\nc d e\nc d e')
    T.includes(txt, 'ERREUR [501]', 'groupe non fermé')
    T.ok(isOpen(), 'panneau resté ouvert')
  } finally { close() }
})

T.test('note inconnue de LilyPond : message, aucune image (#334)', async () => {
  await open()
  try {
    const txt = await build('-> pr-inconnue\nc f xy c')
    T.includes(txt, 'xy', 'message d’erreur de LilyPond')
    T.ok(isOpen(), 'panneau resté ouvert')
    T.no((await T.listFiles('images')).includes('pr-inconnue.svg'), 'pas d’image')
  } finally { close() }
})

T.test('LilyPond introuvable : message', async () => {
  await T.invoke('test:noLilypond', {on: true})
  await open()
  try {
    const txt = await build('-> pr-sans\nc d e')
    T.includes(txt, 'LilyPond est introuvable', 'message')
    T.no((await T.listFiles('images')).includes('pr-sans.svg'), 'pas d’image')
  } finally {
    close()
    await T.invoke('test:noLilypond', {on: false})
  }
})
