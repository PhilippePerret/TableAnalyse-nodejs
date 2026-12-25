/**
 * Liste des marques (#428)
 * ------------------------
 * Tiroir sur le bord droit de la fenêtre, sur toute sa hauteur (sous la
 * bande du titre).
 * Toutes les marques de l'analyse, par système, par rangées (de haut en
 * bas, chaque rangée de gauche à droite) ;
 * marques dans la surface d'un cadre (ou d'une marque plus grande) juste
 * sous lui (cf. orderBySurface, #536). Menu « Marque > Liste des
 * marques… ».
 *
 *  - clic : la marque est sélectionnée et amenée dans la fenêtre ;
 *  - Alt + clic : ajoutée à la sélection (ou retirée), seule même si elle
 *    est groupée (#541) ; groupée, d'autres marques de son groupe
 *    sélectionnées : elle seule du groupe reste sélectionnée (#545) ;
 *  - clic sur une marque de la table (verrouillée comprise) : sa ligne
 *    amenée dans la liste (#543) ;
 *  - Maj + clic : sélection de la dernière marque sélectionnée jusqu'à
 *    celle-ci ;
 *  - Backspace / Delete : suppression de la sélection (comportement
 *    normal) ;
 *  - filtre par type (menu natif ; Maj : types cumulés, #475) ;
 *  - pictos de chaque ligne : afficher, modifier, aspect, verrou,
 *    suppression.
 */
import { DCreate, listen } from './dom.js'
import { AObjet } from './AObjet.js'
import { Forme } from './Forme.js'
import { Systeme } from './Systeme.js'
import { AMARQUES_TYPES } from './Constants.js'
import { BorderEditor } from './BorderEditor.js'
import { addPanelHead } from './Panneau.js'
import { draggable } from './lib/interact.js'
import { topInset, uiZoom } from './handies.js'
import { setModified } from './Current.js'
import { on } from './events.js'
import { invoke } from './api.js'
import { t } from './i18n.js'

const T = (k, p) => t(`ui.marks_list.${k}`, p)

/**
 * Marques d'un système dans l'ordre de la liste (#536) : par rangées,
 * comme on lit (rangée = marques dont les centres sont à moins de
 * ROW_GAP px de hauteur l'un de l'autre, de proche en proche), rangées de
 * haut en bas, marques de gauche à droite dans chaque rangée ; toute
 * marque dont le centre est dans la surface d'une marque plus grande (un
 * cadre…) listée juste sous la plus petite de celles-ci, dans le même
 * ordre ; marque de forme : classée par son left seul (cf. byRows)
 */
const ROW_GAP = 40
const rectsOf = marks => new Map(marks.map(m => {
  const r = m.obj.getBoundingClientRect()
  return [m, {x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2, area: r.width * r.height}]
}))
// Marques qui englobent (cadres, motifs, cercles) : jamais les accords,
// modulations… dont le trait de prolongation dessine un grand rectangle
const CONTAINER_TYPES = ['bbx', 'mot', 'cir']
/**
 * Englobante de chaque marque de +marks+ : le plus petit cadre (cf.
 * CONTAINER_TYPES) plus grand dont la surface contient son centre (null :
 * aucun)
 */
