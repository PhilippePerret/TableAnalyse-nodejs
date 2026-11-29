// Couleurs des préférences (#321) : en mode couleur, exactes ; en noir et
// blanc, leurs nuances de gris ; « Appliquer » effectif dans les deux
// modes ; aspects gris inchangés ; export en couleur : couleurs exactes
const { Current } = await T.imp('Current')
const { Preferences } = await T.imp('Preferences')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { grayHex } = await T.imp('Analyse')
const { Stage } = await T.imp('Exporter')

const rgb = hex => `rgb(${[0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`
const colorOf = m => getComputedStyle(m.obj.querySelector('span.content')).color
const apply = (key, hex) => {
  const f = document.querySelector(`#pref-${key}`)
  f.value = hex ; f.dispatchEvent(new Event('input'))
  f.closest('.div-data').querySelector('button.btn-apply').click()
}
const colorMenu = () => document.querySelector('#options_tool option[value="toggleColor"]')
const setColorMode = on => { (colorMenu().dataset.checked == 'true') != on && (() => { const s = document.querySelector('#options_tool') ; s.value = 'toggleColor' ; s.selectedIndex = [...s.options].indexOf(colorMenu()) ; s.dispatchEvent(new Event('change')) })() }

const acc = await T.mark({type: 'acc', content: 'C', top: 700, left: 500})
const mod = await T.mark({type: 'mod', content: 'G', top: 900, left: 500})

T.test('nuance de gris d’une couleur', async () => {
  T.eq(grayHex('FF0000'), '4C4C4C', 'rouge')
  T.eq(grayHex('00FF00'), '969696', 'vert')
  T.eq(grayHex('0000FF'), '1D1D1D', 'bleu')
  T.eq(grayHex('777777'), '777777', 'gris inchangé')
})

T.test('noir et blanc : couleurs des préférences en nuances de gris, « Appliquer » effectif', async () => {
  setColorMode(false)
  T.eq(Current.analyse.colorMode, false, 'noir et blanc')
  apply('color_accords', 'FF0000')
  T.eq(colorOf(acc), rgb(grayHex('FF0000')), 'accord : gris du rouge')
  apply('color_modulations', '00AA00')
  T.eq(colorOf(mod), rgb(grayHex('00AA00')), 'modulation : gris du vert')
})

T.test('mode couleur : couleurs exactes, « Appliquer » effectif ; retour au noir et blanc', async () => {
  setColorMode(true)
  T.eq(Current.analyse.colorMode, true, 'mode couleur')
  T.eq(colorOf(acc), rgb('FF0000'), 'accord rouge')
  apply('color_accords', '0000FF')
  T.eq(colorOf(acc), rgb('0000FF'), 'accord bleu après « Appliquer »')
  T.eq(colorOf(mod), rgb('00AA00'), 'modulation verte')
  setColorMode(false)
  T.eq(colorOf(acc), rgb(grayHex('0000FF')), 'noir et blanc : gris du bleu')
})

T.test('aspect gris : ses propres gris, pas ceux des préférences', async () => {
  setColorMode(false)
  const theme = document.querySelector('#pref-theme')
  const old = theme.value
  const gray = [...theme.options].find(o => o.value == 'gris')
  if ( gray ) {
    theme.value = 'gris' ; theme.dispatchEvent(new Event('change'))
    T.eq(document.querySelector('style#mode_couleur').textContent, '', 'pas de gris des préférences')
    theme.value = old ; theme.dispatchEvent(new Event('change'))
    T.eq(colorOf(acc), rgb(grayHex(Preferences.get('color_accords'))), 'retour : gris des couleurs des préférences (de l’aspect)')
  } else T.ok(true, 'pas d’aspect gris')
})

T.test('export en couleur depuis le noir et blanc : couleurs exactes', async () => {
  setColorMode(false)
  apply('color_accords', '0000FF')
  const opts = {mode: 'book', width: 210, height: 297, margin: 10, gap: 20, colors: true}
  const stage = new Stage()
  await stage.build() ; stage.respace(opts)
  stage.colors = true
  const pdf = await stage.pdfData(stage.layout(opts))
  stage.remove()
  T.includes(pdf.code_html, 'color:#0000FF', 'couleur exacte des accords')
  T.no(pdf.code_html.includes(`color:#${grayHex('0000FF')}!important`), 'pas le gris')
  apply('color_accords', '777777') ; apply('color_modulations', '777777')
})
