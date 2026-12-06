/**
 * Analyse côté processus principal : lecture, écriture, backups,
 * relève des systèmes.
 */
import fs from 'node:fs'
import path from 'node:path'
import { imageSize } from 'image-size'
import { loadYAML, writeYAML } from './yaml.js'
import { t } from './i18n.js'
import { AppPrefs } from './AppPrefs.js'

/**
 * Réglages effectifs d'une analyse (#346) : ceux qu'elle a verrouillés
 * (liste _locked ; fichier ancien, sans liste : tous les siens), sinon
 * ceux de l'application. Tous verrouillés (_locked : toutes les clés),
 * p.e. pour le partage : identiques chez le spectateur
 */
export function effectivePreferences(prefs){
  const p = Object.assign({}, prefs || {})
  if ( !Array.isArray(p._locked) ) return p
  const own = new Set(p._locked)
  const out = Object.assign({}, AppPrefs.get('defaults') || {})
  Object.entries(p).forEach(([k, v]) => { if ( k != '_locked' && (own.has(k) || !(k in out)) ) out[k] = v })
  out._locked = Object.keys(out).filter(k => k != '_locked')
  return out
}

const SYSTEM_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.svg']
const MAX_BACKUPS = 100
const BACKUP_MAX_AGE = 7 * 24 * 3600 * 1000 // backups de plus de 7 jours détruits
export const MEASURES_FILE = 'mesures.yaml' // numéros de mesure produits par la découpe

export function imageHeight(imgPath){
  try {
    return imageSize(fs.readFileSync(imgPath)).height || 0
  } catch(err) {
    return 0
  }
}

export function isSystemImage(fileName){
  return SYSTEM_IMAGE_EXTENSIONS.includes(path.extname(fileName).toLowerCase())
}

export class Analyse {

  /**
   * @return true si +folder+ est le dossier d'une analyse (dossier
   * contenant un dossier 'systems' et un fichier 'infos.yaml')
   */
  static isConform(folder){
    try {
      return fs.statSync(folder).isDirectory()
        && fs.existsSync(path.join(folder, 'systems'))
        && fs.existsSync(path.join(folder, 'infos.yaml'))
    } catch(err) {
      return false
    }
  }

  constructor(folder){
    this.path = folder
    this.rememberIdentity()
  }

  // Identité du dossier (pour le retrouver s'il est renommé, #320)
  rememberIdentity(){
    try { const st = fs.statSync(this.path) ; this.ino = st.ino ; this.dev = st.dev } catch(err) {}
  }

  /**
   * Infos (dossier, identifiant) conformes à l'emplacement réel du
   * dossier de l'analyse (renommé ou déplacé, #320) : corrigées et
   * enregistrées. @return true si elles ont été corrigées
   */
  fixLocation(){
    if ( !fs.existsSync(this.infosPath) ) return false
    const folder = path.dirname(this.path), id = path.basename(this.path)
    const infos = this.infos
    if ( infos.folder == folder && infos.analyse_id == id ) return false
    this.infos = Object.assign({}, infos, {folder, analyse_id: id})
    this.saveInfos()
    return true
  }

  /**
   * Dossier de l'analyse introuvable à son chemin : cherché, d'après
   * son identité, à côté (dossier renommé, #320)
   * @return le nouveau chemin, ou null
   */
  findMoved(){
    if ( fs.existsSync(this.path) || undefined === this.ino ) return null
    const parent = path.dirname(this.path)
    if ( !fs.existsSync(parent) ) return null
    for ( const name of fs.readdirSync(parent) ) {
      const p = path.join(parent, name)
      try {
        const st = fs.statSync(p)
        if ( st.isDirectory() && st.ino === this.ino && st.dev === this.dev ) return p
      } catch(err) {}
    }
    return null
  }

  get name(){ return path.basename(this.path) }

