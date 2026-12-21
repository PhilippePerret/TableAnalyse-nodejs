/**
 * Pour gérer l'analyse en tant que telle
 *
 * NOTE : les méthodes de classe sont placées après les méthodes
 *        d'instance.
 *
 */
import { DCreate, DGet, listen } from './dom.js'
import { ColumnsMenu } from './ColumnsMenu.js'
import { TextStyles } from './TextStyles.js'
import { Fonts } from './Fonts.js'
import { not, isNil } from './lib/common.js'
import { message, erreur, Message } from './lib/Message.js'
import { raise, escapeLt } from './handies.js'
import { invoke } from './api.js'
import { Sablier } from './Sablier.js'
import { Current } from './Current.js'
import { Preferences, pref } from './Preferences.js'
import { PreferencesAppData } from './Preferences_AppData.js'
import { PreferencesPanel } from './PreferencesPanel.js'
import { AObjet } from './AObjet.js'
import { AMark } from './AMark.js'
import { Systeme } from './Systeme.js'
import { AnalyseDisplayer } from './AnalyseDisplayer.js'
import { AnalyseSaver } from './AnalyseSaver.js'
import { PanneauInfos } from './PanneauInfos.js'
import { TableAnalyse } from './TableAnalyse.js'
import { t } from './i18n.js'
import { addPanelHead } from './Panneau.js'
import { Variables } from './Variables.js'
import { History } from './History.js'
import { supize, plainSup } from './lib/exposants.js'
import { Verifications } from './Verifications.js'
import { Aspect } from './Aspect.js'
import { emit } from './events.js'

// Marge (px) à droite des systèmes dans la fenêtre (barre de défilement)
const SYSTEMS_MARGIN = 40

// Préférence d'intensité des traits (section « Traits ») des marques du
// sélecteur +sel+ (cf. BORDER_KINDS), ou null
const INTENSITY_OF_CLASS = [
    [/\.cel\b/, 'intensity_cellule'], [/\.mot\b/, 'intensity_motif'], [/\.seg\b/, 'intensity_segment']
  , [/\.emp\b/, 'intensity_emprunt'], [/\.(prtz?|secz?)\b/, 'intensity_form'], [/\.cad\b/, 'intensity_cadence']
  , [/\.cir\b/, 'intensity_circle']
]
function intensityKeyOf(sel){
  const hit = INTENSITY_OF_CLASS.find(([re]) => re.test(sel))
  return hit ? hit[1] : null
}

