// Renversements sur la table et à l'export (#525, #526)
const { AObjet } = await T.imp('AObjet')
const { Stage } = await T.imp('Exporter')

T.test('harmonie « I** » et accord « C7*** » : astérisques sous l’accord, table et export', async () => {
  const h = await T.mark({type: 'har', content: 'I**', top: 600, left: 300})
  const a = await T.mark({type: 'acc', content: 'C7***', top: 600, left: 600})
  try {
    T.eq(h.contentSpan.querySelector('span.inv-stars').textContent, '**', 'I** : deux astérisques')
    T.eq(h.contentSpan.textContent, 'I**', 'I** : jamais quarte et sixte (texte inchangé)')
    T.eq(a.contentSpan.querySelector('span.inv-stars').textContent, '***', 'C7*** : trois astérisques')
    T.ok(a.contentSpan.textContent.includes('7'), 'C7*** : « 7 » gardé')
    const s = a.contentSpan.querySelector('span.inv-stars').getBoundingClientRect(), c = a.contentSpan.querySelector('span.inv-head').getBoundingClientRect()
    T.ok(s.top > c.top + c.height / 2, 'astérisques sous l’accord')
    const stage = new Stage() ; await stage.build()
    try { T.ok(stage.content.querySelector(`#${a.obj.id} span.inv-stars`), 'export : astérisques') } finally { stage.remove() }
  } finally { [h, a].forEach(m => AObjet.remove(m)) }
})
