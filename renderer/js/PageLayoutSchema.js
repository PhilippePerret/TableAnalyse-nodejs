/**
 * PageLayoutSchema
 * ----------------
 * Schéma de la page d'export (onglet « Disposition » du panneau d'export,
 * #476) : page (deux en double page) aux vraies proportions, avec à
 * droite la table des valeurs (modifiables), la couverture et le style
 * des textes de l'entête et du pied de page.
 *
 *  - Marges : réglées en faisant glisser leurs lignes (Alt : réglage fin,
 *    dixième de mm) ou dans la table.
 *  - Entête et pied de page : DANS les marges haute et basse, seulement
 *    déplacés (hauteur : une ligne de leur plus grand texte) ; trois
 *    portions chacun (lettres A B C au-dessus, D E F au-dessous ; double
 *    page : G… page gauche, D… page droite), textes tapés dans la bande.
 *    Portion vide : sans présence.
 *  - Bords : entête et pied jamais hors de leur marge (bord à bord).
 *  - Limites KDP (pointillés rouges) : toujours dessinées, contraintes
 *    seulement en type « Normal (type KDP) » (+kdp+).
 *  - Largeur et hauteur modifiées dans la table : taille personnalisée
 *    (+onCustom+).
 *
 * Valeurs en mm. Bandes et textes à leur taille réelle ; texte en cours
 * de saisie : grossi (9 pt → 13 px), lisible.
 *
 *    const s = new PageLayoutSchema({width, height, double, unit, margins,
 *                header, footer, styles, kdp, pageCount, labels,
 *                onChange, onCustom, onSelect, onRefresh})
 *    panel.appendChild(s.obj)
 *
 * margins {top, bottom, left, right} (double page : left = intérieure,
 * right = extérieure) ; header/footer {offset (distance au bord de la
 * page), recto: [g, c, d], verso: [g, c, d]} ; styles {header|footer:
 * {recto|verso: [{font, size (pt), style: ['italic', 'bold',
 * 'underline'], color}×3]}}
 */
const NS = 'http://www.w3.org/2000/svg'
// Case des pages (px) ; place des lettres au-dessus et au-dessous
const PW_AREA = 840, PH_AREA = 620, PAD_T = 18, PAD_B = 18
const W_TOTAL = PW_AREA, H_TOTAL = PAD_T + PH_AREA + PAD_B
// Texte des bandes : lisible (9 pt → 13 px), bande à sa hauteur
const PX_PER_PT = 13 / 9
const MIN_CONTENT = 10, HANDLE = 8, GAP_LETTER = 5, HIT = 10
export const UNIT_MM = {mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6}
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
const ZONES = ['header', 'footer']

/**
 * Limites KDP (sans fond perdu ; sources KDP : help topics GVBQ3CMEQW3W2VL6,
 * G201953020) : extérieur, haut et bas 0,25 in ; petit fond (intérieur)
 * selon le nombre de pages ; + 1/72 in de sécurité (rejets KDP réels
 * pile sur la limite)
 */
const IN = 25.4, KDP_SAFETY = IN / 72
export const KDP_OUT = 0.25 * IN + KDP_SAFETY
const KDP_GUTTER = [[150, 0.375], [300, 0.5], [500, 0.625], [700, 0.75], [Infinity, 0.875]]
export const kdpGutter = pages => KDP_GUTTER.find(([max]) => (pages || 0) <= max)[1] * IN + KDP_SAFETY
// Épaisseur du dos (in par page, papier blanc)
const SPINE_PER_PAGE = 0.002252 * IN

// Hauteur (mm) d'une ligne de texte de style +st+ (interligne 1,2)
export const lineHeightMm = st => st.size * 1.2 * 25.4 / 72
export const DEFAULT_HF_STYLE = {font: 'Georgia', size: 9, style: [], color: '#333333'}

function el(tag, attrs = {}){ const e = document.createElement(tag) ; Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)) ; return e }
function svgEl(tag, attrs = {}){ const e = document.createElementNS(NS, tag) ; Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, String(v))) ; return e }
const copy = o => JSON.parse(JSON.stringify(o))

export class PageLayoutSchema {

