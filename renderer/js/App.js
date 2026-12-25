import { message, erreur } from './lib/Message.js'
import { VariablesPanel } from './VariablesPanel.js'
import { CreditsPanel } from './CreditsPanel.js'
import { invoke, onMain } from './api.js'
import { Analyse } from './Analyse.js'
import { AnalyseSaver } from './AnalyseSaver.js'
import { Preferences, pref } from './Preferences.js'
import { PreferencesPanel } from './PreferencesPanel.js'
import { QuickKeyboard } from './QuickKeyboard.js'
import { Reglette } from './Reglette.js'
import { IS_MIRROR } from './api.js'
import { Tools } from './Tools.js'
import { QuickScore } from './QuickScore.js'
import { Voice } from './Voice.js'
import { Forme } from './Forme.js'
import { Exporter } from './Exporter.js'
import { Animation } from './Animation.js'
import { TableAnalyse } from './TableAnalyse.js'
import { t } from './i18n.js'
import { DCreate } from './dom.js'
import { History } from './History.js'
import { Variables } from './Variables.js'
import { Split } from './Split.js'
import { Systeme } from './Systeme.js'
import { keepPanelsInView } from './Panneau.js'
import { once } from './events.js'
import { Partage } from './Partage.js'

class AppClass {

  /**
   * Méthode appelée au chargement de l'application pour charger
   * l'analyse courante (if any)
   */
  async load_analyse_if_exist(){
    try {
      await Preferences.loadThemes()
      // Réglages de l'application lus avant ceux de l'analyse (#346)
      await Preferences.ready
      // (état d'une étape de l'historique montré, cf. History, #362)
      this.onload_analyse(await History.applyPreview(await invoke('analyse:getCurrent')))
    } catch(err) {
      console.error(err)
      erreur(err.message)
    }
  }

  /**
   * Si une analyse est en cours, cette méthode reçoit les éléments
   */
  onload_analyse(data){
    if (data) {
      var analyse = new Analyse(data)
      // Barres de mesure de la découpe (mesure des marques sans numéros, #409)
      Forme.detected = data.detected_measures || {}
      // Analyse suivie (partage) : lecture seule
      data.partage && Partage.enterSpectator(data.partage)
      // Analyse ouverte d'abord dans une autre table : lecture seule (#534)
      data.locked && !data.partage && Partage.enterSpectator({locked: true, unlockable: data.unlockable})
      Preferences.setValuesSaved(data.preferences)
      analyse.checkSystems()
      analyse.display()
      analyse.applyWindowSize()
      analyse.scrollToLastPosition()
      PreferencesPanel.afterLoadingAnalyse()
      // Saisie rapide : clavier de l'analyse (#260)
      data.partage || data.locked || IS_MIRROR || QuickKeyboard.init()
      // Réglette des accords et des harmonies (#309)
      data.partage || data.locked || IS_MIRROR || Reglette.init()
      // « Animer l’animation à l’ouverture » : animation lancée une fois
      // les systèmes affichés
      pref('animate') && !data.partage && !data.locked && once('systems:loaded', () => setTimeout(() => Animation.start(), 300))
      // Numéros de mesure tout juste importés (découpe, numérotation) :
      // distance après leur ligne (distance_after_measure_line) appliquée
      // et enregistrée
      data.measures_imported && once('systems:loaded', () => requestAnimationFrame(() => {
        Systeme.spaceAfterMeasureLines()
        AnalyseSaver.save()
      }))
      const msg = this.openingMessage(data)
      msg && message(t(msg), {keep: true})
    } else {
      this.showWatermark()
    }
  }

  /**
   * Table vide : nom de l'application en filigrane (fondu), puis lien
   * vers la prise en main du manuel
   */
  showWatermark(){
    const titre = DCreate('SPAN', {class: 'filigrane-titre', text: t('ui.app.name')})
    const lien  = DCreate('A', {class: 'filigrane-lien', text: t('ui.app.getting_started')})
    titre.addEventListener('animationend', () => lien.classList.add('visible'))
    lien.addEventListener('click', () => invoke('app:openManual', {anchor: 'prise-en-main'}).catch(err => erreur(err.message)))
    document.body.appendChild(DCreate('DIV', {id: 'filigrane', inner: [titre, lien]}))
  }

  /**
   * Message à l'ouverture de l'analyse (données +data+) : aucun après sa
   * création (découpe de la partition, #325) ; sans système, comment
   * les obtenir
   */
  openingMessage(data){
    if ( data.just_cut ) return null
    return data.systems_in_folder.length ? null : 'messages.no_systems'
  }

