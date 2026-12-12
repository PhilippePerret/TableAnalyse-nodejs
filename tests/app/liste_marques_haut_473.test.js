// Liste des marques : bord haut collé sous la bande de la fenêtre, quel
// que soit le zoom de l'interface (fenêtre réduite), #473
const { MarksListPanel } = await T.imp('MarksListPanel')

T.test('tiroir collé sous la bande de la fenêtre, zoom 1, 1,25, 0,8 (ouvert avant ou après le changement de zoom)', async () => {
  const gap = () => document.querySelector('#marks_list_panel').getBoundingClientRect().top - document.getElementById('titlebar').getBoundingClientRect().bottom
  try {
    for ( const z of [1, 1.25, 0.8] ) {
      document.documentElement.style.setProperty('--ui-zoom', String(z))
      MarksListPanel.open() ; await T.wait(100)
      T.ok(Math.abs(gap()) < 0.6, `zoom ${z}, ouvert après : collé (écart ${gap().toFixed(2)})`)
      document.documentElement.style.setProperty('--ui-zoom', String(z == 1 ? 1.25 : 1))
      await T.wait(50)
      T.ok(Math.abs(gap()) < 0.6, `zoom changé, tiroir ouvert : collé (écart ${gap().toFixed(2)})`)
      MarksListPanel.close()
    }
  } finally { document.documentElement.style.setProperty('--ui-zoom', '1') ; MarksListPanel.close() }
})