// Nuance de gris (hexadécimal sans « # ») de la couleur +hex+ (luminance,
// #321)
export function grayHex(hex){
  const m = String(hex || '').replace(/^#/, '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
  if ( !m ) return hex
  const [r, g, b] = m.slice(1).map(h => parseInt(h, 16))
  const y = Math.round(0.299 * r + 0.587 * g + 0.114 * b).toString(16).padStart(2, '0').toUpperCase()
  return y + y + y
}

export class Analyse {

  static get current(){ return Current.analyse }
  static set current(v){ Current.analyse = v }

  static setModified(){
    /** Pour avoir à seulement utiliser Analyse.setModified() **/
    this.current && this.current.setModified()
  }

  constructor(data){
    this.data = data;
    // Mode couleur (menu Options) ; sinon noir et blanc (#321)
    this.colorMode = false
  }

  get modified(){ return this._modified }
  set modified(v){
    if ( this.loading ) return ;
    this._modified = v
    setRedLight(v)
    v && this.programAutosave()
  }
  setModified(){
    this.modified = true
    // Étape de la construction de l'analyse (cf. History.js)
    this.loading || History.schedule()
    // Accords qui se chevauchent (cf. Verifications.js)
    this.loading || Verifications.schedule()
    // Réglette des accords et des harmonies (cf. Reglette.js)
    this.loading || emit('analyse:modified')
  }

  // Sauvegarde automatique, quelques secondes après la dernière
  // modification, si la préférence est activée (ou le temps d'un
  // partage, cf. Partage.js).
  programAutosave(){
    clearTimeout(this.autosaveTimer)
    if ( !pref('autosave') && !Current.forceAutosave ) return
    this.autosaveTimer = setTimeout(() => {
      this.modified && Analyse.current === this && AnalyseSaver.save()
    }, 3000)
  }
  unsetModified(){this.modified = false}


  defineWindowSize(largeur, hauteur){
    /**
     ** Méthode appelée quand on change la taille de la fenêtre, pour
     ** pouvoir l'enregistrer.
     **/
    // Redimensionnements du chargement ignorés (taille initiale de la
    // fenêtre) tant que la taille enregistrée n'est pas appliquée
    if ( !this.windowSizeApplied ) return
    if ( largeur == pref('window_width') && hauteur == pref('window_height') ) return
    Preferences.set('window_width'  , largeur)
    Preferences.set('window_height' , hauteur)
    // Enregistrement immédiat dans le fichier (une copie du dossier de
    // l'analyse garde la taille, même sans enregistrement)
    clearTimeout(this.timerWindowSize)
    this.timerWindowSize = setTimeout(() => {
      invoke('analyse:saveWindowSize', {width: largeur, height: hauteur}).catch(err => console.error(err))
    }, 500)
  }

  /**
   * Redonne à la fenêtre la taille enregistrée dans les préférences
   */
  applyWindowSize(){
    const w = pref('window_width'), h = pref('window_height')
    const done = () => this.fitWindowToSystems().finally(() => setTimeout(() => { this.windowSizeApplied = true }, 300))
    if ( w && h ) {
      invoke('window:setSize', {width: w, height: h}).catch(err => console.error(err)).finally(done)
    } else done()
  }

  /**
   * Fenêtre à la largeur des systèmes (cf. main.js, window:fitWidth) ;
   * les éléments d'interface gardent leur taille si l'affichage est
   * réduit (--ui-zoom, cf. main.css)
   */
  async fitWindowToSystems(){
    const width = Number(pref('systeme_width')) + SYSTEMS_MARGIN
    try {
      const zoom = await invoke('window:fitWidth', {width, zoom: pref('zoom'), sidebar: Current.sidebar})
      document.documentElement.style.setProperty('--ui-zoom', String(1 / zoom))
    } catch(err) { console.error(err) }
  }

  scrollToLastPosition(){
    window.scrollTo({top:pref('last_scroll') || 0})
  }

  /**
   * Retourne un nouvel identifiant unique
   *
   */
  newId(){
    if (undefined == this._lastId) this._lastId = 0;
    return ++ this._lastId
  }

  /**
   * Pour afficher une analyse
   *
   * Note : ça la met en analyse courante
   */
  display(){
    this.loading = true
    Analyse.current = this
    if ( false == AnalyseDisplayer.display(this) ) {
      Analyse.current = null
    } else {
      Systeme.setLockSystemsOnLoad()
      TableAnalyse.setHeight()
      History.init()
    }
    this.loading = false
    return this; // chainage
  }

/* --- Color Methods --- */

/**
* Méthode qui bascule de la version couleur à la version noir et 
* blanc de l'affichage de l'analyse.
*/
toggleModeColor(modeON){
  this.colorMode = !!modeON
  this.updateModeColor()
}
/**
* Construire la balise <style> pour le mode couleur
*/
buildStyleTagForModeColor(){
  const tag = DCreate('STYLE', {id:'mode_couleur', type:'text/css', text: this.stylesForModeColor()})
  document.head.appendChild(tag)
}
/**
* Actualisation des couleurs (préférences modifiées) ; le mode couleur
* reste actif ou non
*/
updateModeColor(){
  DGet('style#mode_couleur') || this.buildStyleTagForModeColor()
  const tag = DGet('style#mode_couleur')
  tag.disabled = false
  tag.textContent = this.stylesForModeColor()
  tag.dataset.mode = this.colorMode ? 'color' : 'gray'
}
/**
 * Styles des couleurs des préférences : exactes en mode couleur (ou si
 * +colors+ est vrai) ; en noir et blanc, leurs nuances de gris (#321),
 * sauf dans un aspect gris (qui a les siennes)
 */
stylesForModeColor(colors = this.colorMode){
  var styles = []
  if ( !colors && Aspect.isGray ) return ''
  Object.values(PreferencesAppData).forEach(dp =>{
    if ( dp.typeV != 'color' || !dp.selectors ) return
    var color = Preferences.get(dp.id)
    colors || (color = grayHex(color))
    // Traits : couleur modulée par l'intensité des préférences (section
    // « Traits ») du type de marque, si elle est réglée (#436)
    dp.selectors.split(',').map(sel => sel.trim()).forEach(sel => {
      const ikey = intensityKeyOf(sel), i = ikey ? Preferences.get(ikey) : ''
      const border = '' === i || null == i ? `#${color}` : AMark.colorAt(`#${color}`, i)
      styles.push(`${sel} {border-color:${border}!important;color:#${color}!important;}`)
    })
  })
  return "\n/* Ce code est produit automatiquement en fonction des préférences */\n" + 
    styles.join("\n") + "\n"
}

/* --- Staff Methods --- */

/**
 * Méthode qui compare les images systèmes du dossier 
 * (this.data.systems_in_folder) avec les systèmes définis pour le
 * moment dans l'analyse et tient compte des changements.
 * 
 */
checkSystems(){
  const imgSystems = this.data.systems_in_folder
  // console.log("imgSystems = ", imgSystems)
  // console.log("Systèmes courants = ", this.systems)
  const nombreSystemesInitial = Object.keys(this.systems).length
  /*
  * Table de comparaison
  * --------------------
  * Par commodité, on fait une table des systèmes courant avec en
  * clé le nom de l'image et en valeur l'instance, qui servira tout
  * à la fin.
  */
  const table_systems = {}
  this.systems.forEach(sys => {
    Object.assign(table_systems, {[sys.data.image_name]: sys})
  })
  // Systèmes connus (table_systems ne gardera que ceux à retirer)
  const known_systems = Object.assign({}, table_systems)
  // console.log("table_systems = ", table_systems)
  /*
  * On peut vérifier maintenant la concordance (systèmes ajoutés et
  * systèmes retirés)
  */
  const unknownSystemsNames = []
  imgSystems.forEach( sys_img_name => {
    if ( undefined == table_systems[sys_img_name] ) {
      // <= C'est un nouveau système
      // => On le met dans la liste des inconnus
      unknownSystemsNames.push(sys_img_name)
    } else {
      // <= C'est un système connu
      // => On le retire de la table de comparaison
      delete table_systems[sys_img_name]
    }
  })
  /*
  * Conclusion à tirer :
  *   - les systèmes de unknownSystemsNames sont à ajouter
  *   - les systèmes qui reste dans table_systems sont à retirer
  *   - s'il n'y a aucune différence, on peut s'arrêter là
  */
  const nombreSystemesARetirer = Object.keys(table_systems).length
  if (unknownSystemsNames.length + nombreSystemesARetirer == 0) {
    return console.info("= Le nombre de systèmes n'a pas changé.")
  }
  if (unknownSystemsNames.length) {
    console.info("Nombre de systèmes à ajouter : %i", unknownSystemsNames.length)
  }
  if (nombreSystemesARetirer) {
    console.info("Nombre de systèmes à retirer : %i", nombreSystemesARetirer)
    // Les numéros de mesure (ligne des numéros) des systèmes retirés
    // disparaissent avec eux (les autres marques restent)
    const removed = new Set(Object.values(table_systems))
    const ordered = [...this.systems].sort((a, b) => a.top - b.top)
    this.data.analyse_tags = this.data.analyse_tags.filter(tag => {
      if ( !(tag.subtype == 'mes' && tag.line) ) return true
      let sys = ordered[0]
      ordered.forEach(s => { if ( s.top <= tag.top ) sys = s })
      return !removed.has(sys)
    })
    Object.values(table_systems).forEach( sys => {
      delete this.systems[sys.index - 1]
    })
  }
  /*
  * Il faut ajouter les systèmes nouveaux aux bons endroits. Pour ça,
  * on se sert de la liste des noms de systèmes dans le dossier, qui
  * est classée par ordre alphabétique.
  * On en profite en même temps pour créer les nouvelles instances.
  */
  const newSystems = []
  var last_top = 0
  imgSystems.forEach(img_name => {
    if ( known_systems[img_name] ) {
      // <= Un système qui existe déjà
      // => On l'ajoute tel quel (avec sa position)
      newSystems.push(known_systems[img_name])
    } else {
      // <= Un nouveau système
      // => On lui crée une nouvelle instance
      const newSystem = new Systeme(this, {
          image_name: img_name
        , top:  last_top + 100
        , left: 0
      })
      newSystems.push(newSystem)
    }
    last_top = newSystems[newSystems.length - 1].top
  })
  this.systems = newSystems
  console.info("Nouvelle valeur systems : ", this.systems)

  this.setModified()
}


  /**
   * Les méthodes de sauvegarde
   */
  saveInfos(){        AnalyseSaver.saveInfos(this).catch(err => erreur(err.message)) }
  savePreferences(){  AnalyseSaver.savePreferences(this).catch(err => erreur(err.message)) }
  saveAnalyseTags(){  AnalyseSaver.saveAnalyseTags(this).catch(err => erreur(err.message)) }

  checkDataBeforeSave(){
    /**
     ** Méthode qui fait quelques vérification avant de procéder à
     ** l'enregistrement des données.
     ** @return true en cas de succès, false otherwise
     **/
      AObjet.items.forEach(o => {
        try {
          if ( o.type == 'systeme' ) {
            /*
            |  Check des systèmes
            */
          } else {
            /*
            |  Check des marques d'analyse
            */
            isNil(o.data.top)   && o.corrigeDataValue('top')
            isNil(o.data.left)  && o.corrigeDataValue('left')
            isNil(o.data.top)   && raise(t('errors.marks.top_undefined'))
            isNil(o.data.left)  && raise(t('errors.marks.left_undefined'))
            isNaN(o.data.top)   && raise(t('errors.marks.top_nan'))
            isNaN(o.data.left)  && raise(t('errors.marks.left_nan'))
          }
        } catch(err) {
          console.error("Objet erroné : ", o, err)
          raise(err)
        }
      })

    return true
  }
  /**
   * Pour actualiser une donnée général (métadonnée, data)
   * 
   */
  updateInfos(data){
    Object.assign(this.data.infos, data)
    History.schedule()
    // Textes utilisant les variables des infos ({title}…)
    Variables.refresh()
  }


  /**
   * Rafraichir l'affichage de l'analyse
   *
   * Cela consiste à relever les systèmes (images du dossier 'systems')
   * et à afficher les nouveaux.
   */
  async refresh(){
    try {
      this.refreshSystems(await invoke('analyse:refresh'))
    } catch(err) {
      erreur(err.message)
    }
  }

  /**
   * Méthode qui rafraichit la liste des systèmes
   * 
   * Elle est principalement appelée lorsqu'on a créé une nouvelle
   * analyse et qu'on a mis les systèmes dans le dossier système.
   * Dans ce cas, il faut les fabriquer.
   * 
   * Mais on prévoit aussi des ajouts où des suppressions.
   * 
   * 
   * Maintenant, la donnée data_systems est plus complète, puisqu'elle
   * a été traitée par ruby côté serveur. Peut-être faut-il simplement
   * tout initialiser.
   */
  refreshSystems(data_systems){
    console.info('OPE: Rafraichissement des systèmes…')
    // console.log("Nouvelles données systèmes : ", data_systems)
    const tableNewSystems = {}
    data_systems.forEach(dsys => {
      Object.assign(tableNewSystems, {[dsys.image_name]: dsys})
    })
    const currentSystems = Systeme.getData()
    // console.log("Données systèmes actuels : ", currentSystems)
    const tableOldSystems = {}
    currentSystems.forEach(dsys => {
      Object.assign(tableOldSystems, {[dsys.image_name]: dsys})
    })

    // Dernier système et hauteur courante
    const ecart = Number(Preferences.get('distance_systemes'))
    let currentTop
    if ( Systeme.last ) {
      currentTop = Systeme.last.bottom + ecart
    } else {
      currentTop = Number(Preferences.get('top_first_system'))
    }

    /**
     * Ajout des nouveaux systèmes 
     */
    var newSystemsCount = 0
    data_systems.forEach( dsys => {
      if ( undefined == tableOldSystems[dsys.image_name] ) {
        // Un nouveau système
        const sys = new Systeme(this, Object.assign(dsys, {index: this.systems.length + 1}))
        this.systems.push(sys)
        sys.build()
        sys.top = currentTop
        currentTop += sys.full_height + ecart
        Object.assign(tableOldSystems, {[dsys.image_name]: dsys})
        newSystemsCount ++
      }
    })

    console.info("OPE: Fin de construction des nouveaux systèmes. Nouveaux systèmes construits : %i", newSystemsCount)
  }

  /**
   * @return les instances système des systèmes de l'analyse
   */
  get systems(){
    if (undefined == this._systems){
      AObjet.items || AObjet.init() // indispensable pour instanciation
      var index   = 0
      this._systems = this.data.systems.map(dsys => {
        Object.assign(dsys, {index: ++index})
        return new Systeme(this, dsys) 
      })
    }; return this._systems
  }
  set systems(v){ this._systems = v }

  /**
   * @return La liste des instances de tags
   */
  get tags(){
    const my = this
    my._lastId = 0
    if (undefined == this._tags) {
      AObjet.items || AObjet.init() // indispensable pour instanciation
      const idchecker = {}
      var erreurDoublons = false
      
      /*
       * *** Boucle sur toutes les marques ***
       */
      this._tags = this.data.analyse_tags.map(dtag => {

        /*
         * --- Contrôle des doublons d'ID ---
         */
        if ( undefined == idchecker[dtag.id] ) {
          Object.assign( idchecker, {[dtag.id]: true} )

          // Mémorisation du dernier ID (pour en affecter des 
          // nouveaux à chaque fois)
          if ( dtag.id > my._lastId ) { my._lastId = 0 + dtag.id }

        } else {
          erreurDoublons = true
          console.error("Double utilisation de l'ID %i :", dtag.id, dtag)
        }

        /*
         * --- L'instance à retourner ---
         */
        return AMark.instanciate(this, dtag)
      })
      if ( erreurDoublons ) {
        erreur(t('errors.marks.duplicate_ids'))
      }
      console.info("_lastId (après chargement) = ", this._lastId)
      // console.log("Tags instanciées :", this._tags)
    }; return this._tags;
  }

  get infos(){
    return this.data.infos
  }

  get preferences(){
    return this.data.preferences
  }

  get analyse_title(){
    return this.infos.analyse_title
  }

  get id(){return this.infos.analyse_id}

  /**
   * @return le chemin d'accès à l'analyse (son dossier)
   */
  get path(){
    return this._path || (this._path = this.data.path)
  }

  // Dossier renommé (#320) : nouveau chemin, dossier et identifiant
  onMoved(path, infos){
    this._path = path
    this.data.path = path
    Object.assign(this.data.infos, {folder: infos.folder, analyse_id: infos.analyse_id})
  }

  // Chemin +p+ relatif au dossier de l'analyse (« ./export/… »)
  relativePath(p){
    const root = String(this.path || '').replace(/[\\/]+$/, '')
    return root && p.startsWith(root) ? '.' + p.slice(root.length).replace(/\\/g, '/') : p
  }



/*****************************************************************/

  /* --- Ouverture / création --- */

  /**
   * Enregistre l'analyse courante si elle a été modifiée.
   * @return false si l'enregistrement a échoué
   */
  static async saveIfModified(){
    // (ouverture, fermeture… : état d'une étape de l'historique montré
    // abandonné, cf. History, #362)
    sessionStorage.removeItem('history_preview')
    if ( this.current && this.current.modified ) {
      return await AnalyseSaver.save()
    }
    return true
  }

  /**
   * Ouverture d'une autre analyse (choix du dossier)
   */
  static async openAnalyse(){
    if ( !(await this.saveIfModified()) ) return
    try {
      const res = await invoke('analyse:open')
      // Dossier avec partition ou systèmes : analyse créée sur place (#230)
      if ( res && res.createHere ) {
        Sablier.show(t(res.createHere.pdf ? 'messages.cutting_score' : 'messages.numbering_score'))
        await invoke('analyse:createHere', res.createHere)
      }
    } catch(err) {
      Sablier.hide()
      erreur(err.message)
    }
  }

  /**
   * Ouverture d'une analyse récente (menu « Analyse > Analyses
   * récentes », #318), après enregistrement de la courante
   */
  static async openRecent(folder){
    if ( !(await this.saveIfModified()) ) return
    invoke('analyse:openRecent', {folder}).catch(err => erreur(err.message))
  }

  /**
   * Recharger l'analyse courante (pour prendre en compte les
   * modifications du dossier, par exemple de nouveaux systèmes)
   */
  static async reloadAnalyse(){
    if ( !(await this.saveIfModified()) ) return
    invoke('analyse:reload').catch(err => erreur(err.message))
  }

  /**
   * Fermer l'analyse courante : l'application revient à son état de
   * départ (table vide). Les fichiers de l'analyse ne sont pas touchés.
   */
  static async closeAnalyse(){
    if ( !(await this.saveIfModified()) ) return
    invoke('analyse:close').catch(err => erreur(err.message))
  }

  /**
   * Découpe la partition PDF en systèmes, numérotés. La fenêtre est
   * ensuite rechargée.
   */
  static async cutScore(){
    // Première mesure comptée ? (pas en cas d'anacrouse) Demandé d'abord
    const countFirst = await invoke('dialog:countFirstMeasure')
    if ( null === countFirst ) return
    if ( !(await this.saveIfModified()) ) return
    try {
      const pdf = await invoke('analyse:chooseScorePdf')
      if ( !pdf ) return
      Sablier.show(t('messages.cutting_score'))
      await invoke('analyse:cutScore', {pdf, countFirst})
    } catch(err) {
      Sablier.hide()
      erreur(err.message)
    }
  }

  /**
   * Numérote les mesures des systèmes existants. La fenêtre est
   * ensuite rechargée.
   */
  static async numberScore(){
    // Première mesure comptée ? (pas en cas d'anacrouse) Demandé d'abord
    const countFirst = await invoke('dialog:countFirstMeasure')
    if ( null === countFirst ) return
    if ( !(await this.saveIfModified()) ) return
    try {
      Sablier.show(t('messages.numbering_score'))
      await invoke('analyse:numberScore', {countFirst})
    } catch(err) {
      Sablier.hide()
      erreur(err.message)
    }
  }

  /**
   * Nouvelle analyse : dossier où la placer, nom de son dossier,
   * partition (ou plus tard) et sa découpe éventuelle, puis création. La
   * fenêtre est ensuite rechargée avec la nouvelle analyse.
   */
  static async newAnalyse(){
    if ( !(await this.saveIfModified()) ) return
    try {
      const folder = await invoke('dialog:chooseFolder', {title: t('ui.dialogs.new_analyse_folder')})
      if ( !folder ) return
      const res = await this.askNewAnalyseId(folder)
      if ( !res ) return
      const score = await invoke('dialog:newAnalyseScore')
      const data = {folder: res.folder || folder, analyse_id: res.id, use_existing: res.use_existing, conventions: res.conventions}
      score && Object.assign(data, {score: score.pdf, cut: score.cut, countFirst: score.countFirst})
      data.cut && Sablier.show(t('messages.cutting_score'))
      await invoke('analyse:create', data)
    } catch(err) {
      Sablier.hide()
      erreur(err.message)
    }
  }

  /**
   * Panneau « Nouvelle analyse » (#528) : identifiant (seuls caractères
   * permis : lettres, chiffres, tiret, trait plat), dossier choisi
   * (« Modifier… »), puis conventions de l'analyse, choisies une fois
   * pour toutes (valeurs par défaut : celles des préférences). Redemandé
   * tant que l'identifiant n'est pas valide (erreur sous le cadre).
   * @return {id, use_existing, folder, conventions} (dossier existant
   * utilisé, #432), ou null (renoncement)
   */
  static askNewAnalyseId(folder){
    return new Promise(resolve => {
      const D = k => t(`ui.dialogs.${k}`)
      const field  = DCreate('INPUT', {type: 'text', id: 'new_analyse_id'})
      // (caractères non permis : jamais entrés)
      listen(field, 'input', () => {
        const pos = field.selectionStart, clean = field.value.replace(/[^a-zA-Z0-9_\-]/g, '')
        if ( clean != field.value ) { const lost = field.value.length - clean.length ; field.value = clean ; field.selectionStart = field.selectionEnd = Math.max(0, pos - lost) }
        error.textContent = ''
      })
      const pathSpan = DCreate('SPAN', {class: 'new-analyse-path', text: folder})
      const btnModify = DCreate('BUTTON', {class: 'btn-modify-folder', text: D('new_analyse_modify')})
      listen(btnModify, 'click', async () => {
        const f = await invoke('dialog:chooseFolder', {title: D('new_analyse_folder')})
        if ( f ) { folder = f ; pathSpan.textContent = f ; pathSpan.title = f ; error.textContent = '' }
      })
      pathSpan.title = folder
      const error  = DCreate('DIV', {class: 'error'})
      // Conventions (valeurs des préférences par défaut)
      const select = (key, values) => {
        const s = DCreate('SELECT', {id: `new-${key}`, inner: values.map(v => DCreate('OPTION', {value: v.value, text: v.name}))})
        s.value = Preferences.get(key)
        return s
      }
      const valuesOf = key => { const v = PreferencesAppData[key].values ; return 'function' == typeof v ? v() : v }
      const conv = select('chord_convention', valuesOf('chord_convention'))
      const C = PreferencesAppData.chord_convention
      const convMenu = new ColumnsMenu(conv, {heads: C.columns, rows: Object.fromEntries(valuesOf('chord_convention').map(v => [v.value, v.cols]))})
      const fields = {
          notation_input:   select('notation_input', valuesOf('notation_input'))
        , notation_display: select('notation_display', valuesOf('notation_display'))
        , harmony_system:   select('harmony_system', valuesOf('harmony_system'))
        , chord_convention: conv
      }
      const row = (label, el) => [DCreate('LABEL', {text: label}), DCreate('DIV', {inner: [el]})]
      const btnOK  = DCreate('BUTTON', {class: 'btn-default', text: t('ui.buttons.create_analyse')})
      const btnNo  = DCreate('BUTTON', {class: 'btn-close', text: t('ui.buttons.renounce'), style: 'float:left;'})
      const box = DCreate('DIV', {id: 'new_analyse_box', inner: [
          DCreate('DIV', {class: 'na-box na-identity', inner: [
              DCreate('LABEL', {for: 'new_analyse_id', text: D('new_analyse_id')})
            , field
            , DCreate('DIV', {class: 'na-path', inner: [pathSpan, btnModify]})
          ]})
        , error
        , DCreate('DIV', {class: 'na-gname', text: D('new_analyse_conventions')})
        , DCreate('DIV', {class: 'na-box', inner: [
              DCreate('P', {class: 'na-text', text: D('new_analyse_conventions_text')})
            , DCreate('DIV', {class: 'na-grid', inner: [
                  ...row(D('new_analyse_input'), fields.notation_input)
                , ...row(D('new_analyse_display'), fields.notation_display)
                , ...row(D('new_analyse_harmony'), fields.harmony_system)
                , ...row(D('new_analyse_case'), convMenu.obj)
              ]})
          ]})
        , DCreate('DIV', {class: 'buttons', inner: [btnNo, btnOK]})
      ]})
      Message.hideMessage()
      document.body.appendChild(box)
      const close = (value) => { box.remove() ; resolve(value) }
      addPanelHead(box, {title: D('new_analyse_title'), onClose: () => close(null)})
      btnNo.addEventListener('click', () => close(null))
      btnOK.addEventListener('click', async () => {
        const id = field.value.trim()
        const res = await invoke('analyse:checkNew', {folder, id})
        const conventions = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.value]))
        if ( !res || res.use_existing ) return close({id, use_existing: !!(res && res.use_existing), folder, conventions})
        error.textContent = res.error
        field.focus()
        field.select()
      })
      field.focus()
    })
  }


  /**
   * Pour créer une nouvelle analyse
   * -------------------------------
   * (à partir des données du panneau des informations)
   */
  static async createNew(){
    const data = this.panneau_infos.getData()
    data.systems_source = DGet('#metadata_systems_source').value
    if ( !this.dataAreValide(data) ) return
    if ( !(await this.saveIfModified()) ) return
    try {
      await invoke('analyse:create', data)
      // La fenêtre est rechargée avec la nouvelle analyse
    } catch(err) {
      erreur(err.message)
    }
  }

