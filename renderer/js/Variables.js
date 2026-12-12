import { AObjet } from './AObjet.js'
import { on } from './events.js'
import { Forme } from './Forme.js'
import { Systeme } from './Systeme.js'
import { Current } from './Current.js'
import { invoke } from './api.js'
import { message, erreur } from './lib/Message.js'
import { t } from './i18n.js'
import { pref } from './Preferences.js'
/**
 * Variables des textes
 * --------------------
 *
 * Dans le texte d'une marque, `{<variable>}` est remplacé par :
 *    - une donnée de l'analyse (titre de la pièce, compositeur, titre
 *      de l'analyse, analyste) ;
 *    - le nom du motif qui définit cette variable (champ « Variable »
 *      de l'édition d'un motif).
 * Une variable inconnue reste telle quelle.
 */

// Variables des infos de l'analyse → propriété de infos.yaml
const INFOS_VARIABLES = {
    'title':          'piece_title'
  , 'composer':       'composer'
  , 'analysis-title': 'analyse_title'
  , 'analyst':        'analyst'
}

// Toute marque peut définir une variable (son texte) : motif, forme…
// (#400, #401) ; plusieurs marques peuvent avoir la même (variable
// « multi-marques »)
const hasVariable = ao => ao.isMark && !!ao.data.variable
// Suffixes des variables de mesure (#401) : {<variable>-start}…
const MEASURE_SUFFIX = /^(.+)-(start|end|mesures|measures|length|count)$/

const VARIABLE_REG = /\{([\p{L}\p{N}_\-]+)\}/gu
// Mesure d'une note de texte (#465) : {mesure(a)} (lettre dans un
// cercle), {mesure(1)} (numéro entre crochets)
const NOTE_MEASURE_REG = /\{\s*mesure\(\s*([a-zA-Z]+|\d+)\s*\)\s*\}/g

export class Variables {

  // Variables personnalisées de l'analyse (#399) : [{name, value}]
  // (fichier variables.yaml, panneau « Variables », cf. VariablesPanel)
  static custom = []

  // Variables de mesure (#401) : textes actualisés quand les marques
  // bougent (analyse modifiée)
  static watchChanges(){
    if ( this._watching ) return
    this._watching = true
    const later = () => {
      clearTimeout(this._refreshTimer)
      this._refreshTimer = setTimeout(() => this.refresh(), 300)
    }
    on('analyse:modified', later)
    // (ouverture : mesures lisibles seulement une fois les systèmes et
    // leurs numéros placés, #405)
    on('systems:loaded', () => this.refresh())
    on('variables:refresh', () => this.refresh())
  }

  static async loadCustom(){
    this.watchChanges()
    try { this.custom = await invoke('analyse:getVariables') || [] } catch(err) { console.error(err) ; this.custom = [] }
    this.refresh()
    return this.custom
  }
  static async saveCustom(list){
    this.custom = list.map(({name, value}) => ({name, value: String(value ?? '')}))
    await invoke('analyse:saveVariables', {variables: this.custom})
    this.refresh()
  }
  static customOf(name){ return this.custom.find(v => v.name == name) }

  /**
   * @return le nom de variable +name+ nettoyé (accolades et espaces
   * retirés), ou '' s'il n'est pas valide
   */
  static clean(name){
    name = String(name || '').trim().replace(/^\{|\}$/g, '').trim()
    return /^[\p{L}\p{N}_\-]+$/u.test(name) ? name : ''
  }

  // @return true si +name+ est une variable des infos de l'analyse
  static isReserved(name){
    return name in INFOS_VARIABLES
  }

  // @return la (première) marque qui définit la variable +name+ (autre
  // que +except+)
  static motifOf(name, except){
    return this.marksOf(name, except)[0]
  }
  // @return les marques de la variable +name+, dans l'ordre de la
  // partition (système, puis de gauche à droite)
  static marksOf(name, except){
    const marks = AObjet.select(ao => hasVariable(ao) && ao.data.variable == name && ao !== except)
    const sysIndex = m => { const s = Systeme.getSystemeAssociated(m) ; return s ? s.index : Infinity }
    return marks.sort((a, b) => (sysIndex(a) - sysIndex(b)) || (a.left - b.left))
  }