  get infosPath()       { return path.join(this.path, 'infos.yaml') }
  get preferencesPath() { return path.join(this.path, 'preferences.yaml') }
  get tagsPath()        { return path.join(this.path, 'analyse_tags.yaml') }
  get systemsFolder()   { return path.join(this.path, 'systems') }
  // Images originales des systèmes corrigés dans l'application (#253)
  get originalsFolder() { return path.join(this.systemsFolder, 'originaux') }
  get imagesFolder()    { return path.join(this.path, 'images') }
  get backupsFolder()   { return path.join(this.path, 'backups') }
  get exportFolder()    { return path.join(this.path, 'export') }
  get measuresPath()    { return path.join(this.systemsFolder, MEASURES_FILE) }
  get historyPath()     { return path.join(this.path, 'history.jsonl') }

  /**
   * Historique de la construction de l'analyse (cf. renderer
   * History.js) : une étape JSON par ligne
   */
  loadHistory(){
    if ( !fs.existsSync(this.historyPath) ) return []
    return fs.readFileSync(this.historyPath, 'utf8').split('\n').filter(l => l.trim()).map(l => {
      try { return JSON.parse(l) } catch(err) { return null }
    }).filter(Boolean)
  }
  appendHistory(step){
    fs.appendFileSync(this.historyPath, JSON.stringify(step) + '\n')
  }
  saveHistory(steps){
    fs.writeFileSync(this.historyPath, (steps || []).map(s => JSON.stringify(s) + '\n').join(''))
  }

  get infos(){
    if ( undefined === this._infos ) {
      if ( !fs.existsSync(this.infosPath) ) throw new Error(t('errors.infos_not_found', {path: this.infosPath}))
      this._infos = loadYAML(this.infosPath, {}) || {}
    }
    return this._infos
  }
  set infos(v){ this._infos = v }

  // Réglage effectif +key+ (cf. effectivePreferences)
  pref(key){
    const v = effectivePreferences(this.preferences)[key]
    return v === '' ? undefined : v
  }

  get preferences(){
    if ( undefined === this._prefs ) {
      this._prefs = loadYAML(this.preferencesPath, {autosave: true, animate: false})
    }
    return this._prefs
  }
  set preferences(v){ this._prefs = v }

  get tags(){
    if ( undefined === this._tags ) this._tags = loadYAML(this.tagsPath, []) || []
    return this._tags
  }
  set tags(v){ this._tags = v }

  saveInfos(){        writeYAML(this.infosPath, this.infos) }
  savePreferences(){  writeYAML(this.preferencesPath, this.preferences) }
  saveTags(){         writeYAML(this.tagsPath, this.tags) }

  // Taille de la fenêtre écrite seule dans le fichier des préférences
  saveWindowSize(width, height){
    const prefs = loadYAML(this.preferencesPath, {}) || {}
    Object.assign(prefs, {window_width: width, window_height: height})
    writeYAML(this.preferencesPath, prefs)
    if ( this._prefs ) Object.assign(this._prefs, {window_width: width, window_height: height})
  }

  // Zoom choisi de l'affichage (cf. main.js changeZoom), enregistré
  // tout de suite, comme la taille de la fenêtre
  saveZoom(zoom){
    const prefs = loadYAML(this.preferencesPath, {}) || {}
    prefs.zoom = zoom
    writeYAML(this.preferencesPath, prefs)
    if ( this._prefs ) this._prefs.zoom = zoom
  }

  get dataSystems(){
    return this.infos.systems || []
  }

  /**
   * Noms des images de systèmes présentes dans le dossier, classés
   * par ordre alphabétique.
   */
  get systemsInFolder(){
    if ( !fs.existsSync(this.systemsFolder) ) return []
    return fs.readdirSync(this.systemsFolder).filter(isSystemImage).sort()
  }

