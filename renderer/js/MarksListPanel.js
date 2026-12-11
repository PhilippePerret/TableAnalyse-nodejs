/**
 * Liste des marques (#428)
 * ------------------------
 * Tiroir sur le bord droit de la fenêtre, sur toute sa hauteur (sous la
 * bande du titre).
 * Toutes les marques de l'analyse, par système, dans l'ordre où elles
 * apparaissent sur le système (de gauche à droite ; au même endroit, de
 * haut en bas). Menu « Marque > Liste des marques… ».
 *
 *  - clic : la marque est sélectionnée et amenée dans la fenêtre ;
 *  - Alt + clic : ajoutée à la sélection (ou retirée) ;
 *  - Maj + clic : sélection de la dernière marque sélectionnée jusqu'à
 *    celle-ci ;
 *  - Backspace / Delete : suppression de la sélection (comportement
 *    normal) ;
 *  - filtre par type ;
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
import { topInset } from './handies.js'
import { setModified } from './Current.js'
import { on } from './events.js'
import { t } from './i18n.js'

const T = (k, p) => t(`ui.marks_list.${k}`, p)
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

// Nom du type (sans les points de suspension du menu)
function typeName(type){
  const d = AMARQUES_TYPES[type]
  return d ? d.name.replace(/(\.\.\.|…)$/, '') : type
}

class MarksListPanelClass {

  constructor(){
    this.filter = ''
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
    this.select.value = this.filter
    listen(this.select, 'change', () => { this.filter = this.select.value ; this.build() })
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
    const btnClose = DCreate('BUTTON', {class: 'btn-close', text: t('ui.buttons.close'), style: 'float:left;'})
    this.panel = DCreate('DIV', {id: 'marks_list_panel', class: 'drawer', inner: [
        DCreate('DIV', {class: 'ml-filter', inner: [DCreate('LABEL', {text: T('type')}), this.select]})
      , DCreate('DIV', {class: 'ml-body', inner: [table]})
      , DCreate('DIV', {class: 'buttons', inner: [btnClose]})
    ]})
    document.body.appendChild(this.panel)
    addPanelHead(this.panel, {title: T('title'), onClose: this.close.bind(this), place: false})
    // Tiroir : fixé au bord droit, sous la bande du titre
    draggable(this.panel, 'disable')
    this.setTop()
    listen(btnClose, 'click', (e) => { e.stopPropagation() ; this.close() })
    this.build()
    if ( !this.observed ) {
      this.observed = true
      on('selection:changed', () => this.panel && this.markSelection())
      on('analyse:modified', () => this.panel && this.schedule())
      window.addEventListener('resize', () => this.panel && this.setTop())
    }
  }

  setTop(){ this.panel.style.setProperty('--drawer-top', `${topInset()}px`) }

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
    const marks = AObjet.select(ao => !!(ao.isMark && ao.obj && ao.system && !(ao.type == 'txt' && ao.subtype == 'mes') && (!this.filter || ao.type == this.filter)))
    const idx = m => Systeme.all.indexOf(m.system)
    return marks.sort((a, b) => idx(a) - idx(b) || a.left - b.left || a.top - b.top)
  }

  build(){
    const scroll = this.tbody.parentNode.parentNode.scrollTop
    this.tbody.innerHTML = ''
    this.rows = []
    let sys = null
    this.marks.forEach(m => {
      if ( m.system !== sys ) {
        sys = m.system
        this.tbody.appendChild(DCreate('TR', {class: 'ml-sys', inner: [DCreate('TD', {colspan: 4, text: T('system', {n: Systeme.all.indexOf(sys) + 1})})]}))
      }
      const row = this.buildRow(m)
      this.rows.push(row)
      this.tbody.appendChild(row)
    })
    this.tbody.parentNode.parentNode.scrollTop = scroll
    this.markSelection()
  }

  buildRow(m){
    const num = Forme.measureOf(m)
    const acts = DCreate('TD', {class: 'ml-acts'})
    const row = DCreate('TR', {class: 'ml-row', inner: [
        DCreate('TD', {class: 'ml-mark', text: extractOf(m.content)})
      , DCreate('TD', {class: 'ml-type', text: typeName(m.type)})
      , DCreate('TD', {class: 'num', text: null === num ? '' : String(num)})
      , acts
    ]})
    row.mark = m
    const hasAspect = !!(m.borderTarget || m.textAligns)
    ;[
        ['show',   () => this.show(m)]
      , ['edit',   () => m.isLongText ? m.editInPlace() : m.edit()]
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
    if ( e.altKey ) {
      if ( m.isSelected ) { AObjet.removeFromSelection(m) ; return this.markSelection() }
      AObjet.addToSelection(m)
    } else if ( e.shiftKey && this.anchor ) {
      const marks = this.rows.map(r => r.mark)
      const [a, b] = [marks.indexOf(this.anchor), marks.indexOf(m)].sort((x, y) => x - y)
      marks.slice(a, b + 1).forEach(mk => AObjet.addToSelection(mk))
    } else {
      this.show(m)
    }
    this.lastClicked = m
    this.markSelection()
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
  show(m){
    m.obj.scrollIntoView({block: 'center', inline: 'nearest'})
    AObjet.deselectAll()
    AObjet.addToSelection(m)
    this.lastClicked = m
  }

  toggleLock(m){
    m.isLocked ? m.unlock() : m.lock()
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