  constructor(o){
    Object.assign(this, {unit: 'mm', kdp: false, pageCount: null, labels: {}}, o)
    this.sel = this.sel || {zone: 'header', side: this.double ? 'verso' : 'recto', i: 0}
    this.obj = el('DIV', {class: 'pls'})
    this.area = el('DIV', {class: 'pls-area', style: `width:${W_TOTAL}px;height:${H_TOTAL}px;`})
    this.svg = svgEl('svg', {width: W_TOTAL, height: H_TOTAL, class: 'pls-svg'})
    this.layer = el('DIV', {class: 'pls-layer'})
    this.area.append(this.svg, this.layer)
    this.side = el('DIV', {class: 'pls-side'})
    this.values = el('DIV', {class: 'pls-values'})
    this.table = el('TABLE', {class: 'pls-table'})
    this.values.appendChild(this.table)
    this.buildBook()
    this.side.appendChild(this.values)
    this.obj.append(this.area, this.side)
    this.updateHeights()
    this.build()
    // (entête et pied dans leur marge, bord à bord)
    ZONES.forEach(z => this[z].offset = Math.max(0, Math.min(this[z].offset, Math.round((this.margins[z == 'header' ? 'top' : 'bottom'] - this.bandMm(z)) * 10) / 10)))
    this.draw()
  }

  get n(){ return this.double ? 2 : 1 }
  get scale(){ return Math.min(PH_AREA / this.height, PW_AREA / (this.n * this.width)) }
  get ox0(){ return (PW_AREA - this.n * this.width * this.scale) / 2 }
  get oy0(){ return PAD_T + (PH_AREA - this.height * this.scale) / 2 }
  sides(){ return this.double ? ['verso', 'recto'] : ['recto'] }
  sideOf(p){ return this.double && p == 0 ? 'verso' : 'recto' }

  // Réglages courants (mm)
  get values_(){
    return {width: this.width, height: this.height, double: this.double, margins: copy(this.margins), header: copy(this.header), footer: copy(this.footer), styles: copy(this.styles)}
  }

  // Changement de page (format, orientation, double page)
  setPage({width, height, double}){
    undefined !== width && (this.width = width)
    undefined !== height && (this.height = height)
    if ( undefined !== double ) {
      this.double = double
      if ( !double ) this.sel.side = 'recto'
    }
    this.updateHeights()
    this.build()
    this.changed()
  }

  setUnit(unit){ UNIT_MM[unit] && (this.unit = unit) ; this.drawValues() }
  setKdp(on){ this.kdp = !!on ; this.draw() }
  setPageCount(n){ this.pageCount = n ; this.draw() }

  /* --- Construction --- */

  build(){
    this.layer.innerHTML = ''
    this.inputs = [] ; this.handles = []
    for ( let p = 0 ; p < this.n ; p++ ) {
      const side = this.sideOf(p)
      ZONES.forEach(zone => [0, 1, 2].forEach(i => {
        const input = el('INPUT', {type: 'text', class: `pls-input pls-${zone}-${side}-${i}`, spellcheck: 'false'})
        input.value = this[zone][side][i] || ''
        input.style.textAlign = ['left', 'center', 'right'][i]
        input.addEventListener('input', () => { this[zone][side][i] = input.value ; this.draw() ; this.changed() })
        input.addEventListener('pointerdown', e => this.onBandDown(e, zone, input))
        // (texte en cours de saisie : grossi, lisible ; sinon taille réelle)
        input.addEventListener('focus', () => { this.editing = input ; this.select({zone, side, i}) })
        input.addEventListener('blur', () => { this.editing === input && (this.editing = null) ; this.draw() })
        this.inputs.push({input, page: p, zone, side, i})
        this.layer.appendChild(input)
      }))
      // Lignes des marges : poignées
      const mir = this.double && p == 0
      ;[{key: 'top', dir: 'h'}, {key: 'bottom', dir: 'h'}, {key: mir ? 'right' : 'left', dir: 'v'}, {key: mir ? 'left' : 'right', dir: 'v'}].forEach(({key, dir}) => {
        const h = el('DIV', {class: `pls-handle pls-handle-${dir} pls-handle-${key}`})
        h.addEventListener('pointerdown', e => this.onDown(e, key, dir, p, h))
        this.handles.push({h, key, dir, page: p})
        this.layer.appendChild(h)
      })
    }
    this.buildTable()
    this.draw()
  }

