// Noms des menus (#479, #480) : « Marques » (et non « Marque ») ;
// « Forme > Types de marques » (et non « Type de marques »)
T.test('menus « Marques » et « Forme > Types de marques »', async () => {
  const top = await T.invoke('test:appMenuLabels', {path: []})
  T.ok(top.includes('Marques') && !top.includes('Marque'), `menu « Marques » (${top.join(', ')})`)
  const forme = await T.invoke('test:appMenuLabels', {path: ['Forme']})
  T.ok(forme.includes('Types de marques') && !forme.includes('Type de marques'), '« Forme > Types de marques »')
})
