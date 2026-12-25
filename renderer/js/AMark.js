import { DCreate, DGet, listen, stopEvent } from './dom.js'
import { not } from './lib/common.js'
import { erreur, message } from './lib/Message.js'
import { px, escapeLt } from './handies.js'
import { analyseUrl, invoke } from './api.js'
import { draggable, resizable } from './lib/interact.js'
import { AObjet } from './AObjet.js'
import { Cancel } from './CancelManager.js'
import { Current, setModified } from './Current.js'
import { pref } from './Preferences.js'
import { QuickKeyboard } from './QuickKeyboard.js'
import { Groups } from './Groups.js'
import { contentForField, contentFromField } from './Notation.js'
import { noteInTextRegex, bataveOf } from './lib/notation.js'
import { supize } from './lib/exposants.js'
import { BORDER_INTENSITY } from './Preferences_AppData.js'
import { Grid } from './Grid.js'
import { Systeme } from './Systeme.js'
import { Editeur } from './Editeur.js'
import { GetterInList } from './GetterInList.js'
import { AMark_Editor } from './AMark_Editor.js'
import { AMARQUES_TYPES, CADENCES, TYPES_AJUSTABLES, SUBTYPES_AJUSTABLES, TYPES_PHILHARMONIEFONT, TYPES_MISE_EN_PAGE, TYPES_FORME, FORME_CADRE_BORNE } from './Constants.js'
import { UI } from './UI.js'
import { Forme } from './Forme.js'
import { ExtraitComposer } from './ExtraitComposer.js'
import { Liaison } from './Liaison.js'
import { BorderEditor } from './BorderEditor.js'
import { t } from './i18n.js'
import { Aspect } from './Aspect.js'
import { Variables } from './Variables.js'
import { heightMm, heightText, mmPerTablePx } from './Exporter.js'
import { emit } from './events.js'
import { figuredHtml } from './lib/figuredBass.js'
import { inversionsHtml } from './lib/inversions.js'
import { Split } from './Split.js'

// Trait transparent (#402) : invisible à l'export, pointillé léger sur
// la table (variables posées par la classe .invisible-line, #407, #409)
const INVISIBLE_LINE  = 'var(--invisible-line, solid)'
const INVISIBLE_COLOR = 'var(--invisible-color, transparent)'


/**
 * Déplacement avec Maj : la position +ui.position+ ne garde que le
 * déplacement (depuis +left+, +top+) sur l'axe où il est le plus grand
 */
function keepOneAxis(ui, left, top){
  if ( Math.abs(ui.position.left - left) >= Math.abs(ui.position.top - top) ) ui.position.top = top
  else ui.position.left = left
}

// Allongement (px) d'un accord ou d'une harmonie étiré à partir duquel
// le trait de prolongation apparait (#268)
const STRETCH_MIN = 40


// Côtés d'une marque (cf. AMark#sides, #376)
export const SIDES = ['top', 'right', 'bottom', 'left']

export class AMark extends AObjet {