  // Table des valeurs : « Largeur », « Hauteur », « Marge » une seule
  // fois (trois colonnes) ; valeurs internes calculées
  buildTable(){
    const L = this.labels
    this.table.innerHTML = ''
    this.cells = {}
    const rows = [
        ['width', L.total, false, L.width, 2], ['width_in', L.inner_size, true, '']
      , ['height', L.total, false, L.height, 2], ['height_in', L.inner_size, true, '']
      , ['top', L.top, false, L.margin, 4], ['bottom', L.bottom, false, '']
      , ['left', this.double ? L.inner : L.left, false, ''], ['right', this.double ? L.outer : L.right, false, '']
      , ['header_offset', L.header], ['footer_offset', L.footer]
    ]
    rows.forEach(([k, name, computed, group, span]) => {
      const c = computed
        ? el('SPAN', {class: `pls-computed pls-val-${k}`})
        : el('INPUT', {type: 'text', class: `pls-val pls-val-${k}`, spellcheck: 'false', 'data-enter': 'field'})
      if ( !computed ) {
        c.addEventListener('change', () => this.setValue(k, c.value))
        c.addEventListener('keydown', e => e.key == 'Enter' && c.blur())
      }
      this.cells[k] = c
      const tr = el('TR', {class: `pls-row-${k}`})
      if ( span ) { const g = el('TD', {class: 'pls-name pls-group', rowspan: String(span)}) ; g.textContent = group ; tr.appendChild(g) }
      const td1 = el('TD', undefined === group ? {class: 'pls-name', colspan: '2'} : {class: 'pls-name'})
      td1.textContent = name
      const td2 = el('TD', {class: 'pls-value'}) ; td2.appendChild(c)
      tr.append(td1, td2, el('TD', {class: 'pls-unit-cell'}))
      this.table.appendChild(tr)
    })
  }

  // Couverture : nombre de pages de l'export et dimensions (sans fond
  // perdu) ; ↻ : nombre de pages recalculé (+onRefresh+)
  buildBook(){
    const L = this.labels
    this.book = el('TABLE', {class: 'pls-table pls-book'})
    const tr = (name, cls) => { const r = el('TR') ; const a = el('TD', {class: 'pls-name'}) ; a.textContent = name ; r.append(a, el('TD', {class: `pls-value ${cls}`})) ; return r }
    this.book.append(tr(L.pages_count, 'pls-pages'), tr(L.dimensions, 'pls-cover'))
    this.refresh = el('BUTTON', {type: 'button', class: 'pls-refresh', title: L.refresh || ''})
    this.refresh.textContent = '↻'
    this.refresh.addEventListener('click', (e) => { e.stopPropagation() ; this.onRefresh && this.onRefresh() })
    const cap = el('DIV', {class: 'pls-group-label'}) ; cap.textContent = L.cover
    const row = el('DIV', {class: 'pls-book-row'}) ; row.append(this.book, this.refresh)
    const wrap = el('DIV', {class: 'pls-book-wrap'}) ; wrap.append(cap, row)
    this.values.appendChild(wrap)
  }

  refreshTexts(){ this.inputs.forEach(o => o.input !== document.activeElement && (o.input.value = this[o.zone][o.side][o.i] || '')) }

  /* --- Styles des portions --- */

  // Hauteur affichée (px) et réelle (mm) d'une bande : son plus grand texte
  zoneMm(zone){ return Math.max(...this.sides().flatMap(sd => this.styles[zone][sd].map(st => lineHeightMm(st)))) }
  // Hauteur (mm) de la bande : réelle (bords qui se touchent = limite)
  bandMm(zone){ return this.zoneMm(zone) }
  updateHeights(){ ZONES.forEach(z => this[z].height = Math.round(this.zoneMm(z) * 100) / 100) }

  select(sel){ this.sel = sel ; this.draw() ; this.onSelect && this.onSelect(sel) }
  allPortions(){ return ZONES.flatMap(zone => this.sides().flatMap(side => [0, 1, 2].map(i => ({zone, side, i})))) }
  styleOf({zone, side, i}){ return this.styles[zone][side][i] }

