import { DCreate, DGet, listen } from './dom.js'
import { message } from './lib/Message.js'
import { Panneau } from './Panneau.js'
import { pref, Preferences } from './Preferences.js'
import { on } from './events.js'
import { invoke, onMain } from './api.js'
import { Current, setModified } from './Current.js'
import { FormeBuilder } from './FormeBuilder.js'
import { AObjet } from './AObjet.js'
import { Systeme } from './Systeme.js'
import { Editeur } from './Editeur.js'
import { TYPES_FORME, formLevel } from './Constants.js'
import { t } from './i18n.js'
import { splitInset } from './handies.js'
import { plainSup } from './lib/exposants.js'
/**

  Forme
  -----
  Menu « Forme » de la barre de menus : aller à une mesure, voir
  (déplier) les marques de forme, construire la forme.

*/
export class Forme {

  /**
   * Noms des portions affichés (« Forme > Voir la forme », « Options >
   * Afficher noms des portions »), enregistré avec l'analyse. Masqués
   * par défaut.
   */
  static get shown(){ return pref('show_form_names') }

  /**
   * Au lancement : forme construite (préférence form_built) redessinée
   * dès que les systèmes sont chargés
   */
  static init(){
    // Sous-types proposés : bornes, cadres (menu Forme > Marques, #280)
    this.marks = {bounds: true, frames: true}
    invoke('forme:getMarks').then(m => m && (this.marks = m)).catch(err => console.error(err))
    onMain('forme:marks', m => { this.marks = m })
    on('systems:loaded', () => {
      this.syncMenus()
      pref('form_built') && FormeBuilder.build()
      this.updatePortionsMenu()
    })
    // Menu « Forme > Aller à la portion » (#354)
    on('analyse:modified', () => {
      clearTimeout(this._portionsTimer)
      this._portionsTimer = setTimeout(() => { this.updatePortionsMenu() ; this.syncMenus() }, 300)
    })
    onMain('forme:gotoMeasure', num => this.gotoMeasureNumber(num))
  }

  /**
   * Début de la portion d'une marque de forme : la marque elle-même ou,
   * pour une fin de portion, sa marque de début (ou null)
   */
  static portionStartOf(mark){
    if ( !mark || !mark.isForme ) return null
    if ( TYPES_FORME[mark.subtype].level ) return mark
    return AObjet.select(ao => ao.isForme && ao.id == mark.data.start)[0] || null
  }

  /**
   * Première et dernière mesures de la portion qui commence à la marque
   * +start+ (cf. endOf pour la fin), ou null. +last+ : dernière mesure
   * de la pièce.
   */
  static rangeOf(start, last = this.lastMeasure){
    const first = this.measureOf(start)
    if ( null === first ) return null
    const end = this.endOf(start)
    let to = last
    if ( end ) {
      const m = this.measureOf(end)
      if ( null !== m ) to = end.data.start == start.id ? m : m - 1
    }
    return {first, last: Math.max(to, first)}
  }

  /**
   * Va au début (+toEnd+ false) ou à la fin de la portion de la marque de
   * forme +mark+ (#354)
   * @return false si la portion ou sa mesure est introuvable
   */
  static gotoPortion(mark, toEnd){
    const start = this.portionStartOf(mark)
    const range = start && this.rangeOf(start)
    if ( !range ) return false
    return this.gotoMeasureNumber(toEnd ? range.last : range.first)
  }

  /**
   * Portions de la pièce, dans l'ordre de la partition : {label, first,
   * last} (menu « Forme > Aller à la portion », #354)
   */
  static get portionsList(){
    const last = this.lastMeasure
    if ( !last ) return []
    const list = this.sorted(AObjet.select(ao => ao.isForme && !!TYPES_FORME[ao.subtype].level)).map(start => {
      const range = this.rangeOf(start, last)
      return range && {start, ...range}
    }).filter(Boolean)
    // Nom, puis mesure en colonne, sans parenthèses (#374)
    const labels = menuColumns(list.map(({start}) => {
      const mes = this.nearestMeasureMark(start)
      return [plainSup(start.content || TYPES_FORME[start.subtype].name), mes ? t('ui.marks.forms.measure_tag', {num: String(mes.content).trim()}) : '']
    }))
    return list.map(({start, ...range}, i) => ({label: labels[i], ...range}))
  }

