// Inclusion d'un fichier dans un texte (#477) : {include(<chemin>)},
// chemin relatif au dossier de l'analyse (« ../ » permis, jamais absolu),
// même format que les textes ; « no-num » / « num » : pages de l'export
// qui contiennent le texte non numérotées / numérotées
const { Variables } = await T.imp('Variables')
const { Stage, exportOptionsFromPrefs } = await T.imp('Exporter')
const { Systeme } = await T.imp('Systeme')
const { AObjet } = await T.imp('AObjet')

const HF = {header: ['', '', ''], header_verso: ['', '', ''], footer: ['', '{p}', ''], footer_verso: ['', '', ''], noNumBlank: true, noNumLiminary: true, noNumToc: true}

T.test('texte long : fichier inclus, format des textes, relu quand il change', async () => {
  await T.invoke('test:writeAnalyseFile', {rel: 'textes/intro.adoc', text: 'Premier **paragraphe**.\n\nSecond paragraphe.'})
  const m = await T.mark({type: 'txt', subtype: 'long', content: 'Avant.__RET____RET__{include(textes/intro.adoc)}', top: 500, left: 300, width: 400})
  await T.until(() => m.contentSpan.innerHTML.includes('<b>paragraphe</b>'), 'contenu inclus, mis en forme')
  T.includes(m.contentSpan.textContent, 'Second paragraphe.', 'tout le fichier')
  T.no(m.contentSpan.textContent.includes('include('), 'balise remplacée')
  T.eq(m.content, 'Avant.__RET____RET__{include(textes/intro.adoc)}', 'texte de la marque inchangé')
  await T.invoke('test:writeAnalyseFile', {rel: 'textes/intro.adoc', text: 'Texte changé.'})
  Variables.refresh()
  await T.until(() => m.contentSpan.textContent.includes('Texte changé.'), 'fichier relu')
  AObjet.remove(m)
})

T.test('chemins : « ../ » permis, absolu refusé, fichier absent signalé', async () => {
  await T.invoke('test:writeAnalyseFile', {rel: '../commun-477.adoc', text: 'Texte commun.'})
  const a = await T.mark({type: 'txt', content: '{include(../commun-477.adoc)}', top: 700, left: 300})
  await T.until(() => a.contentSpan.textContent == 'Texte commun.', 'chemin qui sort du dossier de l’analyse')
  const abs = await T.invoke('test:writeAnalyseFile', {rel: 'abs-477.adoc', text: 'Absolu.'})
  T.eq(await T.invoke('analyse:readInclude', {rel: abs}), null, 'chemin absolu refusé')
  const b = await T.mark({type: 'txt', content: `{include(${abs})}`, top: 800, left: 300})
  await T.until(() => document.querySelector('#message, .message, div.flash')?.textContent.includes('introuvable') || Variables.includeErrors.has(abs), 'absolu : signalé')
  T.includes(b.contentSpan.textContent, 'include(', 'absolu : balise laissée')
  ;[a, b].forEach(x => AObjet.remove(x))
})

T.test('export : « no-num » / « num »', async () => {
  await T.invoke('test:writeAnalyseFile', {rel: 'annexe.adoc', text: 'Annexe.'})
  const sys = Systeme.all[0]
  const opts = Object.assign(exportOptionsFromPrefs(), {headers: HF, liminary: null})
  const page1 = async (content, kind) => {
    const m = await T.mark({type: 'txt', content, top: sys.top - 30, left: 300})
    await T.until(() => m.contentSpan.textContent.includes('Annexe.'), 'inclus')
    const stage = new Stage() ; await stage.build() ; stage.respace(opts)
    try {
      const layout = stage.layout(opts)
      if ( kind == 'liminary' ) layout.slices[0].kind = 'liminary'
      return stage.headerFooter(layout, 0)
    } finally { stage.remove() ; AObjet.remove(m) }
  }
  T.ok(await page1('{include(annexe.adoc)}'), 'sans paramètre : page numérotée')
  T.eq(await page1('{include(annexe.adoc) no-num}'), null, '« no-num » : page non numérotée')
  T.ok(await page1('{include(annexe.adoc) num}', 'liminary'), '« num » : page numérotée (même liminaire)')
})
