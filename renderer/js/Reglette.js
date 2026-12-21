import { DCreate, listen } from './dom.js'
import { px, escapeLt } from './handies.js'
import { Current, setModified } from './Current.js'
import { Preferences } from './Preferences.js'
import { AObjet } from './AObjet.js'
import { AMARQUES_TYPES } from './Constants.js'
import { on } from './events.js'
import { invoke } from './api.js'
import { t } from './i18n.js'
import { figuredHtml } from './lib/figuredBass.js'
import { inversionsHtml } from './lib/inversions.js'

/**
 * Reglette — réglette des accords et des harmonies (#309, cf.
 * .claude/reglette_309.md)
 * ---------------------------------------------------------------
 * Bande (à gauche, à droite ou en bas de la fenêtre) des accords et des
 * harmonies déjà posés, les plus utilisés en premier, actualisée à
 * chaque modification de l'analyse. Une marque prise et glissée sur la
 * table y est dupliquée (sans touche). Accords et harmonies dans une
 * même réglette (même position : séparés par un délimiteur) ou dans
 * deux. Réglette escamotable : affichée seulement quand la souris
 * approche de son bord. Menu contextuel d'une marque : « Sélectionner
 * tous » (#310), « Épingler » / « Épinglée » (#311 : marque fixée en
 * tête, sous les marques déjà épinglées ; marques épinglées classées en
 * les glissant les unes sur les autres ; enregistrées avec l'analyse). Préférences : section « Réglette des accords et
 * harmonies » (reglette_*).
 */

// Taille (px) des carrés selon la préférence reglette_size
export const REGLETTE_SIZES = {small: 36, medium: 40, large: 44, xlarge: 48}
const TYPES = ['acc', 'har']
// Distance (px) du bord de la fenêtre à partir de laquelle une réglette
// escamotable apparait
const EDGE = 12
// Hauteur de la bande supérieure de la fenêtre (cf. main.css, #titlebar)
const TITLEBAR = 29

