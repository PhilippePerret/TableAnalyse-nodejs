// Interligne du panneau des préférences fixé par Phil (#308) : 6 px entre
// les lignes, 0,7 em au-dessus des titres de section (sauf le premier)
const { PreferencesPanel } = await T.imp('PreferencesPanel')

T.test('interligne : 6 px entre les lignes, 0,7 em au-dessus des titres (#308)', async () => {
  PreferencesPanel.toggle() ; await T.wait(150)
  try {
    const P = document.querySelector('#preferences-panel')
    T.eq(getComputedStyle(P).rowGap, '6px', 'interligne')
    const groups = [...P.querySelectorAll('div.pref-group')].slice(1)
    T.ok(groups.length > 0, 'titres de section')
    groups.forEach(g => {
      const cs = getComputedStyle(g)
      T.eq(Math.round(parseFloat(cs.marginTop) * 100) / 100, Math.round(parseFloat(cs.fontSize) * 0.7 * 100) / 100, `marge au-dessus de « ${g.textContent} »`)
    })
  } finally { PreferencesPanel.toggle() }
})
