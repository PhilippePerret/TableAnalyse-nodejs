import { DCreate, listen } from './dom.js'
import { px, escapeLt } from './handies.js'
import { Current } from './Current.js'
import { Preferences } from './Preferences.js'
import { AObjet } from './AObjet.js'
import { AMARQUES_TYPES } from './Constants.js'
import { on } from './events.js'
import { invoke } from './api.js'
import { t } from './i18n.js'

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
 * tous » (#310). Préférences : section « Réglette des accords et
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
    this.update()
  },

  /**
   * Valeurs de la réglette pour le type +type+ : [{content, data}], les
   * plus utilisées en premier (puis ordre alphabétique) ; +data+ :
   * données de la dernière marque posée avec cette valeur
   */
  valuesOf(type){
    const count = {}, last = {}
    AObjet.items.forEach(m => {
      if ( m.type != type || !m.data ) return
      const c = String(m.content ?? '').trim()
      if ( !c ) return
      count[c] = (count[c] || 0) + 1
      last[c] = m
    })
    const alpha = (a, b) => a.localeCompare(b, undefined, {numeric: true})
    return Object.keys(count)
      .sort((a, b) => count[b] - count[a] || alpha(a, b))
      .map(content => ({content, data: this.dataFromMark(last[content])}))
  },

  // Données d'une marque pour sa copie : toutes, sauf son identité et sa
  // place
  dataFromMark(mark){
    const data = structuredClone(mark.data)
    ;['id', 'top', 'left', 'groups', 'start', 'locked'].forEach(k => delete data[k])
    return data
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
    const bar = {obj: o, side, types, shown: !this.hideable}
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
      this.fitTiles(bar)
    })
  },

  buildTile(type, {content, data}){
    const tile = DCreate('DIV', {class: `rg-tile rg-${type}`, title: content})
    tile.appendChild(DCreate('SPAN', {class: 'rg-value philnote', text: escapeLt(content)}))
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
    bottoms.forEach(b => {
      Object.assign(b.obj.style, {left: '0', right: '0', bottom: px(bottomH), top: 'auto'})
      bottomH += b.obj.offsetHeight || 0
    })
    const offset = {left: 0, right: 0}
    this.bars.filter(b => b.side != 'bottom').forEach(b => {
      Object.assign(b.obj.style, {top: px(top), bottom: px(bottomH), left: 'auto', right: 'auto', [b.side]: px(offset[b.side])})
      offset[b.side] += b.obj.offsetWidth || 0
    })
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
    invoke('menu:popup', {items: [{label: t('ui.reglette.select_all'), value: 'select_all'}]})
      .then(choice => choice == 'select_all' && this.selectAll(tile.rgType, tile.title))
      .catch(err => console.error(err))
  },

  // « Sélectionner tous » : tout désélectionné, puis les marques de même
  // type et de même valeur sélectionnées
  selectAll(type, content){
    AObjet.deselectAll()
    AObjet.items
      .filter(m => m.type == type && m.obj && String(m.content ?? '').trim() == content)
      .forEach(m => AObjet.addToSelection(m))
  },

  /* --- Duplication par glisser --- */

  onMouseDown(e){
    if ( e.button !== 0 ) return
    const tile = e.target.closest('div.rg-tile')
    if ( !tile || !tile.rgData ) return
    e.preventDefault()
    const ghost = tile.cloneNode(true)
    ghost.classList.add('rg-ghost')
    ghost.classList.toggle('dark', this.dark)
    ghost.style.setProperty('--rg-size', px(this.size))
    ghost.style.setProperty('--rg-font', px(Math.round(this.size * 0.42)))
    document.body.appendChild(ghost)
    const drag = {tile, ghost, data: tile.rgData, moved: false, x0: e.clientX, y0: e.clientY}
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
      drag.moved && this.dropAt(ev, drag.data)
    }
    move(e)
    window.addEventListener('mousemove', move, true)
    window.addEventListener('mouseup', up, true)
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
