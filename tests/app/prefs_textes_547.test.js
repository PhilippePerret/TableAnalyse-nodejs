// Préférences, section « Textes » (#547) : au-dessus de « Textes longs »,
// tailles de « Gros » à « Mini » (police, taille, style, couleur,
// intensité), retirées de « Taille des marques » ; « Moyen » identique
// aux textes longs par défaut (case cochée : ses réglages inactifs) ;
// appliqué aux marques, enregistré, exporté
const { AObjet } = await T.imp('AObjet')
const { Preferences } = await T.imp('Preferences')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { AnalyseSaver } = await T.imp('AnalyseSaver')
const { Analyse } = await T.imp('Analyse')
const { Stage } = await T.imp('Exporter')
const { fromExportPt } = await T.imp('ExportSize')
// (taille saisie en pt d'export, #413)
const px = pt => fromExportPt(pt, 'px')

const KEYS = [1, 2, 3, 4].flatMap(n => ['size', 'font', 'style', 'color', 'intensity'].map(k => k == 'size' ? `marque_texte_size_${n}` : `marque_texte_${k}_${n}`)).concat('marque_texte_same_long')
const groupOf = el => { let h = el ; while ( h && !(h.classList && h.classList.contains('pref-group')) ) h = h.previousElementSibling || h.parentNode ; return h }
const field = id => document.querySelector(`#pref-${id}`)
const input = (el, v) => { el.value = v ; el.dispatchEvent(new Event('input')) }

T.test('section « Textes » : au-dessus de « Textes longs », Gros à Mini, hors de « Taille des marques »', async () => {
  PreferencesPanel.toggle() ; await T.wait(150)
  try {
    const heads = [...document.querySelectorAll('#preferences-panel div.pref-group')].map(h => h.textContent)
    T.eq(heads[heads.indexOf('Textes longs') - 1], 'Textes', 'juste au-dessus de « Textes longs »')
    const block = document.querySelector('#preferences-panel div.texts-block')
    T.eq(groupOf(block).textContent, 'Textes', 'bloc dans la section « Textes »')
    T.eq([...block.querySelectorAll('label.lt-lab')].map(l => l.textContent).filter(Boolean), ['Gros', 'Moyen', 'Petit', 'Mini'], 'de « Gros » à « Mini »')
    for ( const n of [1, 2, 3, 4] ) {
      for ( const k of ['size', 'font', 'style', 'color', 'intensity'] ) {
        const id = k == 'size' ? `marque_texte_size_${n}` : `marque_texte_${k}_${n}`
        T.ok(field(id) && block.contains(field(id)), `${id} dans « Textes »`)
      }
    }
    const marks = [...document.querySelectorAll('#preferences-panel div.pref-group')].find(h => h.textContent == 'Taille des marques')
    T.no(/[Tt]exte/.test(marks.nextElementSibling ? marks.nextElementSibling.textContent : ''), '« Taille des marques » : plus de textes')
    T.eq(document.querySelectorAll('#pref-marque_texte_size_1').length, 1, 'taille « Gros » : un seul champ')
  } finally { PreferencesPanel.toggle() }
})

T.test('« Moyen » : identique aux textes longs par défaut, réglages inactifs ; décochée : les siens', async () => {
  const old = Object.fromEntries(KEYS.map(k => [k, Preferences.get(k)]))
  const m = await T.mark({type: 'txt', subtype: 'size2', content: 'Moyen547', top: 900, left: 300})
  PreferencesPanel.toggle() ; await T.wait(150)
  try {
    const same = field('marque_texte_same_long')
    T.ok(same.checked, 'cochée par défaut')
    T.ok([field('marque_texte_font_2'), field('marque_texte_size_2'), field('marque_texte_color_2'), field('marque_texte_intensity_2')].every(f => f.disabled), 'réglages de « Moyen » inactifs')
    T.no(field('marque_texte_font_1').disabled, 'réglages de « Gros » actifs')
    const cs = () => getComputedStyle(m.contentSpan)
    T.includes(cs().fontFamily, Preferences.get('long_text_font'), 'police des textes longs')
    T.ok(Math.abs(parseFloat(cs().fontSize) - Number(Preferences.get('long_text_size')) * 96 / 72) < 0.05, 'taille des textes longs')
    same.click()
    T.no(Preferences.get('marque_texte_same_long'), 'décochée : enregistrée')
    T.no(field('marque_texte_font_2').disabled, 'réglages actifs')
    input(field('marque_texte_size_2'), '33')
    T.ok(Math.abs(parseFloat(cs().fontSize) - px(33)) < 0.05, 'sa taille (33 pt d’export)')
    T.includes(cs().fontFamily, Preferences.get('marque_texte_font_2'), 'sa police')
  } finally {
    PreferencesPanel.toggle()
    Object.entries(old).forEach(([k, v]) => { Preferences.set(k, v) ; Preferences.saveData(k, v) })
    PreferencesPanel.updateStylesInHead()
    AObjet.remove(m)
  }
})