  /**
   * Commandes envoyées par le menu de l'application
   */
  onMenuCommand(command){
    // Participant d'un partage (#512) : rien qui agisse sur l'analyse
    if ( Partage.spectator && SPECTATOR_BLOCKED.includes(command) ) return
    switch(command){
      case 'newAnalyse':    return Analyse.newAnalyse()
      case 'openAnalyse':   return Analyse.openAnalyse()
      case 'reloadAnalyse': return Analyse.reloadAnalyse()
      case 'closeAnalyse':  return Analyse.closeAnalyse()
      case 'save':          return AnalyseSaver.save()
      case 'cutScore':      return Analyse.cutScore()
      case 'numberScore':   return Analyse.numberScore()
      case 'renumberMeasures': return Systeme.renumberAllMeasures()
      case 'infosAnalyse':  return Analyse.panneau_infos.toggle()
      case 'history':       return History.show()
      case 'variables':     return Analyse.current && VariablesPanel.toggle()
      case 'credits':       return Analyse.current && CreditsPanel.toggle()
      case 'export':        return Exporter.ask()
      case 'toolsPanel':    return Tools.toggle()
      case 'quickScore':    return QuickScore.toggleFresh()
      case 'voiceToggle':   return Voice.toggle()
      case 'voiceMic':      return Voice.toggleMute()
      case 'gotoMeasure':   return Forme.gotoMeasure()
      case 'showForm':      return Forme.show(true)
      case 'hideForm':      return Forme.show(false)
      case 'buildForm':     return Forme.openBuildPanel()
      case 'animate':       return Animation.start()
      case 'removeBlanks':  return TableAnalyse.removeBlanks()
      case 'prefs':         return PreferencesPanel.toggle()
      case 'toggleSplit':   return Split.toggle()
      case 'partageInvite': return Partage.openInvite()
      case 'partageJoin':   return Partage.openJoin()
      default: console.error("Commande de menu inconnue : %s", command)
    }
  }

  /**
   * Avant la fermeture de la fenêtre : analyse modifiée non enregistrée
   * → confirmation (enregistrer, quitter sans enregistrer, annuler). Un
   * enregistrement raté laisse la fenêtre ouverte.
   */
  async onWillClose(){
    // (état d'une étape de l'historique montré : rien à enregistrer)
    if ( Analyse.current && Analyse.current.modified && !History.isPreviewing ) {
      const choice = await invoke('app:confirmClose')
      if ( choice == 'cancel' ) return
      if ( choice == 'save' ) {
        try {
          if ( !(await Analyse.saveIfModified()) ) return
        } catch(err) { return erreur(err.message) }
      }
    }
    invoke('app:closeReady')
  }

  observe(){
    Split.init()
    Partage.init()
    onMain('menu', this.onMenuCommand.bind(this))
    onMain('menu:variable', name => Variables.copy(name))
    onMain('menu:openRecent', folder => Analyse.openRecent(folder))
    // Dossier de l'analyse renommé (#320) : nouveau chemin, infos à jour
    onMain('analyse:moved', ({path, infos}) => Analyse.current && Analyse.current.onMoved(path, infos))
    // Zoom de l'affichage (cf. main.js applyZoom) : les éléments
    // d'interface gardent leur taille
    onMain('window:zoom', ({zoom, userZoom}) => {
      Preferences.set('zoom', userZoom)
      document.documentElement.style.setProperty('--ui-zoom', String(1 / zoom))
      keepPanelsInView()
      // (place de la vue de visualisation de la fenêtre scindée)
      Split.sendTitlebarHeight()
    })
    onMain('app:will-close', this.onWillClose.bind(this))
    window.onresize = function(){
      if ( Analyse.current ) {
        Analyse.current.defineWindowSize(window.outerWidth, window.outerHeight)
      }
    }
  }
}

/**
 * Commandes de menu refusées au participant d'un partage (#512) : elles
 * agissent sur l'analyse (ou sur sa partie affichée, qui suit celle de
 * l'analyste)
 */
const SPECTATOR_BLOCKED = [
    'reloadAnalyse', 'save', 'cutScore', 'numberScore', 'renumberMeasures'
  , 'infosAnalyse', 'variables', 'credits', 'toolsPanel', 'quickScore'
  , 'voiceToggle', 'voiceMic', 'gotoMeasure', 'buildForm', 'animate'
  , 'removeBlanks', 'toggleSplit', 'partageInvite'
]

export const App = new AppClass()
