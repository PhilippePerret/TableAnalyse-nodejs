/**
 * Commande vocale (manuel, « Commande vocale » ; cf.
 * .claude/commande_vocale.md).
 *
 * Activation : « Options > Commande vocale > Activer » ou « Outils >
 * Commande vocale > Activer » (même bascule) ; modèle téléchargé si
 * besoin, écoute par la fenêtre cachée (main, voice:start). Micro
 * ouvert à l'activation (préférence voice_mic_open) ; ouvert/fermé par
 * deux fois « m » ou « Commande vocale > Micro ouvert ». Picto de
 * l'oreille dans la bande du haut : vert (écoute), gris barré (fermé).
 *
 * Phrase entendue → commande (cf. lib/voiceCommands.js). Les parties
 * d'une commande peuvent être dites en plusieurs fois, à moins du délai de la préférence voice_delay
 * d'intervalle : « fa » (marque « F »), puis « septième » (la marque
 * devient « F7 »).
 */
import { invoke } from './api.js'
import { DGet } from './dom.js'
import { AMark } from './AMark.js'
import { AMark_Editor } from './AMark_Editor.js'
import { AObjet } from './AObjet.js'
import { Analyse } from './Analyse.js'
import { Forme } from './Forme.js'
import { Split } from './Split.js'
import { Liaison } from './Liaison.js'
import { Systeme } from './Systeme.js'
import { AMARQUES_TYPES, TYPES_FORME } from './Constants.js'
import { inTextField } from './KeyboardEvents.js'
import { isCleanRelease } from './KeyRelease.js'
import { setModified } from './Current.js'
import { message, erreur } from './lib/Message.js'
import { t } from './i18n.js'
import { parseCommand, setChordConvention, setHarmonySystem } from './lib/voiceCommands.js'
import { Preferences, pref } from './Preferences.js'

// Délai maximal entre les parties d'une commande, en ms (préférence
// voice_delay, en secondes)
export const voiceDelay = () => Math.round(Number(Preferences.get('voice_delay') ?? 1) * 1000)
// Délai maximal entre les deux « m » (écoute / muette)
const DOUBLE_M_DELAY = 600

// Hauteur naturelle des marques posées à une mesure (manuel, annexe
// « Informations sur les types de marques »)
const ABOVE      = ['acc', 'bbx', 'mot', 'txt', 'ext', 'lay']
const FAR_ABOVE  = ['mod', 'emp']
const BELOW      = ['har', 'cad', 'ped']
// Emplacement dans la mesure → fraction de sa largeur (« fin » : bord
// droit de la marque sur la fin de la mesure)
const PLACES = {debut: 0, quart: 0.25, milieu: 0.5, 'trois-quarts': 0.75, fin: 1}

// Picto de l'oreille (barré : muette)
const EAR_SVG = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'
  + '<path d="M4.5 6.2a4 4 0 0 1 8 0c0 2.3-2.2 2.8-2.2 5a2.2 2.2 0 0 1-4.1 1.1"/>'
  + '<path d="M7 6.4a1.6 1.6 0 0 1 3.1-.4c.2.9-.5 1.4-1 1.8"/>'
  + '<line class="slash" x1="2" y1="2" x2="14" y2="14"/></svg>'

// État de ce qu'a fait une commande, contenu de sa marque compris
const snapshot = done => done ? {...done, content: done.mark ? done.mark.content : undefined} : null

