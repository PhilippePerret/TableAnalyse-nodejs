// Taille personnalisée (#487) : choisie dans le menu du format, ou tapée
// dans la table des valeurs (vraies touches), gardée à l'export et à la
// réouverture du panneau
const { Exporter } = await T.imp('Exporter')
const P = () => document.querySelector('#export_panel')

const typeIn = async (input, text) => {
  const r = input.getBoundingClientRect()
  await T.invoke('test:realClick', {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)})
  input.select()
  await T.invoke('test:realType', {text})
  await T.invoke('test:realKey', {key: 'Return'})
}

T.test('taille personnalisée tapée (vraies touches), exportée, gardée', async () => {
  Exporter.remember({export_type: 'pdf', export_page_format: 'A4', export_page_orientation: 'portrait', export_document: 'normal'})
  Exporter.ask()
  try {
    P().querySelector('button.tab[data-tab="layout"]').click()
    await T.wait(100)
    const sch = Exporter.schema, fmt = P().querySelector('#export_format')
    await typeIn(sch.cells.width, '180')
    T.eq(sch.width, 180, `largeur tapée (${sch.cells.width.value})`)
    T.ok(P(), 'Entrée dans le champ : panneau toujours ouvert (pas d’export)')
    await typeIn(sch.cells.height, '250')
    T.eq(sch.height, 250, 'hauteur tapée')
    T.eq(fmt.value, 'custom', 'menu : taille personnalisée')
    const exp = Exporter.export
    let got
    Exporter.export = (format, opts) => { got = opts }
    try { P().querySelector('button.btn-default').click() } finally { Exporter.export = exp }
    T.eq([got.width, got.height], [180, 250], 'export à la taille personnalisée')
  } finally { P() && P().remove() ; Exporter.panel = null }
  Exporter.ask()
  try {
    T.eq(P().querySelector('#export_format').value, 'custom', 'réouverture : taille personnalisée')
    T.eq([Exporter.schema.width, Exporter.schema.height], [180, 250], 'réouverture : même taille')
  } finally { P() && P().remove() ; Exporter.panel = null ; Exporter.remember({export_page_format: 'A4'}) }
})
