// « Options › Afficher le nom des portions » et « Forme › Voir la forme » :
// grisés sans borne de forme dans l'analyse (#373)
const { AObjet } = await T.imp('AObjet')
const { Forme } = await T.imp('Forme')

const option = () => document.querySelector('#options_tool option[value="toggleFormNames"]')
const appItem = async () => {
  const tree = await T.invoke('test:appMenuTree')
  const find = items => { for ( const i of items ) { if ( i.label == 'Voir la forme' ) return i ; const f = i.submenu && find(i.submenu) ; if ( f ) return f } }
  return find(tree)
}
const sync = async () => { await T.wait(450) }

T.test('libellé « Afficher le nom des portions »', async () => {
  T.eq(option().textContent.trim(), 'Afficher le nom des portions', 'libellé')
})

T.test('sans borne : grisés ; avec une borne : accessibles ; cadre seul : grisés', async () => {
  const bornes = AObjet.items.filter(ao => ao.isBorne)
  bornes.forEach(m => AObjet.remove(m))
  let cadre, borne
  try {
    await sync()
    T.ok(option().disabled, 'aucune borne : « Afficher le nom des portions » grisé')
    T.eq((await appItem()).enabled, false, 'aucune borne : « Voir la forme » grisé')
    cadre = await T.mark({type: 'frm', subtype: 'prt', content: 'Cadre', top: 1500, left: 600})
    await sync()
    T.ok(cadre.isFormeCadre && option().disabled, 'cadre de forme seul : grisé')
    borne = await T.mark({type: 'frm', subtype: 'fpar', content: 'Partie', top: 1600, left: 600})
    await sync()
    T.ok(borne.isBorne, 'borne créée')
    T.no(option().disabled, 'borne : « Afficher le nom des portions » accessible')
    T.eq((await appItem()).enabled, true, 'borne : « Voir la forme » accessible')
    AObjet.remove(borne) ; borne = null
    await sync()
    T.ok(option().disabled, 'borne supprimée : de nouveau grisé')
    T.eq((await appItem()).enabled, false, 'borne supprimée : « Voir la forme » grisé')
  } finally {
    ;[cadre, borne].forEach(m => m && AObjet.get(m.id) && AObjet.remove(m))
  }
})
