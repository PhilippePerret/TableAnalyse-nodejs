// Export (#510) : sablier avec le message d'export pendant l'export,
// plus de boîte de message ; sablier retiré à la fin (et pendant la
// fenêtre « Système plus haut que la page »)
const { Exporter, exportOptionsFromPrefs } = await T.imp('Exporter')
const { Analyse } = await T.imp('Analyse')

const sablier = () => { const s = document.querySelector('#sablier') ; return !!s && !s.classList.contains('hidden') }
const sablierText = () => document.querySelector('#sablier .sablier-message')?.textContent
const msgBox = () => { const m = document.querySelector('div#message') ; return !!m && !m.classList.contains('hidden') && /Merci de patienter/.test(m.textContent) }

// Surveille l'état pendant l'opération +fn+
async function watch(fn){
  const seen = {sablier: false, text: null, msgBox: false}
  const timer = setInterval(() => {
    if ( sablier() ) { seen.sablier = true ; seen.text = sablierText() }
    msgBox() && (seen.msgBox = true)
  }, 5)
  try { await fn() } finally { clearInterval(timer) }
  return seen
}

for ( const format of ['pdf', 'svg'] ) {
  T.test(`export ${format.toUpperCase()} : sablier avec le message, aucune boîte de message`, async () => {
    const seen = await watch(() => Exporter.export(format, exportOptionsFromPrefs()))
    T.ok(seen.sablier, 'sablier affiché')
    T.eq(seen.text, `Exportation de l'analyse au format ${format.toUpperCase()}. Merci de patienter…`, 'message d\'export dans le sablier')
    T.no(seen.msgBox, 'aucune boîte de message')
    T.no(sablier(), 'sablier retiré à la fin')
  })
}

T.test('export HTML : sablier avec le message, aucune boîte de message', async () => {
  const seen = await watch(() => Analyse.exportCurrentToHtml())
  T.ok(seen.sablier, 'sablier affiché')
  T.eq(seen.text, 'Exportation de l\'analyse au format HTML. Merci de patienter…', 'message d\'export dans le sablier')
  T.no(seen.msgBox, 'aucune boîte de message')
  T.no(sablier(), 'sablier retiré à la fin')
})

T.test('fenêtre « Système plus haut que la page » : sablier retiré pendant la question', async () => {
  const ask = Exporter.askFit
  let during = null
  Exporter.askFit = async () => { during = sablier() ; return false }
  const opts = exportOptionsFromPrefs()
  opts.mode = 'book' ; opts.height = 30
  try {
    await Exporter.export('pdf', opts)
    T.eq(during, false, 'sablier masqué pendant la question')
    T.no(sablier(), 'sablier retiré après annulation')
  } finally { Exporter.askFit = ask }
})
