import { DGet } from './dom.js'
import { not } from './lib/common.js'
import { MenusTool } from './MenusTool.js'
import { Cancel } from './CancelManager.js'
import { Current } from './Current.js'
import { Grid } from './Grid.js'
import { UI } from './UI.js'
import { Systeme } from './Systeme.js'
import { on } from './events.js'
import { t } from './i18n.js'
import { toggleCoordinates } from './handies.js'
import { Forme } from './Forme.js'
import { Split } from './Split.js'
import { Preferences, pref } from './Preferences.js'
import { Voice } from './Voice.js'
/**

  Class OptionsTool
  -----------------
  Gestion du menu "Options"

*/
export class OptionsTool extends MenusTool {

  static init(){
    super.init()
    Cancel.zMenu = DGet('option[value="cancel"]', this.menu)
    Cancel.defineZMenu()
    on('systems:locked', ({locked}) => this.setLockSystemsMenu(locked))
    on('systems:loaded', () => {
      this.setLockMeasuresMenu(!!pref('lock_measures'))
      this.hideMeasures(!!pref('hide_measures'))
      this.restoreOptions()
    })
  }

  /**
   * Options cochées gardées avec l'analyse et remises à son ouverture
   * (#441) : version couleur, magnétismes, coordonnées, fenêtre scindée
   * (commande vocale exceptée)
   */
  static saveOption(key, value){
    Preferences.set(key, value)
    Preferences.saveData(key, value)
  }
  static restoreOptions(){
    const opt = v => DGet(`option[value="${v}"]`, this.menu)
    const color = !!pref('color_mode')
    Current.analyse && Current.analyse.toggleModeColor(color)
    opt('toggleColor').dataset.checked = color ? 'true' : 'false'
    ;[['vertical', 'grid_v', 'toggleGridV'], ['horizontal', 'grid_h', 'toggleGridH']].forEach(([dir, key, value]) => {
      const on = !!pref(key)
      if ( on == (opt(value).dataset.checked == 'true') ) return
      Grid.toggleGridMode(dir, on)
      opt(value).dataset.checked = on ? 'true' : 'false'
      UI.toggleGridDisplay()
    })
    toggleCoordinates(!!pref('show_coordinates'))
    pref('split_on') && !Split.on && Split.open(Number(pref('split_measure')) || undefined, {restore: true})
  }

  /**
   * « Masquer numéros de mesures » (#411) : numéros gardés (mesures des
   * marques, variables), invisibles sur la table et à l'export ; propre
   * à l'analyse
   */
  static hideMeasures(hidden){
    document.body.classList.toggle('hide-measures', hidden)
    DGet('option[value="toggleHideMeasures"]', this.menu).dataset.checked = hidden ? 'true' : 'false'
  }
  static onActivate_toggleHideMeasures(e, option){
    const hidden = option.dataset.checked != 'true'
    Preferences.set('hide_measures', hidden)
    Preferences.saveData('hide_measures', hidden)
    this.hideMeasures(hidden)
  }

  // Coche du menu « Verrouiller les systèmes »
  static setLockSystemsMenu(locked){
    DGet('option[value="toggleLockSystems"]', this.menu).dataset.checked = locked ? 'true' : 'false'
  }


  // Coche du menu « Verrouiller les numéros de mesure » (#295)
  static setLockMeasuresMenu(locked){
    DGet('option[value="toggleLockMeasures"]', this.menu).dataset.checked = locked ? 'true' : 'false'
  }

  /* --- Gestionnaires d'évènement menu ---  */

  static onActivate_toggleColor(e, option){
    var colorMode = not(option.dataset.checked == 'true')
    Current.analyse && Current.analyse.toggleModeColor(colorMode)
    option.dataset.checked = colorMode ? 'true' : 'false'
    this.saveOption('color_mode', colorMode)
  }

  static onActivate_toggleGridV(e, option){ this.toggleGrid('vertical', option) }
  static onActivate_toggleGridH(e, option){ this.toggleGrid('horizontal', option) }

  /**
   * Magnétisme vertical ou horizontal (+dir+) activé ou désactivé, avec
   * l'affichage des lignes correspondantes de la grille
   */
  static toggleGrid(dir, option){
    var modeON = not(option.dataset.checked == 'true')
    Grid.toggleGridMode(dir, modeON)
    option.dataset.checked = modeON ? 'true' : 'false'
    UI.toggleGridDisplay()
    this.saveOption(dir == 'vertical' ? 'grid_v' : 'grid_h', modeON)
  }

  static onActivate_toggleCoordinates(){
    toggleCoordinates()
    this.saveOption('show_coordinates', document.body.classList.contains('show-coordinates'))
  }

  static onActivate_toggleSplit(){
    Split.toggle()
  }

  static onActivate_toggleFormNames(e, option){
    Forme.show(option.dataset.checked != 'true')
  }

  static onActivate_toggleLockMeasures(e, option){
    const locked = option.dataset.checked != 'true'
    Systeme.lockMeasures(locked)
    this.setLockMeasuresMenu(locked)
  }

  static onActivate_toggleLockSystems(){
    Systeme.toggleLock()
  }

  static onActivate_toggleAutosave(e, option){
    if ( !Current.analyse ) return
    Preferences.set('autosave', option.dataset.checked != 'true')
    Preferences.saveData('autosave', pref('autosave'))
    Current.analyse.savePreferences()
  }

  static onActivate_cancel(e, option){
    Cancel.zLast(e)
  }
  static onActivate_redo(e, option){
    Cancel.unzLast(e)
  }
  static onActivate_cancelInList(e, option) {
    Cancel.zInList(e)
  }
}

/**
 * Sous-menu « Options > Commande vocale » : Activer/Désactiver, Micro
 * ouvert (même chose que « Outils > Commande vocale »), Aide
 */
export class VoiceMenu extends MenusTool {
  static onActivate(e, value){
    switch(value){
      case 'toggle': return Voice.toggle()
      case 'mic':    return Voice.toggleMute()
      case 'help':   return Voice.help()
    }
  }
}
