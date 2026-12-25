// Système d'une marque (lignes des numéros de mesure, #285) : toujours
// d'après la position actuelle des systèmes et de leur ligne des numéros,
// jamais celle d'avant (chargement, déplacement d'un système, distance de
// la numérotation changée)
const { Systeme } = await T.imp('Systeme')
const { AObjet } = await T.imp('AObjet')

T.test('système d’une marque : recalculé quand la ligne des numéros bouge', async () => {
  T.ok(Systeme.hasMeasureLine, 'analyse avec ligne des numéros')
  const s2 = Systeme.all[1], s3 = Systeme.all[2]
  const h = s2.obj.offsetHeight
  const lnm = s2.top + h + s2.measureOffset
  const m = await T.mark({type: 'har', content: 'IV', top: Math.round(s2.top + h + 20), left: 400})
  const saved = s2.data.measure_offset
  try {
    T.ok(m.top < lnm, 'marque au-dessus de la ligne des numéros du système 2')
    T.eq(Systeme.all.indexOf(m.system), 1, 'système 2')
    // Ligne des numéros remontée au-dessus de la marque
    s2.data.measure_offset = 5
    T.eq(Systeme.all.indexOf(m.system), 2, 'ligne remontée : système 3')
    s2.data.measure_offset = saved
    if ( null == saved ) delete s2.data.measure_offset
    T.eq(Systeme.all.indexOf(m.system), 1, 'ligne redescendue : système 2')
    T.ok(s2.objets.includes(m) && !s3.objets.includes(m), 'dans les objets du système 2 seulement')
  } finally { AObjet.remove(m) }
})
