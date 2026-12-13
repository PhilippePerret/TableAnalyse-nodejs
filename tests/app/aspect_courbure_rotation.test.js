// « Aspect » : « Courbure » des segments au-dessus / en dessous (côté
// portée : bouts vers la portée, milieu à l'opposé) et « Rotation » de
// toute marque (0 à 180 degrés, 90 = droit), sous « Type de trait »
// (#371)
const { AObjet } = await T.imp('AObjet')
const { BorderEditor } = await T.imp('BorderEditor')
const { Stage } = await T.imp('Exporter')

const rows = () => [...document.querySelectorAll('#border_editor .rows > div.row:not(.buttons-row)')]
const lab = r => { const l = r.querySelector(':scope > label') ; return l ? l.textContent : '' }
const labels = () => rows().map(lab).filter(Boolean)
const row = name => rows().find(r => lab(r) == name)
// (textes, #390 : « Rotation » sur la ligne « Intensité »)
const inlineField = name => { const l = [...document.querySelectorAll('#border_editor label.inline-label')].find(l => l.textContent == name) ; return l && l.nextElementSibling.querySelector('input.range-value') }
const field = name => { const r = row(name) ; return r ? r.querySelector('input.range-value') : inlineField(name) }
const setRange = (name, v) => { const f = field(name) ; f.value = String(v) ; f.dispatchEvent(new Event('input')) }
const ok = () => document.querySelector('#border_editor .btn-default').click()
const cancel = () => document.querySelector('#border_editor .btn-close').click()
const angle = el => { const m = new DOMMatrix(getComputedStyle(el).transform) ; return Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI) }
const stage = async () => { const s = new Stage() ; await s.build() ; return s }

T.test('segment au-dessus : « Courbure » et « Rotation » sous « Traits »', async () => {
  const seg = await T.mark({type: 'seg', subtype: 'h-up', content: 'cresc', top: 500, left: 300})
  try {
    BorderEditor.open([seg])
    const l = labels()
    T.eq(l.slice(0, 4), ['Intensité', 'Traits', 'Courbure', 'Rotation'], 'ordre des rangées (épaisseur sur « Traits », #390)')
    T.eq(row('Rotation').querySelector('input.range-value').value, '0', 'rotation : 0 par défaut')
    T.eq(row('Courbure').querySelector('input.range-value').value, '0', 'courbure : 0 par défaut')
    T.includes(row('Rotation').textContent, 'degrés', 'unité « degrés »')
    T.no(row('Rotation').textContent.includes('°'), 'pas de « ° »')
    const rg = row('Rotation').querySelector('input[type="range"]')
    T.eq([rg.min, rg.max], ['-90', '90'], 'rotation : −90 à +90')
    BorderEditor.close()
  } finally { BorderEditor.close() ; AObjet.remove(seg) }
})

T.test('courbure : bouts vers la portée, milieu à l’opposé ; OK garde, Renoncer rend', async () => {
  const up = await T.mark({type: 'seg', subtype: 'h-up', content: '', top: 500, left: 300})
  const down = await T.mark({type: 'seg', subtype: 'h-down', content: '', top: 700, left: 300})
  try {
    BorderEditor.open([up])
    setRange('Courbure', 60)
    const cs = getComputedStyle(up.obj)
    T.ok(up.obj.classList.contains('curved'), 'aperçu : courbé')
    T.eq(cs.borderTopLeftRadius, '50% 60%', 'au-dessus : coins du haut arrondis (milieu vers le haut)')
    T.eq(cs.borderBottomLeftRadius, '0px', 'bas droit')
    cancel()
    T.no(up.obj.classList.contains('curved'), 'Renoncer : droit')
    T.no('curve' in up.data, 'Renoncer : rien gardé')
    BorderEditor.open([up]) ; setRange('Courbure', 60) ; ok()
    T.eq(up.data.curve, 60, 'OK : courbure gardée')
    T.eq(getComputedStyle(up.obj).borderTopRightRadius, '50% 60%', 'OK : courbé')
    BorderEditor.open([down]) ; setRange('Courbure', 40) ; ok()
    T.eq(getComputedStyle(down.obj).borderBottomLeftRadius, '50% 40%', 'en dessous : coins du bas arrondis (milieu vers le bas)')
    T.eq(getComputedStyle(down.obj).borderTopLeftRadius, '0px', 'haut droit')
    // « Valeur par défaut » : droit
    BorderEditor.open([up])
    ;[...document.querySelectorAll('#border_editor button')].find(b => b.textContent == 'Valeurs par défaut').click()
    ok()
    T.no('curve' in up.data, 'valeur par défaut : droit')
  } finally { BorderEditor.close() ; [up, down].forEach(m => AObjet.remove(m)) }
})

