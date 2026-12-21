// Harmonies en basse chiffrée (cf. .claude/basse_chiffree.md) :
// préférence « Chiffrage accords » (jamais bloquée : alerte si des
// harmonies existent), « Convention » désactivée en basse chiffrée,
// harmonies par défaut, affichage (chiffres superposés), texte jamais
// transformé, exports (copie de l'export, SVG)
const { Preferences } = await T.imp('Preferences')
const { PreferencesPanel } = await T.imp('PreferencesPanel')
const { AObjet } = await T.imp('AObjet')
const { Stage } = await T.imp('Exporter')
const { FIGURED_VALUES } = await T.imp('lib/figuredBass')
const { HARMONY_VALUES } = await T.imp('Preferences_AppData')

const sel = () => document.querySelector('#pref-harmony_system')
const choose = v => { const f = sel() ; f.value = v ; f.dispatchEvent(new Event('change')) }
const convRow = () => document.querySelector('#pref-chord_convention').closest('.div-data')
const flash = () => [...document.querySelectorAll('#message, .message, div.flash, #flash')].map(e => e.textContent).join(' ')
const exportSvg = async () => {
  const opts = {mode: 'book', width: 210, height: 297, margin: 10, gap: 20}
  const stage = new Stage()
  await stage.build() ; stage.respace(opts)
  const svg = (await stage.svgPages(stage.layout(opts))).join('')
  stage.remove()
  return svg
}

T.test('préférence « Chiffrage accords » : libellé, choix, place', async () => {
  PreferencesPanel.toggle() ; await T.wait(100)
  try {
    const label = sel().closest('.div-data').querySelector('label')
    T.eq(label.textContent.replace(/\s*:\s*$/, '').trim(), 'Chiffrage accords', 'libellé')
    T.eq([...sel().options].map(o => o.textContent), ['Romain et Chaillez', 'Harmonie ou basse continue'], 'choix')
    T.eq(Preferences.get('harmony_system'), 'degrees', 'défaut : romain')
    const next = sel().closest('.div-data').nextElementSibling
    T.ok(next.querySelector('#pref-chord_convention'), '« Convention » juste dessous')
    T.ok(next.nextElementSibling.querySelector('#pref-harmony_values'), 'puis « Harmonies par défaut »')
  } finally { PreferencesPanel.toggle() }
})

T.test('changement jamais bloqué ; alerte si des harmonies existent ; convention désactivée', async () => {
  const har = await T.mark({type: 'har', content: 'V', top: 600, left: 300})
  PreferencesPanel.toggle() ; await T.wait(100)
  try {
    T.no(sel().disabled, 'choix jamais bloqué, même avec des harmonies')
    choose('figured')
    T.eq(Preferences.get('harmony_system'), 'figured', 'changé')
    await T.until(() => flash().includes('Des chiffrages existent déjà'), 'alerte affichée')
    T.ok(convRow().classList.contains('pref-off'), '« Convention » désactivée')
    T.ok(convRow().querySelector('button.cm-button').disabled, 'son menu aussi')
    T.eq(Preferences.get('harmony_values'), FIGURED_VALUES, 'harmonies par défaut : basse chiffrée')
    choose('degrees')
    T.no(convRow().classList.contains('pref-off'), 'retour : « Convention » active')
    T.ok([HARMONY_VALUES.classic, HARMONY_VALUES.minor].includes(Preferences.get('harmony_values')), 'retour : harmonies par défaut romaines')
  } finally {
    choose('degrees')
    PreferencesPanel.toggle()
    AObjet.remove(har)
  }
})

T.test('affichage : chiffres superposés ; texte jamais transformé ; exports', async () => {
  PreferencesPanel.toggle() ; await T.wait(100)
  choose('figured')
  const m = await T.mark({type: 'har', content: '65/', top: 700, left: 400})
  try {
    const fb = m.contentSpan.querySelector('span.fb')
    T.ok(fb, 'rendu en basse chiffrée')
    T.eq([...fb.querySelectorAll('span.fb-num')].map(n => n.textContent), ['6', '5'], '6 sur 5')
    T.ok(fb.querySelector('span.fb-barred-5 span.fb-bar'), '5 barré')
    T.eq(m.content, '65/', 'texte enregistré inchangé')
    // (rangées : même axe vertical)
    const [n6, n5] = [...fb.querySelectorAll('span.fb-num')].map(n => n.getBoundingClientRect())
    T.ok(n5.top > n6.bottom - 5, 'deux lignes')
    T.ok(Math.abs((n6.left + n6.right) / 2 - (n5.left + n5.right) / 2) < 1.5, 'centrés sur le même axe')
    // Copie de l'export
    const stage = new Stage() ; await stage.build()
    try { T.ok(stage.content.querySelector(`#${m.obj.id} span.fb span.fb-barred-5`), 'copie de l’export : basse chiffrée') }
    finally { stage.remove() }
    // SVG : barre du 5 = trait incliné (rectangle sous une matrice)
    const count = svg => (svg.match(/matrix\(/g) || []).length
    const withBar = await exportSvg()
    T.ok(withBar.length > 1000, 'SVG produit')
    const plain = await T.mark({type: 'har', content: '65', top: 700, left: 400})
    AObjet.remove(m)
    const noBar = await exportSvg()
    AObjet.remove(plain)
    T.ok(count(withBar) > count(noBar), `SVG : barre inclinée exportée (${count(withBar)} contre ${count(noBar)})`)
    // Retour au système romain : même texte, affiché tel quel
    const r = await T.mark({type: 'har', content: '65/', top: 900, left: 400})
    choose('degrees')
    T.no(r.contentSpan.querySelector('span.fb'), 'romain : plus de basse chiffrée')
    T.eq(r.content, '65/', 'texte toujours inchangé')
    AObjet.remove(r)
  } finally {
    choose('degrees')
    PreferencesPanel.toggle()
    AObjet.get(m.id) && AObjet.remove(m)
  }
})