  /**
   * Données envoyées au renderer pour afficher l'analyse
   */
  allDataForClient(){
    // Emplacement réel dans les infos (dossier renommé ou déplacé, #320)
    this.fixLocation()
    return {
        infos:              this.infos
      , preferences:        this.preferences
      , systems:            this.dataSystems
      , systems_in_folder:  this.systemsInFolder
      , analyse_tags:       this.tags
      , path:               this.path
      , detected_measures:  this.detectedMeasures
    }
  }

  /**
   * Barres de mesure relevées par la découpe (systems/mesures.importe.yaml),
   * pour lire la mesure d'une marque sans numéros de mesure (#409) :
   * {<image>: [{number, x}]}, x en proportion de la largeur de l'image
   */
  get detectedMeasures(){
    const f = this.measuresPath.replace(/\.yaml$/, '.importe.yaml')
    if ( !fs.existsSync(f) ) return {}
    const res = {}
    ;(loadYAML(f, []) || []).forEach(e => {
      if ( !e || !e.image || !(e.width > 0) || !Array.isArray(e.measures) ) return
      res[e.image] = e.measures.map(m => ({number: Number(m.number), x: Number(m.x) / e.width})).filter(m => !isNaN(m.number) && !isNaN(m.x))
    })
    return res
  }

  /**
   * Actualise la liste des systèmes (ajouts et retraits d'images dans
   * le dossier des systèmes) et l'enregistre.
   */
  updateSystems(){
    const known = {}
    this.dataSystems.forEach(dsys => { known[dsys.image_name] = dsys })
    let currentTop = 0
    const newSystems = this.systemsInFolder.map(img => {
      const dsys = known[img] || {
          image_name: img
        , left:       0
        , top:        currentTop
        , height:     imageHeight(path.join(this.systemsFolder, img))
      }
      currentTop += dsys.height || 0
      return dsys
    })
    this.infos = Object.assign({}, this.infos, {systems: newSystems})
    this.saveInfos()
    return newSystems
  }

  /**
   * Positions initiales des systèmes du dossier, les uns sous les autres.
   */
  layoutSystems(){
    let curtop = Number(this.pref('top_first_system')) || 300
    // Avec les numéros de mesure : place pour leur ligne sous le système
    const gap = fs.existsSync(this.measuresPath)
      ? (Number(this.pref('measure_line_offset')) || 150) + (Number(this.pref('distance_after_measure_line')) || 250)
      : 100
    return this.systemsInFolder.map((name, idx) => {
      const height = imageHeight(path.join(this.systemsFolder, name))
      const dsys = {id: idx + 1, image_name: name, top: curtop, left: 0, height: height}
      curtop += height + gap
      return dsys
    })
  }

  /**
   * Remplace les images de systèmes (et les numéros de mesure) par celles
   * du dossier +source+ (produit par la découpe) et replace les systèmes.
   */
  /**
   * Correction des images des systèmes (#253). Avant la première
   * correction, copie de TOUS les systèmes (dossier systems/originaux),
   * pour remettre l'image originale de chacun ; copies jamais écrasées.
   */
  backupSystems(){
    fs.mkdirSync(this.originalsFolder, {recursive: true})
    this.systemsInFolder.forEach(name => {
      const copy = path.join(this.originalsFolder, name)
      fs.existsSync(copy) || fs.copyFileSync(path.join(this.systemsFolder, name), copy)
    })
  }
  systemImagePath(name){
    name = path.basename(String(name || ''))
    if ( !this.systemsInFolder.includes(name) ) throw new Error(`Image de système inconnue : ${name}`)
    return path.join(this.systemsFolder, name)
  }
  writeSystemImage(name, buffer){
    fs.writeFileSync(this.systemImagePath(name), buffer)
  }
  hasOriginalImage(name){
    return fs.existsSync(path.join(this.originalsFolder, path.basename(String(name || ''))))
  }
  // Image originale remise (la copie est gardée)
  restoreSystemImage(name){
    if ( !this.hasOriginalImage(name) ) return false
    fs.copyFileSync(path.join(this.originalsFolder, path.basename(name)), this.systemImagePath(name))
    return true
  }