  // Menu « Forme > Aller à la portion » actualisé quand les portions
  // changent (#354)
  static updatePortionsMenu(){
    const portions = this.portionsList
    const key = JSON.stringify(portions)
    if ( key == this._portionsKey ) return
    this._portionsKey = key
    invoke('menu:portions', {portions}).catch(err => console.error(err))
  }

  // Sous-types de forme proposés dans le panneau des sous-types (#280)
  static offeredSubtypes(){
    return Object.values(TYPES_FORME).filter(d => d.frame ? this.marks.frames !== false : this.marks.bounds !== false)
  }

  /**
   * « Aller à la mesure… » : demande le numéro de la mesure et fait
   * défiler la table jusqu'à son système
   */
  static gotoMeasure(){
    const mesures = this.measureMarks
    if ( mesures.length == 0 ) return message(t('messages.no_measure_number'))
    const last = Math.max(...mesures.map(m => m.number))
    this.editor = this.editor || new Editeur({data: {}}, {setMethod: this.onGotoMeasure.bind(this)})
    this.editor.value = ''
    this.editor.show({top: 120, left: Math.round(window.innerWidth / 2) - 100, fixed: true}, t('messages.goto_measure_prompt', {last}))
  }
  static onGotoMeasure(value){
    if ( null == value || value.trim() == '' ) return
    this.gotoMeasureNumber(Number(value.trim())) || message(t('messages.measure_not_found', {num: value.trim()}))
  }

  /**
   * Fait défiler la table jusqu'à la mesure +num+ : la ligne des
   * numéros de mesure du système précédent (ou, sans numéros, son
   * image) juste au-dessus de la bande du haut, donc invisible (haut de
   * la page pour le premier système). Son numéro clignote.
   * +afterGap+ (vue de visualisation de la fenêtre scindée) : calée sur
   * la ligne des numéros plus la distance qui la suit (préférence
   * distance_after_measure_line), sans le blanc qui suit la ligne.
   * @return false si la mesure n'existe pas
   */
  static gotoMeasureNumber(num, afterGap = false){
    const found = this.measureMarks.find(m => m.number == num)
    if ( !found ) return false
    const mark = found.mark
    const sys  = Systeme.getSystemeAssociated(mark)
    const prev = sys && Systeme.all[Systeme.all.indexOf(sys) - 1]
    let top = 0
    if ( prev ) {
      const band = DGet('#titlebar')
      const bottoms = [prev.obj.getBoundingClientRect().bottom]
        .concat(this.measureMarksOf(prev).map(m => m.obj.getBoundingClientRect().bottom))
      prev.measureLine && bottoms.push(prev.measureLine.getBoundingClientRect().bottom)
      top = Math.max(...bottoms) + window.scrollY - (band ? band.getBoundingClientRect().bottom : 0) - splitInset() + 2
      if ( afterGap && prev.measureLine ) {
        const line = prev.measureLine
        top = line.getBoundingClientRect().top + window.scrollY + Number(pref('distance_after_measure_line')) * (line.currentCSSZoom || 1)
      }
    }
    window.scrollTo({top: Math.max(0, top)})
    mark.clignote()
    return true
  }

  // Numéros de mesure de la table : {mark, number}
  static get measureMarks(){
    return AObjet.select(ao => ao.subtype == 'mes')
      .map(mark => ({mark, number: Number(String(mark.content).trim())}))
      .filter(m => !isNaN(m.number))
  }

