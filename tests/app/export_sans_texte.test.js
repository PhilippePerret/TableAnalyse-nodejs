// Panneau d'export : aucun texte d'explication (#447)
T.test('aucun texte d’explication dans le panneau d’export', async () => {
  const { Exporter } = await T.imp('Exporter')
  Exporter.ask()
  try {
    await T.until(() => document.querySelector('#export_panel'), 'panneau')
    const p = document.querySelector('#export_panel')
    for ( const type of ['pdf', 'svg'] ) {
      const sel = p.querySelector('#export_type') ; sel.value = type ; sel.dispatchEvent(new Event('change'))
      T.eq(p.querySelectorAll('.explication').length, 0, `${type} : aucune explication`)
    }
    T.no(p.textContent.includes('Chaque système est exporté en entier'), 'pas l’explication des mesures')
    T.no(p.textContent.includes('Un fichier SVG par page'), 'pas l’explication du SVG')
    T.no(p.textContent.includes('doivent être installées'), 'pas l’avertissement des polices')
  } finally { const c = document.querySelector('#export_panel button.btn-close') ; c && c.click() }
})
