import { DGet } from './dom.js'
import { not } from './lib/common.js'
import { MenusTool } from './MenusTool.js'
import { AObjet } from './AObjet.js'
import { on } from './events.js'
import { Cancel } from './CancelManager.js'
import { t } from './i18n.js'
/**

  Class AlignMenu
  ---------------
  Gestion du menu principal "Aligner"

  cf. la classe MenusTool pour le fonctionnement général

*/
// Menus propres aux marques de forme
const FORM_MENUS = ['measure', 'form_height']

export class AlignMenu extends MenusTool {

  static init(){
    super.init()
    this.setAllMenuAlignment(false)
    this.formMenus.forEach(o => o.disabled = true)
    this.setStateCancelMenu(false)
    on('selection:changed', ({selection}) => this.setStateBySelection(selection))
  }

  /**
   * Aligne les marques sélectionnées (sans changer leur taille) : bord
   * haut, bas, gauche ou droit de la sélection, ou son centre vertical
   * ou horizontal. 'measure' aligne les marques de forme sur leur
   * mesure, 'form_height' les replace à leur hauteur. 'cancel' remet les marques à leur position d'avant.
   */
  static onActivate(e, align, option){
    const sel = AObjet.dupSelection()
    if ( align == 'cancel' ) {
      sel.forEach(aob => {
        if ( undefined !== aob.old_align_left ) aob.left = aob.old_align_left
        if ( undefined !== aob.old_align_top  ) aob.top  = aob.old_align_top
      })
      // Pour ne pas pouvoir annuler deux fois (ni par ⌘Z)
      Cancel.items = Cancel.items.filter(it => !it.alignCancel)
      Cancel.defineZMenu && Cancel.defineZMenu()
      return this.setStateCancelMenu(false)
    }
    if ( align == 'measure' || align == 'form_height' ) {
      sel.filter(aob => aob.isBorne).forEach(aob => {
        aob.old_align_left = aob.left
        aob.old_align_top  = aob.top
        align == 'measure' ? aob.placeOnMeasure() : aob.placeAtHeight()
      })
      return this.setStateCancelMenu(true)
    }
    // Tailles réelles, affichées (et non celles mémorisées, qui peuvent
    // être périmées, #323)
    const box = sel.map(aob => ({aob, left: aob.left, top: aob.top, width: aob.obj ? aob.obj.offsetWidth : aob.width, height: aob.obj ? aob.obj.offsetHeight : aob.height}))
    // Une seule annulation (⌘Z) pour tout l'alignement (#323)
    const nCancel = Cancel.items.length
    const minLeft   = Math.min(...box.map(b => b.left))
    const maxRight  = Math.max(...box.map(b => b.left + b.width))
    const minTop    = Math.min(...box.map(b => b.top))
    const maxBottom = Math.max(...box.map(b => b.top + b.height))
    box.forEach(b => {
      b.aob.old_align_left = b.left
      b.aob.old_align_top  = b.top
      switch(align){
        case 'top':     b.aob.top  = minTop ; break
        case 'bottom':  b.aob.top  = maxBottom - b.height ; break
        case 'vcenter': b.aob.top  = Math.round((minTop + maxBottom - b.height) / 2) ; break
        case 'left':    b.aob.left = minLeft ; break
        case 'right':   b.aob.left = maxRight - b.width ; break
        case 'hcenter': b.aob.left = Math.round((minLeft + maxRight - b.width) / 2) ; break
      }
    })
    Cancel.items.splice(nCancel)
    Cancel.z({name: t('ui.align_menu.cancel'), alignCancel: true, method: () => this.onActivate(null, 'cancel')})
    this.setStateCancelMenu(true)
  }

  /* --- Public Methods --- */

  static setStateBySelection(selection){
    this.setAllMenuAlignment(selection.length > 1)
    // Menus des marques de forme : dès qu'une est sélectionnée
    const forme = selection.some(aob => aob.isBorne)
    this.formMenus.forEach(o => o.disabled = !forme)
  }

  /* --- Fonctional Methods --- */

  static setAllMenuAlignment(state){
    Array.from(this.menu.options).forEach((option, i) => {
      if ( i == 0 || !option.value || option.value == 'cancel' || FORM_MENUS.includes(option.value) ) return
      option.disabled = not(state)
    })
  }

  static setStateCancelMenu(state){
    this.cancelMenu.disabled = not(state)
  }

  /* --- HTML Elements  */

  static get formMenus(){
    return this._formmenus || (this._formmenus = FORM_MENUS.map(v => DGet(`option[value="${v}"]`, this.menu)))
  }
  static get cancelMenu(){
    return this._cancelmenu || (this._cancelmenu = DGet('option[value="cancel"]', this.menu))
  }
}