  /**
   * Pour créer un nouvel objet à l'endroit du double-clic
   * 
   * La méthode fonctionne en deux temps :
   *  1) choix du type (type) de la marque (avec un GetterInList)
   *  2) contenu (value) de la marque (avec un Mini-éditeur)
   * 
   * @param {Event}   e       L'event double-click (ou null)
   * @param {Hash}    params  Les données
   * @param {Hash}    options (création) {type} : type déjà choisi (null :
   *                          aucun) ; {chooseType: true} : sans le type
   *                          bloqué
   */
  static createNew(e, params, options = {}){
    // (« === » : null, l'abandon, ne doit pas relancer la création, #238)
    if ( undefined === params ) {

      const editor = new AMark_Editor({event:e, type: options.type, chooseType: options.chooseType, onReleaseMethod: this.createNew.bind(this, e)})
      return editor.proceed()

    } else if ( null === params ) {

      //
      // Annulation de l'utilisateur
      //
      return

    } else {

      //
      // Paramètres fournis, on peut construire la marque
      //

      /*
      |  Si la grille est activée et que c'est une boite, il faut
      |  ajuster ses données (noter que dans +params+ ne se trouvent
      |  ni sa largeur ni sa hauteur)
      */
      // console.info("CREATE: Marque d'analyse avec données : ", params)
      // Identifiant unique
      Object.assign(params, { id: Current.analyse.newId() })
      // Marque de forme : endroit du clic (non enregistré)
      const clickX = params.clickX
      delete params.clickX
      // Extrait de partition : morceaux des images des systèmes des
      // mesures demandées (abandon si elles sont introuvables), réglés
      // ensuite dans le compositeur ; une copie garde ceux de l'original
      const newExtract = params.type == 'ext' && !params.pieces && !params.image
      params.pieces && (params.pieces = params.pieces.map(p => Object.assign({}, p)))
      params.numbers && (params.numbers = structuredClone(params.numbers))
      if ( newExtract ) {
        const extract = AMExtrait.extractOf(params.content)
        if ( !extract ) return
        Object.assign(params, extract)
      }
      // Saut de page, délimitation : ligne alignée sur les systèmes
      if ( params.type == 'lay' && params.subtype != 'tit' ) params.left = Systeme.first ? Systeme.first.left : 0
      // Numéro de mesure ajouté quand la ligne des numéros existe : il
      // y prend place et renumérote les suivants
      const onMeasureLine = params.subtype == 'mes' && Systeme.hasMeasureLine
      if ( onMeasureLine ) params.line = true
      const newMark = AMark.instanciate(Current.analyse, params)
      newMark.setValues(params)
      newMark.build_and_observe()
      // Motif avec variable : les textes qui l'utilisent
      params.variable && Variables.refresh()
      newMark.toggleFromSelection(/* keep_other = */ false)
      newMark.ajustePosition(newMark.left, newMark.top)
      // Texte qui sort de la fenêtre à droite : largeur réduite (il passe
      // sur plus de lignes), à la création seulement (#542)
      newMark.fitInWindowAtCreation()
      // Marque de forme : à sa hauteur, au début (ou à la fin) de la
      // mesure cliquée
      if ( newMark.isBorne && undefined !== clickX ) {
        newMark.placeAtHeight()
        Forme.placeOnMeasure(newMark, clickX - window.scrollX)
      }
      if ( onMeasureLine ) {
        Systeme.placeMeasureNumbers()
        Systeme.renumberMeasures(newMark)
      }
      newExtract && new ExtraitComposer(newMark, {isNew: true}).open()
      setModified()

      return newMark
    }
  }

/**
 * Suppression par l'utilisateur des marques +aos+ (et des liaisons qui
 * les relient) : annulable, une seule annulation pour toutes (#513).
 * Annulée : marques recréées à l'identique (mêmes identifiants, donc
 * mêmes liaisons, groupes, variables).
 */
static removeMarks(aos){
  aos = aos.filter(ao => ao && !ao.destroyed && AObjet.get(ao.id))
  if ( !aos.length ) return
  const ids = aos.map(ao => ao.id)
  const links = AObjet.select(ao => ao instanceof Liaison && !aos.includes(ao) && (ids.includes(ao.data.from) || ids.includes(ao.data.to)))
  // (liaisons d'abord : sans leurs marques, elles se suppriment seules)
  const all = [...links, ...aos]
  const datas = all.map(ao => JSON.parse(JSON.stringify(ao.data)))
  const removeAll = () => {
    all.forEach(ao => { const cur = AObjet.get(ao.id) ; cur && (cur instanceof Liaison ? cur.remove() : AObjet.remove(cur)) })
    setModified()
  }
  removeAll()
  Cancel.z({
      name:   t('messages.removal_of', {count: aos.filter(ao => !(ao instanceof Liaison)).length || aos.length})
    , method: () => {
        // (marques avant les liaisons, qui les visent)
        const back = datas.slice().sort((a, b) => (a.type == 'lia') - (b.type == 'lia')).map(d => {
          const m = AMark.instanciate(Current.analyse, JSON.parse(JSON.stringify(d)))
          m.build_and_observe()
          return m
        })
        back.some(m => m.subtype == 'mes' && m.data.line) && (Systeme.placeMeasureNumbers(), Systeme.renumberMeasures())
        back.some(m => m.data.variable) && Variables.refresh()
        back.filter(m => m instanceof Liaison).forEach(l => l.draw())
        setModified()
      }
    , redo: removeAll
  })
}

/**
 * @return l'instance de marque (AMark ou AMImage) pour les données
 * +data+
 */
static instanciate(analyse, data){
  // Ancienne partie/section du type « Cadre » : marque de forme (version
  // cadre)
  if ( data.type == 'bbx' && TYPES_FORME[data.subtype] ) data.type = 'frm'
  const cls = AMark.classOf(data)
  return new cls(analyse, data)
}
// Classe de la marque de données +data+
static classOf(data){
  switch(data.type){
    case 'img': return AMImage
    case 'ext': return AMExtrait
    case 'lia': return Liaison
    default:    return AMark
  }
}

/**
* Pour déplacer la sélection avec les flèches
*/
static moveSelection(sens, multiplicateur, precision){
  if (!Current.analyse) return
  var prop, factor, methode
  switch(sens){
  case 'right': [prop, factor] = ['left', 1]  ; break
  case 'left' : [prop, factor] = ['left',-1]  ; break
  case 'down' : [prop, factor] = ['top',  1]  ; break
  case 'up'   : [prop, factor] = ['top', -1]  ; break
  }
  factor = factor * multiplicateur
  methode = function(aob) { aob[prop] += precision * factor}
  // Une seule annulation pour toute la sélection (#351)
  Cancel.move((AObjet.selection || []).slice(), () => AObjet.eachSelection(methode))
  
}

/**
 * Nettoyage de la table d'analyse (par exemple avant lecture)
 * 
 */
static cleanUp(){
  var restItems = []
  AObjet.items.forEach(aobj => {
    if ( aobj.type != 'systeme' ){
      aobj.destroy()
      aobj = null
    } else {
      restItems.push(aobj)
    }
  })
  AObjet.items      = restItems ; // seulement les systèmes
  AObjet.resetSelection()
}

//##################################################################


constructor(analyse, data){
  super(analyse, data)
  this.type = data.type
  // Rotation à l'ancienne (0 à 180) : convertie, analyse à enregistrer
  AMark.migrateRotation(data)
}

get prolong(){
  return this.data.prolong
}
set prolong(v){
  this.data.prolong = v
}

/**
 * Quand on double clique sur l'élément => édition pour le moment
 * 
 */
onDoubleClick(e){
  // Marque verrouillée : pas d'édition (menu contextuel) ; son clic (ou
  // double-clic, suivant la préférence) crée une marque, comme sur la
  // table (cf. TableAnalyse.onClick et onDblClick)
  if ( this.isLocked ) { e.preventDefault() ; return }
  try{
    // Texte long : éditeur, curseur à l'endroit double-cliqué (#464)
    this.edit(this.isLongText ? {caret: this.rawOffsetAtPoint(e.clientX, e.clientY)} : undefined)
  } catch(err){
    console.error(err)
  }
  return stopEvent(e)// important
}

/**
 * Position dans le texte brut (balises de style, variables) du point
 * (+x+, +y+) du texte rendu (#464) : texte rendu jusqu'au point, aligné
 * sur le texte brut (caractères des balises sautés). null hors du texte.
 */
rawOffsetAtPoint(x, y){
  const span = this.contentSpan
  if ( !span || null == x ) return null
  const r = document.caretRangeFromPoint && document.caretRangeFromPoint(x, y)
  if ( !r || !span.contains(r.startContainer) ) return null
  const before = document.createRange()
  before.setStart(span, 0) ; before.setEnd(r.startContainer, r.startOffset)
  const raw = String(this.content || '').replace(/__RET__/g, '\n')
  return AMark.alignedOffset(raw, span.textContent, before.toString().length)
}
/**
 * Position dans +raw+ du caractère +k+ de +shown+ (texte rendu de +raw+) :
 * position qui garde le plus de caractères communs avant et après elle
 * (plus longue sous-suite commune, blancs équivalents), de préférence
 * juste devant ce même caractère
 */
static alignedOffset(raw, shown, k){
  const ws = c => /\s/.test(c)
  const same = (a, b) => a == b || (ws(a) && ws(b))
  const m = raw.length
  // F[p] : sous-suite commune de shown[0, k) et raw[0, p)
  const lcs = (a, b) => {
    let prev = new Uint32Array(b.length + 1), cur = new Uint32Array(b.length + 1)
    for ( let x = 0 ; x < a.length ; ++x ) {
      for ( let y = 1 ; y <= b.length ; ++y ) cur[y] = same(a[x], b[y - 1]) ? prev[y - 1] + 1 : Math.max(prev[y], cur[y - 1])
      ;[prev, cur] = [cur, prev]
    }
    return prev
  }
  const F = lcs(shown.slice(0, k), raw)
  // B[p] : sous-suite commune de shown[k…] et raw[p…]
  const Br = lcs([...shown.slice(k)].reverse().join(''), [...raw].reverse().join(''))
  let best = -1, at = 0
  for ( let p = 0 ; p <= m ; ++p ) {
    const v = F[p] + Br[m - p]
    const bonus = p < m && k < shown.length && same(raw[p], shown[k])
    if ( v > best || (v == best && bonus) ) { best = v ; at = p }
  }
  return at
}

/**
 * Édition de la marque
 * 
 * Noter qu'on ne peut pas changer le type de la marque. Pour faire
 * un autre type de marque, supprimer la marque et en refaire une
 * autre
 * 
 */
// (+opts.caret+ : position du curseur dans le texte, texte long, #464)
edit(opts = {}){
  // Type de note : son texte ne se change jamais ; rééditer, c'est
  // choisir un autre sous-type, directement (#303)
  if ( this.type == 'not' ) return this.editNoteSubtype()
  // Valeurs déjà utilisées, comme à la création (#231)
  const dtype = AMARQUES_TYPES[this.type] || {}
  const subtype = (dtype.subdata || undefined != dtype.subtype) ? this.subtype : undefined
  this.editor = this.editor || new Editeur(this, {suggestions: () => AMark_Editor.suggestionsFor(this.type, subtype)})
  // Accords : en entrée italienne, notes remises en italien (cf. Notation.js)
  // (accord, harmonie : trait réglé par l'étirement, cf. stretchTo, #276)
  this.editor.value = contentForField(this.type, this.content) + (this.hasProlongLine && !this.isStretchable ? '--' : '')
  this.editor.show({top:this.top, left:this.left}, AMARQUES_TYPES[this.type].message)
  opts && null != opts.caret && this.editor.placeCaret(opts.caret)
}

// Liste des sous-types de note, à la place de la marque ; le choix
// change le sous-type et le texte (cf. TYPES_NOTES), #303
editNoteSubtype(){
  const r = this.obj.getBoundingClientRect()
  const x = Math.round(r.left + 40), y = Math.round(r.top + 40)
  const editor = new AMark_Editor({
      onReleaseMethod: (data) => {
        if ( !data || !data.subtype ) return
        if ( data.subtype == this.subtype ) return
        this.changeType('not', data.subtype)
        this.content = data.content
        setModified()
      }
    , event:    {clientX: x, clientY: y, pageX: x + window.scrollX, pageY: y + window.scrollY}
    , onlyType: true
    , type:     'not'
    , markId:   this.id
  })
  editor.proceed()
}

destroy(){
  this.obj.remove() // c'est tout ? OUI
  setModified()
}

/**
 * Définition des valeurs à la création de la marque
 * Elles sont envoyées depuis la méthode AMark.createNew()
 */
setValues(values){
  this.content  = values.content
  this.top      = values.top
  this.left     = values.left
  this.subtype  = values.subtype
  this.prolong  = values.prolong
  this.type     = values.type
  values.width  && (this.width  = values.width);
  values.height && (this.height = values.height);
}

/**
 * Redéfinition de la valeur de la marque d'analyse
 * 
 * Est appelée seulement par le mini-éditeur lorsque l'on veut 
 * modifier le texte de la marque.
 * 
 *  '--' à la fin indique qu'il faut un trait de prolongation
 * 
 */
setValue(newvalue){
  if ( null == newvalue ) return ; // annulation
  // console.log("-> setValue('%s')", newvalue)
  const oldProlong = true && this.prolong

  const dashes = newvalue.endsWith('--')
  // Accord, harmonie : le trait (étirement) est gardé quand le texte est
  // modifié ; « -- » l'ajoute (#276)
  this.prolong = this.data.prolong = dashes || (this.isStretchable && !!oldProlong)
  
  newvalue = dashes ? newvalue.substring(0, newvalue.length - 2) : newvalue
  // Accords : noms italiens enregistrés en batave (cf. Notation.js)
  newvalue = contentFromField(this.type, newvalue)

  /**
   * Re-définition du contenu et de la prolongation
   */
  this.content = newvalue
  this.isDelimiter && this.obj && this.applyDelimiterHeight()

  /**
   * 
   * LIGNE DE PROLONGATION
   * À ajouter ou à retirer
   * 
   */
  if ( this.prolong != oldProlong ) {
    if ( this.prolong && !this.isCadence ){
      this.buildLigneProlongation()
    } else if ( this.hasProlongLine && !this.prolong ) {
      this.destroyLigneProlongation()
      this.data.width = null
      this.obj && (this.obj.style.width = '')
    }
  }

  this.isCadence && this.buildPoigneeCadence()

  // Début de portion de la forme renommé : ses fins aussi
  this.isForme && Forme.updateEndsOf(this)

  // Numéro de mesure modifié : il fait foi pour les suivants
  this.subtype == 'mes' && this.data.line && Systeme.renumberMeasures(this)

  // Motif renommé : les textes qui utilisent sa variable
  this.data.variable && Variables.refresh()

  setModified()

}

/**
 * Variable du motif (champ « Variable » de l'éditeur) : `{<variable>}`
 * dans un texte est remplacé par le nom du motif. +v+ vide la retire.
 * 
 * @return false si la variable est refusée (déjà utilisée)
 */
setVariable(v){
  v = Variables.clean(v)
  if ( v == (this.data.variable || '') ) return true
  // (même variable sur plusieurs marques : permis, « multi-marques »,
  // #401)
  if ( v && (Variables.isReserved(v) || Variables.customOf(v)) ) {
    erreur(t('errors.marks.variable_used', {name: v}))
    return false
  }
  if ( v ) { this.data.variable = v } else { delete this.data.variable }
  Variables.refresh()
  setModified()
  return true
}

/**
 * Verrouillage : la marque sort de ses groupes et de la sélection ;
 * elle ne peut plus être sélectionnée (cf. AObjet.addToSelection),
 * seulement déverrouillée par son menu contextuel
 */
lock(){
  this.data.locked = true
  delete this.data.groups
  this.obj.classList.add('locked')
  // Après les images et extraits (même niveau) : au-dessus d'eux (#286)
  this.obj.parentNode && this.obj.parentNode.appendChild(this.obj)
  draggable(this.obj, "disable")
  this.isSelected && AObjet.removeFromSelection(this)
}
// +select+ : la marque déverrouillée est sélectionnée (déverrouillage
// demandé par l'utilisateur, #450)
unlock({select = false} = {}){
  delete this.data.locked
  this.obj.classList.remove('locked')
  draggable(this.obj, "enable")
  select && !this.isSelected && AObjet.addToSelection(this)
}
get isLocked(){
  return this.data.locked == true
}

/* --- Mode gris (cf. Aspect.js) --- */

// Texte long : jamais grisé
get isLongText(){ return this.type == 'txt' && this.subtype == 'long' }
// Marque sortie du mode gris
get isUngray(){ return !!(this.data.css && this.data.css.includes('ungray')) }
setUngray(out){
  out ? this.addCss('ungray') : this.removeCss('ungray')
  this.obj && this.obj.classList.toggle('ungray', out)
}

/* --- Groupes : cf. Groups.js --- */

/* --- Classes CSS Methods --- */



addCss(classe){
  if (!this.data.css) this.data.css = []
  if ( not(this.data.css.includes(classe)) ) this.data.css.push(classe)
}
removeCss(classe){
  if ( !this.data.css) return // on ne sait jamais…
  const idx = this.data.css.indexOf(classe)
  if (idx < 0) return // on ne sait jamais
    this.data.css.splice(idx, 1)
  if ( this.data.css.length == 0) {
    delete this.data.css
    this.data.css = undefined
  }
}
/**
* À la construction du tag, pour appliquer ses css ajoutés
*/
applyCss(){
  if ( this.data.css ) {
    this.data.css.forEach(classe => this.obj.classList.add(classe))
  }
  // (extrait : sur sa légende, posée après, cf. AMExtrait#build)
  if ( this.data.align && this.spanContent ) {
    this.spanContent.classList.add(this.data.align)
  }
  // Motif : nom au-dessous du cadre (#304) ; extrait : légende au-dessus
  // ou au-dessous (#469)
  this.applyNamePos()
  // Numéro de mesure sur la ligne des numéros (boite, cf. AMark.css)
  if ( this.data.line ) this.obj.classList.add('on-line')
}

/**
 * Si le type de la marque est une cadence (markType = 'cad') alors
 * il faut choisir ce type
 * 
 */
chooseCadenceType(){
  // console.log("-> chooseCadenceType")
  this.getterCadenceType.show({top:this.top, left:this.left})
}
/**
 * Méthode qui reçoit le choix du type de la cadence.
 * Elle la consigne et l'affiche.
 * 
 */
onChooseTypeCadence(cadenceType){
  this.cadenceType = cadenceType
  // On marque la cadence
  this.marquerCadence()
}
get getterCadenceType(){
  return this._gettertypecad||(this._gettertypecad = this.buildGetterTypeCadence())
}
buildGetterTypeCadence(){
  var getter = new GetterInList({
    items:Object.values(CADENCES)
    , onChooseMethod: this.onChooseTypeCadence.bind(this)
    , message: t('ui.marks.getter.cadence')
  })
  return getter
}

/**
 * Méthode qui associe l'objet avec son système
 * 
 * L'objet sera mis dans la liste @objets du système et 
 * déplacé avec lui.
 * Les objets permettent aussi de définir le top et le height
 * réel de l'objet.
 * 
 * Pour le détail, consulter la partie "Association de l'objet avec
 * son système" dans le manuel de développement
 */
associateWithSystem(){
  this.system && this.system.addObjet(this)
}
// (calculé à chaque fois : gardé, il restait celui du chargement, quand
// les images des systèmes n'avaient pas encore leur hauteur, ou d'avant
// un déplacement de système)
get system(){
  return Systeme.getSystemeAssociated(this)
}

/**
 * Construction et observation de la marque d'analyse
 * 
 */
build_and_observe(){
  this.build()
  // (texte d'un cercle : au centre de l'encre, polices chargées, #456)
  if ( this.type == 'cir' || this.type == 'ntx' ) { this.centerInk() ; document.fonts && document.fonts.ready.then(() => this.centerInk()) }
  this.observe()
  this.associateWithSystem()
  // Verrouillage enregistré
  this.isLocked && this.lock()
}

/**
 ***********************************
 ***  Construction de la marque  ***
 ***********************************
 */
build(){
  // Main objet
  this.obj = DCreate('DIV', {id:this.domId})
  const o = this.obj
  UI.TableAnalyse.appendChild(o)

  // Borne de la marque de forme (avant le nom de la portion)
  this.isBorne && o.appendChild(DCreate('SPAN', {class:'borne'}))

  // Content
  this.contentSpan = this.buildSpanContent()
  o.appendChild(this.contentSpan)
  
  // Style de la marque
  var css = ['amark', 'aobj']
  // Marque de forme version cadre : dessinée comme une boite
  css.push(this.isFormeCadre ? 'bbx' : this.type)
  if ( TYPES_PHILHARMONIEFONT.includes(this.type) ) css.push('philnote')
  this.subtype && css.push(this.subtype)
  // Titre de mise en page : son niveau
  this.isLayoutTitle && css.push(`t${this.data.level || 1}`)
  o.className = css.join(' ')
  // Saut de page, délimitation : ligne sur toute la largeur des systèmes
  this.isLayoutLine && (o.style.width = px(Number(pref('systeme_width'))))
  // Délimitation : hauteur à l'échelle de l'export
  this.isDelimiter && this.applyDelimiterHeight()

  // Ligne supplémentaire et bouton "+"
  this.hasVerticalLine && this.buildVerticalLine()
  this.prolong    && this.buildLigneProlongation()
  this.isCadence  && this.buildPoigneeCadence()
  this.isCadence  && this.marquerCadence()
  
  // Position et taille de la marque
  this.data.width   && this.applyWidth(this.width)
  this.data.height  && this.setHeight(this.height)
  this.setLeft(this.left)
  this.setTop(this.top)

  // Css suplémentaires
  this.applyCss()
  this.applyBorder()
  this.applyCurve()
  this.applyRotation()
  this.applyTextGap()
  this.applyTextSize()
  this.applyTextIntensity()
  this.applyTextStyle()
  this.applyTextLayout()
  this.observeColumns()
  this.applyOpenSides()
  this.applySides()
  this.isBorne && (o.title = this.content)
  this.isBorne && Forme.shown && this.toggleExpanded(true)

}

buildSpanContent(){
  // La méthode est "détachée" de #build pour pouvoir être surclassée
  // par une méthode de classe fille. Un type image, par exemple, ne
  // construit pas un span mais une balise <img>
  this.spanContent = DCreate('SPAN', {class:'content', text:this.formated_content })
  return this.spanContent
}

changeTextAlignement(css){
  /** 
   ** Applique un style au span content pour aligner le texte de
   ** la façon définie par +css+ 
   **/
  /*
  |  Rien à faire si le texte est déjà aligné comme ça
  */
  if ( this.data.align && this.data.align == css) {
    return
  }
  if ( this.data.align ) {
    this.spanContent.classList.remove(this.data.align)
  }
  this.data.align = css
  /*
  |  On applique l'alignement
  */
  this.spanContent.classList.add(css)
  // Marquer l'analyse modifiée
  setModified()
}

get formated_content(){
  // (liens vers des mesures, #522)
  return Variables.linkify(this.formatedContentRaw)
}
get formatedContentRaw(){
  // Saut de page, délimitation : leur nom (et la hauteur)
  if ( this.isLayoutLine ) {
    return supize(escapeLt(TYPES_MISE_EN_PAGE[this.subtype].name + (this.content ? ` : ${this.content}` : '')))
  }
  // Variables (`{title}`, motif…) remplacées par leur valeur
  const content = Variables.replaceIn(this.content)
  // Texte long : paragraphes et styles (asciidoc, styles de la feuille de
  // l'analyse), #396, #397
  if ( this.isLongText && content ) return longMarkup(this.tunize(escapeLt(content)))
  if ( this.hasFormatedText && content ) {
    return this.markdownize(this.tunize(escapeLt(content)))
  } else {
    // Exposants (« 1^er^ »), sauf dans les marques en police PhilNote
    // (accords, harmonies…), où « ^ » appartient au chiffrage (#236) ;
    // notes signalées par le caractère de note (#250)
    // Harmonie en basse chiffrée : chiffres superposés (cf. figuredBass.js)
    if ( this.type == 'har' && content && pref('harmony_system') == 'figured' ) return figuredHtml(content)
    // Renversements des accords et des harmonies : astérisques sous
    // l'accord (#525, #526)
    if ( ['har', 'acc'].includes(this.type) && content ) return inversionsHtml(escapeLt(content))
    return content && (TYPES_PHILHARMONIEFONT.includes(this.type) ? escapeLt(content) : supize(this.tunize(escapeLt(content))))
  }
}
markdownize(str){
  // Titres : ligne entourée de « = », « == » ou « === » (« = Titre = »,
  // niveaux 1 à 3, police et taille des titres de la mise en page) ;
  // « = mes. 11-13 » reste un texte (#284)
  const titleLine = (line) => {
    const m = line.match(/^\s*(={1,3})\s+(.+?)\s+\1\s*$/)
    return m ? {title: true, html: `<span class="txt-title t${m[1].length}">${m[2]}</span>`} : {title: false, html: line}
  }
  // « __italiques__ » (cf. manuel, #327), avant « _souligné_ »
  // (marques communes à tous les textes : code, indice, surligné, style
  // nommé, #519)
  const inline = (line) => styleMarks(namedStyle(line)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
          .replace(/__(.+?)__/g, '<i>$1</i>')
          .replace(/\*(.+?)\*/g, '<i>$1</i>')
          .replace(/\b_(.+?)_\b/g, '<u>$1</u>')
          .replace(/¡(.+?)¡/g,'<span class="smaller">$1</span>')
  return circled(supize(str)).split('__RET__').map(l => titleLine(inline(l)))
          .reduce((out, l, i, all) => out + l.html + (i < all.length - 1 && !l.title ? '<br>' : ''), '')
          .replace(/\[#([0-9]+?)\]/, '<span class="goto-tag" data-tag="$1">⎆</span>')
}
tunize(str){
  /**
   * Notes de +str+ (texte des marques autres que les accords,
   * modulations, emprunts…) : SEULEMENT celles précédées du caractère de
   * note (préférence note_char, « _ » par défaut), retiré (#250) :
   * « Thème A » reste « Thème A », « _A » est la note. Écrites en batave
   * dans la police des notes, qui les affiche dans la notation choisie
   * (cf. Notation.js) ; nom italien en minuscules : note minuscule.
   */
  return str.replace(noteInTextRegex(pref('note_char')), (all, it, bat, alt, num) => {
    const letter = it ? (it == it.toLowerCase() ? bataveOf(it).toLowerCase() : bataveOf(it)) : bat
    return `<mus>${letter}${alt}${num || ''}</mus>`
  })
}

/* --- Predicate Methods --- */

get isMark(){ return true }

get isCadence(){ return this.type == 'cad'}
get isForme(){ return this.type == 'frm'}
// Marque de forme : version cadre (boite) ou borne
get isFormeCadre(){ return this.isForme && !!(TYPES_FORME[this.subtype] || {}).frame }
get isBorne(){ return this.isForme && !this.isFormeCadre }
// Boite (type « Cadre » ou marque de forme version cadre)
get isBox(){ return this.type == 'bbx' || this.isFormeCadre }
get isLayoutTitle(){ return this.type == 'lay' && this.subtype == 'tit' }
get isLayoutLine(){ return this.type == 'lay' && this.subtype != 'tit' }
get isDelimiter(){ return this.type == 'lay' && this.subtype == 'del' }
// Saut de page, délimitation : position horizontale fixe (alignée sur
// les systèmes) une fois construits
get left(){ return super.left }
set left(v){
  if ( this.isLayoutLine && this.obj ) return
  super.left = v
}
get isPartie(){ return this.isFormeCadre && this.subtype.startsWith('prt')}
get isSection(){ return this.isFormeCadre && this.subtype.startsWith('sec')}
get isModulation(){return this.type == 'mod'}
get isEmprunt()   {return this.type == 'emp'}
get isText(){return this.type == 'txt'}
get isImage(){return this.type == 'img'}
get isSVGImage(){return this.isImage && this.content.endsWith('.svg')}
get hasFormatedText(){
  return this._hasformtxt || (this._hasformtxt = this.isBox || this.type == 'txt')
}

get isGridAjustable(){
  /** @return true si le type est ajustable sur la grille **/
  return this._isgridadjust ||= (this._isgridadjust = this.isBox)
}
get isHresizable(){
  return this._ishresize || (this._ishresize = this.isBox || ['cir','seg','emp','txt','mot'].includes(this.type))
}
get isVresizable(){
  return this._isvresize || (this._isvresize = (this.isBox || ['emp','mot','seg'].includes(this.type)))
}
get isSegmentHorizontal(){
  return this.type == 'seg' && ['h-up','h-down'].includes(this.subtype)
}
// Segment horizontal ouvert à droite ou à gauche (+side+) : sans le petit
// bout de barre verticale de ce côté (#291)
setOpen(side, open){
  open ? (this.data[`open_${side}`] = true) : delete this.data[`open_${side}`]
  this.applyOpenSides()
}
applyOpenSides(){
  if ( !this.obj ) return
  const h = this.isSegmentHorizontal
  this.obj.classList.toggle('open-right', h && !!this.data.open_right)
  this.obj.classList.toggle('open-left',  h && !!this.data.open_left)
}
get isSegmentVertical(){
  return this.type == 'seg' && ['v-left','v-right'].includes(this.subtype)
}

get is2dimResizable(){
  // Les objets qui sont redimensionnables dans les deux sens en même
  // temps (comme les images)
  return this._is2dimresize || (this._is2dimresize = (['img'].includes(this.type)))
}

// @return true si le type de marque est ajustable
get isTypeAjustable(){
  return this._isajust || (this._isajust = (TYPES_AJUSTABLES[this.type]||SUBTYPES_AJUSTABLES[this.subtype]))
}

// @return true si la marque a une ligne verticale
get hasVerticalLine(){
  return this.isPartie || this.isSection || this.isModulation
}

/* --- Observation Methods --- */

/**
 * Observation de la marque
 * 
 */
observe(){
  const my = this ;
  listen(this.obj, 'click', this.onClick.bind(this))
  listen(this.obj, 'dblclick', this.onDoubleClick.bind(this))
  if ( this.is2dimResizable ) {
    // Attention : là il s'agit bien d'objets dont les deux dimen-
    // sions se règlent EN MÊME TEMPS qui, donc, conservent leurs
    // proportions
    resizable(this.obj, {
        aspectRatio: true
      , stop: function(e, ui){
          // NON : pour les objets qui sont 2DRezable (aspectRatio = true),
          // on part toujours du principe qu'on en redimensionne un 
          // seul à la fois.
          // const wDiff = my.getWidth.call(my) - my.width
          // const hDiff = my.getHeight.call(my) - my.height
          // AObjet.applyToSelection({me:my, dWidth: wDiff, dHeight:hDiff, adjust:true})
          my.width  = my.getWidth.call(my)
          my.height = my.getHeight.call(my)
          my.ajustePosition.call(my)
      }
    })
  } else if ( this.type == 'ext' ) {
    // Extrait de partition : taille proportionnelle, gardée comme
    // échelle de son image
    resizable(this.obj, {
        aspectRatio: true
      , stop: function(e, ui){ my.onResized() }
    })
  } else if ( this.type == 'cir' ) {
    // Cercle : Maj garde les proportions, Alt garde le centre
    resizable(this.obj, {
        handles: 'e,s,se'
      , keys: true
      , stop: function(e, ui){
          my.width  = my.getWidth.call(my)
          my.height = my.getHeight.call(my)
          my.left   = Math.round(ui.position.left)
          my.top    = Math.round(ui.position.top)
      }
    })
  } else if ( this.isVresizable && this.isHresizable ) {
    resizable(this.obj, {
        handles: 'e,s'
      , start: function(e, ui){ my.memoriseTailleAvantResize() }
      , stop: function(e, ui){
          const wDiff = my.getWidth.call(my) - my.width
          const hDiff = my.getHeight.call(my) - my.height          
          AObjet.applyToSelection({me:my, dWidth: wDiff, dHeight:hDiff, adjust:true})
          // Avant :
          // my.width  = my.getWidth.call(my)
          // my.height = my.getHeight.call(my)
          // my.ajustePosition.call(my)
      }
    })
  } else if ( this.isHresizable ) {
    resizable(this.obj, {
      handles:'e'
    , start: function(e, ui){ my.memoriseTailleAvantResize(/* width only */ true) }
    , stop: function(e, ui){
        const wDiff = my.getWidth.call(my) - my.width
        AObjet.applyToSelection({me:my, dWidth: wDiff})
        // Avant :
        // my.width = my.getWidth.call(my)
      }
    })
  }
  // Accord, harmonie : étirés par leur bord droit (#268)
  this.isStretchable && this.observeStretch()
  if ( this.isDelimiter ) {
    // Délimitation : poignée du bas, hauteur (texte) modifiée en direct
    resizable(this.obj, {
        handles: 's'
      , resize: function(e, ui){ my.content = heightText(ui.size.height * mmPerTablePx(), my.content) }
      , stop: function(e, ui){ setModified() }
    })
  }
  if ( this.hasVerticalLine ) { 
    resizable(this.obj, {
      handles: 's'
    , alsoResize: my.verticalLine
    , stop: function(e, ui) {
        my.height = my.verticalLine.offsetHeight
      }
    }) 
  }
  // Pour tout déselectionner même lors d'un déplacement
  // cf. bug #10
  listen(this.obj, 'mousedown', this.onMouseDown.bind(this))
  // Menu contextuel (clic droit ou Ctrl-clic)
  listen(this.obj, 'contextmenu', this.onContextMenu.bind(this))

  // Draggable
  draggable(this.obj, {
      rien:function(){}
      // Avec ALT, c'est une copie qu'on déplace (duplication),
      // l'original reste en place.
    , helper:function(e){
        if ( !e.altKey ) return this
        const copie = this.cloneNode(true)
        copie.removeAttribute('id')
        copie.style.cursor = 'copy'
        return copie
      }
    , drag:function(e,ui){
        // Maj : un seul axe, celui du plus grand déplacement
        e.shiftKey && keepOneAxis(ui, this.debLeft, this.debTop)
        // Saut de page, délimitation, texte pleine largeur (#395) :
        // déplacement vertical seulement
        ;(my.isLayoutLine || my.isFullWidth) && (ui.position.left = this.debLeft)
        // Copie d'un groupe (Alt, #269) : les copies des autres marques
        // du groupe suivent
        if ( this.forDuplication && this.groupGhosts ) {
          const dx = ui.position.left - this.debLeft, dy = ui.position.top - this.debTop
          this.groupGhosts.forEach(({el, ao}) => {
            el.style.left = px(ao.left + dx)
            el.style.top  = px(ao.top + dy)
          })
        }
        // Les autres marques sélectionnées suivent la marque déplacée
        if ( !this.forDuplication && my.isSelected ) {
          const diffTop   = this.debTop - ui.position.top
          const diffLeft  = this.debLeft - ui.position.left
          AObjet.eachSelection(ao => {
            if ( ao === my || !ao.obj ) return
            ao.obj.style.top   = px(ao.top - diffTop)
            ao.obj.style.left  = px(ao.isLayoutLine ? ao.left : ao.left - diffLeft)
          })
        }
      }
    , start:function(e,ui){
        // console.log("Départ : ", {
        //   obj_top: my.top,
        //   obj_left: my.left,
        //   ui_top: ui.position.top,
        //   ui_left: ui.position.left
        // })
        this.debTop  = 0 + parseInt(ui.position.top, 10)
        this.debLeft = 0 + parseInt(ui.position.left,10)
        this.forDuplication = ui.helper[0] !== my.obj
        this.initData = Object.assign({}, my.data)
        // La copie (Alt) n'entre pas dans le groupe de l'original
        delete this.initData.groups
        // (copie : jamais la variable de l'original, #406)
        delete this.initData.variable
        // Copie (Alt) d'une marque de la sélection (#277) ou d'un groupe
        // (#269) : toute la sélection, ou tout le groupe, est copiée ;
        // aperçu des autres marques pendant le déplacement
        this.groupGhosts = null
        const outer = this.forDuplication && Groups.outerOf(my)
        const selection = (AObjet.selection || []).filter(ao => ao instanceof AMark && ao.obj)
        const many = this.forDuplication && my.isSelected && selection.length > 1
        if ( many || outer ) {
          this.groupMembers = many ? selection : AObjet.items.filter(ao => ao instanceof AMark && ao.obj && Groups.outerOf(ao) == outer)
          this.groupGhosts = this.groupMembers.filter(ao => ao !== my).map(ao => {
            const el = ao.obj.cloneNode(true)
            el.removeAttribute('id')
            el.classList.remove('selected')
            el.style.cursor = 'copy'
            el.style.pointerEvents = 'none'
            ao.obj.parentNode.appendChild(el)
            return {el, ao}
          })
        }
      }
    , stop:function(e,ui){
        // console.log("Fin : ", {
        //   obj_top: my.top,
        //   obj_left: my.left,
        //   ui_top: ui.position.top,
        //   ui_left: ui.position.left
        // })
        // console.log("-> stop")
        // Maj au relâchement : un seul axe, celui du plus grand
        // déplacement (Maj pouvant être pressée en cours de route)
        // Saisie rapide (#260) : marque lâchée sur une touche du clavier,
        // affectée à la touche ; la marque (et la sélection) revient à
        // sa place
        if ( QuickKeyboard.dropMark(my, e.clientX, e.clientY) ) {
          this.forDuplication && ui.helper[0] !== my.obj && ui.helper[0].remove()
          ;[my, ...(my.isSelected ? (AObjet.selection || []) : [])].forEach(ao => {
            if ( !ao.obj ) return
            ao.obj.style.top  = px(ao.top)
            ao.obj.style.left = px(ao.left)
          })
          my.justMoved = true
          return
        }
        e.shiftKey && keepOneAxis(ui, this.debLeft, this.debTop)
        ;(my.isLayoutLine || my.isFullWidth) && (ui.position.left = this.debLeft)
        const diffTop   = this.debTop - ui.position.top
        const diffLeft  = this.debLeft - ui.position.left
        // console.log("diffLeft = %i / diffTop = %i", diffLeft, diffTop)
        let saufId = null
        // Copie d'un groupe (Alt, #269) : toutes ses marques, mêmes
        // distances, dans un nouveau groupe
        if ( this.forDuplication && this.groupGhosts ) {
          this.groupGhosts.forEach(({el}) => el.remove())
          this.groupGhosts = null
          ui.helper[0] !== my.obj && ui.helper[0].remove()
          const dx = ui.position.left - this.debLeft, dy = ui.position.top - this.debTop
          const newGroups = {}
          const copies = this.groupMembers.map(ao => {
            const data = JSON.parse(JSON.stringify(ao.data))
            delete data.id
            delete data.variable
            delete data.grp
            data.groups && (data.groups = data.groups.map(g => newGroups[g] || (newGroups[g] = Groups.newId(Object.values(newGroups)))))
            Object.assign(data, {left: ao.left + dx, top: ao.top + dy})
            const copy = AMark.createNew(null, data)
            copy && copy.isBorne && copy.placeAtHeight()
            // (partition rapide : son propre fichier, #509)
            copy && copy.ownMusImage && copy.ownMusImage()
            return copy
          }).filter(Boolean)
          AObjet.deselectAll()
          copies.forEach(c => AObjet.addToSelection(c))
          setModified()
          return
        }
        if ( this.forDuplication ) {
          // Créer la nouvelle marque
          var newMark = AMark.createNew(e, this.initData)
          newMark.ajustePosition(ui.position.left, ui.position.top)
          // Marque de forme : toujours à sa hauteur
          newMark.isBorne && newMark.placeAtHeight()
          // Partition rapide : nouvelle instance, son propre fichier (#509)
          newMark.ownMusImage && newMark.ownMusImage()
          saufId = newMark.id
        } else {
          // Une seule annulation pour la marque et celles déplacées avec
          // elle (#351)
          Cancel.move([my, ...(AObjet.selection || []).filter(ao => ao !== my)], () => {
            // (calée sur les marques déjà posées, pas sur celles déplacées
            // avec elle, #305)
            const moved = my.isSelected ? (AObjet.selection || []).slice() : []
            // (pleine largeur : position horizontale propre gardée, #395)
            my.ajustePosition(my.isFullWidth ? my.left : ui.position.left, ui.position.top, moved)
            // Marque de forme : toujours à sa hauteur
            my.isBorne && my.placeAtHeight()
            my.justMoved = true // pour empêcher le re-select
            saufId = my.id
            /**
             * S'il y a d'autres objets sélectionnés, on les 
             * déplace aussi ; chacun se cale sur les marques déjà posées
             * (#305)
             */
            const others = (AObjet.selection || []).filter(ao => ao.id != saufId)
            others.forEach(ao => {
              ao.left = ao.left - diffLeft
              ao.top  = ao.top - diffTop
            })
            const movedAll = (AObjet.selection || []).slice()
            others.forEach(ao => ao.ajustePosition && !ao.isBorne && ao.ajustePosition(ao.left, ao.top, movedAll))
          })
        }
        // La copie devient la sélection
        if ( this.forDuplication ) {
          AObjet.deselectAll()
          AObjet.addToSelection(newMark)
        }
        // console.log("<- stop")
      }
  })
}

/**
 * Sans largeur/hauteur enregistrée, my.width/my.height renverraient
 * la taille APRÈS redimensionnement (différence nulle, rien n'est
 * enregistré). On fixe donc la taille de départ.
 */
memoriseTailleAvantResize(widthOnly){
  this.data.width  || (this.data.width  = this.getWidth())
  // (texte long : largeur désormais réglée, plus de maximum, #471)
  this.obj.style.removeProperty('max-width')
  widthOnly || this.data.height || (this.data.height = this.getHeight())
}

onClick(e){
  // Lien vers une mesure (« {m12} », #522) ; fenêtre scindée : dans la
  // vue du haut
  const link = e.target instanceof Element && e.target.closest('span.goto-measure')
  if ( link ) { Split.gotoMeasureFromForm(Number(link.dataset.measure)) ; return stopEvent(e) }
  // Marque verrouillée : le clic remonte jusqu'à la table (création)
  if ( this.isLocked ) return
  if ( this.justMoved ) {
    this.justMoved = false
  } else if ( e.shiftKey ) {
    this.toggleFromSelection(/* keep_other = */ true)
  } else {
    // Clic simple : la marque devient la seule sélectionnée
    AObjet.deselectAll()
    AObjet.addToSelection(this)
    // Marque de forme : déplie/replie le nom de la portion
    this.isBorne && this.toggleExpanded()
  }
  return stopEvent(e)
}

/**
 * MENU CONTEXTUEL de la marque (clic droit ou Ctrl-clic)
 * Verrouiller, aligner et supprimer s'appliquent à toute la sélection
 * quand la marque en fait partie, à la marque seule sinon.
 */
onContextMenu(e){
  stopEvent(e)
  invoke('menu:popup', {items: this.contextMenuItems})
    .then(choice => choice && this.onContextChoice(choice))
    .catch(err => console.error(err))
  return false
}

// Éléments du menu contextuel
get contextMenuItems(){
  const T = (k) => t(`ui.mark_context.${k}`)
  const items = [
      {label: T(this.isLocked ? 'unlock' : 'lock'), value: 'lock'}
  ]
  // « Aspect… » juste sous « Verrouiller » (#388) : bord, taille et
  // alignement du texte (#287, #348)
  // (note de texte : « Aspect… », numéro compris, #461 ; degré de note)
  ;this.hasAspect && items.push({label: T('aspect'), value: 'border'})
  items.push(
      {label: T('edit'), value: 'edit'}
    , {type: 'separator'}
    , {label: T('align'), value: 'align'}
  )
  this.type == 'acc' && items.push({label: T('align_harmony'), value: 'alignHarmony'})
  this.type == 'har' && items.push({label: T('align_chord'),   value: 'alignChord'})
  this.isBorne && items.push({label: T('align_measure'), value: 'alignMeasure'}, {label: T('form_height'), value: 'formHeight'})
  // Marque de forme : passage de la version borne à la version cadre et
  // inversement
  FORME_CADRE_BORNE[this.subtype] && this.isForme && items.push({label: T(this.isBorne ? 'to_frame' : 'to_marker'), value: 'toggleFrame'})
  // Marque de forme : début de portion → sa fin, fin de portion → son
  // début (#354, #501)
  const portionStart = Forme.portionStartOf(this)
  if ( portionStart ) {
    const level = TYPES_FORME[portionStart.subtype].level
    items.push({type: 'separator'}, portionStart === this
      ? {label: T(`goto_portion_end.${level}`),   value: 'gotoPortionEnd'}
      : {label: T(`goto_portion_start.${level}`), value: 'gotoPortionStart'})
  }
  // Segment horizontal : ouvert ou fermé à droite, à gauche (#291)
  if ( this.isSegmentHorizontal ) {
    items.push(
        {label: T(this.data.open_right ? 'close_right' : 'open_right'), value: 'toggleOpenRight'}
      , {label: T(this.data.open_left  ? 'close_left'  : 'open_left'),  value: 'toggleOpenLeft'}
    )
  }
  // Mode gris : sortir la marque du mode gris (ou l'y remettre)
  Aspect.isGray && !this.isLongText && items.push({label: T(this.isUngray ? 'regray' : 'ungray'), value: 'toggleGray'})
  this.type == 'ext' && items.push({type: 'separator'}, {label: t('ui.system_menu.open_image'), value: 'openImage'}, {label: T('reload_image'), value: 'reloadImage', enabled: !!this.data.file})
  // Deux marques sélectionnées : les relier ou les délier (cf. Liaison.js)
  if ( this.isSelected ) {
    Liaison.canLink(AObjet.selection) && items.push({type: 'separator'}, {label: T('link'), value: 'link'})
    Liaison.linkOf(AObjet.selection) && items.push({type: 'separator'}, {label: T('unlink'), value: 'unlink'})
  }
  items.push({type: 'separator'}, {label: T('delete'), value: 'delete'})
  return items
}

onContextChoice(choice){
  const targets = this.isSelected && AObjet.selection.length > 1 ? AObjet.dupSelection() : [this]
  switch(choice){
    case 'lock':
      const lock = !this.isLocked
      targets.forEach(m => lock ? m.lock() : m.unlock({select: true}))
      setModified()
      break
    // (texte long : édition sur la table, jamais l'éditeur)
    case 'edit':          return this.edit()
    case 'toggleGray':
      const out = !this.isUngray
      targets.forEach(m => m.setUngray(out))
      setModified()
      break
    case 'border':        return BorderEditor.open([this, ...targets.filter(m => m !== this)])
    case 'openImage':     return this.openImage()
    case 'reloadImage':   return this.showImage()
    case 'align':         return targets.forEach(m => m.alignOnSameType())
    // Tous les accords (harmonies) de la sélection, chacun sur son
    // harmonie (accord) (#324)
    case 'alignHarmony':  return AMark.alignAllOn(targets.filter(m => m.type == 'acc'), 'har', 'no_harmony_mark')
    case 'alignChord':    return AMark.alignAllOn(targets.filter(m => m.type == 'har'), 'acc', 'no_chord_mark')
    case 'link':          return Liaison.link(AObjet.selection) && AObjet.setMenusState()
    case 'unlink':        return Liaison.unlink(AObjet.selection)
    case 'alignMeasure':  return targets.filter(m => m.isBorne).forEach(m => m.placeOnMeasure())
    case 'formHeight':    return targets.filter(m => m.isBorne).forEach(m => m.placeAtHeight())
    case 'gotoPortionStart': return Forme.gotoPortion(this, false)
    case 'gotoPortionEnd':   return Forme.gotoPortion(this, true)
    case 'toggleOpenRight':
    case 'toggleOpenLeft':
      const side = choice == 'toggleOpenRight' ? 'right' : 'left'
      const open = !this.data[`open_${side}`]
      targets.filter(m => m.isSegmentHorizontal).forEach(m => m.setOpen(side, open))
      setModified()
      break
    case 'toggleFrame':
      // Toutes les marques de forme de la sélection prennent la version
      // de la marque cliquée
      const toFrame = this.isBorne
      targets.filter(m => m.isForme && FORME_CADRE_BORNE[m.subtype] && m.isBorne == toFrame).forEach(m => m.changeType('frm', FORME_CADRE_BORNE[m.subtype]))
      break
    case 'delete':
      AObjet.removeMarks(targets)
      AObjet.deselectAll()
      setModified()
      break
  }
}

/**
 * Élément portant le bord de la marque : 'obj' (la marque), 'content'
 * (son contenu) ou null (marque sans bord). Cf. « Épaisseur des
 * bords… » (BorderEditor.js).
 */
// Position du texte au-dessus ou au-dessous de la marque (motif : nom,
// au-dessus par défaut, #304 ; extrait : légende, au-dessous, #469)
get hasNamePos(){ return this.type == 'mot' || (this.type == 'ext' && this.hasText) }
get defaultNamePos(){ return this.type == 'ext' ? 'below' : 'above' }
get namePos(){ return ['above', 'below'].includes(this.data.name_pos) ? this.data.name_pos : this.defaultNamePos }
// (+v+ : aperçu, sinon la position enregistrée)
applyNamePos(v){
  if ( !this.spanContent || !['mot', 'ext'].includes(this.type) ) return
  v = v || this.namePos
  this.spanContent.classList.toggle('below', v == 'below')
  this.spanContent.classList.toggle('above', v == 'above')
}
// Marque réglable par « Aspect… » (bord, alignement, ou texte seul :
// note de texte, degré de note)
get hasAspect(){ return !!(this.borderTarget || this.textAligns || ['ntx', 'deg'].includes(this.type)) }
get borderTarget(){
  if ( this.isFormeCadre || this.type == 'not' ) return 'content'
  if ( this.type == 'txt' && this.subtype == 'mes' && this.data.line ) return 'content'
  // Textes : bords réglables (« Aspect », #390)
  if ( this.isTextAspect ) return 'content'
  if ( ['cir', 'mot', 'seg', 'emp', 'cad'].includes(this.type) ) return 'obj'
  // Extrait : trait réglable autour de lui (#469)
  if ( this.type == 'ext' ) return 'obj'
  // Note de texte, lettre dans un cercle : comme un cercle (#461)
  if ( this.type == 'ntx' && this.subtype == 'l' ) return 'obj'
  if ( this.type == 'bbx' && ['box', 'cel', 'bxt'].includes(this.subtype) ) return 'obj'
  return null
}

// Marque à trait et texte (sauf accord, harmonie, modulation) : taille
// du texte réglable dans « Aspect » (#287)
get hasAspectText(){
  return !!this.borderTarget && !['acc', 'har', 'mod'].includes(this.type)
    && !!this.contentSpan && '' !== String(this.content || '').trim()
}

// Alignements possibles du texte dans « Aspect » (#348), null si le
// texte n'est pas alignable (pas de texte, cercle, cadence, modulation,
// cadre de forme, segment vertical…). Textes : justifié en plus.
get textAligns(){
  // Extrait : sa légende (#469)
  if ( this.type == 'ext' ) return this.hasText ? ['left', 'center', 'right'] : null
  if ( '' === String(this.content || '').trim() ) return null
  const LCR = ['left', 'center', 'right']
  switch(this.type){
    case 'txt': return ['mes', 'idx'].includes(this.subtype) ? null : [...LCR, 'justify']
    case 'mot':
    case 'emp': return LCR
    case 'seg': return ['h-up', 'h-down'].includes(this.subtype) ? LCR : null
    case 'bbx': return ['cel', 'bxt'].includes(this.subtype) ? LCR : null
  }
  return null
}
// Alignement du texte sans réglage (aspect d'origine de la marque)
get defaultTextAlign(){
  // Texte long : alignement des préférences (« Textes longs », #391)
  if ( this.isLongText ) return pref('long_text_align') || 'left'
  return ['mot', 'seg', 'ext'].includes(this.type) || (this.type == 'bbx' && this.subtype == 'bxt') ? 'center' : 'left'
}
// Alignement courant du texte (réglé, sinon celui par défaut)
get textAlign(){
  const aligns = this.textAligns || []
  return aligns.includes(this.data.align) ? this.data.align : this.defaultTextAlign
}

// Taille (px) du texte : réglée (data.text_size, aperçu), sinon celle
// de son style
get textSize(){
  const v = this.textSizePreview !== undefined ? this.textSizePreview : this.data.text_size
  return null != v ? Number(v) : Math.round(parseFloat(getComputedStyle(this.contentSpan).fontSize))
}
applyTextSize(){
  if ( !this.contentSpan ) return
  const v = this.textSizePreview !== undefined ? this.textSizePreview : this.data.text_size
  null != v ? this.contentSpan.style.setProperty('font-size', px(v), 'important') : this.contentSpan.style.removeProperty('font-size')
}
previewTextSize(v){ this.textSizePreview = v ; this.applyTextSize() }
confirmTextSize(){
  if ( this.textSizePreview === undefined ) return
  null == this.textSizePreview ? delete this.data.text_size : (this.data.text_size = this.textSizePreview)
  delete this.textSizePreview
  setModified()
}
cancelTextSize(){ delete this.textSizePreview ; this.applyTextSize() }

// Intensité (0 blanc à 100 noir) du texte d'une marque sans bord (p.e.
// texte, #360) : réglée (data.text_intensity, aperçu), sinon celle de
// son style
get textIntensity(){
  const v = this.textIntensityPreview !== undefined ? this.textIntensityPreview : this.data.text_intensity
  if ( null != v ) return Number(v)
  return this.textColor ? 100 : AMark.intensityOf(getComputedStyle(this.contentSpan).color)
}
applyTextIntensity(){
  if ( !this.contentSpan ) return
  const v = this.textIntensityPreview !== undefined ? this.textIntensityPreview : this.data.text_intensity
  const c = this.textColor
  const span = this.contentSpan
  // (bord porté par le contenu : il ne doit pas suivre la couleur du texte)
  const keepBorder = this.borderTarget == 'content'
  keepBorder && span.style.removeProperty('border-color')
  const borderColor = keepBorder && getComputedStyle(span).borderTopColor
  if ( c ) span.style.setProperty('color', AMark.colorAt(c, null != v ? v : 100), 'important')
  else if ( null != v ) span.style.setProperty('color', `hsl(0 0% ${100 - Number(v)}%)`, 'important')
  else span.style.removeProperty('color')
  keepBorder && (c || null != v) && span.style.setProperty('border-color', borderColor)
  // (côtés réglés, #376 : effacés ci-dessus avec border-color)
  keepBorder && this.applySides()
}
previewTextIntensity(v){ this.textIntensityPreview = v ; this.applyTextIntensity() }
confirmTextIntensity(){
  if ( this.textIntensityPreview === undefined ) return
  null == this.textIntensityPreview ? delete this.data.text_intensity : (this.data.text_intensity = this.textIntensityPreview)
  delete this.textIntensityPreview
  setModified()
}
cancelTextIntensity(){ delete this.textIntensityPreview ; this.applyTextIntensity() }

// Couleur (#rrggbb) du texte (#366) : réglée (data.text_color, aperçu),
// sinon null. Modulée par l'intensité (cf. colorAt).
get hasText(){ return !!this.contentSpan && '' !== String(this.content || '').trim() }
get textColor(){
  const v = this.textColorPreview !== undefined ? this.textColorPreview : this.data.text_color
  return v || null
}
previewTextColor(v){ this.textColorPreview = v ; this.applyTextIntensity() }
confirmTextColor(){
  if ( this.textColorPreview === undefined ) return
  this.textColorPreview ? (this.data.text_color = this.textColorPreview) : delete this.data.text_color
  delete this.textColorPreview
  setModified()
}
cancelTextColor(){ delete this.textColorPreview ; this.applyTextIntensity() }

/* --- Style du texte (#469) : italique, gras, souligné, cumulables ---
   data.text_style : liste ('italic', 'bold', 'underline'), aperçu dans
   textStylePreview (gardé par confirmTextStyle) */
static TEXT_STYLES = ['italic', 'bold', 'underline']
get textStyle(){
  const v = this.textStylePreview !== undefined ? this.textStylePreview : this.data.text_style
  return AMark.TEXT_STYLES.filter(k => (v || []).includes(k))
}
applyTextStyle(){
  const span = this.contentSpan
  if ( !span ) return
  const st = this.textStyle
  st.includes('italic') ? span.style.setProperty('font-style', 'italic', 'important') : span.style.removeProperty('font-style')
  st.includes('bold') ? span.style.setProperty('font-weight', 'bold', 'important') : span.style.removeProperty('font-weight')
  st.includes('underline') ? span.style.setProperty('text-decoration', 'underline', 'important') : span.style.removeProperty('text-decoration')
  // (encre recentrée : cercles, notes de texte)
  this.centerInk && this.centerInk()
}
// (+v+ : liste des styles, null : aucun)
previewTextStyle(v){ this.textStylePreview = v ; this.applyTextStyle() }
confirmTextStyle(){
  if ( this.textStylePreview === undefined ) return
  const v = (this.textStylePreview || []).filter(k => AMark.TEXT_STYLES.includes(k))
  v.length ? (this.data.text_style = v) : delete this.data.text_style
  delete this.textStylePreview
  setModified()
}
cancelTextStyle(){ delete this.textStylePreview ; this.applyTextStyle() }

/* --- Mise en forme des textes (#390) ---
   Police (data.font), marges intérieures (data.padding, px), colonnes
   (data.columns, gouttière data.gutter, px), pleine largeur
   (data.full_width : largeur des systèmes, soit la largeur de la page
   hors marges à l'export). Aperçu dans textLayoutPreview (gardé par
   confirmTextLayout). */
static TEXT_LAYOUT_PROPS = ['font', 'padding', 'columns', 'gutter', 'full_width']
get isTextAspect(){ return this.type == 'txt' && !['mes', 'idx'].includes(this.subtype) }
get textLayout(){
  const res = {}
  AMark.TEXT_LAYOUT_PROPS.forEach(k => {
    const pv = this.textLayoutPreview
    let v = pv && k in pv ? pv[k] : this.data[k]
    // (texte long : pleine largeur des préférences, sauf réglage propre, #516)
    k == 'full_width' && null == v && this.isLongText && (v = !!pref('long_text_full_width'))
    null != v && false !== v && '' !== v && (res[k] = v)
  })
  return res
}
applyTextLayout(){
  const span = this.contentSpan
  if ( !span || !this.obj || !this.isTextAspect ) return
  const L = this.textLayout
  L.font ? span.style.setProperty('font-family', `"${L.font}"`, 'important') : span.style.removeProperty('font-family')
  const pads = AMark.paddingsOf(L.padding)
  pads ? span.style.setProperty('padding', pads.map(v => px(v)).join(' ')) : span.style.removeProperty('padding')
  // Colonnes : réglage propre (1 compris), sinon celui des préférences
  // (textes longs, #531)
  const own = Number(L.columns) >= 1
  const n = own ? Number(L.columns) : (this.isLongText ? Number(pref('long_text_columns')) || 1 : 1)
  this.obj.classList.toggle('txt-cols', n > 1)
  own ? span.style.setProperty('column-count', String(n)) : span.style.removeProperty('column-count')
  n > 1 && null != L.gutter ? span.style.setProperty('column-gap', px(Number(L.gutter))) : span.style.removeProperty('column-gap')
  // (colonnes visibles sur la table, #393)
  this.updateColumnGuides()
  this.obj.classList.toggle('full-width', !!L.full_width)
  if ( L.full_width ) {
    this.obj.style.setProperty('left', px(AMark.systemsLeft), 'important')
    this.obj.style.setProperty('width', px(Number(pref('systeme_width'))), 'important')
  } else {
    this.obj.style.removeProperty('left') ; this.obj.style.removeProperty('width')
    this.setLeft(this.left)
    this.data.width && this.applyWidth(this.width)
  }
  // Texte long sans largeur réglée : au plus la moitié de la largeur des
  // systèmes (#471)
  const maxW = this.isLongText && !L.full_width && !this.data.width
  maxW ? this.obj.style.setProperty('max-width', px(Math.round(Number(pref('systeme_width')) / 2))) : this.obj.style.removeProperty('max-width')
}
get isFullWidth(){ return this.isTextAspect && !!this.textLayout.full_width }
// Position horizontale : pleine largeur, toujours au bord des systèmes
// (annulation d'un déplacement comprise, #394)
setLeft(v){
  super.setLeft(v)
  this.isFullWidth && this.applyTextLayout()
}
/**
 * Texte long en colonnes : bord du bloc et gouttières montrés sur la
 * table (pointillés très légers), jamais à l'export (#393). Suivent la
 * taille du texte.
 */
observeColumns(){
  if ( !this.isLongText || !this.contentSpan || this._colObserver ) return
  this._colObserver = new ResizeObserver(() => this.updateColumnGuides())
  this._colObserver.observe(this.contentSpan)
}
updateColumnGuides(){
  const span = this.contentSpan
  if ( !this.obj || !span ) return
  let g = this.obj.querySelector(':scope > div.col-guides')
  const cs = getComputedStyle(span)
  const n = parseInt(cs.columnCount, 10) || 1
  if ( !this.isLongText || n < 2 ) { g && g.remove() ; return }
  g || (g = DCreate('DIV', {class: 'col-guides'}), this.obj.appendChild(g))
  const W = span.offsetWidth, H = span.offsetHeight
  Object.assign(g.style, {left: px(span.offsetLeft), top: px(span.offsetTop), width: px(W), height: px(H)})
  const num = k => parseFloat(cs[k]) || 0
  const x0 = num('paddingLeft') + num('borderLeftWidth')
  const inner = W - x0 - num('paddingRight') - num('borderRightWidth')
  const gap = parseFloat(cs.columnGap) || 0
  const c = (inner - (n - 1) * gap) / n
  const xs = []
  for ( let k = 0 ; k < n - 1 ; ++k ) { const x = x0 + k * (c + gap) + c ; xs.push(x, x + gap) }
  g.replaceChildren(...xs.map(x => DCreate('SPAN', {class: 'col-line', style: `left:${x}px`})))
}

// Marges intérieures [haut, droite, bas, gauche] de +v+ (nombre : les
// quatre ; liste de 4), null si aucune
static paddingsOf(v){
  if ( null == v || '' === v ) return null
  if ( Array.isArray(v) ) return v.length == 4 && v.every(x => !isNaN(Number(x))) ? v.map(Number) : null
  const n = Number(v)
  return isNaN(n) ? null : [n, n, n, n]
}
// Bord gauche des systèmes sur la table (pleine largeur)
static get systemsLeft(){
  const img = document.querySelector('img.systeme')
  return img ? img.offsetLeft : 0
}
// (+values+ : {prop: valeur}, null = valeur par défaut)
previewTextLayout(values){
  this.textLayoutPreview = Object.assign(this.textLayoutPreview || {}, values)
  this.applyTextLayout()
}
confirmTextLayout(){
  const pv = this.textLayoutPreview
  if ( !pv ) return
  // (texte long sans pleine largeur alors que la préférence la demande :
  // gardé, #516)
  const keepFalse = k => k == 'full_width' && this.isLongText && !!pref('long_text_full_width')
  Object.entries(pv).forEach(([k, v]) => false === v && keepFalse(k) ? (this.data[k] = false) : (null == v || false === v || '' === v ? delete this.data[k] : (this.data[k] = v)))
  delete this.textLayoutPreview
  this.applyTextLayout()
  setModified()
}
cancelTextLayout(){ if ( !this.textLayoutPreview ) return ; delete this.textLayoutPreview ; this.applyTextLayout() }

/**
 * Bords de la marque {width, line, intensity} : réglés (data.border,
 * aperçu en cours), sinon ceux des préférences et de son style.
 * intensity : 0 (blanc) à 100 (noir), cf. intensityOf
 */
get border(){
  const st = Object.assign({}, this.data.border, this.borderPreview)
  // (0 : sans trait, #392)
  null != st.width && '' !== st.width || (st.width = (this.borderPrefKey && Number(pref(this.borderPrefKey))) || 1)
  // (bords lus hors sélection, qui les change, p.e. cadence, #410)
  const selected = this.obj.classList.contains('selected')
  selected && this.obj.classList.remove('selected')
  const cs = getComputedStyle(this.borderTarget == 'content' ? this.contentSpan : this.obj)
  const sides = ['top', 'right', 'bottom', 'left'].filter(s => parseFloat(cs.getPropertyValue(`border-${s}-width`)) > 0)
  st.line || (st.line = sides.some(s => cs.getPropertyValue(`border-${s}-style`) == 'dashed') ? 'dashed' : 'solid')
  if ( null == st.intensity ) {
    const key = this.borderPrefKeyOf('intensity'), p = key ? pref(key) : ''
    st.intensity = '' !== p && null != p ? Number(p) : (st.color ? 100 : AMark.intensityOf(cs.getPropertyValue(`border-${sides[0] || 'top'}-color`)))
  }
  selected && this.obj.classList.add('selected')
  return st
}

/* --- Courbure (segments au-dessus, en dessous) et rotation (#371) --- */

// Courbure du segment horizontal : 0 (droit) à 100 (arc sur toute la
// hauteur des crochets), réglée (data.curve) ou en aperçu. Côté portée :
// les bouts vers la portée, le milieu à l'opposé (cf. AMark.css .curved)
get curve(){
  const v = this.curvePreview !== undefined ? this.curvePreview : this.data.curve
  return Math.max(0, Math.min(100, Number(v) || 0))
}
applyCurve(){
  if ( !this.obj ) return
  const c = this.isSegmentHorizontal ? this.curve : 0
  this.obj.classList.toggle('curved', c > 0)
  c > 0 ? this.obj.style.setProperty('--seg-curve', `${c}%`) : this.obj.style.removeProperty('--seg-curve')
}
// (valeur null : celle par défaut, droit)
previewCurve(v){ this.curvePreview = v ; this.applyCurve() }
confirmCurve(){
  if ( this.curvePreview === undefined ) return
  const v = Number(this.curvePreview) || 0
  delete this.curvePreview
  v > 0 ? (this.data.curve = Math.min(100, v)) : delete this.data.curve
  this.applyCurve()
  setModified()
}
cancelCurve(){ delete this.curvePreview ; this.applyCurve() }

// Rotation : −90 à +90 degrés, 0 = droit (sans rotation), négatif : la
// marque penche à gauche, positif : à droite. Autour du centre de la
// marque. (Anciennes valeurs, 0 à 180 avec 90 = droit : converties, cf.
// migrateRotation.)
get rotation(){
  const v = this.rotationPreview !== undefined ? this.rotationPreview : this.data.rot
  return null == v || isNaN(Number(v)) ? 0 : Math.max(-90, Math.min(90, Number(v)))
}
applyRotation(){
  if ( !this.obj ) return
  const r = this.rotation
  this.obj.style.transform = r == 0 ? '' : `rotate(${r}deg)`
}
// (valeur null : celle par défaut, 0)
previewRotation(v){ this.rotationPreview = v ; this.applyRotation() }
confirmRotation(){
  if ( this.rotationPreview === undefined ) return
  const v = this.rotationPreview
  delete this.rotationPreview
  null == v || Number(v) == 0 ? delete this.data.rot : (this.data.rot = Math.max(-90, Math.min(90, Number(v))))
  this.applyRotation()
  setModified()
}
// Ancienne rotation (data.rotation : 0 à 180, 90 = droit, sous 90 penchée
// à droite) convertie en data.rot (même aspect)
static migrateRotation(data){
  if ( !data || !('rotation' in data) ) return false
  const r = Number(data.rotation)
  delete data.rotation
  if ( !isNaN(r) && r != 90 ) data.rot = Math.max(-90, Math.min(90, 90 - r))
  return true
}
cancelRotation(){ delete this.rotationPreview ; this.applyRotation() }

/* --- Distance du texte au trait (motif, segment, #458) --- */

// Marque dont le texte est hors de ses traits (nom d'un motif, légende
// d'un segment)
get hasTextGap(){ return ['mot', 'seg'].includes(this.type) }
// Distance (px) ajoutée entre le trait et le texte (0 par défaut)
get textGap(){
  const v = this.textGapPreview !== undefined ? this.textGapPreview : this.data.text_gap
  return null == v || isNaN(Number(v)) ? 0 : Math.max(0, Number(v))
}
applyTextGap(){
  if ( !this.obj ) return
  const g = this.textGap
  g ? this.obj.style.setProperty('--text-gap', px(g)) : this.obj.style.removeProperty('--text-gap')
}
previewTextGap(v){ this.textGapPreview = v ; this.applyTextGap() }
confirmTextGap(){
  if ( this.textGapPreview === undefined ) return
  const v = this.textGapPreview
  delete this.textGapPreview
  null == v || Number(v) <= 0 ? delete this.data.text_gap : (this.data.text_gap = Number(v))
  this.applyTextGap()
  setModified()
}
cancelTextGap(){ delete this.textGapPreview ; this.applyTextGap() }

// Couleur +hex+ (#rrggbb) à l'intensité +intensity+ (#366) : 100 la
// couleur même, 0 blanc
static colorAt(hex, intensity){
  const k = Math.max(0, Math.min(100, Number(intensity))) / 100
  const [r, g, b] = [1, 3, 5].map(i => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * k))
  return `rgb(${r}, ${g}, ${b})`
}

// Intensité (0 blanc à 100 noir) de la couleur CSS +color+ (rgb(…))
static intensityOf(color){
  const [r, g, b] = (String(color).match(/[\d.]+/g) || [0, 0, 0]).map(Number)
  return Math.round(100 * (1 - (r + g + b) / 3 / 255))
}

// Bords réglés (data.border, aperçu) appliqués : épaisseur, type de
// trait et intensité des côtés tracés (cf. AMark.css, .cb-obj et
// .cb-content ; .cbw épaisseur, .cbl trait, .cbc intensité). Valeur non
// réglée : celle des préférences.
applyBorder(){
  const target = this.borderTarget
  const st = Object.assign({}, target && this.data.border, this.borderPreview)
  // (épaisseur 0 : réglée, sans trait, #392)
  const width = target && null != st.width ? Number(st.width) : null
  // (trait transparent : invisible, sa place gardée, #402)
  const transparent = target && st.line == 'transparent'
  // (sur la table : pointillé léger, cf. .invisible-line, #407, #409)
  const line = target && (transparent ? INVISIBLE_LINE : st.line)
  // (couleur des traits, #366 : modulée par l'intensité, cf. colorAt)
  const color = transparent ? INVISIBLE_COLOR : target && (st.color ? AMark.colorAt(st.color, null != st.intensity ? st.intensity : this.borderPrefIntensity) : (null != st.intensity && `hsl(0 0% ${100 - Number(st.intensity)}%)`))
  const hasW = null != width
  this.obj.classList.toggle('cb-obj', !!(hasW || line || color) && target == 'obj')
  this.obj.classList.toggle('cb-content', !!(hasW || line || color) && target == 'content')
  this.obj.classList.toggle('cbw', hasW)
  // Marque invisible (trait transparent) : contour pointillé très léger,
  // sur la table seulement (#407)
  this.obj.classList.toggle('invisible-line', !!transparent)
  this.obj.classList.toggle('invisible-line-content', !!transparent && target == 'content')
  this.obj.classList.toggle('cbl', !!line)
  this.obj.classList.toggle('cbc', !!color)
  hasW ? this.obj.style.setProperty('--cb-width', px(width)) : this.obj.style.removeProperty('--cb-width')
  line  ? this.obj.style.setProperty('--cb-line', line)       : this.obj.style.removeProperty('--cb-line')
  color ? this.obj.style.setProperty('--cb-color', color)     : this.obj.style.removeProperty('--cb-color')
  target == 'content' && this.applyTextIntensity()
  // (côté ajouté : épaisseur, trait et couleur des autres, #376)
  this.applySides()
}

/* --- Côtés tracés (#376) ---
   Côté présent par nature (style de la marque) : retiré par la classe
   no_<côté>_border (comme le menu « Marques › Bords ») ; côté absent par
   nature (p.e. bas d'un segment au-dessus) : ajouté par la classe
   with_<côté>_border. Aucune restriction. Classes gardées dans data.css,
   aperçu dans sidesPreview (gardé par confirmSides). */

// Marque sans bord par nature (texte, extrait) : le trait réglé ne trace
// que les côtés choisis (#463, #469) ; classe qui porte ce trait
get chosenSidesClass(){ return this.borderTarget == 'content' ? 'cb-content' : (this.type == 'ext' ? 'cb-obj' : null) }
// Élément qui porte les bords
get sideTarget(){
  return this.borderTarget == 'content' ? this.contentSpan : this.obj
}
// true si la marque règle (ou prévisualise) ses côtés
get hasSideSettings(){
  return !!this.sidesPreview || !!(this.data.css && this.data.css.some(c => /^(no|with)_(top|right|bottom|left)_border$/.test(c)))
}
/**
 * Côtés tracés par nature {top, right, bottom, left} (sans réglage de
 * côté) ; this._sideRef : épaisseur, trait et couleur d'un côté tracé
 */
naturalSides(){
  const el = this.sideTarget, res = {}
  if ( !el || !this.obj ) return res
  // (côtés de la marque elle-même, hors sélection, #412 ; texte : hors
  // trait réglé, qui ne trace que les côtés choisis, #463)
  const classes = [...SIDES.flatMap(d => [`no_${d}_border`, `with_${d}_border`]), 'selected', ...(this.chosenSidesClass ? [this.chosenSidesClass] : [])].filter(c => this.obj.classList.contains(c))
  classes.forEach(c => this.obj.classList.remove(c))
  const props = SIDES.flatMap(d => ['width', 'style', 'color'].map(k => `border-${d}-${k}`))
  const saved = props.map(p => [p, el.style.getPropertyValue(p), el.style.getPropertyPriority(p)])
  props.forEach(p => el.style.removeProperty(p))
  const cs = getComputedStyle(el)
  // (bord transparent, p.e. celui de toute marque pour la sélection : pas
  // un côté tracé)
  const clear = c => /^(transparent|rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\))$/.test(String(c).trim())
  SIDES.forEach(d => res[d] = parseFloat(cs.getPropertyValue(`border-${d}-width`)) > 0 && !['none', 'hidden'].includes(cs.getPropertyValue(`border-${d}-style`)) && !clear(cs.getPropertyValue(`border-${d}-color`)))
  const ref = SIDES.find(d => res[d])
  this._sideRef = ref
    ? {width: cs.getPropertyValue(`border-${ref}-width`), style: cs.getPropertyValue(`border-${ref}-style`), color: cs.getPropertyValue(`border-${ref}-color`)}
    : this.sideRefWithoutSides(cs)
  saved.forEach(([p, v, prio]) => v && el.style.setProperty(p, v, prio))
  classes.forEach(c => this.obj.classList.add(c))
  return res
}
// Trait d'un côté ajouté à une marque sans côté par nature (p.e. texte,
// #390) : épaisseur, trait et couleur réglés, sinon préférence (1 px),
// continu, couleur du texte
sideRefWithoutSides(cs){
  const st = Object.assign({}, this.data.border, this.borderPreview)
  const width = null != st.width ? Number(st.width) : ((this.borderPrefKey && Number(pref(this.borderPrefKey))) || 1)
  const color = st.color ? AMark.colorAt(st.color, null != st.intensity ? st.intensity : this.borderPrefIntensity)
    : (null != st.intensity ? `hsl(0 0% ${100 - Number(st.intensity)}%)` : cs.getPropertyValue('color'))
  return st.line == 'transparent' ? {width: px(width), style: INVISIBLE_LINE, color: INVISIBLE_COLOR} : {width: px(width), style: st.line || 'solid', color}
}
// Côtés tracés {top, right, bottom, left} (réglage, aperçu compris)
get sides(){
  const nat = this.naturalSides(), css = this.data.css || [], pv = this.sidesPreview || {}
  const res = {}
  SIDES.forEach(d => res[d] = d in pv ? !!pv[d] : (nat[d] ? !css.includes(`no_${d}_border`) : css.includes(`with_${d}_border`)))
  return res
}
// Côtés appliqués à l'affichage (classes et styles en ligne du côté)
applySides(){
  const el = this.sideTarget
  if ( !el || !this.obj ) return
  // (texte au trait réglé : côtés choisis seulement, #463)
  const textTrait = !!this.chosenSidesClass && this.obj.classList.contains(this.chosenSidesClass)
  if ( !this.hasSideSettings && !this._sidesApplied && !textTrait ) return
  const nat = this.naturalSides(), sides = this.sides, ref = this._sideRef
  SIDES.forEach(d => {
    ;['width', 'style', 'color'].forEach(k => el.style.removeProperty(`border-${d}-${k}`))
    this.obj.classList.toggle(`no_${d}_border`, nat[d] && !sides[d])
    this.obj.classList.toggle(`with_${d}_border`, !nat[d] && sides[d])
    if ( nat[d] && !sides[d] ) el.style.setProperty(`border-${d}-color`, 'transparent', 'important')
    if ( !nat[d] && sides[d] ) ['width', 'style', 'color'].forEach(k => el.style.setProperty(`border-${d}-${k}`, ref[k], 'important'))
    // (texte : côté non choisi, jamais tracé par le trait réglé, #463)
    if ( !nat[d] && !sides[d] && this.chosenSidesClass ) el.style.setProperty(`border-${d}-width`, '0', 'important')
  })
  this._sidesApplied = this.hasSideSettings || textTrait
}
// Côté +dir+ tracé (+on+) ou non, aussitôt (menu « Marques › Bords »)
setSide(dir, on){
  this.previewSide(dir, on)
  this.confirmSides()
}
previewSide(dir, on){
  this.sidesPreview = Object.assign(this.sidesPreview || {}, {[dir]: !!on})
  this.applySides()
}
// (« Valeur par défaut » : côtés par nature)
previewNaturalSides(){
  this.sidesPreview = this.naturalSides()
  this.applySides()
}
confirmSides(){
  if ( !this.sidesPreview ) return
  const nat = this.naturalSides(), sides = this.sides
  SIDES.forEach(d => {
    this.removeCss(`no_${d}_border`) ; this.removeCss(`with_${d}_border`)
    nat[d] && !sides[d] && this.addCss(`no_${d}_border`)
    !nat[d] && sides[d] && this.addCss(`with_${d}_border`)
  })
  delete this.sidesPreview
  this.applySides()
  setModified()
}
cancelSides(){
  if ( !this.sidesPreview ) return
  delete this.sidesPreview
  this.applySides()
}

/**
 * Préférence de l'épaisseur de bord par défaut de la marque (cf.
 * Preferences_AppData, :border)
 */
get borderPrefKey(){
  if ( !this.borderTarget ) return null
  if ( this.isFormeCadre ) return 'border_form'
  if ( this.type == 'bbx' ) return {box: 'border_box', cel: 'thiness_cellule_line', bxt: 'thiness_border'}[this.subtype]
  if ( this.isTextAspect ) return null // (textes : aucune préférence de bord, #390)
  return {cir: 'border_circle', mot: 'thiness_motif_line', seg: 'thiness_segment_line', emp: 'border_emprunt', cad: 'border_cadence', not: 'border_note', txt: 'border_measure', ntx: 'border_text_note'}[this.type]
}
// Préférence de la propriété +prop+ ('width', 'intensity') du bord
borderPrefKeyOf(prop){
  const key = this.borderPrefKey
  return key && (prop == 'intensity' ? BORDER_INTENSITY[key] : key)
}

// Intensité des traits par défaut (préférence, 100 si vide)
get borderPrefIntensity(){
  const key = this.borderPrefKeyOf('intensity'), p = key && pref(key)
  return '' === p || null == p ? 100 : Number(p)
}

// Valeur propre de +prop+ abandonnée : celle par défaut (préférences)
resetBorder(prop){
  if ( !this.data.border ) return
  delete this.data.border[prop]
  Object.keys(this.data.border).length || delete this.data.border
  this.applyBorder()
}

// Aperçu d'un réglage des bords, gardé seulement par confirmBorder
// (valeur null : celle par défaut)
previewBorder(values){
  this.borderPreview = Object.assign(this.borderPreview || {}, values)
  this.applyBorder()
}
confirmBorder(){
  if ( !this.borderPreview ) return
  const st = Object.assign({}, this.data.border, this.borderPreview)
  Object.keys(st).forEach(k => null == st[k] && delete st[k])
  if ( Object.keys(st).length ) { this.data.border = st } else { delete this.data.border }
  delete this.borderPreview
  setModified()
}
cancelBorder(){
  delete this.borderPreview
  this.applyBorder()
}

/**
 * Délimitation : hauteur (px de la table) de sa hauteur à l'export (son
 * texte, p.e. « 10 mm »)
 */
applyDelimiterHeight(){
  const mm = heightMm(this.content)
  null === mm || (this.obj.style.height = px(Math.max(10, mm / mmPerTablePx())))
}

/**
 * Marque de forme : déplie (nom de la portion visible) ou replie (la
 * borne seule). Repliée par défaut.
 */
toggleExpanded(expanded){
  this.obj.classList.toggle('expanded', expanded)
}

/**
 * Marque de forme : alignée sur sa mesure (cf. Forme.placeOnMeasure).
 * Elle reste ensuite déplaçable librement.
 */
placeOnMeasure(){
  Forme.placeOnMeasure(this) && setModified()
}

/**
 * Marque de forme : replacée à sa hauteur (préférence form_height_<niveau>)
 */
placeAtHeight(){
  Forme.placeAtHeight(this) && setModified()
}

/**
 * Aligne verticalement la marque sur la marque de même type (ou type
 * associé) la plus proche en hauteur, dans le même système
 */
alignOnSameType(){
  const sys = Systeme.getSystemeAssociated(this)
  let best = null, ecart = Infinity
  AObjet.items.forEach(ao => {
    if ( ao === this || !(ao instanceof AMark) ) return
    if ( AObjet.areNotAjustable(ao.type, this.type) && AObjet.areNotAjustable(ao.subtype, this.subtype) ) return
    if ( Systeme.getSystemeAssociated(ao) !== sys ) return
    const d = Math.abs(ao.top - this.top)
    if ( d < ecart ) { ecart = d ; best = ao }
  })
  if ( !best ) return message(t('messages.no_same_type_mark'), {duration: 3000})
  this.top = best.top
  setModified()
}

/**
 * Aligne horizontalement la marque sur la marque de type +type+ du
 * même système qui lui correspond (la plus proche horizontalement, à
 * moins d'une demi-largeur de mesure environ)
 */
/**
 * Marques +marks+ alignées chacune sur la marque de type +type+ la plus
 * proche (cf. alignHorizontallyOn) ; aucune trouvée : message +msgNone+
 */
static alignAllOn(marks, type, msgNone){
  const done = marks.filter(m => m.alignHorizontallyOn(type, null))
  done.length || message(t(`messages.${msgNone}`), {duration: 3000})
  return done.length
}

/**
 * Marque alignée sur la marque de type +type+ la plus proche (même
 * système) ; aucune : message +msgNone+ (null : aucun message)
 * @return true si elle a été alignée
 */
alignHorizontallyOn(type, msgNone){
  const TOLERANCE = 120
  const sys = Systeme.getSystemeAssociated(this)
  let best = null, ecart = Infinity
  AObjet.items.forEach(ao => {
    if ( ao === this || ao.type != type || Systeme.getSystemeAssociated(ao) !== sys ) return
    const d = Math.abs(ao.left - this.left)
    if ( d < ecart ) { ecart = d ; best = ao }
  })
  if ( !best || ecart > TOLERANCE ) { msgNone && message(t(`messages.${msgNone}`), {duration: 3000}) ; return false }
  // Alignement sur le texte lui-même (sans les marges de la boite) :
  // centres alignés, ou début du texte si une marque a une ligne de
  // prolongation (son centre n'est pas celui du texte)
  const a = this.textRect, b = best.textRect
  const z = this.obj.currentCSSZoom || 1
  const dx = (this.prolong || best.prolong)
    ? b.left - a.left
    : (b.left + b.width / 2) - (a.left + a.width / 2)
  this.left = Math.round(this.left + dx / z)
  setModified()
  return true
}

// Rectangle (écran) du texte de la marque, sans les marges de sa boite
get textRect(){
  const span = this.obj.querySelector('span.content') || this.obj
  const range = document.createRange()
  range.selectNodeContents(span)
  const r = range.getBoundingClientRect()
  return r.width ? r : span.getBoundingClientRect()
}

// cf. issue #10
// Marque déjà sélectionnée : la sélection est gardée (déplacement,
// redimensionnement de toutes les marques sélectionnées)
onMouseDown(e){
  if ( e.shiftKey || this.isSelected ) return
  AObjet.deselectAll()
  // Marque groupée : tout son groupe est sélectionné, donc déplacé avec
  // elle (cf. Groups.js)
  this.data.groups && this.data.groups.length && AObjet.addToSelection(this)
}

toggleFromSelection(keep_other){
  if ( this.isSelected ) {
    AObjet.removeFromSelection(this)
  } else {
    keep_other || AObjet.deselectAll()
    AObjet.addToSelection(this)
  }  
}

setSelected(){
  this.obj.classList.add('selected')
  this.obj.style.zIndex = 10
  this.isSelected = true
  // (verrouillée, sélectionnée depuis la liste des marques : déplaçable
  // tant qu'elle est sélectionnée, #438)
  this.isLocked && draggable(this.obj, 'enable')
}
unsetSelected(){
  this.obj.classList.remove('selected')
  this.obj.style.zIndex = null
  this.isSelected = false
  this.isLocked && draggable(this.obj, 'disable')
}

/**
 * Ajustement de la position
 * 
 * Si la marque est d'un type ajustable (harmonie, accord, modulation,
 * etc.) et que d'autres marques sont déjà présentes, on l'ajuste à
 * la position de ces marques.
 * 
 */
ajustePosition(left = this.left, top = this.top, exclude = []){
  const initTop = 0 + this.data.top
  this.left = left
  this.top  = top
  if (pref('adjust_same_mark') && this.isTypeAjustable ) {
    /*
    |  Ajustement précis de l'objet par rapport aux autres marques
    */
    AObjet.checkPositionAndAdjust(this, exclude)
  } else if ( this.isGridAjustable && Grid.on ) {
    /*
    |  Sinon, si la grille est activée, on ajuste aussi la longueur
    |  et la hauteur des boites.
    */
    this.width  = this.width
    this.height = this.height
  }
  /*
  |  Si l'objet a été déplacé verticalement, il faut actualiser son
  |  appartenance à un système.
  */
  if ( initTop != this.top ) this.associateWithSystem()
}

/**
 * Traitement de la ligne verticale pour les styles :
 * - Partie (prt)
 * 
 */
buildVerticalLine(){
  const line  = DCreate('SPAN',{class:'vline'})
  this._vline = line
  this.obj.appendChild(line)
  // Caler sa hauteur en fonction de height ou de la hauteur du système
  this.setVerticalLineHeight(this.data.height || (this.system.top - this.data.top))
}

setVerticalLineHeight(v){
  this.verticalLine.style.height = px(v)
}

get verticalLine(){
  return this._vline
}

/**
 * Allongement de la cadence vers la gauche (poignée sur le bord
 * gauche, comme pour les lignes de prolongation à droite)
 */
buildPoigneeCadence(){
  const my = this
  if ( my.hasPoigneeCadence ) return
  my.hasPoigneeCadence = true
  resizable(my.obj, {
      handles: 'w'
    , start: function(e, ui){
        this.rightIni = my.left + my.width
        // Largeur minimale = celle du contenu, pour que la marque
        // ne se déplace jamais
        resizable(my.obj, 'option', 'minWidth', my.contentSpan.offsetWidth)
      }
    , stop: function(e, ui){
        my.left  = ui.position.left
        my.width = this.rightIni - my.left
        my.setLeft(my.left)
        my.setWidth(my.width)
      }
  })
}

/**
 * Type de la cadence (abréviation : C.P., D.C.…) écrit après son trait
 * vertical. Le type est le sous-type de la marque.
 */ 
marquerCadence(){
  const cadence = CADENCES[this.subtype || this.cadenceType]
  let divMType = DGet('.mtype', this.obj)
  if ( !cadence ) return divMType && divMType.remove()
  if ( !divMType ){
    divMType = DCreate('DIV', {class:'mtype'})
    this.obj.appendChild(divMType)
  }
  divMType.textContent = cadence.abbr
  divMType.title = cadence.name
}

/**
 * TRAITEMENT LIGNE DE PROLONGATION
 * 
 */

buildLigneProlongation(){
  const my = this
  if ( my.hasProlongLine ) return
  my.prolongLine = DCreate('SPAN', {class:'pline'})
  my.obj.insertBefore(this.prolongLine, this.contentSpan.nextSibling)
  my.data.width || my.applyWidth(200)
  // Accord, harmonie : poignée déjà en place (cf. observeStretch)
  if ( my.isStretchable ) return
  // Resizable
  resizable(my.obj, {
      alsoResize: my.prolongLine
    , handles: 'e'
    , start: function(e, ui){
      }
    , stop: function(e, ui){
        my.applyWidth(my.prolongLine.offsetWidth + my.contentSpan.offsetWidth + 20)
      }
  })
}

setProlongLineWidth(v){
  // longueur du span content + longueur de la ligne
  const lineWidth = v - (this.contentSpan.offsetWidth + 20)
  this.prolongLine.style.width = px(lineWidth)
  this.width = v
}

get hasProlongLine(){return not(undefined == this.prolongLine) }

destroyLigneProlongation(){
  if (this.hasProlongLine){
    this.prolongLine.remove()
    delete this.prolongLine
    // (accord, harmonie : toujours étirables)
    this.isStretchable || resizable(this.obj, "disable")
  }
}

/**
 * ÉTIREMENT d'un accord ou d'une harmonie par son bord droit (#268) :
 * au-delà de STRETCH_MIN pixels de plus que sa largeur naturelle, trait
 * de prolongation (comme « -- » en fin de texte) ; ramenée en deçà, la
 * marque reprend sa taille normale, sans trait.
 */
get isStretchable(){ return ['acc', 'har'].includes(this.type) }
// Largeur sans trait (cf. setProlongLineWidth)
get naturalWidth(){ return this.contentSpan.offsetWidth + 20 }

observeStretch(){
  const my = this
  resizable(this.obj, {
      handles: 'e'
    , resize: function(e, ui){ my.stretchTo(ui.size.width, false) }
    , stop:   function(e, ui){ my.stretchTo(ui.size.width, true) }
  })
}

stretchTo(w, final){
  const natural = this.naturalWidth
  if ( w - natural >= STRETCH_MIN ) {
    if ( !this.hasProlongLine ) {
      this.prolongLine = DCreate('SPAN', {class:'pline'})
      this.obj.insertBefore(this.prolongLine, this.contentSpan.nextSibling)
    }
    this.prolongLine.style.width = px(w - natural)
    this.obj.style.width = px(w)
    if ( final ) {
      this.prolong = true
      this.setProlongLineWidth(w)
    }
  } else {
    if ( this.hasProlongLine ) {
      this.prolongLine.remove()
      delete this.prolongLine
    }
    this.obj.style.width = final ? '' : px(Math.max(w, natural))
    if ( final && (this.prolong || this.data.width) ) {
      this.prolong = false
      this.data.width = null
      setModified()
    }
  }
}

get height(){
  if ( this.isPartie ) {
    if ( this.obj ) {
      return this.verticalLine.offsetHeight
    } else {
      return this.data.height
    }
  } else {
    return super.height
  }
}
set height(v){
  this.isPartie && this.setVerticalLineHeight(v)
  super.height = v
}

/**
 * Marque de type texte tout juste créée (#542) : si elle dépasse le bord
 * droit de la partie visible de la fenêtre (liste des marques ouverte
 * exclue), sa largeur est réduite pour qu'elle tienne, son texte passant
 * sur plus de lignes
 */
fitInWindowAtCreation(){
  if ( this.type != 'txt' || !this.isTextAspect || !this.obj || this.isFullWidth ) return
  const MARGIN = 10
  const list = document.querySelector('#marks_list_panel')
  const listLeft = list && list.checkVisibility() ? list.getBoundingClientRect().left : Infinity
  const limit = Math.min(document.documentElement.clientWidth, listLeft) - MARGIN
  const r = this.obj.getBoundingClientRect()
  if ( r.right <= limit ) return
  const w = Math.floor(limit - r.left)
  if ( w < 40 ) return
  this.data.width = w
  this.applyWidth(w)
}

applyWidth(v) {
  const my  = this
  this.data.width && this.obj.style.removeProperty('max-width')
  if ( my.hasProlongLine ) {
    my.setProlongLineWidth(v)
  } else {
    this.setWidth(this.width)
  }
}

/**
 * Changement du type (et du sous-type) d'une marque construite : elle
 * est reconstruite pour prendre tout ce qui dépend du type (poignées de
 * redimensionnement, ligne verticale, police…) puis replacée comme une
 * marque de ce type (marque de forme : à sa hauteur et sur sa mesure ;
 * autres : ajustée sur les marques de même type)
 */
changeType(type, subtype){
  // Extrait de partition : pas de changement de type (ses données ne
  // concernent que lui)
  if ( type != this.type && [type, this.type].includes('ext') ) return erreur(t('errors.marks.extract_type'))
  const typeIni = this.type
  this.type    = type
  this.subtype = subtype
  // Réglette des accords et des harmonies (#312)
  typeIni != type && emit('mark:typeChanged', {mark: this, from: typeIni, to: type})
  if ( !this.obj ) return
  this.rebuild()
  // Motif à variable devenu autre chose (ou l'inverse) : textes actualisés
  this.data.variable && Variables.refresh()
  if ( this.isBorne ) {
    this.placeAtHeight()
    this.placeOnMeasure()
  } else {
    this.ajustePosition(this.left, this.top)
  }
}

rebuild(){
  const selected = this.isSelected
  ;['_ishresize', '_isvresize', '_is2dimresize', '_isajust', '_hasformtxt', '_isgridadjust'].forEach(k => delete this[k])
  delete this.prolongLine
  this._vline = null
  this.hasPoigneeCadence = false
  this.obj.remove()
  this.build()
  this.observe()
  this.isLocked && this.lock()
  selected && this.setSelected()
}

get type(){return this._type}
set type(t){
  const type_ini = `${this.data.type}`
  this.obj && this._type && this.obj.classList.remove(this._type)
  this._type = t
  this.data.type = t
  this.obj && this.obj.classList.add(this._type)
  this.obj && this.obj.classList.toggle('philnote', TYPES_PHILHARMONIEFONT.includes(t))
  this.obj && t != 'cad' && this.obj.querySelectorAll('div.mtype').forEach(e => e.remove())
  t != type_ini && setModified()
}
get subtype(){return this._subtype || (this._subtype = this.data.subtype)}
set subtype(v){
  // On retire le sous-type éventuellement appliqué
  const subtype_ini = `${this.data.subtype}`
  this.obj && this._subtype && this.obj.classList.remove(this._subtype)
  this._subtype = v
  this.data.subtype = v
  this.obj && this.obj.classList.add(this._subtype)
  this.obj && this.isCadence && this.marquerCadence()
  this.applyOpenSides && this.applyOpenSides()
  v != subtype_ini && setModified()
}

// Le contenu complet, avec préfixe (aka type). Pour l'édition, par
// exemple, il faut tout remettre
get content(){ return this._content || (this._content = this.data.content)}
set content(v){
  // Certaines marques (cercle) n'ont pas de contenu
  v = (v || '').replace(/\r?\n/g,'__RET__')
  this._content = v
  this.data.content = v
  this.contentSpan && (this.contentSpan.innerHTML = this.formated_content )
  this.obj && this.isBorne && (this.obj.title = v)
  this.centerInk()
}

/**
 * Abscisse (px, police +font+ à 100 px) du centre de masse de l'encre du
 * texte +text+, depuis son point de départ (#461)
 */
static inkCentroidX(text, font, mt){
  const pad = 20
  const w = Math.ceil(mt.actualBoundingBoxLeft + mt.actualBoundingBoxRight) + 2 * pad
  const h = Math.ceil(mt.actualBoundingBoxAscent + mt.actualBoundingBoxDescent) + 2 * pad
  if ( !(w > 0 && h > 0) ) return (mt.actualBoundingBoxRight - mt.actualBoundingBoxLeft) / 2
  const c = document.createElement('canvas') ; c.width = w ; c.height = h
  const g = c.getContext('2d', {willReadFrequently: true})
  g.font = font
  const x0 = pad + mt.actualBoundingBoxLeft
  g.fillText(text, x0, pad + mt.actualBoundingBoxAscent)
  const data = g.getImageData(0, 0, w, h).data
  let sum = 0, sx = 0
  for ( let y = 0 ; y < h ; y++ ) for ( let x = 0 ; x < w ; x++ ) {
    const a = data[(y * w + x) * 4 + 3]
    if ( a ) { sum += a ; sx += a * x }
  }
  return sum ? sx / sum - x0 : (mt.actualBoundingBoxRight - mt.actualBoundingBoxLeft) / 2
}

/**
 * Texte d'un cercle au centre exact du cercle : centre de l'encre des
 * lettres (« a » et « m », « a » et « d » ne sont ni de même largeur ni
 * de même hauteur), et non de leur boite (#456). Décalage en em (cf.
 * AMark.css --ink-dx, --ink-dy), quelle que soit la taille.
 */
centerInk(){
  if ( this.type == 'ntx' && this.subtype == 'n' ) return this.centerNumberInBrackets()
  if ( !(this.type == 'cir' || (this.type == 'ntx' && this.subtype == 'l')) || !this.contentSpan ) return
  const text = this.contentSpan.textContent
  if ( !text.trim() ) return this.contentSpan.style.removeProperty('--ink-dx'), this.contentSpan.style.removeProperty('--ink-dy')
  const cs = getComputedStyle(this.contentSpan)
  const ctx = (AMark._inkCtx || (AMark._inkCtx = document.createElement('canvas').getContext('2d')))
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} 100px ${cs.fontFamily}`
  const mt = ctx.measureText(text)
  // Horizontalement : centre de masse de l'encre (centrage optique : la
  // panse d'un « b » pèse plus que sa haste), depuis le début du texte
  const inkX = AMark.inkCentroidX(text, ctx.font, mt)
  const ddx = mt.width / 2 - inkX
  const ddy = ((mt.actualBoundingBoxAscent - mt.actualBoundingBoxDescent) - (mt.fontBoundingBoxAscent - mt.fontBoundingBoxDescent)) / 2
  this.contentSpan.style.setProperty('--ink-dx', `${(ddx / 100).toFixed(4)}em`)
  this.contentSpan.style.setProperty('--ink-dy', `${(ddy / 100).toFixed(4)}em`)
}

/**
 * Numéro d'une note de texte centré verticalement entre ses crochets :
 * centre de l'encre des chiffres sur celui de l'encre des crochets
 * (#466). Décalage en em (cf. AMark.css --num-dy).
 */
centerNumberInBrackets(){
  if ( !this.contentSpan ) return
  const text = this.contentSpan.textContent
  if ( !text.trim() ) return this.contentSpan.style.removeProperty('--num-dy')
  const cs = getComputedStyle(this.contentSpan)
  const ctx = (AMark._inkCtx || (AMark._inkCtx = document.createElement('canvas').getContext('2d')))
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} 100px ${cs.fontFamily}`
  const center = s => { const mt = ctx.measureText(s) ; return (mt.actualBoundingBoxAscent - mt.actualBoundingBoxDescent) / 2 }
  const dy = center(text) - center('[]')
  this.contentSpan.style.setProperty('--num-dy', `${(dy / 100).toFixed(4)}em`)
}