  replaceSystems(source){
    this.systemsInFolder.forEach(name => fs.rmSync(path.join(this.systemsFolder, name)))
    // Autre partition : plus d'images originales à remettre
    fs.rmSync(this.originalsFolder, {recursive: true, force: true})
    fs.readdirSync(source).filter(name => isSystemImage(name) || name == MEASURES_FILE).forEach(name => {
      fs.copyFileSync(path.join(source, name), path.join(this.systemsFolder, name))
    })
    this.infos = Object.assign({}, this.infos, {systems: this.layoutSystems()})
    this.saveInfos()
  }

  /**
   * Numéros de mesure détectés par la découpe (systems/mesures.yaml, en
   * pixels de chaque image) : transformés en marques texte « numéro de
   * mesure » posées sur la ligne des numéros, sous chaque système
   * (`line: true`), à valider dans l'interface. La fin de la dernière
   * mesure de chaque système (dernière barre) est consignée dans ses
   * données (`measures_end`, proportion de la largeur de l'image). Les
   * numéros remplacent ceux d'une
   * numérotation précédente. Fait une seule fois : le fichier est ensuite
   * renommé.
   * @return le nombre de marques créées
   */
  importMeasures(){
    if ( !fs.existsSync(this.measuresPath) ) return 0
    const entries = loadYAML(this.measuresPath, []) || []
    const findSystem = (image) => this.dataSystems.find(dsys => dsys.image_name == image)
    if ( entries.some(e => !findSystem(e.image)) ) this.updateSystems()
    const width  = Number(this.pref('systeme_width')) || 1860
    const offset = Number(this.pref('measure_line_offset')) || 150 // ligne des numéros (repositionnés à l'affichage)
    let id = this.tags.reduce((max, tag) => Math.max(max, Number(tag.id) || 0), 0)
    const newTags = []
    for ( const e of entries ) {
      const dsys = findSystem(e.image)
      if ( !dsys ) continue
      const scale = width / e.width
      if ( null != e.end ) dsys.measures_end = Math.round(e.end / e.width * 10000) / 10000
      for ( const m of e.measures ) {
        newTags.push({
            id:       ++id
          , type:     'txt'
          , subtype:  'mes'
          , content:  String(m.number)
          , top:      Math.round(dsys.top + e.height * scale + offset - 30)
          , left:     Math.round(m.x * scale)
          , line:     true
        })
      }
    }
    const oldTags = this.tags.filter(tag => !(tag.subtype == 'mes' && tag.line))
    this.tags = [...oldTags, ...newTags]
    this.saveTags()
    this.saveInfos()
    fs.renameSync(this.measuresPath, this.measuresPath.replace(/\.yaml$/, '.importe.yaml'))
    return newTags.length
  }

  makeBackup(){
    const stamp = new Date()
    const pad = n => String(n).padStart(2, '0')
    const name = `${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}-${pad(stamp.getMinutes())}-Backup`
    const folder = path.join(this.backupsFolder, name)
    fs.mkdirSync(folder, {recursive: true})
    ;[this.tagsPath, this.infosPath, this.preferencesPath].forEach(src => {
      if ( fs.existsSync(src) ) fs.copyFileSync(src, path.join(folder, path.basename(src)))
    })
    const limit = Date.now() - BACKUP_MAX_AGE
    const backups = fs.readdirSync(this.backupsFolder).filter(n => !n.startsWith('.')).sort()
      .filter(n => {
        const p = path.join(this.backupsFolder, n)
        if ( n === name || fs.statSync(p).mtimeMs >= limit ) return true
        fs.rmSync(p, {recursive: true, force: true})
        return false
      })
    while ( backups.length > MAX_BACKUPS ) {
      fs.rmSync(path.join(this.backupsFolder, backups.shift()), {recursive: true, force: true})
    }
  }
}
