// Première version exportée : « -v1 » dans son nom (#455)
const { Analyse } = await T.imp('Analyse')

T.test('exports successifs : -v1, puis -v2', async () => {
  const before = new Set(((await T.listFiles('export')) || []).filter(f => f.endsWith('.html')))
  await Analyse.exportCurrentToHtml()
  await Analyse.exportCurrentToHtml()
  const made = ((await T.listFiles('export')) || []).filter(f => f.endsWith('.html') && !before.has(f)).sort()
  T.eq(made.length, 2, 'deux fichiers')
  T.ok(made.some(f => /-v1\.html$/.test(f)), `première version : -v1 (${made.join(', ')})`)
  T.ok(made.every(f => /-v\d+\.html$/.test(f)), 'toutes numérotées')
})