  /**
   * Marques de forme dans l'ordre de la partition (système, puis
   * position horizontale)
   */
  static sorted(marks){
    const key = m => {
      const sys = Systeme.getSystemeAssociated(m)
      return [sys ? sys.top : m.top, m.left]
    }
    return marks
      .map(m => ({m, k: key(m)}))
      .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1])
      .map(o => o.m)
  }

  // Numéros de mesure du système +sys+, de gauche à droite
  static measureMarksOf(sys){
    // (cache le temps d'un calcul groupé, cf. withMeasureCache)
    if ( this.mmCache ) {
      this.mmCache.has(sys) || this.mmCache.set(sys, this.measureMarksOfRaw(sys))
      return this.mmCache.get(sys)
    }
    return this.measureMarksOfRaw(sys)
  }
  /**
   * +fn+ exécutée avec les numéros de mesure de chaque système relevés
   * une seule fois (p.e. liste des marques, #437)
   */
  static withMeasureCache(fn){
    this.mmCache = new Map()
    try { return fn() } finally { this.mmCache = null }
  }
  static measureMarksOfRaw(sys){
    return AObjet.select(ao => ao.subtype == 'mes' && ao.obj && Systeme.getSystemeAssociated(ao) === sys)
      .sort((a, b) => a.left - b.left)
  }

  /**
   * Numéro de mesure le plus proche horizontalement de la marque, dans
   * le même système (marque de mesure, ou undefined)
   */
  static nearestMeasureMark(mark){
    let best, ecart = Infinity
    this.measureMarksOf(Systeme.getSystemeAssociated(mark)).forEach(ao => {
      const d = Math.abs(ao.left - mark.left)
      if ( d < ecart ) { ecart = d ; best = ao }
    })
    return best
  }

  /**
   * Place la marque de forme +mark+ sur sa mesure : borne alignée à
   * gauche sur le début de la mesure (numéro de mesure) pour un début
   * de portion, à droite sur sa fin (mesure suivante ou, pour la
   * dernière, dernière barre relevée par la découpe, sinon bout du
   * système) pour une fin de portion.
   * Début de portion : le début de mesure le plus proche de +x+
   * (abscisse à l'écran, p.e. le clic) ou, sans +x+ (« Aligner à la
   * mesure »), du bord gauche de la borne. Fin de portion : la fin de la
   * mesure qui contient +x+ ou, sans +x+, la fin de mesure la plus
   * proche du bord droit de la borne.
   * @return true si la marque a été placée
   */
  static placeOnMeasure(mark, x){
    const sys = Systeme.getSystemeAssociated(mark)
    const mesures = this.measureMarksOf(sys)
    if ( !sys || mesures.length == 0 ) return false
    const isEnd  = !!TYPES_FORME[mark.subtype].startOf
    const borne  = DGet('span.borne', mark.obj).getBoundingClientRect()
    const starts = mesures.map(m => this.measureRect(m).left)
    const ends   = [...starts.slice(1), this.systemEndX(sys)]
    let target
    if ( isEnd && undefined !== x ) {
      // Fin de portion créée : fin de la mesure cliquée (la dernière de
      // la portion)
      target = ends[Math.max(0, starts.findLastIndex(v => v <= x))]
    } else {
      const from = undefined === x ? (isEnd ? borne.right : borne.left) : x
      target = (isEnd ? ends : starts).reduce((best, v) => Math.abs(v - from) < Math.abs(best - from) ? v : best)
    }
    // Fin de portion : bord droit de la borne sur la barre de mesure
    // elle-même (le numéro de la mesure suivante est un peu après)
    if ( isEnd ) target = this.barlineNear(sys, target, target == ends[ends.length - 1] ? 60 : 25) ?? target
    const dx = target - (isEnd ? borne.right : borne.left)
    mark.left = Math.round(mark.left + dx / (mark.obj.currentCSSZoom || 1))
    return true
  }

  /**
   * Abscisse (écran) du bord gauche de la barre de mesure du système
   * +sys+ la plus marquée entre +span+ px (écran) avant +x+ et +x+
   * (cherchée dans l'image du système), ou null
   */
  static barlineNear(sys, x, span){
    const img = sys.obj
    const prof = this.darkProfile(sys)
    if ( !prof ) return null
    const r = img.getBoundingClientRect()
    const k = img.naturalWidth / r.width
    const to = Math.min(prof.length - 1, Math.round((x - r.left) * k) + 2)
    const from = Math.max(0, to - Math.round(span * k))
    let best = -1
    for ( let i = from ; i <= to ; ++i ) if ( best < 0 || prof[i] > prof[best] ) best = i
    if ( best < 0 || prof[best] < 0.3 * img.naturalHeight ) return null
    while ( best > 0 && prof[best - 1] >= 0.8 * prof[best] ) --best
    return r.left + best / k
  }

  // Nombre de pixels sombres de chaque colonne de l'image du système
  // (calculé une fois par image)
  static darkProfile(sys){
    this._profiles || (this._profiles = new Map())
    const img = sys.obj
    const key = img.src
    if ( this._profiles.has(key) ) return this._profiles.get(key)
    if ( !img.complete || !img.naturalWidth ) return null
    const w = img.naturalWidth, h = img.naturalHeight
    const canvas = new OffscreenCanvas(w, h)
    const ctx = canvas.getContext('2d', {willReadFrequently: true})
    ctx.drawImage(img, 0, 0)
    let data
    try { data = ctx.getImageData(0, 0, w, h).data } catch(err) { console.error(err) ; return null }
    const prof = new Uint32Array(w)
    for ( let y = 0 ; y < h ; ++y ) {
      for ( let x = 0, p = y * w * 4 ; x < w ; ++x, p += 4 ) {
        if ( data[p] + data[p + 1] + data[p + 2] < 300 ) ++prof[x]
      }
    }
    this._profiles.set(key, prof)
    return prof
  }

  // Rectangle (écran) du numéro de mesure +m+
  static measureRect(m){
    return (DGet('span.content', m.obj) || m.obj).getBoundingClientRect()
  }

  /**
   * Numéro de la mesure du système +sys+ qui contient l'abscisse +x+
   * (écran) ; la première avant le premier numéro. null sans numéros.
   */
  static measureNumberAt(sys, x){
    const mesures = this.measureMarksOf(sys)
    if ( !mesures.length ) return this.detectedMeasureAt(sys, x)
    const i = Math.max(0, mesures.findLastIndex(m => this.measureRect(m).left <= x))
    return Number(String(mesures[i].content).trim())
  }

  /**
   * Système sans numéros de mesure : barres relevées par la découpe
   * (#409), la première avant la première barre. null sans données.
   */
  static detected = {}
  static detectedMeasureAt(sys, x){
    const list = sys && sys.obj && this.detected[sys.image_name]
    if ( !list || !list.length ) return null
    const r = sys.obj.getBoundingClientRect()
    return list[Math.max(0, list.findLastIndex(m => r.left + m.x * r.width <= x))].number
  }

  /**
   * Numéro de la mesure d'une marque : celle où commence la borne d'un
   * début de portion, où finit celle d'une fin, où commence toute autre
   * marque (p.e. une modulation)
   */
  static measureOf(mark){
    const sys = Systeme.getSystemeAssociated(mark)
    if ( !sys ) return null
    const r = (DGet('span.borne', mark.obj) || mark.obj).getBoundingClientRect()
    const isEnd = mark.isForme && TYPES_FORME[mark.subtype].startOf
    // (marge : marque posée sur la barre de mesure, p.e. un cercle, #409)
    const d = Math.min(10, r.width / 2)
    return this.measureNumberAt(sys, isEnd ? r.right - d : r.left + d)
  }

  // Dernier numéro de mesure de la pièce
  static get lastMeasure(){
    const nums = this.measureMarks.map(m => m.number)
    return nums.length ? Math.max(...nums) : null
  }

  // Abscisse (écran) de la fin de la dernière mesure du système
  static systemEndX(sys){
    const r = sys.obj.getBoundingClientRect()
    const end = Number(sys.data.measures_end)
    return end > 0 ? r.left + end * r.width : r.right
  }

  /**
   * Replace la marque de forme +mark+ à sa hauteur : bas de la borne à
   * la distance (préférence form_height_<niveau>) au-dessus de son
   * système
   * @return true si la marque a été placée
   */
  static placeAtHeight(mark){
    const sys = Systeme.getSystemeAssociated(mark)
    if ( !sys ) return false
    const h = Number(pref(`form_height_${formLevel(mark.subtype)}`))
    const z = mark.obj.currentCSSZoom || 1
    const dy = sys.obj.getBoundingClientRect().top - DGet('span.borne', mark.obj).getBoundingClientRect().bottom
    mark.top = Math.round(mark.top + dy / z - h)
    mark.associateWithSystem()
    return true
  }

  // Libellé d'une marque de forme : nom et mesure (si trouvée)
  static labelOf(mark){
    const mes = this.nearestMeasureMark(mark)
    const name = mark.content || TYPES_FORME[mark.subtype].name
    // (texte d'option de menu : exposants sans « ^ », #236)
    return plainSup(mes ? t('ui.marks.forms.at_measure', {name, num: String(mes.content).trim()}) : name)
  }

  /**
   * Fin de la portion qui commence à la marque +start+ (pour la
   * construction de la forme) :
   *  1. la marque de fin associée à ce début (data.start), si elle
   *     existe ;
   *  2. sinon le premier début de portion suivant, de même niveau ou
   *     de niveau supérieur (une partie termine aussi une section) ;
   *  3. sinon la fin de la pièce (retour null).
   */
  static endOf(start){
    const forms = AObjet.select(ao => ao.isForme)
    const end = forms.find(m => m.data.start == start.id)
    if ( end ) return end
    const level = TYPES_FORME[start.subtype].level
    const starts = this.sorted(forms.filter(m => TYPES_FORME[m.subtype].level))
    return starts.slice(starts.indexOf(start) + 1).find(m => TYPES_FORME[m.subtype].level <= level) || null
  }

  // Début de portion renommé : ses marques de fin prennent son nom
  static updateEndsOf(start){
    AObjet.items.forEach(ao => ao.isForme && ao.data.start == start.id && (ao.content = start.content))
  }

  /**
   * « Voir la forme » : déplie (+on+ true) ou replie les marques de
   * forme
   */
  static show(on){
    on != this.shown && Preferences.saveData('show_form_names', on)
    AObjet.items.forEach(ao => ao.isBorne && ao.obj && ao.toggleExpanded(on))
    this.syncMenus()
  }

  // true si l'analyse a au moins une borne de forme
  static get hasBornes(){ return AObjet.items.some(ao => ao.isBorne) }

  // Coches des menus « Voir la forme » et « Afficher le nom des
  // portions », grisés sans borne de forme (#373)
  static syncMenus(){
    const enabled = this.hasBornes
    const option = DGet('#options_tool option[value="toggleFormNames"]')
    option.dataset.checked = this.shown ? 'true' : 'false'
    option.disabled = !enabled
    const key = `${this.shown}-${enabled}`
    if ( key == this._menusKey ) return
    this._menusKey = key
    invoke('menu:formShown', {shown: this.shown, enabled}).catch(err => console.error(err))
  }

  /**
   * « Construire la forme » : panneau des réglages de la construction
   * (emplacement, éléments à afficher), enregistrés dans les
   * préférences de l'analyse et remis à l'ouverture
   */
  static openBuildPanel(){
    this.panneau.isOpened || this.panneau.show()
  }
  static get panneau(){
    return this._pano || (this._pano = new Panneau({
        panneauId:    'form-build-panel'
      , panneauTitle: t('ui.panels.form_build.title')
      , build:        this.buildPanel.bind(this)
      , onOpen:       () => {
          DGet('#form-build-position').value  = pref('form_position')
          DGet('#form-build-measures').checked = pref('form_build_measures')
          DGet('#form-build-keys').checked     = pref('form_build_keys')
          this.setFormFields()
        }
    }))
  }

  /**
   * Type de la forme (liste ui.form_types des locales, modifiable ;
   * « other » : nom donné), précision et description, enregistrés avec
   * les infos de l'analyse (infos.form)
   */
  static get formInfos(){
    return (Current.analyse && Current.analyse.data.infos.form) || {}
  }
  static get formTypes(){
    return t('ui.form_types') || {}
  }
  static setFormFields(){
    const d = this.formInfos
    const known = d.type && d.type != 'other' && this.formTypes[d.type]
    DGet('#form-build-type').value      = known ? d.type : (d.other ? 'other' : Object.keys(this.formTypes)[0])
    DGet('#form-build-other').value     = d.other || ''
    DGet('#form-build-precision').value = d.precision || ''
    DGet('#form-build-description').value = d.description || ''
    this.toggleOtherField()
  }
  static saveFormFields(){
    if ( !Current.analyse ) return
    const type = DGet('#form-build-type').value
    Current.analyse.data.infos.form = {
        type
      , other:        type == 'other' ? DGet('#form-build-other').value.trim() : undefined
      , precision:    DGet('#form-build-precision').value.trim()
      , description:  DGet('#form-build-description').value.trim()
    }
    setModified()
  }
  // Champ du nom de la forme : seulement pour « Autre… »
  static toggleOtherField(){
    DGet('#form-build-other-row').classList.toggle('hidden', DGet('#form-build-type').value != 'other')
  }
  // Nom du type de la forme (ou null)
  static get formTypeName(){
    const d = this.formInfos
    if ( !d.type ) return null
    return d.type == 'other' ? (d.other || null) : (this.formTypes[d.type] || null)
  }
  static buildPanel(){
    const T = k => t(`ui.panels.form_build.${k}`)
    const menu = DCreate('SELECT', {id: 'form-build-position', inner: ['before', 'after'].map(value =>
      DCreate('OPTION', {value, text: t(`ui.form_position.${value}`)})
    )})
    const checkbox = (id, label) => DCreate('DIV', {class: 'row', inner: [
        DCreate('INPUT', {type: 'checkbox', id})
      , DCreate('LABEL', {for: id, text: ' ' + label})
    ]})
    const types = DCreate('SELECT', {id: 'form-build-type', inner: Object.entries(this.formTypes).map(([value, text]) =>
      DCreate('OPTION', {value, text})
    )})
    const field = (label, input, id) => [DCreate('LABEL', {text: label, ...(id ? {id: id + '-label'} : {})}), input]
    const other       = DCreate('INPUT', {type: 'text', id: 'form-build-other'})
    const precision   = DCreate('INPUT', {type: 'text', id: 'form-build-precision'})
    const description = DCreate('TEXTAREA', {id: 'form-build-description', rows: '4'})
    const btn = DCreate('BUTTON', {class: 'btn-default', text: T('build')})
    listen(btn, 'click', () => this.build())
    const o = DCreate('DIV', {id: 'form-build-panel', class: 'panneau hidden', style: 'width:max-content;left:calc(50% - 250px);', inner: [
        DCreate('DIV', {class: 'fields', inner: [
            ...field(T('type'), types)
          , DCreate('DIV', {id: 'form-build-other-row', class: 'subgrid', inner: field(T('other_name'), other)})
          , ...field(T('precision'), precision)
          , ...field(T('description'), description)
          , ...field(T('position'), menu)
        ]})
      , checkbox('form-build-measures', T('measures'))
      , checkbox('form-build-keys', T('keys'))
      , DCreate('DIV', {class: 'buttons', inner: [btn]})
    ]})
    document.body.appendChild(o)
    listen(types, 'change', () => { this.toggleOtherField() ; this.saveFormFields() })
    ;[other, precision, description].forEach(f => listen(f, 'change', () => this.saveFormFields()))
  }

  /**
   * Bouton « Construire » : réglages enregistrés, puis construction de
   * la forme à l'emplacement voulu (cf. FormeBuilder)
   */
  static build(){
    this.saveFormFields()
    const settings = {
        form_position:        DGet('#form-build-position').value
      , form_build_measures:  DGet('#form-build-measures').checked
      , form_build_keys:      DGet('#form-build-keys').checked
    }
    if ( !AObjet.items.some(ao => ao.isForme) ) return message(t('messages.no_form_mark'))
    Object.entries(settings).forEach(([key, value]) => {
      Preferences.set(key, value)
      Preferences.saveData(key, value)
    })
    this.panneau.hide()
    if ( FormeBuilder.build() ) {
      pref('form_built') || Preferences.saveData('form_built', true)
      FormeBuilder.scrollTo()
    }
  }
}

/**
 * Libellés d'options de menu natif « <nom><tabulations><mesure> » : les
 * mesures en colonne, juste après le nom le plus long (#374). macOS :
 * taquets de tabulation tous les 28 px depuis le début du libellé, police
 * du système à 13 px (nombre de tabulations calculé pour chaque nom) ;
 * ailleurs, une seule tabulation.
 */
const MENU_TAB  = 28
const MENU_FONT = '13px -apple-system, system-ui, sans-serif'
export function menuColumns(pairs){
  if ( (window.api && window.api.platform) != 'darwin' ) return pairs.map(([name, mes]) => mes ? `${name}\t${mes}` : name)
  const ctx = (menuColumns.ctx ||= document.createElement('canvas').getContext('2d'))
  ctx.font = MENU_FONT
  const widths = pairs.map(([name]) => ctx.measureText(name).width)
  // Colonne : premier taquet à au moins 8 px du nom le plus long
  const col = Math.ceil((Math.max(0, ...widths) + 8) / MENU_TAB)
  return pairs.map(([name, mes], i) => mes ? name + '\t'.repeat(Math.max(1, col - Math.floor(widths[i] / MENU_TAB))) + mes : name)
}