  get domId(){return this._domid || (this._domid = `amark-${this.id}`)}
}


/**
 * Marque de type image
 * (dans le même module qu'AMark, dont elle hérite)
 */
export class AMImage extends AMark {

constructor(analyse, data){
  super(analyse,data)
}

buildSpanContent(){
  this.img = DCreate('IMG', {class:'content', src:this.srcPath})
  return this.img
}

set content(v){
  this._content = v
  this.data.content = v
  this.img && (this.img.src = this.srcPath)
}
// Pourquoi est-on contraint de faire ça ?
get content(){
  return super.content
}

get srcPath(){
  return analyseUrl(`images/${this.content}`)
}

/**
 * Copie (Alt + glisser) d'une image de partition rapide (#509) : son
 * propre fichier, pour que la modifier ne modifie pas l'original
 */
async ownMusImage(){
  if ( !this.data.mus ) return
  const name = await invoke('images:duplicate', {name: this.content})
  if ( !name ) return
  this.content = name
  setModified()
}

}// class AMIage



/**
 * Marque « Extrait partition » : image composée de morceaux d'images de
 * systèmes (sans les marques), assemblés dans le compositeur (cf.
 * ExtraitComposer.js) : mesures demandées, précédées de la clé et de
 * l'armure.
 * Données propres : pieces, liste de {image, x1, x2, y1, y2, dx, dy}
 * (bornes du morceau dans l'image du système et position dans
 * l'extrait, en px des images) ; scale (px de la table par px des
 * images) ; numbers, numéros des mesures {show, items, y, size} (cf.
 * numberPlaces). Le contenu est le numéro des mesures (« 12 »,
 * « 12-15 », « 1,3,5 »).
 */
