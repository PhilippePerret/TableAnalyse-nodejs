import { DCreate, listen } from './dom.js'
import { invoke, IS_MIRROR } from './api.js'
import { erreur } from './lib/Message.js'
import { AObjet } from './AObjet.js'
import { Current } from './Current.js'
import { Systeme } from './Systeme.js'
import { addPanelHead } from './Panneau.js'
import { AMARQUES_TYPES } from './Constants.js'
import { on } from './events.js'
import { t } from './i18n.js'
import { plainSup } from './lib/exposants.js'
import { AnalyseSaver } from './AnalyseSaver.js'
/**
 * History
 * -------
 * Historique de la construction de l'analyse, conservé dans son
 * dossier (history.jsonl, cf. main/Analyse.js) : infos, marques
 * (créations, modifications, suppressions) et systèmes (positions).
 * Ni les préférences, ni les options, ni les sélections, ni les
 * verrouillages.
 *
 * Étapes : {time, kind, state} (état initial) ou {time, kind, diff}
 * (changements depuis l'étape précédente). kind : 'initial', 'change',
 * 'outside' (changements faits hors de l'application ou non
 * enregistrés), 'restore' (retour à une étape, +to+ : son index).
 *
 * Menu « Fichier > Historique de l'analyse… » : liste des étapes (#362).
 * Un clic sélectionne une étape, sans rien faire ; ses boutons :
 *  « Supprimer » : l'étape est retirée de l'historique (ses changements
 *    passent dans l'étape suivante : les autres états restent justes) ;
 *  « Montrer l'état » : l'analyse est montrée, sans être modifiée, dans
 *    l'état de cette étape (rien n'est enregistré), jusqu'à la fermeture
 *    du panneau ou le choix d'une autre étape ;
 *  « Revenir à cet état » : l'analyse reprend l'état de cette étape
 *    (nouvelle étape, donc rien n'est perdu).
 * Le panneau ne se ferme que par « Fermer » (ou Échap).
 */

// Session (rechargement de la fenêtre) : étape montrée, panneau à
// rouvrir
const PREVIEW_KEY = 'history_preview'
const PANEL_KEY   = 'history_panel'

// Infos de l'analyse qui font partie de sa construction
const INFOS_KEYS = ['piece_title', 'composer', 'analyse_title', 'analyst', 'form']
// Données des marques qui n'en changent pas l'aspect
const MARK_IGNORED = ['locked']
// Délai (ms) après la dernière modification pour mémoriser l'étape
const DELAY = 800

const clone = o => JSON.parse(JSON.stringify(o))
const same  = (a, b) => JSON.stringify(a) === JSON.stringify(b)

export class History {

  /**
   * Chargement de l'historique de l'analyse courante, une fois ses
   * systèmes chargés (positions corrigées, numéros de mesure placés)
   */
  static async init(){
    this.ready = false
    this.steps = []
    // Vue du bas de la fenêtre scindée : historique tenu par celle du haut
    if ( IS_MIRROR ) return
    // État d'une étape montré : rien n'est mémorisé
    if ( this.isPreviewing ) {
      try { this.steps = await invoke('history:load') } catch(err) { console.error(err) }
      this.reopenPanel()
      return
    }
    const analyse = Current.analyse
    await new Promise(ok => {
      on('systems:loaded', ok)
      setTimeout(ok, 4000)
    })
    if ( Current.analyse !== analyse ) return
    try {
      this.steps = await invoke('history:load')
      const current = this.snapshot()
      if ( this.steps.length == 0 ) {
        await this.append({kind: 'initial', state: current})
      } else {
        const diff = this.diff(this.stateAt(this.steps.length - 1), current)
        diff && await this.append({kind: 'outside', diff})
      }
      this.state = current
      this.ready = true
    } catch(err) {
      console.error(err)
    }
    this.reopenPanel()
  }

  /* --- Étape montrée (« Montrer l'état ») --- */

  // Index de l'étape dont l'état est montré (ou null), pour l'analyse
  // de dossier +path+
  static get preview(){
    try { return JSON.parse(sessionStorage.getItem(PREVIEW_KEY)) } catch(err) { return null }
  }
  static get previewIndex(){
    const p = this.preview
    return p && Number.isInteger(p.index) ? p.index : null
  }
  static get isPreviewing(){ return null !== this.previewIndex }