export const Reglette = {

  // Classe AMark (donnée par TableAnalyse.js : pas d'import croisé)
  markClass: null,
  bars: [],

  get size(){ return REGLETTE_SIZES[Preferences.get('reglette_size')] || REGLETTE_SIZES.large },
  get dark(){ return Preferences.get('reglette_aspect') == 'dark' },
  get hideable(){ return !!Preferences.get('reglette_hideable') },
  // Position de la réglette du type +type+ ('none' : pas affichée)
  sideOf(type){
    const side = Preferences.get(`reglette_position_${type}`)
    return ['left', 'right', 'bottom', 'none'].includes(side) ? side : 'left'
  },

  init(){
    if ( this.initialized ) return this.update()
    this.initialized = true
    let timer = null
    on('analyse:modified', () => { clearTimeout(timer) ; timer = setTimeout(() => this.refresh(), 150) })
    listen(window, 'mousemove', this.onWindowMouseMove.bind(this))
    listen(window, 'resize', () => this.layout())
    on('systems:loaded', () => this.refresh())
    on('mark:typeChanged', this.onTypeChanged.bind(this))
    this.update()
  },

  /**
   * Valeurs de la réglette pour le type +type+ : [{content, data,
   * pinned}], les épinglées en premier (dans leur ordre), puis les plus
   * utilisées (puis ordre alphabétique) ; +data+ : données de la dernière
   * marque posée avec cette valeur
   */
  valuesOf(type){
    const pins = this.pinsOf(type)
    const pinned = new Set(pins.map(p => p.content))
    return [
        ...pins.map(p => ({content: p.content, data: p.data, pinned: true}))
      , ...this.usedValues(type).filter(v => !pinned.has(v.content))
    ]
  },
  // « Taux d’itérations minimales » (#319) : emplois d'une valeur, en %
  // des emplois de la valeur la plus employée de son type, pour qu'elle
  // soit dans la réglette (épinglées : toujours)
  get minRate(){ const r = Number(Preferences.get('reglette_min_rate')) ; return isNaN(r) ? 25 : Math.max(10, Math.min(60, r)) },
  usedValues(type){
    const values = this.usedValuesOf(type)
    const max = Math.max(0, ...values.map(v => v.count))
    return values.filter(v => v.count * 100 >= this.minRate * max)
  },
  usedValuesOf(type){
    const count = {}, last = {}
    AObjet.items.forEach(m => {
      if ( m.type != type || !m.data ) return
      const c = this.valueOf(m)
      if ( !c ) return
      count[c] = (count[c] || 0) + 1
      last[c] = m
    })
    const alpha = (a, b) => a.localeCompare(b, undefined, {numeric: true})
    return Object.keys(count)
      .sort((a, b) => count[b] - count[a] || alpha(a, b))
      .map(content => ({content, count: count[content], data: this.dataFromMark(last[content])}))
  },

  // Valeur d'une marque pour la réglette : sans « -- » (ou « — ») final,
  // qui demande un trait de prolongation (#322)
  valueOf(mark){
    return String(mark.content ?? '').trim().replace(/\s*[-—–]+$/, '').trim()
  },

  // Données d'une marque pour sa copie : toutes, sauf son identité, sa
  // place et son étirement (trait de prolongation, largeur, #322)
  dataFromMark(mark){
    const data = structuredClone(mark.data)
    ;['id', 'top', 'left', 'groups', 'start', 'locked', 'prolong', 'width'].forEach(k => delete data[k])
    data.content = this.valueOf(mark)
    return data
  },

  /* --- Marques épinglées (#311) --- */

  get pins(){
    const v = Preferences.get('reglette_pins')
    return v && typeof v == 'object' ? v : {}
  },
  pinsOf(type){ return Array.isArray(this.pins[type]) ? this.pins[type] : [] },
  isPinned(type, content){ return this.pinsOf(type).some(p => p.content == content) },
  savePins(type, list){
    Preferences.saveData('reglette_pins', Object.assign({}, this.pins, {[type]: list}))
    setModified()
    this.refresh()
  },
  // Épinglée : sous les marques déjà épinglées
  pin(type, content, data){
    if ( this.isPinned(type, content) ) return
    this.savePins(type, [...this.pinsOf(type), {content, data: structuredClone(data)}])
  },
  // Désépinglée : retour à sa place (classement)
  unpin(type, content){
    this.savePins(type, this.pinsOf(type).filter(p => p.content != content))
  },
  // Marque épinglée +content+ déplacée au rang +index+ des épinglées
  movePin(type, content, index){
    const list = this.pinsOf(type).slice()
    const from = list.findIndex(p => p.content == content)
    if ( from < 0 ) return
    const [item] = list.splice(from, 1)
    list.splice(Math.max(0, Math.min(index, list.length)), 0, item)
    this.savePins(type, list)
  },

  /**
   * Type d'une marque changé (#312) : épinglée sous l'ancien type sans
   * plus aucune marque de ce type avec cette valeur → épinglée sous le
   * nouveau (accord, harmonie) ou retirée
   */
  onTypeChanged({mark, from, to}){
    const content = this.valueOf(mark)
    if ( TYPES.includes(from) && this.isPinned(from, content) ) {
      const still = AObjet.items.some(m => m !== mark && m.type == from && this.valueOf(m) == content)
      if ( !still ) {
        const pins = Object.assign({}, this.pins, {[from]: this.pinsOf(from).filter(p => p.content != content)})
        if ( TYPES.includes(to) && !pins[to]?.some?.(p => p.content == content) ) {
          pins[to] = [...(Array.isArray(pins[to]) ? pins[to] : []), {content, data: this.dataFromMark(mark)}]
        }
        Preferences.saveData('reglette_pins', pins)
      }
    }
    this.refresh()
  },

  /* --- Affichage --- */

  // Réglettes reconstruites (préférences changées, autre analyse)
  update(){
    this.bars.forEach(b => b.obj.remove())
    this.bars = []
    if ( !Current.analyse ) return
    // Même position : une seule réglette
    const groups = []
    TYPES.forEach(type => {
      const side = this.sideOf(type)
      if ( side == 'none' ) return
      const g = groups.find(g => g.side == side)
      g ? g.types.push(type) : groups.push({side, types: [type]})
    })
    this.bars = groups.map(g => this.buildBar(g))
    this.refresh()
    this.layout()
  },

  buildBar({side, types}){
    const o = DCreate('DIV', {class: `reglette ${side} ${this.dark ? 'dark' : 'light'}`})
    o.dataset.types = types.join(' ')
    ;['click', 'dblclick', 'mousedown', 'contextmenu'].forEach(type => listen(o, type, e => e.stopPropagation()))
    listen(o, 'mousedown', this.onMouseDown.bind(this))
    listen(o, 'contextmenu', this.onContextMenu.bind(this))
    document.body.appendChild(o)
    // +shift+ : décalage (px) depuis le bord de la fenêtre (#340), remis
    // à zéro à chaque construction (ouverture de l'analyse)
    const bar = {obj: o, side, types, shown: !this.hideable, shift: 0}
    this.applyStyle(bar)
    return bar
  },

  applyStyle(bar){
    const o = bar.obj, n = this.size
    const transp = Math.max(0, Math.min(100, Number(Preferences.get('reglette_transparency')) || 0))
    o.style.setProperty('--rg-size', px(n))
    o.style.setProperty('--rg-font', px(Math.round(n * 0.42)))
    o.style.setProperty('--rg-alpha', String(1 - transp / 100))
    o.classList.toggle('dark', this.dark)
    o.classList.toggle('light', !this.dark)
    o.classList.toggle('hidden', !bar.shown)
  },

  // Préférences d'aspect changées (taille, aspect, transparence) : sans
  // reconstruction
  restyle(){
    this.bars.forEach(b => this.applyStyle(b))
    this.refresh()
    this.layout()
  },

  // Contenu des réglettes (valeurs actuelles de l'analyse)
  refresh(){
    if ( this.dragging ) return
    this.bars.forEach(bar => {
      bar.obj.innerHTML = ''
      bar.types.forEach((type, i) => {
        i && bar.obj.appendChild(DCreate('DIV', {class: 'rg-sep'}))
        this.valuesOf(type).forEach(v => bar.obj.appendChild(this.buildTile(type, v)))
      })
      // Aucun accord ni harmonie : réglette vide, affichée (#345)
      const empty = !bar.obj.querySelector('div.rg-tile')
      bar.obj.classList.toggle('empty', empty)
      // (délimiteur seul, sans valeurs d'un côté : retiré)
      bar.obj.querySelectorAll('div.rg-sep').forEach(sep => {
        const prev = sep.previousElementSibling, next = sep.nextElementSibling
        ;(!prev || !next) && sep.remove()
      })
      this.fitTiles(bar)
    })
    this.layout()
  },

  buildTile(type, {content, data, pinned}){
    const tile = DCreate('DIV', {class: `rg-tile rg-${type}${pinned ? ' pinned' : ''}`, title: content})
    tile.rgPinned = !!pinned
    // (harmonie en basse chiffrée : chiffres superposés)
    const figured = type == 'har' && Preferences.get('harmony_system') == 'figured'
    tile.appendChild(DCreate('SPAN', {class: 'rg-value philnote', text: figured ? figuredHtml(content) : inversionsHtml(escapeLt(content))}))
    tile.rgData = data
    tile.rgType = type
    return tile
  },

  // Valeur trop longue : réduite pour tenir dans son carré
  fitTiles(bar){
    if ( !bar.shown ) return
    bar.obj.querySelectorAll('div.rg-tile span.rg-value').forEach(span => {
      span.style.transform = ''
      const box = span.parentNode
      const k = Math.min(1, (box.clientWidth - 4) / (span.offsetWidth || 1))
      k < 1 && (span.style.transform = `scale(${k})`)
    })
  },

  /**
   * Place de chaque réglette : sous la bande supérieure ; les réglettes
   * verticales s'arrêtent au-dessus d'une réglette du bas ; deux
   * réglettes d'un même côté côte à côte
   */
  layout(){
    const top = TITLEBAR + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--split-inset')) || 0)
    const bottoms = this.bars.filter(b => b.side == 'bottom')
    let bottomH = 0
    const W = document.documentElement.clientWidth, H = document.documentElement.clientHeight
    bottoms.forEach(b => {
      // Décalage (#340) : jamais hors de la fenêtre
      b.shift = Math.max(0, Math.min(b.shift || 0, H - top - bottomH - (b.obj.offsetHeight || 0)))
      Object.assign(b.obj.style, {left: '0', right: '0', bottom: px(bottomH + b.shift), top: 'auto'})
      bottomH += b.obj.offsetHeight || 0
    })
    const offset = {left: 0, right: 0}
    this.bars.filter(b => b.side != 'bottom').forEach(b => {
      b.shift = Math.max(0, Math.min(b.shift || 0, W - offset[b.side] - (b.obj.offsetWidth || 0)))
      Object.assign(b.obj.style, {top: px(top), bottom: px(bottomH), left: 'auto', right: 'auto', [b.side]: px(offset[b.side] + b.shift)})
      offset[b.side] += b.obj.offsetWidth || 0
    })
  },

  /**
   * Réglette déplacée (#340) : prise en dehors des marques, glissée sur
   * un seul axe (horizontal à gauche et à droite, vertical en bas),
   * jamais hors de la fenêtre
   */
  startMoveBar(bar, e){
    e.preventDefault()
    const x0 = e.clientX, y0 = e.clientY, shift0 = bar.shift || 0
    this.dragging = {bar}
    const move = (ev) => {
      const d = bar.side == 'left' ? ev.clientX - x0 : bar.side == 'right' ? x0 - ev.clientX : y0 - ev.clientY
      bar.shift = shift0 + d
      this.layout()
    }
    const up = () => {
      window.removeEventListener('mousemove', move, true)
      window.removeEventListener('mouseup', up, true)
      this.dragging = null
      const swallow = (ce) => { ce.stopPropagation() ; ce.preventDefault() }
      window.addEventListener('click', swallow, true)
      setTimeout(() => window.removeEventListener('click', swallow, true), 0)
    }
    window.addEventListener('mousemove', move, true)
    window.addEventListener('mouseup', up, true)
  },

  /* --- Réglette escamotable --- */

  setShown(bar, shown){
    if ( bar.shown == shown ) return
    bar.shown = shown
    bar.obj.classList.toggle('hidden', !shown)
    shown && this.fitTiles(bar)
  },

  onWindowMouseMove(e){
    if ( !this.hideable || !this.bars.length ) return
    const w = document.documentElement.clientWidth, h = document.documentElement.clientHeight
    this.bars.forEach(bar => {
      if ( bar.shown ) {
        // Souris sortie de la réglette : cachée
        // (réglettes d'un même côté : ensemble)
        const inside = this.bars.filter(b => b.side == bar.side && b.shown).some(b => {
          const r = b.obj.getBoundingClientRect()
          return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
        })
        inside || this.dragging || this.setShown(bar, false)
        return
      }
      const near = bar.side == 'left' ? e.clientX <= EDGE : bar.side == 'right' ? e.clientX >= w - EDGE : e.clientY >= h - EDGE
      near && e.clientY > TITLEBAR && this.setShown(bar, true)
    })
  },

  /* --- Menu contextuel d'une marque (#310) --- */

  onContextMenu(e){
    e.preventDefault()
    const tile = e.target.closest('div.rg-tile')
    if ( !tile ) return
    const type = tile.rgType, content = tile.title
    invoke('menu:popup', {items: this.contextItems(type, content)})
      .then(choice => this.onContextChoice(choice, type, content, tile.rgData))
      .catch(err => console.error(err))
  },
  contextItems(type, content){
    const pinned = this.isPinned(type, content)
    return [
        {label: t('ui.reglette.select_all'), value: 'select_all'}
      , pinned ? {label: t('ui.reglette.pinned'), value: 'unpin', checked: true} : {label: t('ui.reglette.pin'), value: 'pin'}
    ]
  },
  onContextChoice(choice, type, content, data){
    switch(choice){
      case 'select_all': return this.selectAll(type, content)
      case 'pin':        return this.pin(type, content, data)
      case 'unpin':      return this.unpin(type, content)
    }
  },

  // « Sélectionner tous » : tout désélectionné, puis les marques de même
  // type et de même valeur sélectionnées
  selectAll(type, content){
    AObjet.deselectAll()
    AObjet.items
      .filter(m => m.type == type && m.obj && this.valueOf(m) == content)
      .forEach(m => AObjet.addToSelection(m))
  },

  /* --- Duplication par glisser --- */

  onMouseDown(e){
    if ( e.button !== 0 ) return
    const tile = e.target.closest('div.rg-tile')
    if ( !tile ) {
      const bar = this.bars.find(b => b.obj === e.currentTarget)
      return bar && this.startMoveBar(bar, e)
    }
    if ( !tile.rgData ) return
    e.preventDefault()
    const ghost = tile.cloneNode(true)
    ghost.classList.add('rg-ghost')
    ghost.classList.toggle('dark', this.dark)
    ghost.style.setProperty('--rg-size', px(this.size))
    ghost.style.setProperty('--rg-font', px(Math.round(this.size * 0.42)))
    document.body.appendChild(ghost)
    const drag = {tile, ghost, data: tile.rgData, moved: false, x0: e.clientX, y0: e.clientY, alt: e.altKey}
    this.dragging = drag
    const move = (ev) => {
      drag.moved = drag.moved || Math.abs(ev.clientX - drag.x0) + Math.abs(ev.clientY - drag.y0) > 3
      ghost.style.left = px(ev.clientX - this.size / 2)
      ghost.style.top  = px(ev.clientY - this.size / 2)
    }
    const up = (ev) => {
      window.removeEventListener('mousemove', move, true)
      window.removeEventListener('mouseup', up, true)
      ghost.remove()
      this.dragging = null
      // Le clic qui suit le relâchement ne doit rien créer sur la table
      const swallow = (ce) => { ce.stopPropagation() ; ce.preventDefault() }
      window.addEventListener('click', swallow, true)
      setTimeout(() => window.removeEventListener('click', swallow, true), 0)
      if ( !drag.moved ) return
      // Marque épinglée lâchée sur une autre épinglée du même type :
      // déplacée à sa place (#311)
      if ( tile.rgPinned && this.dropOnPinned(tile, ev.clientX, ev.clientY) ) return
      const mark = this.dropAt(ev, drag.data)
      // Glissée avec ⌥ (au départ ou au lâcher) : marque créée puis
      // éditée tout de suite pour changer sa valeur (#347)
      ;(drag.alt || ev.altKey) && mark && mark.edit && mark.edit()
    }
    move(e)
    window.addEventListener('mousemove', move, true)
    window.addEventListener('mouseup', up, true)
  },

  // Marque épinglée +tile+ lâchée au point (x, y) : sur une épinglée du
  // même type, elle prend sa place (avant ou après selon la moitié)
  dropOnPinned(tile, x, y){
    const type = tile.rgType
    const tiles = this.bars.flatMap(b => [...b.obj.querySelectorAll('div.rg-tile.pinned')]).filter(t => t.rgType == type)
    const target = tiles.find(t => { const r = t.getBoundingClientRect() ; return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom })
    if ( !target || target === tile ) return false
    const r = target.getBoundingClientRect()
    const vertical = !target.parentNode.classList.contains('bottom')
    const after = vertical ? y > r.top + r.height / 2 : x > r.left + r.width / 2
    const contents = tiles.map(t => t.title).filter(c => c != tile.title)
    this.movePin(type, tile.title, contents.indexOf(target.title) + (after ? 1 : 0))
    return true
  },

  // Point (x, y) de la fenêtre sur une réglette ou sur la bande
  // supérieure
  isOutsideTable(x, y){
    if ( y <= TITLEBAR ) return true
    return this.bars.some(b => {
      if ( b.obj.classList.contains('hidden') ) return false
      const r = b.obj.getBoundingClientRect()
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    })
  },

  /**
   * Marque (données +data+) lâchée au point de l'évènement +e+ : posée
   * là, comme par un clic (cf. QuickKeyboard#createAt)
   */
  dropAt(e, data){
    if ( !this.markClass || !Current.analyse ) return null
    if ( this.isOutsideTable(e.clientX, e.clientY) ) return null
    const params = structuredClone(data)
    const dt = AMARQUES_TYPES[params.type] || {}
    Object.assign(params, {top: e.pageY - 40 + (dt.ajustY || 0), left: e.pageX - 40 + (dt.ajustX || 0)})
    return this.markClass.createNew(e, params)
  },
}