// Largeur de l'en-tête (clé, armure) d'un système, en hauteurs de
// portée après sa barre de début (réglée ensuite dans le compositeur) ;
// pour le premier système, métrique comprise
const HEADER_STAVES = 2
const HEADER_STAVES_FIRST = 3
// Marge (px des images) laissée autour de ce qui est imprimé
const INK_MARGIN = 6
// Police des numéros de mesure de l'extrait (cf. ExtraitComposer)
export const NUMBER_FONT = 'Arial, Helvetica, sans-serif'

export class AMExtrait extends AMark {

/**
 * Morceaux de l'extrait des mesures +spec+ (« 12 », « 12-15 », mesures
 * discontinues : « 1,3,5 », « 1-3, 7 ») : pour chaque groupe de
 * mesures, un par système traversé (cf. bodyOf) ; en tête, en morceau
 * séparé, l'en-tête (clé, armure ; métrique pour le premier système) du
 * système de la première mesure. Morceaux bout à bout, portées alignées
 * (cf. aligned).
 * @return {pieces, scale, numbers} ou null (message affiché) ;
 * numbers : {items}, numéros des mesures (cf. numberPlaces)
 */
static extractOf(spec){
  const groups = this.measureGroups(spec)
  if ( !groups ) return erreur(t('errors.marks.extract_bad_measures', {spec: escapeLt(String(spec || ''))})), null
  if ( Forme.measureMarks.length == 0 ) return message(t('messages.no_measure_number')), null
  const pieces = [], items = []
  let sys0
  for ( const [from, to] of groups ) {
    const body = this.bodyOf(from, to)
    if ( !body ) return null
    sys0 || (sys0 = body.sys)
    pieces.push(...body.pieces)
    items.push(...body.numbers)
  }
  // En-tête (clé, armure ; métrique pour le premier système) du système
  // de la première mesure, toujours en morceau séparé
  pieces.unshift(Object.assign({image: sys0.image_name, y1: 0, y2: sys0.obj.naturalHeight}, this.headerOf(sys0)))
  // Hauteur limitée à ce qui est imprimé (pas les marges des systèmes)
  pieces.forEach(p => {
    const sys  = Systeme.all.find(s => s.image_name == p.image)
    const prof = this.rowProfile(sys.obj, p.x1, p.x2)
    const first = prof.findIndex(n => n > 0), last = prof.findLastIndex(n => n > 0)
    if ( first < 0 ) return
    p.y1 = Math.max(0, first - INK_MARGIN)
    p.y2 = Math.min(prof.length, last + 1 + INK_MARGIN)
  })
  return {pieces: this.aligned(pieces), scale: sys0.obj.offsetWidth / sys0.obj.naturalWidth, numbers: {items}}
}

// Groupes [de, à] des mesures +spec+ (cf. extractOf), ou null
static measureGroups(spec){
  const parts = String(spec || '').split(',').map(s => s.trim())
  const groups = parts.map(part => {
    const m = part.match(/^(\d+)\s*(?:[-–à]\s*(\d+))?$/)
    if ( !m ) return null
    const [a, b] = [Number(m[1]), Number(m[2] || m[1])]
    return a <= b ? [a, b] : [b, a]
  })
  return groups.some(g => !g) ? null : groups
}

/**
 * Morceaux des mesures +from+ à +to+ : un par système traversé, de la
 * barre de début de la première mesure (après l'en-tête du système
 * pour sa première mesure) à celle de fin de la dernière.
 * @return {sys, pieces, numbers} ou null (message affiché) ; sys,
 * système de la première mesure ; numbers, {n, image, x} : numéro et
 * début de chaque mesure (px de l'image de son système)
 */
static bodyOf(from, to){
  // Mesure 0 sans numéro : anacrouse de la mesure 1, du début du
  // système de la mesure 1 (après son en-tête) à cette mesure (#283)
  const upbeat = from == 0 && !Forme.measureMarks.some(x => x.number == 0)
  upbeat && (from = 1)
  if ( from > to ) return message(t('messages.measure_not_found', {num: 0})), null
  const found = Forme.measureMarks.find(x => x.number == from)
  if ( !found ) return message(t('messages.measure_not_found', {num: from})), null
  const sys0 = Systeme.getSystemeAssociated(found.mark)
  if ( !sys0 || !sys0.obj.naturalWidth ) return message(t('messages.measure_not_found', {num: from})), null
  const pieces = [], numbers = []
  const systems = Systeme.all
  for ( let i = systems.indexOf(sys0) ; i < systems.length ; ++i ) {
    const sys = systems[i], img = sys.obj
    if ( !img.naturalWidth ) break
    const r = img.getBoundingClientRect(), k = img.naturalWidth / r.width
    const marks = Forme.measureMarksOf(sys)
    if ( !marks.length ) break
    const nums   = marks.map(mk => Number(String(mk.content).trim()))
    const headX2 = this.headerOf(sys).x2
    const starts = marks.map((mk, j) => {
      const x = Forme.measureRect(mk).left
      if ( j > 0 ) return Forme.barlineNear(sys, x, 25) ?? x
      // Premier système : première mesure après une anacrouse (sa barre,
      // au-delà de l'en-tête), #283
      const bar = i == 0 && Forme.barlineNear(sys, x, 25)
      return bar && (bar - r.left) * k > headX2 + 4 ? bar : r.left
    })
    const iFrom = sys === sys0 ? nums.indexOf(from) : 0
    if ( nums[iFrom] > to ) break
    let iTo = nums.findLastIndex(n => n <= to)
    // Barre de fin comprise
    const end = iTo + 1 < starts.length ? starts[iTo + 1] + 3 : Forme.systemEndX(sys)
    // Suite dans un autre système : sans son en-tête (clé, armure)
    // Mesure qui commence son système : sans l'en-tête de celui-ci
    const startPx = j => Math.max(0, Math.round((starts[j] - r.left) * k))
    const x1 = upbeat && sys === sys0 ? headX2
      : (iFrom > 0 || startPx(iFrom) > headX2) ? startPx(iFrom) : headX2
    pieces.push({
        image: sys.image_name
      , x1
      , x2: Math.min(img.naturalWidth, Math.round((end - r.left) * k))
      , y1: 0, y2: img.naturalHeight
    })
    for ( let j = iFrom ; j <= iTo ; ++j ) {
      numbers.push({n: nums[j], image: sys.image_name, x: Math.max(x1, startPx(j))})
    }
    if ( iTo + 1 < nums.length || nums[iTo] >= to ) break
  }
  return {sys: sys0, pieces, numbers}
}

/**
 * Place (px de l'extrait) des numéros de mesure +numbers+ ({items, y,
 * size}) parmi les morceaux +pieces+ : chaque numéro suit le morceau
 * qui contient le début de sa mesure (absent si ce morceau a été
 * supprimé) ; tous à la même hauteur (y, au-dessus des morceaux par
 * défaut).
 * @return liste de {item, piece, x, y}
 */
static numberPlaces(pieces, numbers){
  const y = null == numbers.y ? Math.min(...pieces.map(p => p.dy)) - numbers.size * 1.4 : numbers.y
  return (numbers.items || []).map(item => {
    const piece = pieces
      .filter(p => p.image == item.image && item.x >= p.x1 && item.x < p.x2)
      .sort((a, b) => a.dy - b.dy)[0]
    return piece && {item, piece, x: piece.dx + item.x - piece.x1, y}
  }).filter(Boolean)
}

/**
 * Bornes {x1, x2} (px de l'image) de l'en-tête du système +sys+ : de
 * l'accolade (une demi-hauteur de portée avant la barre de début du
 * système) à l'armure (HEADER_STAVES hauteurs de portée après cette
 * barre ; HEADER_STAVES_FIRST, métrique comprise, pour le premier
 * système). À régler dans le compositeur.
 */
static headerOf(sys){
  const staves = sys === Systeme.first ? HEADER_STAVES_FIRST : HEADER_STAVES
  const img = sys.obj, w = img.naturalWidth, h = img.naturalHeight
  const prof = Forme.darkProfile(sys)
  let start = prof ? prof.findIndex(n => n > h / 2) : -1
  if ( start < 0 ) start = 0
  const lines = this.staffLines(img, 0, w)
  const span = lines.length >= 5 ? lines[4] - lines[0] : h / 6
  return {x1: Math.max(0, Math.round(start - span / 2)), x2: Math.min(w, Math.round(start + staves * span))}
}

/**
 * Morceaux +pieces+ mis bout à bout, portées alignées sur celles du
 * premier. L'écart entre les portées pouvant changer d'un système à
 * l'autre, un morceau dont les portées ne sont pas espacées comme
 * celles du premier est coupé entre ses portées (un morceau par
 * portée, chacun aligné).
 */
static aligned(pieces){
  const staves = pieces.map(p => this.stavesOf(p))
  const ref = staves[0]
  const res = []
  let x = 0
  pieces.forEach((p, i) => {
    const st = staves[i]
    const same = st.tops.length == ref.tops.length
    const split = same && st.tops.length > 1 && st.tops.some((y, k) => Math.abs((y - st.tops[0]) - (ref.tops[k] - ref.tops[0])) > 2)
    if ( split ) {
      st.tops.forEach((top, k) => {
        const y1 = k == 0 ? p.y1 : st.cuts[k - 1]
        const y2 = k == st.tops.length - 1 ? p.y2 : st.cuts[k]
        res.push(Object.assign({}, p, {y1, y2, dx: x, dy: ref.tops[k] - top + y1}))
      })
    } else {
      res.push(Object.assign({}, p, {dx: x, dy: (ref.tops[0] || 0) - (st.tops[0] || 0) + p.y1}))
    }
    x += p.x2 - p.x1
  })
  const minY = Math.min(...res.map(p => p.dy))
  res.forEach(p => p.dy -= minY)
  return res
}

/**
 * Portées du morceau +p+ (px de l'image) : {tops, bottoms, cuts},
 * premières et dernières lignes de chaque portée, et rangées où couper
 * entre deux portées (la moins encrée, p.e. pour ne pas couper une
 * nuance)
 */
static stavesOf(p){
  const sys = Systeme.all.find(s => s.image_name == p.image)
  const prof = sys && sys.obj.naturalWidth ? this.rowProfile(sys.obj, p.x1, p.x2) : []
  const w = p.x2 - p.x1
  const lines = []
  prof.forEach((n, y) => n > w / 2 && !(prof[y - 1] > w / 2) && lines.push(y))
  if ( lines.length < 5 || lines.length % 5 ) return {tops: lines.length ? [lines[0]] : [], bottoms: [], cuts: []}
  const tops = [], bottoms = [], cuts = []
  for ( let i = 0 ; i < lines.length ; i += 5 ) { tops.push(lines[i]) ; bottoms.push(lines[i + 4]) }
  for ( let k = 0 ; k < tops.length - 1 ; ++k ) {
    const from = bottoms[k] + 4, to = tops[k + 1] - 4, mid = (from + to) / 2
    let best = Math.round(mid)
    for ( let y = from ; y <= to ; ++y ) {
      if ( prof[y] < prof[best] || (prof[y] == prof[best] && Math.abs(y - mid) < Math.abs(best - mid)) ) best = y
    }
    cuts.push(best)
  }
  return {tops, bottoms, cuts}
}

/**
 * Nombre de pixels sombres de chaque rangée de l'image +img+ entre les
 * abscisses +x1+ et +x2+ (px de l'image). Les lignes de portée sont les
 * rangées sombres sur plus de la moitié de la largeur.
 */
static rowProfile(img, x1, x2){
  const w = x2 - x1, h = img.naturalHeight
  if ( w <= 0 ) return []
  const canvas = new OffscreenCanvas(w, h)
  const ctx = canvas.getContext('2d', {willReadFrequently: true})
  ctx.drawImage(img, x1, 0, w, h, 0, 0, w, h)
  let data
  try { data = ctx.getImageData(0, 0, w, h).data } catch(err) { return [] }
  const prof = new Array(h).fill(0)
  for ( let y = 0 ; y < h ; ++y ) {
    for ( let x = 0, q = y * w * 4 ; x < w ; ++x, q += 4 ) {
      if ( data[q] + data[q + 1] + data[q + 2] < 300 ) ++prof[y]
    }
  }
  return prof
}

// Lignes de portée de l'image +img+ entre +x1+ et +x2+ (cf. rowProfile)
static staffLines(img, x1, x2){
  const prof = this.rowProfile(img, x1, x2), w = x2 - x1
  const lines = []
  prof.forEach((n, y) => n > w / 2 && !(prof[y - 1] > w / 2) && lines.push(y))
  return lines
}

// Images des systèmes (sources des extraits), chargées une fois
static sourceOf(name){
  this.sources || (this.sources = new Map())
  if ( !this.sources.has(name) ) {
    const img = new Image()
    const loaded = new Promise(ok => { img.onload = () => ok(img) ; img.onerror = () => ok(null) })
    img.src = analyseUrl(`systems/${name}`)
    this.sources.set(name, loaded)
  }
  return this.sources.get(name)
}

// Morceaux (données d'un seul morceau : image, x1, x2 des premières
// versions)
get pieces(){
  const d = this.data
  if ( !d.pieces && d.image ) {
    d.pieces = [{image: d.image, x1: d.x1, x2: d.x2, y1: 0, y2: null, dx: 0, dy: 0}]
    delete d.image ; delete d.x1 ; delete d.x2
  }
  return d.pieces || []
}

buildSpanContent(){
  this.img = DCreate('IMG', {class:'content'})
  this.img.draggable = false
  this.showImage()
  return this.img
}

/**
 * Légende de l'extrait (#469, data.legend, réglée dans l'assembleur) :
 * texte de la marque pour « Aspect… » (taille, style, couleur,
 * intensité, alignement, au-dessus ou au-dessous)
 */
build(){
  super.build()
  this.legendSpan = DCreate('SPAN', {class: 'content ext-legend'})
  this.obj.appendChild(this.legendSpan)
  // (réglages du texte appliqués à la légende, pas à l'image)
  ;['font-size', 'font-style', 'font-weight', 'text-decoration', 'color'].forEach(k => this.img.style.removeProperty(k))
  this.contentSpan = this.spanContent = this.legendSpan
  this.renderLegend()
  this.data.align && this.legendSpan.classList.add(this.data.align)
  this.applyNamePos()
  this.applyTextSize() ; this.applyTextIntensity() ; this.applyTextStyle()
}
get legend(){ return String(this.data.legend || '') }
setLegend(v){
  v = String(v || '').trim()
  v ? (this.data.legend = v) : delete this.data.legend
  this.renderLegend()
  setModified()
}
renderLegend(){
  if ( !this.legendSpan ) return
  this.legendSpan.innerHTML = Variables.linkify(Variables.replaceIn(escapeLt(this.legend)))
  this.legendSpan.classList.toggle('hidden', !this.hasText)
}
get hasText(){ return '' !== this.legend.trim() }
get hasAspectText(){ return this.hasText }

/**
 * Affichage de l'image de l'extrait : son fichier (images/, modifiable
 * hors de l'application, cf. « Ouvrir l'image »), sinon les morceaux
 * assemblés. Taille de la marque : celle de l'image à l'échelle.
 * Aussi « Recharger l'image » (menu contextuel).
 */
showImage(){
  if ( !this.data.file ) return this.drawExtract()
  this.img.onload = () => {
    this.obj.style.width  = px(this.img.naturalWidth  * this.data.scale)
    this.obj.style.height = px(this.img.naturalHeight * this.data.scale)
  }
  this.img.src = `${analyseUrl(`images/${this.data.file}`)}?v=${Date.now()}`
}

/**
 * Assemblage : image des morceaux enregistrée dans le dossier images de
 * l'analyse (images/extrait-<id>.png), puis affichée
 */
async assemble(){
  const data = await this.composeImage()
  if ( !data ) return
  this.data.file = await invoke('extract:save', {id: this.id, data})
  this.showImage()
  setModified()
}

/**
 * Dessin de l'extrait (morceaux assemblés) et taille de la marque
 */
async drawExtract(){
  const data = await this.composeImage()
  if ( !data || !this.img ) return
  this.img.onload = () => {
    this.obj.style.width  = px(this.img.naturalWidth  * this.data.scale)
    this.obj.style.height = px(this.img.naturalHeight * this.data.scale)
  }
  this.img.src = data
}

// Image (data URL PNG) des morceaux assemblés, ou null
async composeImage(){
  const pieces = this.pieces
  const sources = await Promise.all(pieces.map(p => AMExtrait.sourceOf(p.image)))
  if ( sources.some(s => !s) ) return null
  pieces.forEach((p, i) => null == p.y2 && (p.y2 = sources[i].naturalHeight))
  // Numéros de mesure (cf. ExtraitComposer) : l'extrait est agrandi
  // pour les contenir
  const nb = this.data.numbers
  const places = nb && nb.show ? AMExtrait.numberPlaces(pieces, nb) : []
  const font = nb && `${nb.size}px ${NUMBER_FONT}`
  const measure = DCreate('CANVAS').getContext('2d')
  font && (measure.font = font)
  const boxes = places.map(pl => ({text: String(pl.item.n), x: pl.x, y: pl.y, w: measure.measureText(String(pl.item.n)).width, h: nb.size}))
  const X0 = Math.min(0, ...boxes.map(b => b.x)), Y0 = Math.min(0, ...boxes.map(b => b.y))
  const W = Math.max(1, ...pieces.map(p => Math.round(p.dx + p.x2 - p.x1)), ...boxes.map(b => Math.ceil(b.x + b.w))) - Math.floor(X0)
  const H = Math.max(1, ...pieces.map(p => Math.round(p.dy + p.y2 - p.y1)), ...boxes.map(b => Math.ceil(b.y + b.h))) - Math.floor(Y0)
  const canvas = DCreate('CANVAS', {width: W, height: H})
  const ctx = canvas.getContext('2d')
  // Fond blanc, morceaux superposés sans que l'un efface l'encre de
  // l'autre
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, W, H)
  ctx.translate(-Math.floor(X0), -Math.floor(Y0))
  ctx.globalCompositeOperation = 'multiply'
  pieces.forEach((p, i) => {
    const w = p.x2 - p.x1, h = p.y2 - p.y1
    ctx.drawImage(sources[i], p.x1, p.y1, w, h, Math.round(p.dx), Math.round(p.dy), w, h)
  })
  // Masques blancs (cf. ExtraitComposer) : scories couvertes
  ctx.globalCompositeOperation = 'source-over'
  ;(this.data.masks || []).forEach(m => ctx.fillRect(Math.round(m.x), Math.round(m.y), Math.round(m.w), Math.round(m.h)))
  if ( boxes.length ) {
    ctx.fillStyle = 'black'
    ctx.font = font
    ctx.textBaseline = 'top'
    boxes.forEach(b => ctx.fillText(b.text, Math.round(b.x), Math.round(b.y)))
  }
  return AMExtrait.trimmed(canvas).toDataURL('image/png')
}

