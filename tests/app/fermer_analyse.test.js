// « Analyse > Fermer l'analyse » : raccourci ⌘/Ctrl + w (#361)
const { Analyse } = await T.imp('Analyse')

T.test('menu « Analyse > Fermer l’analyse » : ⌘/Ctrl + w affiché', async () => {
  const item = await T.invoke('test:appMenu', {path: ['Analyse', 'Fermer l\'analyse']})
  T.eq(item.accelerator, 'CmdOrCtrl+W', 'raccourci affiché')
})

T.test('⌘/Ctrl + w (vraie touche) ferme l’analyse ; ⌘/Ctrl + Maj + w, non', async () => {
  const original = Analyse.closeAnalyse
  let calls = 0
  Analyse.closeAnalyse = async () => { ++calls }
  try {
    await T.invoke('test:realKey', {key: 'w', cmd: true, modifiers: ['shift']})
    await T.wait(200)
    T.eq(calls, 0, '⌘ + Maj + w : rien')
    await T.invoke('test:realKey', {key: 'w', cmd: true})
    await T.until(() => calls == 1, 'fermeture demandée')
  } finally {
    Analyse.closeAnalyse = original
  }
})