/* --- Export Methods --- */

static async exportCurrentToHtml(){
  if ( not(this.current) ) {
    return erreur(t('errors.no_analyse_to_export'))
  }
  Sablier.show(t('messages.exporting_html'))
  try {
    const content = DGet('section#content').cloneNode(true)
    // (fichiers inclus : leur texte, seulement à l'export, #514)
    Variables.expandIncludesIn(content)
    /*
    |  On épure le code en retirant toutes les poignées de
    |  redimensionnement
    */
    content.querySelectorAll('.ui-resizable-handle').forEach(h => h.remove())
    content.querySelectorAll('.col-guides').forEach(h => h.remove())
    // (numéros de mesure masqués et leur ligne, #411, #420)
    pref('hide_measures') && content.querySelectorAll('div.amark.mes, div.measure-line').forEach(h => h.remove())
    content.querySelectorAll('.invisible-line').forEach(e => e.classList.remove('invisible-line', 'invisible-line-content'))
    // Aucune marque d'interface à l'export (sélection, verrouillage)
    content.querySelectorAll('.selected, .locked, .chord-overlap').forEach(e => e.classList.remove('selected', 'locked', 'chord-overlap'))
    /*
    |  Les images sont mises en dur dans le code
    */
    await HtmlImages.embed(content)
    /*
    |  Il faut ajouter le code CSS en dur (préférences)
    */
    // (polices du dossier « fonts » de l'analyse utilisées, #390)
    const html = content.outerHTML
    const faces = await Fonts.fontFaces(Fonts.analyse.map(f => f.family).filter(f => html.includes(f)), fileDataUrl)
    const code = `<style type="text/css">\n${faces}\n${PreferencesPanel.buildSelectorsInHead()}\n${TextStyles.scoped()}\n</style>\n${html}`
    const htmlPath = await invoke('analyse:exportHtml', {code_html: code})
    Sablier.hide()
    message(t('messages.exported_html', {path: Analyse.current.relativePath(htmlPath)}))
  } catch(err) {
    Sablier.hide()
    erreur(t('errors.export_failed', {error: err.message}))
  }
}

  /**
   * @return true si les données pour l'analyse sont valides
   * Pour une création, c'est seulement une première vérification. 
   * Les données devront être confirmées côté serveur.
   */ 
  static dataAreValide(data){
    var errors = []
    if ( data.analyse_id == '' ) {
      errors.push(t('errors.creation.id_required'))
    }
    if ( data.analyse_id.replace(/[a-zA-Z0-9_\-]/g,'') != '' ) {
      errors.push(t('errors.creation.id_chars'))
    }
    if ( data.piece_title == '') {
      errors.push(t('errors.creation.title_required'))
    }
    if ( data.composer == '') {
      errors.push(t('errors.creation.composer_required'))
    }
    if ( data.folder == '' ) {
      errors.push(t('errors.creation.folder_required'))
    }
    if ( errors.length ) {
      erreur(errors.join('<br />'))
      return false
    } else {
      return true
    }
  }



  // @return l'objet du panneau des informations de l'analyse
  static get panneau_infos(){
    if (undefined == this._panneau_infos) {
      this._panneau_infos = new PanneauInfos()
    } return this._panneau_infos
  }
}

