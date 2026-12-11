import { DGet, IS_MAC } from './dom.js'
import { not } from './lib/common.js'
import { MenusTool } from './MenusTool.js'
import { AObjet } from './AObjet.js'
import { AMark_Editor } from './AMark_Editor.js'
import { setModified } from './Current.js'
import { on } from './events.js'
import { t } from './i18n.js'
import { toggleCoordinates } from './handies.js'
import { DCreate } from './dom.js'
import { AMARQUES_TYPES } from './Constants.js'
import { Groups } from './Groups.js'
import { Liaison } from './Liaison.js'
import { BorderEditor } from './BorderEditor.js'
import { TextStyles } from './TextStyles.js'
import { Aspect } from './Aspect.js'
import { Systeme } from './Systeme.js'
import { QuickKeyboard } from './QuickKeyboard.js'
import { MarksListPanel } from './MarksListPanel.js'

export class AmarkMenu extends MenusTool {

  static init(){
    super.init()
    this.setAllMenus(false)
    on('selection:changed', ({selection}) => this.setAllMenus(selection.length > 0))
    on('aspect:changed', () => this.setAllMenus(this.selection.length > 0))
    on('system:selection', () => this.setAllMenus(this.selection.length > 0))
  }


  static setAllMenus(state){
    // Menu toujours actif : ses éléments sont (dés)activés un à un
    const nombreMenus = this.menu.options.length - 1
    for(var i = 1; i < nombreMenus ; ++i){
      const option = this.menu.options[i]
      option.disabled = not(state) && !option.dataset.always
    }
    /*
    |  Réglage du menu "Verrouiller/déverouiller"
    */
    var enableLock = true
    this.selection.forEach( tag => {
      if ( tag.isLocked ) enableLock = false
    })
    const many = this.selection.length > 1
    this.menuLock.innerHTML = t(`ui.mark_menu.${enableLock ? 'lock' : 'unlock'}_${many ? 'many' : 'one'}`)
    this.menuLock.dataset.ope = enableLock ? 'lock' : 'unlock'
    // Groupes (cf. Groups.js)
    const sel = this.selection
    DGet('option[value="group"]', this.menu).disabled      = !Groups.canGroup(sel)
    DGet('option[value="ungroup"]', this.menu).disabled    = !Groups.canUngroup(sel)
    DGet('option[value="addToGroup"]', this.menu).disabled = !Groups.canAddToGroup(sel)
    // Liaisons (cf. Liaison.js)
    DGet('option[value="link"]', this.menu).disabled   = !Liaison.canLink(sel)
    DGet('option[value="unlink"]', this.menu).disabled = !Liaison.linkOf(sel)
    // Bords (cf. BorderEditor.js) : marques à bord de la sélection
    const optBorder = DGet('option[value="border"]', this.menu)
    optBorder.disabled = !sel.some(m => m.borderTarget || m.textAligns)
    // (« Aspect… » quand un texte est concerné, comme le menu contextuel, #390)
    optBorder.textContent = t(`ui.mark_context.${sel.some(m => m.hasAspectText || (!m.borderTarget && m.textAligns)) ? 'aspect' : 'border'}`)
    // Mode gris (cf. Aspect.js) : sortir les marques du mode gris ou les y remettre
    const grays = sel.filter(m => m.setUngray && !m.isLongText)
    const regray = grays.length > 0 && grays.every(m => m.isUngray)
    this.menuGray.innerHTML = t(`ui.mark_menu.${regray ? 'regray' : 'ungray'}_${grays.length > 1 ? 'many' : 'one'}`)
    this.menuGray.dataset.ope = regray ? 'regray' : 'ungray'
    this.menuGray.disabled = !Aspect.isGray || grays.length == 0
    // Image du système sélectionné (#253)
    DGet('option[value="fixSystemImage"]', this.menu).disabled = !Systeme.selected
  }

  static onActivate_fixSystemImage(){
    Systeme.fixImage(Systeme.selected)
  }

  static onActivate_toggleGray(){
    const out = this.menuGray.dataset.ope == 'ungray'
    this.selection.filter(m => m.setUngray && !m.isLongText).forEach(m => m.setUngray(out))
    setModified()
    this.setAllMenus(this.selection.length > 0)
  }

  // Feuille de styles des textes longs de l'analyse (#397)
  static onActivate_textStyles(){ TextStyles.open() }

  static onActivate_border(){
    BorderEditor.open(this.selection)
  }

  static onActivate_link(){
    Liaison.link(this.selection)
    this.setAllMenus(this.selection.length > 0)
  }
  static onActivate_unlink(){
    Liaison.unlink(this.selection)
  }