// Canevas +canvas+ réduit à ce qui est imprimé (marge INK_MARGIN)
static trimmed(canvas){
  const W = canvas.width, H = canvas.height
  const data = canvas.getContext('2d').getImageData(0, 0, W, H).data
  let x1 = W, y1 = H, x2 = -1, y2 = -1
  for ( let y = 0 ; y < H ; ++y ) {
    for ( let x = 0, q = y * W * 4 ; x < W ; ++x, q += 4 ) {
      if ( data[q] + data[q + 1] + data[q + 2] >= 300 ) continue
      x < x1 && (x1 = x) ; x > x2 && (x2 = x)
      y < y1 && (y1 = y) ; y > y2 && (y2 = y)
    }
  }
  if ( x2 < 0 ) return canvas
  x1 = Math.max(0, x1 - INK_MARGIN) ; y1 = Math.max(0, y1 - INK_MARGIN)
  x2 = Math.min(W, x2 + 1 + INK_MARGIN) ; y2 = Math.min(H, y2 + 1 + INK_MARGIN)
  const out = DCreate('CANVAS', {width: x2 - x1, height: y2 - y1})
  out.getContext('2d').drawImage(canvas, x1, y1, x2 - x1, y2 - y1, 0, 0, x2 - x1, y2 - y1)
  return out
}