export const Voice = {
  on: false,
  muted: true,
  mouse: {pageX: 0, pageY: 0},
  // Positions de la souris aux débuts de parole (voice:speech, par
  // numéro) : la phrase entendue prend celle de son début (le traitement
  // peut finir après que la souris est partie ailleurs)
  speechMouse: new Map(),
  pending: null, // {text, time, done} : commande en cours (cf. onHeard)

  init(){
    document.addEventListener('mousemove', e => { this.mouse = {pageX: e.pageX, pageY: e.pageY} }, {passive: true})
    document.addEventListener('keyup', this.onKeyUp.bind(this))
    const ear = DGet('#voice-ear')
    ear && (ear.innerHTML = EAR_SVG)
    window.api.on('voice:speech', ({id}) => this.onSpeechStart(id))
    window.api.on('voice:heard', ({text, id}) => this.onHeard(text, Date.now(), id))
    window.api.on('voice:status', d => { d && d.error && (erreur(d.error), this.set(false)) })
    window.api.on('voice:progress', ({received, total}) => total && message(t('messages.voice.download', {pc: Math.round(100 * received / total)})))
    this.updateUI()
  },

  toggle(){ return this.set(!this.on) },

  // Micro ouvert à l'activation (préférence « Micro de commande vocale »)
  micAtActivation(){ return !!Preferences.get('voice_mic_open') },

  async set(on){
    this.on = !!on
    // Micro ouvert à l'activation selon la préférence
    this.muted = !this.micAtActivation()
    this.pending = null
    this.updateUI()
    try {
      if ( this.on ) {
        const res = await invoke('voice:start', {muted: this.muted, system: pref('harmony_system')})
        if ( res === false ) throw new Error('voice')
        message(t('messages.voice.loading'))
      } else {
        await invoke('voice:stop')
      }
    } catch(err) {
      this.on = false
      this.updateUI()
      erreur(err.message)
    }
    this.syncMenu()
  },

  // « Outils > Commande vocale » (Activer/Désactiver, Micro ouvert)
  syncMenu(){
    invoke('menu:voice', {on: this.on, mic: this.on && !this.muted}).catch(() => {})
  },

  // Écoute / muette (deux fois « m »)
  toggleMute(){
    if ( !this.on ) return
    this.muted = !this.muted
    this.pending = null
    invoke('voice:mute', {muted: this.muted}).catch(err => console.error(err))
    this.updateUI()
    this.syncMenu()
  },

  // Deux « m » relâchés de suite (sans clic ni autre touche entre eux)
  onKeyUp(e){
    if ( !this.on || inTextField(e) || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey ) return
    if ( String(e.key).toLowerCase() != 'm' || !isCleanRelease(e) ) { e.key != 'Shift' && (this.lastM = 0) ; return }
    const now = Date.now()
    if ( this.lastM && now - this.lastM < DOUBLE_M_DELAY ) {
      this.lastM = 0
      return this.toggleMute()
    }
    this.lastM = now
  },

  // Picto de la bande du haut, libellés des menus « Commande vocale »
  updateUI(){
    const ear = DGet('#voice-ear')
    if ( ear ) {
      ear.classList.toggle('hidden', !this.on)
      ear.classList.toggle('muted', this.muted)
      ear.title = this.on ? t(this.muted ? 'ui.voice.muted' : 'ui.voice.listening') : ''
    }
    const opt = document.querySelector('select#voice_menu option[value="toggle"]')
    opt && (opt.textContent = t(this.on ? 'ui.voice_menu.deactivate' : 'ui.voice_menu.activate'))
    // « Micro ouvert » : coché micro ouvert, grisé commande désactivée
    const mic = document.querySelector('select#voice_menu option[value="mic"]')
    if ( mic ) {
      mic.dataset.checked = this.on && !this.muted ? 'true' : 'false'
      mic.disabled = !this.on
    }
  },

  help(){
    invoke('app:openManual', {anchor: 'commande-vocale'}).catch(err => console.error(err))
  },

  /**
   * Phrase entendue. Elle complète la commande en cours si elle suit la
   * précédente de moins du délai (voice_delay) (« fa » puis « septième » : la marque
   * « F » devient « F7 »), sinon elle est prise seule. Commande non
   * reconnue : rien (cf. manuel).
   */
  onSpeechStart(id){
    this.speechMouse.set(id, {...this.mouse})
    this.speechMouse.size > 50 && this.speechMouse.delete(this.speechMouse.keys().next().value)
  },

  // Position de la phrase entendue : celle de son début de parole +id+
  // (débuts précédents oubliés), sinon la position courante
  takeSpeechMouse(id){
    const pos = null != id && this.speechMouse.get(id)
    for ( const k of [...this.speechMouse.keys()] ) null != id && k <= id && this.speechMouse.delete(k)
    return pos ? {...pos} : {...this.mouse}
  },

  onHeard(text, now = Date.now(), id = null){
    if ( !this.on || this.muted ) return
    const pos = this.takeSpeechMouse(id)
    // Convention pour les accords (« deux mineur » → « ii », #504)
    setChordConvention(pref('chord_convention'))
    // Système des harmonies (basse chiffrée : « quarte et sixte » → « 46 »)
    setHarmonySystem(pref('harmony_system'))
    // Supprimer, annuler, annuler la commande : toujours seules
    const ctl = parseCommand(text)
    if ( ctl && ['delete', 'undo', 'cancel'].includes(ctl.kind) ) return this.control(ctl.kind, now)
    const prev = this.pending && now - this.pending.time < voiceDelay() ? this.pending : null
    let words = prev ? `${prev.text} ${text}` : text
    let cmd = parseCommand(words)
    let done = prev && prev.done
    if ( !cmd && prev ) { words = text ; cmd = parseCommand(text) ; done = null }
    clearTimeout(this.timer)
    if ( !cmd ) return (this.pending = null)
    // (états précédents de la commande, pour « annuler » : un par
    // opération faite, pas pour une partie encore incomplète)
    const chained = !!prev && words != text
    const history = chained ? prev.history.slice() : []
    const doneText = chained ? prev.doneText : null
    this.pending = {text: words, time: now, done, history, doneText}
    if ( cmd === 'partial' ) return
    chained && prev.doneText && history.push({text: prev.doneText, done: snapshot(prev.done)})
    this.pending.doneText = words
    // Marque sans sa valeur (« accord ») : la suite peut venir ; sinon,
    // au bout du délai, elle est créée et ouverte en édition
    if ( cmd.open ) {
      this.timer = setTimeout(() => { this.pending = null ; this.heardMouse = pos ; this.last = this.execute(cmd, done) }, voiceDelay())
      return
    }
    this.heardMouse = pos
    this.last = this.pending.done = this.execute(cmd, done)
  },

  /**
   * « supprimer » : marques sélectionnées (ou liaison), sans validation.
   * « annuler » : dernière partie dite de la commande en cours (p.e. le
   * sous-type) ; commande finie (ou d'une seule partie) : toute la
   * commande. « annuler la commande » : la commande en cours ou, sinon,
   * la dernière exécutée.
   */
  control(kind, now){
    clearTimeout(this.timer)
    if ( kind == 'delete' ) {
      Liaison.selected ? AObjet.removeMarks([Liaison.selected]) : AObjet.removeCurrentSelection()
      return
    }
    const prev = this.pending && now - this.pending.time < voiceDelay() ? this.pending : null
    if ( kind == 'undo' && prev && prev.history.length ) {
      const state = prev.history.pop()
      prev.done = this.revert(prev.done, state.done)
      prev.text = prev.doneText = state.text
      prev.time = now
      this.last = prev.done
      return
    }
    this.undoDone(prev ? prev.done : this.last)
    this.pending = null
    this.last = null
  },

  // Retour de ce qu'a fait +cur+ à l'état +old+ (cf. snapshot)
  // @return ce qui est fait après retour
  revert(cur, old){
    if ( cur && cur.mark && old && old.mark === cur.mark && undefined !== old.content ) {
      cur.mark.content = old.content
      setModified()
      return old
    }
    this.undoDone(cur)
    if ( !old || !old.cmd ) return null
    return this.execute(old.cmd, {event: old.event})
  },

  /**
   * Commande suivante : la création restée ouverte par la commande
   * précédente (liste des sous-types, champ…) est abandonnée, la marque
   * restée en édition garde sa valeur (champ fermé)
   */
  closeOpen(){
    const open = this.open
    this.open = null
    if ( !open ) return
    if ( !open.result.mark ) open.editor.abort()
    else {
      const ed = open.result.mark.editor
      ed && ed.obj && !ed.obj.classList.contains('hidden') && ed.hide()
    }
    // (champ fermé : il ne garde pas le clavier, cf. raccourcis, « m m »)
    const el = document.activeElement
    el && el !== document.body && !el.checkVisibility() && el.blur()
  },

  // Défait ce qu'a fait une commande (+done+, cf. execute)
  undoDone(done){
    if ( !done ) return
    if ( done.mark && AObjet.get(done.mark.id) ) AObjet.remove(done.mark)
    if ( done.goto ) window.scrollTo({top: done.scrollFrom})
    if ( done.split ) Split.toggle()
  },

  /**
   * Exécution de la commande +cmd+. +done+ : ce qu'a fait la commande
   * qu'elle complète (une marque est modifiée plutôt que recréée).
   * @return ce qui a été fait ({mark, event, cmd}, {goto}, {split}) ou null
   */
  execute(cmd, done){
    if ( !Analyse.current ) return null
    this.closeOpen()
    switch(cmd.kind){
      case 'split':
        Split.toggle()
        return {split: true, cmd}
      case 'goto': {
        const scrollFrom = window.scrollY
        Forme.gotoMeasureNumber(cmd.measure) || message(t('messages.measure_not_found', {num: cmd.measure}))
        return {goto: cmd.measure, scrollFrom, cmd}
      }
      case 'mark':
        return this.placeMark(cmd, done)
    }
    return null
  },

  /**
   * Marque de la commande +cmd+, sous la souris ou à la mesure dite.
   * Elle complète la marque +done.mark+ de la commande précédente :
   * même type, même endroit → contenu changé ; sinon remplacée.
   */
  placeMark(cmd, done){
    const prevMark = done && done.mark && AObjet.get(done.mark.id) ? done.mark : null
    if ( prevMark ) {
      const same = prevMark.type == cmd.type && prevMark.subtype == cmd.subtype && JSON.stringify(done.cmd.at) == JSON.stringify(cmd.at)
      if ( same && cmd.content ) {
        prevMark.content = cmd.content
        setModified()
        return {...done, cmd}
      }
      AObjet.remove(prevMark)
    }
    const place = cmd.at ? this.placeAtMeasure(cmd) : null
    if ( cmd.at && !place ) return null
    const event = place ? place.event : (done && done.event) || this.mouseEvent()
    const result = {event, cmd, mark: null}
    const editor = new AMark_Editor({
        event
      , type:    cmd.type
      , subtype: cmd.subtype
      , content: cmd.content
        // Valeur non dite : valeur par défaut, puis la marque s'ouvre en
        // édition (extrait : mesures demandées par l'éditeur)
      , defaultContent: cmd.type != 'ext'
      , onReleaseMethod: data => {
          const mark = AMark.createNew(event, data)
          if ( !mark ) return
          result.mark = mark
          place && place.after && place.after(mark)
          // (valeur par défaut seulement : jamais un contenu automatique,
          // p.e. cadence, type de note ; note de texte : lettre ou numéro
          // suivant, #483)
          undefined === cmd.content && editor.isRequiringContent && !editor.hasAutoContent && !['ext', 'ntx'].includes(cmd.type) && mark.edit()
        }
    })
    this.open = {editor, result}
    editor.proceed()
    return result
  },

  // « Évènement » de la position de la souris (cf. AMark_Editor#position)
  mouseEvent(){
    const {pageX, pageY} = this.heardMouse || this.mouse
    return {pageX, pageY, clientX: pageX - window.scrollX, clientY: pageY - window.scrollY, altKey: false}
  },

  /**
   * Endroit de la marque de +cmd+ à la mesure +cmd.at.measure+ :
   * horizontalement, à son emplacement (début, quart, milieu, trois
   * quarts, fin) ; verticalement, à la hauteur des marques du même type
   * du système, sinon à sa hauteur naturelle. Mesure hors de la fenêtre :
   * la table y défile.
   * @return {event, after} ou null (mesure introuvable)
   */
  placeAtMeasure(cmd){
    const {measure, place} = cmd.at
    const found = Forme.measureMarks.find(m => m.number == measure)
    if ( !found ) {
      message(t('messages.measure_not_found', {num: measure}))
      return null
    }
    const sys = Systeme.getSystemeAssociated(found.mark)
    if ( !sys ) return null
    const visible = r => r.top >= 0 && r.bottom <= window.innerHeight
    if ( !visible(sys.obj.getBoundingClientRect()) ) Forme.gotoMeasureNumber(measure)
    const list  = Forme.measureMarksOf(sys)
    const index = list.indexOf(found.mark)
    const start = Forme.measureRect(found.mark).left
    const end   = index + 1 < list.length ? Forme.measureRect(list[index + 1]).left : Forme.systemEndX(sys)
    const x = start + PLACES[place] * (end - start)
    const v = this.naturalTop(cmd.type, sys)
    const dt = AMARQUES_TYPES[cmd.type] || {}
    // (marque de forme : endroit du « clic », cf. Forme.placeOnMeasure ;
    // hauteur réglée par sa préférence)
    const isForm = cmd.type == 'frm' && !TYPES_FORME[cmd.subtype].frame
    // Fin de portion (cadre) : bord droit sur la fin de la mesure
    const toEnd = place == 'fin' || (cmd.type == 'frm' && !!TYPES_FORME[cmd.subtype].startOf && place == 'debut')
    const xx = toEnd ? end : x
    const pageX = isForm ? xx + window.scrollX + (toEnd ? -2 : 2) : xx + window.scrollX + 40 - (dt.ajustX || 0)
    const pageY = v.y + window.scrollY + 40 - (dt.ajustY || 0) - (v.align == 'bottom' ? 40 : 0)
    const event = {pageX, pageY, clientX: pageX - window.scrollX, clientY: pageY - window.scrollY, altKey: false}
    // Marque créée (sa taille est connue) : bord haut, bas ou milieu sur
    // la hauteur voulue ; « fin » : bord droit sur la fin de la mesure
    const after = isForm ? null : mark => {
      const z = mark.obj.currentCSSZoom || 1
      const r = mark.obj.getBoundingClientRect()
      const edge = {top: r.top, bottom: r.bottom, middle: (r.top + r.bottom) / 2}[v.align]
      mark.top  = Math.round(mark.top + (v.y - edge) / z)
      toEnd && (mark.left = Math.round(mark.left + (end - r.right) / z))
      mark.ajustePosition(mark.left, mark.top)
    }
    return {event, after}
  },

  /**
   * Hauteur (écran) d'une marque du type +type+ posée sur le système
   * +sys+ : {y, align} (bord 'top', 'bottom' ou 'middle' de la marque
   * sur y). Celle des marques du même type du système, sinon au-dessus,
   * très au-dessus, en dessous ou dans la portée (selon le type).
   */
  naturalTop(type, sys){
    const same = AObjet.select(ao => ao.type == type && ao.obj && !(ao.data && ao.data.line) && Systeme.getSystemeAssociated(ao) === sys)
    if ( same.length ) return {y: same[0].obj.getBoundingClientRect().top, align: 'top'}
    // (signes le plus haut et le plus bas du système, cf. Systeme#computeInk)
    const r = sys.inkRect
    if ( type == 'frm' )            return {y: r.top - 90, align: 'bottom'}
    if ( FAR_ABOVE.includes(type) ) return {y: r.top - 50, align: 'bottom'}
    if ( ABOVE.includes(type) )     return {y: r.top - 8, align: 'bottom'}
    if ( BELOW.includes(type) )     return {y: r.bottom + 8, align: 'top'}
    return {y: (r.top + r.bottom) / 2, align: 'middle'}
  }
}