  static onActivate_group(){
    Groups.group(this.selection)
    this.setAllMenus(this.selection.length > 0)
  }
  static onActivate_ungroup(){
    Groups.ungroup(this.selection)
    this.setAllMenus(this.selection.length > 0)
  }
  static onActivate_addToGroup(){
    Groups.addToGroup(this.selection)
    // La sélection devient le groupe entier
    const first = this.selection[0]
    first && AObjet.addToSelection(first)
    this.setAllMenus(this.selection.length > 0)
  }

  static get selection(){ return AObjet.selection || []}

  /* --- OnActivate Methods --- */

  // Liste des marques (#428)
  static onActivate_marksList(){ MarksListPanel.toggle() }

  static onActivate_toggleCoordinates(){
    toggleCoordinates()
  }

  static onActivate_toogleLock(){
    /** Verrouiller ou déverrouiller les marques sélectionnées **/
    const ope = this.menuLock.dataset.ope
    this.boucle(tag => { ope == 'unlock' ? tag.unlock({select: true}) : tag.lock() })
    this.setAllMenus(this.selection.length > 0)
  }

  /* --- Functional Methods --- */

  static boucle(methode){
    AObjet.eachSelection(methode)
    setModified()
  }

  static applyStyleText(css) {
    /**
     ** Appliquer un alignement au texte
     **/
    this.boucle(tag => {
      if ( not(tag.spanContent) ) return
      else tag.changeTextAlignement(css)
    })
  }

  /* --- HTML Elements ---  */

  static get menuGray(){
    return DGet('option[value="toggleGray"]', this.menu)
  }
  static get menuLock(){
    return DGet('option[value="toogleLock"]', this.menu)
  }
}

/**
 * Sous-menu « Marque > Bloquer le type à… » : type des marques créées
 * (cf. AMark_Editor.lockedType), « Aucun » par défaut. Un seul type
 * coché.
 */
export class LockTypeMenu extends MenusTool {

  static init(){
    this.menu.appendChild(DCreate('OPTION', {value: 'none', text: t('ui.lock_type_menu.none')}))
    this.menu.appendChild(DCreate('OPTION'))
    Object.values(AMARQUES_TYPES).forEach(d => this.menu.appendChild(DCreate('OPTION', {value: d.value, text: d.name})))
    super.init()
    this.check('none')
  }

  static onActivate(e, value){
    AMark_Editor.lockedType = value == 'none' ? null : value
    this.check(value)
  }

  static check(value){
    Array.from(this.menu.options).forEach((o, i) => i && o.value && (o.dataset.checked = o.value == value ? 'true' : 'false'))
  }
}

/**
 * Sous-menu « Marque > Saisie » : « Normal » ou « Rapide (clavier) »
 * (cf. QuickKeyboard, #260). Un seul choix coché.
 */
// (⌘ + Maj + k, #415 ; ⌘ + Ctrl + Maj + k aussi, #379)
export const QUICK_INPUT_ACCELERATOR = IS_MAC ? 'Cmd+Shift+K' : 'Ctrl+Shift+K'
export function isQuickInputShortcut(e){
  return String(e.key).toLowerCase() == 'k' && e.shiftKey && !e.altKey
    && (IS_MAC ? e.metaKey : (e.ctrlKey && !e.metaKey))
}

export class InputMenu extends MenusTool {

  static init(){
    super.init()
    // Saisie rapide activée/désactivée : ⌘ + Maj + k (#379, #415)
    const quick = Array.from(this.menu.options).find(o => o.value == 'quick')
    quick && (quick.dataset.accelerator = QUICK_INPUT_ACCELERATOR)
    // Croix du clavier : saisie normale (#416)
    QuickKeyboard.onClose = () => this.onActivate(null, 'normal')
    this.check(QuickKeyboard.mode)
  }

  // Saisie rapide activée si elle ne l'est pas, désactivée sinon
  static toggleQuick(){
    this.onActivate(null, QuickKeyboard.mode == 'quick' ? 'normal' : 'quick')
  }

  static onActivate(e, value){
    QuickKeyboard.mode = value
    this.check(value)
  }

  static check(value){
    Array.from(this.menu.options).forEach((o, i) => i && (o.dataset.checked = o.value == value ? 'true' : 'false'))
  }
}

/**
 * Sous-menu « Marque > Aligner le texte » : au centre, à droite, à
 * gauche, justifié (texte des marques sélectionnées)
 */
export class TextAlignMenu extends MenusTool {

  static init(){
    super.init()
    this.setState(false)
    on('selection:changed', ({selection}) => this.setState(selection.length > 0))
  }

  static setState(state){
    Array.from(this.menu.options).forEach((option, i) => i && (option.disabled = !state))
  }

  static onActivate(e, align){
    AmarkMenu.applyStyleText(align)
  }
}