export function surfaceParents(marks, R = rectsOf(marks)){
  const inside = (a, b) => b.area > a.area && a.cx >= b.x && a.cx <= b.x + b.w && a.cy >= b.y && a.cy <= b.y + b.h
  const containers = marks.filter(o => CONTAINER_TYPES.includes(o.type))
  const parent = new Map()
  marks.forEach(m => {
    const r = R.get(m)
    let best = null
    containers.forEach(o => { if ( o !== m && inside(r, R.get(o)) && (!best || R.get(o).area < R.get(best).area) ) best = o })
    parent.set(m, best)
  })
  return parent
}
export function orderBySurface(marks){
  const R = rectsOf(marks)
  const parent = surfaceParents(marks, R)
  // Frères par rangées, puis de gauche à droite
  const rowsOf = list => {
    const sorted = list.slice().sort((a, b) => R.get(a).cy - R.get(b).cy)
    const rows = []
    sorted.forEach(m => {
      const row = rows[rows.length - 1]
      row && R.get(m).cy - R.get(row[row.length - 1]).cy <= ROW_GAP ? row.push(m) : rows.push([m])
    })
    return rows.flatMap(row => row.sort((a, b) => R.get(a).x - R.get(b).x || R.get(a).cy - R.get(b).cy))
  }
  // Marques de forme : seul leur left compte ; toute autre marque dont le
  // left est avant le leur listée avant elles, quelle que soit sa hauteur
  const byRows = list => {
    const formes = list.filter(m => m.type == 'frm').sort((a, b) => R.get(a).x - R.get(b).x)
    const segments = formes.map(() => [])
    segments.push([])
    list.forEach(m => { if ( m.type != 'frm' ) segments[formes.filter(f => R.get(f).x <= R.get(m).x).length].push(m) })
    return segments.flatMap((seg, i) => i < formes.length ? [...rowsOf(seg), formes[i]] : rowsOf(seg))
  }
  const res = []
  const walk = p => byRows(marks.filter(m => parent.get(m) === p)).forEach(m => { res.push(m) ; walk(m) })
  walk(null)
  return res
}
const NS = 'http://www.w3.org/2000/svg'
const S = 'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"'
const PICTOS = {
    show:   `<path ${S} d="M1 8s2.6-4.5 7-4.5S15 8 15 8s-2.6 4.5-7 4.5S1 8 1 8z"/><circle ${S} cx="8" cy="8" r="2.2"/>`
  , edit:   `<path ${S} d="M10.8 2.2l3 3L5.5 13.5 2 14l.5-3.5z"/><path ${S} d="M9.3 3.7l3 3"/>`
  , aspect: `<circle ${S} cx="8" cy="8" r="6.3"/><circle fill="currentColor" cx="5.3" cy="6" r="1"/><circle fill="currentColor" cx="8.5" cy="4.6" r="1"/><circle fill="currentColor" cx="11" cy="7" r="1"/><path ${S} d="M8 14.3c-1.6 0-1.8-2.4 0-2.6 1.4-.1 1.6-1.9 3.2-1.4"/>`
  , lock:   `<rect ${S} x="3" y="7" width="10" height="7.5" rx="1.2"/><path ${S} d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>`
  , unlock: `<rect ${S} x="3" y="7" width="10" height="7.5" rx="1.2"/><path ${S} d="M5.5 7V5a2.5 2.5 0 0 1 5 0v-0.5"/>`
  , delete: `<path ${S} d="M2.5 4h11M6.2 4V2.6h3.6V4M4 4l.7 9.6h6.6L12 4M6.6 6.5v5M9.4 6.5v5"/>`
}
const EXTRACT_LENGTH = 22
// Lignes construites d'un coup (cf. build, #446)
const CHUNK = 60

/**
 * Extrait d'un contenu : texte seul, sur une ligne, coupé à un mot
 * passé +EXTRACT_LENGTH+ caractères (« … »)
 */
export function extractOf(content){
  const div = document.createElement('div')
  div.innerHTML = String(content ?? '')
  const s = div.textContent.replace(/\s+/g, ' ').trim()
  if ( s.length <= EXTRACT_LENGTH ) return s
  const cut = s.slice(0, EXTRACT_LENGTH)
  const sp = cut.lastIndexOf(' ')
  return (sp > EXTRACT_LENGTH / 2 ? cut.slice(0, sp) : cut) + ' …'
}

/**
 * Texte d'une marque dans la liste (#438) : extrait de partition, « Mesure
 * 12 », « Mesures 12 à 14 », « Mesures 1, 3, 5 » ; note, nom abrégé de
 * son type (« dbl. brod. chrom. ») ; sinon extrait du contenu
 */
export function labelOf(m){
  if ( m.type == 'ext' ) {
    const c = String(m.content ?? '').replace(/\s+/g, '')
    const range = c.match(/^(\d+)-(\d+)$/)
    if ( range ) return T('measures_range', {from: range[1], to: range[2]})
    const list = c.split(',').filter(Boolean)
    if ( list.length > 1 ) return T('measures_list', {list: list.join(', ')})
    if ( /^\d+$/.test(c) ) return T('measure_one', {n: c})
  }
  if ( m.type == 'not' && m.subtype ) {
    const name = t(`ui.marks_list.notes.${m.subtype}`)
    if ( name && !name.startsWith('ui.') ) return name
  }
  return extractOf(m.content)
}

// Nom du type (sans les points de suspension du menu)
function typeName(type){
  const d = AMARQUES_TYPES[type]
  return d ? d.name.replace(/(\.\.\.|…)$/, '') : type
}

class MarksListPanelClass {

  constructor(){
    this.types = new Set() // types affichés (aucun : tous, #475)
    this.lastClicked = null // dernière marque sélectionnée (Maj + clic)
  }

  get isOpened(){ return !!this.panel }

  toggle(){ this.panel ? this.close() : this.open() }

