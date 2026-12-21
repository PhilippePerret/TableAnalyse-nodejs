// Partition rapide redimensionnée sur la table puis reconstruite (« Éditer
// code Mus ») : même rapport à sa taille d'impression (#524)
const { QuickScore } = await T.imp('QuickScore')
const { AObjet } = await T.imp('AObjet')
const { mmPerTablePx } = await T.imp('Exporter')
const panel = () => document.querySelector('#panneau_partition_rapide')
const isOpen = () => !panel().classList.contains('hidden')
const field = () => document.querySelector('textarea#music_score_code')
const build = async code => {
  field().value = code
  document.querySelector('#btn_build_score').click()
  await T.until(() => !isOpen(), 'construction terminée', 60000)
}
const mmOf = async (a) => parseFloat((await T.readFile('images/pr-524.svg')).slice(0, 600).match(new RegExp(`${a}="([0-9.]+)mm"`))[1])

T.test('image agrandie à la main : reconstruite à la même échelle', async () => {
  isOpen() || QuickScore.toggle() ; await T.wait(150)
  await build('-> pr-524\nc4 d e f | g1')
  const m = AObjet.items.find(x => x.type == 'img' && x.content == 'pr-524.svg')
  try {
    T.ok(m, 'image posée')
    const w0 = m.data.width
    T.eq(w0, Math.round(await mmOf('width') / mmPerTablePx()), 'taille d’impression')
    // (agrandie à la main : × 1,5)
    m.data.width = Math.round(w0 * 1.5) ; m.setWidth(m.data.width)
    QuickScore.editMus(m)
    await build('-> pr-524\nc4 d e f | g1 a b c')
    const natural = await mmOf('width') / mmPerTablePx()
    T.ok(Math.abs(m.data.width - natural * 1.5) <= 2, `même échelle (${m.data.width} ≈ ${Math.round(natural * 1.5)})`)
    T.eq(m.obj.style.width, `${m.data.width}px`, 'appliquée sur la table')
    // (reconstruite sans changement : taille gardée)
    const w1 = m.data.width
    QuickScore.editMus(m)
    await build('-> pr-524\nc4 d e f | g1 a b c')
    T.ok(Math.abs(m.data.width - w1) <= 1, 'même code : même taille')
  } finally { m && AObjet.remove(m) ; isOpen() && QuickScore.toggle() }
})