/**
 * Titre de l'œuvre, compositeur et titre de l'analyse (s'ils existent)
 * au centre de la bande supérieure de la fenêtre
 */
export function setWindowTitle(infos){
  infos = infos || {}
  // Exposants (« 1^er^ », #236)
  const title = [infos.piece_title, infos.composer, infos.analyse_title]
    .map(s => String(s || '').trim()).filter(Boolean).join(', ')
  DGet('#window-title').innerHTML = supize(escapeLt(title))
  // Nom de la fenêtre pour le système (exposants en texte brut, #256)
  invoke('window:setTitle', {title: plainSup(title)}).catch(err => console.error(err))
}

/**
 * Allume ou éteint la lumière d'enregistrement
 */
function setRedLight(on){
  DGet('#red-light').classList[on ? 'add' : 'remove']('red')
}

/**
 * Mise en dur des images dans le code HTML exporté
 * - les systèmes sont redimensionnés à la largeur des systèmes et
 *   convertis en webp,
 * - les images SVG sont remplacées par leur code,
 * - les autres images sont converties en webp.
 */
const HtmlImages = {

  async embed(container){
    for ( const img of container.querySelectorAll('img') ) {
      const src = img.getAttribute('src')
      if ( !src || src.startsWith('data:') ) continue
      const response = await fetch(src)
      if ( !response.ok ) throw new Error(t('errors.image_not_found', {src}))
      if ( src.toLowerCase().endsWith('.svg') ) {
        const code = await response.text()
        const holder = document.createElement('div')
        holder.innerHTML = code.substring(code.indexOf('<svg')).trim()
        img.replaceWith(...holder.childNodes)
      } else {
        const width = img.classList.contains('systeme') ? Number(pref('systeme_width')) : null
        img.setAttribute('src', await this.toWebp(await response.blob(), width))
      }
    }
  },

  async toWebp(blob, width){
    const bitmap = await createImageBitmap(blob)
    const w = width || bitmap.width
    const h = Math.round(bitmap.height * w / bitmap.width)
    const canvas = new OffscreenCanvas(w, h)
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h)
    const webp = await canvas.convertToBlob({type: 'image/webp', quality: 0.85})
    return await new Promise((ok, ko) => {
      const reader = new FileReader()
      reader.onload  = () => ok(reader.result)
      reader.onerror = () => ko(reader.error)
      reader.readAsDataURL(webp)
    })
  }
}

// Contenu du fichier +src+ (URL) en data URL (polices de l'export HTML)
async function fileDataUrl(src){
  const blob = await (await fetch(src)).blob()
  return await new Promise((ok, ko) => {
    const reader = new FileReader()
    reader.onload = () => ok(reader.result)
    reader.onerror = () => ko(reader.error)
    reader.readAsDataURL(blob)
  })
}
