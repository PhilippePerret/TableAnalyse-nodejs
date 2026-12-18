/**
 * Préférences de l'application (dernière analyse ouverte, etc.),
 * enregistrées dans le dossier des données utilisateur d'Electron.
 */
import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'

const DEFAULT_PREFERENCES = {
    load_last_analyse:  true
  , lang:               null   // null : langue du système (cf. i18n.js)
  , last_analyse_path:  null
  , recent_analyses:    []     // analyses récentes, la plus récente en premier (#318)
  , pinned_analyses:    []     // analyses épinglées, au-dessus des récentes (#511)
  , last_dialog_folder: null
  , lilypond_command:   null   // chemin de LilyPond (partition rapide, #328) ; null : cherché
  , link_types:         {}     // types de liaison {nom: style}
  , mark_aspects:       {}     // aspects mémorisés {type de marque: {nom: aspect}} (#435)
  , auto_update:        true   // vérification de la version au lancement (#249)
  , help_format:        'html' // manuel ouvert par ⌘/Ctrl + Maj + M (#258)
  , voice_mic_open:     true   // micro ouvert à l'activation de la commande vocale
  , voice_delay:        1      // délai max entre parties d'une commande vocale (s)
  , form_marks:         {bounds: true, frames: true} // sous-types de forme proposés (#280)
  , defaults:           {}     // réglages de l'application, pour toutes les analyses (#346) {clé: valeur}
}

class AppPrefsClass {

  get path(){ return path.join(app.getPath('userData'), 'prefs.json') }

  get data(){
    if ( !this._data ) {
      try {
        this._data = Object.assign({}, DEFAULT_PREFERENCES, JSON.parse(fs.readFileSync(this.path, 'utf8')))
      } catch(err) {
        this._data = Object.assign({}, DEFAULT_PREFERENCES)
      }
    }
    return this._data
  }

  get(key){ return this.data[key] }

  set(values){
    Object.assign(this.data, values)
    fs.mkdirSync(path.dirname(this.path), {recursive: true})
    fs.writeFileSync(this.path, JSON.stringify(this.data, null, 2))
  }
}

export const AppPrefs = new AppPrefsClass()
