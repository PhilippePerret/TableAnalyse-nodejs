// Panneau Préférences (#506) : « Écriture des notes », « Préfixe dans
// texte » (menu « _ », « + note » après), « Convention » en menu
// à colonnes (« Majuscules », « Minuscules » au-dessus, valeurs dessous)
const { Preferences } = await T.imp('Preferences')
const { PreferencesPanel } = await T.imp('PreferencesPanel')

const P = () => document.querySelector('#preferences-panel')
const sel = () => document.querySelector('#pref-chord_convention')
const menu = () => sel().closest('span.cm-menu')
const texts = els => [...els].map(e => e.firstChild.textContent)
const realClick = async el => {
  const r = el.getBoundingClientRect()
  await T.invoke('test:realClick', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)})
  await T.wait(50)
}
const left = e => Math.round(e.getBoundingClientRect().left)

T.test('libellés et menu du préfixe', async () => {
  PreferencesPanel.toggle() ; await T.wait(100)
  try {
    T.ok(P().textContent.includes('Écriture des notes'), 'section « Écriture des notes »')
    T.no(P().textContent.includes('Notation des accords'), 'ancien titre absent')
    const row = document.querySelector('#pref-note_char').closest('.div-data')
    T.eq(row.querySelector('label').textContent.trim(), 'Préfixe dans texte', 'libellé du préfixe')
    T.eq([...document.querySelectorAll('#pref-note_char option')].map(o => o.textContent), ['_', ':', '!', '^'], 'menu sans parenthèses')
    T.eq(row.querySelector('span.pref-unit').textContent, '+ note', '« + note » après le menu')
    const lab = sel().closest('.div-data').querySelector('label')
    T.eq(lab.textContent.trim(), 'Convention', 'libellé de la convention (sous-libellé de « Chiffrage accords »)')
  } finally { PreferencesPanel.toggle() }
})

T.test('convention accords : colonnes alignées, choix enregistré', async () => {
  const conv0 = Preferences.get('chord_convention')
  PreferencesPanel.toggle() ; await T.wait(100)
  try {
    sel().closest('.div-data').querySelector('label').scrollIntoView({block: 'center'})
    const m = menu()
    T.ok(m, 'menu en colonnes')
    T.eq(texts(m.querySelectorAll('.cm-head .cm-cell')), ['Majuscules', 'Minuscules'], 'noms des colonnes au-dessus')
    T.eq(getComputedStyle(sel()).display, 'none', 'vrai menu caché')
    const btn = m.querySelector('button.cm-button')
    // Champ : valeur courante, alignée sous les noms
    sel().value = 'classic' ; sel().dispatchEvent(new Event('change'))
    T.eq(texts(btn.querySelectorAll('.cm-cell')), ['Accord', 'Simple note'], 'champ : valeur courante')
    const heads = [...m.querySelectorAll('.cm-head .cm-cell')].map(left)
    T.eq([...btn.querySelectorAll('.cm-cell')].map(left), heads, 'champ : valeurs sous leur colonne')
    // Liste : chaque ligne alignée sous les noms
    btn.click()
    const list = m.querySelector('.cm-list')
    T.no(list.classList.contains('hidden'), 'liste ouverte')
    const rows = [...list.querySelectorAll('.cm-row')]
    T.eq(rows.map(r => texts(r.querySelectorAll('.cm-cell'))), [['Accord', 'Simple note'], ['Accord majeur', 'Accord mineur']], 'liste : deux choix')
    rows.forEach((r, i) => T.eq([...r.querySelectorAll('.cm-cell')].map(left), heads, `liste, ligne ${i + 1} : valeurs sous leur colonne`))
    T.ok(rows[0].classList.contains('on'), 'valeur courante en évidence')
    // Choix
    rows[1].click()
    T.ok(list.classList.contains('hidden'), 'liste refermée au choix')
    T.eq(sel().value, 'minor', 'menu caché : nouvelle valeur')
    T.eq(Preferences.get('chord_convention'), 'minor', 'préférence enregistrée')
    T.eq(texts(btn.querySelectorAll('.cm-cell')), ['Accord majeur', 'Accord mineur'], 'champ actualisé')
    T.eq([...btn.querySelectorAll('.cm-cell')].map(left), heads, 'champ : toujours aligné')
    // Clic ailleurs : liste refermée, rien de changé
    btn.click()
    T.no(list.classList.contains('hidden'), 'rouverte')
    await realClick(sel().closest('.div-data').querySelector('label'))
    T.ok(list.classList.contains('hidden'), 'clic ailleurs : refermée')
    T.eq(Preferences.get('chord_convention'), 'minor', 'clic ailleurs : valeur gardée')
  } finally {
    sel().value = conv0 || 'classic' ; sel().dispatchEvent(new Event('change'))
    PreferencesPanel.toggle()
  }
})