T.test('courbure seulement pour les segments au-dessus / en dessous', async () => {
  const v = await T.mark({type: 'seg', subtype: 'v-left', content: '', top: 500, left: 300})
  const mot = await T.mark({type: 'mot', content: 'M', top: 800, left: 300})
  const txt = await T.mark({type: 'txt', content: 'Texte', top: 1000, left: 300})
  try {
    for ( const m of [v, mot, txt] ) {
      BorderEditor.open([m])
      T.no(row('Courbure'), `${m.type} ${m.subtype || ''} : pas de « Courbure »`)
      T.ok(field('Rotation'), `${m.type} ${m.subtype || ''} : « Rotation »`)
      BorderEditor.close()
    }
  } finally { BorderEditor.close() ; [v, mot, txt].forEach(m => AObjet.remove(m)) }
})

T.test('rotation : positive penche à droite, négative à gauche, autour du centre ; gardée par OK', async () => {
  const txt = await T.mark({type: 'txt', content: 'Penché', top: 600, left: 400})
  const seg = await T.mark({type: 'seg', subtype: 'h-up', content: '', top: 900, left: 400})
  try {
    const c0 = (r => [r.left + r.width / 2, r.top + r.height / 2].map(Math.round))(txt.obj.getBoundingClientRect())
    BorderEditor.open([txt]) ; setRange('Rotation', 30)
    T.eq(angle(txt.obj), 30, 'aperçu : 30 = 30° dans le sens des aiguilles')
    const c1 = (r => [r.left + r.width / 2, r.top + r.height / 2].map(Math.round))(txt.obj.getBoundingClientRect())
    T.ok(Math.abs(c1[0] - c0[0]) <= 1 && Math.abs(c1[1] - c0[1]) <= 1, 'autour du centre')
    ok()
    T.eq(txt.data.rot, 30, 'OK : rotation gardée')
    BorderEditor.open([txt]) ; setRange('Rotation', -20)
    T.eq(angle(txt.obj), -20, 'négative : à gauche')
    cancel()
    BorderEditor.open([seg]) ; setRange('Rotation', -45) ; cancel()
    T.eq(getComputedStyle(seg.obj).transform, 'none', 'Renoncer : droit')
    T.no('rot' in seg.data, 'Renoncer : rien gardé')
    BorderEditor.open([txt]) ; setRange('Rotation', 0) ; ok()
    T.no('rot' in txt.data, '0 : rien enregistré')
    T.eq(getComputedStyle(txt.obj).transform, 'none', '0 : droit')
  } finally { BorderEditor.close() ; [txt, seg].forEach(m => AObjet.remove(m)) }
})

T.test('exports : segment courbé et marque tournée', async () => {
  const seg = await T.mark({type: 'seg', subtype: 'h-up', content: '', top: 600, left: 400})
  const txt = await T.mark({type: 'txt', content: 'Tourné', top: 900, left: 400})
  try {
    BorderEditor.open([seg]) ; setRange('Courbure', 50) ; ok()
    BorderEditor.open([txt]) ; setRange('Rotation', -45) ; ok()
    // PDF : copie de la table
    let s = await stage()
    const pdf = (await s.pdfData({width: 210, height: 297, margin: 10, slices: [[0, 2000]], scale: 0.2, x0: 0, contentW: 1000})).code_html
    T.ok(new RegExp(`id="${seg.obj.id}"[^>]*class="[^"]*curved|class="[^"]*curved[^"]*"[^>]*id="${seg.obj.id}"`).test(pdf), 'PDF : segment courbé')
    T.includes(pdf, 'rotate(-45deg)', 'PDF : marque tournée')
    s.remove()
    // SVG : arcs et rotation
    s = await stage()
    s.prepareForSvg() ; s.images = new Map()
    const segSvg = await s.svgOf(s.content.querySelector(`#${seg.obj.id}`))
    T.ok(/<path d="M [^"]*A [^"]*"/.test(segSvg), 'SVG : tracé avec arcs')
    T.no(/<line /.test(segSvg), 'SVG : pas de côtés droits séparés')
    const txtSvg = await s.svgOf(s.content.querySelector(`#${txt.obj.id}`))
    T.ok(/<g transform="translate\([^)]*\) matrix\(/.test(txtSvg), 'SVG : rotation')
    s.remove()
  } finally { BorderEditor.close() ; [seg, txt].forEach(m => AObjet.remove(m)) }
})

T.test('anciennes rotations (0 à 180, 90 = droit) converties : même aspect', async () => {
  const { AMark } = await T.imp('AMark')
  const d1 = {rotation: 60}, d2 = {rotation: 90}, d3 = {rotation: 135}
  ;[d1, d2, d3].forEach(d => AMark.migrateRotation(d))
  T.eq([d1.rot, 'rot' in d2, d3.rot], [30, false, -45], '60 → 30, 90 → rien, 135 → −45')
  T.no(['rotation' in d1, 'rotation' in d2, 'rotation' in d3].some(Boolean), 'ancienne clé retirée')
  const m = await T.mark({type: 'txt', content: 'Ancienne', top: 600, left: 400, rotation: 60})
  try {
    T.eq(angle(m.obj), 30, 'marque construite : 30° à droite, comme avant')
    T.eq(m.data.rot, 30, 'donnée convertie')
  } finally { AObjet.remove(m) }
})