  /**
   * Données de l'analyse (cf. main analyse:getCurrent) modifiées pour
   * montrer l'état de l'étape +index+ : marques, positions des systèmes
   * et infos de la construction
   */
  static previewData(data, steps, index){
    this.steps = steps
    const target = this.stateAt(index)
    data.analyse_tags = Object.values(target.marks).map(clone)
    data.systems = (data.systems || []).map(d => Object.assign({}, d, target.systems[d.image_name] || {}))
    data.infos = Object.assign({}, data.infos)
    INFOS_KEYS.forEach(k => k in target.infos ? (data.infos[k] = clone(target.infos[k])) : delete data.infos[k])
    return data
  }

  /**
   * Au chargement : état d'une étape à montrer (cf. App), données de
   * l'analyse modifiées en conséquence
   */
  static async applyPreview(data){
    if ( !data || IS_MIRROR || !this.isPreviewing ) return data
    try {
      const steps = await invoke('history:load')
      const index = this.previewIndex
      // (seulement pour l'analyse dont l'état était montré)
      if ( this.preview.path === data.path && index >= 0 && index < steps.length - 1 ) return this.previewData(data, steps, index)
    } catch(err) { console.error(err) }
    sessionStorage.removeItem(PREVIEW_KEY)
    return data
  }

  // Rechargement de la fenêtre (remplaçable par les tests)
  static reload(){ return invoke('analyse:reload') }

  /**
   * Montre l'état de l'étape +index+ (ou, null, l'état actuel), le
   * panneau rouvert sur +selected+ (undefined : panneau fermé)
   */
  static async showState(index, selected){
    if ( !this.isPreviewing ) {
      await this.capture()
      // (modifications non enregistrées : enregistrées avant)
      if ( Current.analyse && Current.analyse.modified && !(await AnalyseSaver.save()) ) return
    }
    null === index ? sessionStorage.removeItem(PREVIEW_KEY) : sessionStorage.setItem(PREVIEW_KEY, JSON.stringify({index, path: Current.analyse && Current.analyse.data.path}))
    undefined === selected ? sessionStorage.removeItem(PANEL_KEY) : sessionStorage.setItem(PANEL_KEY, JSON.stringify({selected}))
    Current.analyse && (Current.analyse.modified = false)
    await this.reload()
  }

  // Panneau rouvert après un rechargement (et étape sélectionnée)
  static reopenPanel(){
    const raw = sessionStorage.getItem(PANEL_KEY)
    if ( null === raw ) return
    sessionStorage.removeItem(PANEL_KEY)
    let selected = null
    try { selected = JSON.parse(raw).selected } catch(err) {}
    this.show({selected})
  }

  /* --- Suppression d'une étape --- */

  /**
   * Étape +index+ retirée de l'historique : ses changements passent dans
   * l'étape suivante (l'état initial devient celui de l'étape suivante),
   * les retours à une étape renvoient aux nouveaux numéros. La dernière
   * étape (état actuel) ne peut être supprimée.
   */
  static removeStep(index){
    const steps = this.steps
    if ( index < 0 || index >= steps.length - 1 ) return false
    const next = steps[index + 1]
    if ( index == 0 ) {
      const state = this.stateAt(1)
      steps[1] = {time: next.time, kind: 'initial', state}
    } else if ( steps[index].diff ) {
      // Changements de l'étape, puis ceux de la suivante (qui l'emportent)
      const diff = clone(steps[index].diff)
      Object.entries(next.diff || {}).forEach(([part, d]) => {
        diff[part] = Object.assign(diff[part] || {}, clone(d))
      })
      next.diff = diff
    }
    steps.splice(index, 1)
    steps.forEach(step => {
      if ( step.kind != 'restore' ) return
      if ( step.to > index ) --step.to
      else if ( step.to == index ) { step.kind = 'change' ; delete step.to }
    })
    return true
  }
  static async deleteStep(index){
    if ( !this.removeStep(index) ) return
    await invoke('history:save', {steps: this.steps})
    // État montré : l'état actuel, panneau gardé
    if ( this.isPreviewing ) return this.showState(null, null)
    this.show({selected: null})
  }

  // Modification de l'analyse : étape mémorisée un peu plus tard
  static schedule(){
    if ( !this.ready ) return
    clearTimeout(this.timer)
    this.timer = setTimeout(this.capture.bind(this), DELAY)
  }

  static async capture(){
    clearTimeout(this.timer)
    if ( !this.ready ) return
    const current = this.snapshot()
    const diff = this.diff(this.state, current)
    if ( !diff ) return
    this.state = current
    await this.append({kind: 'change', diff})
  }