  /**
   * Style +st+ donné aux portions +targets+ ; refusé (false) si l'entête
   * ou le pied ne tient plus dans sa marge
   */
  setStyle(targets, st){
    const before = JSON.stringify([this.styles, this.header, this.footer])
    const old = this.violations()
    targets.forEach(({zone, side, i}) => this.styles[zone][side][i] = copy(st))
    this.updateHeights()
    const m = this.margins
    this.header.offset = Math.min(this.header.offset, Math.max(0, m.top - this.bandMm('header')))
    this.footer.offset = Math.min(this.footer.offset, Math.max(0, m.bottom - this.bandMm('footer')))
    if ( this.violations().some((v, i) => v >= .01 && v > old[i] + .001) ) {
      const [s0, h0, f0] = JSON.parse(before)
      this.styles = s0 ; Object.assign(this.header, h0) ; Object.assign(this.footer, f0)
      this.draw()
      return false
    }
    this.draw() ; this.changed()
    return true
  }

  /* --- Dessin --- */

  sideMargins(p){ const m = this.margins ; return this.double && p == 0 ? {left: m.right, right: m.left} : {left: m.left, right: m.right} }

  posOf(key, p){
    const m = this.margins, W = this.width, {left, right} = this.sideMargins(p)
    return {top: m.top, bottom: this.height - m.bottom, left: this.double && p == 0 ? W - right : left, right: this.double && p == 0 ? left : W - right}[key]
  }

  draw(){
    const s = this.scale, pw = this.width * s, ph = this.height * s, svg = this.svg, W = this.width, H = this.height
    const m = this.margins, h = this.header, f = this.footer, oy = this.oy0
    svg.innerHTML = ''
    for ( let p = 0 ; p < this.n ; p++ ) {
      const ox = this.ox0 + p * pw, side = this.sideOf(p)
      const X = v => ox + v * s, Y = v => oy + v * s
      const {left, right} = this.sideMargins(p)
      svg.appendChild(svgEl('rect', {x: ox + .5, y: oy + .5, width: pw - 1, height: ph - 1, class: 'pls-page'}))
      const x0 = X(left), x1 = X(W - right)
      svg.appendChild(svgEl('rect', {x: x0, y: Y(m.top), width: x1 - x0, height: Math.max(0, (H - m.top - m.bottom) * s), class: 'pls-content'}))
      // Limites KDP / impression
      const g = kdpGutter(this.pageCount), mirror = this.double && p == 0
      const kl = this.double ? (mirror ? KDP_OUT : g) : KDP_OUT, kr = mirror ? g : KDP_OUT
      svg.appendChild(svgEl('rect', {x: X(kl), y: Y(KDP_OUT), width: (W - kl - kr) * s, height: (H - 2 * KDP_OUT) * s, class: 'pls-kdp'}))
      // Marges
      ;[m.top, H - m.bottom].forEach(v => svg.appendChild(svgEl('line', {x1: ox, x2: ox + pw, y1: Y(v), y2: Y(v), class: 'pls-line'})))
      ;[left, W - right].forEach(v => svg.appendChild(svgEl('line', {x1: X(v), x2: X(v), y1: oy, y2: oy + ph, class: 'pls-line'})))
      // Entête et pied : bandes dans les marges, une par portion
      // (à leur taille réelle)
      const hp = this.zoneMm('header') * s, fp = this.zoneMm('footer') * s
      const bands = {header: [Y(h.offset), hp], footer: [Y(H - f.offset) - fp, fp]}
      Object.entries(bands).forEach(([zone, [y, bh]]) => [0, 1, 2].forEach(i => {
        svg.appendChild(svgEl('rect', {x: x0 + (x1 - x0) * i / 3, y, width: (x1 - x0) / 3, height: bh, class: `pls-band${this[zone][side][i] ? '' : ' empty'}`}))
      }))
      // Lettres des portions, hors de la page
      const pre = this.double ? (p == 0 ? 'G' : 'D') : ''
      ;[0, 1, 2].forEach(i => {
        const cx = x0 + (x1 - x0) * (i + .5) / 3
        ;[[pre + LETTERS[i], oy - GAP_LETTER], [pre + LETTERS[i + 3], oy + ph + 14]].forEach(([tx, y]) => {
          const e = svgEl('text', {x: cx, y, class: 'pls-letter', 'text-anchor': 'middle'}) ; e.textContent = tx ; svg.appendChild(e)
        })
      })
      this.inputs.filter(o => o.page == p).forEach(({input, zone, i}) => {
        const [zy, zh] = bands[zone], w = (x1 - x0) / 3
        const st = this.styles[zone][side][i]
        // Taille réelle (texte à l'échelle) ; en saisie : grossi (9 pt →
        // 13 px), centré sur sa bande. Zone de saisie jamais plus basse
        // que HIT (prise à la souris), centrée sur la bande.
        const editing = this.editing === input
        const fpx = editing ? st.size * PX_PER_PT : st.size * 25.4 / 72 * s
        const ih = editing ? fpx * 1.25 : Math.max(zh, HIT)
        Object.assign(input.style, {left: `${x0 + i * w}px`, top: `${zy + (zh - ih) / 2}px`, width: `${w}px`, height: `${ih}px`, lineHeight: `${ih}px`, zIndex: editing ? '3' : ''
          , fontFamily: st.font, fontSize: `${fpx}px`, fontStyle: st.style.includes('italic') ? 'italic' : 'normal'
          , fontWeight: st.style.includes('bold') ? 'bold' : 'normal', textDecoration: st.style.includes('underline') ? 'underline' : 'none', color: st.color})
        input.classList.toggle('pls-sel', this.sel.zone == zone && this.sel.side == side && this.sel.i == i)
      })
      this.handles.filter(o => o.page == p).forEach(({h: hd, key, dir}) => {
        const v = this.posOf(key, p)
        if ( dir == 'h' ) Object.assign(hd.style, {left: `${ox}px`, width: `${pw}px`, top: `${Y(v) - HANDLE / 2}px`, height: `${HANDLE}px`})
        else Object.assign(hd.style, {top: `${oy}px`, height: `${ph}px`, left: `${X(v) - HANDLE / 2}px`, width: `${HANDLE}px`})
        hd.classList.toggle('active', !!this.drag && this.drag.key == key)
      })
    }
    this.drawValues()
    // (table, couverture : en haut de la page ; style : en bas)
    this.values.style.paddingTop = `${oy}px`
    this.side.style.paddingBottom = `${H_TOTAL - (oy + ph)}px`
  }

