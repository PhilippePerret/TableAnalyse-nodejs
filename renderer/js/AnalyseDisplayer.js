/**
 * Class AnalyseDisplayer
 * ----------------------
 * Pour écrire sur la table d'analyse une analyse
 */
import { PreferencesAppData } from './Preferences_AppData.js'
import { TextStyles } from './TextStyles.js'
import { Fonts } from './Fonts.js'
import { Preferences } from './Preferences.js'
import { Analyse, setWindowTitle } from './Analyse.js'
import { UI } from './UI.js'
import { Variables } from './Variables.js'
import { Credits } from './Credits.js'
import { Systeme } from './Systeme.js'
import { Groups } from './Groups.js'

export class AnalyseDisplayer {

/**
 * = main =
 *
 * Méthode principale pour afficher l'analyse {Analyse} +analyse+
 * transmise en argument.
 *
 * @return TRUE si l'affichage s'est bien passé
 */
static display(analyse){
  /**
   * Nettoyage général et notamment de la table d'analyse
   * s'il y avait déjà une analyse affichée. Normalement ça
   * n'arrive pas
   */
  this.cleanUp()

  /*
  |  Application des métadonnées
  */
  Analyse.panneau_infos.setData(analyse.infos)
  setWindowTitle(analyse.infos)

  /*
  |  Application des préférences
  |
  |   (serviront aussi pour l'affichage des systèmes et des marques,
  |    donc il faut les prendre avant d'inscrire les systèmes et les
  |    marques)
  */
  this.setPreferences(analyse.preferences)

  /*
  |  Affichage des systèmes
  */
  this.displaySystems(analyse)

  /*
  |  Affichage des marques d'analyse
  */
  this.displayAnalyseTags(analyse.tags)
  // Variables des textes (motifs construits après les textes)
  Variables.refresh()
  // Polices du dossier « fonts » de l'analyse (#390)
  Fonts.loadAnalyseFonts()
  // Feuille de styles des textes longs (#397)
  TextStyles.load()
  // Variables personnalisées (#399)
  Variables.loadCustom()
  // Crédits (pages liminaires de l'export)
  Credits.load()
  // Anciens groupes de marques (cf. Groups.js)
  Groups.migrate()
  Systeme.placeMeasureNumbers() // si les images sont déjà chargées

  /*
  |  Données de forme
  */

  console.info("= AFFICHAGE OK =")

  return true
}

/**
 * Nettoyage général de la table d'analyse
 */
static cleanUp(){
  UI.TableAnalyse.innerHTML = ''
}

/**
 * Application des préférences (principalement pour la suite)
 *
 */
static setPreferences(appPrefs){
  // (valeurs déjà posées par Preferences.setValuesSaved : réglages de
  // l'analyse, verrouillés ou de l'application, #346)
  Preferences.syncAutosaveMenu()
}

static displaySystems(analyse){
  analyse.systems.forEach(sys => sys.build())
}

static displayAnalyseTags(tags){
  tags.forEach(tag => tag.build_and_observe())
  // Marques verrouillées après les autres : au-dessus des images et des
  // extraits de même niveau (#286)
  tags.forEach(tag => tag.isLocked && tag.obj && tag.obj.parentNode && tag.obj.parentNode.appendChild(tag.obj))
}

}// class AnalyseDisplayer