// Redimensionnement sur la table (cf. observe) : nouvelle échelle
onResized(){
  if ( !this.img.naturalWidth ) return
  this.data.scale = this.getWidth() / this.img.naturalWidth
  this.obj.style.height = px(this.img.naturalHeight * this.data.scale)
  setModified()
}

// Le contenu (numéros des mesures) n'est pas affiché
set content(v){
  this._content = v
  this.data.content = v
}
get content(){
  return super.content
}

// « Ouvrir l'image » (menu contextuel) : son fichier (assemblé d'abord
// s'il n'existe pas), ouvert par l'application du système
async openImage(){
  try {
    this.data.file || await this.assemble()
    this.data.file && await invoke('extract:open', {file: this.data.file})
  } catch(err) { erreur(err.message) }
}

// Édition (double-clic) : le compositeur
edit(){
  new ExtraitComposer(this).open()
}

}// class AMExtrait


/**
 * Texte long mis en forme (#396, #397) : +str+ déjà échappé.
 *
 * - Paragraphes : séparés par une ligne vide (div.para) ; retour simple :
 *   à la ligne. Espace entre paragraphes en marge (jamais de ligne vide
 *   en haut d'une colonne).
 * - « {.style}Le paragraphe. » : style « .style » (feuille de styles de
 *   l'analyse) appliqué au paragraphe.
 * - Dans la ligne (asciidoc) : *gras*, **gras**, _italique_, __italique__,
 *   `code`, ^exposant^, ~indice~, #surligné#, {.style}#texte stylé#
 *   (ou [.style]#…#).
 * - Titres « = Titre = » (niveaux 1 à 3).
 */