  drawValues(){
    Object.entries(this.cells || {}).forEach(([k, c]) => {
      if ( c === document.activeElement ) return
      const v = this.fmt(this.valueOf(k))
      c.tagName == 'SPAN' ? c.textContent = v : c.value = v
    })
    this.table.querySelectorAll('td.pls-unit-cell').forEach(td => td.textContent = this.labels.unit ? this.labels.unit(this.unit) : this.unit)
    const pages = this.pageCount
    this.book.querySelector('td.pls-pages').textContent = pages ? String(pages) : '…'
    this.book.querySelector('td.pls-cover').textContent = pages
      ? `${this.fmt(2 * this.width + pages * SPINE_PER_PAGE)} × ${this.fmt(this.height)} ${this.labels.unit ? this.labels.unit(this.unit) : this.unit}`
      : '…'
  }

  valueOf(k){
    const m = this.margins
    return {width: this.width, height: this.height, width_in: this.width - m.left - m.right, height_in: this.height - m.top - m.bottom
      , top: m.top, bottom: m.bottom, left: m.left, right: m.right, header_offset: this.header.offset, footer_offset: this.footer.offset}[k]
  }

  fmt(mm){
    const d = this.unit == 'mm' || this.unit == 'pt' ? 1 : 2
    return (mm / UNIT_MM[this.unit]).toFixed(d).replace('.', this.labels.decimal || ',')
  }

  /* --- Modifications --- */

  // Valeur +k+ tapée dans la table (unité courante)
  setValue(k, txt){
    const v = Number(String(txt).replace(',', '.'))
    if ( isNaN(v) || v < 0 || '' === String(txt).trim() ) return this.drawValues()
    const mm = Math.round(v * UNIT_MM[this.unit] * 100) / 100
    const before = this.snapshot()
    if ( k == 'width' || k == 'height' ) this[k] = mm
    else if ( k == 'header_offset' ) this.header.offset = mm
    else if ( k == 'footer_offset' ) this.footer.offset = mm
    else this.margins[k] = mm
    if ( !this.valid(before) ) { this.restore(before) ; return this.drawValues() }
    if ( k == 'width' || k == 'height' ) this.onCustom && this.onCustom(this.width, this.height)
    this.build()
    this.changed()
  }

  snapshot(){ return JSON.stringify([this.width, this.height, this.margins, this.header, this.footer]) }
  restore(snap){
    const [w, h, m, hd, ft] = JSON.parse(snap)
    this.width = w ; this.height = h
    Object.assign(this.margins, m) ; Object.assign(this.header, hd) ; Object.assign(this.footer, ft)
  }