  static async append(step){
    step.time = Date.now()
    this.steps.push(step)
    await invoke('history:append', {step})
  }

  /**
   * État actuel de l'analyse : {infos, marks: {id: data}, systems:
   * {image_name: data}}
   */
  static snapshot(){
    const infos = {}
    const all = (Current.analyse && Current.analyse.infos) || {}
    INFOS_KEYS.forEach(k => undefined !== all[k] && (infos[k] = clone(all[k])))
    const marks = {}
    AObjet.each(ao => {
      if ( ao.isSystem || !ao.data || undefined === ao.id ) return
      const data = clone(ao.data)
      MARK_IGNORED.forEach(k => delete data[k])
      marks[ao.id] = data
    })
    const systems = {}
    Systeme.getData().forEach(d => systems[d.image_name] = clone(d))
    return {infos, marks, systems}
  }

  // Changements de +a+ à +b+ (valeur null : supprimé), ou null
  static diff(a, b){
    const diff = {}
    ;['infos', 'marks', 'systems'].forEach(part => {
      const pa = a[part] || {}, pb = b[part] || {}
      const d = {}
      Object.keys(pb).forEach(k => same(pa[k], pb[k]) || (d[k] = pb[k]))
      Object.keys(pa).forEach(k => k in pb || (d[k] = null))
      Object.keys(d).length && (diff[part] = d)
    })
    return Object.keys(diff).length ? diff : null
  }

  // État de l'analyse après l'étape d'index +index+
  static stateAt(index){
    let state = {infos: {}, marks: {}, systems: {}}
    for ( let i = 0 ; i <= index ; ++i ) state = this.applyStep(state, this.steps[i])
    return state
  }

  // État +state+ (modifié) après l'étape +step+
  static applyStep(state, step){
    if ( step.state ) return clone(step.state)
    Object.entries(step.diff || {}).forEach(([part, d]) => {
      state[part] || (state[part] = {})
      Object.entries(d).forEach(([k, v]) => null === v ? delete state[part][k] : (state[part][k] = clone(v)))
    })
    return state
  }

  /**
   * Retour à l'état de l'étape +index+ : enregistré (nouvelle étape),
   * puis analyse rechargée
   */
  static async restore(index){
    try {
      const previewing = this.isPreviewing
      previewing || await this.capture()
      // (état montré : l'état actuel est celui de la dernière étape)
      const current = previewing ? this.stateAt(this.steps.length - 1) : this.state
      const target = this.stateAt(index)
      const diff   = this.diff(current, target)
      if ( !diff ) return previewing ? this.showState(null, null) : undefined
      await this.append({kind: 'restore', to: index, diff})
      this.ready = false
      // Marques : verrouillage actuel conservé
      const tags = Object.entries(target.marks).map(([id, data]) => {
        const ao = AObjet.get(id)
        ao && ao.data && ao.data.locked && (data.locked = true)
        return data
      })
      const infos = Object.assign({}, Current.analyse.infos)
      INFOS_KEYS.forEach(k => k in target.infos ? (infos[k] = target.infos[k]) : delete infos[k])
      infos.systems = Systeme.getData().map(d => Object.assign({}, d, target.systems[d.image_name] || {}))
      await invoke('analyse:saveTags', {tags})
      await invoke('analyse:saveInfos', {infos})
      Current.analyse.modified = false
      // Panneau gardé ouvert après le rechargement
      sessionStorage.removeItem(PREVIEW_KEY)
      sessionStorage.setItem(PANEL_KEY, JSON.stringify({selected: null}))
      await this.reload()
    } catch(err) {
      erreur(err.message || err)
    }
  }

  /* --- Panneau de l'historique --- */