T.test('« Gros » : police, taille, style, couleur, intensité appliqués, enregistrés, exportés', async () => {
  const old = Object.fromEntries(KEYS.map(k => [k, Preferences.get(k)]))
  const m = await T.mark({type: 'txt', subtype: 'size1', content: 'Gros547', top: 900, left: 300})
  const mini = await T.mark({type: 'txt', subtype: 'size4', content: 'Mini547', top: 1000, left: 300})
  PreferencesPanel.toggle() ; await T.wait(150)
  try {
    const font = field('marque_texte_font_1')
    const other = [...font.options].map(o => o.value).find(f => f != font.value && /Times|Georgia|Helvetica/.test(f))
    T.ok(other, 'autre police proposée')
    font.value = other ; font.dispatchEvent(new Event('change'))
    input(field('marque_texte_size_1'), '50')
    input(field('marque_texte_color_1'), '336699')
    input(field('marque_texte_intensity_1'), '50')
    const bold = field('marque_texte_style_1').querySelector('input[value="bold"]')
    bold.click()
    const cs = getComputedStyle(m.contentSpan)
    T.includes(cs.fontFamily, other, 'police')
    T.ok(Math.abs(parseFloat(cs.fontSize) - px(50)) < 0.05, 'taille (50 pt d’export)')
    T.eq(cs.fontWeight, '700', 'gras')
    T.eq(cs.color, 'rgb(153, 179, 204)', 'couleur à 50 %')
    T.eq(getComputedStyle(mini.contentSpan).fontSize, `${Preferences.get('marque_texte_size_4')}px`, '« Mini » : inchangé')
    T.no(getComputedStyle(mini.contentSpan).fontWeight == '700', '« Mini » : sans gras')
    // Enregistrement (préférences de l'application)
    await AnalyseSaver.save()
    const defaults = await T.invoke('app:getDefaults')
    T.eq([defaults.marque_texte_font_1, Number(defaults.marque_texte_size_1), defaults.marque_texte_style_1, defaults.marque_texte_color_1, Number(defaults.marque_texte_intensity_1)], [other, px(50), 'bold', '336699', 50], 'enregistrés')
    // Exports (PDF/SVG : scène ; HTML : fichier)
    const stage = new Stage()
    await stage.build()
    const clone = [...document.querySelectorAll('span.content')].find(s => s.textContent == 'Gros547' && s !== m.contentSpan)
    T.ok(clone, 'texte dans la scène d’export')
    const ecs = getComputedStyle(clone)
    T.eq([ecs.fontWeight, ecs.color], ['700', 'rgb(153, 179, 204)'], 'export : gras, couleur')
    T.includes(ecs.fontFamily, other, 'export : police')
    stage.remove()
    await Analyse.exportCurrentToHtml()
    const html = (await T.listFiles('export')).find(f => f.endsWith('.html'))
    const code = await T.readFile(`export/${html}`)
    T.ok(code.includes(`div.amark.txt.size1 span.content {font-family:"${other}";font-size:${px(50)}px;color:rgb(153, 179, 204);font-style:normal;font-weight:bold`), 'export HTML : règle de « Gros »')
  } finally {
    PreferencesPanel.toggle()
    Object.entries(old).forEach(([k, v]) => { Preferences.set(k, v) ; Preferences.saveData(k, v) })
    PreferencesPanel.updateStylesInHead()
    AObjet.remove(m) ; AObjet.remove(mini)
  }
})