  /**
   * Dépassements des règles (mm, 0 : respectée) : rien de négatif,
   * contenu jamais plus petit que MIN_CONTENT, entête et pied dans leur
   * marge (bord à bord) ; type KDP : limites KDP
   */
  violations(){
    const m = this.margins, h = this.header, f = this.footer, over = v => Math.max(0, v)
    const res = [m.top, m.bottom, m.left, m.right, h.offset, f.offset].map(v => over(-v))
    res.push(over(h.offset + this.bandMm('header') - m.top), over(f.offset + this.bandMm('footer') - m.bottom))
    res.push(over(MIN_CONTENT - (this.height - m.top - m.bottom)), over(MIN_CONTENT - (this.width - m.left - m.right)))
    if ( this.kdp ) {
      const g = kdpGutter(this.pageCount)
      res.push(...[[m.top, KDP_OUT], [m.bottom, KDP_OUT], [m.left, this.double ? g : KDP_OUT], [m.right, KDP_OUT], [h.offset, KDP_OUT], [f.offset, KDP_OUT]].map(([v, lim]) => over(lim - v)))
    }
    return res
  }

  /**
   * Réglages valides : aucune règle dépassée, ou (+before+ : état d'avant
   * le changement) aucun dépassement aggravé
   */
  valid(before){
    const now = this.violations()
    if ( !before ) return now.every(v => v < .01)
    const cur = this.snapshot()
    this.restore(before)
    const old = this.violations()
    this.restore(cur)
    return now.every((v, i) => v < .01 || v <= old[i] + .001)
  }

  /* --- Glissements --- */

  onDown(e, key, dir, page, hd){
    e.preventDefault()
    hd.setPointerCapture(e.pointerId)
    this.drag = {key, dir, page, last: dir == 'h' ? e.clientY : e.clientX, acc: 0}
    const move = ev => this.onMove(ev)
    const up = () => { hd.removeEventListener('pointermove', move) ; hd.removeEventListener('pointerup', up) ; this.drag = null ; this.draw() }
    hd.addEventListener('pointermove', move)
    hd.addEventListener('pointerup', up)
    this.draw()
  }

  // Entête / pied : déplacés en faisant glisser une portion (clic sans
  // glisser : saisie du texte)
  onBandDown(e, zone, input){
    if ( document.activeElement === input ) return
    e.preventDefault()
    input.setPointerCapture(e.pointerId)
    const y0 = e.clientY ; let moved = false
    this.drag = {key: `${zone}_move`, dir: 'h', last: e.clientY, acc: 0}
    const move = ev => { if ( !moved && Math.abs(ev.clientY - y0) < 3 ) return ; moved = true ; this.onMove(ev) }
    const up = () => { input.removeEventListener('pointermove', move) ; input.removeEventListener('pointerup', up) ; this.drag = null ; moved ? this.draw() : input.focus() }
    input.addEventListener('pointermove', move)
    input.addEventListener('pointerup', up)
  }

  onMove(e){
    const d = this.drag, cur = d.dir == 'h' ? e.clientY : e.clientX, fine = e.altKey
    // (zoom de l'interface)
    const r = this.svg.getBoundingClientRect(), z = r.width / W_TOTAL || 1
    d.acc += (cur - d.last) / z / this.scale / (fine ? 10 : 1)
    d.last = cur
    const step = fine ? .1 : 1, steps = Math.trunc(d.acc / step)
    if ( !steps ) return
    d.acc -= steps * step
    this.moveLine(d.key, steps * step, d.page)
    this.draw()
    this.changed()
  }

  moveLine(key, dmm, page){
    const m = this.margins, h = this.header, f = this.footer, r = v => Math.round(v * 10) / 10
    const mir = this.double && page == 0
    const before = this.snapshot()
    switch(key){
      case 'top':         m.top = r(m.top + dmm) ; break
      case 'bottom':      m.bottom = r(m.bottom - dmm) ; break
      case 'left':        m.left = r(m.left + (mir ? -dmm : dmm)) ; break
      case 'right':       m.right = r(m.right + (mir ? dmm : -dmm)) ; break
      case 'header_move': h.offset = r(h.offset + dmm) ; break
      case 'footer_move': f.offset = r(f.offset - dmm) ; break
    }
    this.valid(before) || this.restore(before)
  }

  changed(){ this.onChange && this.onChange(this.values_) }
}