const STYLE_NAME = '[A-Za-z][\\w-]*'
/**
 * Lettres encerclées (#444) : « (a) » → ⓐ, « (A) » → Ⓐ (caractère
 * encerclé de la police, ramené sur la ligne de base du texte, cf.
 * AMark.css span.circled)
 */
export function circled(str){
  return String(str).replace(/\(([a-zA-Z])\)/g, (all, l) => {
    const code = l >= 'a' ? 0x24D0 + l.charCodeAt(0) - 97 : 0x24B6 + l.charCodeAt(0) - 65
    return `<span class="circled">${String.fromCodePoint(code)}</span>`
  })
}

/**
 * Marques de style communes à tous les textes (#519) : style nommé
 * (« {.char}#texte# »), code (« `code` »), indice (« ~2~ »), surligné
 * (« ##texte## », « #texte# »)
 */
export function styleMarks(line){
  return line
    .replace(/`(.+?)`/g, '<code>$1</code>')
    .replace(/~(\S+?)~/g, '<sub>$1</sub>')
    .replace(/##(?!\s)([^#<>]+?)(?<!\s)##/g, '<mark>$1</mark>')
    .replace(/(^|[^\w#&])#(?!\s)([^#<>]+?)(?<!\s)#(?![\w#])/g, '$1<mark>$2</mark>')
}
const namedStyle = line => line.replace(new RegExp(`(?:\\{|\\[)\\.(${STYLE_NAME})(?:\\}|\\])#(.+?)#`, 'g'), '<span class="$1">$2</span>')

export function longMarkup(str){
  const inline = (line) => styleMarks(namedStyle(line)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/__(.+?)__/g, '<i>$1</i>')
    .replace(/(^|[^\p{L}\p{N}*])\*(?!\s)(.+?)(?<!\s)\*(?![\p{L}\p{N}*])/gu, '$1<b>$2</b>')
    .replace(/(^|[^\p{L}\p{N}_])_(?!\s)(.+?)(?<!\s)_(?![\p{L}\p{N}_])/gu, '$1<i>$2</i>'))
  const title = (line) => {
    const m = line.match(/^\s*(={1,3})\s+(.+?)\s+\1\s*$/)
    return m && `<span class="txt-title t${m[1].length}">${inline(m[2])}</span>`
  }
  const paras = []
  let cur = []
  String(str).split('__RET__').forEach(line => {
    if ( '' === line.trim() ) { cur.length && paras.push(cur) ; cur = [] }
    else cur.push(line)
  })
  cur.length && paras.push(cur)
  return paras.map(lines => {
    let cls = ''
    const m = lines[0].match(new RegExp(`^\\{\\.(${STYLE_NAME})\\}(?!#)`))
    if ( m ) { cls = ' ' + m[1] ; lines[0] = lines[0].slice(m[0].length) }
    const html = lines.map(l => title(l) || circled(supize(inline(l)))).join('<br>')
    return `<div class="para${cls}">${html}</div>`
  }).join('')
}


// Suppression des marques par l’utilisateur : annulable (#513, cf.
// AMark.removeMarks)
AObjet.removeMarks = aos => AMark.removeMarks(aos)
