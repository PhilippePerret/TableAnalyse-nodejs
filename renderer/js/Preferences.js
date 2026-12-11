/*

  Gestion des préférences de l'analyse (données)
  ----------------------------------------------
  Le panneau des préférences est géré par PreferencesPanel.js

*/
import { DGet } from './dom.js'
import { not } from './lib/common.js'
import { erreur } from './lib/Message.js'
import { invoke } from './api.js'
import { setModified } from './Current.js'
import { PreferencesAppData, EXPORT_PAGE_PREFS } from './Preferences_AppData.js'
import { t } from './i18n.js'

class PreferencesClass {

/**
 * Appel au chargement de l'application
 * (avant le chargement de l'analyse)
 */
init(){
  this.data = PreferencesAppData
  this.data.theme.values = this.themesAsMenu.bind(this)
  this.appDefaults = {}
  // (attendu avant le chargement de l'analyse, cf. App.onload_analyse)
  this.ready = this.loadAppPrefs()
}

/**
 * Préférences de l'application (propriété app) : lues dans celles de
 * l'application, jamais dans celles de l'analyse
 */
async loadAppPrefs(){
  let values
  try { values = await invoke('app:getPrefs') } catch(err) { return console.error(err) }
  for ( const key in values ) {
    if ( !this.data[key] || !this.data[key].app || null == values[key] ) continue
    this.data[key].value = values[key]
    const el = DGet(`#pref-${key}`)
    el && this.data[key].type == 'checkbox' && (el.checked = !!values[key])
    el && this.data[key].type == 'select' && (el.value = values[key])
  }
  // Réglages de l'application pour toutes les analyses (#346)
  try { this.appDefaults = await invoke('app:getDefaults') || {} } catch(err) { console.error(err) }
  // Cercle à intensité 0 (trait invisible, #442) : intensité par défaut
  if ( 0 === Number(this.appDefaults.intensity_circle) && '' !== this.appDefaults.intensity_circle && null != this.appDefaults.intensity_circle ) {
    this.appDefaults.intensity_circle = ''
    invoke('app:setDefault', {key: 'intensity_circle', value: ''}).catch(err => console.error(err))
  }
  Object.keys(this.data).forEach(k => this.isLockable(k) && !this.data[k].locked && (this.data[k].value = this.appDefaults[k]))
}

/* --- Réglages de l'application, verrouillables pour une analyse (#346) --- */

// Réglage de l'application, verrouillable pour une analyse (ni réglage
// propre à l'analyse, ni préférence de l'application seule)
isLockable(key){ const d = this.data[key] ; return !!d && !d.app && !d.analyse }
// Verrouillable depuis l'interface : panneau des préférences, case
// « Mémoriser ces réglages dans l'analyse » du panneau d'export
hasLockUI(key){ return this.isLockable(key) && (!this.data[key].hidden || EXPORT_PAGE_PREFS.includes(key)) }
isLocked(key){ return !!(this.data[key] && this.data[key].locked) }
// Valeur de l'application (sinon valeur par défaut)
appValue(key){
  const v = this.appDefaults[key]
  return (undefined === v || null === v || '' === v) ? this.data[key].default : v
}
/**
 * Réglage +key+ verrouillé (+on+) pour l'analyse courante : il garde sa
 * valeur, enregistrée dans l'analyse ; déverrouillé : il reprend celle
 * de l'application
 */
setLocked(key, on){
  if ( !this.isLockable(key) ) return
  const d = this.data[key]
  if ( !!d.locked == !!on ) return
  d.locked = !!on
  on || (d.value = this.appDefaults[key])
  setModified()
}

/**
 * Réglages de l'analyse chargée (#346) : ceux qui lui sont propres et
 * ceux qu'elle a verrouillés (liste _locked) ; les autres : ceux de
 * l'application. Fichier ancien (sans _locked) : chaque réglage qui
 * diffère de celui de l'application est verrouillé pour elle (choix de
 * Phil)
 */
setValuesSaved(savedData){
  savedData = savedData || {}
  // (réglages de l'analyse précédente oubliés)
  Object.keys(this.data).forEach(k => {
    const d = this.data[k]
    if ( d.app ) return
    d.locked = false
    d.value = this.isLockable(k) ? this.appDefaults[k] : undefined
  })
  const legacy = !Array.isArray(savedData._locked)
  const locked = new Set(legacy ? [] : savedData._locked)
  for(var prop in savedData){
    const dprop = this.data[prop]
    if ( !dprop ) continue // clé de préférence obsolète
    if ( dprop.app ) continue // préférence de l'application
    const value = (function(v, type){
      switch(type){
      case 'boolean': return v === true || v == 'true';
      // (valeur vide : celle du style, p.e. intensité des bords, #358)
      case 'number' : return '' === v || null == v ? '' : Number(v);
      default: return v
      }
    })(savedData[prop], dprop.typeV)
    if ( dprop.analyse ) {
      dprop.value = value
    } else if ( legacy ? (this.hasLockUI(prop) && String(value) !== String(this.appValue(prop))) : locked.has(prop) ) {
      Object.assign(dprop, {value, locked: true})
    }
  }
}

/**
 * @return la valeur de préférence de la clé +key+
 * @usage     pref(<key>) OU Preferences.get(<key>)
 */
get(key){
  // console.debug("pref %s = %s (%s) in ", key, this.data[key].value, typeof this.data[key].value, this.data)
  const value = this.data[key].value
  return (undefined === value || null === value || '' === value) ? this.data[key].default : value
}
set(key,value){
  this.data[key].value = value

  let element = DGet(`#pref-${key}`)
  if ( element ) {  
    switch(this.data[key].type){
      case 'checkbox':
        element.checked = value
        break
      case 'inputtext':
      case 'select':
        element.value = value
        break
    }
  } else if ( !this.data[key].hidden && this.data[key].type != 'custom' ) { // préférence cachée : pas de champ
    console.error("L'élément préférences #%s est introuvable…", key)
  }

}

getValueOf(key, defaut){
  /**
   ** Méthode retournant la valeur de la clé préférence +key+ dans
   ** son champ (souvent après une modification) en lui donnant son
   ** bon type (défini en vtype dans les préférences de l'app.)
   **/
  const dkey = PreferencesAppData[key]
  if ( not(DGet(`#pref-${key}`)) ) {
    erreur(t('errors.preference_not_found', {key}))
    return null
  }
  switch(dkey.type){
  case 'checkbox':
    return DGet(`#pref-${key}`).checked
  default:
    return DGet(`#pref-${key}`).value || defaut
  }
}

/* --- Themes Methods --- */

/**
 * Chargement des thèmes (dossier assets/themes)
 */
async loadThemes(){
  this.themes = {}
  try {
    const themes = await invoke('app:themes')
    themes.forEach(theme => { this.themes[theme.name] = theme })
  } catch(err) {
    erreur(err.message)
  }
  return this.themes
}

/**
 * Liste des thèmes pour peupler le menu des thèmes
 */
themesAsMenu(){
  return Object.values(this.themes || {}).map(theme => {
    const key  = `ui.themes.${theme.name}`
    const name = t(key) != key ? t(key) : theme.name.substring(0,1).toUpperCase() + theme.name.substring(1).toLowerCase()
    return {name: name, value: theme.name}
  })
}

/**
 * @return Une table des données avec en clé la clé des préférences
 * et en valeur la valeur. Pour enregistrement.
 * 
 */
getData(){
  // Réglages propres à l'analyse, et ceux qu'elle a verrouillés (#346)
  const prefs = {_locked: []}
  Object.keys(PreferencesAppData).forEach( key => {
    const d = PreferencesAppData[key]
    if ( d.app ) return // (préférence de l'application)
    if ( !d.analyse && !d.locked ) return // (réglage de l'application)
    Object.assign(prefs, {[key]: this.get(key) })
    d.analyse || prefs._locked.push(key)
  })
  return prefs
}

saveData(key,value){
  // console.debug("-> saveData(%s, %s)", key, value)
  // Rectification de la valeur en fonction du typeV
  switch(this.data[key].typeV){
  // Valeur vide : celle par défaut
  case 'number': value = '' === value ? '' : Number(value)
  }
  Object.assign(this.data[key], {value: value})
  // Préférence de l'application : enregistrée tout de suite, l'analyse
  // n'est pas modifiée
  if ( this.data[key].app ) {
    invoke('app:setPref', {key, value}).catch(err => erreur(err.message))
    return
  }
  key == 'autosave' && this.syncAutosaveMenu()
  // Réglage de l'application non verrouillé : pour toutes les analyses,
  // l'analyse n'est pas modifiée (#346)
  if ( this.isLockable(key) && !this.data[key].locked ) {
    this.appDefaults[key] = value
    invoke('app:setDefault', {key, value}).catch(err => erreur(err.message))
    return
  }
  setModified()
}

// Coche du menu « Options > Enregistrement automatique »
syncAutosaveMenu(){
  const option = DGet('#options_tool option[value="toggleAutosave"]')
  if ( option ) option.dataset.checked = this.get('autosave') ? 'true' : 'false'
}

}//PreferencesClass

export const Preferences = new PreferencesClass()
export const pref = Preferences.get.bind(Preferences)
