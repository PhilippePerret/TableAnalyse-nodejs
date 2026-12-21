import { AObjet } from './AObjet.js'
import { on } from './events.js'
import { Forme } from './Forme.js'
import { Systeme } from './Systeme.js'
import { Current } from './Current.js'
import { invoke } from './api.js'
import { message, erreur } from './lib/Message.js'
import { t } from './i18n.js'
import { pref } from './Preferences.js'
import { Pagination } from './Pagination.js'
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
// ({mesure(<v>)}, {mesures(<v>)} : cf. MEASURE_REF_REG)
const MEASURE_SUFFIX = /^(.+)-(start|end|length|count)$/

const VARIABLE_REG = /\{([\p{L}\p{N}_\-]+)\}/gu
// Fichier inclus (#477) : {include(<chemin relatif>)}, {include(<chemin>)
// no-num} (pages de l'export qui le contiennent non numérotées), {include(
// <chemin>) num} (numérotées). Chemin relatif au dossier de l'analyse (il
// peut en sortir : « ../ »), jamais absolu. Texte au format des textes.
export const INCLUDE_REG = /\{\s*include\(\s*([^)]+?)\s*\)(?:\s+(no-num|num))?\s*\}/gi
// Mesure(s), système(s), page(s) d'une marque : {mesure(<ref>)},
// {mesures(<ref>)}, {systeme(<ref>)}, {page(<ref>)}… +ref+ : variable
// d'une ou plusieurs marques (#401), sinon note de texte (« a » : lettre
// dans un cercle, « 1 » : numéro entre crochets, #465)
const REF_REG = /\{\s*(mesures?|syst[eè]mes?|pages?)\(\s*([\p{L}\p{N}_\-]+)\s*\)\s*\}/gu
// Liens vers des mesures (#522) : « {m12} », « {m12-20} » seulement
// (« {mesure(1)} » : mesure de la note de texte 1, #465)
const MEASURE_LINK_REG = /\{\s*m(\d+)(?:-(\d+))?\s*\}/gu
// (lien : marqueurs, mis en forme après l'échappement du texte, cf.
// Variables.linkify)
const LINK_OPEN = '\uE000', LINK_MID = '\uE001', LINK_CLOSE = '\uE002'
const REF_KIND = w => w.startsWith('mes') ? 'measure' : (w.startsWith('page') ? 'page' : 'system')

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
    // (pages de l'export : à recalculer quand l'analyse change)
    on('analyse:modified', () => Pagination.invalidate())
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
   * Mesures des marques +marks+ :
   * - une marque de forme (portion) : {first, last} de la portion ;
   * - une autre marque : {first, last} de sa mesure ;
   * - plusieurs marques : {list} de leurs mesures (dans l'ordre).
   * @return null si aucune n'est (encore) connue
   */
  static measuresOfMarks(marks){
    if ( marks.length == 1 ) {
      const mark = marks[0]
      const start = mark.isForme && Forme.portionStartOf(mark)
      return start ? Forme.rangeOf(start) : (n => null === n || undefined === n ? null : {first: n, last: n})(Forme.measureOf(mark))
    }
    const nums = marks.map(mk => Forme.measureOf(mk)).filter(n => null !== n && undefined !== n)
    return nums.length ? {list: nums, first: nums[0], last: nums[nums.length - 1]} : null
  }

  /**
   * Valeur d'une variable de mesure (#401) : {<v>-start}, {<v>-end},
   * {<v>-length} (portion de forme : nombre de mesures ; plusieurs
   * marques : vide), {<v>-count} (nombre de marques de la variable,
   * #405). Les mesures elles-mêmes : {mesure(<v>)} (cf. measureRef).
   * @return undefined si +name+ n'en est pas une
   */
  static measureValueOf(name){
    const m = String(name).match(MEASURE_SUFFIX)
    if ( !m ) return undefined
    const [, base, kind] = m
    const marks = this.marksOf(base)
    if ( !marks.length ) return undefined
    if ( kind == 'count' ) return String(marks.length)
    const r = this.measuresOfMarks(marks)
    if ( !r ) return ''
    switch(kind){
      case 'start':  return String(r.first)
      case 'end':    return String(r.last)
      case 'length': return r.list ? '' : String(r.last - r.first + 1)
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
   * Marques désignées par +ref+ : celles de la variable +ref+ (#401),
   * sinon la note de texte +ref+ (#465) ; [] (relevé dans
   * this.missingNotes) si aucune
   */
  static marksOfRef(ref){
    ref = String(ref).trim()
    let marks = this.marksOf(ref)
    if ( !marks.length ) marks = this.textNotesOf(ref)
    marks.length || this.missingNotes.add(ref)
    return marks
  }

  // « 3 », « 3-5 » (+range+ : [premier, dernier]), « 3, 7 et 12 »
  static listText(nums){
    const list = [...new Set(nums)]
    return list.length == 1 ? String(list[0]) : `${list.slice(0, -1).join(', ')} ${t('ui.variables.and')} ${list[list.length - 1]}`
  }
  // « mes. 12 » / « mesure 12 », « mesures 3 et 7 » (+kind+ : measure,
  // system, page ; préférence « Dans les textes », measure_in_texts)
  static refText(kind, txt, several){
    const K = {measure: ['measures_abbr', 'measure_word', 'measures_word'], system: ['system_abbr', 'system_word', 'systems_word'], page: ['page_abbr', 'page_word', 'pages_word']}[kind]
    const mode = pref('measure_in_texts')
    const word = mode != 'full' ? K[0] : (several ? K[2] : K[1])
    // (« mes 12 » : abréviation sans son point, #507)
    const w = t(`ui.variables.${word}`)
    return `${mode == 'abbr_nodot' ? w.replace(/\.$/, '') : w} ${txt}`
  }

  /**
   * {mesure(<ref>)}, {mesures(<ref>)} : mesure(s) des marques +ref+ :
   * « mes. 12 », « mes. 12-30 » (portion de forme), « mes. 3, 7 et 12 »
   * (plusieurs marques) ; « mesure 12 », « mesures 3 et 7 » suivant la
   * préférence « Dans les textes » (measure_in_texts).
   * @return null si aucune marque +ref+ ; undefined si la mesure n'est pas
   * (encore) connue
   */
  // Liens vers des mesures (#522) : marqueurs → <span class="goto-measure">
  static linkify(html){
    return String(html ?? '').replace(new RegExp(`${LINK_OPEN}(\\d+)${LINK_MID}(.*?)${LINK_CLOSE}`, 'gs'), '<span class="goto-measure" data-measure="$1">$2</span>')
  }
  static measureRef(ref){
    const marks = this.marksOfRef(ref)
    if ( !marks.length ) return null
    const r = this.measuresOfMarks(marks)
    if ( !r ) return undefined
    if ( r.list ) return this.refText('measure', this.listText(r.list), new Set(r.list).size > 1)
    return this.refText('measure', r.first == r.last ? String(r.first) : `${r.first}-${r.last}`, r.first != r.last)
  }

  /**
   * {systeme(<ref>)} : système(s) des marques +ref+ (numéro d'ordre),
   * « syst. 3 » ou « système 3 », « systèmes 2 et 5 »
   */
  static systemRef(ref){
    const marks = this.marksOfRef(ref)
    if ( !marks.length ) return null
    const nums = marks.map(m => Systeme.all.indexOf(Systeme.getSystemeAssociated(m)) + 1).filter(n => n > 0)
    if ( !nums.length ) return undefined
    return this.refText('system', this.listText(nums), new Set(nums).size > 1)
  }

  /**
   * {page(<ref>)} : page(s) de l'export des marques +ref+ (réglages de
   * l'export enregistrés, cf. Pagination), « p. 12 » ou « page 12 »,
   * « pages 3 et 8 ». undefined tant que les pages ne sont pas calculées
   * (calcul lancé par refresh)
   */
  static pageRef(ref){
    const marks = this.marksOfRef(ref)
    if ( !marks.length ) return null
    const nums = marks.map(m => Pagination.pageOf(m)).filter(n => n > 0)
    if ( !nums.length ) return undefined
    return this.refText('page', this.listText(nums.sort((a, b) => a - b)), new Set(nums).size > 1)
  }

  // Note de texte +ref+ : lettre dans un cercle (« a », « aa ») ou numéro
  // entre crochets (« 1 »), [] si aucune
  static textNotesOf(ref){
    ref = String(ref).trim().toLowerCase()
    if ( !/^([a-z]+|\d+)$/.test(ref) ) return []
    const sub = /^\d+$/.test(ref) ? 'n' : 'l'
    return AObjet.select(ao => ao.isMark && ao.type == 'ntx' && ao.subtype == sub && String(ao.content || '').trim().toLowerCase() == ref).slice(0, 1)
  }
  static missingNotes = new Set()

  // Fichiers inclus (#477) : chemin => contenu (null : introuvable ou
  // refusé), relus à chaque actualisation (cf. refresh)
  static includes = new Map()
  static async loadInclude(rel){
    if ( this.loadingIncludes.has(rel) ) return
    this.loadingIncludes.add(rel)
    let content = null
    try { content = await invoke('analyse:readInclude', {rel}) } catch(err) { content = null }
    // (lignes : comme dans le texte des marques)
    null !== content && (content = String(content).replace(/\n/g, '__RET__'))
    this.loadingIncludes.delete(rel)
    const before = this.includes.get(rel)
    this.includes.set(rel, content)
    if ( null === content && !this.includeErrors.has(rel) ) {
      this.includeErrors.add(rel)
      erreur(t('errors.include_missing', {path: rel}))
    }
    if ( null !== content ) this.includeErrors.delete(rel)
    before !== content && this.refreshMarks()
  }
  static loadingIncludes = new Set()
  // true pendant la fabrication de l'export : fichiers inclus remplacés
  // par leur texte (#514)
  static expandIncludes = false
  // @return le code HTML du contenu de +mark+, fichiers inclus remplacés
  // par leur texte (export, #514)
  static expandedContentOf(mark){
    this.expandIncludes = true
    try { return mark.formated_content } finally { this.expandIncludes = false }
  }
  static hasInclude(str){ return new RegExp(INCLUDE_REG.source, 'i').test(String(str || '')) }
  // Copie +copy+ de la table (export) : textes incluant un fichier
  // remplacés par le texte du fichier (#514)
  static expandIncludesIn(copy){
    AObjet.each(ao => {
      if ( !ao.isMark || !ao.obj || !this.hasInclude(ao.content) ) return
      const span = copy.querySelector(`#${ao.obj.id} span.content`)
      span && (span.innerHTML = this.expandedContentOf(ao))
    })
  }
  static includeErrors = new Set()

  // @return +str+ dont les variables connues sont remplacées
  static replaceIn(str){
    if ( !str || !String(str).includes('{') ) return str
    // (fichier inclus : sur la table, seul le code apparaît ; texte
    // ajouté seulement à l'export, cf. expandIncludes, #514)
    str = String(str).replace(INCLUDE_REG, (tout, rel) => {
      const key = rel.trim()
      if ( !this.includes.has(key) ) { this.loadInclude(key) ; return tout }
      const content = this.includes.get(key)
      return null === content || !this.expandIncludes ? tout : content
    })
    str = String(str).replace(MEASURE_LINK_REG, (tout, a, b) => {
      const first = Number(a), last = Number(b || first)
      const text = this.refText('measure', first == last ? String(first) : `${first}-${last}`, first != last)
      return `${LINK_OPEN}${first}${LINK_MID}${text}${LINK_CLOSE}`
    })
    str = String(str).replace(REF_REG, (tout, w, ref) => ({measure: () => this.measureRef(ref), system: () => this.systemRef(ref), page: () => this.pageRef(ref)})[REF_KIND(w)]() ?? tout)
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
    // (fichiers inclus relus : modifiés hors de l'application, #477)
    ;[...this.includes.keys()].forEach(rel => this.loadInclude(rel))
    this.refreshMarks()
    // Notes de texte introuvables ({mesure(x)}) : signalées une fois
    // (de nouveau si elles manquent encore après avoir été trouvées), #465
    const shown = this._missingShown || new Set()
    const fresh = [...this.missingNotes].filter(r => !shown.has(r))
    fresh.length && erreur(fresh.map(ref => t('errors.marks.measure_ref_missing', {ref})).join('<br>'))
    this._missingShown = new Set(this.missingNotes)
    this.updateMenus()
    // Pages de l'export demandées par un texte : calculées, puis textes
    // réécrits
    if ( Pagination.stale && Pagination.needed ) Pagination.compute().then(() => Pagination.stale || this.refresh())
  }

  // Marques dont le texte contient une variable : réaffichées
  static refreshMarks(){
    AObjet.each(ao => {
      if ( ao.isMark && ao.contentSpan && String(ao.content || '').includes('{') ) {
        ao.contentSpan.innerHTML = ao.formated_content
      }
    })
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