  static async show(opts = {}){
    if ( !Current.analyse ) return erreur(t('errors.no_analyse_open'))
    this.isPreviewing || await this.capture()
    this.panel && this.panel.remove()
    const T = k => t(`ui.panels.analysis_history.${k}`)
    const last = this.steps.length - 1
    const shown = this.isPreviewing ? this.previewIndex : last
    const list = DCreate('DIV', {class: 'history-list'})
    // Descriptions (état précédent de chaque étape, de proche en proche)
    const labels = []
    let state = {infos: {}, marks: {}, systems: {}}
    this.steps.forEach((step, i) => {
      labels.push(this.labelOf(step, state))
      state = this.applyStep(state, step)
    })
    // Boutons de l'étape sélectionnée
    const btnDelete  = DCreate('BUTTON', {class: 'btn-delete',  text: T('delete')})
    const btnShow    = DCreate('BUTTON', {class: 'btn-show',    text: T('show')})
    const btnRestore = DCreate('BUTTON', {class: 'btn-restore', text: T('restore_to')})
    let selected = null
    const select = (i) => {
      selected = i
      list.querySelectorAll('div.history-step').forEach(r => r.classList.toggle('selected', Number(r.dataset.index) === i))
      const none = null === i, isLast = i === last
      btnDelete.disabled  = none || isLast
      // État de l'étape montré : « Annuler » (retour à l'état actuel, #499)
      const cancel = this.isPreviewing && i === shown
      btnShow.textContent = cancel ? T('show_cancel') : T('show')
      btnShow.disabled    = none || (!cancel && i === shown)
      btnRestore.disabled = none || isLast
    }
    for ( let i = last ; i >= 0 ; --i ) {
      const step = this.steps[i]
      const row = DCreate('DIV', {class: 'history-step' + (i == last ? ' current' : '') + (i === shown && this.isPreviewing ? ' shown' : ''), 'data-index': String(i), inner: [
          DCreate('SPAN', {class: 'num',   text: String(i + 1)})
        , DCreate('SPAN', {class: 'time',  text: new Date(step.time).toLocaleString()})
        , DCreate('SPAN', {class: 'label', text: labels[i]})
      ]})
      listen(row, 'click', (e) => { e.stopPropagation() ; select(i) })
      list.appendChild(row)
    }
    listen(btnDelete,  'click', (e) => { e.stopPropagation() ; null !== selected && this.deleteStep(selected) })
    // Autre étape montrée (ou, pour la dernière, l'état actuel)
    listen(btnShow,    'click', (e) => { e.stopPropagation() ; null !== selected && this.showState(selected === last || (this.isPreviewing && selected === shown) ? null : selected, selected) })
    listen(btnRestore, 'click', (e) => { e.stopPropagation() ; null !== selected && this.restore(selected) })
    this.panel = DCreate('DIV', {id: 'analysis_history', inner: [
        list
      , DCreate('DIV', {class: 'buttons', inner: [btnDelete, btnShow, btnRestore]})
    ]})
    document.body.appendChild(this.panel)
    addPanelHead(this.panel, {title: T('title'), onClose: () => this.close()})
    listen(this.panel, 'click', (e) => e.stopPropagation())
    select(Number.isInteger(opts.selected) && opts.selected <= last ? opts.selected : null)
  }

  // Fermeture du panneau : état montré abandonné (retour à l'état actuel)
  static close(){
    this.panel && this.panel.remove()
    this.panel = null
    this.isPreviewing && this.showState(null)
  }

  // Description de l'étape +step+ (+before+ : état précédent)
  static labelOf(step, before){
    const T = (k, p) => t(`ui.panels.analysis_history.${k}`, p)
    switch(step.kind){
      case 'initial': return T('initial')
      case 'restore': return T('restore', {n: step.to + 1})
      case 'outside': return T('outside')
    }
    const d = step.diff || {}, parts = []
    const marks = Object.entries(d.marks || {})
    const added   = marks.filter(([id, v]) => v && !before.marks[id])
    const removed = marks.filter(([id, v]) => !v)
    const changed = marks.filter(([id, v]) => v && before.marks[id])
    const one = (key, [id, v]) => T(`${key}_one`, {name: this.markName(v || before.marks[id])})
    added.length   && parts.push(added.length   == 1 ? one('added', added[0])     : T('added_many',   {n: added.length}))
    changed.length && parts.push(changed.length == 1 ? one('changed', changed[0]) : T('changed_many', {n: changed.length}))
    removed.length && parts.push(removed.length == 1 ? one('removed', removed[0]) : T('removed_many', {n: removed.length}))
    d.systems && parts.push(T('systems', {n: Object.keys(d.systems).length}))
    d.infos   && parts.push(T('infos'))
    return parts.join(' · ')
  }

  static markName(data){
    if ( !data ) return '?'
    const type = AMARQUES_TYPES[data.type]
    const content = plainSup(String(data.content || '').replace(/__RET__/g, ' ').trim())
    return (type ? type.name : data.type) + (content ? ` «\u00a0${content.length > 30 ? content.slice(0, 30) + '…' : content}\u00a0»` : '')
  }
}
