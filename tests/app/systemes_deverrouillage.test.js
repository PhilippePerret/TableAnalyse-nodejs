// Déverrouillage des systèmes : aucun panneau de message, même la
// première fois (#359)
const { OptionsTool } = await T.imp('MenuOptions')
const { Systeme } = await T.imp('Systeme')

const { message } = await T.imp('lib/Message')
const messageShown = () => {
  const p = document.querySelector('#message')
  return !!(p && !p.classList.contains('hidden'))
}

T.test('contrôle : un message est bien détecté', async () => {
  message('essai')
  T.ok(messageShown(), 'message affiché')
  document.querySelector('#message').click()
  T.no(messageShown(), 'message fermé')
})

T.test('déverrouiller les systèmes (menu Options) : pas de message (#359)', async () => {
  for ( let i = 0 ; i < 2 ; ++i ) {
    Systeme.toggleLock(null, true)
    T.ok(Systeme.all.every(s => s.isLocked), `verrouillés (${i + 1})`)
    OptionsTool.onActivate_toggleLockSystems()
    T.ok(Systeme.all.every(s => !s.isLocked), `déverrouillés (${i + 1})`)
    await T.wait(100)
    T.no(messageShown(), `aucun message (${i + 1})`)
  }
  Systeme.toggleLock(null, true)
})