  open(){
    if ( this.panel ) return
    this.select = DCreate('SELECT', {class: 'ml-filter-type', inner: [
        DCreate('OPTION', {value: '', text: T('all')})
      , ...Object.keys(AMARQUES_TYPES).map(k => DCreate('OPTION', {value: k, text: typeName(k)}))
    ]})
    // (plusieurs types : leurs noms, #475)
    this.select.appendChild(this.multiOption = DCreate('OPTION', {value: '*'}))
    this.multiOption.hidden = true
    this.showTypes()
    listen(this.select, 'change', () => this.chooseType(this.select.value == '*' ? null : this.select.value))
    // Menu natif à la place de celui du SELECT : types cochés ; Maj
    // tenue : type ajouté (ou retiré), sinon type seul (#475)
    listen(this.select, 'mousedown', (e) => { e.preventDefault() ; this.popupTypes() })
    this.tbody = DCreate('TBODY')
    const table = DCreate('TABLE', {inner: [
        DCreate('THEAD', {inner: [DCreate('TR', {inner: [
            DCreate('TH', {text: T('mark')})
          , DCreate('TH', {text: T('type')})
          , DCreate('TH', {class: 'num', text: T('measure')})
          , DCreate('TH')
        ]})]})
      , this.tbody
    ]})
    // (ni pied de page ni bouton « Fermer » : toute la place pour la
    // liste, #439 ; ni bouton rouge ni Escape : fermeture par le menu et
    // son raccourci seulement, #475)
    this.panel = DCreate('DIV', {id: 'marks_list_panel', class: 'drawer', inner: [
        DCreate('DIV', {class: 'ml-body', inner: [table]})
    ]})
    document.body.appendChild(this.panel)
    addPanelHead(this.panel, {title: '', onClose: this.close.bind(this), place: false, foot: false})
    this.panel.querySelectorAll('div.panneau-head > span.panneau-close, div.panneau-head > span.panneau-spacer').forEach(el => el.remove())
    // Bande du panneau : menu des types affichés à la place du titre
    const title = this.panel.querySelector('div.panneau-head span.panneau-title')
    title.appendChild(DCreate('LABEL', {class: 'ml-filter-label', text: T('types_shown')}))
    title.appendChild(this.select)
    // Tiroir : fixé au bord droit, sous la bande du titre
    draggable(this.panel, 'disable')
    this.setTop()
    // (tiroir affiché d'abord, rempli ensuite petit à petit, #446)
    this.built = new Promise(ok => setTimeout(() => this.build().then(ok), 16))
    if ( !this.observed ) {
      this.observed = true
      on('selection:changed', () => this.panel && this.markSelection())
      on('analyse:modified', () => this.panel && this.schedule())
      window.addEventListener('resize', () => this.panel && this.setTop())
      // Clic sur une marque de la table (verrouillée comprise) : sa ligne
      // amenée dans la liste (#543)
      // (dès l'appui, marque sous la souris même si l'élément cliqué
      // n'est pas elle : intérieur d'un cadre…)
      const reveal = (e) => {
        if ( !this.panel || e.button !== 0 || !(e.target instanceof Element) || e.target.closest('#marks_list_panel') ) return
        const el = e.target.closest('div.amark') || document.elementsFromPoint(e.clientX, e.clientY).find(x => x.matches('div.amark') && !x.closest('#marks_list_panel'))
        const m = el && AObjet.items.find(ao => ao.obj === el)
        if ( !m ) return
        // (liste refaite juste après le clic : ligne de nouveau amenée)
        this.toReveal = {mark: m, at: Date.now()}
        this.revealRow(m)
      }
      window.addEventListener('mousedown', reveal, true)
      window.addEventListener('click', reveal, true)
      // (zoom de l'interface changé après le redimensionnement, #473)
      new MutationObserver(() => this.panel && this.setTop()).observe(document.documentElement, {attributes: true, attributeFilter: ['style']})
    }
  }

  // (bord haut collé sous la bande de la fenêtre, zoom de l'interface
  // compris : le tiroir est lui-même zoomé, cf. main.css, #473)
  setTop(){ this.panel.style.setProperty('--drawer-top', `${topInset() / uiZoom()}px`) }

  /**
   * Menu des types (#475) : +shift+ (Maj tenue) : +type+ ajouté aux types
   * affichés, ou retiré s'il y était ; sinon +type+ seul. +type+ vide :
   * tous les types
   */
  chooseType(type, shift = false){
    if ( null === type ) return this.showTypes()
    if ( !type ) this.types.clear()
    else if ( shift ) this.types.has(type) ? this.types.delete(type) : this.types.add(type)
    else this.types = new Set([type])
    this.showTypes()
    this.panel && this.build()
  }