  /**
   * Valeur d'une variable de mesure (#401) : {<v>-start}, {<v>-end},
   * {<v>-mesures} (ou -measures), {<v>-length}, {<v>-count} (nombre de
   * marques de la variable, #405).
   * - Une marque de forme (portion) : première et dernière mesures de la
   *   portion, « mes. 12-30 », nombre de mesures.
   * - Une autre marque : sa mesure.
   * - Plusieurs marques (même variable) : mesure de la première, de la
   *   dernière, liste « mes. 3, 7 et 12 », longueur vide.
   * @return undefined si +name+ n'en est pas une
   */
  static measureValueOf(name){
    const m = String(name).match(MEASURE_SUFFIX)
    if ( !m ) return undefined
    const [, base, kind] = m
    const marks = this.marksOf(base)
    if ( !marks.length ) return undefined
    if ( kind == 'count' ) return String(marks.length)
    const abbr = t('ui.variables.measures_abbr')
    if ( marks.length == 1 ) {
      const mark = marks[0]
      const start = mark.isForme && Forme.portionStartOf(mark)
      const range = start ? Forme.rangeOf(start) : (n => null === n ? null : {first: n, last: n})(Forme.measureOf(mark))
      if ( !range ) return ''
      switch(kind){
        case 'start':  return String(range.first)
        case 'end':    return String(range.last)
        case 'length': return String(range.last - range.first + 1)
        default:       return `${abbr} ${range.first == range.last ? range.first : `${range.first}-${range.last}`}`
      }
    }
    const nums = marks.map(mk => Forme.measureOf(mk)).filter(n => null !== n)
    if ( !nums.length ) return ''
    switch(kind){
      case 'start':  return String(nums[0])
      case 'end':    return String(nums[nums.length - 1])
      case 'length': return ''
      default: {
        const list = [...new Set(nums)]
        const txt = list.length == 1 ? String(list[0]) : `${list.slice(0, -1).join(', ')} ${t('ui.variables.and')} ${list[list.length - 1]}`
        return `${abbr} ${txt}`
      }
    }
  }

  // @return la valeur de la variable +name+, ou undefined (inconnue)
  static valueOf(name){
    if ( this.isReserved(name) ) {
      const infos = (Current.analyse && Current.analyse.infos) || {}
      return infos[INFOS_VARIABLES[name]] || ''
    }
    const own = this.customOf(name)
    if ( own ) return String(own.value ?? '')
    const motif = this.motifOf(name)
    if ( motif ) return String(motif.content || '')
    return this.measureValueOf(name)
  }

  /**
   * Mesure de la note de texte +ref+ (« a », « 1 »), #465 : « mes. 12 » ;
   * null si aucune note +ref+ (relevée dans this.missingNotes) ;
   * undefined si sa mesure n'est pas (encore) connue
   */
  static textNoteMeasure(ref){
    ref = String(ref).trim().toLowerCase()
    const sub = /^\d+$/.test(ref) ? 'n' : 'l'
    const mark = AObjet.select(ao => ao.isMark && ao.type == 'ntx' && ao.subtype == sub && String(ao.content || '').trim().toLowerCase() == ref)[0]
    if ( !mark ) { this.missingNotes.add(ref) ; return null }
    const n = Forme.measureOf(mark)
    const word = pref('measure_in_texts') == 'full' ? t('ui.variables.measure_word') : t('ui.variables.measures_abbr')
    return null === n || undefined === n ? undefined : `${word} ${n}`
  }
  static missingNotes = new Set()

  // @return +str+ dont les variables connues sont remplacées
  static replaceIn(str){
    if ( !str || !String(str).includes('{') ) return str
    str = String(str).replace(NOTE_MEASURE_REG, (tout, ref) => this.textNoteMeasure(ref) ?? tout)
    return String(str).replace(VARIABLE_REG, (tout, name) => {
      const value = this.valueOf(name)
      return undefined === value ? tout : value
    })
  }

  /**
   * Réaffiche les marques dont le texte contient une variable (après
   * modification des infos de l'analyse ou d'un motif)
   */
  static refresh(){
    this.missingNotes = new Set()
    AObjet.each(ao => {
      if ( ao.isMark && ao.contentSpan && String(ao.content || '').includes('{') ) {
        ao.contentSpan.innerHTML = ao.formated_content
      }
    })
    // Notes de texte introuvables ({mesure(x)}) : signalées une fois
    // (de nouveau si elles manquent encore après avoir été trouvées), #465
    const shown = this._missingShown || new Set()
    const fresh = [...this.missingNotes].filter(r => !shown.has(r))
    fresh.length && erreur(fresh.map(ref => t('errors.marks.text_note_missing', {ref})).join('<br>'))
    this._missingShown = new Set(this.missingNotes)
    this.updateMenus()
  }

  /**
   * Noms des variables : {general} (infos de l'analyse), {motifs}
   * (variables des motifs, par ordre alphabétique)
   */
  static get names(){
    const motifs = new Set()
    AObjet.each(ao => hasVariable(ao) && motifs.add(ao.data.variable))
    return {general: Object.keys(INFOS_VARIABLES), custom: this.custom.map(v => v.name).sort((a, b) => a.localeCompare(b)), motifs: [...motifs].sort((a, b) => a.localeCompare(b))}
  }

  // `{<name>}` copié dans le presse-papier (message temporaire)
  static copy(name){
    const text = `{${name}}`
    invoke('clipboard:write', {text})
      .then(() => message(t('messages.variable_copied', {text}), {duration: 3000}))
      .catch(err => erreur(err.message))
  }

  // Menu « Outils > Variable » actualisé quand les variables changent
  static updateMenus(){
    const names = this.names
    const key = JSON.stringify(names)
    if ( key == this._menusKey ) return
    this._menusKey = key
    invoke('menu:variables', names).catch(err => console.error(err))
  }
}
