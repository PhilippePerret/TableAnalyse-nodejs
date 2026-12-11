// Lettre encerclée dans les textes : « (a) » → ⓐ, « (M) » → Ⓜ (#444)
const { AObjet } = await T.imp('AObjet')
const { circled, longMarkup } = await T.imp('AMark')

T.test('« (a) », « (m) », « (A) » : lettres encerclées, sur la ligne de base', async () => {
  T.eq(circled('(a) et (m)'), '<span class="circled">ⓐ</span> et <span class="circled">ⓜ</span>', 'minuscules')
  T.eq(circled('(A)'), '<span class="circled">Ⓐ</span>', 'majuscule')
  T.eq(circled('(ab) (1)'), '(ab) (1)', 'pas plus d’une lettre, pas de chiffre')
  const m = await T.mark({type: 'txt', subtype: 'size2', content: 'Thème (a), reprise (m)', top: 600, left: 300})
  try {
    const spans = m.contentSpan.querySelectorAll('span.circled')
    T.eq([...spans].map(s => s.textContent), ['ⓐ', 'ⓜ'], 'texte : lettres encerclées')
    T.eq(getComputedStyle(spans[0]).top, `${Math.round(parseFloat(getComputedStyle(spans[0]).fontSize) * 0.08 * 100) / 100}px`, 'abaissée sur la ligne de base')
  } finally { AObjet.remove(m) }
  T.includes(longMarkup('Voir (b).'), '<span class="circled">ⓑ</span>', 'texte long')
})

T.test('export : lettres encerclées dans le PDF (HTML de l’export)', async () => {
  const m = await T.mark({type: 'txt', subtype: 'size2', content: 'Repère (c)', top: 600, left: 300})
  try {
    const { Stage } = await T.imp('Exporter')
    const stage = new Stage()
    await stage.build()
    try {
      T.ok([...stage.content.querySelectorAll('span.circled')].some(s => s.textContent == 'ⓒ'), 'dans la copie exportée')
    } finally { stage.remove() }
  } finally { AObjet.remove(m) }
})