  // Items du menu natif des types (cochés : affichés)
  get typeMenuItems(){
    return [
        {label: T('all'), value: '', checked: !this.types.size}
      , {type: 'separator'}
      , ...Object.keys(AMARQUES_TYPES).map(k => ({label: typeName(k), value: k, checked: this.types.has(k)}))
    ]
  }

  popupTypes(){
    return invoke('menu:popup', {items: this.typeMenuItems, modifiers: true})
      .then(res => res && this.chooseType(res.value, res.shiftKey))
      .catch(err => console.error(err))
  }

  // Menu : « Tous », le type affiché, ou les noms des types affichés
  showTypes(){
    if ( !this.select ) return
    if ( this.types.size > 1 ) {
      this.multiOption.textContent = [...this.types].map(typeName).join(', ')
      this.select.value = '*'
    } else {
      this.select.value = [...this.types][0] || ''
    }
  }

  close(){
    this.panel && this.panel.remove()
    this.panel = null
  }

  schedule(){
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.panel && this.build(), 50)
  }

  /**
   * Marques listées, dans l'ordre du système (cf. en-tête), numéros de
   * mesure exclus
   */
  get marks(){
    const marks = AObjet.select(ao => !!(ao.isMark && ao.obj && ao.system && !(ao.type == 'txt' && ao.subtype == 'mes') && (!this.types.size || this.types.has(ao.type))))
    // (marque dans la surface d'une autre, un cadre… : dans le système de
    // la plus petite qui l'englobe, #536)
    const parent = surfaceParents(marks)
    const bySys = new Map()
    this.sysOf = new Map()
    marks.forEach(m => { const sys = (parent.get(m) || m).system ; this.sysOf.set(m, sys) ; bySys.has(sys) ? bySys.get(sys).push(m) : bySys.set(sys, [m]) })
    return [...bySys.keys()].sort((a, b) => Systeme.all.indexOf(a) - Systeme.all.indexOf(b)).flatMap(sys => orderBySurface(bySys.get(sys)))
  }

  /**
   * Liste construite par paquets de lignes (affichées au fur et à mesure,
   * #446) ; une nouvelle construction interrompt celle en cours
   */
  async build(){
    const token = this.buildToken = {}
    const body = this.tbody.parentNode.parentNode
    const scroll = body.scrollTop
    // (mesures relevées avant toute construction, une fois par système :
    // sans relayout à chaque ligne, #437)
    const marks = this.marks
    const nums = Forme.withMeasureCache(() => marks.map(m => Forme.measureOf(m)))
    this.tbody.innerHTML = ''
    this.rows = []
    let sys = null
    for ( let i = 0 ; i < marks.length ; i += CHUNK ) {
      if ( i ) await new Promise(r => setTimeout(r, 0))
      if ( token !== this.buildToken || !this.panel ) return
      const frag = document.createDocumentFragment()
      marks.slice(i, i + CHUNK).forEach((m, j) => {
        const msys = this.sysOf.get(m) || m.system
        if ( msys !== sys ) {
          sys = msys
          frag.appendChild(this.buildSysRow(sys))
        }
        const row = this.buildRow(m, nums[i + j])
        this.rows.push(row)
        frag.appendChild(row)
      })
      this.tbody.appendChild(frag)
      i || (body.scrollTop = scroll)
      this.markSelection()
    }
    body.scrollTop = scroll
    this.markSelection()
    const r = this.toReveal
    this.toReveal = null
    r && Date.now() - r.at < 2000 && this.revealRow(r.mark)
  }

  // Ligne d'un système : un clic l'amène en haut de la fenêtre (#438)
  buildSysRow(sys){
    const row = DCreate('TR', {class: 'ml-sys', inner: [DCreate('TD', {colspan: 4, text: T('system', {n: Systeme.all.indexOf(sys) + 1})})]})
    listen(row, 'click', (e) => { e.stopPropagation() ; this.showSystem(sys) })
    return row
  }

  showSystem(sys){
    const top = sys.obj.getBoundingClientRect().top + window.scrollY - topInset() - 20
    window.scrollTo({top: Math.max(0, top), behavior: 'instant'})
  }

  buildRow(m, num){
    const acts = DCreate('TD', {class: 'ml-acts'})
    const row = DCreate('TR', {class: 'ml-row', inner: [
        DCreate('TD', {class: 'ml-mark', text: labelOf(m)})
      , DCreate('TD', {class: 'ml-type', text: typeName(m.type)})
      , DCreate('TD', {class: 'num', text: null === num ? '' : String(num)})
      , acts
    ]})
    row.mark = m
    const hasAspect = !!m.hasAspect
    ;[
        ['show',   () => this.show(m)]
      , ['edit',   () => m.edit()]
      , ['aspect', () => hasAspect && BorderEditor.open([m]), !hasAspect]
      , [m.isLocked ? 'unlock' : 'lock', () => this.toggleLock(m)]
      , ['delete', () => this.remove(m)]
    ].forEach(([name, action, disabled]) => {
      const svg = document.createElementNS(NS, 'svg')
      svg.setAttribute('viewBox', '0 0 16 16') ; svg.setAttribute('width', '16') ; svg.setAttribute('height', '16')
      svg.innerHTML = PICTOS[name]
      const cls = `ml-act ml-${name}${name == 'unlock' ? ' locked' : ''}${disabled ? ' disabled' : ''}`
      // (cadenas fermé : la marque est verrouillée ; infobulle : l'action)
      const span = DCreate('SPAN', {class: cls, title: T(name == 'lock' ? 'lock' : name == 'unlock' ? 'unlock' : name), inner: [svg]})
      listen(span, 'click', (e) => { e.stopPropagation() ; disabled || action() })
      acts.appendChild(span)
    })
    listen(row, 'click', (e) => this.onClickRow(e, m))
    return row
  }

  onClickRow(e, m){
    e.stopPropagation()
    // (Alt + clic : la marque seule, même groupée, #541 ; groupée et
    // d'autres marques de son groupe sélectionnées : elle seule du groupe
    // reste sélectionnée, les marques hors du groupe gardées, #545)
    if ( e.altKey ) {
      const others = AObjet.groupOf(m).filter(mk => mk !== m && mk.isSelected)
      if ( others.length ) {
        others.forEach(mk => AObjet.removeFromSelection(mk, {single: true}))
        m.isSelected || AObjet.addToSelection(m, {locked: true, single: true})
      } else if ( m.isSelected ) { AObjet.removeFromSelection(m, {single: true}) ; return this.markSelection() }
      else AObjet.addToSelection(m, {locked: true, single: true})
    } else if ( e.shiftKey && this.anchor ) {
      const marks = this.rows.map(r => r.mark)
      const [a, b] = [marks.indexOf(this.anchor), marks.indexOf(m)].sort((x, y) => x - y)
      marks.slice(a, b + 1).forEach(mk => AObjet.addToSelection(mk, {locked: true}))
    } else {
      this.show(m)
    }
    this.lastClicked = m
    this.markSelection()
  }

  // Ligne de la marque +m+ amenée au milieu de la liste si elle n'y est
  // pas visible (#543)
  revealRow(m){
    const row = (this.rows || []).find(r => r.mark === m)
    if ( !row ) return
    const body = this.tbody.parentNode.parentNode
    const head = this.tbody.parentNode.querySelector('thead')
    const br = body.getBoundingClientRect(), rr = row.getBoundingClientRect()
    const top = br.top + (head ? head.getBoundingClientRect().height : 0)
    if ( rr.top >= top && rr.bottom <= br.bottom ) return
    // (positions à l'écran ; défilement en px du tiroir, zoomé, #473)
    const z = body.currentCSSZoom || 1
    body.scrollTop += (rr.top - top - Math.max(0, (br.bottom - top - rr.height) / 2)) / z
  }

  // Point de départ de Maj + clic : dernière marque sélectionnée (encore
  // sélectionnée et listée)
  get anchor(){
    const listed = m => m && m.isSelected && this.rows.some(r => r.mark === m)
    if ( listed(this.lastClicked) ) return this.lastClicked
    const sel = (AObjet.selection || []).filter(listed)
    return sel[sel.length - 1] || null
  }

  // Marque sélectionnée (seule) et amenée dans la fenêtre
  // (verrouillée comprise : sélectionnée pour être déplacée, #438)
  show(m){
    m.obj.scrollIntoView({block: 'center', inline: 'nearest'})
    AObjet.deselectAll()
    AObjet.addToSelection(m, {locked: true})
    this.lastClicked = m
  }

  toggleLock(m){
    m.isLocked ? m.unlock({select: true}) : m.lock()
    setModified()
    this.build()
  }

  remove(m){
    m.isSelected && AObjet.removeFromSelection(m)
    AObjet.remove(m)
    setModified()
    this.build()
  }

  markSelection(){
    (this.rows || []).forEach(r => r.classList.toggle('selected', !!r.mark.isSelected))
  }
}

export const MarksListPanel = new MarksListPanelClass()
